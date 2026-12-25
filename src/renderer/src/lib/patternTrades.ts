import { useSyncExternalStore } from 'react'
import type { PatternTrade } from '../../../shared/patternsBacktest'

// Trades of the Patterns backtest shown on the charts ("Show on chart" of the panel). The panel publishes the ones
// counted in the figures it shows, by timeframe; a chart takes them only when it shows the symbol and one of the
// timeframes of that run. Never saved: they go when the option, the tab, the run or the panel does.

export interface ChartTrade extends PatternTrade {
  name: string // pattern, as in the table
}
export interface PatternTradesRun {
  providerId: string
  symbol: string
  byTimeframe: Partial<Record<string, ChartTrade[]>>
}

export const NO_TRADES: ChartTrade[] = []
let current: PatternTradesRun | null = null
const listeners = new Set<() => void>()

export function setPatternTrades(run: PatternTradesRun | null): void {
  if (run === current) return
  current = run
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const usePatternTrades = (
  providerId: string,
  symbol: string,
  timeframe: string
): ChartTrade[] =>
  useSyncExternalStore(subscribe, () =>
    current?.providerId === providerId && current.symbol === symbol
      ? (current.byTimeframe[timeframe] ?? NO_TRADES)
      : NO_TRADES
  )
