import { app } from 'electron'
import { availableParallelism } from 'node:os'
import { HEAP_MB, startSandbox, type Sandbox } from './sandbox'
import { firstRunAnswer, isHeld } from './scriptHolds'
import { firstCandleTime, packCandles } from '../../shared/candlePack'
import type { IndicatorRunRequest, IndicatorRunResponse } from '../../shared/indicators'
import {
  seriesIn,
  seriesProblem,
  type ScriptSeries,
  type SeriesRef
} from '../../shared/scriptSeries'
import type { Candle } from '../../shared/types'
import type { StrategyRunRequest, StrategyRunResponse } from '../../shared/strategy'

// Scripts run in isolated processes (sandbox.ts), called workers here: every run of a script, whoever asks for it
// (chart, strategy tester, optimization, screener, alerts, paper trading, agents), goes through this file.

const TIMEOUT_MS = 30_000 // a script that never ends is stopped
const STRATEGY_TIMEOUT_MS = 120_000 // a backtest walks every bar with the broker emulator: it is slower
const LONG_RUN_BARS = 10_000 // the scripts of a rule strategy, over the whole period of a backtest: as long as it
// Several workers instead of one: a chart with four indicators, or a grid of four charts, used to wait for one
// script to finish before starting the next. Pine scripts with pivots and divergences take a second or two each,
// which is exactly how a change of symbol came to feel frozen. The charts use up to KEEP_WORKERS: each worker holds
// the engine, live sessions and a heap that grows before it is collected, and eight of them for a chart's indicators
// took gigabytes for nothing (v3.97). Batch work (an optimization grid, a screener scan) may go up to one per core
// but one (the main process and the window need theirs), 8 at most; a new worker starts only when all are busy and
// the memory allows it: past the free memory, Windows / macOS / Linux would not refuse, they would swap to disk.
const MAX_WORKERS = Math.max(2, Math.min(8, availableParallelism() - 1))
const MIN_WORKERS = 2 // always allowed, whatever the free memory
const KEEP_WORKERS = 4 // the charts' share; the ones past it stop after a minute without work (a batch is over)
const WORKER_MEMORY_MB = 300 // what a busy worker takes, roughly: the engine, the candles, the script's series
const FREE_MEMORY_KEPT_MB = 1024 // left to the system and the other apps
const IDLE_STOP_MS = 60_000
// The charts' workers past MIN_WORKERS stop too after a longer time without any job (no Live chart: each Live cycle
// gives them work), live sessions included: a session asked again starts in another worker, as after a crash. Each
// one gives back ~65 MB.
const IDLE_CHART_STOP_MS = 5 * 60_000
// A run nobody waits for any more (the chart shows another series, other settings) cannot be interrupted: past this
// time, when it keeps others waiting, its worker is replaced. Below, waiting is shorter than starting an engine.
const OBSOLETE_STOP_MS = 1500

type AnyResponse = IndicatorRunResponse | StrategyRunResponse

interface Job {
  id: number
  payload: object
  timeoutMs: number
  timeoutError: string
  session?: string
  wide: boolean
  waited: boolean
}

interface Pending {
  resolve: (res: AnyResponse) => void
  timer?: NodeJS.Timeout // from the moment a worker has it: waiting for its turn does not count
}

interface Slot {
  w: Sandbox
  jobs: Set<number> // what this worker is working on, to share the load and to report an error to the right caller
  main?: { id: number; since: number } // the whole run it is on: one at a time (Live steps, mostly idle, go along)
  idle?: NodeJS.Timeout // stops an extra worker that has had nothing to do for a while
}

let nextId = 1
const pending = new Map<number, Pending>()
const pool: Slot[] = []
const sessionSlot = new Map<string, Slot>() // a live session keeps its state in one worker: it always goes there
const lastJob = new Map<string, number>() // last run asked for each session, until its answer
const obsolete = new Set<number>() // runs on a worker whose answer nobody waits for
const queue: Job[] = [] // whole runs waiting for a worker: here, so that they take the first one free
let wake: NodeJS.Timeout | undefined

function settle(id: number, res: AnyResponse): void {
  const p = pending.get(id)
  if (!p) return
  clearTimeout(p.timer)
  pending.delete(id)
  obsolete.delete(id)
  p.resolve(res)
}

// No new work for this worker
function retire(slot: Slot): void {
  const index = pool.indexOf(slot)
  if (index >= 0) pool.splice(index, 1)
  for (const [key, s] of sessionSlot) if (s === slot) sessionSlot.delete(key)
  clearTimeout(slot.idle)
}

function drop(slot: Slot, error: string): void {
  retire(slot)
  for (const id of [...slot.jobs]) {
    slot.jobs.delete(id)
    settle(id, { ok: false, error })
  }
  pump()
}

// Workers past KEEP_WORKERS, without a job or a live session, stop after a while; the charts' workers past
// MIN_WORKERS after a longer while without a job
function idleLater(slot: Slot): void {
  clearTimeout(slot.idle)
  const index = pool.indexOf(slot)
  if (index < MIN_WORKERS || slot.jobs.size > 0) return
  slot.idle = setTimeout(
    () => {
      const at = pool.indexOf(slot)
      if (slot.jobs.size > 0 || at < MIN_WORKERS) return
      if (at >= KEEP_WORKERS && [...sessionSlot.values()].includes(slot)) return
      drop(slot, 'The indicator worker stopped')
      slot.w.kill()
    },
    index < KEEP_WORKERS ? IDLE_CHART_STOP_MS : IDLE_STOP_MS
  )
}

function spawn(): Slot {
  const jobs = new Set<number>()
  const w = startSandbox(
    (message) => {
      const m = message as { id: number; res: AnyResponse; spoiled?: boolean }
      if (!jobs.delete(m?.id)) return // an answer to nothing asked of this worker
      if (m.spoiled) retire(slot) // the script changed the language for the next ones (scriptHost.ts)
      if (slot.main?.id === m.id) slot.main = undefined
      settle(m.id, m.res)
      pump()
      if (jobs.size > 0) return
      if (pool.includes(slot)) idleLater(slot)
      else slot.w.kill()
    },
    (reason) =>
      drop(
        slot,
        reason === 'memory'
          ? `The script used more than ${HEAP_MB} MB of memory and was stopped`
          : 'The indicator worker stopped'
      )
  )
  const slot: Slot = { w, jobs }
  return slot
}
let quitting = false
app.once('will-quit', () => {
  quitting = true
  pool.forEach((slot) => slot.w.kill())
})

// Memory the system can give at once. macOS and Linux fill the free one with files they drop when it is asked for:
// counted as taken, a Mac would always seem full.
const freeMB = (): number => {
  // available: Linux; fileBacked, purgeable: macOS
  const m: Partial<Electron.SystemMemoryInfo> = process.getSystemMemoryInfo()
  return (m.available ?? (m.free ?? 0) + (m.fileBacked ?? 0) + (m.purgeable ?? 0)) / 1024
}
const memoryForOneMore = (): boolean => freeMB() - WORKER_MEMORY_MB >= FREE_MEMORY_KEPT_MB

// The least busy worker without a whole run (of the charts' share, unless `wide`); a new one when they are all busy,
// the pool not full and the memory sufficient; none when the run has to wait
function pick(wide: boolean): Slot | undefined {
  const limit = wide ? MAX_WORKERS : Math.min(KEEP_WORKERS, MAX_WORKERS)
  const best = pool
    .slice(0, limit)
    .filter((slot) => !slot.main)
    .reduce<Slot | undefined>(
      (b, slot) => (!b || slot.jobs.size < b.jobs.size ? slot : b),
      undefined
    )
  const grow = pool.length < MIN_WORKERS || (pool.length < limit && memoryForOneMore())
  if (best && (best.jobs.size === 0 || !grow)) {
    clearTimeout(best.idle)
    return best
  }
  if (!grow) return undefined
  const slot = spawn()
  pool.push(slot)
  return slot
}

// How many runs can go at once (an optimization runs that many cells together): the workers there could be now
export const workerCapacity = (): number => {
  const room = Math.floor((freeMB() - FREE_MEMORY_KEPT_MB) / WORKER_MEMORY_MB)
  return Math.max(MIN_WORKERS, Math.min(MAX_WORKERS, pool.length + Math.max(0, room)))
}

// The worker of a whole run: the one of its session when it is free (it keeps the engine's work on that script)
function slotFor({ session, wide }: Job): Slot | undefined {
  const known = session ? sessionSlot.get(session) : undefined
  const slot = known && pool.includes(known) && known.jobs.size === 0 ? known : pick(wide)
  if (!session || !slot || slot === known) return slot
  if (known && pool.includes(known)) known.w.post({ release: [session] })
  sessionSlot.set(session, slot)
  return slot
}

function start(job: Job, slot: Slot, whole: boolean): void {
  const p = pending.get(job.id)
  if (!p) return
  clearTimeout(slot.idle)
  const late = (): void => {
    // a Live step behind a long backtest of the same worker: that run has its own limit
    if (slot.main && slot.main.id !== job.id) {
      p.timer = setTimeout(late, job.timeoutMs)
      return
    }
    drop(slot, job.timeoutError) // this worker is stuck: it is dropped and a fresh one starts at the next request
    slot.w.kill()
  }
  p.timer = setTimeout(late, job.timeoutMs)
  slot.jobs.add(job.id)
  if (whole) slot.main = { id: job.id, since: Date.now() }
  slot.w.post({ id: job.id, ...job.payload })
}

// Gives the runs that wait to the workers that are free: those the person waits for first, batch work last
const rank = (job: Job): number => (job.waited ? 0 : job.wide ? 2 : 1)
function pump(): void {
  if (quitting) return
  for (const job of queue.toSorted((a, b) => rank(a) - rank(b) || a.id - b.id)) {
    const slot = slotFor(job)
    if (!slot) continue
    queue.splice(queue.indexOf(job), 1)
    start(job, slot, true)
  }
  clearTimeout(wake)
  if (queue.length === 0) return
  // The workers that only have obsolete runs
  const stuck = pool.filter((slot) => slot.main && [...slot.jobs].every((id) => obsolete.has(id)))
  const ages = stuck.map((slot) => Date.now() - (slot.main?.since ?? 0))
  const late = stuck.find((_, i) => ages[i] >= OBSOLETE_STOP_MS)
  if (late) {
    late.w.kill()
    drop(late, OBSOLETE)
  } else if (stuck.length > 0) wake = setTimeout(pump, OBSOLETE_STOP_MS - Math.max(...ages))
}

const OBSOLETE = 'Replaced by a newer run'
// The earlier runs of a session have no use any more: not started when they still wait
function forget(session: string): void {
  for (const job of queue.filter((j) => j.session === session)) {
    queue.splice(queue.indexOf(job), 1)
    settle(job.id, { ok: false, error: OBSOLETE })
  }
  const last = lastJob.get(session)
  if (last !== undefined && pending.has(last)) obsolete.add(last)
}

function send(
  payload: object,
  timeoutMs: number,
  timeoutError: string,
  session?: string,
  wide = false,
  waited = false
): Promise<AnyResponse> {
  return new Promise((resolve) => {
    const job: Job = { id: nextId++, payload, timeoutMs, timeoutError, session, wide, waited }
    const answered = (res: AnyResponse): void => {
      if (session && lastJob.get(session) === job.id) lastJob.delete(session)
      resolve(res)
    }
    pending.set(job.id, { resolve: answered })
    const known = session ? sessionSlot.get(session) : undefined
    if (session && waited) forget(session)
    if (session) lastJob.set(session, job.id)
    // a Live step goes where the state of its session is
    if (known && !waited && pool.includes(known)) return start(job, known, false)
    queue.push(job)
    pump()
  })
}

const packed = <T extends { candles: Candle[] }>(req: T): T & { packed: Float64Array } => ({
  ...req,
  packed: packCandles(req.candles),
  candles: []
})

// The daily series of other symbols a script names (shared/scriptSeries.ts), read here so that every run has them: chart,
// backtest, optimization, screener, alerts
type SeriesReader = (
  ref: SeriesRef,
  from: number
) => Promise<{ ok: true; candles: Candle[] } | { ok: false; error: string }>
const WARM_UP_SEC = 800 * 86_400 // history given before the first bar of the chart, for the averages of the series
const SERIES_KEPT_MS = 5 * 60_000 // a grid of backtests, or a Live chart, reads them once
const MAX_SERIES_KEPT = 60
let readSeries: SeriesReader | null = null
const seriesKept = new Map<string, { at: number; value: Promise<ScriptSeries> }>()
export const setSeriesReader = (read: SeriesReader): void => {
  readSeries = read
}
async function loadSeries(ref: SeriesRef, from: number): Promise<ScriptSeries> {
  const { name, lateDays } = ref
  const res = await readSeries?.(ref, from)
  if (!res?.ok) return { name, lateDays, error: res?.error ?? 'the storage is not available' }
  return { name, lateDays, packed: packCandles(res.candles.filter((c) => c.time >= from)) }
}
function seriesOf(ref: SeriesRef, from: number): Promise<ScriptSeries> {
  const key = `${ref.name}|${from}`
  const hit = seriesKept.get(key)
  if (hit && Date.now() - hit.at < SERIES_KEPT_MS) return hit.value
  const value = loadSeries(ref, from).then((res) => {
    if ('error' in res) seriesKept.delete(key) // asked again at the next run
    return res
  })
  seriesKept.delete(key)
  seriesKept.set(key, { at: Date.now(), value })
  if (seriesKept.size > MAX_SERIES_KEPT) seriesKept.delete([...seriesKept.keys()][0])
  return value
}
type Run = Pick<IndicatorRunRequest, 'code' | 'inputs' | 'candles' | 'packed'>
async function withSeries<T extends Run>(
  req: T,
  run: (req: T) => Promise<AnyResponse>
): Promise<AnyResponse> {
  const refs = seriesIn(req.code, req.inputs)
  if (refs.length === 0) return run(req)
  const from = (firstCandleTime(req) ?? 0) - WARM_UP_SEC
  const found = await Promise.all(
    refs.map(async (ref): Promise<[string, ScriptSeries]> => {
      const error = seriesProblem(ref, refs)
      const { id, name, lateDays } = ref
      return [id, error ? { name, lateDays, error } : await seriesOf(ref, from)]
    })
  )
  return run({ ...req, series: Object.fromEntries(found) })
}

// A script an agent wrote runs only once the person said yes (main/indicators/scriptHolds.ts)
const NOT_CONFIRMED =
  'This script was written by an agent and its first run was not confirmed: the app asks again after a restart'
async function afterYes<T>(
  code: string,
  run: () => Promise<T>
): Promise<T | { ok: false; error: string }> {
  const answer = firstRunAnswer(code)
  if (answer && !(await answer)) return { ok: false, error: NOT_CONFIRMED }
  return run()
}

// `wide`: batch work (optimization, screener scan), which may use the whole pool; charts keep to their share
export function runIndicator(
  req: IndicatorRunRequest,
  wide = false
): Promise<IndicatorRunResponse> {
  const hasCandles = Array.isArray(req?.candles) || req?.packed instanceof Float64Array
  if (typeof req?.code !== 'string' || req.code.length > 200_000 || !hasCandles) {
    return Promise.resolve({ ok: false, error: 'Invalid indicator request' })
  }
  // in advance, for a hidden indicator: it waits for nothing and makes nobody wait
  if (
    req.background === true &&
    (isHeld(req.code) || queue.length > 0 || !pool.some((slot) => slot.jobs.size === 0))
  )
    return Promise.resolve({ ok: false, error: 'Busy', later: true })
  const session = typeof req.session === 'string' ? req.session : undefined
  return afterYes(
    req.code,
    () =>
      withSeries(req, (r) =>
        send(
          // a list of candles is copied object by object at each step, a typed array in one block
          { req: Array.isArray(r.candles) && !r.packed ? packed(r) : r },
          (r.candles?.length ?? 0) > LONG_RUN_BARS ? STRATEGY_TIMEOUT_MS : TIMEOUT_MS,
          'The indicator took too long and was stopped',
          session,
          wide,
          r.waited === true
        )
      ) as Promise<IndicatorRunResponse>
  )
}

// The chart no longer needs these live sessions (indicator removed, chart closed)
export function releaseIndicatorSessions(keys: string[]): void {
  if (!Array.isArray(keys)) return
  const bySlot = new Map<Slot, string[]>()
  for (const key of keys) {
    if (typeof key !== 'string') continue
    forget(key)
    const slot = sessionSlot.get(key)
    if (!slot) continue
    sessionSlot.delete(key)
    bySlot.set(slot, [...(bySlot.get(slot) ?? []), key])
  }
  for (const [slot, list] of bySlot)
    if (pool.includes(slot)) {
      slot.w.post({ release: list })
      idleLater(slot)
    }
}

export function runStrategy(req: StrategyRunRequest, wide = false): Promise<StrategyRunResponse> {
  if (typeof req?.code !== 'string' || req.code.length > 200_000 || !Array.isArray(req.candles)) {
    return Promise.resolve({ ok: false, error: 'Invalid strategy request' })
  }
  return afterYes(
    req.code,
    () =>
      withSeries(req, (r) =>
        send(
          { strategyReq: packed(r) },
          STRATEGY_TIMEOUT_MS,
          'The backtest took too long and was stopped',
          undefined,
          wide
        )
      ) as Promise<StrategyRunResponse>
  )
}
