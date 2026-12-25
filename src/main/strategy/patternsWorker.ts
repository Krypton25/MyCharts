import { parentPort } from 'node:worker_threads'
import type { Candle } from '../../shared/types'
import type { InputValue } from '../../shared/indicators'
import type { PatternEngine, PatternTrade, ResultRow } from '../../shared/patternsBacktest'
import { harmonicBacktest } from '../../shared/autodraw/harmonicSetup'
import { CHART_PATTERNS, chartPatternTrades } from '../../shared/autodraw/chartPatterns'
import { CANDLE_PATTERNS, followedCandles } from '../../shared/autodraw/candleBacktest'
import { followedGaps, GAP_ROWS } from '../../shared/autodraw/gapBacktest'
import { FIB_ROWS, followedFibs } from '../../shared/autodraw/fibBacktest'
import { DIVERGENCE_ROWS, followedDivergences } from '../../shared/autodraw/divergenceBacktest'
import { followedResults, type FollowedTrade } from '../../shared/autodraw/tradeStats'
import { tabSettingsOf } from '../../shared/backtestSettings'
import { errorText } from '../../shared/values'

// Worker of the Patterns backtest panel: one timeframe per message, the engine of the tab. Harmonics: the
// engine of the chart's Results table; the others: their trades (shared/autodraw/tradeStats.ts). Kept off the main process so a long history never stalls the
// window's requests.

export interface HbWorkerJob {
  id: number
  engine: PatternEngine
  candles: Candle[]
  values: Record<string, InputValue>
  axisLog: boolean | null
}
// The rows of the two sections and the trades counted in them (marks on the chart)
export interface HbFigures {
  fair: ResultRow[]
  perfect: ResultRow[]
  trades: PatternTrade[]
}
export type HbWorkerAnswer =
  ({ id: number; ok: true } & HbFigures) | { id: number; ok: false; error: string }

const compute = (job: HbWorkerJob): HbFigures => {
  const one = (
    trades: FollowedTrade[],
    order: readonly { id: string; name: string }[]
  ): HbFigures => {
    const r = followedResults(job.candles, trades, order)
    return { fair: r.rows, perfect: [], trades: r.trades }
  }
  const v = tabSettingsOf(job.engine, job.values)
  // Chart patterns, Fibonacci: the scale of the settings, Auto = the chart's price axis
  const log = v.scale === 'Auto' ? job.axisLog !== false : v.scale === 'Log'
  switch (job.engine) {
    case 'harmonics': {
      const r = harmonicBacktest(job.candles, v, job.axisLog)
      return { fair: r.fair, perfect: r.perfect, trades: r.trades }
    }
    case 'chart':
      return one(chartPatternTrades(job.candles, log, v), CHART_PATTERNS)
    case 'candles':
      return one(followedCandles(job.candles, v), CANDLE_PATTERNS)
    case 'gaps': {
      const g = followedGaps(job.candles, v)
      const fill = one(g.fill, GAP_ROWS)
      const retest = one(g.retest, GAP_ROWS)
      const second = retest.trades.map((x) => ({ ...x, perfect: true as const }))
      return { fair: fill.fair, perfect: retest.fair, trades: [...fill.trades, ...second] }
    }
    case 'fib':
      return one(followedFibs(job.candles, log, v), FIB_ROWS)
    case 'divergence':
      return one(followedDivergences(job.candles, v), DIVERGENCE_ROWS)
  }
}

parentPort?.on('message', (job: HbWorkerJob) => {
  let answer: HbWorkerAnswer
  try {
    answer = { id: job.id, ok: true, ...compute(job) }
  } catch (e) {
    answer = { id: job.id, ok: false, error: errorText(e) }
  }
  parentPort?.postMessage(answer)
})
