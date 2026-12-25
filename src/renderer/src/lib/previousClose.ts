import { sessionAt, type Market } from '../../../shared/usMarket'
import type { Candle, Timeframe } from '../../../shared/types'
import { isIntraday } from './timeframes'

// Close of the day before the one of the last bar (null: unknown, or a weekly and longer chart).
// `market`: a US or Toronto stock on an intraday chart. Its close is the one of the regular session, not the last
// after-hours trade. The other symbols change day where their daily bar does (dayOf: 18:00 New York for a future).
export function previousClose(
  bars: Candle[],
  timeframe: Timeframe,
  market: Market | null,
  dayOf: (timeSec: number) => number
): number | null {
  if (bars.length < 2) return null
  if (!isIntraday(timeframe)) return timeframe === '1d' ? bars[bars.length - 2].close : null
  const today = dayOf(bars[bars.length - 1].time)
  // first bar of the last day
  let lo = 0
  let hi = bars.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (dayOf(bars[mid].time) < today) lo = mid + 1
    else hi = mid
  }
  let i = lo - 1
  if (market) while (i >= 0 && sessionAt(market, bars[i].time) !== 'regular') i--
  return i >= 0 ? bars[i].close : null
}
