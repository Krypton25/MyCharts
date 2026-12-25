import type { Candle, Timeframe } from '../types'
import { barSeconds } from '../timeframes'
import { findSwings, lastLeg, legInProgress, type Swing } from './swings'

// Fibonacci levels on the latest swing of a series, and on a higher timeframe ("macro" swing). Pure functions,
// shared by the Auto Fib drawing and the later multi-timeframe analysis (Structure row).

export const FIB_RETRACEMENTS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]

export interface FibLevel {
  ratio: number // 0 = the end of the swing, 1 = its start; < 0 = beyond the end (extension target)
  price: number
}

export interface FibSet {
  from: Swing // start of the swing (level 1)
  to: Swing // end of the swing (level 0)
  levels: FibLevel[]
}

// Price of a level of the from -> to swing: 0 at `to`, 1 at `from`. On a log scale the levels are spaced in
// log price, as the chart shows them.
export function fibPrice(from: number, to: number, ratio: number, log: boolean): number {
  if (log && from > 0 && to > 0)
    return Math.exp(Math.log(to) + (Math.log(from) - Math.log(to)) * ratio)
  return to + (from - to) * ratio
}

export const fibLevels = (from: number, to: number, ratios: number[], log: boolean): FibLevel[] =>
  ratios.map((ratio) => ({ ratio, price: fibPrice(from, to, ratio, log) }))

// "0, 0.382, .5 ; 1.618" -> [0, 0.382, 0.5, 1.618]: what the user types in a levels field
export function parseRatios(text: string): number[] {
  const out = text
    .split(/[\s,;]+/)
    .map((s) => Number(s))
    .filter((v) => Number.isFinite(v) && Math.abs(v) <= 10)
  return [...new Set(out)].slice(0, 30)
}

export interface AutoFibOptions {
  len: number // pivot length of the swings (bars each side)
  ratios: number[]
  log: boolean
  live: boolean // the leg in progress (from the last swing to the extreme since) instead of the last complete leg
}

// Fib of the latest major swing, or null when the series has too few swings
export function autoFib(candles: Candle[], o: AutoFibOptions): FibSet | null {
  const swings = findSwings(candles, o.len)
  const now = o.live ? legInProgress(candles, swings) : null
  const leg = now ? { from: swings[swings.length - 1], to: now } : lastLeg(swings)
  if (!leg) return null
  return { ...leg, levels: fibLevels(leg.from.price, leg.to.price, o.ratios, o.log) }
}

// ---------- Higher timeframe ----------

const DAY = 86400

// Higher timeframes offered by Auto Fib, shortest first (Auto picks among them too)
export const FIB_TIMEFRAMES: readonly Timeframe[] = [
  '5m',
  '10m',
  '15m',
  '20m',
  '30m',
  '45m',
  '1h',
  '2h',
  '4h',
  '8h',
  '12h',
  '1d',
  '2d',
  '4d',
  '1w',
  '14d',
  '1M',
  '3M',
  '6M',
  '1Y'
]

// Auto pairs chosen by the user (first, second higher timeframe); a daily chart goes to the week: 5 sessions of a stock
const AUTO_PAIRS: Partial<Record<Timeframe, readonly [Timeframe, Timeframe]>> = {
  '1m': ['5m', '15m'],
  '5m': ['30m', '1h'],
  '15m': ['1h', '4h'],
  '1h': ['1d', '1w'],
  '1d': ['1w', '14d']
}

// The Auto higher timeframe of `tf` (4: the first, 8: the second): its pair above, else the first timeframe at least
// `times` longer
export function higherTimeframe(tf: Timeframe, times: 4 | 8): Timeframe | null {
  const pair = AUTO_PAIRS[tf]
  if (pair) return pair[times === 4 ? 0 : 1]
  const s = barSeconds(tf)
  if (s === null) return null
  return FIB_TIMEFRAMES.find((x) => (barSeconds(x) ?? 0) >= s * times) ?? null
}

// Start of the higher timeframe bar that holds `time`: weeks start on Monday, months on the 1st (UTC)
export function htfBucket(time: number, tf: Timeframe): number {
  const d = new Date(time * 1000)
  const months = tf === '1M' ? 1 : tf === '3M' ? 3 : tf === '6M' ? 6 : tf === '1Y' ? 12 : 0
  if (months > 0) {
    const m = Math.floor(d.getUTCMonth() / months) * months
    return Date.UTC(d.getUTCFullYear(), m, 1) / 1000
  }
  const s = barSeconds(tf) ?? DAY
  if (s % (7 * DAY) === 0) return Math.floor((time - 4 * DAY) / s) * s + 4 * DAY
  return Math.floor(time / s) * s
}

// The candles merged into bars of a higher timeframe (oldest first)
export function toHigherTimeframe(candles: Candle[], tf: Timeframe): Candle[] {
  const out: Candle[] = []
  for (const c of candles) {
    const start = htfBucket(c.time, tf)
    const last = out[out.length - 1]
    if (last && last.time === start) {
      last.high = Math.max(last.high, c.high)
      last.low = Math.min(last.low, c.low)
      last.close = c.close
      last.volume += c.volume
    } else out.push({ ...c, time: start })
  }
  return out
}

// A swing of the higher timeframe placed on the chart's own bars: the bar of its high (low) inside that period
export function swingOnBase(base: Candle[], s: Swing, tf: Timeframe): Swing {
  let best = -1
  for (let i = 0; i < base.length; i++) {
    const b = htfBucket(base[i].time, tf)
    if (b < s.time) continue
    if (b > s.time) break
    const p = s.high ? base[i].high : base[i].low
    if (best < 0 || (s.high ? p > base[best].high : p < base[best].low)) best = i
  }
  if (best < 0) return s
  return { ...s, index: best, time: base[best].time, confirmedAt: base.length - 1 }
}

// Fib of the latest major swing of the higher timeframe `tf`, built from the chart's candles, on the chart's bars
export function macroFib(candles: Candle[], tf: Timeframe, o: AutoFibOptions): FibSet | null {
  const htf = toHigherTimeframe(candles, tf)
  const set = autoFib(htf, o)
  if (!set) return null
  return { ...set, from: swingOnBase(candles, set.from, tf), to: swingOnBase(candles, set.to, tf) }
}
