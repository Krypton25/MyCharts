import { app } from 'electron'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, open, rename, stat, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createInflateRaw } from 'node:zlib'
import { StringDecoder } from 'node:string_decoder'
import { BROWSER_UA, getJson } from '../providers/util'

// Primary (official) sources of the US macro series that FRED only relays. macro.ts tries them first and keeps FRED
// as the fallback. Nothing here needs a key.
//
//   TGA   U.S. Treasury FiscalData, Daily Treasury Statement: operating cash balance (daily, millions of USD)
//   RRP   New York Fed Markets API: overnight reverse repo operations (daily, USD)
//   H.6   Federal Reserve Board, M2 (monthly)               } XML zip of the release
//   H.4.1 Federal Reserve Board, total assets (weekly)      } (FRB_h6_xml.zip, FRB_h41_xml.zip, FRB_h10_xml.zip)
//   H.10  Federal Reserve Board, broad dollar index (daily)  }
//
// Every answer is validated before it replaces anything (order and duplicates of the dates, unit and magnitude,
// missing values, freshness): a series that fails is rejected and FRED is asked instead.

export type Point = { time: number; value: number } // time in seconds (UTC midnight of the observation date)

const HEADERS = {
  'User-Agent': BROWSER_UA,
  Accept: 'application/json, application/xml, */*;q=0.8'
}
const DAY = 86400

const isoDay = (iso: unknown): number | null => {
  if (typeof iso !== 'string') return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000 : null
}
const isoMonth = (iso: string): number | null => {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(iso)
  return m ? Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 1) / 1000 : null
}
const num = (v: unknown): number =>
  typeof v === 'number'
    ? v
    : typeof v === 'string' && v.trim() !== '' && v.trim().toLowerCase() !== 'null'
      ? Number(v.replace(/,/g, ''))
      : NaN
const twice = async <T>(run: () => Promise<T>): Promise<T> => {
  try {
    return await run()
  } catch {
    await new Promise((r) => setTimeout(r, 1500))
    return run()
  }
}

// ---------- Validation ----------
export interface Expect {
  label: string
  min: number // plausible lowest value, in the unit of the points returned
  max: number
  maxAgeDays: number // the newest point must be at most this old
  minPoints: number
}

// Throws a readable message when the points cannot be trusted. Returns them sorted and without duplicate dates.
export function validatePoints(points: Point[], e: Expect, now = Date.now()): Point[] {
  const sorted = points
    .filter((p) => Number.isFinite(p.time) && Number.isFinite(p.value))
    .sort((a, b) => a.time - b.time)
  const dropped = points.length - sorted.length
  if (dropped > 0 && dropped / Math.max(1, points.length) > 0.05)
    throw new Error(`${e.label}: ${dropped} of ${points.length} values are missing or not numbers`)
  const out: Point[] = []
  for (const p of sorted) {
    const last = out[out.length - 1]
    if (last && last.time === p.time)
      out[out.length - 1] = p // same date twice: the later line wins
    else out.push(p)
  }
  if (out.length < e.minPoints)
    throw new Error(`${e.label}: only ${out.length} points (at least ${e.minPoints} expected)`)
  const bad = out.filter((p) => p.value < e.min || p.value > e.max)
  if (bad.length > 0)
    throw new Error(
      `${e.label}: ${bad.length} value(s) outside ${e.min}…${e.max} (e.g. ${bad[0].value} on ${new Date(bad[0].time * 1000).toISOString().slice(0, 10)}): wrong unit or wrong series`
    )
  const age = (now / 1000 - out[out.length - 1].time) / DAY
  if (age > e.maxAgeDays)
    throw new Error(
      `${e.label}: the newest value is ${Math.round(age)} days old (limit ${e.maxAgeDays})`
    )
  return out
}

// ---------- TGA: U.S. Treasury FiscalData ----------
const FISCAL_URL =
  'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/dts/operating_cash_balance'
// On April 18, 2022 the table changed: before, the closing balance was the "Federal Reserve Account" line in
// close_today_bal; after, close_today_bal is null and the closing balance is the value of open_today_bal on the
// "Treasury General Account (TGA) Closing Balance" line (the opening balance + deposits - withdrawals of the day).
export const TGA_CHANGE_DAY = Date.UTC(2022, 3, 18) / 1000

export interface TgaRow {
  record_date?: string
  account_type?: string
  open_today_bal?: string | number | null
  close_today_bal?: string | number | null
}

// Closing balance of the TGA in millions of USD, one point a day
export function parseTga(rows: TgaRow[]): Point[] {
  const byDay = new Map<
    number,
    { close?: number; legacy?: number; open?: number; dep?: number; wd?: number }
  >()
  for (const r of rows) {
    const t = isoDay(r.record_date)
    const type = (r.account_type ?? '').toLowerCase()
    if (t === null || type === '') continue
    const d = byDay.get(t) ?? {}
    const open = num(r.open_today_bal)
    const close = num(r.close_today_bal)
    if (/^federal reserve account/.test(type)) {
      if (Number.isFinite(close)) d.legacy = close // before 2022-04-18
    } else if (/closing balance/.test(type) && /(tga|treasury general account)/.test(type)) {
      const v = Number.isFinite(open) ? open : close // after: open_today_bal (close_today_bal is null)
      if (Number.isFinite(v)) d.close = v
    } else if (/(tga|treasury general account).*opening balance/.test(type)) {
      if (Number.isFinite(open)) d.open = open
    } else if (/total tga deposits/.test(type)) {
      if (Number.isFinite(open)) d.dep = open
    } else if (/total tga withdrawals/.test(type)) {
      if (Number.isFinite(open)) d.wd = open
    }
    byDay.set(t, d)
  }
  const out: Point[] = []
  for (const [time, d] of byDay) {
    let v: number | undefined
    if (time >= TGA_CHANGE_DAY)
      v =
        d.close ??
        (d.open !== undefined && d.dep !== undefined && d.wd !== undefined
          ? d.open + d.dep - d.wd
          : undefined)
    else v = d.legacy ?? d.close
    if (v !== undefined) out.push({ time, value: v })
  }
  return out.sort((a, b) => a.time - b.time)
}

export async function fetchTga(prev?: Point[]): Promise<Point[]> {
  const from =
    prev && prev.length > 0
      ? new Date((prev[prev.length - 1].time - 30 * DAY) * 1000).toISOString().slice(0, 10)
      : '2005-01-01'
  const rows: TgaRow[] = []
  for (let page = 1; page <= 20; page++) {
    const url = `${FISCAL_URL}?fields=record_date,account_type,open_today_bal,close_today_bal&filter=record_date:gte:${from}&sort=record_date&page[size]=10000&page[number]=${page}`
    const json = (await twice(() => getJson(url, { headers: HEADERS }, 60_000))) as {
      data?: TgaRow[]
      meta?: { 'total-pages'?: number }
      links?: { next?: string | null }
    }
    if (!Array.isArray(json.data)) throw new Error('The FiscalData answer has no data array')
    rows.push(...json.data)
    if (json.data.length === 0 || !json.links?.next || page >= (json.meta?.['total-pages'] ?? 1))
      break
  }
  const fresh = parseTga(rows)
  if (fresh.length === 0) throw new Error('FiscalData: no closing balance in the answer')
  if (!prev || prev.length === 0) return fresh
  const cut = fresh[0].time
  return [...prev.filter((p) => p.time < cut), ...fresh]
}
export const TGA_EXPECT: Expect = {
  label: 'TGA (FiscalData)',
  min: 0,
  max: 3_000_000,
  maxAgeDays: 10,
  minPoints: 1000
} // millions of USD

// ---------- RRP: New York Fed ----------
// The search endpoint takes no operation in its path (that is only for "latest" / "last N"): the kind of
// operation is sorted out by parseRrp, which keeps the overnight reverse repos.
const NYFED_SEARCH = 'https://markets.newyorkfed.org/api/rp/results/search.json'
const NYFED_LAST = 'https://markets.newyorkfed.org/api/rp/reverserepo/all/results/last'
export interface RrpOperation {
  operationDate?: string
  operationType?: string
  term?: string
  totalAmtAccepted?: number | string
  lastUpdated?: string
}

// Overnight reverse repo operations only (the Fed also runs term operations); amount accepted, in USD, one point a day
export function parseRrp(ops: RrpOperation[]): Point[] {
  const byDay = new Map<number, { v: number; upd: string }>()
  for (const o of ops) {
    if (!/reverse repo/i.test(o.operationType ?? '') || !/overnight/i.test(o.term ?? '')) continue
    const t = isoDay(o.operationDate)
    const v = num(o.totalAmtAccepted)
    if (t === null || !Number.isFinite(v)) continue
    const upd = o.lastUpdated ?? ''
    const cur = byDay.get(t)
    if (!cur || upd >= cur.upd) byDay.set(t, { v, upd }) // an operation corrected later replaces the first answer
  }
  return [...byDay.entries()]
    .map(([time, x]) => ({ time, value: x.v }))
    .sort((a, b) => a.time - b.time)
}

const opsOf = (json: unknown): RrpOperation[] => {
  const j = json as {
    repo?: { operations?: RrpOperation[] }
    reverseRepo?: { operations?: RrpOperation[] }
    operations?: RrpOperation[]
  }
  const ops = j?.repo?.operations ?? j?.reverseRepo?.operations ?? j?.operations
  if (!Array.isArray(ops)) throw new Error('The New York Fed answer has no operations')
  return ops
}

export async function fetchRrp(prev?: Point[]): Promise<Point[]> {
  const today = new Date()
  const ops: RrpOperation[] = []
  const first =
    prev && prev.length > 0
      ? new Date((prev[prev.length - 1].time - 14 * DAY) * 1000)
      : new Date(Date.UTC(2013, 8, 1))
  try {
    // by date range, a year at a time
    for (let y = first.getUTCFullYear(); y <= today.getUTCFullYear(); y++) {
      const a = y === first.getUTCFullYear() ? first.toISOString().slice(0, 10) : `${y}-01-01`
      const b = y === today.getUTCFullYear() ? today.toISOString().slice(0, 10) : `${y}-12-31`
      ops.push(
        ...opsOf(
          await twice(() =>
            getJson(`${NYFED_SEARCH}?startDate=${a}&endDate=${b}`, { headers: HEADERS }, 60_000)
          )
        )
      )
    }
  } catch (e) {
    if (prev && prev.length > 0) throw e
    // no history to extend: the latest operations are enough to start from if the search endpoint is refused
    ops.length = 0
    ops.push(
      ...opsOf(await twice(() => getJson(`${NYFED_LAST}/1500.json`, { headers: HEADERS }, 60_000)))
    )
  }
  const fresh = parseRrp(ops)
  if (fresh.length === 0)
    throw new Error('New York Fed: no overnight reverse repo operation in the answer')
  if (!prev || prev.length === 0) return fresh
  const cut = fresh[0].time
  return [...prev.filter((p) => p.time < cut), ...fresh]
}
export const RRP_EXPECT: Expect = {
  label: 'Overnight RRP (New York Fed)',
  min: 0,
  max: 5e12,
  maxAgeDays: 10,
  minPoints: 200
} // USD

// ---------- Federal Reserve Board XML (H.6, H.4.1, H.10) ----------
export interface FedSeries {
  attrs: Record<string, string>
  obs: { period: string; value: number }[]
}
export interface FedWant {
  key: string
  hint: RegExp // series whose SERIES_NAME matches are kept as candidates
}

const attrsOf = (s: string): Record<string, string> => {
  const out: Record<string, string> = {}
  for (const m of s.matchAll(/([A-Za-z_][\w.-]*)="([^"]*)"/g)) out[m[1]] = m[2]
  return out
}
const SERIES_OPEN = /<(?:[\w-]+:)?Series\b([^>]*?)(\/?)>/g
const OBS_TAG = /<(?:[\w-]+:)?Obs\b([^>]*?)\/?>/g
const SERIES_CLOSE = /<\/(?:[\w-]+:)?Series\s*>/

// Reads the XML as it comes (the H.4.1 file is over a hundred megabytes once unzipped): only the series whose name
// matches a hint are kept, everything else is dropped as soon as it has been seen.
export async function scanFedXml(
  chunks: AsyncIterable<Buffer | string>,
  wants: FedWant[]
): Promise<Map<string, FedSeries[]>> {
  const found = new Map<string, FedSeries[]>(wants.map((w) => [w.key, []]))
  const dec = new StringDecoder('utf8')
  let buf = ''
  let current: { want: FedWant; series: FedSeries } | null = null
  const seenNames: string[] = []
  const flush = (): void => {
    for (;;) {
      if (current) {
        const end = SERIES_CLOSE.exec(buf)
        const body = end ? buf.slice(0, end.index) : buf
        let used = 0
        for (const m of body.matchAll(OBS_TAG)) {
          const a = attrsOf(m[1])
          const v = num(a.OBS_VALUE)
          // a holiday is written -9999 with the status ND (no data)
          if (a.TIME_PERIOD && Number.isFinite(v) && a.OBS_STATUS !== 'ND')
            current.series.obs.push({ period: a.TIME_PERIOD, value: v })
          used = (m.index ?? 0) + m[0].length
        }
        if (end) {
          buf = buf.slice(end.index + end[0].length)
          current = null
          continue
        }
        buf = buf.slice(used) // what follows the last complete observation may be one cut by the end of the chunk
        return
      }
      SERIES_OPEN.lastIndex = 0
      const m = SERIES_OPEN.exec(buf)
      if (!m) {
        buf = buf.slice(Math.max(0, buf.length - 400)) // a tag may be cut by the chunk
        return
      }
      const attrs = attrsOf(m[1])
      const name = attrs.SERIES_NAME ?? ''
      if (seenNames.length < 60) seenNames.push(name)
      const want = wants.find((w) => w.hint.test(name))
      buf = buf.slice(m.index + m[0].length)
      if (want && m[2] !== '/') {
        current = { want, series: { attrs, obs: [] } }
        found.get(want.key)?.push(current.series)
      }
    }
  }
  for await (const chunk of chunks) {
    buf += typeof chunk === 'string' ? chunk : dec.write(chunk)
    flush()
  }
  buf += dec.end()
  flush()
  if ([...found.values()].every((l) => l.length === 0))
    console.warn(
      '[macro] Fed XML: no series name matched; the first names seen:',
      seenNames.slice(0, 40).join(' | ')
    )
  return found
}

// Value of a series in the unit of the points returned: UNIT_MULT is either the multiplier (1000000000) or its power of ten (9)
export function fedMultiplier(attrs: Record<string, string>): number {
  const raw = Number(attrs.UNIT_MULT ?? attrs.UNIT_MULTIPLIER)
  if (!Number.isFinite(raw) || raw === 0) return 1
  // 1 is a plain unit (the index of the H.10 file), not ten to the power of one
  return raw > 1 && raw <= 15 && Number.isInteger(raw) ? Math.pow(10, raw) : raw
}

export function fedPoints(s: FedSeries, divisor: number): Point[] {
  const k = fedMultiplier(s.attrs) / divisor
  const out: Point[] = []
  for (const o of s.obs) {
    const t = isoMonth(o.period)
    if (t !== null) out.push({ time: t, value: o.value * k })
  }
  return out.sort((a, b) => a.time - b.time)
}

// Which of the candidate series is the one wanted? Names first (exact, as listed by the app), else the one whose last
// values agree with what was stored before (a FRED copy of the same series), else the only plausible one.
export function pickSeries(
  cands: FedSeries[],
  prefer: string[],
  ref: Point[] | undefined,
  divisor: number,
  e: Expect
): { series: FedSeries; points: Point[] } | null {
  const ok: { series: FedSeries; points: Point[] }[] = []
  for (const s of cands) {
    const pts = fedPoints(s, divisor)
    if (pts.length < e.minPoints) continue
    if (pts.some((p) => p.value < e.min || p.value > e.max)) continue
    ok.push({ series: s, points: pts })
  }
  if (ok.length === 0) return null
  // The published identifier comes first: it says which series this is, whatever the cache holds
  for (const name of prefer) {
    // exact (the file says "M2.M"), or the last piece of a full id: "H0.M3@@M2.M" must not pass for "M2.M"
    const want = name.toUpperCase()
    const hit = ok.find((c) => {
      const n = (c.series.attrs.SERIES_NAME ?? '').toUpperCase()
      return n === want || n.endsWith('/' + want) || want.endsWith('/' + n)
    })
    if (hit) return hit
  }
  if (ref && ref.length >= 6) {
    const refAt = new Map(ref.map((p) => [p.time, p.value]))
    let best: { c: (typeof ok)[number]; err: number } | null = null
    for (const c of ok) {
      const errs: number[] = []
      for (const p of c.points.slice(-60)) {
        const r = refAt.get(p.time)
        if (r !== undefined && r !== 0) errs.push(Math.abs(p.value - r) / Math.abs(r))
      }
      if (errs.length < 6) continue
      errs.sort((a, b) => a - b)
      const med = errs[Math.floor(errs.length / 2)]
      if (!best || med < best.err) best = { c, err: med }
    }
    if (best) return best.err < 0.01 ? best.c : null // revisions are small: anything farther is another series
  }
  return ok.length === 1 ? ok[0] : null
}

// Local copy of the zip, read again when older than `maxAgeMs`
async function downloadZip(url: string, name: string, maxAgeMs: number): Promise<string> {
  const dir = join(app.getPath('userData'), 'macro-cache')
  await mkdir(dir, { recursive: true })
  const file = join(dir, name)
  try {
    const st = await stat(file)
    if (Date.now() - st.mtimeMs < maxAgeMs) return file
  } catch {
    /* none yet */
  }
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15 * 60_000) })
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${url}`)
  const tmp = file + '.part'
  try {
    await pipeline(Readable.fromWeb(res.body as never), createWriteStream(tmp))
    await rename(tmp, file)
  } catch (e) {
    await unlink(tmp).catch(() => undefined)
    throw e
  }
  return file
}

// Two series of the same file asked together share one download
const zips = new Map<string, Promise<string>>()
function zipOnce(url: string, name: string, maxAgeMs: number): Promise<string> {
  const running = zips.get(name)
  if (running) return running
  const job = downloadZip(url, name, maxAgeMs).finally(() => zips.delete(name))
  zips.set(name, job)
  return job
}

// First .xml file of a zip: the central directory at the end tells where it is and how it is stored
export async function xmlEntryOf(
  file: string
): Promise<{ start: number; size: number; method: number }> {
  const fh = await open(file, 'r')
  try {
    const { size } = await fh.stat()
    const tailLen = Math.min(size, 70_000)
    const tail = Buffer.alloc(tailLen)
    await fh.read(tail, 0, tailLen, size - tailLen)
    let eocd = -1
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        eocd = i
        break
      }
    }
    if (eocd < 0) throw new Error('Not a zip file (no end-of-directory record)')
    const count = tail.readUInt16LE(eocd + 10)
    const cdSize = tail.readUInt32LE(eocd + 12)
    const cdOffset = tail.readUInt32LE(eocd + 16)
    if (cdOffset === 0xffffffff || count === 0xffff)
      throw new Error('Zip64 archives are not supported')
    const cd = Buffer.alloc(cdSize)
    await fh.read(cd, 0, cdSize, cdOffset)
    let p = 0
    for (let n = 0; n < count && p + 46 <= cd.length; n++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) break
      const method = cd.readUInt16LE(p + 10)
      const csize = cd.readUInt32LE(p + 20)
      const nameLen = cd.readUInt16LE(p + 28)
      const extraLen = cd.readUInt16LE(p + 30)
      const commentLen = cd.readUInt16LE(p + 32)
      const local = cd.readUInt32LE(p + 42)
      const name = cd.subarray(p + 46, p + 46 + nameLen).toString('utf8')
      p += 46 + nameLen + extraLen + commentLen
      if (!/\.xml$/i.test(name)) continue
      const lh = Buffer.alloc(30)
      await fh.read(lh, 0, 30, local)
      if (lh.readUInt32LE(0) !== 0x04034b50) throw new Error('Damaged zip (bad local header)')
      return { start: local + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28), size: csize, method }
    }
    throw new Error('No XML file in the zip')
  } finally {
    await fh.close()
  }
}

// Selected series of one Fed XML zip. `wants` and the hints say which ones to keep.
export async function fedZipSeries(
  url: string,
  name: string,
  maxAgeMs: number,
  wants: FedWant[]
): Promise<Map<string, FedSeries[]>> {
  const file = await zipOnce(url, name, maxAgeMs)
  const e = await xmlEntryOf(file).catch(async (err: unknown) => {
    await unlink(file).catch(() => undefined) // cut or not a zip: it would be trusted until it is old
    throw err
  })
  const raw = createReadStream(file, { start: e.start, end: e.start + e.size - 1 })
  const stream = e.method === 8 ? raw.pipe(createInflateRaw()) : e.method === 0 ? raw : null
  if (!stream) throw new Error(`Zip compression method ${e.method} is not supported`)
  return scanFedXml(stream as AsyncIterable<Buffer>, wants)
}

// What the app reads from each file. `prefer` = SERIES_NAME endings known from the Board's Data Download Program
// (checked on the data itself: see pickSeries). `div` brings the unit to the one FRED uses, which macro.ts then scales.
export interface FedSpec {
  file: 'h6' | 'h41' | 'h10'
  hint: RegExp
  prefer: string[]
  div: number // the Board's unit (UNIT_MULT) is multiplied by 1/div to give the unit of the FRED series
  expect: Expect // checked on the values in base units, so macro.ts hands over `divisor`-free points
}

export const FED_FILES: Record<FedSpec['file'], { url: string; zip: string; maxAgeMs: number }> = {
  h6: {
    url: 'https://www.federalreserve.gov/releases/h6/data/FRB_h6_xml.zip',
    zip: 'FRB_h6_xml.zip',
    maxAgeMs: 24 * 3600_000
  },
  h41: {
    url: 'https://www.federalreserve.gov/releases/h41/data/FRB_h41_xml.zip',
    zip: 'FRB_h41_xml.zip',
    maxAgeMs: 3 * 24 * 3600_000
  }, // 117 MB, once a week is enough
  h10: {
    url: 'https://www.federalreserve.gov/releases/h10/data/FRB_h10_xml.zip',
    zip: 'FRB_h10_xml.zip',
    maxAgeMs: 24 * 3600_000
  }
}

export const FED_SPECS: Record<string, FedSpec> = {
  // M2, seasonally adjusted, monthly (FRED M2SL), billions of USD. The names are the "unique identifiers" of the
  // Board's download page: H6/H6_M2/M2.M is the seasonally adjusted monthly series, M2_N.M the unadjusted one, and
  // M2@@M1.M "total non-M1 M2" — hence the full id rather than the last piece alone.
  USM2: {
    file: 'h6',
    hint: /M2/i,
    prefer: ['H6_M2/M2.M'],
    div: 1e9,
    expect: { label: 'M2 (Fed H.6)', min: 1e11, max: 1e14, maxAgeDays: 75, minPoints: 300 }
  },
  USM1: {
    file: 'h6',
    hint: /M1/i,
    prefer: ['H6_M1/M1.M'],
    div: 1e9,
    expect: { label: 'M1 (Fed H.6)', min: 1e11, max: 1e14, maxAgeDays: 75, minPoints: 300 }
  },
  // Total assets, Wednesday level (FRED WALCL), millions of USD
  USCBBS: {
    file: 'h41',
    hint: /RESPPA|WALCL/i,
    prefer: ['WALCL_N.WW', 'RESPPA_N.WW'],
    div: 1e6,
    expect: {
      label: 'Fed balance sheet (H.4.1)',
      min: 1e11,
      max: 3e13,
      maxAgeDays: 14,
      minPoints: 500
    }
  },
  // Nominal broad U.S. dollar index (FRED DTWEXBGS), index points (not ICE's DXY)
  USDBROAD: {
    file: 'h10',
    hint: /JRXWTFB/i,
    prefer: ['JRXWTFB_N.B'],
    div: 1,
    expect: {
      label: 'Broad dollar index (Fed H.10)',
      min: 50,
      max: 250,
      maxAgeDays: 14,
      minPoints: 1000
    }
  }
}

export async function fetchFedSeries(symbol: string, ref?: Point[]): Promise<Point[]> {
  const spec = FED_SPECS[symbol]
  if (!spec) throw new Error(`${symbol} has no Federal Reserve Board source`)
  const f = FED_FILES[spec.file]
  const found = await fedZipSeries(f.url, f.zip, f.maxAgeMs, [{ key: symbol, hint: spec.hint }])
  const cands = found.get(symbol) ?? []
  if (cands.length === 0)
    throw new Error(`No series of the ${spec.file.toUpperCase()} file matches ${spec.hint}`)
  // The plausibility range is in base units; points come out divided by `div` (the unit of FRED), so compare in that unit
  const e: Expect = {
    ...spec.expect,
    min: spec.expect.min / spec.div,
    max: spec.expect.max / spec.div
  }
  const picked = pickSeries(cands, spec.prefer, ref, spec.div, e)
  if (!picked)
    throw new Error(
      `${cands.length} candidate series in the ${spec.file.toUpperCase()} file, none could be identified with certainty`
    )
  console.info(
    `[macro] ${symbol}: Fed series ${picked.series.attrs.SERIES_NAME ?? '?'} (${picked.points.length} points)`
  )
  return validatePoints(picked.points, e)
}
