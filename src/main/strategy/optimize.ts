import { makeTurns } from '../turns'
import { runRuleStrategy, type RuleFrame, type RuleRunners } from './ruleStrategy'
import { workerCapacity } from '../indicators/runner'
import { sanitizeRuleSet } from '../../shared/ruleStrategy'
import {
  MAX_OPT_CELLS,
  applyAxes,
  axisValues,
  cellOf,
  failedCell,
  type OptCell,
  type OptimizeProgress,
  type OptimizeRequest,
  type OptimizeResponse
} from '../../shared/optimize'
import type { IndicatorRunRequest, IndicatorRunResponse } from '../../shared/indicators'
import { buyHoldResult, type StrategySettings } from '../../shared/strategy'
import type { Candle } from '../../shared/types'

// Optimization (shared/optimize.ts): the backtest of every combination of the axes, on the same candles, through the
// same runners as a single backtest (so a cell shows exactly what the Backtest tab would show for those values).
// As many runs at a time as the worker pool can take (cores and free memory), progress sent as the cells finish,
// stopped on demand.
// Indicator results reused between cells (an axis that does not touch a script): fewer over a long history, each one
// holds a value per bar and line
const keptRuns = (bars: number): number => Math.max(6, Math.min(40, Math.round(400_000 / bars)))

const optimizations = makeTurns()
export const startOptimization = optimizations.start
export const stopOptimization = optimizations.cancel

// Same script, same settings, same candles (several timeframes may run the same script): the result of an earlier cell
function memoRunner(
  run: (req: IndicatorRunRequest) => Promise<IndicatorRunResponse>,
  most: number
): (req: IndicatorRunRequest) => Promise<IndicatorRunResponse> {
  const kept = new Map<string, Promise<IndicatorRunResponse>>()
  return (req) => {
    const key = JSON.stringify([
      req.code,
      req.inputs ?? null,
      req.timeframe ?? '',
      req.candles.length,
      req.candles[0]?.time ?? 0,
      !!req.wantAlerts,
      !!req.wantLabelEvents
    ])
    const hit = kept.get(key)
    if (hit) return hit
    const p = run(req)
    kept.set(key, p)
    if (kept.size > most) kept.delete(kept.keys().next().value as string)
    return p
  }
}

export async function runOptimization(
  req: OptimizeRequest,
  candles: Candle[],
  frames: Record<string, RuleFrame>,
  timeframe: string | undefined,
  settings: StrategySettings,
  runners: RuleRunners,
  stopped: () => boolean,
  onProgress: (p: OptimizeProgress) => void
): Promise<OptimizeResponse> {
  const axes = (req.axes ?? []).slice(0, 2)
  if (axes.length === 0) return { ok: false, error: 'Pick at least one setting to optimize' }
  const xs = axisValues(axes[0])
  const ys = axes[1] ? axisValues(axes[1]) : [null]
  const total = xs.length * ys.length
  if (total > MAX_OPT_CELLS)
    return {
      ok: false,
      error: `Too many combinations (${total}, ${MAX_OPT_CELLS} at most): raise a step`
    }

  const rules = req.rules !== undefined ? sanitizeRuleSet(req.rules) : undefined
  const run: RuleRunners = {
    ...runners,
    runIndicator: memoRunner(runners.runIndicator, keptRuns(candles.length))
  }
  const combos = ys.flatMap((y) => xs.map((x) => ({ x, y })))
  const cells: OptCell[] = []
  let pending: OptCell[] = []
  let next = 0
  let lastSent = 0

  const one = async (x: number, y: number | null): Promise<OptCell> => {
    const values = y === null ? [x] : [x, y]
    const applied = applyAxes({ inputs: req.inputs, rules }, axes, values)
    // what « Use these values » will save and run
    const cellRules = applied.rules && sanitizeRuleSet(applied.rules)
    const res = cellRules
      ? await runRuleStrategy(
          {
            rules: cellRules,
            scripts: req.scripts ?? {},
            candles,
            timeframe,
            settings,
            frames
          },
          run
        )
      : await run.runStrategy({
          code: req.code,
          inputs: applied.inputs,
          candles,
          timeframe,
          settings
        })
    if (!res.ok) return failedCell(x, y, res.error)
    return cellOf(x, y, res.report)
  }

  const lane = async (): Promise<void> => {
    while (next < combos.length && !stopped()) {
      const { x, y } = combos[next++]
      const cell = await one(x, y).catch((e: unknown) => failedCell(x, y, String(e)))
      // a cell of a rule strategy can be all native (its scripts already ran): let the main process breathe
      await new Promise((resolve) => setImmediate(resolve))
      cells.push(cell)
      pending.push(cell)
      // progress at most every 150 ms (and the last one), so a fast grid does not flood the window
      const now = Date.now()
      if (now - lastSent > 150 || cells.length === total) {
        lastSent = now
        onProgress({ done: cells.length, total, cells: pending })
        pending = []
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(workerCapacity(), total) }, lane))
  } finally {
    if (pending.length > 0) onProgress({ done: cells.length, total, cells: pending })
  }
  const wasStopped = stopped()
  // every cell failed the same way (no entry condition, script missing): one error instead of a grid of errors
  if (cells.length > 0 && cells.every((c) => c.error))
    return { ok: false, error: cells[0].error ?? 'failed' }
  return {
    ok: true,
    cells,
    buyHoldPct: buyHoldResult(candles, settings),
    bars: candles.length,
    from: candles[0]?.time ?? 0,
    to: candles[candles.length - 1]?.time ?? 0,
    stopped: wasStopped
  }
}
