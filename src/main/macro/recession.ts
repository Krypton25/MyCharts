import { kvGet, kvSet } from '../cache/kvCache'
import { servedOld, withCopyAge } from '../oldCopy'
import { getBytes, getText } from '../providers/util'
import { fetchEurostat } from './macroIntl'
import { fredSeries } from './fred'
import { dbnomics, mirrored } from './dbnomics'
import {
  RECESSION_REGIONS,
  type RecessionResponse,
  type RecessionSeries,
  type RecessionSignalId
} from '../../shared/recession'
import { HEADERS, monthStart, retry, type Pt } from './macroRequest'
import { asNumber, errorText } from '../../shared/values'
import { sheetDay, sheetRows } from './xlsx'

// Recession signals of the macro panel. Every signal has a second source, tried when the first one fails:
//   OECD SDMX API (CSV)        — harmonised unemployment (US, UK, JP, CA), leading indicator, business confidence
//                                → DBnomics (a free mirror of the OECD and Eurostat databases, a few weeks behind)
//   Eurostat (JSON-stat)       — euro area unemployment rate → DBnomics
//   FRED ICSA                  — weekly initial claims (Department of Labor figures) → the Labor site itself
//                                (ETA 539, every state summed; its CDN refuses most automated clients with 403)
//   New York Fed (xlsx)        — stress of the high-yield bonds (Corporate Bond Market Distress Index)
//   ECB Data Portal            — CISS financial stress index (euro area, US, UK): works where FRED is unreachable

const TTL_MS = 12 * 3600_000
const OECD_AREA: Record<string, string> = { us: 'USA', eu: 'EA20', uk: 'GBR', jp: 'JPN', ca: 'CAN' }
const CLI_AREA: Record<string, string> = { ...OECD_AREA, eu: 'G4E' } // no euro area CLI: the four big economies
const FAIL_MS = 3 * 60_000 // a source that failed is not asked again before this (switching tabs would hammer it)
const memo = new Map<string, { at: number; value: unknown }>()
const failed = new Map<string, { at: number; error: Error; copyAt?: number }>() // copyAt: time of the copy given instead
const inflight = new Map<string, Promise<unknown>>()

// The first source that answers; the error names every source tried
async function firstOf<T>(sources: [string, () => Promise<T>][]): Promise<T> {
  const errors: string[] = []
  for (const [name, run] of sources) {
    try {
      return await run()
    } catch (e) {
      errors.push(`${name}: ${errorText(e).slice(0, 140)}`)
    }
  }
  throw new Error(errors.join(' · '))
}

// Memory, then disk, then the source; a failed refresh falls back on the stored copy, however old
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const value = await readCached(key, load)
  const copyAt = failed.get(key)?.copyAt
  if (copyAt !== undefined) servedOld(copyAt)
  return value
}
async function readCached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const mem = memo.get(key)
  if (mem && Date.now() - mem.at < TTL_MS) return mem.value as T
  const disk = kvGet<{ at: number; value: T }>(`recession:${key}`)
  if (disk && Date.now() - disk.at < TTL_MS) {
    memo.set(key, disk)
    return disk.value
  }
  const running = inflight.get(key)
  if (running) return running as Promise<T>
  const fail = failed.get(key)
  if (fail && Date.now() - fail.at < FAIL_MS) {
    if (disk) return disk.value
    throw fail.error
  }
  const job = load()
    .then((value) => {
      const entry = { at: Date.now(), value }
      memo.set(key, entry)
      failed.delete(key)
      kvSet(`recession:${key}`, entry)
      return value
    })
    .catch((e) => {
      const error = e instanceof Error ? e : new Error(String(e))
      failed.set(key, { at: Date.now(), error, copyAt: disk?.at })
      if (disk) return disk.value
      throw e
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, job)
  return job
}

// OECD CSV: one request for every region; rows grouped by area and measure
async function oecd(
  flow: string,
  key: string,
  start: string
): Promise<Record<string, Record<string, Pt[]>>> {
  const text = await retry(() =>
    getText(
      `https://sdmx.oecd.org/public/rest/data/${flow}/${key}?startPeriod=${start}&format=csvfile`,
      { headers: HEADERS },
      90_000
    )
  )
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '')
  const head = (lines[0] ?? '').split(',')
  const col = (name: string): number => head.indexOf(name)
  const [ia, im, it, iv] = ['REF_AREA', 'MEASURE', 'TIME_PERIOD', 'OBS_VALUE'].map(col)
  if ([ia, im, it, iv].some((i) => i < 0)) throw new Error('The OECD answer is not its CSV table')
  const out: Record<string, Record<string, Pt[]>> = {}
  for (const line of lines.slice(1)) {
    const c = line.split(',')
    const t = monthStart(c[it] ?? '')
    const v = Number(c[iv])
    if (t === null || c[iv] === '' || !Number.isFinite(v)) continue
    const area = (out[c[ia]] ??= {})
    ;(area[c[im]] ??= []).push({ t, v })
  }
  for (const area of Object.values(out))
    for (const pts of Object.values(area)) pts.sort((a, b) => a.t - b.t)
  return out
}

const oecdCli = (): Promise<Record<string, Record<string, Pt[]>>> =>
  cached('oecdCli', () =>
    oecd(
      'OECD.SDD.STES,DSD_STES@DF_CLI,',
      'USA+GBR+JPN+CAN+EA20+G4E.M.LI+BCICP...AA...H',
      '1960-01'
    )
  )

const oecdUnemployment = (): Promise<Record<string, Record<string, Pt[]>>> =>
  cached('oecdUne', () =>
    oecd(
      'OECD.SDD.TPS,DSD_LFS@DF_IALFS_UNE_M,',
      'USA+GBR+JPN+CAN.UNE_LF_M...Y._T.Y_GE15..M',
      '1960-01'
    )
  )

const nonEmpty = (pts: Pt[] | undefined, what: string): Pt[] => {
  if (!pts || pts.length === 0) throw new Error(`no ${what} for this region`)
  return pts
}

// Euro area: the area grows (EA21 since Bulgaria joined), Eurostat keeps the series back-calculated on today's members
const euroUnemployment = (): Promise<Pt[]> =>
  cached('euUne', () =>
    firstOf([
      [
        'Eurostat',
        async () =>
          (await fetchEurostat('une_rt_m', 'geo=EA21&s_adj=SA&age=TOTAL&unit=PC_ACT&sex=T')).map(
            (p) => ({ t: p.time, v: p.value })
          )
      ],
      ...mirrored(() => dbnomics('Eurostat', 'une_rt_m', 'M.SA.TOTAL.PC_ACT.T.EA21'))
    ])
  )

async function unemployment(country: string): Promise<Pt[]> {
  if (country === 'eu') return euroUnemployment()
  const area = OECD_AREA[country]
  return firstOf([
    ['OECD', async () => nonEmpty((await oecdUnemployment())[area]?.UNE_LF_M, 'unemployment rate')],
    ...mirrored(() =>
      cached(`dbnUne:${area}`, () =>
        dbnomics('OECD', 'DSD_LFS@DF_IALFS_UNE_M', `${area}.UNE_LF_M.PT_LF_SUB._Z.Y._T.Y_GE15._Z.M`)
      )
    )
  ])
}

// Sahm rule: 3-month average minus the lowest 3-month average of the 12 months before
export function sahmSeries(rate: Pt[]): Pt[] {
  const avg = rate.map((_, i) => (i < 2 ? null : (rate[i].v + rate[i - 1].v + rate[i - 2].v) / 3))
  const out: Pt[] = []
  for (let i = 14; i < rate.length; i++) {
    const now = avg[i]
    const prior = avg.slice(i - 12, i).filter((x): x is number => x !== null)
    if (now === null || prior.length === 0) continue
    out.push({ t: rate[i].t, v: Math.round((now - Math.min(...prior)) * 100) / 100 })
  }
  return out
}

// DOL ETA 539: one row per state and week; column c3 (5th) = initial claims, not seasonally adjusted
const dolClaims = (): Promise<Pt[]> =>
  cached('usClaims', async () => {
    const text = await retry(() =>
      getText('https://oui.doleta.gov/unemploy/csv/ar539.csv', { headers: HEADERS }, 120_000)
    )
    const byWeek = new Map<number, number>()
    for (const line of text.split(/\r?\n/)) {
      const c = line.split(',')
      const m = /^"?(\d{4})-(\d{2})-(\d{2})"?$/.exec(c[1] ?? '')
      const v = Number(c[4])
      if (!m || !Number.isFinite(v)) continue
      const t = Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000
      byWeek.set(t, (byWeek.get(t) ?? 0) + v)
    }
    if (byWeek.size < 120) throw new Error('the answer has no weekly claims')
    return [...byWeek.entries()].map(([t, v]) => ({ t, v })).sort((a, b) => a.t - b.t)
  })

const weeklyClaims = (): Promise<Pt[]> =>
  firstOf([
    ['FRED', () => cached('fred:ICSA', () => fredSeries('ICSA'))],
    ['Department of Labor', dolClaims]
  ])

// 4-week average against the same 4 weeks a year before, in %
export function claimsChange(weeks: Pt[]): Pt[] {
  const avg = weeks.map((_, i) =>
    i < 3 ? null : (weeks[i].v + weeks[i - 1].v + weeks[i - 2].v + weeks[i - 3].v) / 4
  )
  const out: Pt[] = []
  for (let i = 55; i < weeks.length; i++) {
    const now = avg[i]
    const before = avg[i - 52]
    if (now !== null && before !== null && before > 0)
      out.push({ t: weeks[i].t, v: Math.round((now / before - 1) * 1000) / 10 })
  }
  return out
}

const dayStart = (iso: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000 : null
}

// ECB CISS: daily, 0 to 1; one series per area (U2 = euro area)
const ciss = (area: string): Promise<Pt[]> =>
  cached(`ciss:${area}`, async () => {
    const text = await retry(() =>
      getText(
        `https://data-api.ecb.europa.eu/service/data/CISS/D.${area}.Z0Z.4F.EC.SS_CIN.IDX?format=csvdata&detail=dataonly`,
        { headers: HEADERS },
        60_000
      )
    )
    const lines = text.split(/\r?\n/)
    const head = (lines[0] ?? '').split(',')
    const it = head.indexOf('TIME_PERIOD')
    const iv = head.indexOf('OBS_VALUE')
    if (it < 0 || iv < 0) throw new Error('the ECB answer is not its CSV table')
    const out: Pt[] = []
    for (const line of lines.slice(1)) {
      const c = line.split(',')
      const t = dayStart(c[it] ?? '')
      const v = Number(c[iv])
      if (t !== null && c[iv] !== '' && Number.isFinite(v))
        out.push({ t, v: Math.round(v * 1000) / 1000 })
    }
    if (out.length === 0) throw new Error('the ECB answer has no values')
    // one day in five is plenty for a chart of 45 years (and keeps the answer small for the web client)
    return out.sort((a, b) => a.t - b.t).filter((_, i, a) => i % 5 === 0 || i === a.length - 1)
  })
const CISS_AREA: Record<string, string> = { us: 'US', eu: 'U2', uk: 'GB', ca: 'US' }

// New York Fed: one line a week, the Friday it ends
const cmdiHighYield = (): Promise<Pt[]> =>
  cached('cmdi', async () => {
    const rows = sheetRows(
      await getBytes(
        'https://www.newyorkfed.org/medialibrary/research/interactives/data/cmdi/cmdi_interactive_data.xlsx',
        { headers: HEADERS },
        60_000
      )
    )
    const column = Object.entries(rows[0] ?? {}).find(([, name]) => name === 'HY CMDI')?.[0]
    if (!column) throw new Error('New York Fed: the CMDI file has changed')
    const points = rows.flatMap((r) => {
      const t = sheetDay(r.A)
      const v = asNumber(r[column])
      return t === null || v === null ? [] : [{ t, v }]
    })
    return nonEmpty(points, 'high-yield index')
  })

async function signal(country: string, id: RecessionSignalId): Promise<Pt[]> {
  if (id === 'sahm') return sahmSeries(await unemployment(country))
  if (id === 'cmdi') return cmdiHighYield()
  if (id === 'stress') return ciss(CISS_AREA[country])
  if (id === 'claims') return claimsChange(await weeklyClaims())
  const measure = id === 'cli' ? 'LI' : 'BCICP'
  const area = id === 'cli' ? CLI_AREA[country] : OECD_AREA[country]
  return firstOf([
    ['OECD', async () => nonEmpty((await oecdCli())[area]?.[measure], 'value')],
    ...mirrored(() =>
      cached(`dbnCli:${area}:${measure}`, () =>
        dbnomics('OECD', 'DSD_STES@DF_CLI', `${area}.M.${measure}.IX._Z.AA.IX._Z.H`)
      )
    )
  ])
}

// The last answer of each signal, kept on disk: shown at once when the panel opens, while fresh data is asked for
type Stored = { at: number; points: Pt[] }
const storedKey = (country: string, id: RecessionSignalId): string =>
  `recession:sig:${country}:${id}`

// cachedOnly: only what is stored (no network), for a first paint; otherwise fresh data, the stored copy on failure
export async function recessionTable(
  country: string,
  cachedOnly = false
): Promise<RecessionResponse> {
  const region = RECESSION_REGIONS[country]
  if (!region) return { ok: false, error: `Unknown region: ${country}` }
  const series = await Promise.all(
    region.signals.map(async (s): Promise<RecessionSeries> => {
      const stored = kvGet<Stored>(storedKey(country, s.id))
      const old = stored && Array.isArray(stored.points) ? stored : null
      if (cachedOnly) return { id: s.id, points: old?.points ?? [], ...(old ? { at: old.at } : {}) }
      try {
        const { value: points, oldAt } = await withCopyAge(() => signal(country, s.id))
        const at = oldAt ?? Date.now()
        kvSet(storedKey(country, s.id), { at, points })
        return { id: s.id, points, at }
      } catch (e) {
        const error = errorText(e)
        return old
          ? { id: s.id, points: old.points, at: old.at, error }
          : { id: s.id, points: [], error }
      }
    })
  )
  return { ok: true, table: { country, series } }
}
