import { stdDev } from '../../../shared/stats'
import { HALVINGS } from '../../../shared/onchain'

// Curves of bitcoin laid on top of each other from a common start: one per calendar year, or one per cycle (from its
// top, its bottom or its halving). They hold a return or a volatility, always in log10, where a mean and a standard
// deviation make sense: in percent the +5,000% of 2013 alone would set both, and a band could go below zero.

export type RoiMode = 'ytd' | 'years' | 'top' | 'bottom' | 'halving'
export type RoiMetric = 'roi' | 'vol'

interface Pt {
  t: number // seconds, UTC midnight
  v: number
}
export interface RoiPoint {
  d: number // days since the start (calendar slot in a year)
  l: number // log10 of price / start price, or of the volatility in % a year
}
export interface RoiCurve {
  year: number // the calendar year, or the year the cycle starts
  start: number
  current: boolean
  points: RoiPoint[]
}
export interface RoiStat {
  d: number
  mean: number
  sd: number
}

const DAY = 86400
const yearOf = (t: number): number => new Date(t * 1000).getUTCFullYear()

// Slot of a day in a year without 29 February, so that every 1 March falls on the same slot. 0 is the close of the
// previous 31 December.
const MONTH_START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
export const MONTH_SLOTS = MONTH_START.map((d) => d + 1)
export function yearSlot(t: number): number | null {
  const d = new Date(t * 1000)
  const [m, day] = [d.getUTCMonth(), d.getUTCDate()]
  return m === 1 && day === 29 ? null : MONTH_START[m] + day
}

export const toPct = (l: number): number => (10 ** l - 1) * 100
export const pctOf = (metric: RoiMetric, l: number): number =>
  metric === 'vol' ? 10 ** l : toPct(l)

// What a curve holds on day `p` when it starts at `start`; undefined: nothing that day
type LevelOf = (p: Pt, start: Pt) => number | undefined
const returnSince: LevelOf = (p, start) => Math.log10(p.v / start.v)

// Realised volatility: sample deviation of the daily log returns, in % a year (as realizedVol, main/crypto/onchainModels.ts)
const VOL_DAYS = 30
const volOf = (moves: number[]): number => 100 * (stdDev(moves) ?? NaN) * Math.sqrt(365)
const movesOf = (pts: Pt[]): Pt[] =>
  pts.slice(1).map((p, i) => ({ t: p.t, v: Math.log(p.v / pts[i].v) }))

// The volatility of the last 30 days, read from the whole history: a curve has it from its first day
export function volLevels(price: Pt[]): LevelOf {
  const moves = movesOf(price.filter((p) => p.v > 0))
  const at = new Map(
    moves.slice(VOL_DAYS - 1).flatMap((m, i) => {
      const vol = volOf(moves.slice(i, i + VOL_DAYS).map((x) => x.v))
      return vol > 0 ? [[m.t, Math.log10(vol)] as const] : []
    })
  )
  return (p) => at.get(p.t)
}

// (not Map.groupBy: too recent for the older phones of the web client)
function byYearOf(pts: Pt[]): Map<number, Pt[]> {
  const out = new Map<number, Pt[]>()
  for (const p of pts) {
    const own = out.get(yearOf(p.t))
    if (own) own.push(p)
    else out.set(yearOf(p.t), [p])
  }
  return out
}

// Volatility of all the days of each calendar year; the years of yearCurves
export function yearVols(price: Pt[]): { year: number; current: boolean; vol: number }[] {
  const moves = byYearOf(movesOf(price.filter((p) => p.v > 0)))
  return yearCurves(price).flatMap(({ year, current }) => {
    const own = moves.get(year) ?? []
    return own.length < 2 ? [] : [{ year, current, vol: volOf(own.map((m) => m.v)) }]
  })
}

export function yearCurves(price: Pt[], levelOf: LevelOf = returnSince): RoiCurve[] {
  const pts = price.filter((p) => p.v > 0)
  if (pts.length === 0) return []
  const lastYear = yearOf(pts[pts.length - 1].t)
  const byYear = byYearOf(pts)
  return [...byYear.keys()].flatMap((year) => {
    const base = byYear.get(year - 1)?.at(-1) // no close of the previous year: the first year is left out
    if (!base) return []
    const points = [base, ...(byYear.get(year) ?? [])].flatMap((p) => {
      const d = p === base ? 0 : yearSlot(p.t)
      const l = levelOf(p, base)
      return d === null || l === undefined ? [] : [{ d, l }]
    })
    return [{ year, start: base.t, current: year === lastYear, points }]
  })
}

const minOf = (pts: Pt[]): Pt | undefined =>
  pts.reduce<Pt | undefined>((a, p) => (a === undefined || p.v < a.v ? p : a), undefined)

// Tops: an all-time high the price then loses 55% from, two years at least after the previous one (April 2013 was a
// stage of the cycle that ended in December). Halvings do not bound them: March 2024 beat 2021 before its halving.
// Bottoms: the lowest close between two tops; the one after the last top counts once the price is 40% above it.
const TOP_DROP = 0.45
const TOP_GAP = 730 * DAY
const BOTTOM_RISE = 1.4
export function cycleTurns(price: Pt[]): { tops: Pt[]; bottoms: Pt[] } {
  const pts = price.filter((p) => p.v > 0)
  if (pts.length === 0) return { tops: [], bottoms: [] }
  const { tops } = pts.reduce<{ high: Pt; tops: Pt[] }>(
    (s, p) => {
      const last = s.tops.at(-1)
      if (p.v > s.high.v) return { high: p, tops: s.tops }
      const isTop = p.v <= s.high.v * TOP_DROP && (!last || s.high.t - last.t >= TOP_GAP)
      return isTop ? { high: s.high, tops: [...s.tops, s.high] } : s
    },
    { high: pts[0], tops: [] }
  )
  const bottoms = tops.flatMap((top, i) => {
    const next = tops[i + 1]
    const low = minOf(pts.filter((p) => p.t > top.t && (!next || p.t < next.t)))
    const sure = low && (next || pts.some((p) => p.t > low.t && p.v >= low.v * BOTTOM_RISE))
    return low && sure ? [low] : []
  })
  return { tops, bottoms }
}

// Where the running cycle starts, for what must be remembered over it. Its top is the record close: no need to wait
// for the 55% fall that confirms a top above (until then `tops` still ends with the top of the previous cycle), and a
// new record starts again from there. Its bottom is the last confirmed one: a fall under way does not move it.
export function cycleStarts(price: Pt[]): { top?: Pt; bottom?: Pt } {
  const top = price.reduce<Pt | undefined>((a, p) => (p.v > (a?.v ?? 0) ? p : a), undefined)
  return { top, bottom: cycleTurns(price).bottoms.at(-1) }
}

export function cycleCurves(
  price: Pt[],
  mode: 'top' | 'bottom' | 'halving',
  levelOf: LevelOf = returnSince
): RoiCurve[] {
  const pts = price.filter((p) => p.v > 0)
  if (pts.length === 0) return []
  const turns = cycleTurns(pts)
  const starts =
    mode === 'halving'
      ? HALVINGS.flatMap((h) => pts.find((p) => p.t >= h) ?? [])
      : mode === 'top'
        ? turns.tops
        : turns.bottoms
  return starts.map((s, i) => {
    const end = starts[i + 1]?.t ?? Infinity
    return {
      year: yearOf(s.t),
      start: s.t,
      current: i === starts.length - 1,
      points: pts
        .filter((p) => p.t >= s.t && p.t < end)
        .flatMap((p) => {
          const l = levelOf(p, s)
          return l === undefined ? [] : [{ d: Math.round((p.t - s.t) / DAY), l }]
        })
    }
  })
}

// Mean of the curves (geometric: in log) and standard deviation around it, day by day. The mean starts at the one of
// the curves and adds up their average daily moves: a curve that stops (the running year) then leaves no step in it.
// The distance this puts between that mean and the one of the curves still there is what the stopped curve is worth:
// kept whole for a return, whose curves all left the same point; for a level like a volatility it fades by FADE a day
// (4% left after a month), and so does the step of the deviation. Two curves at least.
const FADE = 0.9
const meanOf = (vals: number[]): number => vals.reduce((s, x) => s + x, 0) / vals.length
export function roiStats(curves: RoiCurve[], metric: RoiMetric = 'roi'): RoiStat[] {
  const fade = metric === 'vol' ? FADE : 1
  const maps = curves.map((c) => new Map(c.points.map((p) => [p.d, p.l])))
  const last = Math.max(0, ...curves.map((c) => c.points.at(-1)?.d ?? 0))
  const out: RoiStat[] = []
  let who = ''
  let sdGap = 0
  for (let d = 0; d <= last; d++) {
    const there = maps.filter((m) => m.has(d))
    if (there.length < 2) continue
    const vals = there.map((m) => m.get(d) as number)
    const own = meanOf(vals)
    const ownSd = Math.sqrt(vals.reduce((s, x) => s + (x - own) ** 2, 0) / (vals.length - 1))
    const before = out.at(-1)
    const now = maps.map((m) => (m.has(d) ? 1 : 0)).join('')
    const same = now === who
    const keep = same ? fade : 1 // the day a curve stops or starts: no step at all
    who = now
    if (!before) {
      out.push({ d, mean: own, sd: ownSd })
      continue
    }
    const moves = there.flatMap((m) => {
      const a = m.get(before.d)
      return a === undefined ? [] : [(m.get(d) as number) - a]
    })
    const chained = moves.length > 0 ? before.mean + meanOf(moves) : own
    if (fade < 1) sdGap = same ? sdGap * fade : before.sd - ownSd
    out.push({ d, mean: own + (chained - own) * keep, sd: ownSd + sdGap })
  }
  return out
}

// The place of a year in the four-year cycle: 0 = halving year (2012, 2016, 2020, 2024)
export const cyclePhase = (year: number): number => (((year - 2012) % 4) + 4) % 4

// The four kinds of years, in cycle order: the tiles (CycleYears) and the presets of the returns (RoiChart)
export const YEAR_KINDS = [
  { id: 'top', phase: 1, title: 'cyKindTop', text: 'cyKindTopText' },
  { id: 'bottom', phase: 2, title: 'cyKindBottom', text: 'cyKindBottomText' },
  { id: 'recovery', phase: 3, title: 'cyKindRecovery', text: 'cyKindRecoveryText' },
  { id: 'rally', phase: 0, title: 'cyKindRally', text: 'cyKindRallyText' }
] as const
