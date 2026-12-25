import type { Candle } from './types'

// What the price did between two checks (alerts, waiting paper orders), wicks included. A bar already seen counts for
// what it made since: its close, and its high or low when they went further than the last time.

export interface BarSeen {
  time: number
  high: number
  low: number
}
export const barSeen = (c: Candle): BarSeen => ({ time: c.time, high: c.high, low: c.low })

export interface PriceMove {
  time: number // of its bar
  close: number
  open?: number // where a new bar started (absent: the bar already seen, the price went on from where it was)
  low: number
  high: number
}
// The prices reached by each bar since the last check (oldest first)
export const movesSince = (candles: Candle[], seen: BarSeen): PriceMove[] =>
  candles
    .filter((c) => c.time >= seen.time)
    .map((c) =>
      c.time > seen.time
        ? { time: c.time, open: c.open, low: c.low, high: c.high, close: c.close }
        : {
            time: c.time,
            close: c.close,
            low: c.low < seen.low ? c.low : c.close,
            high: c.high > seen.high ? c.high : c.close
          }
    )
