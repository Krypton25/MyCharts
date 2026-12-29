import type { InputValue } from './indicators'
import type { Timeframe } from './types'
import { isTimeframeName, timeframeSeconds } from './timeframes'
import {
  FILTER_OPS,
  MEASURES,
  sanitizeScreener,
  type FilterOp,
  type MeasureId,
  type ScreenerFilter,
  type ScriptFilter
} from './screener'

// Strategy built without Pine Script: four groups of conditions (enter / exit, long / short), each condition
// written like a filter of the screener. The main process evaluates the conditions bar by bar on the candles of
// the backtest and the outputs of the indicator scripts (main/strategy/ruleStrategy.ts), then hands the signals to a small
// generated Pine strategy() so the engine's broker emulator plays the orders (same report as a Pine strategy).

export type RuleSide = 'long' | 'short' | 'both'
export const RULE_SIDES: RuleSide[] = ['long', 'short', 'both']
export type RuleGroupId = 'enterLong' | 'exitLong' | 'enterShort' | 'exitShort'
export const RULE_GROUPS: RuleGroupId[] = ['enterLong', 'exitLong', 'enterShort', 'exitShort']
// The groups a direction uses (the others are hidden and ignored)
export const groupsOf = (side: RuleSide): RuleGroupId[] =>
  side === 'long'
    ? ['enterLong', 'exitLong']
    : side === 'short'
      ? ['enterShort', 'exitShort']
      : RULE_GROUPS

// A figure of each bar: its close, its change from the previous close in %, its volume
export type PriceField = 'close' | 'changePct' | 'volume'
export const PRICE_FIELDS: PriceField[] = ['close', 'changePct', 'volume']
export interface PriceCondition {
  kind: 'price'
  field: PriceField
  op: FilterOp
  value: number
  lookback: number // true on one of the last `lookback` bars (1 = this bar)
}
// The price against a reference line, read like a chart: closes above / below, crosses, bounces off it (the wick
// pierces, the close holds), touches it, recovers in a V (crossed one way then back the other way within `span`
// bars), stays above / below for `span` bars in a row. Or the direction of the line itself, whatever the price: higher /
// lower than it was `span` bars before (1 = the previous bar).
export type PriceEvent =
  | 'above'
  | 'below'
  | 'crossUp'
  | 'crossDown'
  | 'bounceUp'
  | 'bounceDown'
  | 'touch'
  | 'vUp'
  | 'vDown'
  | 'holdAbove'
  | 'holdBelow'
  | 'rising'
  | 'falling'
export const PRICE_EVENTS: PriceEvent[] = [
  'above',
  'below',
  'crossUp',
  'crossDown',
  'bounceUp',
  'bounceDown',
  'touch',
  'vUp',
  'vDown',
  'holdAbove',
  'holdBelow',
  'rising',
  'falling'
]
// Events that read the line alone; the editor shows them as a kind of condition of their own
export const LINE_EVENTS: PriceEvent[] = ['rising', 'falling']
export const isLineEvent = (e: PriceEvent): boolean => LINE_EVENTS.includes(e)
// Events that need a number of bars (span)
export const eventHasSpan = (e: PriceEvent): boolean =>
  e === 'vUp' || e === 'vDown' || e === 'holdAbove' || e === 'holdBelow' || isLineEvent(e)
// The reference: a fixed level, a moving average of the close, the highest high / lowest low of the previous
// `value` bars (breakouts), or a line (plot) of an indicator script
export type PriceRef = 'level' | 'sma' | 'ema' | 'highN' | 'lowN' | 'line'
export const PRICE_REFS: PriceRef[] = ['level', 'sma', 'ema', 'highN', 'lowN', 'line']
export const LINE_REFS: PriceRef[] = ['sma', 'ema', 'line'] // the ones whose direction can be read
export interface PriceVsCondition {
  kind: 'priceVs'
  event: PriceEvent
  ref: PriceRef
  value: number // the level, or the length of the average / of the high-low window
  span: number // V recovery: bars between both crossings at most; hold: bars in a row; rising / falling: bars back
  lookback: number
  // ref 'line': the plot of a script, with its settings
  scriptId: string
  name: string
  plot: string
  inputs?: Record<string, InputValue>
}
export const MAX_SPAN = 100

// A measure of the screener (RSI, % from a moving average, MACD...), computed on every bar
export type MeasureCondition = Extract<ScreenerFilter, { kind: 'measure' }> & { lookback?: number }
// Each condition may be read on its own timeframe (absent = the strategy's): enter on daily bars, exit on weekly
// ones. The trades are played on the lowest of them; a higher one counts once its bar has closed, and holds until the
// next one closes (like request.security() without lookahead).
export type RuleCondition = (
  PriceCondition | PriceVsCondition | MeasureCondition | ScriptFilter
) & {
  timeframe?: Timeframe
}
export type RuleJoin = 'and' | 'or'
export interface RuleGroup {
  join: RuleJoin // every condition (and) or any of them (or)
  conditions: RuleCondition[]
}
export interface RuleSet {
  side: RuleSide
  groups: Record<RuleGroupId, RuleGroup>
  // Pyramiding: trades open at once on one side. 1 = a new entry waits for the trade to close; more = an entry
  // signal while in a trade adds one (each sized like the first); an exit closes them all.
  pyramiding: number
  risk: RiskPlan
}
export const MAX_PYRAMIDING = 10

// Optional trade management, played by the native broker (main/strategy/ruleBroker.ts) for both directions; every distance
// is counted in the trade's favour (targets) or against it (stop, scale-in steps), so one plan serves long and short.
// - stop: the invalidation; closes the whole position. Set at the first fill from the bars closed before it:
//   pct: a % from the first fill · price: a fixed price · atr: value × ATR(length) from the first fill ·
//   swing: beyond the lowest low (long) / highest high (short) of the last `length` bars, plus value % ·
//   chandelier: trailing, value × ATR(length) from the highest high (long) / lowest low (short) of the last `length`
//   bars, recomputed at each bar's open from the bars closed, and only ever moved in the trade's favour.
//   breakeven: once the first target is hit, the stop moves to the average entry.
// - targets: take profit in steps, each a level and the share of the position (as it was when the first target was
//   hit) it sells; what the shares leave stays until an exit rule or the stop. Targets are met in order; one whose
//   level cannot be known for a trade (no stop for an R target, no swing above the entry) is skipped for that trade.
//   pct: a % from the average entry · atr: value × ATR(length) from the average entry, the ATR of the bar before
//   the first fill · r: value × R from the average entry, R = the distance from the first fill to the stop set
//   there · swing: the value-th confirmed swing high (long) / low (short) beyond the first fill among the last
//   `length` bars closed before it.
// - scaleIn: the trade is bought in up to five parts. The entry rules buy the first part, each next step buys its
//   own part once its trigger comes, in order. Triggers, resolved when the trade opens: move: a % from the first
//   fill · atr: value × ATR(length) from it (ATR of the bar before the fill) · r: value × R (first fill to the stop
//   set there; no stop = the step is skipped) · price: a fixed price · rules: its conditions on a bar's close, bought
//   at the next open. move / atr / r count against the trade (averaging down) or, with `favour`, in its favour
//   (adding to a winner). withRules: a level step's level only arms it; it is then bought at the next open after a
//   close where its conditions are true. Each part is a % of the full size the entry rules would have
//   bought (15 / 30 / 55); below 100 % in all, the trade stays smaller; above, the parts are scaled down to 100 %. A step whose trigger never comes is never bought; once a target is hit, the
//   steps left are dropped. With a plan, an entry signal while in a trade adds nothing (pyramiding is off).
// - volatility: the size of each entry, whatever else is on: the order size of the settings × target / volatility, never
//   more than the order size. The volatility is the deviation of the bar-to-bar changes over the last `length` bars closed
//   before the fill, for a year (%); while there are too few bars, the size is whole. Set at the entry, not changed later.
export type StopMode = 'pct' | 'price' | 'atr' | 'swing' | 'chandelier'
export const STOP_MODES: StopMode[] = ['pct', 'price', 'atr', 'swing', 'chandelier']
// a length (ATR or bars back) is read by these modes
export const stopHasLength = (m: StopMode): boolean =>
  m === 'atr' || m === 'swing' || m === 'chandelier'
export const STOP_LENGTH_MAX = 200
// the value a mode starts with when it is picked: a %, a price (kept), an ATR multiple, a % beyond the swing
export const STOP_DEFAULTS: Record<
  Exclude<StopMode, 'price'>,
  { value: number; length: number }
> = {
  pct: { value: 15, length: 14 },
  atr: { value: 2, length: 14 },
  swing: { value: 0, length: 10 },
  chandelier: { value: 3, length: 22 }
}
export type StepTrigger = 'move' | 'atr' | 'r' | 'price' | 'rules'
export const STEP_TRIGGERS: StepTrigger[] = ['move', 'atr', 'r', 'price', 'rules']
// a trigger counted from the first fill, in either direction
export const stepHasSide = (tr: StepTrigger): boolean => tr === 'move' || tr === 'atr' || tr === 'r'
// the number a trigger starts with when it is picked
export const STEP_DEFAULTS: Record<Exclude<StepTrigger, 'price' | 'rules'>, number> = {
  move: 5,
  atr: 1, // under the stop's own default (2 ATR), or the step would never be bought
  r: 0.5
}
export type TargetMode = 'pct' | 'atr' | 'r' | 'swing'
export const TARGET_MODES: TargetMode[] = ['pct', 'atr', 'r', 'swing']
export const TARGET_LENGTH_MAX = 500
// bars on each side of a swing high / low (a pivot), for the swing targets
export const SWING_STRENGTH = 3
export interface TargetLevel {
  mode: TargetMode
  pct: number // the number of its mode: a %, an ATR multiple, an R multiple, the rank of the swing (1 = nearest)
  sell: number // share of the position sold there, in %
  length: number // ATR length (atr), bars looked back (swing)
}
// the numbers a mode starts with when it is picked
export const TARGET_DEFAULTS: Record<TargetMode, { pct: number; length: number }> = {
  pct: { pct: 5, length: 14 },
  atr: { pct: 2, length: 14 },
  r: { pct: 2, length: 14 },
  swing: { pct: 1, length: 100 }
}
export interface ScaleStep {
  weight: number // % of the full size
  trigger: StepTrigger
  value: number // the %, ATR multiple, R multiple or price
  length: number // ATR length (atr)
  favour: boolean // move / atr / r: in the trade's favour instead of against it
  withRules: boolean // a level trigger also waits for its conditions
  group: RuleGroup // trigger 'rules', or withRules
}
export interface VolatilitySize {
  on: boolean
  target: number // volatility aimed at, % a year
  length: number // bars it is measured on
}
export const VOL_LENGTH_MIN = 5
export const VOL_LENGTH_MAX = 200
export const VOL_TARGET_MAX = 1000
export interface RiskPlan {
  stop: { on: boolean; mode: StopMode; value: number; length: number; breakeven: boolean }
  targets: { on: boolean; levels: TargetLevel[] }
  scaleIn: { on: boolean; first: number; steps: ScaleStep[] } // first = % of the full size the entry buys
  volatility: VolatilitySize
}
export const MAX_TARGETS = 5
export const MAX_SCALE_STEPS = 4 // after the entry: five parts in all
export const MAX_WEIGHT = 100

export const newTarget = (
  pct = 5,
  sell = 50,
  mode: TargetMode = 'pct',
  length = 14
): TargetLevel => ({
  mode,
  pct,
  sell,
  length
})
export const newScaleStep = (weight = 30, value = 5): ScaleStep => ({
  weight,
  trigger: 'move',
  value,
  length: 14,
  favour: false,
  withRules: false,
  group: { join: 'and', conditions: [] }
})
export const emptyRiskPlan = (): RiskPlan => ({
  stop: { on: false, mode: 'pct', value: 15, length: 14, breakeven: false },
  targets: { on: false, levels: [newTarget(5, 50), newTarget(10, 50)] },
  scaleIn: { on: false, first: 15, steps: [newScaleStep(30, 5), newScaleStep(55, 10)] },
  volatility: { on: false, target: 50, length: 30 }
})
// The share of the whole position the entry buys, when the trade is bought in parts (0 to 1)
export const scaleInFirstShare = ({ risk: { scaleIn } }: RuleSet): number | undefined =>
  scaleIn.on
    ? scaleIn.first /
      Math.max(
        100,
        scaleIn.steps.reduce((sum, st) => sum + st.weight, scaleIn.first)
      )
    : undefined
// a step whose conditions are read: on conditions alone, or a level that waits for them
export const stepReadsRules = (s: ScaleStep): boolean => s.trigger === 'rules' || s.withRules
// The steps whose conditions are read (scale-in on)
export const ruleSteps = (rules: RuleSet): ScaleStep[] =>
  rules.risk.scaleIn.on ? rules.risk.scaleIn.steps.filter(stepReadsRules) : []
// Every group of conditions the strategy reads: the groups of its direction, then the steps' own
export const usedGroups = (rules: RuleSet): RuleGroup[] => [
  ...groupsOf(rules.side).map((g) => rules.groups[g]),
  ...ruleSteps(rules).map((s) => s.group)
]

export const MAX_RULE_CONDITIONS = 8 // per group
export const RULE_LOOKBACK_MAX = 200

export const emptyRuleSet = (): RuleSet => ({
  side: 'long',
  pyramiding: 1,
  risk: emptyRiskPlan(),
  groups: {
    enterLong: { join: 'and', conditions: [] },
    exitLong: { join: 'and', conditions: [] },
    enterShort: { join: 'and', conditions: [] },
    exitShort: { join: 'and', conditions: [] }
  }
})

// Script ids the conditions of the groups in use name (their code goes with the request)
export function ruleScriptIds(rules: RuleSet): string[] {
  const ids = usedGroups(rules).flatMap((g) =>
    g.conditions.flatMap((c) =>
      c.kind === 'script' || (c.kind === 'priceVs' && c.ref === 'line' && c.scriptId)
        ? [c.scriptId]
        : []
    )
  )
  return [...new Set(ids)]
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const lookbackOf = (v: unknown): number =>
  num(v) ? Math.max(1, Math.min(RULE_LOOKBACK_MAX, Math.round(v))) : 1

function sanitizeCondition(raw: unknown): RuleCondition | null {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  if (x.kind === 'price') {
    return {
      kind: 'price',
      field: PRICE_FIELDS.includes(x.field as PriceField) ? (x.field as PriceField) : 'close',
      op: FILTER_OPS.includes(x.op as FilterOp) ? (x.op as FilterOp) : '>',
      value: num(x.value) ? x.value : 0,
      lookback: lookbackOf(x.lookback)
    }
  }
  if (x.kind === 'priceVs') {
    const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
    const [withInputs] = sanitizeScreener({
      filters: [{ kind: 'script', scriptId: 'x', inputs: x.inputs }]
    }).filters
    const event = PRICE_EVENTS.includes(x.event as PriceEvent) ? (x.event as PriceEvent) : 'crossUp'
    const refs = isLineEvent(event) ? LINE_REFS : PRICE_REFS
    return {
      kind: 'priceVs',
      event,
      ref: refs.includes(x.ref as PriceRef) ? (x.ref as PriceRef) : 'sma',
      value: num(x.value) ? x.value : 50,
      span: num(x.span) ? Math.max(1, Math.min(MAX_SPAN, Math.round(x.span))) : 5,
      lookback: lookbackOf(x.lookback),
      scriptId: str(x.scriptId, 80),
      name: str(x.name, 80),
      plot: str(x.plot, 120),
      ...(withInputs?.kind === 'script' && withInputs.inputs ? { inputs: withInputs.inputs } : {})
    }
  }
  if (x.kind === 'measure' && MEASURES.includes(x.measure as MeasureId)) {
    const [f] = sanitizeScreener({ filters: [x] }).filters
    return f?.kind === 'measure' ? { ...f, lookback: lookbackOf(x.lookback) } : null
  }
  if (x.kind === 'script') {
    // the screener's rules, with the lookback of a backtest
    const [f] = sanitizeScreener({ filters: [x] }).filters
    return f?.kind === 'script' ? { ...f, lookback: lookbackOf(x.lookback) } : null
  }
  return null
}

// Timeframes the conditions of the groups in use pick for themselves
export function ruleTimeframes(rules: RuleSet): Timeframe[] {
  const tfs = usedGroups(rules).flatMap((g) =>
    g.conditions.flatMap((c) => (c.timeframe ? [c.timeframe] : []))
  )
  return [...new Set(tfs)]
}
// The timeframe the trades are played on: the lowest of the strategy's and of its conditions'
export const ruleTradeTimeframe = (rules: RuleSet | null, base: Timeframe): Timeframe =>
  (rules ? ruleTimeframes(rules) : []).reduce(
    (low, tf) => (timeframeSeconds(tf) < timeframeSeconds(low) ? tf : low),
    base
  )

export function sanitizeRuleSet(raw: unknown): RuleSet {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const out = emptyRuleSet()
  out.side = RULE_SIDES.includes(x.side as RuleSide) ? (x.side as RuleSide) : 'long'
  const pyr = Math.round(Number(x.pyramiding))
  out.pyramiding = Number.isFinite(pyr) ? Math.min(MAX_PYRAMIDING, Math.max(1, pyr)) : 1
  const groups = (typeof x.groups === 'object' && x.groups !== null ? x.groups : {}) as Record<
    string,
    unknown
  >
  for (const id of RULE_GROUPS) out.groups[id] = sanitizeGroup(groups[id])
  out.risk = sanitizeRiskPlan(x.risk)
  return out
}

const objOf = (v: unknown): Record<string, unknown> =>
  (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
const clampNum = (v: unknown, min: number, max: number, fallback: number): number =>
  num(v) ? Math.min(max, Math.max(min, v)) : fallback

function sanitizeGroup(raw: unknown): RuleGroup {
  const g = objOf(raw)
  return {
    join: g.join === 'or' ? 'or' : 'and',
    conditions: (Array.isArray(g.conditions) ? g.conditions : [])
      .slice(0, MAX_RULE_CONDITIONS)
      .map((c): RuleCondition | null => {
        const out = sanitizeCondition(c)
        const tf = (c as { timeframe?: unknown } | null)?.timeframe
        return out && isTimeframeName(tf) ? { ...out, timeframe: tf } : out
      })
      .filter((c): c is RuleCondition => c !== null)
  }
}

// Absent (a strategy saved before v3.114) = every option off
export function sanitizeRiskPlan(raw: unknown): RiskPlan {
  const x = objOf(raw)
  const base = emptyRiskPlan()
  const stop = objOf(x.stop)
  const targets = objOf(x.targets)
  const scale = objOf(x.scaleIn)
  const vol = objOf(x.volatility)
  const levels = Array.isArray(targets.levels)
    ? targets.levels.slice(0, MAX_TARGETS).map((l) => {
        const o = objOf(l)
        const mode = TARGET_MODES.includes(o.mode as TargetMode) ? (o.mode as TargetMode) : 'pct'
        return {
          mode,
          pct: clampNum(o.pct, 0.01, 1000, TARGET_DEFAULTS[mode].pct),
          sell: clampNum(o.sell, 1, 100, 50),
          length: Math.round(clampNum(o.length, 1, TARGET_LENGTH_MAX, TARGET_DEFAULTS[mode].length))
        }
      })
    : base.targets.levels
  const steps = Array.isArray(scale.steps)
    ? scale.steps.slice(0, MAX_SCALE_STEPS).map((st) => {
        const o = objOf(st)
        return {
          weight: Math.round(clampNum(o.weight, 1, MAX_WEIGHT, 30)),
          trigger: STEP_TRIGGERS.includes(o.trigger as StepTrigger)
            ? (o.trigger as StepTrigger)
            : 'move',
          value: clampNum(o.value, 0, 1e12, 5),
          length: Math.round(clampNum(o.length, 1, STOP_LENGTH_MAX, 14)),
          favour: o.favour === true,
          withRules: o.withRules === true,
          group: sanitizeGroup(o.group)
        }
      })
    : base.scaleIn.steps
  return {
    stop: {
      on: stop.on === true,
      mode: STOP_MODES.includes(stop.mode as StopMode) ? (stop.mode as StopMode) : 'pct',
      value: clampNum(stop.value, 0, 1e12, base.stop.value),
      length: Math.round(clampNum(stop.length, 1, STOP_LENGTH_MAX, base.stop.length)),
      breakeven: stop.breakeven === true
    },
    targets: { on: targets.on === true && levels.length > 0, levels },
    scaleIn: {
      on: scale.on === true && steps.length > 0,
      first: Math.round(clampNum(scale.first, 1, MAX_WEIGHT, 15)),
      steps
    },
    volatility: {
      on: vol.on === true,
      target: clampNum(vol.target, 1, VOL_TARGET_MAX, base.volatility.target),
      length: Math.round(
        clampNum(vol.length, VOL_LENGTH_MIN, VOL_LENGTH_MAX, base.volatility.length)
      )
    }
  }
}
