import type { Candle, SearchFilter, SymbolInfo, SymbolMatch, Timeframe } from '../../shared/types'

export interface CandleBatch {
  candles: Candle[] // sorted oldest first
  hasMore: boolean // true if even older candles may exist
  gap?: boolean // some bars between `since` and the first of these were not received
  info?: SymbolInfo // name, exchange, currency (if the source provides them)
}

export interface GetCandlesOptions {
  maxCandles?: number
  before?: number // only candles older than this time (seconds)
  since?: number // only candles from this time (seconds) onwards
  extendedHours?: boolean // include the pre-market and after-hours sessions (Equities and IEX, intraday)
  background?: boolean // nobody is waiting for it: it lets the others go first (Equities)
}

// The symbols of a source, as a list that can be searched here
export interface SymbolList {
  complete: boolean // false: the source knows more symbols than the list, its search stays needed
  load(force?: boolean): Promise<SymbolMatch[]> // `force`: downloaded again, and an error if that fails
  pick(
    items: SymbolMatch[],
    query: string,
    limit: number,
    filters?: Record<string, string>
  ): SymbolMatch[]
}

export interface DataProvider {
  id: string
  name: string
  timeframes: Timeframe[]
  uncachedTimeframes?: Timeframe[] // timeframes the cache must not store (computed on the fly)
  providesInfo?: boolean // getCandles returns `info`
  delayMin?(symbol: string, exchangeCode?: string): number | undefined // delay known for one symbol
  quoteVolume?: boolean // its candles carry the volume in the quote currency
  listable?: boolean // the source has few symbols: searching with an empty query lists them
  historyLimitDays?(timeframe: Timeframe): number | null // how far back the source goes (null = unlimited)
  searchFilters?: SearchFilter[] // filters the search understands (shown in the UI)
  keyFields?: { id: string; label: string }[] // API key fields the source needs (Settings > Data sources)
  isConfigured?(): boolean // false while a needed API key is missing
  // best matches first; `query` may be empty when a filter is active (the source decides if it can list)
  searchSymbols?(
    query: string,
    limit: number,
    filters?: Record<string, string>
  ): Promise<SymbolMatch[]>
  // told at the start the symbols of the local index (the case of the pool addresses, lost by the charts)
  remember?: (symbols: string[]) => void
  symbolList?: SymbolList // sources that publish their list of symbols (used by the local symbol index)
  // Does this result pass the filters? Also used on the offline results (taken from the cache)
  matchesFilters?(match: SymbolMatch, filters: Record<string, string>): boolean
  getCandles(
    symbol: string,
    timeframe: Timeframe,
    options?: GetCandlesOptions
  ): Promise<CandleBatch>
}
