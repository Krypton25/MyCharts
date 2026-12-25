import { useSyncExternalStore } from 'react'
import { totalReturnPct, type StrategyReport } from '../../../shared/strategy'

// Where the backtest entered and left, so the chart can draw them under the bars.
// The panel publishes the trades of the symbol it ran on; a chart picks them up only when it shows that very
// symbol and timeframe, which is also why the key carries all three (and the profile the backtest belongs to).
// There is one backtest at a time, shared by every chart that shows its symbol and timeframe: its legend row
// (BacktestLegendRow), the button of the top bar (StrategyMarksButton) and "Show on chart" of the panel all read and set
// one choice, `view`. It outlives the panel, like an indicator, and the choice holds for the next runs.

export interface TradeMark {
  time: number
  kind: 'entry' | 'exit'
  dir: 'long' | 'short'
  text: string
  paper?: 'buy' | 'sell' // a paper trading order: drawn as an arrow at its own price, in the colour of its side
}

export const marksKey = (
  profileId: string | null,
  providerId: string,
  symbol: string,
  timeframe: string
): string => `${profileId ?? ''}|${providerId}|${symbol}|${timeframe}`

// hidden: eye of the legend row, the row stays. removed: its trash, or the button / the panel turned off: no row either.
export type MarksView = 'shown' | 'hidden' | 'removed'

// What the same capital became with the strategy and with a buy & hold: two lines over the price (useBacktestLines.ts)
export interface BacktestValue {
  from: number // tested bars, seconds
  to: number
  capital: number
  equity: { t: number; v: number }[] // after each closed trade
  equityFinal: number
  holdUnits: number
  strategyPct: number
  holdPct: number | null
}

export interface BacktestMarks {
  key: string
  name: string // of the strategy
  trades: number
  marks: TradeMark[]
  view: MarksView
  value: BacktestValue | null // null: no buy & hold to compare with
  valueView: MarksView // of the two lines: their own legend row, eye and trash
}

let current: BacktestMarks | null = null
let view: MarksView = 'shown'
let valueView: MarksView = 'shown'
const listeners = new Set<() => void>()
const EMPTY: TradeMark[] = []

function update(next: BacktestMarks | null): void {
  current = next
  listeners.forEach((l) => l())
}

export function setStrategyMarks(key: string, name: string, report: StrategyReport): void {
  const { trades } = report
  const marks: TradeMark[] = []
  for (const tr of trades) {
    const label = tr.dir === 'long' ? 'L' : 'S'
    marks.push({ time: tr.entryTime, kind: 'entry', dir: tr.dir, text: label })
    if (tr.exitTime !== null) {
      const profit =
        tr.profit === null ? '' : ` ${tr.profit >= 0 ? '+' : ''}${tr.profit.toFixed(2)}`
      marks.push({ time: tr.exitTime, kind: 'exit', dir: tr.dir, text: `${label}✕${profit}` })
    }
  }
  marks.sort((a, b) => a.time - b.time)
  const { from, to, initialCapital: capital, equity, equityFinal, holdUnits, buyHoldPct } = report
  const value = holdUnits
    ? {
        from,
        to,
        capital,
        equity,
        equityFinal,
        holdUnits,
        strategyPct: totalReturnPct(report),
        holdPct: buyHoldPct
      }
    : null
  update({ key, name, trades: trades.length, marks, view, value, valueView })
}

export const clearStrategyMarks = (): void => update(null)

export function setMarksView(next: MarksView): void {
  view = next
  update(current && { ...current, view })
}
export function setValueView(next: MarksView): void {
  valueView = next
  update(current && { ...current, valueView })
}
export const showStrategyMarks = (on: boolean): void => setMarksView(on ? 'shown' : 'removed')

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// The backtest of this chart, or null when the last one was run on another symbol or timeframe
export function useBacktest(key: string): BacktestMarks | null {
  return useSyncExternalStore(subscribe, () => (current?.key === key ? current : null))
}

// The choice itself, with or without a backtest (the panel)
export const useMarksView = (): MarksView => useSyncExternalStore(subscribe, () => view)

export const useValueView = (): MarksView => useSyncExternalStore(subscribe, () => valueView)

// What the chart draws of it
export const shownMarks = (backtest: BacktestMarks | null): TradeMark[] =>
  backtest?.view === 'shown' ? backtest.marks : EMPTY
