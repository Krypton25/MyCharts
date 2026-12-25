import { decimalsAt, tickDecimals } from './mintick'
import { testedDays } from './strategy'
import type {
  ExitKind,
  StrategyReport,
  StrategyRunResponse,
  StrategySettings,
  StrategyTrade
} from './strategy'
import { median } from './stats'
import type { Candle } from './types'

// Figures of the backtest report derived from its trades. Pure: the same for a Pine strategy and one built from rules.

const isClosed = (tr: StrategyTrade): boolean => tr.exitTime !== null

// The account after each closed trade
export function equityAfter(closed: StrategyTrade[], capital: number): { t: number; v: number }[] {
  let running = capital
  return closed
    .toSorted((a, b) => (a.exitTime ?? 0) - (b.exitTime ?? 0))
    .map((tr) => {
      running += tr.profit ?? 0
      return { t: tr.exitTime ?? 0, v: running }
    })
}

export interface DurationStats {
  median: number | null // seconds, closed trades only; null without any
  longest: number | null // seconds, a trade still open counted up to the last bar; null without trades
  longestOpen: boolean // the longest one is still open
  perDay: number | null // entries per calendar day of the tested period
}

export function durationStats(
  report: Pick<StrategyReport, 'trades' | 'from' | 'to' | 'bars'>
): DurationStats {
  const { trades, from, to, bars } = report
  const lasted = (tr: StrategyTrade): number => Math.max(0, (tr.exitTime ?? to) - tr.entryTime)
  const longest = trades.reduce<StrategyTrade | null>(
    (best, tr) => (best === null || lasted(tr) > lasted(best) ? tr : best),
    null
  )
  const closed = trades.filter(isClosed).map(lasted)
  const days = testedDays({ from, to, bars })
  return {
    median: closed.length > 0 ? median(closed) : null,
    longest: longest ? lasted(longest) : null,
    longestOpen: longest !== null && !isClosed(longest),
    perDay: days > 0 ? trades.length / days : null
  }
}

export interface WorstExcursion {
  pct: number // how far the price went against the trade, in % of its entry price (above 0)
  time: number // bar where it was the furthest, seconds
  dir: 'long' | 'short'
  entryTime: number
}

// The prices a bar goes through, in the order the brokers assume: open, nearer extreme, farther extreme, close
export const barPath = (k: Candle): number[] =>
  Math.abs(k.high - k.open) <= Math.abs(k.open - k.low)
    ? [k.open, k.high, k.low, k.close]
    : [k.open, k.low, k.high, k.close]

// Index of the first point at or beyond `level` on the way, -1 when the path never reaches it
const reachedAt = (path: number[], level: number): number =>
  path.findIndex(
    (p, i) => i > 0 && Math.min(path[i - 1], p) <= level && level <= Math.max(path[i - 1], p)
  )
// The prices met until `level` is reached, and those met from there on (the whole path when it never is)
const pathTo = (path: number[], level: number): number[] => {
  const at = reachedAt(path, level)
  return [...(at < 0 ? path : path.slice(0, at)), level]
}
const pathFrom = (path: number[], level: number): number[] => {
  const at = reachedAt(path, level)
  return [level, ...(at < 0 ? path : path.slice(at))]
}

// The furthest the price went against any trade while it was open, and when. The bars between the entry and the exit
// count whole; on the bar of the entry and on the one of the exit, only the part of the bar the trade was in.
export function worstExcursion(
  trades: StrategyTrade[],
  candles: Candle[],
  slippageTicks: number
): WorstExcursion | null {
  if (candles.length === 0) return null
  const indexOf = new Map(candles.map((k, i) => [k.time, i]))
  const last = candles.length - 1
  // a fill at the open differs from it by the slippage and the rounding to the price step
  const decimals = tickDecimals(candles)
  const near = (price: number): number =>
    Number(`1e-${decimalsAt(price, decimals)}`) * (Math.round(slippageTicks) + 0.501)
  let worst: WorstExcursion | null = null
  for (const tr of trades) {
    const from = indexOf.get(tr.entryTime)
    const to = tr.exitTime === null ? last : indexOf.get(tr.exitTime)
    if (from === undefined || to === undefined || !(tr.entryPrice > 0)) continue
    const sign = tr.dir === 'long' ? 1 : -1
    for (let i = from; i <= to; i++) {
      const k = candles[i]
      const isExit = i === to && tr.exitPrice !== null
      let against: number
      if (i === from || isExit) {
        const atOpen = (price: number): boolean => Math.abs(price - k.open) <= near(k.open)
        let path = barPath(k)
        if (i === from && !atOpen(tr.entryPrice)) path = pathFrom(path, tr.entryPrice)
        if (isExit && tr.exitPrice !== null)
          path = atOpen(tr.exitPrice) && i !== from ? [tr.exitPrice] : pathTo(path, tr.exitPrice)
        against = Math.max(...path.map((p) => sign * (tr.entryPrice - p)))
      } else against = sign * (tr.entryPrice - (sign === 1 ? k.low : k.high))
      const pct = (against / tr.entryPrice) * 100
      if (pct > (worst?.pct ?? 0))
        worst = { pct, time: k.time, dir: tr.dir, entryTime: tr.entryTime }
    }
  }
  return worst
}

// Added to the report by the main process, which holds the candles
export const withWorstExcursion = (
  res: StrategyRunResponse,
  candles: Candle[],
  settings: StrategySettings
): StrategyRunResponse =>
  res.ok
    ? {
        ok: true,
        report: {
          ...res.report,
          worst: worstExcursion(res.report.trades, candles, settings.slippageTicks)
        }
      }
    : res

export interface TradeGroup {
  trades: number
  winRate: number | null // % of the trades that made or lost something
  profit: number // fees included
}
export interface ExitGroup extends TradeGroup {
  id?: string // name of the exit
  kind: ExitKind | 'named' | 'unknown' | 'others' | 'open'
}

const groupOf = (trades: StrategyTrade[]): TradeGroup => {
  const profits = trades.map((tr) => tr.profit ?? 0)
  const wins = profits.filter((p) => p > 0).length
  const losses = profits.filter((p) => p < 0).length
  return {
    trades: trades.length,
    winRate: wins + losses > 0 ? (wins / (wins + losses)) * 100 : null,
    profit: profits.reduce((s, p) => s + p, 0)
  }
}

export const sideStats = (trades: StrategyTrade[]): Record<StrategyTrade['dir'], TradeGroup> => {
  const closed = trades.filter(isClosed)
  return {
    long: groupOf(closed.filter((tr) => tr.dir === 'long')),
    short: groupOf(closed.filter((tr) => tr.dir === 'short'))
  }
}

// A script may write a new comment for every exit: the rarest ones share a row
const MAX_EXIT_GROUPS = 8

// Closed trades by what closed them, the most frequent first, then those still open at the last bar (their profit is
// the open one). Only what the engine told: an exit without name nor kind stays "unknown".
export function exitStats(report: Pick<StrategyReport, 'trades' | 'openProfit'>): ExitGroup[] {
  const groups = new Map<string, { head: Pick<ExitGroup, 'id' | 'kind'>; list: StrategyTrade[] }>()
  for (const tr of report.trades.filter(isClosed)) {
    const head = tr.exitId
      ? { id: tr.exitId, kind: 'named' as const }
      : { kind: tr.exitKind ?? ('unknown' as const) }
    const key = `${head.kind}|${tr.exitId ?? ''}`
    const group = groups.get(key)
    if (group) group.list.push(tr)
    else groups.set(key, { head, list: [tr] })
  }
  const sorted = [...groups.values()].sort((a, b) => b.list.length - a.list.length)
  const shown = sorted.length > MAX_EXIT_GROUPS ? sorted.slice(0, MAX_EXIT_GROUPS - 1) : sorted
  const rest = sorted.slice(shown.length).flatMap((x) => x.list)
  const open = report.trades.filter((tr) => !isClosed(tr))
  return [
    ...shown.map(({ head, list }) => ({ ...head, ...groupOf(list) })),
    ...(rest.length > 0 ? [{ kind: 'others' as const, ...groupOf(rest) }] : []),
    ...(open.length > 0
      ? [{ kind: 'open' as const, trades: open.length, winRate: null, profit: report.openProfit }]
      : [])
  ]
}

export interface FeeStats {
  total: number
  share: number | null // % of the result before commissions; null when that result is not a gain
}

// Commissions against what the strategy made before paying them (net profit + commissions: closed trades, plus the
// entry of those still open, which the net profit already counts)
export function feeStats(report: Pick<StrategyReport, 'trades' | 'netProfit'>): FeeStats {
  const total = report.trades.reduce((s, tr) => s + tr.fees, 0)
  const before = report.netProfit + total
  // a rounding residue is not a gain
  return { total, share: before > Math.max(1e-6, total * 1e-9) ? (total / before) * 100 : null }
}
