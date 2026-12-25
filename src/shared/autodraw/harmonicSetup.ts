import { priceText } from '../smallPrice'
import type { Candle } from '../types'
import type { IndicatorAlertEvent, InputValue } from '../indicators'
import { findSwings, type Swing } from './swings'
import { exitRules, markedTrade, pnlOf, tradeR } from './tradeStats'
import type { HarmonicEntry, PatternTrade, Pnl } from '../patternsBacktest'
import {
  DEFAULT_SPAN,
  DEFAULT_TRADE,
  HARMONIC_TABLE,
  confirmedTrades,
  earlyC,
  earlyZoneTrades,
  findHarmonics,
  firstReversal,
  harmonicResults,
  harmonicTrade,
  or,
  projectHarmonics,
  zoneTrades,
  type HarmonicId,
  type HarmonicMatch,
  type HarmonicOptions,
  type HarmonicProjection,
  type HarmonicResultRow,
  type HarmonicSpec,
  type Ratio,
  type RatioSet,
  type TradeRules
} from './harmonics'

// The settings of the Auto Harmonics drawing read from its input values (by title), and what both the chart
// (renderer/lib/autoDrawRun.ts) and the alert engine (main) compute from them. Pure functions.

export type Values = Record<string, InputValue>
export const num = (v: Values, k: string, d: number): number =>
  typeof v[k] === 'number' && Number.isFinite(v[k]) ? (v[k] as number) : d
export const bool = (v: Values, k: string, d: boolean): boolean =>
  typeof v[k] === 'boolean' ? (v[k] as boolean) : d
export const str = (v: Values, k: string, d: string): string =>
  typeof v[k] === 'string' ? (v[k] as string) : d

// Input titles are the keys of the saved values: a renamed input keeps its value (read where saved inputs are
// sanitized: charts, templates, auto drawings, alerts)
export const SWINGS_MEMORY = 'Swings memory' // "Swings per pattern" up to v3.145
const OLD_SWINGS_MEMORY = 'Swings per pattern'
export function renamedHarmonicInputs(v: Values): Values {
  const { [OLD_SWINGS_MEMORY]: old, ...rest } = v
  return old === undefined ? v : { [SWINGS_MEMORY]: old, ...rest }
}

// ---------- Rows of the "Patterns (perfect values)" group ----------
// A checkbox and the perfect ratios of each pattern, defaults from the shared table. A leg that accepts two values
// (Shark: AC 1.13 or 1.618, BD 1.618 or 2, XC 0.886 or 1.13; Deep Butterfly: BD 1.318 or 2.2) gets a second box,
// "or". AC is set only where it is not the usual wide range.

export type Leg = 'ab' | 'bc' | 'cd' | 'xd'
export const ROW_LEGS: readonly Leg[] = ['ab', 'bc', 'cd', 'xd']
// The values of a ratio a row shows: one number, the values of an "or", or 0 for a range (any value of the fair range)
export const ratioValues = (r: Ratio): number[] =>
  typeof r === 'number' ? [r] : 'or' in r ? [...r.or] : [0]
export const legTitle = (leg: Leg, dOfXc: boolean): string =>
  leg === 'ab' ? 'XB' : leg === 'bc' ? 'AC' : leg === 'cd' ? 'BD' : dOfXc ? 'XC' : 'XD'
// AC is a setting only where the table gives it fixed values
export const acEditable = (s: HarmonicSpec): boolean =>
  typeof s.perfect.bc === 'number' || 'or' in s.perfect.bc

// Titles of a row's inputs, per leg (first value, then "or"). The same title on several rows ("XB", "or") gets
// " #2", " #3"... before the script is parsed (shared/pineTitles), in the order of the code: counted the same way.
export interface HarmonicRowInputs {
  spec: HarmonicSpec
  on: string
  legs: Partial<Record<Leg, string[]>>
}
export function harmonicRowInputs(): HarmonicRowInputs[] {
  const seen = new Map<string, number>()
  const key = (t: string): string => {
    const n = (seen.get(t) ?? 0) + 1
    seen.set(t, n)
    return n === 1 ? t : `${t} #${n}`
  }
  return HARMONIC_TABLE.map((spec) => ({
    spec,
    on: key(spec.name),
    legs: Object.fromEntries(
      ROW_LEGS.filter((l) => l !== 'bc' || acEditable(spec)).map((l) => [
        l,
        ratioValues(spec.perfect[l]).map((_, i) =>
          key(i === 0 ? legTitle(l, spec.dOfXc === true) : 'or')
        )
      ])
    )
  }))
}

// Patterns ticked in the settings and their perfect ratios (a value of 0 keeps the fair range of that leg)
export function harmonicChoice(v: Values): {
  ids: HarmonicId[]
  perfect: Partial<Record<HarmonicId, RatioSet[]>>
} {
  const rows = harmonicRowInputs().filter((x) => bool(v, x.on, true))
  const leg = (titles: string[] | undefined, d: Ratio): Ratio => {
    const values = (titles ?? []).map((t) => num(v, t, 0)).filter((x) => x > 0)
    return values.length === 0 ? d : values.length === 1 ? values[0] : or(...values)
  }
  return {
    ids: rows.map((r) => r.spec.id),
    perfect: Object.fromEntries(
      rows.map(({ spec, legs }) => [
        spec.id,
        [
          {
            ab: leg(legs.ab, spec.fair.ab),
            bc: legs.bc ? leg(legs.bc, spec.fair.bc) : spec.perfect.bc,
            cd: leg(legs.cd, spec.fair.cd),
            xd: leg(legs.xd, spec.fair.xd)
          }
        ]
      ])
    )
  }
}

// ---------- Settings ----------

// Ratio scale of the backtest panel, on top of the drawing's own: the patterns labelled "log + linear"
export const LOG_AND_LINEAR = 'Log + linear'

export interface HarmonicSetup {
  len: number // pivot length
  swings: Swing[]
  opts: HarmonicOptions & { perfect: Partial<Record<HarmonicId, RatioSet[]>> }
  scales: boolean[] // log first with Both
  agree: boolean // both scales at once (backtest panel only)
  rules: TradeRules
  dynamic: boolean
}

// axisLog: the chart's price axis is logarithmic (Ratio scale Auto follows it); null without a chart (Auto = Both)
export function harmonicSetup(
  candles: Candle[],
  v: Values,
  axisLog: boolean | null
): HarmonicSetup {
  const len = Math.max(1, Math.round(num(v, 'Pivot length', 5)))
  const scale = str(v, 'Ratio scale', 'Both')
  const scales =
    scale === 'Log'
      ? [true]
      : scale === 'Linear'
        ? [false]
        : scale === 'Auto' && axisLog !== null
          ? [axisLog]
          : [true, false]
  const t = (k: string, d: number): number => Math.max(0, num(v, k, d))
  return {
    len,
    swings: findSwings(candles, len),
    opts: {
      tolerance: Math.max(0, num(v, 'Tolerance %', 5)) / 100,
      ...harmonicChoice(v),
      log: scales[0],
      span: bool(v, 'Skip minor swings', true) ? num(v, SWINGS_MEMORY, DEFAULT_SPAN) : 5,
      timeRatio: bool(v, 'Time symmetry', true) ? Math.max(1, num(v, 'Max CD/AB time', 3)) : 0
    },
    scales,
    agree: scale === LOG_AND_LINEAR,
    rules: {
      from: str(v, 'Retracement of', 'A-D') === 'C-D' ? 'C' : 'A',
      targets: [
        t('T1', DEFAULT_TRADE.targets[0]),
        t('T2', DEFAULT_TRADE.targets[1]),
        t('T3', DEFAULT_TRADE.targets[2])
      ],
      stopLeg: str(v, 'Extension of', 'XA') === 'A-D' ? 'AD' : 'XA',
      stopRatio: t('Stop ratio', 0)
    },
    dynamic: bool(v, 'Dynamic targets', true)
  }
}

// ---------- Completed patterns ----------

// Patterns found in several scales: one per X-A-B-C-D, the perfect fit first, else the first scale's (log)
export function pastHarmonics(s: HarmonicSetup): { m: HarmonicMatch; log: boolean }[] {
  const found = s.scales.flatMap((log) =>
    findHarmonics(s.swings, { ...s.opts, log }).map((m) => ({ m, log }))
  )
  const key = (m: HarmonicMatch): string => m.points.map((p) => p.index).join(',')
  const best = found.reduce((acc, f) => {
    const k = key(f.m)
    const cur = acc.get(k)
    if (!cur || (cur.m.tier !== 'perfect' && f.m.tier === 'perfect')) acc.set(k, f)
    return acc
  }, new Map<string, { m: HarmonicMatch; log: boolean }>())
  return [...best.values()].sort((a, b) => a.m.points[4].index - b.m.points[4].index)
}

// ---------- The pattern still forming ----------

// The D zones per scale (log, linear: both always checked, to tell the scales a zone holds in), and the C taken
// before it is a full swing when it gave a zone (C confirmation bars), else null (the last full swing is C)
export function formingHarmonics(
  candles: Candle[],
  s: HarmonicSetup,
  cBars: number
): { proj: Map<boolean, HarmonicProjection[]>; early: Swing | null } {
  const project = (sw: Swing[]): Map<boolean, HarmonicProjection[]> =>
    new Map(
      [true, false].map((log) => [
        log,
        log && candles.some((c) => c.low <= 0)
          ? []
          : projectHarmonics(candles, sw, { ...s.opts, log })
      ])
    )
  const early = earlyC(candles, s.swings, cBars, s.len)
  const withEarly = early ? project([...s.swings, early]) : null
  return withEarly && [...withEarly.values()].some((l) => l.length > 0)
    ? { proj: withEarly, early }
    : { proj: project(s.swings), early: null }
}

// One zone set per pattern and direction, in the order of the scales searched (log first with Both)
export function formingList(
  s: HarmonicSetup,
  proj: Map<boolean, HarmonicProjection[]>
): (HarmonicProjection & { log: boolean })[] {
  const key = (p: HarmonicProjection): string => `${p.spec.id}:${p.bullish}`
  return s.scales
    .flatMap((log) => (proj.get(log) ?? []).map((p) => ({ ...p, log })))
    .filter((p, i, all) => all.findIndex((q) => key(q) === key(p)) === i)
}

// ---------- Results (blind-entry backtest of the D zones) ----------

export type ZoneEntryAt = 'edge' | 'middle'

// When the backtest enters, input 'Pattern entry': once D is confirmed, in the D zone of a confirmed C, or in the D
// zone as soon as C takes shape
export type HarmonicTiming = HarmonicEntry
export const HARMONIC_TIMINGS: Record<HarmonicTiming, string> = {
  confirmed: 'Confirmed D',
  zone: 'D zone, confirmed C',
  early: 'D zone, early C'
}
export const PATTERN_ENTRY = 'Pattern entry'
export const harmonicTiming = (v: Values): HarmonicTiming => {
  const x = str(v, PATTERN_ENTRY, HARMONIC_TIMINGS.zone)
  return x === HARMONIC_TIMINGS.confirmed
    ? 'confirmed'
    : x === HARMONIC_TIMINGS.early
      ? 'early'
      : 'zone'
}
export interface HarmonicBacktest {
  fair: (HarmonicResultRow & { pnl?: Pnl })[] // total row first, then one row per pattern
  perfect: (HarmonicResultRow & { pnl?: Pnl })[] // the ★ zones, traded apart
  trades: PatternTrade[] // the trades counted in both
  rules: TradeRules
  entry: ZoneEntryAt
  timing: HarmonicTiming
  wanted: number // "Zones counted": the latest ones of each kind
}

// The figures of the Results table: every D zone the price touched (failures included), the latest `wanted` ones of
// each kind, filled per the "Entry" setting. Shared by the chart table and the multi-timeframe backtest panel.
export function harmonicBacktest(
  candles: Candle[],
  v: Values,
  axisLog: boolean | null,
  setup?: HarmonicSetup
): HarmonicBacktest {
  const s = setup ?? harmonicSetup(candles, v, axisLog)
  const wanted = Math.max(100, Math.round(num(v, 'Zones counted', 500)))
  const entry: ZoneEntryAt = str(v, 'Entry', 'Zone edge') === 'Zone middle' ? 'middle' : 'edge'
  const timing = harmonicTiming(v)
  const opts = { ...s.opts, scales: s.scales, agree: s.agree }
  const how = { rules: s.rules, dynamic: s.dynamic, entry, exits: exitRules(v) }
  const cBars = Math.max(1, Math.round(num(v, 'C confirmation bars', 3)))
  const entries =
    candles.length < 3
      ? []
      : timing === 'confirmed'
        ? confirmedTrades(candles, s.len, opts, how)
        : timing === 'early'
          ? earlyZoneTrades(candles, s.len, cBars, opts, how)
          : zoneTrades(candles, s.swings, opts, how)
  const of = (perfect: boolean): typeof entries =>
    entries.filter((e) => e.perfect === perfect).slice(-wanted)
  const n = s.rules.targets.length
  // theoretical result of a trade (tradeStats.tradeR), filled at the zone price
  const resultOf = (e: (typeof entries)[number]): number | null =>
    tradeR(e.m.bullish, e.price, e.trade.stop, e.trade.targets, e.trade.done, e.trade.exit)
  const rows = (perfect: boolean): (HarmonicResultRow & { pnl?: Pnl })[] => {
    const list = of(perfect)
    const r = list.map((e) => ({ id: e.m.spec.id, r: resultOf(e) }))
    return harmonicResults(list, n).map((row) => ({
      ...row,
      pnl: pnlOf(r.filter((x) => row.id === 'all' || x.id === row.id).map((x) => x.r))
    }))
  }
  return {
    fair: rows(false),
    perfect: rows(true),
    trades: [...of(false), ...of(true)].map((e) => ({
      ...markedTrade(candles, {
        ...e.trade,
        id: e.m.spec.id,
        up: e.m.bullish,
        entryBar: e.bar,
        entry: e.price,
        r: resultOf(e)
      }),
      ...(e.perfect ? { perfect: true as const } : {})
    })),
    rules: s.rules,
    entry,
    timing,
    wanted
  }
}

// Explanation of the Results figures (chart table tooltip and backtest panel), one line per entry
export const backtestLogic = (entry: ZoneEntryAt, timing: HarmonicTiming): string[] =>
  timing === 'confirmed' ? CONFIRMED_LOGIC : zoneLogic(entry, timing === 'early')

const CONFIRMED_LOGIC = [
  'Backtest logic',
  'Confirmed D: entered at the close of the bar that confirms D as a pivot (Pivot length bars after it), whatever happens to that D later. The zones whose D never became a pivot (the price ran through to the stop) are not in these figures: choose one of the D zone entries to count them.',
  'Not traded: the patterns whose stop or one of the targets is already passed at that close. The ★ patterns are counted in both sections.',
  'Targets: measured from D. Stop: Trade settings. Both count from the bar after the entry; stop first when one bar touches both.',
  'T1, T2, T3: reached before the stop, of the trades decided. Open: still running.'
]
const zoneLogic = (entry: ZoneEntryAt, early: boolean): string[] => [
  'Backtest logic',
  `Blind entry: a limit order at the ${entry === 'edge' ? 'near edge' : 'middle'} of each projected D zone, filled as soon as the price reaches it, without confluence and without waiting for D to be confirmed as a pivot. Failed D are included (the price ran through the zone to the stop).`,
  `Zones as the forming pattern showed them at the time: ${early ? 'each C as soon as it takes shape (C confirmation bars after it), the ones that fail later included' : 'each C once its swing is confirmed'}; a zone ends when the next swing is confirmed or the price goes back beyond C. The ★ zones are trades of their own.`,
  'Stop: from the far end of the zone (Trade settings). On the fill bar only the stop counts; targets from the next bar. Stop first when one bar touches both.',
  'T1, T2, T3: reached before the stop, of the trades decided. Open: still running.'
]

// ---------- Alerts ----------

// The events of the drawing over the bars, for an alert of type Signal: a pattern completed (once D is a confirmed
// swing), its targets and stop reached, the price entering the D zone of the forming pattern and a reversal candle
// there. Each kind can be turned off in the Alerts group. The engine keeps the ones after its last check.
export function harmonicAlerts(candles: Candle[], v: Values): IndicatorAlertEvent[] {
  if (candles.length < 3) return []
  const s = harmonicSetup(candles, v, null)
  const last = candles.length - 1
  const at = (i: number): number => candles[Math.min(i, last)].time
  const out: IndicatorAlertEvent[] = []
  const name = (bullish: boolean, spec: HarmonicSpec): string =>
    `${bullish ? 'Bullish' : 'Bearish'} ${spec.name}`
  const onNew = bool(v, 'New pattern', true)
  const onTrade = bool(v, 'Targets and stop', true)
  if (onNew || onTrade) {
    const found = pastHarmonics(s).filter(
      ({ m }) => !bool(v, 'Perfect only', false) || m.tier === 'perfect'
    )
    for (const { m, log } of found) {
      const trade = harmonicTrade(candles, m, { log, dynamic: s.dynamic, rules: s.rules })
      const n = name(m.bullish, m.spec)
      // D is known some bars after it: the price may have reached targets meanwhile
      const known = m.points[4].confirmedAt
      const behind = trade.targets.filter((t) => t.hit !== null && t.hit <= known)
      const already =
        behind.length > 0 ? ` · ${behind.map((t) => `T${t.n}`).join(', ')} already reached` : ''
      if (onNew && known <= last)
        out.push({
          time: at(known),
          title: 'Harmonic pattern',
          message: `${n}${m.tier === 'perfect' ? ' ★ Perfect' : ''} completed · D ${priceText(m.points[4].price)} · stop ${priceText(trade.stop)}${already}`
        })
      if (!onTrade) continue
      for (const t of trade.targets)
        if (t.hit !== null)
          out.push({
            time: at(t.hit),
            title: 'Harmonic target',
            message: `${n} (D ${priceText(m.points[4].price)}): T${t.n} ${priceText(t.price)} reached`
          })
      if (trade.stopped !== null)
        out.push({
          time: at(trade.stopped),
          title: 'Harmonic stop',
          message: `${n} (D ${priceText(m.points[4].price)}): stop ${priceText(trade.stop)} reached`
        })
    }
  }
  const onZone = bool(v, 'Entering D zone', true)
  const onReversal = bool(v, 'Reversal in D zone', true)
  if (onZone || onReversal) {
    const { proj } = formingHarmonics(candles, s, num(v, 'C confirmation bars', 3))
    for (const p of formingList(s, proj)) {
      const C = p.points[3]
      const n = `forming ${name(p.bullish, p.spec).toLowerCase()}`
      if (onZone) {
        const i = candles.findIndex(
          (c, k) => k > C.index && (p.bullish ? c.low <= p.prz[1] : c.high >= p.prz[0])
        )
        if (i !== -1)
          out.push({
            time: at(i),
            title: 'Harmonic D zone',
            message: `Price entered the D zone of a ${n}`
          })
      }
      const r = onReversal ? firstReversal(candles, C.index + 1, last, p.bullish, p.prz) : null
      if (r)
        out.push({
          time: at(r.index),
          title: 'Harmonic reversal',
          message: `${r.name} in the D zone of a ${n}`
        })
    }
  }
  return out.sort((a, b) => a.time - b.time)
}
