// Two small things Equities gives away for free and that live next to the chart:
// the corporate events drawn under the bars, and the options chain of the side panel.

export type ChartEventKind = 'dividend' | 'split' | 'earnings'

export interface ChartEvent {
  time: number // seconds, snapped to the bar by the chart
  kind: ChartEventKind
  text: string // what the marker says when hovered
  amount?: number // dividend paid, per share
  ratio?: string // split, as Equities writes it ("4:1")
  epsActual?: number
  epsEstimate?: number
}

export type ChartEventsResponse =
  { ok: true; events: ChartEvent[]; fetchedAt: number } | { ok: false; error: string }

export interface OptionQuote {
  strike: number
  lastPrice?: number
  bid?: number
  ask?: number
  change?: number
  percentChange?: number
  volume?: number
  openInterest?: number
  impliedVolatility?: number
  inTheMoney?: boolean
  contractSymbol?: string
}

export interface OptionChain {
  symbol: string
  underlyingPrice?: number
  currency?: string
  expirations: number[] // seconds, every expiry Equities lists
  expiration: number // the one in `calls` and `puts`
  calls: OptionQuote[]
  puts: OptionQuote[]
}

export type OptionChainResponse = { ok: true; chain: OptionChain } | { ok: false; error: string }
