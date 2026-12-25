import type { Worker } from 'node:worker_threads'
import createWorker from './patternsWorker?nodeWorker'
import type { HbWorkerAnswer, HbWorkerJob } from './patternsWorker'
import type { Candle, CandlesRequest, CandlesResponse, Timeframe } from '../../shared/types'
import { isServed } from '../../shared/timeframes'
import {
  HB_BAR_CHOICES,
  HB_DEFAULT_BARS,
  HB_MIN_BARS,
  hbTimeframes,
  PATTERN_ENGINES,
  type PatternsBacktestProgress,
  type PatternsBacktestRequest,
  type PatternsBacktestResponse,
  type HbTfResult
} from '../../shared/patternsBacktest'

// Patterns backtest panel (main side): for each timeframe ticked, the latest bars through the normal candle path
// (cache, older pages, merged bars for 3m / 45m / 3h / 2D...), then the worker computes the results (harmonics or chart patterns). One run per
// window at a time; a new run or Stop ends the previous one.

const WORKER_HEAP_MB = 1024
const PAGE_LIMIT = 200 // older pages per timeframe at most (stops a source that keeps answering)

interface Run {
  id: number
  stopped: boolean
  worker: Worker | null
}
const runs = new Map<string, Run>() // by owner (window)
let nextRun = 1

export function stopPatternsBacktest(owner: string): void {
  const r = runs.get(owner)
  if (!r) return
  r.stopped = true
  void r.worker?.terminate()
  runs.delete(owner)
}

// The latest `maxBars` bars, older pages fetched until there are enough or the source has no more
async function loadBars(
  candlesFor: (req: CandlesRequest) => Promise<CandlesResponse>,
  feed: CandlesRequest,
  maxBars: number,
  run: Run
): Promise<{ ok: true; candles: Candle[] } | { ok: false; error: string }> {
  const res = await candlesFor(feed)
  if (!res.ok) return { ok: false, error: res.error }
  let candles = res.candles
  let more = res.hasMore !== false
  for (let i = 0; i < PAGE_LIMIT && more && candles.length > 0 && candles.length < maxBars; i++) {
    if (run.stopped) break
    const older = await candlesFor({ ...feed, before: candles[0].time })
    if (!older.ok || older.candles.length === 0) break
    const head = older.candles.filter((c) => c.time < candles[0].time)
    if (head.length === 0) break
    candles = [...head, ...candles]
    more = older.hasMore !== false
  }
  return { ok: true, candles: candles.slice(-maxBars) }
}

function compute(run: Run, job: Omit<HbWorkerJob, 'id'>): Promise<HbWorkerAnswer> {
  const w = (run.worker ??= createWorker({
    resourceLimits: { maxOldGenerationSizeMb: WORKER_HEAP_MB }
  }))
  const id = nextRun++
  return new Promise((resolve) => {
    const done = (a: HbWorkerAnswer): void => {
      w.off('message', onMessage)
      w.off('error', onError)
      w.off('exit', onExit)
      resolve(a)
    }
    const onMessage = (a: HbWorkerAnswer): void => {
      if (a.id === id) done(a)
    }
    const onError = (e: Error): void => {
      run.worker = null
      done({ id, ok: false, error: e.message })
    }
    const onExit = (): void => {
      run.worker = null
      done({ id, ok: false, error: 'Stopped' })
    }
    w.on('message', onMessage)
    w.on('error', onError)
    w.on('exit', onExit)
    w.postMessage({ ...job, id })
  })
}

export async function runPatternsBacktest(
  req: PatternsBacktestRequest,
  served: readonly Timeframe[] | null, // timeframes of the source, null when it is unknown
  candlesFor: (req: CandlesRequest) => Promise<CandlesResponse>,
  owner: string,
  progress: (p: PatternsBacktestProgress) => void
): Promise<PatternsBacktestResponse> {
  if (!served) return { ok: false, error: `Unknown provider: ${req.providerId}` }
  stopPatternsBacktest(owner)
  const run: Run = { id: nextRun++, stopped: false, worker: null }
  runs.set(owner, run)
  const tfs = hbTimeframes(Array.isArray(req.timeframes) ? req.timeframes : [])
  const maxBars = HB_BAR_CHOICES.find((b) => b === req.maxBars) ?? HB_DEFAULT_BARS
  const values = typeof req.values === 'object' && req.values !== null ? req.values : {}
  const results: HbTfResult[] = []
  const send = (timeframe: Timeframe, phase: PatternsBacktestProgress['phase']): void =>
    progress({ runId: run.id, timeframe, phase })
  tfs.forEach((tf) => send(tf, 'waiting'))
  try {
    for (const tf of tfs) {
      if (run.stopped) break
      const base = { timeframe: tf, bars: 0, from: null, fair: [], perfect: [], trades: [] }
      let result: HbTfResult
      if (!isServed(tf, served)) result = { ...base, status: 'unsupported' }
      else {
        send(tf, 'loading')
        const got = await loadBars(
          candlesFor,
          { providerId: req.providerId, symbol: req.symbol, timeframe: tf },
          maxBars,
          run
        )
        if (run.stopped) break
        if (!got.ok) result = { ...base, status: 'error', error: got.error }
        else {
          send(tf, 'computing')
          const a = await compute(run, {
            engine: PATTERN_ENGINES.find((e) => e === req.engine) ?? 'harmonics',
            candles: got.candles,
            values,
            axisLog: req.axisLog
          })
          if (run.stopped) break
          const bars = got.candles.length
          const from = got.candles[0]?.time ?? null
          result = a.ok
            ? {
                ...base,
                bars,
                from,
                status: bars < HB_MIN_BARS ? 'short' : 'ok',
                fair: a.fair,
                perfect: a.perfect,
                trades: a.trades
              }
            : { ...base, bars, from, status: 'error', error: a.error }
        }
      }
      results.push(result)
      progress({ runId: run.id, timeframe: tf, phase: 'done', result })
    }
  } finally {
    void run.worker?.terminate()
    if (runs.get(owner) === run) runs.delete(owner)
  }
  return { ok: true, runId: run.id, results, stopped: run.stopped }
}
