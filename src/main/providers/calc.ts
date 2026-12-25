import {
  CALC_PROVIDER,
  collectSymbols,
  evalExpr,
  legKey,
  parseExpr,
  type Expr
} from '../../shared/expr'
import { getProvider } from './index'
import { aggregateCandles } from './aggregate'
import type { CalendarPeriod } from '../../shared/timeframes'
import type { Candle, CandlesRequest, CandlesResponse, Timeframe } from '../../shared/types'
import type { CandleBatch, DataProvider, GetCandlesOptions } from './types'

// A calculated symbol: the expression itself is the symbol ("binance:BTCUSDT / binance:ETHUSDT").
// Every leg is read like the chart of its symbol (the cache first, so a calculated chart opens offline), the bars are
// matched by time, and the formula is applied to each field of the candle. Only the bars that every leg has are kept,
// so the result never invents a price.
let readCandles: ((req: CandlesRequest) => Promise<CandlesResponse>) | null = null
export const setCalcReader = (read: (req: CandlesRequest) => Promise<CandlesResponse>): void => {
  readCandles = read
}

const ALL_TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w', '1M']

// Weekly and monthly bars do not line up across sources (Kraken's weeks start on Thursday, it has no months): with
// legs from several sources, the formula is applied to the daily bars, then grouped into calendar weeks / months
const FROM_DAILY: Partial<Record<Timeframe, { period: CalendarPeriod; days: number }>> = {
  '1w': { period: 'week', days: 7 },
  '1M': { period: 'month', days: 31 }
}

function combine(e: Expr, legs: Map<string, Candle[]>): Candle[] {
  const symbols = collectSymbols(e)
  // index by time, leg by leg
  const maps = new Map<string, Map<number, Candle>>()
  for (const s of symbols) {
    const key = legKey(s.providerId, s.symbol)
    maps.set(key, new Map((legs.get(key) ?? []).map((c) => [c.time, c])))
  }
  const first = maps.get(legKey(symbols[0].providerId, symbols[0].symbol))
  if (!first) return []
  const out: Candle[] = []
  for (const time of [...first.keys()].sort((a, b) => a - b)) {
    const bars: { key: string; c: Candle }[] = []
    let complete = true
    for (const [key, m] of maps) {
      const c = m.get(time)
      if (!c) {
        complete = false
        break
      }
      bars.push({ key, c })
    }
    if (!complete) continue
    const at = (field: 'open' | 'high' | 'low' | 'close'): number | null =>
      evalExpr(e, new Map(bars.map((b) => [b.key, b.c[field]])))
    const open = at('open')
    const close = at('close')
    // A division turns a high into a low, so the extremes are taken from the four combinations we can compute
    const a = at('high')
    const b = at('low')
    if (open === null || close === null || a === null || b === null) continue
    const high = Math.max(a, b, open, close)
    const low = Math.min(a, b, open, close)
    const volume = bars.reduce((s, x) => s + x.c.volume, 0) / bars.length
    out.push({ time, open, high, low, close, volume })
  }
  return out
}

export const calc: DataProvider = {
  id: CALC_PROVIDER,
  name: 'Calculated',
  timeframes: ALL_TIMEFRAMES,
  // The result depends on several sources: storing it would need its own invalidation, and the legs are cached already
  uncachedTimeframes: ALL_TIMEFRAMES,

  async getCandles(
    symbol: string,
    timeframe: Timeframe,
    options: GetCandlesOptions = {}
  ): Promise<CandleBatch> {
    const e = parseExpr(symbol)
    const symbols = collectSymbols(e)
    const providers = symbols.map((s) => {
      const provider = getProvider(s.providerId)
      if (!provider) throw new Error(`Unknown source: ${s.providerId}`)
      return provider
    })
    const derive = FROM_DAILY[timeframe]
    const daily =
      derive !== undefined &&
      (new Set(symbols.map((s) => s.providerId)).size > 1 ||
        providers.some((p) => !p.timeframes.includes(timeframe)))
    const legTf: Timeframe = daily ? '1d' : timeframe
    const legOptions: GetCandlesOptions =
      daily && options.maxCandles !== undefined
        ? { ...options, maxCandles: options.maxCandles * derive.days }
        : options
    const legs = new Map<string, Candle[]>()
    let hasMore = false
    await Promise.all(
      symbols.map(async (s, i) => {
        const provider = providers[i]
        if (!provider.timeframes.includes(legTf))
          throw new Error(`${provider.name} does not have ${legTf}`)
        const batch =
          options.since === undefined && readCandles
            ? await readCandles({
                providerId: s.providerId,
                symbol: s.symbol,
                timeframe: legTf,
                before: options.before,
                background: options.background
              })
            : { ok: true as const, ...(await provider.getCandles(s.symbol, legTf, legOptions)) }
        if (!batch.ok) throw new Error(batch.error)
        if (batch.hasMore) hasMore = true
        legs.set(legKey(s.providerId, s.symbol), batch.candles)
      })
    )
    const combined = combine(e, legs)
    // With older bars still to load, the oldest week / month may hold only its last days: it comes with the next page
    const candles = daily
      ? aggregateCandles(combined, derive.period).slice(hasMore ? 1 : 0)
      : combined
    return { candles, hasMore: hasMore && candles.length > 0 }
  }
}
