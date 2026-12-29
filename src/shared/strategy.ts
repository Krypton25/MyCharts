import type { Candle, Timeframe } from './types'
import type { InputValue } from './indicators'
import { minTickOf } from './mintick'
import { sanitizeRuleSet, type RuleSet } from './ruleStrategy'
import type { ScriptSeries } from './scriptSeries'
import type { WorstExcursion } from './strategyStats'

// Backtest of a Pine strategy() script. PineTS runs the script with its own broker emulator, so the orders,
// the position and the figures below come from the engine, not from a simulation of our own.

export interface StrategySettings {
  initialCapital: number
  qtyPercent: number // share of the equity put in each order (percent_of_equity)
  commissionPct: number // per order, in percent of its value
  slippageTicks: number // in ticks of the symbol, as Pine counts them
  fromDate: string // first day of the backtest, YYYY-MM-DD; '' = the whole history the source gives
  toDate: string // last day, YYYY-MM-DD; '' = up to the latest bar
}

// Bars a backtest may load at most when it reaches back in time (pages of history fetched one after the other)
export const MAX_BACKTEST_BARS = 50_000

// The whole equity: an entry is sized at the open it fills at, so it always fits (a short this large is warned about)
export const DEFAULT_STRATEGY_SETTINGS: StrategySettings = {
  initialCapital: 10000,
  qtyPercent: 100,
  commissionPct: 0.05,
  slippageTicks: 0,
  fromDate: '',
  toDate: ''
}

// signal: an exit order without a name; reverse: an entry of the other side; margin: a margin call
export type ExitKind = 'signal' | 'reverse' | 'margin'

export interface StrategyTrade {
  dir: 'long' | 'short'
  entryTime: number // seconds
  entryPrice: number
  exitTime: number | null // null while the trade is still open
  exitPrice: number | null
  size: number
  profit: number | null
  fees: number // commissions paid so far: entry and exit, or entry only while open
  entryId: string
  sizeShare?: number // share of the order size it was given (size by volatility of a trade plan), absent = whole
  exitId?: string // name of the exit: the trade plan's (TP 1, Stop...) or the one the script gave its exit order
  exitKind?: ExitKind // what closed it, when the engine tells and no name was given
}

export interface StrategyReport {
  initialCapital: number
  equityFinal: number
  netProfit: number
  netProfitPct: number
  grossProfit: number
  grossLoss: number
  maxDrawdown: number
  maxDrawdownPct: number
  winTrades: number
  lossTrades: number
  winRate: number | null
  profitFactor: number | null
  sharpe: number | null
  sortino: number | null
  cagr: number | null
  buyHoldPct: number | null
  openProfit: number
  positionSize: number
  skippedEntries: number // entries the broker dropped at the fill: no cash left for them
  skippedAt: number[] // time of the bar of each one, oldest first
  trades: StrategyTrade[]
  equity: { t: number; v: number }[] // equity after each closed trade
  hold?: { t: number; v: number }[] // value of a buy & hold of the same capital (buyHoldCurve)
  holdUnits?: number // units it bought: its value at any bar is the close times this
  worst?: WorstExcursion | null // furthest the price went against a trade (strategyStats.ts); null = never
  bars: number
  from: number
  to: number
  warnings: string[]
}

export interface StrategyRunRequest {
  code: string
  inputs?: Record<string, InputValue>
  candles: Candle[]
  packed?: Float64Array // set by the main process for the script process (shared/candlePack.ts), `candles` then empty
  timeframe?: string // Pine notation
  settings: StrategySettings
  feed?: { providerId: string; symbol: string } // whose clock the script reads
  extra?: Record<string, Candle[]> // request.security() on a lower timeframe: its candles, by Pine timeframe
  series?: Record<string, ScriptSeries> // on-chain series the script names, by id (shared/scriptSeries.ts)
}

export type StrategyRunResponse =
  { ok: true; report: StrategyReport } | { ok: false; error: string }

export interface StrategyChartRequest {
  providerId: string
  symbol: string
  timeframe: Timeframe
  code: string
  inputs?: Record<string, InputValue>
  settings: StrategySettings
  // Strategy built from rules (shared/ruleStrategy.ts) instead of Pine code: `code` is ignored, the main process
  // writes the strategy itself. `scripts`: code of the indicator scripts the conditions name, by script id.
  rules?: RuleSet
  scripts?: Record<string, string>
}

// A strategy saved in the profile: Pine code, or rules (code is then '')
export interface SavedStrategy {
  id: string
  name: string
  code: string
  rules?: RuleSet
}

// No limit on their number: only the room of a preference counts (2,000,000 characters, main/profiles/profileStore.ts)
const MAX_SAVED_CHARS = 1_900_000
export const strategiesFit = (list: SavedStrategy[]): boolean =>
  JSON.stringify(list).length <= MAX_SAVED_CHARS

export const EXAMPLE_STRATEGY = `//@version=6
strategy("SMA cross", overlay = true)

fast = ta.sma(close, input.int(10, "Fast"))
slow = ta.sma(close, input.int(30, "Slow"))

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")

plot(fast, "Fast", color = color.aqua)
plot(slow, "Slow", color = color.orange)
`

export function sanitizeStrategies(raw: unknown): SavedStrategy[] {
  if (!Array.isArray(raw)) return []
  const out: SavedStrategy[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null) continue
    const x = r as Record<string, unknown>
    if (typeof x.id !== 'string' || typeof x.name !== 'string' || typeof x.code !== 'string')
      continue
    out.push({
      id: x.id,
      name: x.name.slice(0, 60),
      code: x.code.slice(0, 200_000),
      ...(x.rules !== undefined ? { rules: sanitizeRuleSet(x.rules) } : {})
    })
  }
  return out
}

// Points kept of the buy & hold curve: more than the panel has pixels, few enough to travel for 50,000 bars
const MAX_HOLD_POINTS = 1000

type Costs = Pick<StrategySettings, 'commissionPct' | 'slippageTicks'>

// Buy & hold over the tested bars: the whole initial capital bought at the open of the first bar and never sold,
// valued at each close. Same costs as a position the strategy still holds: the commission and the slippage of the
// entry are paid, those of an exit are not. Growth of 1 at a price; null when the first one cannot be bought.
function holdGrowth(candles: Candle[], costs: Costs): ((price: number) => number) | null {
  const open = candles[0]?.open
  if (!(open > 0)) return null
  const entry = open + Math.round(costs.slippageTicks) * minTickOf(candles)
  const paid = entry * (1 + costs.commissionPct / 100)
  return (price) => price / paid
}

export function buyHoldCurve(
  candles: Candle[],
  capital: number,
  costs: Costs
): { t: number; v: number }[] {
  const growth = holdGrowth(candles, costs)
  if (!growth) return []
  const step = Math.max(1, Math.ceil(candles.length / MAX_HOLD_POINTS))
  const last = candles.length - 1
  return [
    { t: candles[0].time, v: capital },
    ...candles
      .filter((c, i) => i > 0 && (i % step === 0 || i === last) && Number.isFinite(c.close))
      .map((c) => ({ t: c.time, v: capital * growth(c.close) }))
  ]
}

// Result of that buy & hold in percent, or null when it cannot be computed
export function buyHoldResult(candles: Candle[], costs: Costs): number | null {
  const growth = holdGrowth(candles, costs)
  const end = candles.at(-1)?.close
  return growth && end !== undefined && Number.isFinite(end) ? (growth(end) - 1) * 100 : null
}

// What the strategy made up to the last bar, in percent of the capital: the closed trades and the position still open
export const totalReturnPct = (
  r: Pick<StrategyReport, 'initialCapital' | 'equityFinal'>
): number => (r.initialCapital > 0 ? (r.equityFinal / r.initialCapital - 1) * 100 : 0)

// Days of the tested period: `to` is the start of the last bar, the period also holds that bar
export const testedDays = ({
  from,
  to,
  bars
}: Pick<StrategyReport, 'from' | 'to' | 'bars'>): number =>
  bars > 1 ? (((to - from) / (bars - 1)) * bars) / 86400 : 0

// Yearly return that leads from the capital to its value at the last bar, open position included; null under a day
export function yearlyReturn(
  r: Pick<StrategyReport, 'initialCapital' | 'equityFinal' | 'from' | 'to' | 'bars'>
): number | null {
  const days = testedDays(r)
  if (days < 1 || !(r.initialCapital > 0)) return null
  const growth = Math.max(0, r.equityFinal / r.initialCapital)
  const pct = (growth ** (365 / days) - 1) * 100
  return Number.isFinite(pct) ? pct : null
}

// The engines count their buy & hold from the first fill of the strategy and their yearly return on the closed trades
// only. The report compares both over the same bars instead: from the first tested one to the value at the last one.
export const withBuyHold = (
  res: StrategyRunResponse,
  candles: Candle[],
  costs: Costs
): StrategyRunResponse =>
  res.ok
    ? {
        ok: true,
        report: {
          ...res.report,
          cagr: yearlyReturn(res.report),
          buyHoldPct: buyHoldResult(candles, costs),
          hold: buyHoldCurve(candles, res.report.initialCapital, costs),
          holdUnits: res.report.initialCapital * (holdGrowth(candles, costs)?.(1) ?? 0)
        }
      }
    : res

const dateOrEmpty = (v: unknown): string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) ? v : ''

// The period of a backtest in seconds (UTC days, the last one included); null ends are open
export function backtestRange(s: StrategySettings): { from: number | null; to: number | null } {
  return {
    from: s.fromDate ? Date.parse(s.fromDate) / 1000 : null,
    to: s.toDate ? Date.parse(s.toDate) / 1000 + 86400 : null
  }
}

export function sanitizeSettings(raw: unknown): StrategySettings {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const n = (v: unknown, d: number, min: number, max: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d
  return {
    initialCapital: n(x.initialCapital, DEFAULT_STRATEGY_SETTINGS.initialCapital, 1, 1e12),
    qtyPercent: n(x.qtyPercent, DEFAULT_STRATEGY_SETTINGS.qtyPercent, 1, 100),
    commissionPct: n(x.commissionPct, DEFAULT_STRATEGY_SETTINGS.commissionPct, 0, 5),
    slippageTicks: n(x.slippageTicks, DEFAULT_STRATEGY_SETTINGS.slippageTicks, 0, 100),
    fromDate: dateOrEmpty(x.fromDate),
    toDate: dateOrEmpty(x.toDate)
  }
}
