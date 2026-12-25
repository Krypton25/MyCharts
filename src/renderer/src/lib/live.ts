import type { Candle } from '../../../shared/types'

// A batch of fresh candles for the chart (seq changes at each batch so the chart notices it)
export interface LiveUpdate {
  seq: number
  candles: Candle[]
}

// Replaces candles that have the same time and appends newer ones. Both lists oldest first. Returns a new array.
export function mergeCandles(base: Candle[], tail: Candle[]): Candle[] {
  if (tail.length === 0) return base
  const out = base.slice()
  for (const c of [...tail].sort((a, b) => a.time - b.time)) {
    const last = out[out.length - 1]
    if (!last || c.time > last.time) {
      out.push(c)
      continue
    }
    let i = out.length - 1
    while (i >= 0 && out[i].time > c.time) i--
    if (i >= 0 && out[i].time === c.time) out[i] = c
  }
  return out
}
