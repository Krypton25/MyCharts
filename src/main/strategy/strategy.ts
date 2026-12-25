import type { StrategySettings } from '../../shared/strategy'
import { callsOf } from '../../shared/scriptCalls'
import { runsAsCode } from '../../shared/scriptLanguage'

// The settings of the panel (capital, order size, commission, slippage) are written into the strategy()
// declaration of the script, so the engine applies them itself. What the script already says is replaced.

export class NotAStrategyError extends Error {}

export function applyStrategySettings(code: string, s: StrategySettings): string {
  const call = callsOf(code, /(?<![\w.])strategy\s*\(/g)[0]
  if (!call)
    throw new NotAStrategyError(
      'This script has no strategy(...) declaration, or it is not closed: nothing to backtest.'
    )
  const { open, close } = call
  const args = call.args.map((a) => a.text)
  const forced: Record<string, string> = {
    initial_capital: String(s.initialCapital),
    default_qty_type: 'strategy.percent_of_equity',
    default_qty_value: String(s.qtyPercent),
    commission_type: 'strategy.commission.percent',
    commission_value: String(s.commissionPct),
    slippage: String(Math.round(s.slippageTicks)),
    calc_on_every_tick: 'false'
  }
  // JavaScript / TypeScript: strategy('Name', { overlay: true }), the last key given wins
  if (runsAsCode(code)) {
    const keys = Object.entries(forced)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ')
    const last = args.at(-1)?.trimEnd() ?? ''
    const options = /^\s*\{[\s\S]*\}$/.test(last)
    const given = options ? last.slice(0, -1).trimEnd() : ''
    const comma = !options || /[{,]$/.test(given) ? '' : ','
    const merged = options ? `${given}${comma} ${keys} }` : ` { ${keys} }`
    const head = options ? args.slice(0, -1) : args
    return code.slice(0, open + 1) + [...head, merged].join(',') + code.slice(close)
  }
  const kept = args.filter((a) => {
    const eq = /^\s*([A-Za-z_]\w*)\s*=(?!=)/.exec(a)
    return !eq || forced[eq[1]] === undefined
  })
  const rebuilt = [
    ...kept.map((a) => a.trim()),
    ...Object.entries(forced).map(([k, v]) => `${k} = ${v}`)
  ].join(', ')
  return code.slice(0, open + 1) + rebuilt + code.slice(close)
}
