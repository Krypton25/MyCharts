import type { Candle } from './types'

// Plain indicator maths for the renderer and the main process (screener, strategy rules, multi-timeframe panel). One value per bar, null where
// the indicator has none yet. Same formulas as Pine's ta.* (Wilder smoothing for RSI / ATR / ADX).

export type Series = (number | null)[]

export function sma(values: readonly number[], length: number): Series {
  let sum = 0
  return values.map((v, i) => {
    sum += v
    if (i >= length) sum -= values[i - length]
    return i >= length - 1 ? sum / length : null
  })
}

// EMA seeded with the SMA of its first `length` values (like Pine); leading nulls of the source are skipped
export function ema(values: readonly (number | null)[], length: number): Series {
  const k = 2 / (length + 1)
  let prev: number | null = null
  let seed = 0
  let n = 0
  return values.map((v) => {
    if (v === null) return prev
    if (prev === null) {
      seed += v
      n++
      if (n === length) prev = seed / length
      return prev
    }
    prev = v * k + prev * (1 - k)
    return prev
  })
}

// Wilder's moving average (Pine's ta.rma), seeded with an SMA
export function rma(values: readonly (number | null)[], length: number): Series {
  let prev: number | null = null
  let seed = 0
  let n = 0
  return values.map((v) => {
    if (v === null) return prev
    if (prev === null) {
      seed += v
      n++
      if (n === length) prev = seed / length
      return prev
    }
    prev = (prev * (length - 1) + v) / length
    return prev
  })
}

export function stdev(values: readonly number[], length: number): Series {
  const mean = sma(values, length)
  return values.map((_, i) => {
    const m = mean[i]
    if (m === null) return null
    let s = 0
    for (let j = i - length + 1; j <= i; j++) s += (values[j] - m) ** 2
    return Math.sqrt(s / length)
  })
}

export function rsi(closes: readonly number[], length: number): Series {
  const diff = closes.map((c, i) => (i === 0 ? null : c - closes[i - 1]))
  const up = rma(
    diff.map((d) => (d === null ? null : Math.max(0, d))),
    length
  )
  const down = rma(
    diff.map((d) => (d === null ? null : Math.max(0, -d))),
    length
  )
  return closes.map((_, i) => {
    const u = up[i]
    const d = down[i]
    if (u === null || d === null) return null
    if (d === 0) return 100
    return 100 - 100 / (1 + u / d)
  })
}

export function trueRange(candles: readonly Candle[]): number[] {
  return candles.map((c, i) => {
    if (i === 0) return c.high - c.low
    const p = candles[i - 1].close
    return Math.max(c.high - c.low, Math.abs(c.high - p), Math.abs(c.low - p))
  })
}

export function atr(candles: readonly Candle[], length: number): Series {
  return rma(trueRange(candles), length)
}

// %K, not smoothed. A flat window gives 50.
export function stochastic(candles: readonly Candle[], length: number): Series {
  return candles.map((c, i) => {
    if (i < length - 1) return null
    let hi = -Infinity
    let lo = Infinity
    for (let j = i - length + 1; j <= i; j++) {
      hi = Math.max(hi, candles[j].high)
      lo = Math.min(lo, candles[j].low)
    }
    return hi === lo ? 50 : ((c.close - lo) / (hi - lo)) * 100
  })
}

export interface MacdSeries {
  macd: Series
  signal: Series
  hist: Series
}

export function macd(closes: readonly number[], fast = 12, slow = 26, signal = 9): MacdSeries {
  const f = ema(closes, fast)
  const s = ema(closes, slow)
  const line = closes.map((_, i) => {
    const a = f[i]
    const b = s[i]
    return a === null || b === null ? null : a - b
  })
  const sig = ema(line, signal)
  const hist = line.map((v, i) => {
    const g = sig[i]
    return v === null || g === null ? null : v - g
  })
  return { macd: line, signal: sig, hist }
}

export interface DmiSeries {
  plusDi: Series
  minusDi: Series
  adx: Series
}

// Directional movement index (Pine's ta.dmi): +DI, −DI and ADX
export function dmi(candles: readonly Candle[], diLength = 14, adxSmoothing = 14): DmiSeries {
  const plusDm = candles.map((c, i) => {
    if (i === 0) return null
    const up = c.high - candles[i - 1].high
    const down = candles[i - 1].low - c.low
    return up > down && up > 0 ? up : 0
  })
  const minusDm = candles.map((c, i) => {
    if (i === 0) return null
    const up = c.high - candles[i - 1].high
    const down = candles[i - 1].low - c.low
    return down > up && down > 0 ? down : 0
  })
  const tr = rma(
    trueRange(candles).map((v, i) => (i === 0 ? null : v)),
    diLength
  )
  const pdm = rma(plusDm, diLength)
  const mdm = rma(minusDm, diLength)
  const plusDi = tr.map((t, i) =>
    t === null || pdm[i] === null || t === 0 ? null : (100 * (pdm[i] as number)) / t
  )
  const minusDi = tr.map((t, i) =>
    t === null || mdm[i] === null || t === 0 ? null : (100 * (mdm[i] as number)) / t
  )
  const dx = plusDi.map((p, i) => {
    const m = minusDi[i]
    if (p === null || m === null) return null
    const sum = p + m
    return sum === 0 ? 0 : (100 * Math.abs(p - m)) / sum
  })
  return { plusDi, minusDi, adx: rma(dx, adxSmoothing) }
}

// Value at the last point of the least-squares line through the last `length` values (Pine's ta.linreg, offset 0)
export function linregLast(values: readonly number[], length: number): number | null {
  if (values.length < length) return null
  const ys = values.slice(-length)
  const n = length
  const sx = (n * (n - 1)) / 2
  const sxx = ((n - 1) * n * (2 * n - 1)) / 6
  const sy = ys.reduce((a, b) => a + b, 0)
  const sxy = ys.reduce((a, y, x) => a + x * y, 0)
  const den = n * sxx - sx * sx
  if (den === 0) return null
  const slope = (n * sxy - sx * sy) / den
  const intercept = (sy - slope * sx) / n
  return intercept + slope * (n - 1)
}

export function highest(values: readonly number[], end: number, length: number): number {
  let m = -Infinity
  for (let j = Math.max(0, end - length + 1); j <= end; j++) m = Math.max(m, values[j])
  return m
}

export function lowest(values: readonly number[], end: number, length: number): number {
  let m = Infinity
  for (let j = Math.max(0, end - length + 1); j <= end; j++) m = Math.min(m, values[j])
  return m
}

export const last = <T>(s: readonly T[], back = 0): T | undefined => s[s.length - 1 - back]
