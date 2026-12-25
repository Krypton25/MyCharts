import type { Candle } from '../../../../shared/types'

// Made-up series for the drawings of the Trading Education panel. Everything is computed from a few key points and
// a fixed seed: the same drawing at every render, and no real market data anywhere.

export type Pt = readonly [number, number]

export interface Bar {
  x: number
  o: number
  h: number
  l: number
  c: number
  v: number
}

// Small seeded generator (mulberry32): numbers from 0 to 1
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let r = Math.imul(a ^ (a >>> 15), 1 | a)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

// Value of a broken line at x
export function lerpAt(points: readonly Pt[], x: number): number {
  const i = clamp(
    points.findIndex((p) => p[0] >= x),
    1,
    points.length - 1
  )
  const [x0, y0] = points[i - 1]
  const [x1, y1] = points[i]
  return x1 === x0 ? y1 : y0 + ((y1 - y0) * clamp(x - x0, 0, x1 - x0)) / (x1 - x0)
}

export interface WalkOptions {
  seed?: number
  noise?: number // 0 = straight legs, 1 = very choppy
  volume?: readonly Pt[] // broken line of the volume (0 to 1), jittered a little
}

// Candles that follow a broken line. A key point that is a swing (higher or lower than both neighbours) is touched
// exactly by the wick of its bar, and no bar goes past the two key points around it: labels stay true.
export function walk(points: readonly Pt[], opts: WalkOptions = {}): Bar[] {
  const { seed = 7, noise = 0.45, volume = [[0, 0.5] as Pt, [1, 0.5] as Pt] } = opts
  const rand = rng(seed)
  const first = points[0][0]
  const last = points[points.length - 1][0]
  const travel = points.slice(1).reduce((s, p, i) => s + Math.abs(p[1] - points[i][1]), 0)
  const step = travel / Math.max(1, last - first)
  const bars: Bar[] = []
  let open = points[0][1]
  for (let x = first; x <= last; x++) {
    const at = points.findIndex((p) => p[0] === x)
    const next = points.findIndex((p) => p[0] > x)
    const hiIdx = next < 0 ? points.length - 1 : next
    const a = points[Math.max(0, hiIdx - 1)][1]
    const b = points[hiIdx][1]
    const flat = Math.abs(a - b) < step ? step * 1.2 : 0
    const prev = at > 0 ? points[at - 1][1] : a
    const top = Math.max(a, b, at > 0 ? prev : a) + flat
    const bottom = Math.min(a, b, at > 0 ? prev : a) - flat
    const here = at >= 0 ? points[at][1] : null
    const before = at > 0 ? points[at - 1][1] : null
    const after = at >= 0 && at < points.length - 1 ? points[at + 1][1] : null
    const isMax =
      here !== null && before !== null && after !== null && here > before && here > after
    const isMin =
      here !== null && before !== null && after !== null && here < before && here < after
    const inset = step * 0.35
    const wobble = (rand() - 0.5) * 2 * noise * step * 1.6
    const raw = lerpAt(points, x) + (here === null ? wobble : 0)
    const close = isMax
      ? here - inset
      : isMin
        ? here + inset
        : here !== null
          ? here
          : clamp(raw, bottom + inset, top - inset)
    const o = clamp(open, bottom, top)
    const wick = (): number => rand() * step * (0.25 + noise * 0.7)
    bars.push({
      x,
      o,
      c: close,
      h: isMax ? here : Math.max(o, close, Math.min(top, Math.max(o, close) + wick())),
      l: isMin ? here : Math.min(o, close, Math.max(bottom, Math.min(o, close) - wick())),
      v: clamp(lerpAt(volume, x) * (0.8 + rand() * 0.4), 0.03, 1)
    })
    open = close
  }
  return bars
}

// Hand-written candles: [open, high, low, close]
export const candles = (
  rows: readonly (readonly [number, number, number, number])[],
  from = 0
): Bar[] => rows.map(([o, h, l, c], i) => ({ x: from + i, o, h, l, c, v: 0.5 }))

// The same bars in the shape of the app's own indicator functions (shared/ta.ts)
export const asCandles = (bars: readonly Bar[]): Candle[] =>
  bars.map((b) => ({ time: b.x, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v }))

export const closes = (bars: readonly Bar[]): number[] => bars.map((b) => b.c)

// An indicator series as drawable points (bars without a value left out)
export const points = (bars: readonly Bar[], values: readonly (number | null)[]): Pt[] =>
  values.flatMap((v, i) => (v === null || !Number.isFinite(v) ? [] : [[bars[i].x, v] as Pt]))

// A smooth function drawn from a to b
export const sample = (f: (x: number) => number, a: number, b: number, n = 60): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const x = a + ((b - a) * i) / n
    return [x, f(x)] as Pt
  })

// Without what comes before the left edge
export const visible = <T extends Pt | Bar>(list: readonly T[]): T[] =>
  list.filter((p) => ('x' in p ? p.x : p[0]) >= 0)

// Range of values with some room under and over it
export const span = (pts: readonly Pt[], low = 0.1, high = 0.4): [number, number] => {
  const ys = pts.map((p) => p[1])
  const lo = Math.min(...ys)
  const hi = Math.max(...ys)
  const d = hi - lo || 1
  return [lo - d * low, hi + d * high]
}

// Points where a passes b: [bar, value, up]
export const crossings = (a: readonly Pt[], b: readonly Pt[]): [number, number, boolean][] =>
  a.flatMap(([x, y], i): [number, number, boolean][] => {
    if (i === 0 || i >= b.length) return []
    const was = a[i - 1][1] - b[i - 1][1]
    const is = y - b[i][1]
    return was * is < 0 ? [[x, y, is > 0]] : []
  })
