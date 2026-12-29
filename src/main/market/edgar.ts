import { net } from 'electron'
import { chartEvents } from './marketExtras'
import { kvGet, kvSet } from '../cache/kvCache'
import type { EarningsRelease, EarningsReleasesResponse } from '../../shared/earningsMoves'
import type { EarningsPoint, IncomePoint } from '../../shared/fundamentals'
import { cikOfTicker } from './shares'
import type { NewsItem } from '../../shared/fundamentals'
import { yearOfEnd } from '../../shared/earnings'
import { asArray, asRecord, errorText } from '../../shared/values'

// SEC EDGAR, no key: what US-listed companies reported in their filings, quarter by quarter: EPS (GAAP),
// revenue and net income. Its fair-access policy asks for a descriptive User-Agent and at most 10 requests a
// second: the requests of a symbol (about 9) go one after the other.
const UA = 'MyCharts personal-app'
const DAY = 86_400
const YEARS_KEPT = 10 // the splits known to Equities go back 10 years: older EPS could not be adjusted

// Revenue moved between tags over the years (ASC 606 in 2018, banks net of interest expense): every one is read
const REVENUE_TAGS = [
  'RevenueFromContractWithCustomerExcludingAssessedTax',
  'Revenues',
  'RevenuesNetOfInterestExpense',
  'SalesRevenueNet',
  'RevenueFromContractWithCustomerIncludingAssessedTax'
]
const NET_INCOME_TAGS = ['NetIncomeLoss', 'ProfitLoss']
const EPS_TAGS = ['EarningsPerShareDiluted', 'EarningsPerShareBasic']

const round4 = (v: number): number => Math.round(v * 10_000) / 10_000

const cikCache = new Map<string, string | null>()

async function getJson(url: string): Promise<unknown> {
  const res = await net.fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`SEC EDGAR answered HTTP ${res.status}`)
  return res.json()
}

// EDGAR's own search box answers ticker -> company number (CIK) without the bulk ticker file
export async function cikOf(symbol: string): Promise<string | null> {
  const s = symbol.toUpperCase()
  const hit = cikCache.get(s)
  if (hit !== undefined) return hit
  const known = cikOfTicker(s)
  if (known !== undefined) return String(known).padStart(10, '0')
  const raw = asRecord(
    await getJson(`https://efts.sec.gov/LATEST/search-index?keysTyped=${encodeURIComponent(s)}`)
  )
  const found = asArray(asRecord(raw.hits).hits)
    .map(asRecord)
    .find((h) =>
      String(asRecord(h._source).tickers ?? '')
        .split(/,\s*/)
        .some((x) => x.toUpperCase() === s)
    )
  const cik = found ? String(found._id).padStart(10, '0') : null
  cikCache.set(s, cik)
  return cik
}

interface Fact {
  start: number // seconds
  end: number
  val: number
  filed: number
}

// The fiscal year an annual report covers, and what the company calls it
interface NamedYear {
  end: number
  name: number
}

const toSec = (v: unknown): number => Date.parse(String(v)) / 1000
const days = (f: Fact): number => (f.end - f.start) / DAY
const isYear = (f: Fact): boolean => days(f) >= 350 && days(f) <= 380

// The values of the first tags that have some (in that order, all of them when `merge`), one per period:
// a later filing (a restatement, a comparative after a split) wins. With them, the year each annual report is about.
async function conceptFacts(
  cik: string,
  tags: readonly string[],
  unit: (key: string) => boolean,
  merge: boolean
): Promise<{ facts: Fact[]; years: NamedYear[] }> {
  const byPeriod = new Map<string, Fact>()
  const byReport = new Map<string, NamedYear>()
  for (const tag of tags) {
    const units = asRecord(
      asRecord(
        await getJson(`https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/us-gaap/${tag}.json`)
      ).units
    )
    const key = Object.keys(units).find(unit)
    for (const x of key ? asArray(units[key]).map(asRecord) : []) {
      const f = {
        start: toSec(x.start),
        end: toSec(x.end),
        val: Number(x.val),
        filed: toSec(x.filed)
      }
      if (![f.start, f.end, f.val, f.filed].every(Number.isFinite)) continue
      // a report also recalls the years before its own: the latest one is what it is about
      const report = String(x.accn)
      if (isYear(f) && /^(10-K|20-F|40-F)/.test(String(x.form)))
        if (f.end > (byReport.get(report)?.end ?? 0))
          byReport.set(report, { end: f.end, name: Number(x.fy) })
      const k = `${f.start}|${f.end}`
      const prior = byPeriod.get(k)
      if (!prior || f.filed > prior.filed) byPeriod.set(k, f)
    }
    if (!merge && byPeriod.size > 0) break
  }
  return { facts: [...byPeriod.values()], years: [...byReport.values()] }
}

// How the company names its fiscal years, against the calendar year they end in (yearOfEnd): 0 for most, -1 for those
// that keep the year they start in (GameStop: the year to January 2026 is fiscal 2025, where NVIDIA says 2026). Each
// annual report gives its year, sometimes wrongly: the most frequent answer of the last ones wins.
const NAMED_YEARS = 5
function yearShift(years: NamedYear[]): number {
  const shifts = years
    .map((y) => ({ end: y.end, shift: y.name - yearOfEnd(y.end) }))
    .filter((y) => y.shift === 0 || y.shift === -1)
    .sort((a, b) => b.end - a.end)
    .slice(0, NAMED_YEARS)
    .map((y) => y.shift)
  return shifts.filter((s) => s === -1).length > shifts.length / 2 ? -1 : 0
}

interface Quarter {
  end: number
  val: number
  derived: boolean
}

// Quarters of the last YEARS_KEPT years, oldest first. The fourth quarter is rarely filed on its own: it is the
// year minus the three quarters before it (flagged as derived).
function quarterly(facts: Fact[]): { quarters: Quarter[]; fiscalYearEnd?: number } {
  const quarters = facts.filter((f) => days(f) >= 80 && days(f) <= 100)
  const years = facts.filter(isYear)
  const derived: Fact[] = years.flatMap((y) => {
    const inside = quarters.filter((q) => q.start >= y.start - 5 * DAY && q.end <= y.end + 5 * DAY)
    if (inside.length !== 3 || inside.some((q) => Math.abs(q.end - y.end) < 10 * DAY)) return []
    return [
      {
        start: Math.max(...inside.map((q) => q.end)) + DAY,
        end: y.end,
        val: y.val - inside.reduce((sum, q) => sum + q.val, 0),
        filed: y.filed
      }
    ]
  })
  const since = Date.now() / 1000 - YEARS_KEPT * 365.25 * DAY
  return {
    quarters: [
      ...quarters.map((f) => ({ end: f.end, val: f.val, derived: false })),
      ...derived.map((f) => ({ end: f.end, val: f.val, derived: true }))
    ]
      .filter((q) => q.end >= since)
      .sort((a, b) => a.end - b.end),
    fiscalYearEnd: years.length ? Math.max(...years.map((y) => y.end)) : undefined
  }
}

// "10:1" -> 10 (new shares per old share)
const splitFactor = (ratio: string | undefined): number => {
  const [a, b] = String(ratio ?? '')
    .split(':')
    .map(Number)
  return a > 0 && b > 0 ? a / b : 1
}

// EPS quarters, each value divided by the splits after its filing (the year and its quarters may have been filed
// on either side of a split, so they are adjusted before the fourth quarter is worked out). No split list (Equities
// refused): no EDGAR EPS, since unadjusted values from before a split would be off by its ratio.
async function epsQuarters(symbol: string, cik: string): Promise<EarningsPoint[]> {
  const { facts } = await conceptFacts(cik, EPS_TAGS, (k) => k.endsWith('/shares'), false)
  if (facts.length === 0) return []
  const splits = (await chartEvents(symbol))
    .filter((e) => e.kind === 'split')
    .map((e) => ({ time: e.time, factor: splitFactor(e.ratio) }))
  const adjusted = facts.map((f) => ({
    ...f,
    val: splits.filter((s) => s.time > f.filed).reduce((v, s) => v / s.factor, f.val)
  }))
  return quarterly(adjusted).quarters.map((q) => ({
    date: q.end,
    actual: round4(q.val),
    estimate: null,
    source: 'edgar',
    ...(q.derived ? { derived: true } : {})
  }))
}

// Revenue and net income by quarter, in the currency of the filing (USD for nearly all)
async function incomeQuarters(
  cik: string
): Promise<Omit<EdgarData, 'eps' | 'income'> & { points: IncomePoint[] }> {
  const currency = (k: string): boolean => /^[A-Z]{3}$/.test(k)
  const sales = await conceptFacts(cik, REVENUE_TAGS, currency, true)
  const profit = await conceptFacts(cik, NET_INCOME_TAGS, currency, false)
  const revenue = quarterly(sales.facts)
  const income = quarterly(profit.facts)
  const ends = [...new Set([...revenue.quarters, ...income.quarters].map((q) => q.end))].sort(
    (a, b) => a - b
  )
  const at = (list: Quarter[], end: number): Quarter | undefined =>
    list.find((q) => Math.abs(q.end - end) < 10 * DAY)
  const points = ends
    .filter((end, i) => i === 0 || end - ends[i - 1] >= 10 * DAY) // one point per quarter
    .map((end): IncomePoint => {
      const r = at(revenue.quarters, end)
      const n = at(income.quarters, end)
      return {
        date: end,
        revenue: r?.val ?? null,
        netIncome: n?.val ?? null,
        source: 'edgar',
        ...(r?.derived || n?.derived ? { derived: true } : {})
      }
    })
  const fiscalYearEnd = revenue.fiscalYearEnd ?? income.fiscalYearEnd
  return {
    points,
    fiscalYearEnd,
    fiscalYear:
      fiscalYearEnd === undefined
        ? undefined
        : yearOfEnd(fiscalYearEnd) + yearShift(profit.years.length > 0 ? profit.years : sales.years)
  }
}

export interface EdgarData {
  eps: EarningsPoint[]
  income: IncomePoint[]
  fiscalYearEnd?: number // seconds, last day of the latest fiscal year filed
  fiscalYear?: number // the year the company calls it
}

export async function edgarData(symbol: string): Promise<EdgarData> {
  const cik = await cikOf(symbol)
  if (!cik) return { eps: [], income: [] }
  const eps = await epsQuarters(symbol, cik).catch((): EarningsPoint[] => [])
  const { points, ...fiscal } = await incomeQuarters(cik)
  return { eps, income: points, ...fiscal }
}

// Dividend of a year at the pace of the last quarter, in dollars a share. The quarter alone: some reports repeat its
// figure as the total of the year (Visa).
const DIVIDEND_TAGS = [
  'CommonStockDividendsPerShareDeclared',
  'CommonStockDividendsPerShareCashPaid'
]
export async function dividendsPerShare(symbol: string): Promise<number | undefined> {
  const cik = await cikOf(symbol)
  if (!cik) return undefined
  const recent = Date.now() / 1000 - 200 * DAY
  const lists = await Promise.all(
    DIVIDEND_TAGS.map((tag) =>
      conceptFacts(cik, [tag], (k) => k === 'USD/shares', false).catch(() => ({ facts: [] }))
    )
  )
  const last = lists
    .flatMap(({ facts }) => facts)
    .filter((f) => days(f) >= 80 && days(f) <= 100 && f.end > recent)
    .sort((a, b) => a.end - b.end)
    .at(-1)
  if (!last) return undefined
  const splits = (await chartEvents(symbol)).filter((s) => s.kind === 'split' && s.time > last.end)
  return splits.reduce((v, s) => v / splitFactor(s.ratio), last.val * 4)
}

// What the company filed lately, in place of headlines: results, events, ownership... (public documents)
const FORMS: Record<string, string> = {
  '10-K': 'Annual report',
  '10-Q': 'Quarterly report',
  '20-F': 'Annual report',
  '6-K': 'Report of a foreign company',
  'DEF 14A': 'Proxy statement',
  '8-K': 'Event'
}
const ITEMS: Record<string, string> = {
  '1.01': 'Material agreement',
  '1.02': 'End of a material agreement',
  '1.03': 'Bankruptcy',
  '1.05': 'Cybersecurity incident',
  '2.01': 'Acquisition or disposal completed',
  '2.02': 'Results',
  '2.03': 'New financial obligation',
  '2.05': 'Restructuring costs',
  '2.06': 'Impairment',
  '3.01': 'Listing notice',
  '3.02': 'Unregistered sale of shares',
  '4.01': 'Change of auditor',
  '4.02': 'Past results no longer reliable',
  '5.02': 'Change of directors or officers',
  '5.07': 'Vote of the shareholders',
  '7.01': 'Announcement',
  '8.01': 'Other event'
}
export async function recentFilings(symbol: string, limit: number): Promise<NewsItem[]> {
  const cik = await cikOf(symbol)
  if (!cik) return []
  const raw = asRecord(await getJson(`https://data.sec.gov/submissions/CIK${cik}.json`))
  const recent = asRecord(asRecord(raw.filings).recent)
  const [forms, items, accepted, numbers, documents] = [
    recent.form,
    recent.items,
    recent.acceptanceDateTime,
    recent.accessionNumber,
    recent.primaryDocument
  ].map(asArray)
  return forms
    .flatMap((form, i): NewsItem[] => {
      const kind = FORMS[String(form)]
      if (!kind) return []
      const about = String(items[i] ?? '')
        .split(',')
        .flatMap((x) => ITEMS[x] ?? [])
      return [
        {
          title: `${String(form)}: ${about.length > 0 ? about.join(', ') : kind}`,
          url: `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${String(numbers[i]).replaceAll('-', '')}/${String(documents[i])}`,
          publisher: 'SEC EDGAR',
          time: toSec(accepted[i]) || undefined
        }
      ]
    })
    .slice(0, limit)
}

const RELEASES_KEPT = 12 // three years
const OLDER_PAGES = 4
const RELEASES_FRESH_MS = 12 * 3600_000

// The releases of one page of filings (parallel lists), newest first
function releasesIn(page: Record<string, unknown>): EarningsRelease[] {
  const [items, accepted, days] = [page.items, page.acceptanceDateTime, page.reportDate].map(
    asArray
  )
  return asArray(page.form).flatMap((form, i): EarningsRelease[] => {
    const at = toSec(accepted[i])
    const isRelease = form === '8-K' && String(items[i]).split(',').includes('2.02')
    return isRelease && Number.isFinite(at) ? [{ accepted: at, day: String(days[i]) }] : []
  })
}

async function fetchReleases(symbol: string): Promise<EarningsRelease[]> {
  const cik = await cikOf(symbol)
  if (!cik) return []
  const url = (file: string): string => `https://data.sec.gov/submissions/${file}`
  const filings = asRecord(asRecord(await getJson(url(`CIK${cik}.json`))).filings)
  let found = releasesIn(asRecord(filings.recent))
  // A bank files thousands of documents a year: its first page does not go back three years
  const older = asArray(filings.files).map((f) => String(asRecord(f).name))
  for (const file of found.length > 0 ? older.slice(0, OLDER_PAGES) : []) {
    if (found.length >= RELEASES_KEPT) break
    found = [...found, ...releasesIn(asRecord(await getJson(url(file))))]
  }
  return found.slice(0, RELEASES_KEPT)
}

// When a company published its last results: its 8-K filings with item 2.02 (Results of Operations), newest first.
// Empty for a fund or a company that does not file them (most foreign ones). The copy kept answers when the source
// does not.
export async function earningsReleases(symbol: string): Promise<EarningsReleasesResponse> {
  const key = `earnings-releases:${symbol.toUpperCase()}`
  const kept = kvGet<{ at: number; releases: EarningsRelease[] }>(key)
  if (kept && Date.now() - kept.at < RELEASES_FRESH_MS) return { ok: true, releases: kept.releases }
  try {
    const releases = await fetchReleases(symbol)
    kvSet(key, { at: Date.now(), releases })
    return { ok: true, releases }
  } catch (e) {
    return kept ? { ok: true, releases: kept.releases } : { ok: false, error: errorText(e) }
  }
}
