import { atr, ema, linregLast, rsi, sma, stdev, type Series } from '../../../../shared/ta'
import { asCandles, closes, type Bar } from './series'

// Indicators drawn in the lessons and missing from shared/ta.ts. Each one follows the script of the same name included
// in the app (lib/indicatorLibrary.ts, lib/nsSuite.ts), so that a drawing shows what the chart would show.

type Values = readonly (number | null)[]

// f of the last n values of each bar, once there are n of them
function rolling(values: Values, n: number, f: (window: number[]) => number): Series {
  return values.map((_, i) => {
    const window = values.slice(Math.max(0, i - n + 1), i + 1)
    return window.length === n && window.every((v) => v !== null) ? f(window as number[]) : null
  })
}
const sum = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0)
const mean = (v: readonly number[]): number => sum(v) / v.length
const top = (v: readonly number[]): number => Math.max(...v)
const bottom = (v: readonly number[]): number => Math.min(...v)
const join = (a: Values, b: Values, f: (x: number, y: number) => number): Series =>
  a.map((x, i) => {
    const y = b[i]
    return x === null || y === null ? null : f(x, y)
  })
const typical = (b: Bar): number => (b.h + b.l + b.c) / 3
const middle = (bars: readonly Bar[], n: number): Series =>
  join(
    rolling(
      bars.map((b) => b.h),
      n,
      top
    ),
    rolling(
      bars.map((b) => b.l),
      n,
      bottom
    ),
    (h, l) => (h + l) / 2
  )

// ---------- On the price ----------

export const wma = (values: Values, n: number): Series =>
  rolling(values, n, (v) => sum(v.map((x, i) => x * (i + 1))) / ((n * (n + 1)) / 2))

export const hull = (values: Values, n: number): Series =>
  wma(
    join(wma(values, Math.floor(n / 2)), wma(values, n), (half, full) => 2 * half - full),
    Math.floor(Math.sqrt(n))
  )

export const donchian = (bars: readonly Bar[], n: number): { up: Series; low: Series } => ({
  up: rolling(
    bars.map((b) => b.h),
    n,
    top
  ),
  low: rolling(
    bars.map((b) => b.l),
    n,
    bottom
  )
})

// Without the shift of the spans: the drawing moves them forward
export function ichimoku(bars: readonly Bar[]): Record<'tenkan' | 'kijun' | 'a' | 'b', Series> {
  const tenkan = middle(bars, 9)
  const kijun = middle(bars, 26)
  return { tenkan, kijun, a: join(tenkan, kijun, (x, y) => (x + y) / 2), b: middle(bars, 52) }
}

export interface Side {
  value: number
  up: boolean // the trend it follows
}

export function parabolicSar(bars: readonly Bar[], start = 0.02, step = 0.02, max = 0.2): Side[] {
  let up = bars[1].c > bars[0].c
  let extreme = up ? bars[1].h : bars[1].l
  let value = up ? bars[0].l : bars[0].h
  let speed = start
  return bars.slice(1).map((b, k) => {
    const i = k + 1
    let fresh = i === 1
    value += speed * (extreme - value)
    if (up ? value > b.l : value < b.h) {
      value = up ? Math.max(b.h, extreme) : Math.min(b.l, extreme)
      up = !up
      extreme = up ? b.h : b.l
      speed = start
      fresh = true
    }
    if (!fresh && (up ? b.h > extreme : b.l < extreme)) {
      extreme = up ? b.h : b.l
      speed = Math.min(speed + step, max)
    }
    const near = bars.slice(Math.max(0, i - 2), i)
    value = up ? Math.min(value, ...near.map((x) => x.l)) : Math.max(value, ...near.map((x) => x.h))
    return { value, up }
  })
}

export function supertrend(bars: readonly Bar[], factor = 3, length = 10): (Side | null)[] {
  const range = atr(asCandles(bars), length)
  let upper = 0
  let lower = 0
  let up: boolean | null = null
  return bars.map((b, i) => {
    const a = range[i]
    if (a === null) return null
    const mid = (b.h + b.l) / 2
    const before = i > 0 ? bars[i - 1].c : b.c
    const low = mid - factor * a
    const high = mid + factor * a
    lower = up === null || low > lower || before < lower ? low : lower
    upper = up === null || high < upper || before > upper ? high : upper
    up = up === null ? false : up ? b.c >= lower : b.c > upper
    return { value: up ? lower : upper, up }
  })
}

// Chandelier exit on the closes: the stop never moves back while its side holds
export function chandelier(bars: readonly Bar[], n = 22, factor = 3): (Side | null)[] {
  const c = closes(bars)
  const range = atr(asCandles(bars), n)
  const highs = rolling(c, n, top)
  const lows = rolling(c, n, bottom)
  let long: number | null = null
  let short: number | null = null
  let up = true
  return bars.map((b, i) => {
    const a = range[i]
    const h = highs[i]
    const l = lows[i]
    if (a === null || h === null || l === null) return null
    const [oldLong, oldShort]: [number, number] = [long ?? h - factor * a, short ?? l + factor * a]
    long = c[i - 1] > oldLong ? Math.max(h - factor * a, oldLong) : h - factor * a
    short = c[i - 1] < oldShort ? Math.min(l + factor * a, oldShort) : l + factor * a
    up = b.c > oldShort ? true : b.c < oldLong ? false : up
    return { value: up ? long : short, up }
  })
}

// The close the next bar needs for the RSI on simple averages to reach a level
export function reverseRsi(c: readonly number[], level: number, n = 14): Series {
  const change = c.map((v, i) => (i === 0 ? 0 : v - c[i - 1]))
  const ratio = level / (100 - level)
  return c.map((close, i) => {
    if (i < n - 1) return null
    const last = change.slice(i - n + 2, i + 1)
    const gains = sum(last.map((d) => Math.max(d, 0)))
    const losses = sum(last.map((d) => Math.max(-d, 0)))
    return ratio * losses > gains
      ? close + ratio * losses - gains
      : close - (gains / ratio - losses)
  })
}

// Closes in a row above (+) or below (−) the close four bars earlier
export const tdCount = (c: readonly number[], back = 4): number[] =>
  c.reduce<number[]>((list, v, i) => {
    const before = list[i - 1] ?? 0
    const side = i < back ? 0 : Math.sign(v - c[i - back])
    return [...list, side === 0 ? 0 : side * before > 0 ? before + side : side]
  }, [])

// ---------- In their own pane ----------

// Place of a value between the extremes of the last n bars, from 0 to 100
function placeOf(value: Values, high: Values, low: Values, n: number): Series {
  const least = rolling(low, n, bottom)
  const width = join(rolling(high, n, top), least, (h, l) => h - l)
  return join(
    join(value, least, (v, l) => v - l),
    width,
    (v, w) => (w === 0 ? 0 : (v / w) * 100)
  )
}

export const stochastic = (bars: readonly Bar[], n = 14): Series =>
  placeOf(
    closes(bars),
    bars.map((b) => b.h),
    bars.map((b) => b.l),
    n
  )

export const williamsR = (bars: readonly Bar[], n = 14): Series =>
  stochastic(bars, n).map((k) => (k === null ? null : k - 100))

export function stochRsi(c: readonly number[], n = 14, smooth = 3): { k: Series; d: Series } {
  const strength = rsi(c, n)
  const k = rolling(placeOf(strength, strength, strength, n), smooth, mean)
  return { k, d: rolling(k, smooth, mean) }
}

export const cci = (bars: readonly Bar[], n = 20): Series =>
  rolling(bars.map(typical), n, (v) => {
    const m = mean(v)
    return (v[v.length - 1] - m) / (0.015 * mean(v.map((x) => Math.abs(x - m))))
  })

const change = (c: readonly number[], n: number): Series =>
  c.map((v, i) => (i < n ? null : (v / c[i - n] - 1) * 100))

export function kst(c: readonly number[]): { line: Series; signal: Series } {
  const parts = [
    [10, 10],
    [15, 10],
    [20, 10],
    [30, 15]
  ].map(([back, n]) => rolling(change(c, back), n, mean))
  const line = c.map((_, i) => {
    const now = parts.map((p) => p[i])
    return now.every((v) => v !== null) ? sum(now.map((v, k) => (v as number) * (k + 1))) : null
  })
  return { line, signal: rolling(line, 9, mean) }
}

export function ultimate(bars: readonly Bar[]): Series {
  const rows = bars.map((b, i) => {
    const before = i === 0 ? null : bars[i - 1].c
    if (before === null) return null
    const low = Math.min(b.l, before)
    return { pressure: b.c - low, range: Math.max(b.h, before) - low }
  })
  const share = (n: number): Series =>
    join(
      rolling(
        rows.map((r) => r && r.pressure),
        n,
        sum
      ),
      rolling(
        rows.map((r) => r && r.range),
        n,
        sum
      ),
      (p, r) => p / r
    )
  const [fast, mid, slow] = [7, 14, 28].map(share)
  return join(
    join(fast, mid, (f, m) => 4 * f + 2 * m),
    slow,
    (x, s) => (100 * (x + s)) / 7
  )
}

// Money flow index. sizes = the volume of each bar, or the open interest for the OIMFI
export function moneyFlow(bars: readonly Bar[], sizes: readonly number[], n = 14): Series {
  const price = bars.map(typical)
  const flow = (way: 1 | -1): Series =>
    rolling(
      price.map((p, i) => (i === 0 ? null : (p - price[i - 1]) * way > 0 ? p * sizes[i] : 0)),
      n,
      sum
    )
  return join(flow(1), flow(-1), (up, down) => (down === 0 ? 100 : 100 - 100 / (1 + up / down)))
}

// Yearly volatility over n bars, and its percentile among the values of the `year` bars before. Each move is compared
// with the average of the n moves that end on it, as in NS HVP Percentile.
export function volatilityRank(
  c: readonly number[],
  n = 30,
  year = 252
): { hv: Series; hvp: Series } {
  const moves = c.map((v, i) => (i === 0 ? null : Math.log(v / c[i - 1])))
  const spread = join(moves, rolling(moves, n, mean), (m, average) => (m - average) ** 2)
  const hv = rolling(spread, n, (v) => 100 * Math.sqrt((sum(v) / (n - 1)) * year))
  const hvp = hv.map((v, i) => {
    const past = hv.slice(Math.max(0, i - year), i)
    if (v === null || past.length < year || past.some((p) => p === null)) return null
    return (past.filter((p) => (p as number) <= v).length / year) * 100
  })
  return { hv, hvp }
}

export interface Squeeze {
  bands: { bbUp: Series; bbLow: Series; kcUp: Series; kcLow: Series }
  on: boolean[]
  momentum: Series
}
export function ttmSqueeze(bars: readonly Bar[], n = 20): Squeeze {
  const c = closes(bars)
  const basis = sma(c, n)
  const dev = stdev(c, n)
  const range = atr(asCandles(bars), n)
  const band = (width: Series, k: number): Series => join(basis, width, (m, w) => m + k * w)
  const [bbUp, bbLow, kcUp, kcLow] = [
    band(dev, 2),
    band(dev, -2),
    band(range, 1.5),
    band(range, -1.5)
  ]
  const centre = join(middle(bars, n), basis, (m, b) => (m + b) / 2)
  const gap = centre.map((m, i) => (m === null ? null : c[i] - m))
  return {
    bands: { bbUp, bbLow, kcUp, kcLow },
    on: c.map((_, i) => {
      const [a, b, x, y] = [bbUp[i], bbLow[i], kcUp[i], kcLow[i]]
      return a !== null && b !== null && x !== null && y !== null && a < x && b > y
    }),
    momentum: rolling(gap, n, (v) => linregLast(v, n) ?? 0)
  }
}

export const supportBand = (c: readonly number[]): { sma20: Series; ema21: Series } => ({
  sma20: sma(c, 20),
  ema21: ema(c, 21)
})
