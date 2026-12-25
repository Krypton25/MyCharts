import type { Candle } from '../types'
import { atr } from '../ta'
import type { ResultRow } from '../patternsBacktest'
import { isPivot, provisionalPivot } from './swings'
import { FOLLOW_LOGIC, num, widen, type TabValues } from '../backtestSettings'
import {
  exitRules,
  followTrades,
  tradeResults,
  type FollowedTrade,
  type SimpleTrade
} from './tradeStats'

// Classic chart patterns in plain TypeScript: head and shoulders, double and triple tops and bottoms, triangles,
// wedges, rectangles and broadening formations, flags and pennants, cups and handles. One engine for the native
// chart pattern drawings (renderer/lib/autoChartRun.ts) and the Chart patterns tab of the Patterns backtest (with
// CHART_DEFAULTS and every kind on). Ported from the former Pine scripts (tools/patterns/backup-v3.139.4).
//
// Life of a pattern:
// - forming: its last pivot is provisional (the extreme of the last bars, `early` bars or more after it, fewer than
//   the pivot length): the pattern as it would be if that pivot holds;
// - waiting: its last pivot is confirmed (a pivot length after it); it waits for a close beyond its breakout level
//   (neckline, trendline, rim) for at most maxWait bars, and is given up when the price passes its invalidation
//   level (expired);
// - broken: the breakout close is the entry; flags and pennants are found at their breakout.
//
// Trade rules (from the reference statistics of each pattern: confirmation, stop opposite the breakout, measure rule):
// - entry: the close of the bar that confirms the pattern (closes beyond its neckline, trendline or rim);
// - stop: the invalidation level of the pattern (head, highest peak, opposite trendline, flag extreme, handle low),
//   pushed stopAtr × ATR 14 further;
// - targets: the pattern height projected from the breakout level, times t1..t3, nearest first; 0 = "auto", the
//   share of patterns that reach the full target in the reference statistics. Default: half the height, auto, the
//   full height (the classic measured move);
// - on the entry bar nothing counts; from the next bar the stop counts first when one bar touches both.

export type ChartPatternId =
  | 'hs'
  | 'invHs'
  | 'doubleTop'
  | 'doubleBottom'
  | 'tripleTop'
  | 'tripleBottom'
  | 'ascTriangleUp'
  | 'ascTriangleDown'
  | 'descTriangleUp'
  | 'descTriangleDown'
  | 'symTriangleUp'
  | 'symTriangleDown'
  | 'risingWedgeUp'
  | 'risingWedgeDown'
  | 'fallingWedgeUp'
  | 'fallingWedgeDown'
  | 'rectangleUp'
  | 'rectangleDown'
  | 'bullFlag'
  | 'bearFlag'
  | 'bullPennant'
  | 'bearPennant'
  | 'cup'
  | 'invCup'

export interface ChartPatternSpec {
  id: ChartPatternId
  name: string
  hitRate: number // share of patterns meeting the full measured target in the reference statistics
}

// In the order of the results table
export const CHART_PATTERNS: readonly ChartPatternSpec[] = [
  { id: 'hs', name: 'Head & shoulders', hitRate: 0.51 },
  { id: 'invHs', name: 'Inverse H&S', hitRate: 0.71 },
  { id: 'doubleTop', name: 'Double top', hitRate: 0.43 },
  { id: 'doubleBottom', name: 'Double bottom', hitRate: 0.65 },
  { id: 'tripleTop', name: 'Triple top', hitRate: 0.49 },
  { id: 'tripleBottom', name: 'Triple bottom', hitRate: 0.74 },
  { id: 'ascTriangleUp', name: 'Ascending triangle ↑', hitRate: 0.7 },
  { id: 'ascTriangleDown', name: 'Ascending triangle ↓', hitRate: 0.44 },
  { id: 'descTriangleUp', name: 'Descending triangle ↑', hitRate: 0.64 },
  { id: 'descTriangleDown', name: 'Descending triangle ↓', hitRate: 0.5 },
  { id: 'symTriangleUp', name: 'Symmetrical triangle ↑', hitRate: 0.58 },
  { id: 'symTriangleDown', name: 'Symmetrical triangle ↓', hitRate: 0.36 },
  { id: 'risingWedgeUp', name: 'Rising wedge ↑', hitRate: 0.63 },
  { id: 'risingWedgeDown', name: 'Rising wedge ↓', hitRate: 0.32 },
  { id: 'fallingWedgeUp', name: 'Falling wedge ↑', hitRate: 0.62 },
  { id: 'fallingWedgeDown', name: 'Falling wedge ↓', hitRate: 0.29 },
  { id: 'rectangleUp', name: 'Rectangle ↑', hitRate: 0.78 },
  { id: 'rectangleDown', name: 'Rectangle ↓', hitRate: 0.54 },
  { id: 'bullFlag', name: 'Bull flag', hitRate: 0.46 },
  { id: 'bearFlag', name: 'Bear flag', hitRate: 0.46 },
  { id: 'bullPennant', name: 'Bull pennant', hitRate: 0.35 },
  { id: 'bearPennant', name: 'Bear pennant', hitRate: 0.32 },
  { id: 'cup', name: 'Cup & handle', hitRate: 0.61 },
  { id: 'invCup', name: 'Inverse cup & handle', hitRate: 0.62 }
]
const SPEC = new Map(CHART_PATTERNS.map((s) => [s.id, s]))

// The three target fractions of the pattern height, nearest first; 0 = the pattern's hit rate
export const targetFractions = (id: ChartPatternId, wanted: number[]): number[] =>
  wanted.map((f) => (f === 0 ? (SPEC.get(id)?.hitRate ?? 0.5) : f)).sort((a, b) => a - b)

// ---------- Options ----------

export type ChartFamily = 'hs' | 'tops' | 'triangles' | 'flags' | 'cup'
// What each script lets the user switch off (the Detection checkboxes)
export type ChartKind =
  | 'hs'
  | 'invHs'
  | 'double'
  | 'triple'
  | 'triangle'
  | 'wedge'
  | 'rect'
  | 'broad'
  | 'bull'
  | 'bear'
  | 'cup'
  | 'invCup'

// confirmed: breakouts count once the last pivot is confirmed (a pivot length after it); early: from the bar after
// that pivot, still provisional, so the breakouts that fail before its confirmation are traded too
export type PatternEntry = 'confirmed' | 'early'

export interface ChartOptions {
  len: number // pivot length
  maxWait: number // bars a pattern waits for its breakout
  hsTol: number // shoulder tolerance (ATR)
  topTol: number // peak tolerance (ATR)
  topDepth: number // minimum trough depth (ATR)
  flatPct: number // flat side of a triangle, %
  poleLen: number
  poleAtr: number
  minFlag: number
  maxFlag: number
  maxRetrace: number // % of the pole
  rimTol: number
  minCup: number
  maxCup: number
  cupDepth: number
  cupDepthPct: number
  roundPct: number
  maxHandle: number
  kinds: Record<ChartKind, boolean>
  volume: boolean // a breakout needs a volume above its 20-bar average
  targets: number[] // T1, T2, T3 as fractions of the height (0 = auto)
  stopAtr: number // the stop pushed this many ATR 14 past the invalidation level
  entry: PatternEntry // when the breakout of a pattern can be taken
  early: number // bars after a provisional last pivot before a forming pattern is shown (0 = none)
}

export const CHART_DEFAULTS: ChartOptions = {
  len: 5,
  maxWait: 30,
  hsTol: 1.5,
  topTol: 0.75,
  topDepth: 2,
  flatPct: 1,
  poleLen: 10,
  poleAtr: 4,
  minFlag: 4,
  maxFlag: 20,
  maxRetrace: 50,
  rimTol: 1.5,
  minCup: 10,
  maxCup: 200,
  cupDepth: 3,
  cupDepthPct: 80,
  roundPct: 30,
  maxHandle: 50,
  kinds: {
    hs: true,
    invHs: true,
    double: true,
    triple: true,
    triangle: true,
    wedge: true,
    rect: true,
    broad: true,
    bull: true,
    bear: true,
    cup: true,
    invCup: true
  },
  volume: false,
  targets: [0.5, 0, 1],
  stopAtr: 0,
  entry: 'confirmed',
  early: 0
}

// ---------- Patterns ----------

export interface Pt {
  bar: number
  price: number
}

// A line of the pattern drawn from bar `from` (neckline, rim, trendline, flag side): its price at any bar
export interface PatternEdge {
  from: number
  at: (x: number) => number
  role: 'neck' | 'side' | 'flag'
}

export type PatternState = 'forming' | 'waiting' | 'broken' | 'expired'

export interface ChartPattern {
  family: ChartFamily
  kind: ChartKind
  name: string // 'Double top', 'Ascending triangle'...
  up: boolean | null // the direction it announces (null: either way until the breakout); after it, the breakout's
  legs: Pt[] // the swings joined by the pattern (cup: the handle; flag: the pole)
  bowl?: [Pt, Pt, Pt] // cup: rim, bottom, rim
  edges: PatternEdge[]
  apex: number | null // where converging trendlines meet
  first: number // first bar of the pattern
  last: number // its last pivot (provisional when forming)
  known: number // bar where it is known (forming: the last bar)
  state: PatternState
  until: number | null // breakout bar (broken) or bar where it was given up (expired)
  stopLevel: number | null // invalidation level, before the ATR buffer (null: either way)
  plan: SimpleTrade | null // the trade it announces if it breaks out now (forming, waiting)
  trade: FollowedTrade | null // broken: the trade from the breakout close
}

interface Scan {
  patterns: ChartPattern[]
  trades: SimpleTrade[] // the breakouts, in the order they happen
}

// Every pattern over the bars. log: heights and sloped lines on log prices (the percentage), else on prices.
export function scanChartPatterns(candles: Candle[], log: boolean, o: ChartOptions): Scan {
  const n = candles.length
  const patterns: ChartPattern[] = []
  const trades: SimpleTrade[] = []
  if (n < 30) return { patterns, trades }
  const LEN = Math.max(1, Math.round(o.len))
  const highs = candles.map((c) => c.high)
  const lows = candles.map((c) => c.low)
  const closes = candles.map((c) => c.close)
  const atrs = atr(candles, 14)
  const volAvg = candles.map((_, i) => {
    if (i < 19) return NaN
    let s = 0
    for (let j = i - 19; j <= i; j++) s += candles[j].volume
    return s / 20
  })
  const volOk = (i: number): boolean => !o.volume || candles[i].volume > volAvg[i]
  const toY = (p: number): number => (log ? Math.log(Math.max(p, 1e-12)) : p)
  const toPrice = (y: number): number => (log ? Math.exp(y) : y)
  const ph: Pt[] = []
  const pl: Pt[] = []
  const nth = (list: Pt[], k: number): Pt | undefined => list[list.length - 1 - k]
  const wanted = o.targets

  // The trade of a pattern breaking out at bar i: targets = fractions of `height` (y units) from `from` (a price)
  const tradeOf = (
    id: ChartPatternId,
    up: boolean,
    i: number,
    from: number,
    entry: number,
    height: number,
    stop: number
  ): SimpleTrade | null => {
    if (!(height > 0)) return null
    const y = toY(from)
    const targets = targetFractions(id, wanted).map((f) =>
      toPrice(up ? y + f * height : y - f * height)
    )
    const s = widen(up, stop, o.stopAtr * (atrs[i] ?? 0))
    return { id, up, entryBar: i, entry, stop: s, targets }
  }
  const breakout = (p: ChartPattern, t: SimpleTrade | null, i: number, up: boolean): void => {
    p.state = 'broken'
    p.until = i
    p.up = up
    if (t) {
      trades.push(t)
      tradesOf.set(t, p)
    }
  }
  const tradesOf = new Map<SimpleTrade, ChartPattern>()
  const giveUp = (p: ChartPattern | null, i: number): null => {
    if (p && p.state === 'waiting') {
      p.state = 'expired'
      p.until = i
    }
    return null
  }
  const base = (
    family: ChartFamily,
    kind: ChartKind,
    name: string,
    up: boolean | null,
    legs: Pt[],
    edges: PatternEdge[],
    known: number,
    forming: boolean,
    stopLevel: number | null
  ): ChartPattern => ({
    family,
    kind,
    name,
    up,
    legs,
    edges,
    apex: null,
    first: legs.length > 0 ? legs[0].bar : known,
    last: legs.length > 0 ? legs[legs.length - 1].bar : known,
    known,
    state: forming ? 'forming' : 'waiting',
    until: null,
    stopLevel,
    plan: null,
    trade: null
  })
  // straight on the axis scale (log or linear) through two swings
  const through = (a: Pt, b: Pt): ((x: number) => number) => {
    const slope = (toY(b.price) - toY(a.price)) / (b.bar - a.bar)
    return (x) => toPrice(toY(b.price) + slope * (x - b.bar))
  }

  // ---- state of each family: the pattern waiting for its breakout, and where the last one ended ----
  let hsEnd = -1
  // (declared with `as`: set inside the find* closures, TypeScript would otherwise take them for always null)
  type Hs = { p: ChartPattern; head: Pt; neck: (x: number) => number }
  let hsTop = null as Hs | null
  let hsBot = null as Hs | null
  let lastTop = -1
  let lastBottom = -1
  type Top = { p: ChartPattern; id: ChartPatternId; peak: number; neck: number }
  let topP = null as Top | null
  let botP = null as Top | null
  let triEnd = -1
  type GeoKind = 'asc' | 'desc' | 'sym' | 'rising' | 'falling' | 'rect' | 'broad'
  type Geo = {
    p: ChartPattern
    kind: GeoKind
    u0: number
    sH: number
    l0: number
    sL: number
    x0: number
    x1: number
    height: number // y units, where the pattern is widest
  }
  let geo = null as Geo | null
  const upperAt = (g: Omit<Geo, 'p'>, x: number): number => g.u0 + g.sH * (x - g.x0)
  const lowerAt = (g: Omit<Geo, 'p'>, x: number): number => g.l0 + g.sL * (x - g.x0)
  let lastBull = -1
  let lastBear = -1
  const phList: Pt[] = []
  const plList: Pt[] = []
  let lastCup = -1
  let lastInv = -1
  type Cup = { p: ChartPattern; rim: number; bottom: number; handle: Pt }
  let cupP = null as Cup | null
  let invP = null as Cup | null

  // ===== Detection on a new pivot (i: the bar where it is known; forming: a provisional pivot at the end) =====

  const findHs = (i: number, a: number, newH: boolean, newL: boolean, forming: boolean): void => {
    const [H0, H1, H2] = [nth(ph, 0), nth(ph, 1), nth(ph, 2)]
    const [L0, L1, L2] = [nth(pl, 0), nth(pl, 1), nth(pl, 2)]
    if (o.kinds.hs && newH && H0 && H1 && H2 && L0 && L1) {
      const order =
        H2.bar > hsEnd && H2.bar < L1.bar && L1.bar < H1.bar && H1.bar < L0.bar && L0.bar < H0.bar
      const ok =
        Math.abs(H0.price - H2.price) <= o.hsTol * a &&
        H1.price > H0.price &&
        H1.price > H2.price &&
        Math.abs(L0.price - L1.price) <= o.hsTol * 2 * a &&
        Math.max(L0.price, L1.price) < Math.min(H0.price, H2.price)
      if (order && ok) {
        const neck = through(L1, L0)
        const p = base(
          'hs',
          'hs',
          'Head & shoulders',
          false,
          [H2, L1, H1, L0, H0],
          [],
          i,
          forming,
          H1.price
        )
        p.edges = [{ from: L1.bar, at: neck, role: 'neck' }]
        patterns.push(p)
        if (!forming) {
          giveUp(hsTop?.p ?? null, i)
          hsTop = { p, head: H1, neck }
          hsEnd = H0.bar
        }
      }
    }
    if (o.kinds.invHs && newL && L0 && L1 && L2 && H0 && H1) {
      const order =
        L2.bar > hsEnd && L2.bar < H1.bar && H1.bar < L1.bar && L1.bar < H0.bar && H0.bar < L0.bar
      const ok =
        Math.abs(L0.price - L2.price) <= o.hsTol * a &&
        L1.price < L0.price &&
        L1.price < L2.price &&
        Math.abs(H0.price - H1.price) <= o.hsTol * 2 * a &&
        Math.min(H0.price, H1.price) > Math.max(L0.price, L2.price)
      if (order && ok) {
        const neck = through(H1, H0)
        const p = base(
          'hs',
          'invHs',
          'Inverse H&S',
          true,
          [L2, H1, L1, H0, L0],
          [],
          i,
          forming,
          L1.price
        )
        p.edges = [{ from: H1.bar, at: neck, role: 'neck' }]
        patterns.push(p)
        if (!forming) {
          giveUp(hsBot?.p ?? null, i)
          hsBot = { p, head: L1, neck }
          hsEnd = L0.bar
        }
      }
    }
  }

  const findTops = (i: number, a: number, newH: boolean, newL: boolean, forming: boolean): void => {
    const [H0, H1, H2] = [nth(ph, 0), nth(ph, 1), nth(ph, 2)]
    const [L0, L1, L2] = [nth(pl, 0), nth(pl, 1), nth(pl, 2)]
    const near = (x: number, y: number): boolean => Math.abs(x - y) <= o.topTol * a
    if (newH && H0) {
      const triple =
        o.kinds.triple &&
        !!(H1 && H2 && L0 && L1) &&
        H2.bar > lastTop &&
        H2.bar < L1.bar &&
        L1.bar < H1.bar &&
        H1.bar < L0.bar &&
        L0.bar < H0.bar &&
        near(H0.price, H1.price) &&
        near(H1.price, H2.price) &&
        near(H0.price, H2.price) &&
        Math.max(H0.price, H1.price, H2.price) - Math.max(L0.price, L1.price) >= o.topDepth * a
      const double =
        o.kinds.double &&
        !!(H1 && L0) &&
        H1.bar > lastTop &&
        H1.bar < L0.bar &&
        L0.bar < H0.bar &&
        near(H0.price, H1.price) &&
        Math.min(H0.price, H1.price) - L0.price >= o.topDepth * a &&
        H0.bar - H1.bar >= 2 * LEN
      if ((triple && H1 && H2 && L0 && L1) || (double && H1 && L0)) {
        const legs = triple && H2 && L1 ? [H2, L1, H1!, L0!, H0] : [H1!, L0!, H0]
        const neck = triple && L1 ? Math.min(L0!.price, L1.price) : L0!.price
        const peak = Math.max(...legs.filter((_, k) => k % 2 === 0).map((x) => x.price))
        const id: ChartPatternId = triple ? 'tripleTop' : 'doubleTop'
        const p = base(
          'tops',
          triple ? 'triple' : 'double',
          triple ? 'Triple top' : 'Double top',
          false,
          legs,
          [],
          i,
          forming,
          peak
        )
        p.edges = [{ from: (triple && L1 ? L1 : L0!).bar, at: () => neck, role: 'neck' }]
        patterns.push(p)
        if (!forming) {
          giveUp(topP?.p ?? null, i)
          topP = { p, id, peak, neck }
          lastTop = H0.bar
        }
      }
    }
    if (newL && L0) {
      const triple =
        o.kinds.triple &&
        !!(L1 && L2 && H0 && H1) &&
        L2.bar > lastBottom &&
        L2.bar < H1.bar &&
        H1.bar < L1.bar &&
        L1.bar < H0.bar &&
        H0.bar < L0.bar &&
        near(L0.price, L1.price) &&
        near(L1.price, L2.price) &&
        near(L0.price, L2.price) &&
        Math.min(H0.price, H1.price) - Math.min(L0.price, L1.price, L2.price) >= o.topDepth * a
      const double =
        o.kinds.double &&
        !!(L1 && H0) &&
        L1.bar > lastBottom &&
        L1.bar < H0.bar &&
        H0.bar < L0.bar &&
        near(L0.price, L1.price) &&
        H0.price - Math.max(L0.price, L1.price) >= o.topDepth * a &&
        L0.bar - L1.bar >= 2 * LEN
      if ((triple && L1 && L2 && H0 && H1) || (double && L1 && H0)) {
        const legs = triple && L2 && H1 ? [L2, H1, L1!, H0!, L0] : [L1!, H0!, L0]
        const neck = triple && H1 ? Math.max(H0!.price, H1.price) : H0!.price
        const peak = Math.min(...legs.filter((_, k) => k % 2 === 0).map((x) => x.price))
        const id: ChartPatternId = triple ? 'tripleBottom' : 'doubleBottom'
        const p = base(
          'tops',
          triple ? 'triple' : 'double',
          triple ? 'Triple bottom' : 'Double bottom',
          true,
          legs,
          [],
          i,
          forming,
          peak
        )
        p.edges = [{ from: (triple && H1 ? H1 : H0!).bar, at: () => neck, role: 'neck' }]
        patterns.push(p)
        if (!forming) {
          giveUp(botP?.p ?? null, i)
          botP = { p, id, peak, neck }
          lastBottom = L0.bar
        }
      }
    }
  }

  const findGeo = (
    i: number,
    a: number,
    close: number,
    forming: boolean,
    lastBar: number // the lines hold the wicks up to this bar
  ): void => {
    const [H0, H1] = [nth(ph, 0), nth(ph, 1)]
    const [L0, L1] = [nth(pl, 0), nth(pl, 1)]
    if (!(
      H0 &&
      H1 &&
      L0 &&
      L1 &&
      Math.min(H1.bar, L1.bar) > triEnd &&
      H1.bar < L0.bar &&
      L1.bar < H0.bar
    ))
      return
    const x0 = Math.min(H1.bar, L1.bar)
    const x1 = Math.max(H0.bar, L0.bar)
    const [yh0, yh1, yl0, yl1] = [H0.price, H1.price, L0.price, L1.price].map(toY)
    const sH = (yh0 - yh1) / (H0.bar - H1.bar)
    const sL = (yl0 - yl1) / (L0.bar - L1.bar)
    const flatH = (Math.abs(H0.price - H1.price) / H0.price) * 100 <= o.flatPct
    const flatL = (Math.abs(L0.price - L1.price) / L0.price) * 100 <= o.flatPct
    const widthStart = yh1 + sH * (x0 - H1.bar) - (yl1 + sL * (x0 - L1.bar))
    const widthEnd = yh1 + sH * (x1 - H1.bar) - (yl1 + sL * (x1 - L1.bar))
    const converging = widthEnd > 0 && widthEnd < widthStart * 0.85
    const slack = log ? (0.5 * a) / close : 0.5 * a
    let inside = true
    for (let b = x0; b <= lastBar && inside; b++)
      inside = !(
        toY(highs[b]) > yh1 + sH * (b - H1.bar) + slack ||
        toY(lows[b]) < yl1 + sL * (b - L1.bar) - slack
      )
    let kind: GeoKind | null = null
    if (inside) {
      if (converging) {
        if (flatH && sL > 0 && !flatL) kind = 'asc'
        else if (flatL && sH < 0 && !flatH) kind = 'desc'
        else if (sH < 0 && sL > 0 && !flatH && !flatL) kind = 'sym'
        else if (sH > 0 && sL > 0 && !flatH && !flatL) kind = 'rising'
        else if (sH < 0 && sL < 0 && !flatH && !flatL) kind = 'falling'
      } else if (flatH && flatL && widthStart > 0 && widthEnd > 0) kind = 'rect'
      else if (sH > 0 && sL < 0 && widthStart > 0 && widthEnd > widthStart * 1.15) kind = 'broad'
    }
    if (!kind) return
    const shown: ChartKind =
      kind === 'rising' || kind === 'falling'
        ? 'wedge'
        : kind === 'rect'
          ? 'rect'
          : kind === 'broad'
            ? 'broad'
            : 'triangle'
    if (!o.kinds[shown]) return
    const g = {
      kind,
      u0: yh1 + sH * (x0 - H1.bar),
      sH,
      l0: yl1 + sL * (x0 - L1.bar),
      sL,
      x0,
      x1,
      height: Math.max(widthStart, widthEnd)
    }
    const name = {
      asc: 'Ascending triangle',
      desc: 'Descending triangle',
      sym: 'Symmetrical triangle',
      rising: 'Rising wedge',
      falling: 'Falling wedge',
      rect: 'Rectangle',
      broad: 'Broadening'
    }[kind]
    // the way it usually breaks out (none for the symmetrical ones)
    const bias =
      kind === 'asc' || kind === 'falling'
        ? true
        : kind === 'desc' || kind === 'rising'
          ? false
          : null
    const legs = [H1, L1, H0, L0].sort((p, q) => p.bar - q.bar)
    const p = base('triangles', shown, name, bias, legs, [], i, forming, null)
    p.legs = []
    p.first = x0
    p.last = x1
    p.edges = [
      { from: H1.bar, at: (x) => toPrice(upperAt(g, x)), role: 'side' },
      { from: L1.bar, at: (x) => toPrice(lowerAt(g, x)), role: 'side' }
    ]
    const closing = sL - sH
    p.apex = closing > 0 ? Math.floor(x0 + (g.u0 - g.l0) / closing) : null
    patterns.push(p)
    if (!forming) {
      giveUp(geo?.p ?? null, i)
      geo = { ...g, p }
      triEnd = x1
    }
  }

  // Flag at bar i: the pole and the flag on the bars before i (null when there is none)
  type Flag = {
    id: ChartPatternId
    k: number
    pole: [Pt, Pt]
    extreme: number // flag low (bull) or high (bear): the stop
    end: number // flag line of the breakout side at bar i-1 (y units)
    slope: number
    other: [number, number] // the other side: y at i-1, slope
  }
  const flagAt = (i: number, bull: boolean): Flag | null => {
    if (i <= o.maxFlag + o.poleLen + 15) return null
    if (bull ? i - lastBull <= o.maxFlag : i - lastBear <= o.maxFlag) return null
    const a = atrs[i - 1 < n ? Math.min(i, n - 1) : n - 1] ?? NaN
    const flat = (log ? a / closes[Math.min(i, n - 1)] : a) * 0.03
    // line along the wicks of bars i-1 .. i-k (x = -1 .. -k): least squares, moved out to the farthest wick
    const fit = (src: (j: number) => number, k: number, side: 1 | -1): [number, number] => {
      let sx = 0
      let sy = 0
      let sxy = 0
      let sxx = 0
      for (let j = 1; j <= k; j++) {
        const x = -j
        const y = src(i - j)
        sx += x
        sy += y
        sxy += x * y
        sxx += x * x
      }
      const slope = (k * sxy - sx * sy) / (k * sxx - sx * sx)
      const icept = (sy - slope * sx) / k
      let edge = 0
      for (let j = 1; j <= k; j++) edge = Math.max(edge, side * (src(i - j) - (icept - slope * j)))
      return [icept - slope + side * edge, slope]
    }
    const yH = (j: number): number => toY(highs[j])
    const yL = (j: number): number => toY(lows[j])
    // highest (lowest) of the maxFlag bars ending at i-1: the pole top (bottom)
    let topBar = i - 1
    for (let j = i - 1; j >= i - o.maxFlag; j--)
      if (bull ? highs[j] > highs[topBar] : lows[j] < lows[topBar]) topBar = j
    const k = i - topBar - 1
    if (k < o.minFlag) return null
    const top = bull ? highs[topBar] : lows[topBar]
    let foot = bull ? lows[topBar] : highs[topBar]
    let footBar = topBar
    for (let j = topBar; j >= topBar - o.poleLen; j--)
      if (bull ? lows[j] < foot : highs[j] > foot) {
        foot = bull ? lows[j] : highs[j]
        footBar = j
      }
    const pole = Math.abs(top - foot)
    let extreme = bull ? lows[i - 1] : highs[i - 1]
    for (let j = 1; j <= k; j++)
      extreme = bull ? Math.min(extreme, lows[i - j]) : Math.max(extreme, highs[i - j])
    const [hEnd, hSlope] = fit(yH, k, 1)
    const [lEnd, lSlope] = fit(yL, k, -1)
    const pennant = hSlope < -flat && lSlope > flat
    const flagShape = bull ? hSlope <= flat && lSlope <= flat : hSlope >= -flat && lSlope >= -flat
    const id: ChartPatternId | null = pennant
      ? bull
        ? 'bullPennant'
        : 'bearPennant'
      : flagShape
        ? bull
          ? 'bullFlag'
          : 'bearFlag'
        : null
    if (
      !id ||
      !(pole >= o.poleAtr * (atrs[topBar] ?? NaN)) ||
      !(Math.abs(top - extreme) <= (pole * o.maxRetrace) / 100)
    )
      return null
    return {
      id,
      k,
      pole: [
        { bar: footBar, price: foot },
        { bar: topBar, price: top }
      ],
      extreme,
      end: bull ? hEnd : lEnd,
      slope: bull ? hSlope : lSlope,
      other: bull ? [lEnd, lSlope] : [hEnd, hSlope]
    }
  }
  const flagPattern = (f: Flag, i: number, bull: boolean, forming: boolean): ChartPattern => {
    const name = CHART_PATTERNS.find((s) => s.id === f.id)?.name ?? ''
    const p = base(
      'flags',
      bull ? 'bull' : 'bear',
      name,
      bull,
      f.pole,
      [],
      forming ? n - 1 : i,
      forming,
      f.extreme
    )
    const line =
      (end: number, slope: number) =>
      (x: number): number =>
        toPrice(end + slope * (x - (i - 1)))
    p.edges = [
      { from: i - f.k, at: line(f.end, f.slope), role: 'flag' },
      { from: i - f.k, at: line(f.other[0], f.other[1]), role: 'flag' }
    ]
    p.last = i - 1
    return p
  }

  const cupOf = (
    bull: boolean,
    D: Pt,
    a: number
  ): (Omit<Cup, 'p'> & { A: Pt; B: Pt; C: Pt }) | null => {
    const rims = bull ? phList : plList
    if (rims.length < 2) return null
    const C = rims[rims.length - 1]
    if (C.bar >= D.bar || C.bar <= (bull ? lastCup : lastInv)) return null
    for (let k = rims.length - 2; k >= 0; k--) {
      const A = rims[k]
      if (
        C.bar - A.bar > o.maxCup ||
        (bull ? A.price > C.price + o.rimTol * a : A.price < C.price - o.rimTol * a)
      )
        break
      if (C.bar - A.bar < o.minCup || Math.abs(A.price - C.price) > o.rimTol * a) continue
      const rimEdge = bull ? Math.min(A.price, C.price) : Math.max(A.price, C.price)
      let B: Pt = { bar: C.bar, price: bull ? lows[C.bar] : highs[C.bar] }
      for (let j = C.bar; j >= A.bar; j--)
        if (bull ? lows[j] < B.price : highs[j] > B.price)
          B = { bar: j, price: bull ? lows[j] : highs[j] }
      const depth = bull ? rimEdge - B.price : B.price - rimEdge
      let half = 0
      for (let j = A.bar; j <= C.bar; j++)
        if (bull ? lows[j] <= B.price + depth / 2 : highs[j] >= B.price - depth / 2) half++
      const pos = (B.bar - A.bar) / (C.bar - A.bar)
      const handleOk = bull
        ? C.price - D.price <= (depth * o.maxHandle) / 100 && D.price > B.price + depth / 2
        : D.price - C.price <= (depth * o.maxHandle) / 100 && D.price < B.price - depth / 2
      if (
        depth >= o.cupDepth * a &&
        depth <= (rimEdge * o.cupDepthPct) / 100 &&
        pos >= 0.2 &&
        pos <= 0.8 &&
        half * 100 >= o.roundPct * (C.bar - A.bar + 1) &&
        handleOk &&
        D.bar - C.bar <= (C.bar - A.bar) / 2
      )
        return {
          rim: bull ? Math.max(A.price, C.price) : Math.min(A.price, C.price),
          bottom: B.price,
          handle: D,
          A,
          B,
          C
        }
    }
    return null
  }
  const findCup = (i: number, a: number, D: Pt, bull: boolean, forming: boolean): void => {
    if (!o.kinds[bull ? 'cup' : 'invCup']) return
    const cup = cupOf(bull, D, a)
    if (!cup) return
    const p = base(
      'cup',
      bull ? 'cup' : 'invCup',
      bull ? 'Cup & handle' : 'Inverse cup & handle',
      bull,
      [cup.C, D],
      [{ from: cup.A.bar, at: () => cup.rim, role: 'neck' }],
      i,
      forming,
      D.price
    )
    p.bowl = [cup.A, cup.B, cup.C]
    p.first = cup.A.bar
    patterns.push(p)
    if (forming) return
    if (bull) {
      giveUp(cupP?.p ?? null, i)
      cupP = { p, rim: cup.rim, bottom: cup.bottom, handle: D }
      lastCup = D.bar
    } else {
      giveUp(invP?.p ?? null, i)
      invP = { p, rim: cup.rim, bottom: cup.bottom, handle: D }
      lastInv = D.bar
    }
  }

  // ===== The trade of a pattern that breaks out at `bar`, entered at `entry` (none given: at the breakout level) =====
  const planOf = (p: ChartPattern, bar: number, entry?: number): SimpleTrade | null => {
    if (p.up === null || p.stopLevel === null || p.family === 'flags') return p.plan
    const edge = p.family === 'triangles' ? p.edges[p.up ? 0 : 1] : p.edges[0]
    const level = edge.at(bar)
    let height = 0
    let id: ChartPatternId | null = null
    if (p.family === 'hs') {
      const head = p.legs[2]
      height = Math.abs(toY(head.price) - toY(edge.at(head.bar)))
      id = p.up ? 'invHs' : 'hs'
    } else if (p.family === 'tops') {
      height = Math.abs(toY(p.stopLevel) - toY(level))
      id =
        p.kind === 'triple'
          ? p.up
            ? 'tripleBottom'
            : 'tripleTop'
          : p.up
            ? 'doubleBottom'
            : 'doubleTop'
    } else if (p.family === 'cup' && p.bowl) {
      height = Math.abs(toY(level) - toY(p.bowl[1].price))
      id = p.up ? 'cup' : 'invCup'
    } else if (p.family === 'triangles') {
      const [u, l] = p.edges
      height = Math.max(...[p.first, p.last].map((x) => Math.abs(toY(u.at(x)) - toY(l.at(x)))))
      const prefix = {
        'Ascending triangle': 'ascTriangle',
        'Descending triangle': 'descTriangle',
        'Rising wedge': 'risingWedge',
        'Falling wedge': 'fallingWedge',
        'Symmetrical triangle': 'symTriangle',
        Rectangle: 'rectangle'
      }[p.name]
      id = prefix ? (`${prefix}${p.up ? 'Up' : 'Down'}` as ChartPatternId) : null
      return id
        ? tradeOf(id, p.up, bar, level, entry ?? level, height, p.edges[p.up ? 1 : 0].at(bar))
        : null
    }
    return id ? tradeOf(id, p.up, bar, level, entry ?? level, height, p.stopLevel) : null
  }

  // ===== Early entry: the patterns a provisional last pivot makes at bar i, when this bar's close breaks out =====
  // Only bars up to i are read. The swings are used up, as by a confirmed pattern: one trade per formation, kept even
  // when the next bars undo that last pivot.
  const enterEarly = (i: number, a: number): void => {
    const close = closes[i]
    if (!volOk(i)) return
    for (const high of [true, false]) {
      const list = high ? ph : pl
      const prov = provisionalPivot(high ? highs : lows, i + 1, LEN, 1, high)
      if (!prov || prov.bar <= (list[list.length - 1]?.bar ?? -1)) continue
      const mark = patterns.length
      list.push(prov)
      findHs(i, a, high, !high, true)
      findTops(i, a, high, !high, true)
      findGeo(i, a, close, true, prov.bar)
      findCup(i, a, prov, !high, true)
      list.pop()
      for (const p of patterns.splice(mark)) {
        // triangles: the close outside either line; the others: beyond the level, the way they announce
        const up =
          p.family === 'triangles'
            ? close > p.edges[0].at(i)
              ? true
              : close < p.edges[1].at(i)
                ? false
                : null
            : (p.up ? close > p.edges[0].at(i) : close < p.edges[0].at(i))
              ? p.up
              : null
        if (up === null) continue
        p.state = 'waiting'
        p.up = up
        if (p.family === 'triangles') p.stopLevel = p.edges[up ? 1 : 0].at(i)
        patterns.push(p)
        if (p.family === 'hs') {
          if (up) hsBot = giveUp(hsBot?.p ?? null, i)
          else hsTop = giveUp(hsTop?.p ?? null, i)
          hsEnd = p.last
        } else if (p.family === 'tops') {
          if (up) {
            botP = giveUp(botP?.p ?? null, i)
            lastBottom = p.last
          } else {
            topP = giveUp(topP?.p ?? null, i)
            lastTop = p.last
          }
        } else if (p.family === 'triangles') {
          geo = giveUp(geo?.p ?? null, i)
          triEnd = p.last
        } else if (up) {
          cupP = giveUp(cupP?.p ?? null, i)
          lastCup = p.last
        } else {
          invP = giveUp(invP?.p ?? null, i)
          lastInv = p.last
        }
        breakout(p, p.kind === 'broad' ? null : planOf(p, i, close), i, up)
      }
    }
  }

  // ===== Breakouts of the waiting patterns at bar i =====
  const breakWaiting = (i: number): void => {
    const close = closes[i]
    if (hsTop) {
      const { p, head, neck } = hsTop
      if (close < neck(i) && volOk(i)) {
        breakout(
          p,
          tradeOf(
            'hs',
            false,
            i,
            neck(i),
            close,
            toY(head.price) - toY(neck(head.bar)),
            head.price
          ),
          i,
          false
        )
        hsTop = null
      } else if (i - p.last > o.maxWait + LEN || close > head.price) hsTop = giveUp(p, i)
    }
    if (hsBot) {
      const { p, head, neck } = hsBot
      if (close > neck(i) && volOk(i)) {
        breakout(
          p,
          tradeOf(
            'invHs',
            true,
            i,
            neck(i),
            close,
            toY(neck(head.bar)) - toY(head.price),
            head.price
          ),
          i,
          true
        )
        hsBot = null
      } else if (i - p.last > o.maxWait + LEN || close < head.price) hsBot = giveUp(p, i)
    }
    if (topP) {
      const { p, id, peak, neck } = topP
      if (close < neck && volOk(i)) {
        breakout(p, tradeOf(id, false, i, neck, close, toY(peak) - toY(neck), peak), i, false)
        topP = null
      } else if (i - p.last > o.maxWait + LEN || close > peak) topP = giveUp(p, i)
    }
    if (botP) {
      const { p, id, peak, neck } = botP
      if (close > neck && volOk(i)) {
        breakout(p, tradeOf(id, true, i, neck, close, toY(neck) - toY(peak), peak), i, true)
        botP = null
      } else if (i - p.last > o.maxWait + LEN || close < peak) botP = giveUp(p, i)
    }
    if (geo) {
      const g = geo
      const up = toY(close) > upperAt(g, i)
      const down = toY(close) < lowerAt(g, i)
      if ((up || down) && volOk(i)) {
        const id: ChartPatternId | null =
          g.kind === 'broad'
            ? null
            : (`${{ asc: 'ascTriangle', desc: 'descTriangle', sym: 'symTriangle', rising: 'risingWedge', falling: 'fallingWedge', rect: 'rectangle' }[g.kind]}${up ? 'Up' : 'Down'}` as ChartPatternId)
        g.p.stopLevel = toPrice(up ? lowerAt(g, i) : upperAt(g, i))
        const line = toPrice(up ? upperAt(g, i) : lowerAt(g, i)) // the breakout level
        breakout(g.p, id ? tradeOf(id, up, i, line, close, g.height, g.p.stopLevel) : null, i, up)
        geo = null
      } else if (i - g.x1 > o.maxWait + LEN || upperAt(g, i) < lowerAt(g, i)) geo = giveUp(g.p, i)
    }
  }
  const breakCups = (i: number): void => {
    const close = closes[i]
    if (cupP) {
      const { p, rim, bottom, handle } = cupP
      if (close > rim && volOk(i)) {
        breakout(
          p,
          tradeOf('cup', true, i, rim, close, toY(rim) - toY(bottom), handle.price),
          i,
          true
        )
        cupP = null
      } else if (i - handle.bar > o.maxWait + LEN || close < handle.price) cupP = giveUp(p, i)
    }
    if (invP) {
      const { p, rim, bottom, handle } = invP
      if (close < rim && volOk(i)) {
        breakout(
          p,
          tradeOf('invCup', false, i, rim, close, toY(bottom) - toY(rim), handle.price),
          i,
          false
        )
        invP = null
      } else if (i - handle.bar > o.maxWait + LEN || close > handle.price) invP = giveUp(p, i)
    }
  }

  // ===== Bar by bar =====
  for (let i = 0; i < n; i++) {
    const c = i - LEN
    const newH = isPivot(highs, c, LEN, true)
    const newL = isPivot(lows, c, LEN, false)
    if (newH) ph.push({ bar: c, price: highs[c] })
    if (newL) pl.push({ bar: c, price: lows[c] })
    const a = atrs[i] ?? NaN
    const close = closes[i]

    breakWaiting(i)
    // ----- new patterns -----
    findHs(i, a, newH, newL, false)
    findTops(i, a, newH, newL, false)
    if (newH || newL) findGeo(i, a, close, false, i - LEN)
    // flags and pennants: found at the bar that breaks out of the flag
    for (const bull of [true, false]) {
      if (!o.kinds[bull ? 'bull' : 'bear']) continue
      const f = flagAt(i, bull)
      const y = toY(close)
      if (
        f &&
        (bull
          ? y > f.end + f.slope && toY(closes[i - 1]) <= f.end
          : y < f.end + f.slope && toY(closes[i - 1]) >= f.end) &&
        volOk(i)
      ) {
        const p = flagPattern(f, i, bull, false)
        patterns.push(p)
        const height = Math.abs(toY(f.pole[1].price) - toY(f.pole[0].price))
        breakout(p, tradeOf(f.id, bull, i, close, close, height, f.extreme), i, bull)
        if (bull) lastBull = i
        else lastBear = i
      }
    }
    // cups after the flags (the order of the trades on one bar, as the backtest always had it)
    breakCups(i)

    if (newH) {
      phList.push({ bar: c, price: highs[c] })
      if (phList.length > 30) phList.shift()
    }
    if (newL) {
      plList.push({ bar: c, price: lows[c] })
      if (plList.length > 30) plList.shift()
    }
    if (newL) findCup(i, a, { bar: c, price: lows[c] }, true, false)
    if (newH) findCup(i, a, { bar: c, price: highs[c] }, false, false)
    if (o.entry === 'early') {
      // a pattern confirmed on this very bar may break out on it too
      breakWaiting(i)
      breakCups(i)
      enterEarly(i, a)
    }
  }

  // ===== Forming: the patterns a provisional last pivot would make =====
  const last = n - 1
  if (o.early > 0) {
    const a = atrs[last] ?? NaN
    const after = (list: Pt[], p: Pt | null): Pt | null =>
      p && p.bar > (list[list.length - 1]?.bar ?? -1) ? p : null
    const provH = after(ph, provisionalPivot(highs, n, LEN, o.early, true))
    const provL = after(pl, provisionalPivot(lows, n, LEN, o.early, false))
    for (const [prov, high] of [
      [provH, true],
      [provL, false]
    ] as const) {
      if (!prov) continue
      const list = high ? ph : pl
      const cups = high ? phList : plList
      list.push(prov)
      findHs(last, a, high, !high, true)
      findTops(last, a, high, !high, true)
      findGeo(last, a, closes[last], true, last)
      findCup(last, a, prov, !high, true)
      cups.push(prov)
      list.pop()
      cups.pop()
    }
  }
  for (const bull of [true, false]) {
    if (!o.kinds[bull ? 'bull' : 'bear'] || o.early <= 0) continue
    const f = flagAt(n, bull)
    if (f && (bull ? toY(closes[last]) <= f.end : toY(closes[last]) >= f.end)) {
      const p = flagPattern(f, n, bull, true)
      p.plan = tradeOf(
        f.id,
        bull,
        last,
        toPrice(f.end + f.slope),
        toPrice(f.end + f.slope),
        Math.abs(toY(f.pole[1].price) - toY(f.pole[0].price)),
        f.extreme
      )
      patterns.push(p)
    }
  }

  for (const p of patterns)
    if (p.state === 'forming' || p.state === 'waiting') p.plan = planOf(p, last)

  // the trades followed to their stop or last target
  for (const t of trades) {
    const p = tradesOf.get(t)
    const f = followTrades(candles, [t])[0]
    if (p && f) p.trade = f
  }
  return { patterns, trades }
}

// Every pattern confirmed by a breakout close over the bars, followed to its stop and targets (Patterns backtest).
// log: heights and sloped lines on log prices (the percentage), else on prices.
export function chartPatternTrades(candles: Candle[], log: boolean, v: TabValues): FollowedTrade[] {
  const o: ChartOptions = {
    ...CHART_DEFAULTS,
    targets: [num(v, 't1'), num(v, 't2'), num(v, 't3')],
    stopAtr: num(v, 'stopAtr'),
    entry: v.entry === 'early' ? 'early' : 'confirmed',
    len: num(v, 'pivot'),
    maxWait: num(v, 'maxWait'),
    volume: v.volume === true
  }
  return followTrades(candles, scanChartPatterns(candles, log, o).trades, exitRules(v))
}

// ---------- Results ----------

// Total row first, then one row per pattern found, in the order of CHART_PATTERNS
export const chartPatternResults = (trades: FollowedTrade[]): ResultRow[] =>
  tradeResults(trades, CHART_PATTERNS)

// Explanation of the chart pattern figures (panel tooltip), one line per entry
export const chartPatternLogic: string[] = [
  'Backtest logic',
  'Detection: the chart pattern drawings with their default settings but the ones of this panel (pivot, wait, volume, scale).',
  'Entry: the close that confirms the pattern (beyond its neckline, trendline or rim), within Max wait bars of its last pivot (plus the pivot bars that confirm it). Flags and pennants: the close above (below) the flag.',
  'Stop: where the pattern fails - beyond the head, the highest (lowest) peak, the opposite trendline, the flag extreme, the handle low - pushed Stop × ATR 14 further.',
  'Targets: the pattern height projected from the breakout level, times each number, nearest first (1 = the full measured move). Empty (auto): the share of patterns that reach the full target in published statistics for that pattern. Default: 0.5, auto, 1. Heights on log or linear prices: Scale (Auto = as the price axis of the chart).',
  'Not counted: the patterns without a breakout, and the breakouts whose close is already past the first target (too late to trade).',
  'Confirmed pattern: a breakout is taken only once the last pivot is confirmed, Pivot bars after it. One that came and failed before that is never seen, which flatters the figures for someone trading the breakout itself.',
  'Early entry: the breakout is taken from the bar after the last pivot, not confirmed yet. The failures above are counted. No future bar is used. Flags and pennants have no such pivot: same trades in both modes.',
  'Reading T1: the stop is far (beyond the whole pattern) and T1 near, often less than half the distance to the stop. A high share of T1 is then normal and not a profit by itself: compare the P&L.',
  ...FOLLOW_LOGIC
]
