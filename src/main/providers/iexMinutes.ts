import type { Candle, Timeframe } from '../../shared/types'
import { customSeconds, mergeBars } from '../../shared/timeframes'
import { regularClose } from '../../shared/usMarket'
import { zoneOffset } from '../../shared/zones'
import { listOf } from './dataRepo'

// The 5-minute bars of a day of the robot (tools/iex-robot/iex-days.mjs, packed): the thousand most traded stocks,
// trades before the open and after the close included.

export const MINUTE_BASED: Timeframe[] = ['5m', '15m', '30m', '1h', '2h', '4h']
const HOUR = 3600
const newYork = zoneOffset('America/New_York', 0)

type Packed = [
  slots: number[],
  opens: number[],
  closes: number[],
  highs: number[],
  lows: number[],
  volumes: number[]
]

export function minutesOf(text: string, ticker: string, midnightUtc: number): Candle[] {
  const packed = listOf<Packed>(text, ticker)
  if (!packed) return []
  const [slots, opens, closes, highs, lows, volumes] = packed
  const number = (name: string): number =>
    Number(new RegExp(`"${name}":(\\d+)`).exec(text.slice(0, 1000))?.[1])
  const [step, unit] = [number('step'), number('unit')]
  let [slot, last] = [0, 0]
  return slots.map((ahead, i) => {
    slot += ahead
    const open = last + opens[i]
    const close = open + closes[i]
    last = close
    return {
      time: midnightUtc + slot * step,
      open: open / unit,
      high: (Math.max(open, close) + highs[i]) / unit,
      low: (Math.min(open, close) - lows[i]) / unit,
      close: close / unit,
      volume: volumes[i]
    }
  })
}

// The bars of one day in a longer timeframe. The regular session is counted from the open (9:30, 10:30...), the others
// from the clock; past an hour, a day with its extended sessions follows the clock from 4:00, as the other sources do.
export function minutesIn(day: Candle[], timeframe: Timeframe, extended: boolean): Candle[] {
  if (day.length === 0) return []
  const span = customSeconds(timeframe) ?? 300
  const offset = newYork(day[0].time)
  const midnight = Math.floor((day[0].time + offset) / 86_400) * 86_400 - offset
  const open = midnight + 9.5 * HOUR
  const close = regularClose('us', open)
  const regular = (t: number): boolean => t >= open && t < close
  const startFrom = (anchor: number, t: number): number =>
    anchor + Math.floor((t - anchor) / span) * span
  const startOf = (t: number): number =>
    extended && span > HOUR
      ? startFrom(midnight + 4 * HOUR, t)
      : startFrom(regular(t) ? open : midnight, t)
  return mergeBars(extended ? day : day.filter((c) => regular(c.time)), startOf)
}
