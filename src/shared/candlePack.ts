import type { Candle } from './types'

// Candles as one Float64Array ([time, open, high, low, close, volume] per candle). The desktop window sends a chart's
// candles to the indicator workers in this form: copying a typed array between processes is a block copy, while a
// list of 5,000 objects was copied object by object three times (window, main process, worker) for every indicator
// at every Live run.

const FIELDS = 6
const packCache = new WeakMap<Candle[], Float64Array>()

export function packCandles(candles: Candle[]): Float64Array {
  const hit = packCache.get(candles)
  if (hit) return hit
  const out = new Float64Array(candles.length * FIELDS)
  candles.forEach((c, i) => {
    const k = i * FIELDS
    out[k] = c.time
    out[k + 1] = c.open
    out[k + 2] = c.high
    out[k + 3] = c.low
    out[k + 4] = c.close
    out[k + 5] = c.volume
  })
  packCache.set(candles, out)
  return out
}

export function unpackCandles(packed: Float64Array): Candle[] {
  const n = Math.floor(packed.length / FIELDS)
  return Array.from({ length: n }, (_, i) => {
    const k = i * FIELDS
    return {
      time: packed[k],
      open: packed[k + 1],
      high: packed[k + 2],
      low: packed[k + 3],
      close: packed[k + 4],
      volume: packed[k + 5]
    }
  })
}

// Time of the first candle of a request, packed or not
export function firstCandleTime(req: {
  candles?: Candle[]
  packed?: Float64Array
}): number | undefined {
  if (req.packed instanceof Float64Array) return req.packed.length > 0 ? req.packed[0] : undefined
  return Array.isArray(req.candles) ? req.candles[0]?.time : undefined
}
