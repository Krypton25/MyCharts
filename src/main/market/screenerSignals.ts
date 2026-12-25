import { plotSeries, scriptBars, type RunOk } from '../strategy/ruleSignals'
import type { ScriptFilter } from '../../shared/screener'
import type { Candle } from '../../shared/types'

// A 'script' filter of the screener on the output of the script: the signals are those of the strategy rules
// (strategy/ruleSignals.ts), looked for on the last bars. value: the line's last value, or for a line that only exists
// while a signal lasts (op 'value'), how far it is from the close in %.
export function scriptMatches(
  f: ScriptFilter,
  res: RunOk,
  candles: Candle[]
): { ok: boolean; value: number | null } {
  const ok = scriptBars(f, res, candles).slice(-f.lookback).includes(true)
  const last = plotSeries(res, f.plot, candles)?.at(-1) ?? null
  const close = candles[candles.length - 1].close
  if (f.op !== 'value' && f.op !== 'noValue') return { ok, value: last }
  return { ok, value: last !== null && close ? ((last - close) / close) * 100 : null }
}
