import { mergeBars, mergeInto, periodStart, type CalendarPeriod } from '../../shared/timeframes'
import type { Candle, Timeframe } from '../../shared/types'

// Merges candles (sorted oldest first) into weekly / monthly / quarterly / half-yearly / yearly candles.
export const aggregateCandles = (candles: Candle[], period: CalendarPeriod): Candle[] =>
  mergeBars(candles, (time) => periodStart(time, period))

// Daily values of a computed source (market caps, macro, on-chain) as bars of the timeframes it lists
export const DAILY_BASED: Timeframe[] = ['1d', '1w', '1M']
export const fromDaily = (candles: Candle[], tf: Timeframe): Candle[] =>
  tf === '1w'
    ? aggregateCandles(candles, 'week')
    : tf === '1M'
      ? aggregateCandles(candles, 'month')
      : candles

const NIGHT_HOURS = 4 // no stock exchange opens before 4:00

// Builds N-hour candles from 1-hour candles (sorted oldest first).
// Candles are grouped by local trading day (using the exchange's UTC offset at each bar, daylight saving included): each
// day starts a new group, so for a stock opening at 9:30 the 4h candles are 9:30-13:30 and 13:30-close. The groups are
// counted in time from the first bar of the day (from midnight on a market that trades at night: that bar may be the
// missing one), not in bars: an hour without a trade is missing from the source.
// With the extended sessions (4:00-20:00 for US stocks) the 1h bars no longer line up with the open (8:00, 9:00,
// 9:30, 10:30…): the groups then follow the clock from `clockAnchorH` (4:00-8:00, 8:00-12:00, 12:00-16:00, 16:00-20:00).
export function aggregateHours(
  candles: Candle[],
  hours: number,
  offsetOf: (timeSec: number) => number,
  clockAnchorH?: number
): Candle[] {
  const span = hours * 3600
  const out: Candle[] = []
  let day = Number.NaN
  let dayStart = 0 // UTC time the groups of the day are counted from
  let slot = Number.NaN
  // Clock groups count their day from the anchor (4:00-4:00): a bar before it belongs to the day before, so no group can
  // be dated like the one before it (a 3:00 bar counted from midnight made a second 16:00 group on 12h)
  const shift = (clockAnchorH ?? 0) * 3600
  for (const c of candles) {
    const offset = offsetOf(c.time)
    const d = Math.floor((c.time + offset - shift) / 86400)
    if (d !== day) {
      day = d
      const midnight = d * 86400 - offset
      dayStart =
        clockAnchorH !== undefined
          ? midnight + shift
          : c.time - midnight < NIGHT_HOURS * 3600
            ? midnight
            : c.time
      slot = Number.NaN
    }
    const s = Math.floor((c.time - dayStart) / span)
    const current = out[out.length - 1]
    if (s === slot && current) mergeInto(current, c)
    else {
      // a group is dated at its start (12:00, not the 12:30 of its first bar)
      out.push({ ...c, time: Math.min(c.time, dayStart + s * span) })
      slot = s
    }
  }
  return out
}
