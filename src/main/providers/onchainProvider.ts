import { ONCHAIN_METRICS, onchainMetric } from '../../shared/onchain'
import type { Candle, SymbolMatch, Timeframe } from '../../shared/types'
import type { CandleBatch, DataProvider } from './types'
import { DAILY_BASED, fromDaily } from './aggregate'

// The on-chain indicators as a data source: each metric is a symbol, so "mvrv-zscore" can be charted,
// put in a watchlist or watched by an alert like a price. One value a day, drawn as a flat candle; weekly and
// longer candles are built from those days (open = first value of the period, close = the last).
export interface OnchainSeriesSource {
  series(
    metric: string,
    days: number
  ): Promise<{ ok: true; points: { t: number; v: number }[] } | { ok: false; error: string }>
}

let store: OnchainSeriesSource | null = null
export function setOnchainSource(s: OnchainSeriesSource): void {
  store = s
}

export const onchainProvider: DataProvider = {
  id: 'onchain',
  name: 'On-chain',
  timeframes: DAILY_BASED, // daily values, grouped by week and month on the fly
  uncachedTimeframes: DAILY_BASED, // the on-chain tables are already the cache
  providesInfo: true,
  listable: true, // the panel's series: the search lists them without typing

  async searchSymbols(query: string, limit: number): Promise<SymbolMatch[]> {
    const q = query.trim().toLowerCase()
    return ONCHAIN_METRICS.filter(
      (m) => !m.hidden && (q === '' || m.id.includes(q) || m.label.toLowerCase().includes(q))
    )
      .slice(0, limit)
      .map((m) => ({ symbol: m.id, name: m.label, exchange: 'On-chain' }))
  },

  async getCandles(symbol: string, timeframe: Timeframe): Promise<CandleBatch> {
    const def = onchainMetric(symbol.toLowerCase())
    if (!def) throw new Error(`Unknown indicator: ${symbol}`)
    if (!store) throw new Error('On-chain storage is not available')
    const res = await store.series(def.id, 9000)
    if (!res.ok) throw new Error(res.error)
    const candles: Candle[] = res.points.map((p) => ({
      time: p.t,
      open: p.v,
      high: p.v,
      low: p.v,
      close: p.v,
      volume: 0
    }))
    return {
      candles: fromDaily(candles, timeframe),
      hasMore: false,
      info: { name: def.label, exchange: 'On-chain' }
    }
  }
}
