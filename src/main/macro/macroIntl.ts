import { BROWSER_UA, getJson, getText } from '../providers/util'

// Free, key-free publishers of the macro series outside North America (macro.ts lists the symbols):
//   Deutsche Bundesbank SDMX API (CSV)   — German government yields (Svensson term structure), daily
//   Bank of England database (IADB, CSV) — Bank Rate, SONIA, gilt nominal / real zero-coupon yields, implied inflation
//   Eurostat dissemination API (JSON-stat) — euro area HICP inflation, monthly
//   Bank of Japan time-series API (JSON) — uncollateralized overnight call rate, daily
//   Japan Ministry of Finance (CSV)      — JGB yield curve 1Y to 40Y, daily (one file since 1974 + the current month)

type Point = { time: number; value: number } // seconds, UTC midnight of the observation date

const HEADERS = {
  'User-Agent': BROWSER_UA,
  Accept: 'application/json, text/csv, */*;q=0.8'
}
const TIMEOUT = 60_000

const twice = async <T>(run: () => Promise<T>): Promise<T> => {
  try {
    return await run()
  } catch {
    await new Promise((r) => setTimeout(r, 1500))
    return run()
  }
}
const sorted = (pts: Point[]): Point[] => {
  const seen = new Set<number>()
  return pts.filter((p) => !seen.has(p.time) && seen.add(p.time)).sort((a, b) => a.time - b.time)
}
const utc = (y: number, m: number, d: number): number => Date.UTC(y, m - 1, d) / 1000
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// Bundesbank: a few header lines, then "2026-12-08,3.24," (a dot when nothing was published)
export async function fetchBbk(key: string): Promise<Point[]> {
  const text = await twice(() =>
    getText(
      `https://api.statistiken.bundesbank.de/rest/data/BBSIS/${key}?format=csv&lang=en`,
      { headers: HEADERS },
      TIMEOUT
    )
  )
  const out: Point[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = /^(\d{4})-(\d{2})-(\d{2}),([^,]*)/.exec(line)
    const v = m ? Number(m[4]) : NaN
    if (m && m[4] !== '' && m[4] !== '.' && Number.isFinite(v))
      out.push({ time: utc(+m[1], +m[2], +m[3]), value: v })
  }
  if (out.length === 0) throw new Error(`The Bundesbank answer for ${key} has no values`)
  return sorted(out)
}

// Bank of England: "DATE,IUDMNZC" then "01 Dec 2026,5.2446"
export async function fetchBoe(code: string): Promise<Point[]> {
  const text = await twice(() =>
    getText(
      `https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=01/Jan/1975&Dateto=now&SeriesCodes=${code}&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`,
      { headers: HEADERS },
      TIMEOUT
    )
  )
  if (!/^DATE,/i.test(text.trim()))
    throw new Error(`The Bank of England answer for ${code} is not its CSV table`)
  const out: Point[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4}),([^,]*)/.exec(line.trim())
    const mon = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1
    const v = m ? Number(m[4]) : NaN
    if (m && mon >= 0 && m[4] !== '' && Number.isFinite(v))
      out.push({ time: utc(+m[3], mon + 1, +m[1]), value: v })
  }
  if (out.length === 0) throw new Error(`The Bank of England answer for ${code} has no values`)
  return sorted(out)
}

// Eurostat JSON-stat: every dimension but time is fixed by the query, so the flat index is the time index
export async function fetchEurostat(dataset: string, query: string): Promise<Point[]> {
  const json = (await twice(() =>
    getJson(
      `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${dataset}?${query}`,
      { headers: HEADERS },
      TIMEOUT
    )
  )) as {
    id?: string[]
    size?: number[]
    value?: Record<string, number>
    dimension?: Record<string, { category?: { index?: Record<string, number> } }>
  }
  const size = json.size ?? []
  const ti = (json.id ?? []).indexOf('time')
  const index = json.dimension?.time?.category?.index
  if (ti < 0 || !index || size.some((n, i) => i !== ti && n !== 1))
    throw new Error(`The Eurostat answer for ${dataset} is not a single series`)
  const out: Point[] = []
  for (const [period, i] of Object.entries(index)) {
    const m = /^(\d{4})-(\d{2})$/.exec(period)
    const v = json.value?.[String(i)]
    if (m && typeof v === 'number' && Number.isFinite(v))
      out.push({ time: utc(+m[1], +m[2], 1), value: v })
  }
  if (out.length === 0) throw new Error(`The Eurostat answer for ${dataset} has no values`)
  return sorted(out)
}

// Bank of Japan: dates as 20261209 numbers, values with null on holidays
export async function fetchBoj(db: string, code: string): Promise<Point[]> {
  const json = (await twice(() =>
    getJson(
      `https://www.stat-search.boj.or.jp/api/v1/getDataCode?format=json&lang=en&db=${db}&code=${code}&startDate=199801`,
      { headers: HEADERS },
      TIMEOUT
    )
  )) as {
    RESULTSET?: { VALUES?: { SURVEY_DATES?: number[]; VALUES?: (number | null)[] } }[]
  }
  const vals = json.RESULTSET?.[0]?.VALUES
  const dates = vals?.SURVEY_DATES ?? []
  const out: Point[] = []
  dates.forEach((d, i) => {
    const v = vals?.VALUES?.[i]
    if (typeof v === 'number' && Number.isFinite(v))
      out.push({ time: utc(Math.floor(d / 10000), Math.floor(d / 100) % 100, d % 100), value: v })
  })
  if (out.length === 0) throw new Error(`The Bank of Japan answer for ${code} has no values`)
  return sorted(out)
}

// ---- Japan Ministry of Finance: the whole JGB curve in one table ----
const MOF_BASE = 'https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate'
const MOF_HISTORY_MS = 24 * 3600_000 // the file since 1974 (1.2 MB): once a day
const MOF_CURRENT_MS = 3 * 3600_000 // the current month
let mofHistory: { at: number; rows: Map<number, Record<string, number>> } | null = null
let mofCurrent: { at: number; rows: Map<number, Record<string, number>> } | null = null
let mofInflight: Promise<Map<number, Record<string, number>>> | null = null

// "Date,1Y,2Y,…,40Y" then "2026/11/30,1.685,…" ("-" when the tenor did not exist yet); keys become 1yr, 2yr…
function parseMof(text: string): Map<number, Record<string, number>> {
  const lines = text.split(/\r?\n/)
  const at = lines.findIndex((l) => /^Date,/i.test(l))
  if (at < 0) throw new Error('The Ministry of Finance answer is not the JGB yield table')
  const head = lines[at].split(',').map((h) => {
    const m = /^(\d+)Y$/i.exec(h.trim())
    return m ? `${m[1]}yr` : ''
  })
  const out = new Map<number, Record<string, number>>()
  for (const line of lines.slice(at + 1)) {
    const cells = line.split(',')
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec((cells[0] ?? '').trim())
    if (!m) continue
    const rec: Record<string, number> = {}
    head.forEach((h, i) => {
      const v = Number(cells[i])
      if (h && cells[i] !== '' && cells[i] !== '-' && Number.isFinite(v)) rec[h] = v
    })
    if (Object.keys(rec).length > 0) out.set(utc(+m[1], +m[2], +m[3]), rec)
  }
  return out
}

async function mofLoad(): Promise<Map<number, Record<string, number>>> {
  const now = Date.now()
  if (!mofHistory || now - mofHistory.at > MOF_HISTORY_MS) {
    const text = await twice(() =>
      getText(`${MOF_BASE}/historical/jgbcme_all.csv`, { headers: HEADERS }, TIMEOUT)
    )
    mofHistory = { at: now, rows: parseMof(text) }
  }
  if (!mofCurrent || now - mofCurrent.at > MOF_CURRENT_MS) {
    try {
      const text = await getText(`${MOF_BASE}/jgbcme.csv`, { headers: HEADERS }, TIMEOUT)
      mofCurrent = { at: now, rows: parseMof(text) }
    } catch (e) {
      console.warn('[macro] MOF current month:', e instanceof Error ? e.message : e)
    }
  }
  const all = new Map(mofHistory.rows)
  for (const [t, rec] of mofCurrent?.rows ?? []) all.set(t, rec)
  return all
}

export function mofTable(): Promise<Map<number, Record<string, number>>> {
  if (!mofInflight) mofInflight = mofLoad().finally(() => (mofInflight = null))
  return mofInflight
}

export async function fetchMof(col: string): Promise<Point[]> {
  const out: Point[] = []
  for (const [time, rec] of await mofTable())
    if (rec[col] !== undefined) out.push({ time, value: rec[col] })
  if (out.length === 0) throw new Error(`The Ministry of Finance table has no ${col} column`)
  return sorted(out)
}
