import type { InputValue } from './indicators'
import { MAX_PYRAMIDING, type RuleGroupId, type RuleSet } from './ruleStrategy'
import { totalReturnPct, type StrategyChartRequest, type StrategyReport } from './strategy'

// Optimization of a strategy: one or two numeric settings take every value of a range, the backtest runs for each
// combination (the same engine and figures as a single backtest), and the results fill a grid (heatmap).

// The setting a grid axis changes
export type OptTarget =
  // an input of a Pine strategy, by title
  | { kind: 'input'; name: string }
  // a number of a rule condition (look-back bars, level, length of a measure, span of a V / hold)
  | { kind: 'cond'; group: RuleGroupId; index: number; field: OptCondField }
  // an input of the indicator script a rule condition reads, by title
  | { kind: 'condInput'; group: RuleGroupId; index: number; name: string }
  // the pyramiding of a rule strategy (trades open at once on one side)
  | { kind: 'pyramiding' }
  // a number of the trade plan: the stop's distance (or price), a target's distance, a scale-in step's % or price
  | { kind: 'risk'; field: 'stop' | 'target' | 'step' | 'volatility'; index: number }
export type OptCondField = 'lookback' | 'value' | 'length' | 'span'

export interface OptAxis {
  target: OptTarget
  label: string
  from: number
  to: number
  step: number
  int: boolean // whole numbers only (lengths, bars)
}

export const MAX_AXIS_VALUES = 200
export const MAX_OPT_CELLS = 2500 // runs of one optimization at most
export const DEFAULT_AXIS_VALUES = 20 // a fresh axis is split in about this many values

export interface OptimizeRequest extends StrategyChartRequest {
  axes: OptAxis[] // one (a row of cells) or two (x then y)
}

// The figures of one combination (a lighter StrategyReport)
export interface OptCell {
  x: number
  y: number | null
  error?: string
  netProfitPct: number
  totalPct: number // with the position still open at the last bar: what compares to a buy & hold
  maxDrawdownPct: number
  winRate: number | null
  profitFactor: number | null
  sharpe: number | null
  trades: number
  skipped: number // entries dropped: not enough cash
}
export const cellOf = (x: number, y: number | null, r: StrategyReport): OptCell => ({
  x,
  y,
  netProfitPct: r.netProfitPct,
  totalPct: totalReturnPct(r),
  maxDrawdownPct: r.maxDrawdownPct,
  winRate: r.winRate,
  profitFactor: r.profitFactor,
  sharpe: r.sharpe,
  trades: r.trades.length,
  skipped: r.skippedEntries
})
export const failedCell = (x: number, y: number | null, error: string): OptCell => ({
  x,
  y,
  error,
  netProfitPct: 0,
  totalPct: 0,
  maxDrawdownPct: 0,
  winRate: null,
  profitFactor: null,
  sharpe: null,
  trades: 0,
  skipped: 0
})

export interface OptimizeProgress {
  done: number
  total: number
  cells: OptCell[] // the ones finished since the last progress
}
export type OptimizeResponse =
  | {
      ok: true
      cells: OptCell[]
      buyHoldPct: number | null
      bars: number
      from: number // first and last bar of the backtest (seconds)
      to: number
      stopped: boolean
    }
  | { ok: false; error: string }

// What the heatmap colours: figures where more is better, and the drawdown where less is better
export type OptMetric =
  'netProfitPct' | 'profitFactor' | 'winRate' | 'sharpe' | 'maxDrawdownPct' | 'trades'
export const OPT_METRICS: OptMetric[] = [
  'netProfitPct',
  'profitFactor',
  'sharpe',
  'winRate',
  'maxDrawdownPct',
  'trades'
]
export const lowerIsBetter = (m: OptMetric): boolean => m === 'maxDrawdownPct'

// Decimals written in a number, 2e-7 included (7), 12 at most
const decimalsOf = (v: number): number => {
  const [digits, power] = Math.abs(v).toExponential().split('e')
  return Math.min(12, Math.max(0, (digits.split('.')[1] ?? '').length - Number(power)))
}

// The values of an axis, from `from` to `to` included (with the decimals written, MAX_AXIS_VALUES at most)
export function axisValues(a: OptAxis): number[] {
  const step = Math.abs(a.step) || 1
  const lo = Math.min(a.from, a.to)
  const hi = Math.max(a.from, a.to)
  const decimals = a.int ? 0 : Math.max(decimalsOf(step), decimalsOf(lo))
  const round = (v: number): number => Number(v.toFixed(decimals))
  const count = Math.min(MAX_AXIS_VALUES, Math.floor((hi - lo) / step + 1e-9) + 1)
  return [...new Set(Array.from({ length: count }, (_, i) => round(lo + i * step)))]
}

// A step that splits the range in about DEFAULT_AXIS_VALUES values (whole for an integer axis)
export function defaultStep(from: number, to: number, int: boolean): number {
  const raw = Math.abs(to - from) / (DEFAULT_AXIS_VALUES - 1) || 1
  if (int) return Math.max(1, Math.round(raw))
  const mag = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw
}

export const sameTarget = (a: OptTarget, b: OptTarget): boolean =>
  JSON.stringify(a) === JSON.stringify(b)

// The strategy with the values of one cell written in: the Pine inputs, or a copy of the rules
export function applyAxes(
  base: { inputs?: Record<string, InputValue>; rules?: RuleSet },
  axes: OptAxis[],
  values: number[]
): { inputs?: Record<string, InputValue>; rules?: RuleSet } {
  let inputs = base.inputs
  let rules = base.rules
  axes.forEach((a, k) => {
    const v = values[k]
    const tg = a.target
    if (tg.kind === 'input') {
      inputs = { ...(inputs ?? {}), [tg.name]: v }
      return
    }
    if (!rules) return
    if (tg.kind === 'pyramiding') {
      rules = { ...rules, pyramiding: Math.min(MAX_PYRAMIDING, Math.max(1, Math.round(v))) }
      return
    }
    if (tg.kind === 'risk') {
      const r = rules.risk
      const at = <T>(list: T[], patch: (x: T) => T): T[] =>
        list.map((x, i) => (i === tg.index ? patch(x) : x))
      rules = {
        ...rules,
        risk:
          tg.field === 'stop'
            ? { ...r, stop: { ...r.stop, value: v } }
            : tg.field === 'volatility'
              ? { ...r, volatility: { ...r.volatility, target: v } }
              : tg.field === 'target'
                ? {
                    ...r,
                    targets: {
                      ...r.targets,
                      levels: at(r.targets.levels, (l) => ({ ...l, pct: v }))
                    }
                  }
                : {
                    ...r,
                    scaleIn: {
                      ...r.scaleIn,
                      steps: at(r.scaleIn.steps, (st) => ({ ...st, value: v }))
                    }
                  }
      }
      return
    }
    const group = rules.groups[tg.group]
    const cond = group?.conditions[tg.index]
    if (!cond) return
    const next =
      tg.kind === 'condInput'
        ? 'inputs' in cond || cond.kind === 'script' || cond.kind === 'priceVs'
          ? {
              ...cond,
              inputs: {
                ...((cond as { inputs?: Record<string, InputValue> }).inputs ?? {}),
                [tg.name]: v
              }
            }
          : cond
        : tg.field in cond
          ? { ...cond, [tg.field]: v }
          : cond
    rules = {
      ...rules,
      groups: {
        ...rules.groups,
        [tg.group]: {
          ...group,
          conditions: group.conditions.map((c, i) => (i === tg.index ? next : c))
        }
      }
    } as RuleSet
  })
  return { inputs, rules }
}
