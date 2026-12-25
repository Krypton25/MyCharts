import type { Timeframe } from './types'

// Request for the latest candles of a chart in Live mode
export interface LiveCandlesRequest {
  providerId: string
  symbol: string
  timeframe: Timeframe
  since: number // seconds (UTC): candles from this time on (the chart passes 3 bars before its last one)
  limit?: number // most candles returned (default 50, at most MAX_LIVE_LIMIT): the overview tiles ask for a few days
}

export const MAX_LIVE_LIMIT = 2000
// In the error of a source that is rate-limiting the app (HTTP 429): the chart shows it in a bubble
export const RATE_LIMITED = 'HTTP 429'
