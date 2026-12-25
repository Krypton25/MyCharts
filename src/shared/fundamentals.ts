// Key figures and news of one symbol, for the detail strip under the watchlist.
// Stocks: everything comes from the same free Equities endpoints the app already uses (crypto headlines: news.ts); the figures are kept in the
// database (they move once a day at most), the news are not.

export interface EarningsPoint {
  date: number // seconds
  actual: number | null
  estimate: number | null
  source?: 'equities' | 'edgar' // edgar: reported (GAAP) EPS from the SEC filings, no estimate
  derived?: boolean // edgar fourth quarter: the fiscal year minus its first three quarters
}

// One quarter of the income statement. Net margin = netIncome / revenue.
export interface IncomePoint {
  date: number // seconds, last day of the quarter
  revenue: number | null
  netIncome: number | null
  source?: 'equities' | 'edgar'
  derived?: boolean // edgar fourth quarter: the fiscal year minus its first three quarters
}

export interface Fundamentals {
  providerId: string
  symbol: string
  fetchedAt: number
  name?: string
  exchange?: string
  currency?: string
  marketCap?: number
  sharesFloat?: number
  sharesOutstanding?: number
  // Short interest, as reported twice a month by the exchanges (FINRA); Equities gives the last settlement date
  sharesShort?: number
  sharesShortPrior?: number // the report before
  shortPctFloat?: number // in %
  shortRatio?: number // days to cover: shares short / average daily volume
  shortDate?: number // seconds, settlement date of the report
  peTtm?: number
  psTtm?: number
  epsTtm?: number
  ebitda?: number // trailing twelve months, in the listing currency
  beta?: number
  dividendYield?: number // annualised, in %
  dividendRate?: number
  nextEarnings?: number // seconds
  nextEarningsEps?: number // what analysts expect
  sector?: string
  industry?: string
  earningsHistory?: EarningsPoint[] // oldest first: SEC EDGAR quarters, then the ones Equities keeps
  incomeHistory?: IncomePoint[] // oldest first: SEC EDGAR quarters, Equities's for the quarters EDGAR lacks
  fiscalYearEnd?: number // seconds, last day of the latest fiscal year (SEC EDGAR), to group the quarters
  fiscalYear?: number // the year the company calls it: 2025 for GameStop's year to January 2026, 2026 for NVIDIA's
  partial?: boolean // some modules did not answer
  schema?: number // fields version: an older cached copy is fetched again before its TTL
}

export interface NewsItem {
  title: string
  url: string
  publisher?: string
  time?: number // seconds
  summary?: string // first lines, when the source gives them (crypto feeds)
}

export type FundamentalsResponse = { ok: true; data: Fundamentals } | { ok: false; error: string }
export type NewsResponse = { ok: true; items: NewsItem[] } | { ok: false; error: string }
