import type { Candle } from '../types'
import { legInProgress, replaySwings, type Swing } from './swings'
import type { ExitRules } from './tradeStats'

// Harmonic patterns (X-A-B-C-D) found on the swings of a series, and the D zones (PRZ) of the pattern still
// forming once X, A, B and C are known. Pure functions. The ratios of every pattern are in HARMONIC_TABLE: the
// drawing tools (lib/drawingKinds.ts) and the Auto Harmonics drawing both read it.

// A ratio: one value (matched within the tolerance), a range [low, high] (widened by the tolerance), or
// several values that are each accepted (or(1.13, 1.618))
export type Ratio = number | readonly [number, number] | { readonly or: readonly number[] }
export const or = (...values: number[]): Ratio => ({ or: values })

export type HarmonicId =
  | 'gartley'
  | 'bat'
  | 'altBat'
  | 'butterfly'
  | 'deepButterfly'
  | 'crab'
  | 'deepCrab'
  | 'shark'
  | 'cypher'

// The four ratios of a pattern: ab = XB (AB / XA), bc = AC (BC / AB), cd = BD (CD / BC), xd = XD (AD / XA, or
// CD / XC with dOfXc)
export interface RatioSet {
  ab: Ratio
  bc: Ratio
  cd: Ratio
  xd: Ratio
}

// Two grades: "perfect" = the user's exact ratios (highlighted at completion), "fair" = the wider textbook ranges
export type HarmonicTier = 'perfect' | 'fair'

export interface HarmonicSpec {
  id: HarmonicId
  name: string
  perfect: RatioSet
  fair: RatioSet
  dOfXc?: boolean // Shark, Cypher: D measured as a retracement of the X -> C leg
  sl: number // stop-loss, on the D ratio's scale (of XA, or of XC with dOfXc): 1 = back to X
}

// ---------- The ratio table (the user's, 2026-12-14) ----------
// Edit here only: one line per pattern and grade. Every AC accepts 0.382-0.886 (Shark: 1.13 or 1.618).
// "fair" keeps the wider textbook ranges (Scott Carney), widened where needed to hold the perfect values.
// sl: the usual stop beyond the D zone (X for Gartley and Cypher, the next fib extension for the others).
const AC: Ratio = [0.382, 0.886]
// prettier-ignore
export const HARMONIC_TABLE: readonly HarmonicSpec[] = [
  { id: 'gartley',       name: 'Gartley', sl: 1,
    perfect: { ab: 0.618,          bc: AC,              cd: 1.337,           xd: 0.786 },
    fair:    { ab: 0.618,          bc: AC,              cd: [1.272, 1.618],  xd: 0.786 } },
  { id: 'bat',           name: 'Bat', sl: 1.13,
    perfect: { ab: 0.5,            bc: AC,              cd: 2,               xd: 0.886 },
    fair:    { ab: [0.382, 0.5],   bc: AC,              cd: [1.618, 2.618],  xd: 0.886 } },
  { id: 'altBat',        name: 'Alt Bat', sl: 1.272,
    perfect: { ab: 0.382,          bc: AC,              cd: 3.543,           xd: 1.13 },
    fair:    { ab: [0.3, 0.382],   bc: AC,              cd: [2.0, 3.618],    xd: 1.13 } },
  { id: 'butterfly',     name: 'Butterfly', sl: 1.414,
    perfect: { ab: 0.786,          bc: AC,              cd: 1.618,           xd: 1.272 },
    fair:    { ab: 0.786,          bc: AC,              cd: [1.618, 2.24],   xd: [1.27, 1.618] } },
  { id: 'deepButterfly', name: 'Deep Butterfly', sl: 1.902,
    perfect: { ab: 0.786,          bc: AC,              cd: or(1.318, 2.2),  xd: 1.618 },
    fair:    { ab: [0.786, 0.886], bc: AC,              cd: [1.272, 2.618],  xd: [1.27, 1.618] } },
  { id: 'crab',          name: 'Crab', sl: 1.902,
    perfect: { ab: 0.618,          bc: AC,              cd: 2.83,            xd: 1.618 },
    fair:    { ab: [0.382, 0.618], bc: AC,              cd: [2.24, 3.618],   xd: 1.618 } },
  { id: 'deepCrab',      name: 'Deep Crab', sl: 1.902,
    perfect: { ab: 0.886,          bc: AC,              cd: 2.05,            xd: 1.618 },
    fair:    { ab: 0.886,          bc: AC,              cd: [2.0, 3.618],    xd: 1.618 } },
  { id: 'shark',         name: 'Shark', dOfXc: true, sl: 1.272,
    perfect: { ab: [0.382, 0.618], bc: or(1.13, 1.618), cd: or(1.618, 2.0),  xd: or(0.886, 1.13) },
    fair:    { ab: [0.382, 0.618], bc: [1.13, 1.618],   cd: [1.618, 2.24],   xd: [0.886, 1.13] } },
  { id: 'cypher',        name: 'Cypher', dOfXc: true, sl: 1,
    perfect: { ab: 0.5,            bc: AC,              cd: 1.618,           xd: 0.786 },
    fair:    { ab: [0.382, 0.618], bc: [0.382, 1.414],  cd: [1.272, 2.0],    xd: 0.786 } }
]

export const harmonicSpec = (id: HarmonicId): HarmonicSpec =>
  HARMONIC_TABLE.find((s) => s.id === id) ?? HARMONIC_TABLE[0]

export const DEFAULT_TOLERANCE = 0.05

// The ranges a ratio accepts with the tolerance (fraction: 0.05 = 5 %): one, or one per value of an "or"
export function ratioRanges(r: Ratio, tol: number): [number, number][] {
  if (typeof r === 'number') return [[r * (1 - tol), r * (1 + tol)]]
  if ('or' in r) return r.or.map((v) => [v * (1 - tol), v * (1 + tol)] as [number, number])
  return [[r[0] * (1 - tol), r[1] * (1 + tol)]]
}

export const inRatio = (v: number | null, r: Ratio, tol: number): boolean =>
  v !== null && ratioRanges(r, tol).some(([lo, hi]) => v >= lo - 1e-9 && v <= hi + 1e-9)

// Short text of a ratio: "0.786", "0.382-0.886" or "1.13/1.618"
export function ratioText(r: Ratio): string {
  const f = (n: number): string => n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
  if (typeof r === 'number') return f(r)
  if ('or' in r) return r.or.map(f).join('/')
  return `${f(r[0])}-${f(r[1])}`
}

export interface HarmonicRatios {
  ab: number | null
  bc: number | null
  cd: number | null
  xd: number | null // AD / XA, or CD / XC for the patterns measured on XC
  xc: number | null // CD / XC (for the patterns that use it)
}

const ratioOf = (n: number, d: number): number | null => (d === 0 ? null : Math.abs(n / d))
const val = (p: number, log: boolean): number => (log ? Math.log(Math.max(p, 1e-12)) : p)

// The ratios of X, A, B, C, D prices (D optional), in price or log price
export function legRatios(prices: number[], log: boolean): HarmonicRatios {
  const [X, A, B, C, D] = prices.map((p) => val(p, log))
  const hasD = D !== undefined && Number.isFinite(D)
  return {
    ab: ratioOf(B - A, A - X),
    bc: ratioOf(C - B, B - A),
    cd: hasD ? ratioOf(D - C, C - B) : null,
    xd: hasD ? ratioOf(D - A, A - X) : null,
    xc: hasD ? ratioOf(D - C, C - X) : null
  }
}

// Does a complete X-A-B-C-D fit the pattern, at that grade?
export function fitsSpec(
  r: HarmonicRatios,
  spec: HarmonicSpec,
  tol: number,
  tier: HarmonicTier = 'fair'
): boolean {
  return fitsSet(r, spec, spec[tier], tol)
}

// Does a complete X-A-B-C-D fit one set of ratios of the pattern?
export function fitsSet(r: HarmonicRatios, spec: HarmonicSpec, q: RatioSet, tol: number): boolean {
  return (
    inRatio(r.ab, q.ab, tol) &&
    inRatio(r.bc, q.bc, tol) &&
    inRatio(r.cd, q.cd, tol) &&
    inRatio(spec.dOfXc ? r.xc : r.xd, q.xd, tol)
  )
}

// The best grade an X-A-B-C-D reaches for the pattern, or null
export function harmonicTier(
  r: HarmonicRatios,
  spec: HarmonicSpec,
  tol: number,
  perfect: readonly RatioSet[] = [spec.perfect]
): HarmonicTier | null {
  if (perfect.some((q) => fitsSet(r, spec, q, tol))) return 'perfect'
  if (fitsSpec(r, spec, tol, 'fair')) return 'fair'
  return null
}

// The price scales a pattern holds in: its ratios fit in log prices, in plain prices, or in both
export type ScaleFit = 'log' | 'linear' | 'both'
export const scaleFit = (log: boolean, linear: boolean): ScaleFit | null =>
  log && linear ? 'both' : log ? 'log' : linear ? 'linear' : null
// Written after the pattern's name, in grey
export const scaleNote = (f: ScaleFit | null): string =>
  f === null ? '' : f === 'both' ? '(log + linear)' : `(${f})`

// Scales in which a complete X-A-B-C-D fits the pattern, at any grade (log needs positive prices)
export function completedScales(
  prices: number[],
  spec: HarmonicSpec,
  tol: number,
  perfect: readonly RatioSet[] = [spec.perfect]
): ScaleFit | null {
  const fits = (log: boolean): boolean =>
    harmonicTier(legRatios(prices, log), spec, tol, perfect) !== null
  return scaleFit(prices.every((p) => p > 0) && fits(true), fits(false))
}

// Distance of the D ratio from its perfect value (smaller = closer to the pattern)
const centre = (r: Ratio): number =>
  typeof r === 'number' ? r : 'or' in r ? r.or[0] : (r[0] + r[1]) / 2
function misfit(r: HarmonicRatios, spec: HarmonicSpec): number {
  const d = (spec.dOfXc ? r.xc : r.xd) ?? 0
  const best = ratioRanges(spec.perfect.xd, 0).reduce(
    (m, [v]) => Math.min(m, Math.abs(d / v - 1)),
    Infinity
  )
  return best * 2 + Math.abs((r.ab ?? 0) / centre(spec.perfect.ab) - 1)
}

// Profit targets of a completed pattern: fib retracements of the A -> D leg in log scale, measured from D
// (1 = back to A)
// Full target at 0.786, minor ones at 0.382 and 0.618
export const AD_TARGETS: readonly { ratio: number; full: boolean }[] = [
  { ratio: 0.382, full: false },
  { ratio: 0.618, full: false },
  { ratio: 0.786, full: true }
]
export function adTargets(a: number, d: number): { ratio: number; full: boolean; price: number }[] {
  const log = a > 0 && d > 0 // always a log fib between A and D (linear only for prices at or below zero)
  return AD_TARGETS.map((t) => ({ ...t, price: back(d, a, t.ratio, log) }))
}

export interface HarmonicOptions {
  tolerance: number // 0.03 = 3 %
  ids: readonly HarmonicId[] // patterns looked for
  log: boolean // ratios in log price (as a log chart shows them)
  // The perfect ratios of each pattern when the user set them (any set fits: Shark has two), else the table's
  perfect?: Partial<Record<HarmonicId, readonly RatioSet[]>>
  // Most swings from X to D, the minor swings skipped between the points included (5 = five swings in a row)
  span?: number
  // Time symmetry: the bars of CD within 1/timeRatio to timeRatio times the bars of AB (0 or absent: not checked)
  timeRatio?: number
}

// Do the bars of AB and CD keep the time symmetry asked for?
function timeFits(ab: number, cd: number, o: HarmonicOptions): boolean {
  const t = o.timeRatio ?? 0
  if (t < 1 || ab <= 0) return true
  const r = cd / ab
  return r >= 1 / t && r <= t
}

// Default of HarmonicOptions.span
export const DEFAULT_SPAN = 30
const spanOf = (o: HarmonicOptions): number => Math.max(5, Math.round(o.span ?? DEFAULT_SPAN))

const perfectOf = (s: HarmonicSpec, o: HarmonicOptions): readonly RatioSet[] =>
  o.perfect?.[s.id] ?? [s.perfect]

export interface HarmonicMatch {
  spec: HarmonicSpec
  points: [Swing, Swing, Swing, Swing, Swing] // X, A, B, C, D
  bullish: boolean // X -> A up: D is a low, a buy zone
  ratios: HarmonicRatios
  tier: HarmonicTier
}

const specsOf = (o: HarmonicOptions): HarmonicSpec[] =>
  HARMONIC_TABLE.filter((s) => o.ids.includes(s.id))

// The swings (indexes, nearest first, none before `limit`) that can be the point before swings[to] in a pattern:
// of the other kind, each one beyond every swing of its kind between it and `to` (a higher high, a lower low), and
// none of them past a swing of `to`'s kind that goes beyond `to` (then `to` is no longer the end of that leg).
// Checked on both sides of every point, this keeps each point the extreme of the swings between its neighbours.
function priorPoints(swings: readonly Swing[], to: number, limit: number): number[] {
  const t = swings[to]
  const out: number[] = []
  let edge = 0
  for (let i = to - 1; i >= limit; i--) {
    const s = swings[i]
    if (s.high === t.high) {
      if (t.high ? s.price > t.price : s.price < t.price) break
    } else if (out.length === 0 || (s.high ? s.price > edge : s.price < edge)) {
      out.push(i)
      edge = s.price
    }
  }
  return out
}

// Can a leg ratio fit any of the patterns looked for (its fair range or one of its perfect sets)?
function legFilter(o: HarmonicOptions, leg: keyof RatioSet): (v: number | null) => boolean {
  const ratios = specsOf(o).flatMap((s) => [s.fair, ...perfectOf(s, o)].map((q) => q[leg]))
  return (v) => ratios.some((r) => inRatio(v, r, o.tolerance))
}

// The best pattern of an X-A-B-C-D, or null: a perfect fit wins over a fair one, then the closest D ratio
function bestSpec(
  r: HarmonicRatios,
  specs: HarmonicSpec[],
  o: HarmonicOptions
): { spec: HarmonicSpec; tier: HarmonicTier } | null {
  return specs.reduce<{ spec: HarmonicSpec; tier: HarmonicTier } | null>((best, s) => {
    const tier = harmonicTier(r, s, o.tolerance, perfectOf(s, o))
    return tier && (!best || beats({ spec: s, tier, ratios: r }, { ...best, ratios: r }))
      ? { spec: s, tier }
      : best
  }, null)
}

type Ranked = Pick<HarmonicMatch, 'spec' | 'tier' | 'ratios'>
const beats = (a: Ranked, b: Ranked): boolean =>
  a.tier !== b.tier ? a.tier === 'perfect' : misfit(a.ratios, a.spec) < misfit(b.ratios, b.spec)

// Finds the best pattern whose D is swings[m], or null. X, A, B, C and D need not be swings in a row: minor swings may
// lie between them (up to `span` swings from X to D), as long as each point is the extreme of the swings between its
// neighbours.
function patternFinder(
  o: HarmonicOptions
): (swings: readonly Swing[], m: number) => HarmonicMatch | null {
  const specs = specsOf(o)
  const span = spanOf(o)
  const v = (s: Swing): number => val(s.price, o.log)
  const cdOk = legFilter(o, 'cd')
  const bcOk = legFilter(o, 'bc')
  return (swings, m) => {
    if (specs.length === 0 || m < 4) return null
    const lo = Math.max(0, m - span + 1)
    const D = swings[m]
    let best: HarmonicMatch | null = null
    for (const l of priorPoints(swings, m, lo + 3))
      for (const k of priorPoints(swings, l, lo + 2)) {
        if (!cdOk(ratioOf(v(D) - v(swings[l]), v(swings[l]) - v(swings[k])))) continue
        for (const j of priorPoints(swings, k, lo + 1)) {
          if (!timeFits(swings[k].index - swings[j].index, D.index - swings[l].index, o)) continue
          if (!bcOk(ratioOf(v(swings[l]) - v(swings[k]), v(swings[k]) - v(swings[j])))) continue
          for (const i of priorPoints(swings, j, lo)) {
            const points = [i, j, k, l, m].map((x) => swings[x]) as HarmonicMatch['points']
            const ratios = legRatios(
              points.map((p) => p.price),
              o.log
            )
            const fit = bestSpec(ratios, specs, o)
            if (fit && (!best || beats({ ...fit, ratios }, best)))
              best = { ...fit, points, bullish: !D.high, ratios }
          }
        }
      }
    return best
  }
}

// Every complete pattern of the swings, oldest first: one per D (the best fit), and one per X-A-B-C (the best of its D)
export function findHarmonics(swings: Swing[], o: HarmonicOptions): HarmonicMatch[] {
  const find = patternFinder(o)
  const perD = swings.flatMap((_, m) => find(swings, m) ?? [])
  // a later, deeper D of the same X-A-B-C: keep the better of the two
  const key = (h: HarmonicMatch): string =>
    h.points
      .slice(0, 4)
      .map((p) => p.index)
      .join(',')
  const byXabc = perD.reduce((acc, h) => {
    const cur = acc.get(key(h))
    if (!cur || beats(h, cur)) acc.set(key(h), h)
    return acc
  }, new Map<string, HarmonicMatch>())
  return [...byXabc.values()].sort((a, b) => a.points[4].index - b.points[4].index)
}

export interface HarmonicProjection {
  spec: HarmonicSpec
  points: [Swing, Swing, Swing, Swing] // X, A, B, C
  bullish: boolean
  prz: [number, number] // where D is expected with the fair ratios: low, high prices
  perfect: [number, number][] // the narrower zones of the perfect ratios, when X-A-B-C fits them
  reached: boolean // the price has already traded inside the zone
}

// Price of a D that is `ratio` of the leg from `from` back towards `to`
function back(from: number, to: number, ratio: number, log: boolean): number {
  const a = val(from, log)
  const b = val(to, log)
  const v = a + (b - a) * ratio
  return log ? Math.exp(v) : v
}

// D zones of a grade: each D ratio range (of XA or XC) cut by the CD extensions of BC. None when they do not overlap:
// no D could then complete the pattern.
function dZones(
  q: RatioSet,
  spec: HarmonicSpec,
  [X, A, B, C]: number[],
  tol: number,
  log: boolean
): [number, number][] {
  const span = (from: number, to: number, [r0, r1]: [number, number]): [number, number] => {
    const p = back(from, to, r0, log)
    const p2 = back(from, to, r1, log)
    return [Math.min(p, p2), Math.max(p, p2)]
  }
  const xd = ratioRanges(q.xd, tol).map((r) => (spec.dOfXc ? span(C, X, r) : span(A, X, r)))
  const cd = ratioRanges(q.cd, tol).map((r) => span(C, B, r))
  const cut: [number, number][] = []
  for (const z of xd)
    for (const w of cd) {
      const lo = Math.max(z[0], w[0])
      const hi = Math.min(z[1], w[1])
      if (lo <= hi) cut.push([lo, hi])
    }
  return cut.filter(([lo]) => lo > 0)
}

// D zone of each pattern whose X-A-B-C fits, C being the last swing. X, A and B need not be swings in a row (as for
// findHarmonics): the X-A-B-C spanning the fewest swings that gives a zone is kept. A zone is dropped once the price
// went past C again (C was not the end of the leg) or through the whole zone.
export function projectHarmonics(
  candles: Candle[],
  swings: Swing[],
  o: HarmonicOptions
): HarmonicProjection[] {
  return projectAt(candles, swings, swings.length - 1, candles.length - 1, o)
}

// The same with swings[l] as C, seen at bar `end` (the bars after it unknown)
function projectAt(
  candles: Candle[],
  swings: readonly Swing[],
  l: number,
  end: number,
  o: HarmonicOptions
): HarmonicProjection[] {
  if (l < 3) return []
  const C = swings[l]
  // what the price did after C
  let hi = -Infinity
  let lo = Infinity
  for (let i = C.index + 1; i <= end; i++) {
    hi = Math.max(hi, candles[i].high)
    lo = Math.min(lo, candles[i].low)
  }
  if (C.high ? hi > C.price : lo < C.price) return []
  const limit = Math.max(0, l - spanOf(o) + 2)
  const shapes = priorPoints(swings, l, limit + 2)
    .flatMap((k) =>
      priorPoints(swings, k, limit + 1).flatMap((j) =>
        priorPoints(swings, j, limit).map((i) => [i, j, k, l])
      )
    )
    .sort((a, b) => b[0] - a[0])
  for (const s of shapes) {
    const found = projectShape(s.map((x) => swings[x]) as HarmonicProjection['points'], hi, lo, o)
    if (found.length > 0) return found
  }
  return []
}

// A C known before it is a full swing: the extreme of the leg after the last swing (the highest high after a swing
// low, the lowest low after a swing high) once `bars` bars have closed after it without going beyond it. Null when
// fewer bars came after it, or when `bars` is not below the pivot length (the swing itself comes as early).
export function earlyC(
  candles: Candle[],
  swings: Swing[],
  bars: number,
  len: number
): Swing | null {
  if (bars < 1 || bars >= len) return null
  const c = legInProgress(candles, swings)
  return c && candles.length - 1 - c.index >= bars ? { ...c, confirmedAt: c.index + bars } : null
}

// The D zones of one X-A-B-C, given the highest and lowest prices traded since C
function projectShape(
  pts: HarmonicProjection['points'],
  hi: number,
  lo: number,
  o: HarmonicOptions
): HarmonicProjection[] {
  const [X, A] = pts
  const prices = pts.map((p) => p.price)
  const bullish = A.price > X.price
  const r = legRatios(prices, o.log)
  const abc = (q: RatioSet): boolean =>
    inRatio(r.ab, q.ab, o.tolerance) && inRatio(r.bc, q.bc, o.tolerance)
  const out: HarmonicProjection[] = []
  for (const s of specsOf(o)) {
    if (!abc(s.fair)) continue
    const fair = dZones(s.fair, s, prices, o.tolerance, o.log)
    const perfect = perfectOf(s, o)
      .filter(abc)
      .flatMap((q) => dZones(q, s, prices, o.tolerance, o.log))
    // the user's own perfect ratios can complete where the fair ones cannot
    const zones = fair.length > 0 ? fair : perfect
    if (zones.length === 0) continue
    const prz: [number, number] = [
      Math.min(...zones.map((z) => z[0])),
      Math.max(...zones.map((z) => z[1]))
    ]
    if (bullish ? lo < prz[0] : hi > prz[1]) continue // traded through the whole zone: no reversal there
    out.push({
      spec: s,
      points: pts,
      bullish,
      prz,
      perfect,
      reached: bullish ? lo <= prz[1] : hi >= prz[0]
    })
  }
  return out
}

// ---------- Trade of a completed pattern ----------

// How far beyond D the stop sits at least (of the leg the D ratio is measured on), when D already reached the
// pattern's stop ratio (a D near the end of a wide fair range)
const STOP_MARGIN = 0.13

// How targets and stop are placed (the settings of the Trade group)
export interface TradeRules {
  from: 'A' | 'C' // targets: retracements of A-D or of C-D, measured from D (1 = back to A, or to C)
  targets: readonly number[] // T1, T2, T3 (0 = that target is off)
  stopLeg: 'XA' | 'AD' // stop: extension of XA (of XC for Shark, Cypher), or of A-D beyond D
  stopRatio: number // 0 = the pattern's own stop ratio (sl of the table, on XA)
}
export const DEFAULT_TRADE: TradeRules = {
  from: 'A',
  targets: AD_TARGETS.map((t) => t.ratio),
  stopLeg: 'XA',
  stopRatio: 0
}

// The stop-loss of a completed pattern. On XA: the ratio of XA from A (of XC from C for Shark, Cypher; 1 = X), pushed
// beyond D when D went that far already. On A-D: that much of A-D beyond D.
export function harmonicStop(
  m: HarmonicMatch,
  log: boolean,
  rules: TradeRules = DEFAULT_TRADE
): number {
  const [X, A, , C, D] = m.points
  if (rules.stopLeg === 'AD' && rules.stopRatio > 0)
    return back(D.price, A.price, -rules.stopRatio, log && A.price > 0 && D.price > 0)
  const from = m.spec.dOfXc ? C : A
  const d = (m.spec.dOfXc ? m.ratios.xc : m.ratios.xd) ?? 0
  const sl = rules.stopLeg === 'XA' && rules.stopRatio > 0 ? rules.stopRatio : m.spec.sl
  return back(from.price, X.price, Math.max(sl, d + STOP_MARGIN), log)
}

export interface HarmonicTarget {
  n: number // 1, 2, 3: T1, T2, T3
  ratio: number
  full: boolean // the last target: the trade ends there
  price: number
  hit: number | null // bar where the price reached it
}

// The targets of the rules from a D price, in log scale between the two points (linear for prices at or below zero)
function tradeTargets(m: HarmonicMatch, d: number, rules: TradeRules): HarmonicTarget[] {
  const to = (rules.from === 'C' ? m.points[3] : m.points[1]).price
  const on = rules.targets.map((ratio, i) => ({ n: i + 1, ratio })).filter((t) => t.ratio > 0)
  return on.map((t, i) => ({
    ...t,
    full: i === on.length - 1,
    price: back(d, to, t.ratio, to > 0 && d > 0),
    hit: null
  }))
}

export interface HarmonicTrade {
  d: number // the price the targets are measured from: D, or the deepest price after it (dynamic targets)
  planned: number[] // the target prices measured from D (or the fill), before any dynamic move
  stop: number
  stopped: number | null // bar where the price reached the stop (before the full target; earlier targets stay hit)
  targets: HarmonicTarget[]
  done: boolean // the stop or the full target was reached (or an exit rule closed it): the trade is over
  exit?: number // price of the parts closed by an exit rule (missing: at the stop)
  end?: number // bar that ended the trade
}

// What the price did after D: targets reached, stop reached. Within one bar the stop counts first (its order inside
// the bar is unknown). Dynamic: a price deeper than D moves the targets with it, until the price has gone halfway to
// the first target (the reversal has started: a later push past D is a new move, headed for the stop).
export function harmonicTrade(
  candles: Candle[],
  m: HarmonicMatch,
  o: { log: boolean; dynamic: boolean; rules?: TradeRules }
): HarmonicTrade {
  const rules = o.rules ?? DEFAULT_TRADE
  const D = m.points[4]
  return follow(candles, m, D.index + 1, D.price, harmonicStop(m, o.log, rules), {
    dynamic: o.dynamic,
    rules
  })
}

// The trade from bar `from` on (the one after the entry), the targets measured from `d0`. exits: the backtest's exit
// rules with the entry price.
function follow(
  candles: Candle[],
  m: HarmonicMatch,
  from: number,
  d0: number,
  stop: number,
  o: { dynamic: boolean; rules: TradeRules; exits?: ExitRules; entry?: number }
): HarmonicTrade {
  const rules = o.rules
  const deeper = (p: number, than: number): boolean => (m.bullish ? p < than : p > than)
  const allHit = (ts: HarmonicTarget[]): boolean => ts.length > 0 && ts.every((t) => t.hit !== null)
  let d = d0
  let targets = tradeTargets(m, d, rules)
  const planned = targets.map((t) => t.price)
  let locked = !o.dynamic || targets.length === 0
  let stopped: number | null = null
  let exit: number | undefined
  let end: number | undefined
  for (let i = from; i < candles.length; i++) {
    const worst = m.bullish ? candles[i].low : candles[i].high
    const best = m.bullish ? candles[i].high : candles[i].low
    const moved = o.exits?.stopToEntry === true && targets.some((t) => t.hit !== null)
    if (!deeper(moved && o.entry !== undefined ? o.entry : stop, worst)) {
      stopped = i
      end = i
      if (moved) exit = o.entry
      break
    }
    if (!locked && deeper(worst, d)) {
      d = worst
      targets = tradeTargets(m, d, rules)
    }
    if (!locked && !deeper(best, (d + targets[0].price) / 2)) locked = true
    targets = targets.map((t) => (t.hit === null && !deeper(best, t.price) ? { ...t, hit: i } : t))
    if (allHit(targets)) {
      end = i
      break
    }
    if (o.exits && o.exits.maxHold > 0 && i - from + 1 >= o.exits.maxHold) {
      exit = candles[i].close
      end = i
      break
    }
  }
  const done = stopped !== null || exit !== undefined || allHit(targets)
  return {
    d,
    planned,
    stop,
    stopped,
    targets,
    done,
    ...(exit === undefined ? {} : { exit }),
    ...(end === undefined ? {} : { end })
  }
}

// ---------- Trades of the D zones, replayed bar by bar ----------

// A limit order in a D zone as the chart showed it at the time: one per zone, the D zones of the perfect ratios
// (★) as trades of their own.
export interface ZoneEntry {
  m: HarmonicMatch // X, A, B, C and, as D, the far end of the zone (the stop is measured from it); at the entry bar
  perfect: boolean // the order sat in the ★ zone
  price: number // fill
  bar: number // bar of the fill
  trade: HarmonicTrade
}

// Every D zone the price touched over the history, failures included: for each swing taken as C (once confirmed),
// the zones are projected with the bars known then, as the forming pattern shows them. A zone stays live until the
// next swing is confirmed (then the forming pattern moves on) or the price goes back beyond C. The order fills on the
// first bar that reaches its price (the zone edge or middle; at the open when the bar gaps past it). The stop then
// counts first on the fill bar, the targets from the next one. Scales: the first one that gives a pattern's zone.
export function zoneTrades(
  candles: Candle[],
  swings: Swing[],
  o: ScaledOptions,
  t: ZoneRules
): ZoneEntry[] {
  const last = candles.length - 1
  return swings.flatMap((C, l) =>
    l < 3 || C.confirmedAt >= last
      ? []
      : tradesOfC(
          candles,
          {
            swings,
            l,
            seen: C.confirmedAt,
            until: Math.min(last, swings[l + 1]?.confirmedAt ?? last)
          },
          o,
          t
        )
  )
}

// agree: only the patterns that hold in log and in linear prices (the "log + linear" of the labels)
type ScaledOptions = HarmonicOptions & { scales: readonly boolean[]; agree?: boolean }
interface ZoneRules {
  rules: TradeRules
  dynamic: boolean
  entry: 'edge' | 'middle'
  exits?: ExitRules
}

// The trades of the zones of one C (swings[l]), drawn at bar `seen` and live up to bar `until`
function tradesOfC(
  candles: Candle[],
  at: { swings: readonly Swing[]; l: number; seen: number; until: number },
  o: ScaledOptions,
  t: ZoneRules
): ZoneEntry[] {
  const alike = (y: { p: HarmonicProjection }, z: { p: HarmonicProjection }): boolean =>
    y.p.spec.id === z.p.spec.id && y.p.bullish === z.p.bullish
  const zones = o.scales
    .flatMap((log) =>
      projectAt(candles, at.swings, at.l, at.seen, { ...o, log }).map((p) => ({ p, log }))
    )
    .filter(
      (z, i, all) =>
        all.findIndex((y) => alike(y, z)) === i &&
        (!o.agree || all.some((y) => y.log !== z.log && alike(y, z)))
    )
  return zones.flatMap(({ p, log }) => {
    const sets: { zone: [number, number]; perfect: boolean }[] = [
      { zone: p.prz, perfect: false },
      ...(p.perfect.length > 0
        ? [
            {
              zone: [
                Math.min(...p.perfect.map((z) => z[0])),
                Math.max(...p.perfect.map((z) => z[1]))
              ] as [number, number],
              perfect: true
            }
          ]
        : [])
    ]
    return sets.flatMap(({ zone, perfect }) => {
      const e = zoneEntry(candles, p, zone, at.seen + 1, at.until, log, t)
      return e
        ? [
            {
              ...e,
              m: { ...e.m, tier: perfect ? ('perfect' as const) : ('fair' as const) },
              perfect
            }
          ]
        : []
    })
  })
}

// Early entry: the same orders in the D zones, with a C taken before it is a full swing: the extreme of the leg in
// progress, `cBars` bars after it (the C? of the forming pattern). The C that fail later are traded too. Replayed bar
// by bar with the swings known at the time.
export function earlyZoneTrades(
  candles: Candle[],
  len: number,
  cBars: number,
  o: ScaledOptions,
  t: ZoneRules
): ZoneEntry[] {
  const last = candles.length - 1
  const keep = spanOf(o) + 2 // the swings a pattern can reach back to
  const seen = new Set<number>() // C already used: its bar, a high or a low
  const taken: { swings: Swing[]; seen: number }[] = []
  const added: { index: number; at: number }[] = [] // each new swing, when it was known
  const take = (i: number, swings: Swing[]): void => {
    const C = swings[swings.length - 1]
    const key = C.index * 2 + (C.high ? 1 : 0)
    if (seen.has(key)) return
    seen.add(key)
    taken.push({ swings, seen: i })
  }
  replaySwings(candles, len, (i, swings) => {
    const S = swings[swings.length - 1]
    if (!S || i >= last) return
    if (added[added.length - 1]?.index !== S.index) {
      added.push({ index: S.index, at: i })
      take(i, swings.slice(-keep))
    }
    const c = cBars < len ? legInProgress(candles, swings, i) : null
    if (c && i - c.index >= cBars) take(i, [...swings.slice(-keep), { ...c, confirmedAt: i }])
  })
  let next = 0
  return taken.flatMap((x) => {
    const l = x.swings.length - 1
    while (next < added.length && added[next].at <= x.seen) next++
    const after = added.slice(next).find((a) => a.index > x.swings[l].index)
    return l < 3
      ? []
      : tradesOfC(candles, { swings: x.swings, l, seen: x.seen, until: after?.at ?? last }, o, t)
  })
}

// Confirmed pattern: entered at the close of the bar that confirms D as a swing (a pivot length after it), whatever
// happens to that D later. The targets are measured from D. No trade when the stop or a target is already passed. A
// perfect pattern is a trade of both sections, like the zones.
export function confirmedTrades(
  candles: Candle[],
  len: number,
  o: ScaledOptions,
  t: ZoneRules
): ZoneEntry[] {
  const out: ZoneEntry[] = []
  const keep = spanOf(o) + 2
  const finders = o.scales.map((log) => ({ log, find: patternFinder({ ...o, log }) }))
  let known = -1 // bar of the last swing looked at
  replaySwings(candles, len, (i, swings) => {
    const D = swings[swings.length - 1]
    if (!D || D.index === known || i >= candles.length - 1) return
    known = D.index
    const near = swings.slice(-keep)
    const found = finders.flatMap(({ log, find }) => {
      const m = find(near, near.length - 1)
      return m ? [{ m, log }] : []
    })
    const best = found.find((f) => f.m.tier === 'perfect') ?? found[0]
    if (!best) return
    const { m, log } = best
    if (
      o.agree &&
      completedScales(
        m.points.map((p) => p.price),
        m.spec,
        o.tolerance,
        perfectOf(m.spec, o)
      ) !== 'both'
    )
      return
    const price = candles[i].close
    const side = m.bullish ? 1 : -1
    const stop = harmonicStop(m, log, t.rules)
    if (
      side * (price - stop) <= 0 ||
      tradeTargets(m, D.price, t.rules).some((x) => side * (x.price - price) <= 0)
    )
      return
    const trade = follow(candles, m, i + 1, D.price, stop, { ...t, entry: price })
    out.push({ m, perfect: false, price, bar: i, trade })
    if (m.tier === 'perfect') out.push({ m, perfect: true, price, bar: i, trade })
  })
  return out
}

function zoneEntry(
  candles: Candle[],
  p: HarmonicProjection,
  zone: [number, number],
  from: number,
  until: number,
  log: boolean,
  t: ZoneRules
): Omit<ZoneEntry, 'perfect'> | null {
  const [X, A, B, C] = p.points
  const bull = p.bullish
  const price = t.entry === 'middle' ? (zone[0] + zone[1]) / 2 : bull ? zone[1] : zone[0]
  const far = bull ? zone[0] : zone[1]
  for (let j = from; j <= until; j++) {
    const c = candles[j]
    if (bull ? c.high > C.price : c.low < C.price) return null // C was not the end of the leg: no zone any more
    if (bull ? c.low > price : c.high < price) continue
    const fill = bull ? Math.min(price, c.open) : Math.max(price, c.open)
    const D: Swing = { index: j, time: c.time, price: far, high: !bull, confirmedAt: j }
    const points: HarmonicMatch['points'] = [X, A, B, C, D]
    const m: HarmonicMatch = {
      spec: p.spec,
      points,
      bullish: bull,
      ratios: legRatios(
        points.map((s) => s.price),
        log
      ),
      tier: 'fair'
    }
    const stop = harmonicStop(m, log, t.rules)
    const worst = bull ? c.low : c.high
    const beyond = (a: number, b: number): boolean => (bull ? a <= b : a >= b)
    const trade: HarmonicTrade = beyond(worst, stop)
      ? {
          d: fill,
          planned: tradeTargets(m, fill, t.rules).map((x) => x.price),
          stop,
          stopped: j,
          targets: tradeTargets(m, fill, t.rules),
          done: true,
          end: j
        }
      : follow(
          candles,
          m,
          j + 1,
          t.dynamic && (bull ? worst < fill : worst > fill) ? worst : fill,
          stop,
          { ...t, entry: fill }
        )
    return { m, price: fill, bar: j, trade }
  }
  return null
}

// ---------- Reversal candle (confirmation inside the D zone) ----------

// A candle turning the way of the pattern at bar i: an engulfing of the previous body, or a pin bar (a wick at least
// twice the body on the side of the move, a small one on the other side). Null when bar i is neither.
export function reversalCandle(candles: Candle[], i: number, bullish: boolean): string | null {
  const c = candles[i]
  const p = candles[i - 1]
  if (!c || !p) return null
  const body = Math.abs(c.close - c.open)
  const prevBody = Math.abs(p.close - p.open)
  const upper = c.high - Math.max(c.open, c.close)
  const lower = Math.min(c.open, c.close) - c.low
  const engulf = bullish
    ? p.close < p.open && c.close > c.open && c.close >= p.open && c.open <= p.close
    : p.close > p.open && c.close < c.open && c.close <= p.open && c.open >= p.close
  if (engulf && body > prevBody) return 'Engulfing'
  const [wick, other] = bullish ? [lower, upper] : [upper, lower]
  return body > 0 && wick >= 2 * body && other <= body ? 'Pin bar' : null
}

// The first reversal candle from bar `from` to bar `to` (included) whose wick reaches [lo, hi], or null
export function firstReversal(
  candles: Candle[],
  from: number,
  to: number,
  bullish: boolean,
  [lo, hi]: [number, number]
): { index: number; price: number; name: string } | null {
  for (let i = Math.max(1, from); i <= Math.min(to, candles.length - 1); i++) {
    const c = candles[i]
    const touches = bullish ? c.low <= hi && c.high >= lo : c.high >= lo && c.low <= hi
    const name = touches ? reversalCandle(candles, i, bullish) : null
    if (name) return { index: i, price: bullish ? c.low : c.high, name }
  }
  return null
}

// ---------- Results of the past patterns ----------

// Per target: patterns that reached it, and patterns whose outcome is known (reached, or stopped before it)
export interface TargetCount {
  hit: number
  decided: number
}
export interface HarmonicResultRow {
  id: HarmonicId | 'all'
  name: string
  n: number // patterns
  open: number // trades still running
  targets: TargetCount[] // T1, T2, T3
}

// Results of completed patterns, one row per pattern found and a total row first
export function harmonicResults(
  trades: { m: HarmonicMatch; trade: HarmonicTrade }[],
  targetCount: number
): HarmonicResultRow[] {
  const row = (
    id: HarmonicResultRow['id'],
    name: string,
    list: typeof trades
  ): HarmonicResultRow => ({
    id,
    name,
    n: list.length,
    open: list.filter((x) => !x.trade.done).length,
    targets: Array.from({ length: targetCount }, (_, k) =>
      list.reduce<TargetCount>(
        (acc, { trade }) => {
          const t = trade.targets.find((x) => x.n === k + 1)
          if (!t) return acc
          const hit = t.hit !== null
          return {
            hit: acc.hit + (hit ? 1 : 0),
            decided: acc.decided + (hit || trade.done ? 1 : 0)
          }
        },
        { hit: 0, decided: 0 }
      )
    )
  })
  const specs = HARMONIC_TABLE.filter((s) => trades.some((x) => x.m.spec.id === s.id))
  return [
    row('all', 'All', trades),
    ...specs.map((s) =>
      row(
        s.id,
        s.name,
        trades.filter((x) => x.m.spec.id === s.id)
      )
    )
  ]
}

// Deep completion: the 1.618 extension of XA (of XC for Shark, Cypher) beyond D, where a pattern whose D failed often
// completes deeper (as a Crab or a Deep Butterfly would). Only for patterns whose D lies well before 1.618; `hit` =
// first bar after D that reached it.
export const DEEP_RATIO = 1.618
export function harmonicDeep(
  candles: Candle[],
  m: HarmonicMatch,
  log: boolean
): { price: number; hit: number | null } | null {
  const reach = Math.max(...ratioRanges(m.spec.fair.xd, 0).map(([, hi]) => hi))
  if (reach >= 1.5) return null
  const [X, A, , C, D] = m.points
  const price = back((m.spec.dOfXc ? C : A).price, X.price, DEEP_RATIO, log)
  for (let i = D.index + 1; i < candles.length; i++)
    if (m.bullish ? candles[i].low <= price : candles[i].high >= price) return { price, hit: i }
  return { price, hit: null }
}
