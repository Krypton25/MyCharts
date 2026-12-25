import type { LiveCandlesRequest } from './live'
import { timeframeSeconds } from './timeframes'
import type { Candle, CandlesResponse, Timeframe } from './types'

// Real-time price straight from the source, never from the cache or from the daily bar of a quote request: the latest
// 1 minute bars, longer ones when the source has none (a closed market). `get` asks the live candles (the window
// through the api, the main process directly).
export interface LivePrice {
  last: number
  bars: Candle[] // from `sinceMs` on, MAX_BARS at most
  timeframe: Timeframe
}

const FRAMES: Timeframe[] = ['1m', '5m', '15m', '1h', '1d']
const MAX_BARS = 900

export async function livePriceVia(
  get: (req: LiveCandlesRequest) => Promise<CandlesResponse>,
  providerId: string,
  symbol: string,
  sinceMs = Date.now(),
  frames: readonly Timeframe[] = FRAMES
): Promise<LivePrice | null> {
  const now = Math.floor(Date.now() / 1000)
  for (const timeframe of frames) {
    const step = timeframeSeconds(timeframe)
    const back = timeframe === '1d' ? 5 : 3 // a long weekend
    const since = Math.max(Math.floor(sinceMs / 1000), now - MAX_BARS * step) - back * step
    try {
      const res = await get({ providerId, symbol, timeframe, since })
      const last = res.ok ? res.candles.at(-1)?.close : undefined
      if (res.ok && last !== undefined && last > 0) return { last, bars: res.candles, timeframe }
    } catch {
      /* the next, longer bars */
    }
  }
  return null
}
