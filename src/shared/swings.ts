import type { Swing } from './autodraw/swings'
import type { Candle } from './types'

// Where the last price sits in the Fibonacci grid of the latest leg, and the levels the swings of a price series make
// (multi-timeframe panel, plan check). The swings themselves: autodraw/swings.ts.

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] as const
export const FIB_EXTENSIONS = [1.272, 1.414, 1.618, 2, 2.618, 3.618] as const

export interface FibPosition {
  dir: 'up' | 'down' // direction of the leg (low → high = up)
  from: Swing // start of the leg
  to: Swing // end of the leg (the latest confirmed swing)
  // retracement: price inside the leg; ratio = share of the leg given back (0 = at its end, 1 = back at its start).
  // extension: price beyond the end of the leg (the move goes on); ratio in leg lengths from its start (1.272...).
  // reversal: price beyond the start of the leg; ratio = retracement above 100 % (1.272 = 27.2 % past the start).
  type: 'retracement' | 'extension' | 'reversal'
  ratio: number
  level: number // nearest fib level (FIB_LEVELS, or 1 + FIB_EXTENSIONS beyond the leg)
  levelPrice: number
}

const nearest = (levels: readonly number[], v: number): number =>
  levels.reduce((best, l) => (Math.abs(l - v) < Math.abs(best - v) ? l : best), levels[0])

// Latest leg = the last two confirmed alternating swings; where the last close sits against it
export function fibPosition(
  candles: readonly Candle[],
  list: readonly Swing[]
): FibPosition | null {
  if (list.length < 2 || candles.length === 0) return null
  const from = list[list.length - 2]
  const to = list[list.length - 1]
  const range = Math.abs(to.price - from.price)
  if (range === 0) return null
  const dir = to.high ? 'up' : 'down'
  const sign = dir === 'up' ? 1 : -1
  const price = candles[candles.length - 1].close
  const retr = (sign * (to.price - price)) / range // 0 at the end of the leg, 1 at its start
  if (retr < 0) {
    const ratio = 1 - retr
    const level = nearest([1, ...FIB_EXTENSIONS], ratio)
    return {
      dir,
      from,
      to,
      type: 'extension',
      ratio,
      level,
      levelPrice: from.price + sign * level * range
    }
  }
  if (retr > 1) {
    const level = nearest([1, ...FIB_EXTENSIONS], retr)
    return {
      dir,
      from,
      to,
      type: 'reversal',
      ratio: retr,
      level,
      levelPrice: to.price - sign * level * range
    }
  }
  const level = nearest(FIB_LEVELS, retr)
  return {
    dir,
    from,
    to,
    type: 'retracement',
    ratio: retr,
    level,
    levelPrice: to.price - sign * level * range
  }
}

export interface Level {
  price: number
  touches: number // swings merged into this level
  lastIndex: number // most recent swing of the level
}

// Horizontal levels: a swing closer than `tolerance` to the average of a level joins it (more touches = stronger). Compared
// with the last swing added, they chained into levels several times wider than that.
export function clusterLevels(list: readonly Swing[], tolerance: number): Level[] {
  const sorted = [...list].sort((a, b) => a.price - b.price)
  return sorted
    .reduce<{ sum: number; n: number; lastIndex: number }[]>((acc, s) => {
      const cur = acc[acc.length - 1]
      if (cur && s.price - cur.sum / cur.n <= tolerance) {
        return [
          ...acc.slice(0, -1),
          {
            sum: cur.sum + s.price,
            n: cur.n + 1,
            lastIndex: Math.max(cur.lastIndex, s.index)
          }
        ]
      }
      return [...acc, { sum: s.price, n: 1, lastIndex: s.index }]
    }, [])
    .map((c) => ({ price: c.sum / c.n, touches: c.n, lastIndex: c.lastIndex }))
}
