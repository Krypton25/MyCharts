import { net } from 'electron'
import { kvGet, kvSet } from '../cache/kvCache'
import { splitsOf } from '../providers/iex'
import { asArray, asNumber, asRecord } from '../../shared/values'
import CIKS from './ciks.json'

// Shares outstanding of the companies that file quarterly reports in the United States, from the SEC (public, no key):
// one request gives a figure of every company for a quarter. Times the price: the market value of a stock. The numbers of
// the companies by ticker come from tools/company-ciks.mjs, to run again before a release.

const FRAMES = 'https://data.sec.gov/api/xbrl/frames'
const UA = 'MyCharts personal-app'
const FRESH_MS = 24 * 3600_000
const RETRY_MS = 30 * 60_000
const QUARTERS = 4

export const cikOfTicker = (symbol: string): number | undefined =>
  (CIKS as Record<string, number>)[symbol.toUpperCase().replace('-', '.')]

type Held = [shares: number, day: number] // seconds: the splits after that day are not in the figure
interface Table {
  at: number
  byCik: Record<string, Held>
}

// Absent from the frames (classes with different rights, a report without the figure, a company just listed): read by
// hand in the last document of each on 25 December 2026, in shares of the ticker (Berkshire: one A share = 1,500 B)
const BY_HAND: Record<string, number> = {
  'BRK.B': 2.157e9,
  'BRK.A': 1.438e6,
  V: 1.93e9,
  C: 1.655e9,
  ANT: 13.367e9
}

// 2026 Q4, Q3, Q2...
function lastQuarters(count: number): string[] {
  const now = new Date()
  const quarter = now.getUTCFullYear() * 4 + Math.floor(now.getUTCMonth() / 3)
  return Array.from({ length: count }, (_, i) => {
    const q = quarter - i
    return `CY${Math.floor(q / 4)}Q${(q % 4) + 1}`
  })
}

interface Row {
  cik: string
  loc: string
  held: Held
}
async function frame(path: string): Promise<Row[]> {
  const res = await net.fetch(`${FRAMES}/${path}.json`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' }
  })
  if (res.status === 404) return [] // no company has filed for that quarter yet
  if (!res.ok) throw new Error(`SEC EDGAR answered HTTP ${res.status}`)
  return asArray(asRecord(await res.json()).data)
    .map(asRecord)
    .flatMap((x) => {
      const val = asNumber(x.val)
      return val === null || val <= 0
        ? []
        : [
            {
              cik: String(x.cik),
              loc: String(x.loc),
              held: [val, Date.parse(String(x.end)) / 1000] as Held
            }
          ]
    })
}

async function download(): Promise<Table> {
  const byCik: Record<string, Held> = {}
  const quarters = lastQuarters(QUARTERS)
  const seen = new Map<string, { count: number; home: boolean }>()
  // one after the other: the SEC asks for a moderate pace
  for (const q of quarters) {
    for (const { cik, loc, held } of await frame(
      `dei/EntityCommonStockSharesOutstanding/shares/${q}I`
    )) {
      byCik[cik] ??= held
      seen.set(cik, { count: (seen.get(cik)?.count ?? 0) + 1, home: /^(US|CA)-|^-?$/.test(loc) })
    }
  }
  // a foreign company with one report a year is quoted here by receipts, worth several shares or a part of one
  for (const [cik, { count, home }] of seen) if (count < 2 && !home) delete byCik[cik]
  // companies with several classes: the average of the quarter, every class together
  for (const tag of [
    'WeightedAverageNumberOfDilutedSharesOutstanding',
    'WeightedAverageNumberOfSharesOutstandingBasic'
  ])
    for (const q of quarters.slice(1, 3))
      for (const { cik, held } of await frame(`us-gaap/${tag}/shares/${q}`)) byCik[cik] ??= held
  if (Object.keys(byCik).length === 0) throw new Error('SEC EDGAR: no share count')
  return { at: Date.now(), byCik }
}

let table: Table | null = null
let job: Promise<Table> | null = null
let failedAt = 0
async function shares(): Promise<Table> {
  table ??= kvGet<Table>('stock-shares') ?? null
  if (table && (Date.now() - table.at < FRESH_MS || Date.now() - failedAt < RETRY_MS)) return table
  job ??= download()
    .then((t) => {
      kvSet('stock-shares', t)
      return (table = t)
    })
    .catch((e) => {
      failedAt = Date.now()
      if (table) return table
      throw e
    })
    .finally(() => (job = null))
  return job
}

// Shares of each ticker today; the ones not known are left out (funds, foreign companies)
export async function sharesOf(symbols: string[]): Promise<Map<string, number>> {
  const { byCik } = await shares()
  const found = await Promise.all(
    symbols.map(async (symbol): Promise<[string, number][]> => {
      const ticker = symbol.toUpperCase().replace('-', '.')
      if (BY_HAND[ticker]) return [[symbol, BY_HAND[ticker]]]
      const held = byCik[String(cikOfTicker(ticker))]
      if (!held) return []
      const splits = await splitsOf(ticker).catch(() => [])
      return [[symbol, splits.reduce((n, s) => (s.time > held[1] ? n * s.ratio : n), held[0])]]
    })
  )
  return new Map(found.flat())
}
