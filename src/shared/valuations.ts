// US stock market valuation gauges of the Market overview (US tab), each with where it stands in its own history.

export type ValuationId = 'buffett' | 'cape' | 'pe' | 'erp' | 'ecy' | 'dy'

export interface ValuationMetric {
  id: ValuationId
  value: number // in the unit of the gauge: % for buffett / erp / ecy / dy, a ratio for cape / pe
  asOf: number // seconds: the day (or month) of the latest input
  mean: number // historical average, same unit
  rank: number // 0..1: share of the history below the current value
  since: number // first year of the history used
  richWhenHigh: boolean // true: a high value means an expensive market (red); false: a high value means cheap
}

export interface Valuations {
  fetchedAt: number
  metrics: ValuationMetric[]
  errors: string[] // the gauges that could not be computed, and why
}

export type ValuationsResponse = { ok: true; data: Valuations } | { ok: false; error: string }
