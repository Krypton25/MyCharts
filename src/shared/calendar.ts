// Types shared by main, preload and renderer for the calendar panel.

export type EventImpact = 'high' | 'medium' | 'low' | 'holiday'

export interface EconomicEvent {
  id: string
  time: number // ms since epoch
  country: string // currency code (USD, EUR...) or "All"
  title: string
  impact: EventImpact
  forecast: string
  previous: string
  actual?: string // released value, when the source gives it (Equities, past events)
}

export type EconomicResponse =
  | { ok: true; events: EconomicEvent[]; fetchedAt: number; stale: boolean }
  | { ok: false; error: string }

export interface EarningsEvent {
  symbol: string
  time: number // ms since epoch (start of the announcement window)
  epsEstimate: number | null
  revenueEstimate: number | null
  expected?: true // not announced: a year after the results of the same quarter (public edition)
}

export type EarningsResponse =
  { ok: true; events: EarningsEvent[]; errors: number } | { ok: false; error: string }
