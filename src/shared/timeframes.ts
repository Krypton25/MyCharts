import { sumQuote } from './quoteVolume'
import type { Candle, Timeframe } from './types'

// Custom timeframes: "7m", "90m", "3h", "10d". A source rarely serves them, so they are built here by merging the bars
// of a base timeframe the source does serve (7m = seven 1m bars). 2m and 3m (listed in the menu) work the same way.

export interface CustomPlan {
  base: Timeframe // timeframe asked from the source
  factor: number // base bars merged into one bar
  startOf: (time: number) => number // start of the merged bar that contains `time`
}

const UNIT_SEC = { m: 60, h: 3600, d: 86400 } as const
export const MAX_CUSTOM_SECONDS = 30 * 86400

// Seconds of a "7m" / "3h" / "10d" style timeframe (also for the built-in intraday ones); null if not of that form
export function customSeconds(tf: string): number | null {
  const m = /^(\d{1,4})([mhd])$/.exec(tf)
  if (!m) return null
  const n = Number(m[1])
  if (n < 1) return null
  const sec = n * UNIT_SEC[m[2] as 'm' | 'h' | 'd']
  return sec <= MAX_CUSTOM_SECONDS ? sec : null
}

// Length of a bar in seconds. Months and years are averages: good for a countdown, an order or a number of bars, not
// for arithmetic on dates. null: not a timeframe.
const LONG_SECONDS: Record<string, number> = {
  '1w': 604800,
  '1M': 2629800,
  '3M': 7889400,
  '6M': 15778800,
  '1Y': 31557600
}
export const barSeconds = (tf: string): number | null => LONG_SECONDS[tf] ?? customSeconds(tf)
export const timeframeSeconds = (tf: Timeframe): number => barSeconds(tf) ?? 86400

// Is this a well-formed timeframe (built-in or custom)?
export const isTimeframeName = (tf: unknown): tf is Timeframe =>
  typeof tf === 'string' && barSeconds(tf) !== null

// Candidate base timeframes, largest first (fewer bars to download)
const BASES: { tf: Timeframe; sec: number }[] = [
  { tf: '1d', sec: 86400 },
  { tf: '4h', sec: 14400 },
  { tf: '2h', sec: 7200 },
  { tf: '1h', sec: 3600 },
  { tf: '30m', sec: 1800 },
  { tf: '15m', sec: 900 },
  { tf: '5m', sec: 300 },
  { tf: '1m', sec: 60 }
]

export type CalendarPeriod = 'week' | 'month' | 'quarter' | 'half' | 'year'
const PERIOD_MONTHS = { month: 1, quarter: 3, half: 6, year: 12 } as const

// Start of the calendar period (UTC) that contains `time`. Weeks start on Monday, as the crypto sources'.
export function periodStart(time: number, period: CalendarPeriod): number {
  const d = new Date(time * 1000)
  if (period === 'week')
    return (
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)) /
      1000
    )
  const months = PERIOD_MONTHS[period]
  return Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / months) * months, 1) / 1000
}

// Timeframes no source serves: built from the monthly bars
const FROM_MONTHS: Partial<Record<Timeframe, { period: CalendarPeriod; factor: number }>> = {
  '3M': { period: 'quarter', factor: 3 },
  '6M': { period: 'half', factor: 6 },
  '1Y': { period: 'year', factor: 12 }
}

// How to build `tf` from what the source serves; null if it cannot (not custom, or no base divides it)
export function planCustom(tf: Timeframe, served: readonly Timeframe[]): CustomPlan | null {
  if (served.includes(tf)) return null // served natively
  const long = FROM_MONTHS[tf]
  if (long)
    return served.includes('1M')
      ? { base: '1M', factor: long.factor, startOf: (time) => periodStart(time, long.period) }
      : null
  const sec = customSeconds(tf)
  if (sec === null) return null
  const unit = tf.slice(-1)
  for (const b of BASES) {
    if (!served.includes(b.tf)) continue
    if (sec < b.sec || sec % b.sec !== 0) continue
    if (unit === 'd' && b.sec !== 86400) continue // days are built from daily bars only
    return {
      base: b.tf,
      factor: sec / b.sec,
      startOf: (time) => Math.floor(time / sec) * sec // aligned on the epoch
    }
  }
  return null
}

// Can the source show this timeframe (natively or built)?
export function isServed(tf: Timeframe, served: readonly Timeframe[]): boolean {
  return served.includes(tf) || planCustom(tf, served) !== null
}

// Adds a bar to the merged bar it belongs to
export function mergeInto(bar: Candle, c: Candle): void {
  bar.high = Math.max(bar.high, c.high)
  bar.low = Math.min(bar.low, c.low)
  bar.close = c.close
  bar.quoteVolume = sumQuote(bar, c)
  bar.volume += c.volume
}

// Merges bars (oldest first) that share the same start
export function mergeBars(candles: readonly Candle[], startOf: (time: number) => number): Candle[] {
  const out: Candle[] = []
  for (const c of candles) {
    const start = startOf(c.time)
    const last = out[out.length - 1]
    if (last && last.time === start) mergeInto(last, c)
    else out.push({ ...c, time: start })
  }
  return out
}

// Short label of a custom timeframe: "7m", "3h", "10D"
export function customLabel(tf: string): string {
  return /d$/.test(tf) ? tf.slice(0, -1) + 'D' : tf
}
