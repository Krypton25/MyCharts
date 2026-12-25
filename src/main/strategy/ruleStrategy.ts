import { conditionBars, onBaseBars, ruleSignals, runKey, type RunOk } from './ruleSignals'
import { nativeRuleBacktest } from './ruleBroker'
import { tfSeconds } from '../../shared/alerts'
import {
  groupsOf,
  ruleSteps,
  stepReadsRules,
  usedGroups,
  type RuleCondition,
  type RuleGroup,
  type PriceVsCondition,
  type RuleGroupId,
  type RuleSet
} from '../../shared/ruleStrategy'
import { isLabelOp, type ScriptFilter } from '../../shared/screener'
import type { IndicatorRunRequest, IndicatorRunResponse } from '../../shared/indicators'
import type {
  StrategyRunRequest,
  StrategyRunResponse,
  StrategySettings
} from '../../shared/strategy'
import type { Candle } from '../../shared/types'

// Backtest of a strategy built from rules (shared/ruleStrategy.ts): each indicator script the conditions name runs
// once on the candles of the backtest (once per set of settings), the conditions are evaluated bar by bar
// (ruleSignals.ts), then the native broker (ruleBroker.ts) plays them exactly as the engine's broker emulator would
// play the generated Pine strategy (ruleStrategyCode), many times faster. The runners are passed in, so this file
// does not depend on the worker pool.

export interface RuleRunRequest {
  rules: RuleSet
  scripts: Record<string, string> // code by script id
  candles: Candle[]
  timeframe?: string // Pine notation
  settings: StrategySettings
  // The candles of the other timeframes the conditions pick (shared/ruleStrategy.ts), by app timeframe; a
  // condition whose timeframe is not here is read on the candles of the backtest
  frames?: Record<string, RuleFrame>
}
export interface RuleFrame {
  candles: Candle[]
  timeframe: string // Pine notation
}
export interface RuleRunners {
  runIndicator: (req: IndicatorRunRequest) => Promise<IndicatorRunResponse>
  runStrategy: (req: StrategyRunRequest) => Promise<StrategyRunResponse>
}

const GROUP_NAME: Record<RuleGroupId, string> = {
  enterLong: 'Enter long',
  exitLong: 'Exit long',
  enterShort: 'Enter short',
  exitShort: 'Exit short'
}

export async function runRuleStrategy(
  req: RuleRunRequest,
  runners: RuleRunners
): Promise<StrategyRunResponse> {
  const { rules, candles } = req
  const used = groupsOf(rules.side)
  const conditions = usedGroups(rules).flatMap((g) => g.conditions)
  if (!used.some((g) => g.startsWith('enter') && rules.groups[g].conditions.length > 0))
    return { ok: false, error: 'Add at least one entry condition' }
  if (ruleSteps(rules).some((st) => st.group.conditions.length === 0))
    return { ok: false, error: 'Add a condition to each scale-in step that waits for conditions' }
  // every condition that reads a script: its signals, or one of its lines as the reference of the price
  const scriptConds = conditions.filter(
    (c): c is ScriptFilter | PriceVsCondition =>
      c.kind === 'script' || (c.kind === 'priceVs' && c.ref === 'line')
  )
  const unpicked = scriptConds.find((c) => c.kind === 'priceVs' && (!c.scriptId || !c.plot))
  if (unpicked) return { ok: false, error: 'Pick the indicator line of each "Price vs" condition' }
  const missing = scriptConds.find((c) => typeof req.scripts[c.scriptId] !== 'string')
  if (missing) return { ok: false, error: `Script not found: ${missing.name || missing.scriptId}` }

  // the candles each condition is read on: its own timeframe, or those of the backtest ('')
  const baseSec = tfSeconds(req.timeframe ?? 'D') ?? 86400
  const frames: Record<string, RuleFrame> = {
    '': { candles, timeframe: req.timeframe ?? 'D' },
    ...req.frames
  }
  const frameOf = (c: RuleCondition): string =>
    c.timeframe && req.frames?.[c.timeframe] ? c.timeframe : ''
  const lower = conditions.find(
    (c) => (tfSeconds(frames[frameOf(c)].timeframe) ?? baseSec) < baseSec
  )
  if (lower)
    return {
      ok: false,
      error: `A condition is on a lower timeframe (${lower.timeframe}) than the trades`
    }
  const empty = Object.entries(frames).find(([, f]) => f.candles.length === 0)
  if (empty) return { ok: false, error: `No ${empty[0]} candles in the chosen period` }

  // one run per timeframe, script and settings, asking for the alerts and the label history only when a condition
  // reads them
  const fullKey = (c: ScriptFilter | PriceVsCondition): string => `${frameOf(c)}§${runKey(c)}`
  const keys = [...new Set(scriptConds.map(fullKey))]
  const results = await Promise.all(
    keys.map((key) => {
      const same = scriptConds.filter((c) => fullKey(c) === key)
      const first = same[0]
      const frame = frames[frameOf(first)]
      return runners.runIndicator({
        code: req.scripts[first.scriptId],
        inputs: first.inputs,
        candles: frame.candles,
        timeframe: frame.timeframe,
        wantAlerts: same.some((c) => c.kind === 'script' && c.op === 'alert'),
        wantLabelEvents: same.some((c) => c.kind === 'script' && isLabelOp(c.op))
      })
    })
  )
  const runs = new Map<string, Map<string, RunOk>>(Object.keys(frames).map((f) => [f, new Map()]))
  for (const [k, res] of results.entries()) {
    const c = scriptConds.find((x) => fullKey(x) === keys[k])
    if (!res.ok) return { ok: false, error: `${c?.name || c?.scriptId}: ${res.error}` }
    if (c) runs.get(frameOf(c))?.set(runKey(c), res)
  }
  const read = new Map<RuleCondition, boolean[]>() // the same condition is asked for by its group and by the counts
  const barsOf = (c: RuleCondition): boolean[] => {
    const known = read.get(c)
    if (known) return known
    const f = frameOf(c)
    const frame = frames[f]
    const bars = conditionBars(c, frame.candles, runs.get(f) ?? new Map())
    const onBase =
      f === ''
        ? bars
        : onBaseBars(bars, frame.candles, tfSeconds(frame.timeframe) ?? baseSec, candles, baseSec)
    read.set(c, onBase)
    return onBase
  }

  const signals = ruleSignals(rules, candles, barsOf)
  // the bars a group of a scale-in step is true on
  const groupBars = (g: RuleGroup): boolean[] => {
    const each = g.conditions.map(barsOf)
    return candles.map((_, i) =>
      g.join === 'or' ? each.some((b) => b[i]) : each.every((b) => b[i])
    )
  }
  const report = nativeRuleBacktest(signals, candles, req.settings, rules.pyramiding, {
    risk: rules.risk,
    stepSignals: rules.risk.scaleIn.steps.map((st) =>
      rules.risk.scaleIn.on && stepReadsRules(st) ? groupBars(st.group) : null
    )
  })
  // How many bars each group (and each condition) was true on: tells a condition that never matches at once
  const count = (bars: boolean[]): number => bars.filter(Boolean).length
  const lines = used.map((g) => {
    const conds = rules.groups[g].conditions
    const each = conds.map((c) => count(barsOf(c)))
    return conds.length === 0
      ? `${GROUP_NAME[g]}: no condition`
      : `${GROUP_NAME[g]}: true on ${count(signals[g])} bars (conditions: ${each.join(', ')})`
  })
  // long & short: an entry of the other side closes the position, so an empty exit group is fine
  const noExit =
    rules.side !== 'both' &&
    used.some((g) => g.startsWith('exit') && rules.groups[g].conditions.length === 0)
  const warnings = [
    `Signals — ${lines.join(' · ')}`,
    ...(noExit ? ['No exit condition: a position stays open until the end'] : []),
    ...report.warnings
  ]
  return { ok: true, report: { ...report, warnings } }
}
