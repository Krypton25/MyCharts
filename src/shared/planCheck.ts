import { timeframeSeconds } from './timeframes'
import type { EarningsEvent, EconomicEvent } from './calendar'
import type { Timeframe } from './types'
import type { PlanSection } from './planConfluence'
import { tfWeight, type SrLevel, type TfAnalysis } from './mtf'

// Plan check (Paper trading): rates a trade plan by rules, from the timeframe readings of mtf.ts and the calendar.
// Pure: the caller loads the data. A criterion without its data is "not rated" and leaves the total, neither good nor
// bad. The function returns codes and numbers; the texts are in the renderer (i18n/planCheck.ts).

export type PlanSide = 'long' | 'short'
export type PlanStyle = 'intraday' | 'swing' | 'position'

export interface PlanStyleDef {
  tfs: Timeframe[] // trend read on these
  atrTf: Timeframe // ATR the stop is measured with; levels count from this timeframe up
  days: number // events looked for this many days ahead
}

export const PLAN_STYLES: Record<PlanStyle, PlanStyleDef> = {
  intraday: { tfs: ['15m', '1h', '4h'], atrTf: '1h', days: 1 },
  swing: { tfs: ['4h', '1d', '1w'], atrTf: '1d', days: 7 },
  position: { tfs: ['1d', '1w', '1M'], atrTf: '1w', days: 30 }
}

// Style that goes with the timeframe of the chart
export const styleOf = (tf: Timeframe): PlanStyle => {
  const s = timeframeSeconds(tf)
  return s < 14400 ? 'intraday' : s <= 86400 ? 'swing' : 'position'
}

export interface TradePlan {
  side: PlanSide
  style: PlanStyle
  entry: number
  stop: number
  target: number
}

export interface PlanData {
  now: number // ms
  price: number | null // last price
  analyses: TfAnalysis[] // the timeframes that answered
  economic: EconomicEvent[] | null // already filtered on the currencies of the ticker; null = not known
  earnings: EarningsEvent | null | 'none' // null = date not known; 'none' = a ticker without earnings
}

// A plan kept in the Journal with its grade, in words: it stays as it was rated even if the rules change later
export interface SavedPlan extends TradePlan {
  score: number | null
  grade: Grade | null
  lines: SavedLine[]
}
export interface SavedLine {
  label: string
  status: CriterionStatus
  why: string
  section?: PlanSection // absent in the plans saved before the sections (v3.147 and earlier)
  ticked?: boolean // a line ticked by hand, or left unticked
}

export type PlanProblem = 'price' | 'stopAtEntry' | 'stopSide' | 'targetSide'

// What makes a plan impossible, or null. A target on the wrong side is told after the stop.
export function planProblem(p: TradePlan): PlanProblem | null {
  if (![p.entry, p.stop, p.target].every((v) => Number.isFinite(v) && v > 0)) return 'price'
  if (p.stop === p.entry) return 'stopAtEntry'
  const dir = p.side === 'long' ? 1 : -1
  if ((p.entry - p.stop) * dir < 0) return 'stopSide'
  if ((p.target - p.entry) * dir <= 0) return 'targetSide'
  return null
}

export type CriterionId = 'trend' | 'rr' | 'stop' | 'levels' | 'economic' | 'earnings'
export type CriterionStatus = 'good' | 'fair' | 'poor' | 'na'

interface Base<I extends CriterionId, D> {
  id: I
  weight: number
  points: number | null // 0..100; null = not rated
  status: CriterionStatus
  detail: D | null // null = not rated
}
export interface TrendDetail {
  withPlan: Timeframe[]
  flat: Timeframe[]
  against: Timeframe[]
  missing: Timeframe[]
}
export interface RrDetail {
  ratio: number
  target2: number // target that gives 2 : 1 with this entry and stop
  entry2: number // entry that gives 2 : 1 with this stop and target
}
export interface StopDetail {
  atrs: number // stop distance in ATRs
  tf: Timeframe
  tight: number // price of a stop 1 ATR away
  wide: number // price of a stop 3 ATRs away
}
export interface LevelsDetail {
  level: { price: number; tf: Timeframe; strength: number } | null // first one on the way
  r: number // its distance from the entry, in risks
  count: number
}
export interface EventDetail {
  event: { title: string; time: number } | null // first one within the horizon
  hours: number // until it
  count: number
}
export type Criterion =
  | Base<'trend', TrendDetail>
  | Base<'rr', RrDetail>
  | Base<'stop', StopDetail>
  | Base<'levels', LevelsDetail>
  | Base<'economic', EventDetail>
  | Base<'earnings', EventDetail>

export type Grade = 'A' | 'B' | 'C' | 'D'

export interface PlanRating {
  score: number | null // null: too little of the plan could be rated
  grade: Grade | null
  capped: 'rr' | 'weak' | null // held down: it risks more than it can win, or one criterion is poor
  farPct: number | null // entry this far from the last price, when that looks like a typing mistake
  criteria: Criterion[]
}

const WEIGHT: Record<CriterionId, number> = {
  trend: 30,
  rr: 25,
  stop: 20,
  levels: 15,
  earnings: 10,
  economic: 5
}
const MIN_RATED = 0.5 // share of the weights that must be rated for a grade
const RR_CAP = 55 // a plan that risks more than it can win is a C at best
const WEAK_CAP = 79 // no A with a poor criterion: a good trend does not make up for a stop inside the noise
const FAR_PCT = 20
const HOUR = 3_600_000

export const gradeOf = (score: number): Grade =>
  score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D'

const statusOf = (points: number): CriterionStatus =>
  points >= 70 ? 'good' : points >= 40 ? 'fair' : 'poor'

// Points of the first step whose bound `v` stays under
const step = (v: number, steps: [number, number][], above: number): number =>
  steps.find(([bound]) => v < bound)?.[1] ?? above

function made<I extends CriterionId, D>(
  id: I,
  rated: { points: number; detail: D } | null
): Base<I, D> {
  return {
    id,
    weight: WEIGHT[id],
    points: rated?.points ?? null,
    status: rated ? statusOf(rated.points) : 'na',
    detail: rated?.detail ?? null
  }
}

function trendOf(p: TradePlan, list: TfAnalysis[]): Base<'trend', TrendDetail> {
  if (list.length === 0) return made('trend', null)
  const dir = p.side === 'long' ? 1 : -1
  const tfsOf = (b: number): Timeframe[] =>
    list.filter((a) => a.trend.bias * dir === b).map((a) => a.tf)
  const total = list.reduce((s, a) => s + tfWeight(a.tf), 0)
  const mean = list.reduce((s, a) => s + a.trend.bias * dir * tfWeight(a.tf), 0) / total
  const known = new Set(list.map((a) => a.tf))
  return made('trend', {
    points: Math.round(50 + 50 * mean),
    detail: {
      withPlan: tfsOf(1),
      flat: tfsOf(0),
      against: tfsOf(-1),
      missing: PLAN_STYLES[p.style].tfs.filter((tf) => !known.has(tf))
    }
  })
}

function rrOf(p: TradePlan): Base<'rr', RrDetail> {
  const ratio = Math.abs(p.target - p.entry) / Math.abs(p.entry - p.stop)
  const points = step(
    ratio + 1e-9, // 2 : 1 typed with decimals must count as 2 : 1
    [
      [1, 0],
      [1.5, 35],
      [2, 60],
      [3, 85]
    ],
    100
  )
  return made('rr', {
    points,
    detail: {
      ratio,
      target2: p.entry + 2 * (p.entry - p.stop),
      entry2: (p.target + 2 * p.stop) / 3
    }
  })
}

function stopOf(p: TradePlan, list: TfAnalysis[]): Base<'stop', StopDetail> {
  const tf = PLAN_STYLES[p.style].atrTf
  const a = list.find((x) => x.tf === tf)
  const atr = a?.volatility ? (a.volatility.atrPct / 100) * a.close : 0
  if (!(atr > 0)) return made('stop', null)
  const atrs = Math.abs(p.entry - p.stop) / atr
  const away = p.side === 'long' ? -1 : 1
  return made('stop', {
    points: step(
      atrs + 1e-9,
      [
        [0.5, 10],
        [1, 50],
        [3, 100],
        [5, 60]
      ],
      30
    ),
    detail: { atrs, tf, tight: p.entry + away * atr, wide: p.entry + away * 3 * atr }
  })
}

// Levels between the entry and the target: those of the ATR timeframe and above, and the confirmed ones below it.
// One right at the entry (a breakout) or at the target (where the profit is taken) is not in the way.
function levelsOf(p: TradePlan, list: TfAnalysis[]): Base<'levels', LevelsDetail> {
  if (list.length === 0) return made('levels', null)
  const reward = Math.abs(p.target - p.entry)
  const risk = Math.abs(p.entry - p.stop)
  const from = timeframeSeconds(PLAN_STYLES[p.style].atrTf)
  const alongOf = (l: SrLevel): number => (l.price - p.entry) * (p.side === 'long' ? 1 : -1)
  const inTheWay = list
    .flatMap((a) => [...a.structure.supports, ...a.structure.resistances])
    .filter((l) => l.strength >= 2 || timeframeSeconds(l.tf) >= from)
    .filter((l) => alongOf(l) > reward * 0.1 && alongOf(l) < reward * 0.98)
    .sort((x, y) => alongOf(x) - alongOf(y))
    // the same level seen on two timeframes counts once
    .reduce<SrLevel[]>((out, l) => {
      const prev = out[out.length - 1]
      return prev && Math.abs(l.price / prev.price - 1) < 0.003 ? out : [...out, l]
    }, [])
  const first = inTheWay[0]
  const r = first ? alongOf(first) / risk : 0
  return made('levels', {
    points: first
      ? step(
          r,
          [
            [1, 25],
            [2, 55]
          ],
          75
        )
      : 100,
    detail: {
      level: first ? { price: first.price, tf: first.tf, strength: first.strength } : null,
      r,
      count: inTheWay.length
    }
  })
}

const eventDetail = (list: { title: string; time: number }[], now: number): EventDetail => ({
  event: list[0] ?? null,
  hours: list[0] ? (list[0].time - now) / HOUR : 0,
  count: list.length
})

function economicOf(p: TradePlan, d: PlanData): Base<'economic', EventDetail> {
  if (d.economic === null) return made('economic', null)
  const end = d.now + PLAN_STYLES[p.style].days * 24 * HOUR
  const detail = eventDetail(
    d.economic
      .filter((e) => e.impact === 'high' && e.time > d.now && e.time <= end)
      .sort((a, b) => a.time - b.time)
      .map((e) => ({ title: e.title, time: e.time })),
    d.now
  )
  const points = !detail.event
    ? 100
    : p.style === 'intraday' && detail.hours < 4
      ? 20
      : detail.hours < 24
        ? 50
        : 75 // in the week or the month there nearly always is one: worth knowing, not a fault
  return made('economic', { points, detail })
}

// null = the ticker has no earnings: no line at all
function earningsOf(p: TradePlan, d: PlanData): Base<'earnings', EventDetail> | null {
  if (d.earnings === 'none') return null
  // a date already past says nothing about the next one
  if (d.earnings === null || d.earnings.time < d.now) return made('earnings', null)
  const inside = d.earnings.time <= d.now + PLAN_STYLES[p.style].days * 24 * HOUR
  const detail = eventDetail(inside ? [{ title: '', time: d.earnings.time }] : [], d.now)
  const points = !inside ? 100 : p.style === 'position' && detail.hours > 7 * 24 ? 50 : 10
  return made('earnings', { points, detail })
}

// The plan must be possible (planProblem is null)
export function ratePlan(p: TradePlan, d: PlanData): PlanRating {
  const tfs = PLAN_STYLES[p.style].tfs
  const list = d.analyses.filter((a) => tfs.includes(a.tf))
  const earnings = earningsOf(p, d)
  const criteria: Criterion[] = [
    trendOf(p, list),
    rrOf(p),
    stopOf(p, list),
    levelsOf(p, list),
    economicOf(p, d),
    ...(earnings ? [earnings] : [])
  ]
  const rated = criteria.flatMap((c) =>
    c.points === null ? [] : [{ id: c.id, points: c.points, weight: c.weight }]
  )
  const all = criteria.reduce((s, c) => s + c.weight, 0)
  const known = rated.reduce((s, c) => s + c.weight, 0)
  const raw = Math.round(rated.reduce((s, c) => s + c.points * c.weight, 0) / known)
  const cap: { why: 'rr' | 'weak'; max: number } | null = rated.some(
    (c) => c.id === 'rr' && c.points === 0
  )
    ? { why: 'rr', max: RR_CAP }
    : rated.some((c) => statusOf(c.points) === 'poor')
      ? { why: 'weak', max: WEAK_CAP }
      : null
  const score = known / all < MIN_RATED ? null : Math.min(raw, cap?.max ?? 100)
  const far = d.price !== null && d.price > 0 ? Math.abs(p.entry / d.price - 1) * 100 : 0
  return {
    score,
    grade: score === null ? null : gradeOf(score),
    capped: score !== null && cap && raw > cap.max ? cap.why : null,
    farPct: far > FAR_PCT ? far : null,
    criteria
  }
}
