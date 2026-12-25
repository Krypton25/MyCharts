import type { Candle } from '../types'

// Swing points (zigzag) of a candle series, for the auto drawings (Auto Fib, Auto Harmonics) and any later
// analysis that needs the market structure (multi-timeframe panel). Pure functions: no state, no app import.

export interface Swing {
  index: number // bar of the swing in the candles given
  time: number // its candle time (seconds)
  price: number // its high (swing high) or low (swing low)
  high: boolean // swing high (peak) or swing low (trough)
  confirmedAt: number // bar where it became known: `len` bars after it
}

// Pivot as on TradingView (ta.pivothigh / ta.pivotlow): the highest (lowest) of the `len` bars on each side;
// an equal newer bar takes its place, an equal older one does not.
export function isPivot(values: number[], c: number, len: number, high: boolean): boolean {
  if (c - len < 0 || c + len >= values.length) return false
  const p = values[c]
  for (let j = c - len; j <= c + len; j++) {
    if (j === c) continue
    const v = values[j]
    if (high ? v > p || (j > c && v === p) : v < p || (j > c && v === p)) return false
  }
  return true
}

// Alternating swing highs and lows found with pivots of `len` bars each side, oldest first. Two pivots of the same
// kind in a row keep the more extreme one, so the list always alternates high, low, high...
export const findSwings = (candles: Candle[], len: number): Swing[] => replaySwings(candles, len)

// The same, calling onBar(i, swings) after each bar i with the swings known then (the list is reused: copy it to
// keep it). A later, more extreme swing replaces the last one of its kind: only a replay shows the one it replaced.
export function replaySwings(
  candles: Candle[],
  len: number,
  onBar?: (i: number, swings: readonly Swing[]) => void
): Swing[] {
  const n = Math.max(1, Math.round(len))
  const highs = candles.map((c) => c.high)
  const lows = candles.map((c) => c.low)
  const out: Swing[] = []
  const add = (s: Swing): void => {
    const last = out[out.length - 1]
    if (!last || last.high !== s.high) {
      out.push(s)
      return
    }
    if (s.high ? s.price > last.price : s.price < last.price) out[out.length - 1] = s
  }
  for (let c = n; c < candles.length - n; c++) {
    const ph = isPivot(highs, c, n, true)
    const pl = isPivot(lows, c, n, false)
    const swingHigh = (): void =>
      add({ index: c, time: candles[c].time, price: highs[c], high: true, confirmedAt: c + n })
    const swingLow = (): void =>
      add({ index: c, time: candles[c].time, price: lows[c], high: false, confirmedAt: c + n })
    // An outside bar that is both: the side that continues the alternation first
    if (ph && pl) {
      if (out[out.length - 1]?.high) {
        swingLow()
        swingHigh()
      } else {
        swingHigh()
        swingLow()
      }
    } else if (ph) swingHigh()
    else if (pl) swingLow()
    onBar?.(c + n, out)
  }
  return out
}

// The extreme of the last of the first n bars that would become a pivot if the next bars stay under (over) it: a full left side,
// at least `early` bars on its right, fewer than the pivot length. Null when there is none.
export function provisionalPivot(
  values: number[],
  n: number, // the bars known: the first n
  len: number,
  early: number,
  high: boolean
): { bar: number; price: number } | null {
  for (let c = n - 1 - early; c >= n - len && c >= len; c--) {
    const p = values[c]
    let ok = true
    for (let j = c - len; j < n && ok; j++) {
      if (j === c) continue
      const v = values[j]
      ok = !(high ? v > p || (j > c && v === p) : v < p || (j > c && v === p))
    }
    if (ok) return { bar: c, price: p }
  }
  return null
}

// Bars after a swing before the Early entry of the Patterns backtest takes it (fewer with a pivot length of 2 or less)
export const EARLY_BARS = 2

// Every swing as soon as it takes shape, for the Early entry: EARLY_BARS bars after it, before the pivot length confirms
// it, the ones that fail later included. `swings`: the last ones known at bar `at` (3 at most), that swing last. `until`:
// the bar where a later swing is confirmed (the last bar when there is none).
export function earlySwings(
  candles: Candle[],
  len: number,
  early = EARLY_BARS
): { swings: Swing[]; at: number; until: number }[] {
  const n = Math.max(1, Math.round(len))
  const bars = Math.max(1, Math.min(early, n - 1))
  const highs = candles.map((c) => c.high)
  const lows = candles.map((c) => c.low)
  const seen = new Set<string>()
  const taken: { swings: Swing[]; at: number }[] = []
  const added: { index: number; at: number }[] = []
  const take = (at: number, swings: Swing[]): void => {
    const s = swings[swings.length - 1]
    const key = `${s.index}:${s.high}`
    if (seen.has(key)) return
    seen.add(key)
    taken.push({ swings, at })
  }
  replaySwings(candles, n, (i, swings) => {
    const last = swings[swings.length - 1]
    if (!last) return
    if (added[added.length - 1]?.index !== last.index) {
      added.push({ index: last.index, at: i })
      take(i, swings.slice(-3))
    }
    for (const high of [true, false]) {
      const p = provisionalPivot(high ? highs : lows, i + 1, n, bars, high)
      if (!p || p.bar <= last.index) continue
      const s = { index: p.bar, time: candles[p.bar].time, price: p.price, high, confirmedAt: i }
      // of the kind of the last swing: takes its place when it goes further, else is not a swing
      if (last.high !== high) take(i, [...swings.slice(-2), s])
      else if (high ? p.price > last.price : p.price < last.price)
        take(i, [...swings.slice(-3, -1), s])
    }
  })
  let next = 0
  return taken.map((t) => {
    while (next < added.length && added[next].at <= t.at) next++
    const index = t.swings[t.swings.length - 1].index
    return { ...t, until: added.slice(next).find((a) => a.index > index)?.at ?? candles.length - 1 }
  })
}

// Every swing at the bar that confirms it, the ones a further swing of the same kind replaces later included: findSwings
// drops them, and with them the trades they gave (for a swing low, the ones the lower low stopped out). Same fields as
// earlySwings.
export function confirmedSwings(
  candles: Candle[],
  len: number
): { swings: Swing[]; at: number; until: number }[] {
  const taken: { swings: Swing[]; at: number }[] = []
  replaySwings(candles, len, (i, swings) => {
    // a bar that is both a high and a low adds two swings
    for (const n of [swings.length - 1, swings.length])
      if (swings[n - 1]?.confirmedAt === i)
        taken.push({ swings: swings.slice(Math.max(0, n - 3), n), at: i })
  })
  return taken.map((t, k) => ({ ...t, until: taken[k + 1]?.at ?? candles.length - 1 }))
}

// The latest complete leg (the last two swings), or null
export function lastLeg(swings: Swing[]): { from: Swing; to: Swing } | null {
  if (swings.length < 2) return null
  return { from: swings[swings.length - 2], to: swings[swings.length - 1] }
}

// The extreme reached after the last swing, opposite to it: the leg still in progress (high after a swing low,
// low after a swing high), or null when no bar came after the swing
export function legInProgress(
  candles: Candle[],
  swings: readonly Swing[],
  end = candles.length - 1 // last bar known
): Swing | null {
  const last = swings[swings.length - 1]
  if (!last || last.index >= end) return null
  let best: Swing | null = null
  for (let i = last.index + 1; i <= end; i++) {
    const price = last.high ? candles[i].low : candles[i].high
    if (!best || (last.high ? price < best.price : price > best.price))
      best = { index: i, time: candles[i].time, price, high: !last.high, confirmedAt: i }
  }
  return best
}

// Market structure from the swings: higher highs and higher lows = up, lower highs and lower lows = down
export type Structure = 'up' | 'down' | 'range'
export function structureOf(swings: Swing[]): Structure {
  const highs = swings.filter((s) => s.high).slice(-2)
  const lows = swings.filter((s) => !s.high).slice(-2)
  if (highs.length < 2 || lows.length < 2) return 'range'
  const hh = highs[1].price > highs[0].price
  const hl = lows[1].price > lows[0].price
  if (hh && hl) return 'up'
  if (!hh && !hl) return 'down'
  return 'range'
}
