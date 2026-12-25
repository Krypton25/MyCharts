import type { Candle, Timeframe } from './types'
import { timeframeSeconds } from './timeframes'
import {
  atr,
  dmi,
  ema,
  highest,
  last,
  linregLast,
  lowest,
  macd,
  rma,
  rsi,
  sma,
  stdev,
  trueRange,
  type Series
} from './ta'
import { findSwings, type Swing } from './autodraw/swings'
import { divergenceOf } from './autodraw/divergenceBacktest'
import { clusterLevels, fibPosition, type FibPosition } from './swings'

// Multi-timeframe technical analysis (side panel "Multi-timeframe technical analysis"): native maths, no Pine.
// One TfAnalysis per timeframe, then a summary that weighs them by role:
//   timing    (< 4h)      momentum and entries
//   direction (4h to < D) tactical direction
//   context   (D and up)  dominant trend, the one that wins when they disagree
// Trend verdict = the Trend dashboard's moving-average vote AND the close on the same side of its RMA 14 (on D and W
// the RMA 14 is a reliable support / resistance).

export type Bias = 1 | 0 | -1 // bullish / neutral / bearish
export type TfRole = 'timing' | 'direction' | 'context'

export const MTF_DEFAULT_TFS: Timeframe[] = ['15m', '1h', '4h', '1d', '1w']
export const MTF_CHOICES: Timeframe[] = [
  '1m',
  '5m',
  '15m',
  '30m',
  '1h',
  '2h',
  '4h',
  '6h',
  '12h',
  '1d',
  '1w',
  '1M'
]
export const MTF_MAX_TFS = 8

export function tfRole(tf: Timeframe): TfRole {
  const s = timeframeSeconds(tf)
  return s < 14400 ? 'timing' : s < 86400 ? 'direction' : 'context'
}

// Weight of a timeframe in the overall verdict: the higher, the heavier (context leads)
export function tfWeight(tf: Timeframe): number {
  const s = timeframeSeconds(tf)
  if (s < 3600) return 0.5
  if (s < 14400) return 0.75
  if (s < 86400) return 1
  if (s < 604800) return 1.5
  return 2
}

// --- Preferences -----------------------------------------------------------------------------------------------

export const MTF_SECTIONS = [
  'trend',
  'rsi',
  'macd',
  'adx',
  'structure',
  'atr',
  'squeeze',
  'volume'
] as const
export type MtfSection = (typeof MTF_SECTIONS)[number]

// Trend dashboard (port of the user's Pine concept): the direction of each moving average over `slopeBars` bars,
// flat when its slope in % stays under a threshold scaled by the timeframe
export const TREND_MAS = ['ema8', 'ema20', 'rma14', 'ema40', 'sma50', 'sma100', 'sma200'] as const
export type TrendMaId = (typeof TREND_MAS)[number]

export const TREND_MA_DEF: Record<
  TrendMaId,
  { kind: 'ema' | 'sma' | 'rma'; length: number; label: string; threshold: number }
> = {
  ema8: { kind: 'ema', length: 8, label: 'EMA 8', threshold: 0.3 },
  ema20: { kind: 'ema', length: 20, label: 'EMA 20', threshold: 0.2 },
  rma14: { kind: 'rma', length: 14, label: 'RMA 14', threshold: 0.15 },
  ema40: { kind: 'ema', length: 40, label: 'EMA 40', threshold: 0.1 },
  sma50: { kind: 'sma', length: 50, label: 'SMA 50', threshold: 0.12 },
  sma100: { kind: 'sma', length: 100, label: 'SMA 100', threshold: 0.06 },
  sma200: { kind: 'sma', length: 200, label: 'SMA 200', threshold: 0.03 }
}

export interface TrendMaSetting {
  id: TrendMaId
  on: boolean
  threshold: number // base slope threshold, % over slopeBars (D / W / M); scaled down on shorter timeframes
}

export interface TrendSettings {
  slopeBars: number
  mas: TrendMaSetting[] // always the 7 of TREND_MAS, in that order
}

export const DEFAULT_TREND_SETTINGS: TrendSettings = {
  slopeBars: 3,
  mas: TREND_MAS.map((id) => ({ id, on: true, threshold: TREND_MA_DEF[id].threshold }))
}

// Threshold divisor of a timeframe: M / W / D (and 12h) = base, 30m to 6h = base / 2, under 30m = base / 5
export function thresholdScale(tf: Timeframe): number {
  const s = timeframeSeconds(tf)
  return s >= 43200 ? 1 : s >= 1800 ? 2 : 5
}

export function sanitizeTrendSettings(raw: unknown): TrendSettings {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const bars = Number(o.slopeBars)
  const saved = Array.isArray(o.mas) ? (o.mas as unknown[]) : []
  return {
    slopeBars:
      Number.isInteger(bars) && bars >= 1 && bars <= 50 ? bars : DEFAULT_TREND_SETTINGS.slopeBars,
    mas: TREND_MAS.map((id) => {
      const m = saved.find(
        (x): x is Record<string, unknown> =>
          !!x && typeof x === 'object' && (x as { id?: unknown }).id === id
      )
      const th = Number(m?.threshold)
      return {
        id,
        on: typeof m?.on === 'boolean' ? m.on : true,
        threshold: Number.isFinite(th) && th >= 0 && th <= 100 ? th : TREND_MA_DEF[id].threshold
      }
    })
  }
}

export interface MtfPrefs {
  timeframes: Timeframe[]
  open: MtfSection[] // detailed sections unfolded
  trend: TrendSettings
}

export function sanitizeMtfPrefs(raw: unknown): MtfPrefs {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const tfs = Array.isArray(o.timeframes)
    ? [...new Set(o.timeframes.filter((t): t is Timeframe => MTF_CHOICES.includes(t as Timeframe)))]
    : []
  const open = Array.isArray(o.open)
    ? o.open.filter((s): s is MtfSection => MTF_SECTIONS.includes(s as MtfSection))
    : ['trend' as const]
  return {
    timeframes: tfs.length > 0 ? sortTfs(tfs).slice(0, MTF_MAX_TFS) : MTF_DEFAULT_TFS,
    open: [...new Set(open)],
    trend: sanitizeTrendSettings(o.trend)
  }
}

export const sortTfs = (tfs: readonly Timeframe[]): Timeframe[] =>
  [...tfs].sort((a, b) => timeframeSeconds(a) - timeframeSeconds(b))

// --- One timeframe ---------------------------------------------------------------------------------------------

export type Arrow = 1 | 0 | -1 // rising / flat / falling

export interface TrendMaDir {
  id: TrendMaId
  dir: Arrow | null // null = not enough bars for this average
  slopePct: number | null // signed slope over slopeBars, %
  threshold: number // scaled threshold used on this timeframe, %
}

export interface TrendInfo {
  // Matrix verdict: the MA vote and the side of the close against its RMA 14 must agree; otherwise neutral
  bias: Bias
  maVote: Bias // majority of the MA directions (ups > downs = bull)
  ups: number
  downs: number
  flats: number
  mas: TrendMaDir[] // enabled averages only, in TREND_MAS order
  priceSide: Bias // close above (1) / below (−1) its RMA 14
  rma14: number
  distRmaPct: number // close vs RMA 14, %
  distRmaAtr: number // same, in ATRs (|x| < 0.3 = testing it)
  barsOnSide: number // bars in a row the close stayed on its current side of the RMA 14
}

export interface Divergence {
  kind: 'regular' | 'hidden'
  bias: Bias // 1 = bullish, −1 = bearish
  age: number // bars since the second pivot
}

export interface RsiInfo {
  value: number
  arrow: Arrow
  ema9: number
  aboveEma: boolean
  divergence: Divergence | null // latest one within DIV_ACTIVE bars
}

export interface MacdInfo {
  macd: number
  signal: number
  hist: number
  histArrow: Arrow
  crossAge: number | null // bars since the histogram last crossed zero (null: not in the loaded history)
  crossDir: Bias // direction of that cross
}

export interface AdxInfo {
  adx: number
  arrow: Arrow
  plusDi: number
  minusDi: number
  state: 'absent' | 'weak' | 'bull' | 'bear' // < 13, < 25, ≥ 25 by DI
}

export interface StructureInfo {
  fib: FibPosition | null
  supports: SrLevel[] // nearest first
  resistances: SrLevel[]
}

export interface SrLevel {
  price: number
  distPct: number // signed, from the close
  strength: 1 | 2 | 3
  source: 'swing' | 'rma14'
  tf: Timeframe
}

export interface VolatilityInfo {
  atrPct: number
  percentile: number // rank of today's ATR% over the last ATR_LOOKBACK bars, 0..100
  zScore: number
  // NS Volatility Background (adaptive mode, default inputs): 2 / 1 = deeply / oversold (below), −1 / −2 = over-
  // bought (above), 0 = none. Deviations from EMA 12 and 26 (smoothed) in ATRs against adaptive thresholds.
  nsState: -2 | -1 | 0 | 1 | 2
  regime: 'compressed' | 'normal' | 'elevated' | 'extreme'
}

export interface SqueezeInfo {
  on: boolean // Bollinger bands inside the Keltner channel
  bars: number // bars in a row with the squeeze on (or off)
  fired: number | null // bars since the last squeeze released (≤ 5), else null
  momentum: number
  momArrow: Arrow
}

export interface VolumeInfo {
  rel: number // last volume / average of the 20 before, ×
  trend: Arrow // 5-bar average against the 20-bar one
  upShare: number // share of the last 20 bars' volume on up bars, %
}

export interface TfAnalysis {
  tf: Timeframe
  role: TfRole
  bars: number
  close: number
  time: number
  trend: TrendInfo
  rsi: RsiInfo | null
  macd: MacdInfo | null
  adx: AdxInfo | null
  structure: StructureInfo
  volatility: VolatilityInfo | null
  squeeze: SqueezeInfo | null
  volume: VolumeInfo | null // null when the source has no volume
  score: number // confluence, −100..100
}

export const MIN_BARS = 30
export const DIV_ACTIVE = 10 // a divergence counts as active this many bars after its second pivot
const ATR_LOOKBACK = 250
const SWING_WIDTH = 3
const SWING_BARS = 300 // the latest bars the swings are looked for in

const arrowOf = (
  now: number | null | undefined,
  before: number | null | undefined,
  eps = 0
): Arrow =>
  now == null || before == null ? 0 : now - before > eps ? 1 : before - now > eps ? -1 : 0

const num = (s: Series, back = 0): number | null => last(s, back) ?? null

function maSeries(closes: number[], id: TrendMaId): Series {
  const d = TREND_MA_DEF[id]
  return d.kind === 'ema'
    ? ema(closes, d.length)
    : d.kind === 'rma'
      ? rma(closes, d.length)
      : sma(closes, d.length)
}

// Trend dashboard of one timeframe (native port of the user's Pine concept), then the matrix verdict
function trendOf(
  tf: Timeframe,
  closes: number[],
  atrNow: number,
  settings: TrendSettings
): TrendInfo | null {
  const r = rma(closes, 14)
  const r0 = num(r)
  if (r0 === null) return null
  const close = closes[closes.length - 1]
  const scale = thresholdScale(tf)
  const n = settings.slopeBars
  const mas = settings.mas
    .filter((m) => m.on)
    .map<TrendMaDir>((m) => {
      const s = m.id === 'rma14' ? r : maSeries(closes, m.id)
      const now = num(s)
      const before = num(s, n)
      const threshold = m.threshold / scale
      if (now === null || before === null || before === 0)
        return { id: m.id, dir: null, slopePct: null, threshold }
      const slopePct = ((now - before) / before) * 100
      const dir: Arrow = Math.abs(slopePct) < threshold ? 0 : now > before ? 1 : -1
      return { id: m.id, dir, slopePct, threshold }
    })
  const ups = mas.filter((m) => m.dir === 1).length
  const downs = mas.filter((m) => m.dir === -1).length
  const flats = mas.filter((m) => m.dir === 0).length
  const maVote: Bias = ups > downs ? 1 : downs > ups ? -1 : 0
  const priceSide: Bias = close > r0 ? 1 : close < r0 ? -1 : 0
  let barsOnSide = 0
  for (let i = closes.length - 1; i >= 0; i--) {
    const v = r[i]
    if (v === null || Math.sign(closes[i] - v) !== priceSide) break
    barsOnSide++
  }
  return {
    bias: maVote !== 0 && maVote === priceSide ? maVote : 0,
    maVote,
    ups,
    downs,
    flats,
    mas,
    priceSide,
    rma14: r0,
    distRmaPct: (close / r0 - 1) * 100,
    distRmaAtr: atrNow > 0 ? (close - r0) / atrNow : 0,
    barsOnSide
  }
}

// Latest regular or hidden RSI divergence on confirmed pivots (lows for bullish, highs for bearish)
const DIV_SPAN = 60 // bars between the two pivots at most
function rsiDivergence(swings: Swing[], r: Series): Divergence | null {
  const found = [false, true].flatMap((high): Divergence[] => {
    const [a, b] = swings.filter((s) => s.high === high).slice(-2)
    if (!b || b.index - a.index > DIV_SPAN) return []
    const kind = divergenceOf({ a, b, known: b.confirmedAt }, r)
    const age = r.length - 1 - b.index
    return kind && age <= DIV_ACTIVE ? [{ kind, bias: high ? -1 : 1, age }] : []
  })
  return found.sort((x, y) => x.age - y.age || (x.kind === 'regular' ? -1 : 1))[0] ?? null
}

function rsiOf(closes: number[], swings: Swing[]): RsiInfo | null {
  const r = rsi(closes, 14)
  const v = num(r)
  const e = num(ema(r, 9))
  if (v === null || e === null) return null
  return {
    value: v,
    arrow: arrowOf(v, num(r, 1), 0.5),
    ema9: e,
    aboveEma: v >= e,
    divergence: rsiDivergence(swings, r.slice(-SWING_BARS))
  }
}

function macdOf(closes: number[], atrNow: number): MacdInfo | null {
  const m = macd(closes)
  const h = num(m.hist)
  const line = num(m.macd)
  const sig = num(m.signal)
  if (h === null || line === null || sig === null) return null
  let crossAge: number | null = null
  for (let i = m.hist.length - 1; i > 0; i--) {
    const a = m.hist[i]
    const b = m.hist[i - 1]
    if (a === null || b === null) break
    if (Math.sign(a) !== Math.sign(b)) {
      crossAge = m.hist.length - 1 - i
      break
    }
  }
  return {
    macd: line,
    signal: sig,
    hist: h,
    histArrow: arrowOf(h, num(m.hist, 1), atrNow * 0.002),
    crossAge,
    crossDir: h > 0 ? 1 : h < 0 ? -1 : 0
  }
}

function adxOf(candles: Candle[]): AdxInfo | null {
  const d = dmi(candles)
  const a = num(d.adx)
  const p = num(d.plusDi)
  const m = num(d.minusDi)
  if (a === null || p === null || m === null) return null
  const state = a < 13 ? 'absent' : a < 25 ? 'weak' : p > m ? 'bull' : 'bear'
  return { adx: a, arrow: arrowOf(a, num(d.adx, 3), 0.5), plusDi: p, minusDi: m, state }
}

// Swing levels of this timeframe (not yet merged with the other timeframes)
function levelsOf(
  tf: Timeframe,
  close: number,
  swings: Swing[],
  atrNow: number,
  rma14: number | null
): SrLevel[] {
  const levels = clusterLevels(swings, atrNow * 0.5).map<SrLevel>((l) => ({
    price: l.price,
    distPct: (l.price / close - 1) * 100,
    strength: l.touches >= 3 ? 3 : l.touches === 2 ? 2 : 1,
    source: 'swing',
    tf
  }))
  // The RMA 14 of 4h and up (dynamic support / resistance); on short timeframes it is noise
  const rmaLevel: SrLevel[] =
    rma14 === null || tfRole(tf) === 'timing'
      ? []
      : [{ price: rma14, distPct: (rma14 / close - 1) * 100, strength: 3, source: 'rma14', tf }]
  return [...levels, ...rmaLevel]
}

// NS Volatility Background, adaptive mode with its default inputs (VOL_ZONES block of renderer/lib/nsSuite.ts):
// the deviations of the close from EMA 12 / 26 (smoothed 3), counted in ATRs, both on the logarithm of the price (in
// percent from the first price at or below zero on), both beyond thresholds placed from the centre of their mean by its one-sided spreads. Keep the two in step.
const NS_VB = {
  lookback: 280,
  warmup: 20,
  top: 1.3,
  bottom: 1.25,
  dark: 1.2,
  widen: 0.5,
  fullAfter: 100
}

function nsState(candles: Candle[], closes: number[], atrPct: Series): VolatilityInfo['nsState'] {
  const deviation = (
    src: (number | null)[],
    len: number,
    of: (c: number, m: number) => number
  ): Series => {
    const m = ema(src, len)
    return ema(
      src.map((c, i) => {
        const v = m[i]
        return c === null || v === null ? null : of(c, v)
      }),
      3
    )
  }
  const firstBad = candles.findIndex((c) => c.low <= 0 || c.close <= 0)
  const logEnd = firstBad < 0 ? candles.length : firstBad
  const logs = closes.map((c, i) => (i < logEnd ? Math.log(c) : null))
  const logAtr = rma(
    candles.map((c, i) => {
      if (i >= logEnd) return null
      const p = i > 0 ? closes[i - 1] : c.close
      return Math.log(Math.max(c.high, p) / Math.min(c.low, p))
    }),
    14
  )
  const zOf = (len: number): Series => {
    const log = deviation(logs, len, (c, m) => c - m)
    const linear = firstBad < 0 ? null : deviation(closes, len, (c, m) => ((c - m) / m) * 100)
    return closes.map((_, i) => {
      const d = i < logEnd ? log[i] : (linear?.[i] ?? null)
      const a = i < logEnd ? logAtr[i] : atrPct[i]
      return d === null || a === null || a === 0 ? null : d / a
    })
  }
  const z1 = zOf(12)
  const z2 = zOf(26)
  // exponentially weighted centre and one-sided variances, plain running averages at first (alpha = 1 / n)
  const acc = z1.reduce(
    (st, a, i) => {
      const b = z2[i]
      if (a === null || b === null) return st
      const mid = (a + b) / 2
      const n = st.n + 1
      const alpha = Math.max(2 / (NS_VB.lookback + 1), 1 / n)
      const centre = st.centre === null ? mid : st.centre + alpha * (mid - st.centre)
      const e = mid - centre
      return {
        n,
        centre,
        up: st.up + alpha * ((e > 0 ? e * e : 0) - st.up),
        down: st.down + alpha * ((e < 0 ? e * e : 0) - st.down)
      }
    },
    { n: 0, centre: null as number | null, up: 0, down: 0 }
  )
  const a = num(z1)
  const b = num(z2)
  if (a === null || b === null || acc.centre === null || acc.n < NS_VB.warmup) return 0
  // short history: wider thresholds, Early widening x (sqrt(Full after / bars) - 1)
  const early = 1 + NS_VB.widen * Math.max(0, Math.sqrt(NS_VB.fullAfter / acc.n) - 1)
  const upSd = Math.sqrt(2 * acc.up) * early
  const downSd = Math.sqrt(2 * acc.down) * early
  const centre = acc.centre
  const zTop = Math.min(a, b)
  const zBottom = Math.max(a, b)
  const above = (k: number): boolean => zTop > centre + NS_VB.top * k * upSd
  const below = (k: number): boolean => zBottom < centre - NS_VB.bottom * k * downSd
  return above(NS_VB.dark) ? -2 : below(NS_VB.dark) ? 2 : above(1) ? -1 : below(1) ? 1 : 0
}

function volatilityOf(candles: Candle[], closes: number[]): VolatilityInfo | null {
  const a = atr(candles, 14)
  const pct = a.map((v, i) => (v === null || closes[i] === 0 ? null : (v / closes[i]) * 100))
  const hist = pct.slice(-ATR_LOOKBACK).filter((v): v is number => v !== null)
  const now = last(hist)
  if (now === undefined || hist.length < 20) return null
  const percentile = (hist.filter((v) => v < now).length / (hist.length - 1 || 1)) * 100
  const mean = hist.reduce((x, y) => x + y, 0) / hist.length
  const sd = Math.sqrt(hist.reduce((x, y) => x + (y - mean) ** 2, 0) / hist.length)
  return {
    atrPct: now,
    percentile,
    zScore: sd > 0 ? (now - mean) / sd : 0,
    nsState: nsState(candles, closes, pct),
    regime:
      percentile >= 95
        ? 'extreme'
        : percentile >= 80
          ? 'elevated'
          : percentile <= 20
            ? 'compressed'
            : 'normal'
  }
}

// TTM Squeeze: Bollinger (20, 2) inside Keltner (20, 1.5 × ATR); momentum = linreg of close minus the mid of the
// Donchian and SMA, like LazyBear's script
function squeezeOf(candles: Candle[], closes: number[]): SqueezeInfo | null {
  const len = 20
  if (candles.length < len * 2) return null
  const basis = sma(closes, len)
  const dev = stdev(closes, len)
  const range = sma(trueRange(candles), len)
  const onAt = (i: number): boolean | null => {
    const b = basis[i]
    const d = dev[i]
    const r = range[i]
    if (b === null || d === null || r === null) return null
    return b + 2 * d < b + 1.5 * r && b - 2 * d > b - 1.5 * r
  }
  const end = candles.length - 1
  const on = onAt(end)
  if (on === null) return null
  let bars = 0
  for (let i = end; i >= 0 && onAt(i) === on; i--) bars++
  let fired: number | null = null
  for (let i = end; i > end - 6 && i > 0; i--) {
    if (onAt(i) === false && onAt(i - 1) === true) {
      fired = end - i
      break
    }
  }
  const highs = candles.map((c) => c.high)
  const lows = candles.map((c) => c.low)
  const src = closes.map((c, i) => {
    const b = basis[i]
    if (b === null) return null
    const mid = (highest(highs, i, len) + lowest(lows, i, len)) / 2
    return c - (mid + b) / 2
  })
  const valid = src.filter((v): v is number => v !== null)
  const mom = linregLast(valid, len)
  const momPrev = linregLast(valid.slice(0, -1), len)
  if (mom === null) return null
  return { on, bars, fired, momentum: mom, momArrow: arrowOf(mom, momPrev) }
}

function volumeOf(candles: Candle[]): VolumeInfo | null {
  const vols = candles.map((c) => c.volume)
  const recent = vols.slice(-21)
  if (recent.length < 21 || recent.every((v) => !v)) return null
  const avg20 = recent.slice(0, 20).reduce((a, b) => a + b, 0) / 20
  const s5 = num(sma(vols, 5))
  const s20 = num(sma(vols, 20))
  const last20 = candles.slice(-20)
  const total = last20.reduce((a, c) => a + c.volume, 0)
  const up = last20.reduce((a, c) => a + (c.close >= c.open ? c.volume : 0), 0)
  return {
    rel: avg20 > 0 ? recent[20] / avg20 : 0,
    trend:
      s5 === null || s20 === null || s20 === 0 ? 0 : s5 > s20 * 1.1 ? 1 : s5 < s20 * 0.9 ? -1 : 0,
    upShare: total > 0 ? (up / total) * 100 : 50
  }
}

// Confluence of the readings, −100..100 (each vote −1..1, weighted)
function confluence(a: Omit<TfAnalysis, 'score'>): number {
  const votes: [number, number][] = [[a.trend.bias, 3]]
  if (a.rsi) {
    votes.push([a.rsi.value > 55 ? 1 : a.rsi.value < 45 ? -1 : 0, 1.5])
    votes.push([a.rsi.aboveEma ? 1 : -1, 1])
    if (a.rsi.divergence) votes.push([a.rsi.divergence.bias, 1])
  }
  if (a.macd) {
    votes.push([Math.sign(a.macd.macd), 1])
    votes.push([a.macd.histArrow, 1])
  }
  if (a.adx && (a.adx.state === 'bull' || a.adx.state === 'bear'))
    votes.push([a.adx.state === 'bull' ? 1 : -1, 1.5])
  if (a.squeeze) votes.push([Math.sign(a.squeeze.momentum), 1])
  if (a.volume) votes.push([a.volume.upShare > 55 ? 1 : a.volume.upShare < 45 ? -1 : 0, 0.5])
  const total = votes.reduce((s, [, w]) => s + w, 0)
  return Math.round((votes.reduce((s, [v, w]) => s + v * w, 0) / total) * 100)
}

export function analyzeTf(
  tf: Timeframe,
  candles: Candle[],
  trendSettings: TrendSettings = DEFAULT_TREND_SETTINGS
): TfAnalysis | null {
  if (candles.length < MIN_BARS) return null
  const closes = candles.map((c) => c.close)
  const atrNow = num(atr(candles, 14)) ?? 0
  const trend = trendOf(tf, closes, atrNow, trendSettings)
  if (!trend) return null
  const recent = candles.slice(-SWING_BARS)
  const list = findSwings(recent, SWING_WIDTH)
  const base = {
    tf,
    role: tfRole(tf),
    bars: candles.length,
    close: closes[closes.length - 1],
    time: candles[candles.length - 1].time,
    trend,
    rsi: rsiOf(closes, list),
    macd: macdOf(closes, atrNow),
    adx: adxOf(candles),
    structure: {
      fib: fibPosition(recent, list),
      ...splitLevels(levelsOf(tf, closes[closes.length - 1], list, atrNow, trend.rma14))
    },
    volatility: volatilityOf(candles, closes),
    squeeze: squeezeOf(candles, closes),
    volume: volumeOf(candles)
  }
  return { ...base, score: confluence(base) }
}

function splitLevels(levels: SrLevel[]): { supports: SrLevel[]; resistances: SrLevel[] } {
  return {
    supports: levels.filter((l) => l.distPct < 0).sort((a, b) => b.distPct - a.distPct),
    resistances: levels.filter((l) => l.distPct >= 0).sort((a, b) => a.distPct - b.distPct)
  }
}

// --- Summary over the timeframes -------------------------------------------------------------------------------

export interface GroupVerdict {
  bias: Bias
  score: number // weighted confluence, −100..100
  tfs: Timeframe[]
}

export interface MtfSummary {
  short: GroupVerdict | null // timing timeframes
  higher: GroupVerdict | null // direction + context
  overall: GroupVerdict | null // all, weighted by tfWeight
  bullish: number // timeframes with a bullish trend
  bearish: number
  total: number
  divergences: { tf: Timeframe; div: Divergence }[]
  setup: 'alignedBull' | 'alignedBear' | 'pullbackInUptrend' | 'bounceInDowntrend' | 'mixed'
  levels: { supports: SrLevel[]; resistances: SrLevel[] } // all timeframes, merged, nearest first
}

const biasOfScore = (s: number): Bias => (s >= 20 ? 1 : s <= -20 ? -1 : 0)

function group(list: TfAnalysis[]): GroupVerdict | null {
  if (list.length === 0) return null
  const w = list.reduce((s, a) => s + tfWeight(a.tf), 0)
  const score = Math.round(list.reduce((s, a) => s + a.score * tfWeight(a.tf), 0) / w)
  return { bias: biasOfScore(score), score, tfs: list.map((a) => a.tf) }
}

// Levels of all timeframes: those closer than 0.3 % keep the strongest (higher timeframe on a tie) with its
// strength raised by one per extra timeframe that agrees
function mergeLevels(list: TfAnalysis[]): { supports: SrLevel[]; resistances: SrLevel[] } {
  const ref = [...list].sort((x, y) => y.time - x.time)[0]?.close ?? 0 // latest price known
  const all = list
    .flatMap((a) => [...a.structure.supports, ...a.structure.resistances])
    .map((l) => ({ ...l, distPct: ref > 0 ? (l.price / ref - 1) * 100 : l.distPct }))
    .sort((x, y) => x.price - y.price)
  const merged = all.reduce<SrLevel[]>((out, l) => {
    const prev = out[out.length - 1]
    if (prev && Math.abs(l.price / prev.price - 1) < 0.003) {
      const keep =
        l.strength > prev.strength ||
        (l.strength === prev.strength && timeframeSeconds(l.tf) > timeframeSeconds(prev.tf))
          ? l
          : prev
      const strength = Math.min(
        3,
        Math.max(l.strength, prev.strength) + (l.tf !== prev.tf ? 1 : 0)
      ) as 1 | 2 | 3
      return [...out.slice(0, -1), { ...keep, strength }]
    }
    return [...out, l]
  }, [])
  const split = splitLevels(merged)
  return { supports: split.supports.slice(0, 4), resistances: split.resistances.slice(0, 4) }
}

// The overall score alone, without the levels (screener: hundreds of symbols)
export const overallScore = (list: TfAnalysis[]): number | null => group(list)?.score ?? null

export function summarize(list: TfAnalysis[]): MtfSummary {
  const short = group(list.filter((a) => a.role === 'timing'))
  const higher = group(list.filter((a) => a.role !== 'timing'))
  const overall = group(list)
  const ctx = higher?.bias ?? 0
  const tim = short?.bias ?? 0
  const setup =
    ctx === 1 && tim >= 0
      ? 'alignedBull'
      : ctx === -1 && tim <= 0
        ? 'alignedBear'
        : ctx === 1
          ? 'pullbackInUptrend'
          : ctx === -1
            ? 'bounceInDowntrend'
            : 'mixed'
  return {
    short,
    higher,
    overall,
    bullish: list.filter((a) => a.trend.bias === 1).length,
    bearish: list.filter((a) => a.trend.bias === -1).length,
    total: list.length,
    divergences: list.flatMap((a) =>
      a.rsi?.divergence ? [{ tf: a.tf, div: a.rsi.divergence }] : []
    ),
    setup,
    levels: mergeLevels(list)
  }
}
