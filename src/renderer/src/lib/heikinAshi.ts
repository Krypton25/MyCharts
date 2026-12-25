import type { Candle } from '../../../shared/types'

// Heikin Ashi: each candle is built from the average of the real candle
// and the previous Heikin Ashi candle, which smooths the trend.
export function toHeikinAshi(candles: Candle[]): Candle[] {
  const result: Candle[] = []
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]
    const haClose = (c.open + c.high + c.low + c.close) / 4
    const haOpen = i === 0 ? (c.open + c.close) / 2 : (result[i - 1].open + result[i - 1].close) / 2
    result.push({
      ...c,
      open: haOpen,
      close: haClose,
      high: Math.max(c.high, haOpen, haClose),
      low: Math.min(c.low, haOpen, haClose)
    })
  }
  return result
}
