import type { Candle } from '../types'
import type { InputValue } from '../indicators'
import type { PatternTrade, Pnl, ResultRow } from '../patternsBacktest'

// Trades of the Patterns backtest tabs (chart patterns, candles, gaps, Fibonacci, divergences): an entry, a stop and
// three targets, followed bar by bar, then counted per pattern. Pure functions.

export interface SimpleTrade {
  id: string // pattern id: one row of the results
  up: boolean // long (true) or short
  entryBar: number
  entry: number
  stop: number
  targets: number[] // T1, T2, T3, nearest first
  // the stop counts on the entry bar too (a limit order filled inside the bar); otherwise everything starts on the
  // bar after the entry (an entry at the close)
  stopOnEntryBar?: boolean
}
export interface FollowedTrade extends SimpleTrade {
  hits: (number | null)[] // bar where each target was reached
  stopped: number | null
  done: boolean // over: stopped, every target reached, or out by an exit rule
  exit?: number // price of the parts closed by an exit rule (missing: at the stop)
  end?: number // bar that ended the trade
}

// Exits added to the stop and the targets, off by default (settings of the same keys in every tab)
export interface ExitRules {
  stopToEntry: boolean // the stop moves to the entry from the bar after the one that reached a first target
  maxHold: number // closed at the close of that many bars after the entry (0 = no limit)
}
export const STOP_TO_ENTRY = 'stopToEntry'
export const MAX_HOLD = 'maxHold'
export const exitRules = (v: Record<string, InputValue>): ExitRules => ({
  stopToEntry: v[STOP_TO_ENTRY] === true,
  maxHold: typeof v[MAX_HOLD] === 'number' ? v[MAX_HOLD] : 0
})

// Follows each trade to its stop or its last target; the stop first when one bar touches both. Dropped: trades whose
// stop is not on the losing side of the entry, or whose first target is already passed at the entry (a late entry: the
// target would count as reached although it closes at a loss).
export function followTrades(
  candles: Candle[],
  trades: SimpleTrade[],
  rules?: ExitRules
): FollowedTrade[] {
  return trades
    .filter((t) => {
      const side = t.up ? 1 : -1
      return side * (t.entry - t.stop) > 0 && t.targets.every((x) => side * (x - t.entry) > 0)
    })
    .map((t) => {
      const f: FollowedTrade = {
        ...t,
        hits: t.targets.map(() => null),
        stopped: null,
        done: false
      }
      if (t.stopOnEntryBar) {
        const c = candles[t.entryBar]
        if (c && (t.up ? c.low <= t.stop : c.high >= t.stop)) {
          f.stopped = t.entryBar
          f.end = t.entryBar
          f.done = true
        }
      }
      for (let j = t.entryBar + 1; j < candles.length && !f.done; j++) {
        const c = candles[j]
        const moved = rules?.stopToEntry === true && f.hits.some((h) => h !== null)
        const stop = moved ? t.entry : t.stop
        if (t.up ? c.low <= stop : c.high >= stop) {
          f.stopped = j
          f.end = j
          f.done = true
          if (moved) f.exit = t.entry
          break
        }
        t.targets.forEach((p, k) => {
          if (f.hits[k] === null && (t.up ? c.high >= p : c.low <= p)) f.hits[k] = j
        })
        f.done = f.hits.every((h) => h !== null)
        if (!f.done && rules && rules.maxHold > 0 && j - t.entryBar >= rules.maxHold) {
          f.exit = c.close
          f.done = true
        }
        if (f.done) f.end = j
      }
      return f
    })
}

// Theoretical result of one trade in R (1R = the distance from the entry to the stop, the amount risked), as an
// algorithm taking every trade would get it: the position split in equal parts, one per target; a part exits at its
// target when reached before the stop, else at `exit`: the stop (-1R for that part), or the price of the exit rule that
// closed the trade. null while the trade is still open. No fees, no slippage.
export function tradeR(
  up: boolean,
  entry: number,
  stop: number,
  targets: { price: number; hit: number | null }[],
  done: boolean,
  exit?: number
): number | null {
  const risk = Math.abs(entry - stop)
  if (!done || targets.length === 0 || !(risk > 0)) return null
  const at = (price: number): number => ((up ? 1 : -1) * (price - entry)) / risk
  // (a fill that gapped past the stop is a loss of 1R as well)
  const missed = exit === undefined ? -1 : at(exit)
  const parts = targets.map((t) => (t.hit !== null ? at(t.price) : missed))
  return parts.reduce((a, b) => a + b, 0) / parts.length
}

// Sum of the results of the closed trades
export const pnlOf = (results: (number | null)[]): Pnl => {
  const closed = results.filter((r): r is number => r !== null)
  return { r: closed.reduce((a, b) => a + b, 0), closed: closed.length }
}

const followedR = (t: FollowedTrade): number | null =>
  tradeR(
    t.up,
    t.entry,
    t.stop,
    t.targets.map((price, k) => ({ price, hit: t.hits[k] })),
    t.done,
    t.exit
  )

// A trade of the figures as the chart marks it
export function markedTrade(
  candles: Candle[],
  t: {
    id: string
    up: boolean
    entryBar: number
    entry: number
    stop: number
    targets: { n: number; price: number; hit: number | null }[]
    stopped: number | null
    exit?: number
    end?: number
    r: number | null
  }
): PatternTrade {
  const { end } = t
  const side = t.up ? 1 : -1
  const last = t.targets
    .filter((x) => x.hit === end)
    .reduce((a, x) => (side * (x.price - a) > 0 ? x.price : a), -side * Infinity)
  const [how, exit]: [PatternTrade['how'], number | null] =
    end === undefined
      ? [null, null]
      : t.stopped !== null
        ? t.exit === undefined
          ? ['stop', t.stop]
          : ['entry', t.exit]
        : t.exit !== undefined
          ? ['time', t.exit]
          : ['target', last]
  return {
    id: t.id,
    up: t.up,
    entryTime: candles[t.entryBar].time,
    entry: t.entry,
    stop: t.stop,
    hits: t.targets.flatMap((x) => (x.hit === null ? [] : [{ n: x.n, time: candles[x.hit].time }])),
    exitTime: end === undefined ? null : candles[end].time,
    exit,
    how,
    r: t.r
  }
}

// The figures of a list of trades and these same trades for the chart
export const followedResults = (
  candles: Candle[],
  trades: FollowedTrade[],
  order: readonly { id: string; name: string }[]
): { rows: ResultRow[]; trades: PatternTrade[] } => ({
  rows: tradeResults(trades, order),
  trades: trades.map((t) =>
    markedTrade(candles, {
      ...t,
      targets: t.targets.map((price, k) => ({ n: k + 1, price, hit: t.hits[k] })),
      r: followedR(t)
    })
  )
})

// Total row first, then one row per pattern found, in the order given
export function tradeResults(
  trades: FollowedTrade[],
  order: readonly { id: string; name: string }[]
): ResultRow[] {
  const row = (id: string, name: string, list: FollowedTrade[]): ResultRow => ({
    id,
    name,
    n: list.length,
    open: list.filter((t) => !t.done).length,
    targets: [0, 1, 2].map((k) =>
      list.reduce(
        (acc, t) => {
          const hit = t.hits[k] != null
          return {
            hit: acc.hit + (hit ? 1 : 0),
            decided: acc.decided + (hit || t.done ? 1 : 0)
          }
        },
        { hit: 0, decided: 0 }
      )
    ),
    pnl: pnlOf(list.map(followedR))
  })
  if (trades.length === 0) return []
  return [
    row('all', 'All', trades),
    ...order
      .filter((s) => trades.some((t) => t.id === s.id))
      .map((s) =>
        row(
          s.id,
          s.name,
          trades.filter((t) => t.id === s.id)
        )
      )
  ]
}
