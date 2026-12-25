import type { EarningsPoint, IncomePoint } from './fundamentals'

// Quarterly figures (EPS, income statement) gathered into the period the detail strip shows: quarters, half years
// or fiscal years. Half years and years are the sum of their quarters, shown only when every quarter of them is
// there; a sum is known only when every quarter of it has the value.

export type EpsPeriod = 'Q' | 'H' | 'Y'

interface Period {
  key: string
  label: string // short, under the bar
  title: string // full name of the period
  end: number // seconds, last day of the period
}

export interface EpsBar extends Period {
  actual: number | null
  estimate: number | null
  gaap: boolean // some of it comes from the SEC filings
  derived: boolean // some of it is a fourth quarter worked out from the year
}

export interface IncomeBar extends Period {
  revenue: number | null
  netIncome: number | null
  margin: number | null // net income / revenue, in %
  sec: boolean // some of it comes from the SEC filings (else Equities)
  derived: boolean
}

const DAY = 86_400
const QUARTER = (365.25 / 4) * DAY
const round4 = (v: number): number => Math.round(v * 10_000) / 10_000
const month = (sec: number): string =>
  new Date(sec * 1000).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
const yy = (year: number): string => `'${String(year).slice(-2)}`

// The calendar year a fiscal year ends in: one closed in the first days of January belongs to the year before
export const yearOfEnd = (end: number): number => new Date((end - 10 * DAY) * 1000).getUTCFullYear()

// The latest fiscal year known: its last day, and the year the company calls it (the one it ends in when not known)
export interface FiscalYear {
  end?: number
  name?: number
}

// Fiscal year and quarter of a quarter ending on `end`
const fiscalOf = (end: number, fyEnd: number, fyName: number): { fy: number; q: number } => {
  const k = Math.round((fyEnd - end) / QUARTER) // quarters before that year end, negative after it
  return {
    fy: fyName - Math.floor(k / 4),
    q: 4 - (((k % 4) + 4) % 4)
  }
}

// Sum of the values, when every one is known
const sum = (v: (number | null)[]): number | null =>
  v.every((x): x is number => x !== null) ? round4(v.reduce((s, x) => s + x, 0)) : null

// The quarters grouped by period, oldest first, each group with its period names
function periods<T extends { date: number }>(
  points: T[],
  period: EpsPeriod,
  fiscal: FiscalYear
): (Period & { items: T[] })[] {
  if (points.length === 0) return []
  const last = points[points.length - 1].date
  // Without SEC filings the fiscal year is taken as the calendar year
  const fyEnd = fiscal.end ?? Date.UTC(new Date(last * 1000).getUTCFullYear(), 11, 31) / 1000
  const fyName = (fiscal.end !== undefined && fiscal.name) || yearOfEnd(fyEnd)
  const tagged = points.map((p) => ({ p, ...fiscalOf(p.date, fyEnd, fyName) }))
  if (period === 'Q')
    return tagged.map(({ p, fy, q }) => ({
      key: String(p.date),
      label: `${month(p.date)} ${yy(new Date(p.date * 1000).getUTCFullYear())}`,
      title: `Q${q} FY${fy}`,
      end: p.date,
      items: [p]
    }))
  const size = period === 'H' ? 2 : 4
  const groups = new Map<string, typeof tagged>()
  for (const x of tagged) {
    const key = period === 'H' ? `${x.fy}H${x.q <= 2 ? 1 : 2}` : `${x.fy}`
    groups.set(key, [...(groups.get(key) ?? []), x])
  }
  return [...groups.entries()]
    .filter(([, g]) => new Set(g.map((x) => x.q)).size === size)
    .map(([key, g]) => {
      const fy = g[0].fy
      const half = g[0].q <= 2 ? 1 : 2
      return {
        key,
        label: period === 'H' ? `H${half} ${yy(fy)}` : `FY${yy(fy)}`,
        title: period === 'H' ? `H${half} FY${fy}` : `FY${fy}`,
        end: Math.max(...g.map((x) => x.p.date)),
        items: g.map((x) => x.p)
      }
    })
    .sort((a, b) => a.end - b.end)
}

export const epsBars = (points: EarningsPoint[], period: EpsPeriod, fiscal: FiscalYear): EpsBar[] =>
  periods(points, period, fiscal).map(({ items, ...p }) => ({
    ...p,
    actual: sum(items.map((x) => x.actual)),
    estimate: sum(items.map((x) => x.estimate)),
    gaap: items.some((x) => x.source === 'edgar'),
    derived: items.some((x) => x.derived === true)
  }))

export const incomeBars = (
  points: IncomePoint[],
  period: EpsPeriod,
  fiscal: FiscalYear
): IncomeBar[] =>
  periods(points, period, fiscal).map(({ items, ...p }) => {
    const revenue = sum(items.map((x) => x.revenue))
    const netIncome = sum(items.map((x) => x.netIncome))
    return {
      ...p,
      revenue,
      netIncome,
      margin:
        revenue !== null && netIncome !== null && revenue > 0 ? (netIncome / revenue) * 100 : null,
      sec: items.some((x) => x.source === 'edgar'),
      derived: items.some((x) => x.derived === true)
    }
  })
