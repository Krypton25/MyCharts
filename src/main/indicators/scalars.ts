import type { Candle } from '../../shared/types'
import type { MeasureId } from '../../shared/screener'
import { isPivot } from '../../shared/autodraw/swings'
import { atr, ema, macd, rsi, sma, stochastic, type Series } from '../../shared/ta'

// The measures of the screener and of the strategy rules, over a series of candles. No Pine, no worker: these run on
// hundreds of symbols and must stay cheap. One value per bar, null where there is none yet.

// Volume of the last bar against the average of the `length` before it, in %
function volumeRatioSeries(candles: Candle[], length: number): Series {
  return candles.map((c, i) => {
    if (i < length) return null
    let sum = 0
    for (let j = i - length; j < i; j++) sum += candles[j].volume
    const avg = sum / length
    return avg > 0 ? (c.volume / avg) * 100 : null
  })
}

// The series a screener filter compares against
export function measureSeries(candles: Candle[], measure: MeasureId, length: number): Series {
  const closes = candles.map((c) => c.close)
  switch (measure) {
    case 'rsi':
      return rsi(closes, length)
    case 'pctFromSma': {
      const m = sma(closes, length)
      return closes.map((c, i) => (m[i] === null ? null : (c / (m[i] as number) - 1) * 100))
    }
    case 'pctFromEma': {
      const m = ema(closes, length)
      return closes.map((c, i) => (m[i] === null ? null : (c / (m[i] as number) - 1) * 100))
    }
    case 'macd':
      return macd(closes).macd
    case 'macdSignal':
      return macd(closes).signal
    case 'macdHist':
      return macd(closes).hist
    case 'stoch':
      return stochastic(candles, length)
    case 'atrPct': {
      const a = atr(candles, length)
      return closes.map((c, i) => (a[i] === null || c === 0 ? null : ((a[i] as number) / c) * 100))
    }
    case 'volRatio':
      return volumeRatioSeries(candles, length)
    case 'chg':
      return closes.map((c, i) => (i < length ? null : (c / closes[i - length] - 1) * 100))
  }
}

const PIVOT = 3 // bars each side
// Price and indicator disagreeing on the last two pivots: price higher but indicator lower (bearish),
// price lower but indicator higher (bullish). The two pivots must be inside `lookback` bars of the end.
export function hasDivergence(
  candles: Candle[],
  indicator: Series,
  dir: 'bull' | 'bear',
  lookback: number
): boolean {
  const prices = candles.map((c) => (dir === 'bear' ? c.high : c.low))
  const last = prices
    .map((_, i) => i)
    .filter((i) => i >= candles.length - lookback && isPivot(prices, i, PIVOT, dir === 'bear'))
  if (last.length < 2) return false
  const b = last[last.length - 1]
  const a = last[last.length - 2]
  const pa = prices[a]
  const pb = prices[b]
  const ia = indicator[a]
  const ib = indicator[b]
  if (ia === null || ib === null) return false
  return dir === 'bear' ? pb > pa && ib < ia : pb < pa && ib > ia
}
