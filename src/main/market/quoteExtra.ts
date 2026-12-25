// What the watchlist columns need beyond the candles, for one symbol
export interface QuoteExtra {
  marketCap: number | null
  extPct: number | null
  extPrice?: number | null // last pre-market or after-hours price
  extState: 'pre' | 'post' | null
  price?: BatchPrice
}
// The regular session, from the same answer
export interface BatchPrice {
  last: number
  prevClose: number
  volume: number
  open: number
  high: number
  low: number
  time: number // seconds, UTC
  day: number // midnight UTC of the session's date, as the daily candles are dated
  kind: string // EQUITY, ETF, INDEX...
  name?: string
  exchange?: string
  exchangeCode?: string
  currency?: string
}
