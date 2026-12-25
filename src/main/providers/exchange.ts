import { barSeconds } from '../../shared/timeframes'
import type { Candle, SearchFilter, Timeframe } from '../../shared/types'
import { listSearch } from './listSearch'
import { pageBack, type PageRange } from './pageBack'
import type { DataProvider } from './types'

// A crypto exchange as a data source. Each one only says how it is asked for a page of candles; paging back in the
// history, catching up since the last known bar and the limits are the same for all.

interface ExchangeDef<I> {
  id: string
  name: string
  intervals: Partial<Record<Timeframe, I>> // value the source gives to each timeframe
  page: (symbol: string, interval: I, range: PageRange) => Promise<Candle[]> // oldest first
  pageSize: number | ((latest: boolean) => number)
  maxCandles?: number // most candles of one load, for the sources paged by small steps
  windowed?: boolean // asked by time window: an empty one may only be a night without a trade
  kept?: number // candles the source keeps, when it is not the whole history
  historyLimitDays?: (tf: Timeframe) => number | null
  quoteVolume?: boolean
  quotes?: string[] // quote currencies offered as a search filter
  searchFilters?: SearchFilter[] // instead of the filter made from `quotes`
  search?: Parameters<typeof listSearch>[0] // absent: the provider brings its own
}

export const quoteFilter = (quotes: string[]): SearchFilter => ({
  id: 'quote',
  label: 'Quote',
  options: [{ value: '', label: 'All' }, ...quotes.map((q) => ({ value: q, label: q }))]
})

export function makeExchange<I>(def: ExchangeDef<I>): DataProvider {
  const sizeOf = typeof def.pageSize === 'number' ? () => def.pageSize as number : def.pageSize

  return {
    id: def.id,
    name: def.name,
    quoteVolume: def.quoteVolume ?? true,
    timeframes: Object.keys(def.intervals) as Timeframe[],
    historyLimitDays: def.historyLimitDays,
    searchFilters: def.searchFilters ?? [quoteFilter(def.quotes ?? [])],
    ...(def.search ? listSearch(def.search) : {}),
    async getCandles(symbol, timeframe, options = {}) {
      const { maxCandles = 5000, before, since } = options
      const interval = def.intervals[timeframe]
      if (interval === undefined)
        throw new Error(`${def.name} does not support timeframe ${timeframe}`)
      const pair = symbol.toUpperCase()
      const batch = await pageBack({
        page: (range) => def.page(pair, interval, range),
        sizeOf,
        max: Math.min(maxCandles, def.maxCandles ?? Infinity),
        before,
        since,
        windowSec: def.windowed ? sizeOf(true) * (barSeconds(timeframe) ?? 60) : undefined
      })
      if (since === undefined) return batch
      // the bar at `since` is known: not reached, some bars in between were never received
      const first = batch.candles[0]
      const cut = batch.hasMore || batch.candles.length >= (def.kept ?? Infinity)
      return {
        candles: batch.candles.filter((c) => c.time >= since),
        hasMore: false,
        gap: cut && first !== undefined && first.time > since
      }
    }
  }
}
