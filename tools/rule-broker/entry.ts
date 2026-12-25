// Bundled by tools/check-rule-broker.mjs: the real PineTS path (worker runStrategy) and the native broker on the same
// signals, so both reports can be compared.
import { runStrategy } from '../../src/main/indicators/worker'
import { ruleSignals, ruleStrategyCode, conditionBars } from '../../src/main/strategy/ruleSignals'
import { nativeRuleBacktest } from '../../src/main/strategy/ruleBroker'
import { sanitizeRuleSet } from '../../src/shared/ruleStrategy'
import type { StrategySettings } from '../../src/shared/strategy'
import type { Candle } from '../../src/shared/types'

export async function compare(
  rulesRaw: unknown,
  candles: Candle[],
  timeframe: string,
  settings: StrategySettings
): Promise<{ pine: unknown; native: unknown; ms: { pine: number; native: number } }> {
  const rules = sanitizeRuleSet(rulesRaw)
  const runs = new Map()
  const signals = ruleSignals(rules, candles, (c) => conditionBars(c, candles, runs))
  let t = performance.now()
  const pine = await runStrategy({
    code: ruleStrategyCode(signals, rules.pyramiding),
    candles,
    timeframe,
    settings
  })
  const pineMs = performance.now() - t
  t = performance.now()
  const native = nativeRuleBacktest(signals, candles, settings, rules.pyramiding)
  return { pine, native, ms: { pine: pineMs, native: performance.now() - t } }
}
