export type BuiltinTimeframe =
  | '1m'
  | '5m'
  | '15m'
  | '30m'
  | '1h'
  | '2h'
  | '4h'
  | '6h'
  | '12h'
  | '1d'
  | '1w'
  | '1M'
  | '3M'
  | '6M'
  | '1Y'

// Custom timeframes ("7m", "90m", "3d"): built from a base timeframe of the source by merging bars (see shared/timeframes.ts)
export type Timeframe = BuiltinTimeframe | `${number}${'m' | 'h' | 'd'}`

export interface Candle {
  time: number // seconds since epoch (UTC)
  open: number
  high: number
  low: number
  close: number
  volume: number
  quoteVolume?: number // traded value in the quote currency, when the source gives it (shared/quoteVolume.ts)
  quoteEstimated?: boolean // `quoteVolume` is volume x price
  baseVolume?: number // `volume` is in the quote currency at this source: the base volume, estimated
}

export interface CandlesRequest {
  providerId: string
  symbol: string
  timeframe: Timeframe
  before?: number // if set: load candles OLDER than this time (seconds)
  maxAgeSec?: number // the cache is refreshed when older than this (default 60): the watchlist's fast refresh rates
  quoteVolume?: boolean // cached bars without quote volume are asked again to the source
  bars?: number // the latest ones only (a quote reads a month of a history of thousands)
  background?: boolean // nobody is waiting for it (quotes of a list, launch build)
}

// Notices shown next to the chart (the renderer turns them into translated text)
export type Warning = { code: 'offline' } | { code: 'limitedHistory'; days: number }

// Descriptive data about an instrument, when the source provides it
export interface SymbolInfo {
  name?: string
  exchange?: string
  currency?: string
  quoteType?: string // source code of the instrument kind, e.g. "EQUITY" (used by the search filters)
  exchangeCode?: string // source code of the exchange, e.g. "TOR"
  delayMin?: number // delay the source announces for this symbol, minutes (0 = real time; absent = unknown)
}

export type CandlesResponse =
  | {
      ok: true
      candles: Candle[]
      hasMore: boolean
      warnings?: Warning[]
      info?: SymbolInfo
      gap?: boolean // Live: bars are missing before these, the series is to be loaded again
      oldAt?: number // the source did not answer: time (ms) of the copy given instead
    }
  | { ok: false; error: string }

// A filter a source offers in the symbol search (the UI draws it from this description)
export interface SearchFilterOption {
  value: string // '' = no filtering
  label: string
}

export interface SearchFilter {
  id: string // key used in SymbolSearchRequest.filters
  label: string
  options: SearchFilterOption[]
}

export interface ProviderInfo {
  id: string
  name: string
  timeframes: Timeframe[] // what this provider can serve
  searchFilters?: SearchFilter[] // filters offered in the symbol search
  available?: boolean // false when the source needs an API key that is not set yet
  listable?: boolean // few symbols: choosing this source alone lists them all, without typing
  needsKey?: boolean // true if the source needs an API key (Settings)
  keyFields?: { id: string; label: string }[] // the fields of that key (the values never leave the main process)
}

// A service that only needs a key (no symbols to search): shown in Settings > Data sources
export interface ServiceInfo {
  id: string
  name: string
  available: boolean
  keyFields: { id: string; label: string }[]
}

// Sets the API key of a source (empty values clear it)
export interface ProviderKeysRequest {
  providerId: string
  values: Record<string, string>
}

// Symbol search
export interface SymbolMatch {
  symbol: string
  name?: string
  exchange?: string
  type?: string // e.g. "Equity", "ETF", "Currency"
  quoteType?: string // source code of the kind, e.g. "EQUITY" (filters)
  exchangeCode?: string // source code of the exchange, e.g. "TOR" (filters)
}

export interface SymbolSearchRequest {
  providerId: string
  query: string
  filters?: Record<string, string> // filter id -> chosen value (empty = no filter)
}

export type SymbolSearchResponse =
  { ok: true; results: SymbolMatch[] } | { ok: false; error: string }
