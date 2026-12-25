import type { Candle } from '../../shared/types'
import {
  REQUEST_CALL,
  type IndicatorRunRequest,
  type IndicatorRunResponse
} from '../../shared/indicators'
import { makeDelta } from '../../shared/indicatorDelta'

// Live recalculation of the chart's indicators, one session per indicator of a chart.
// The first run computes every bar, as usual, through PineTS's live mode: it keeps the state of the script
// just before the last bar. When the next candles only touch the last bar or add bars after it, PineTS rolls
// back to that state and runs the new bars only (a few milliseconds instead of a whole run).
// Anything else starts again from scratch: older bars that changed (split, dividend, corrected or back-filled
// history), more history on the left, other code, inputs, timeframe or lower timeframes loaded, an error, or a
// long-lived session.

const MAX_SESSIONS = 16 // per worker: the oldest unused one is closed first
const MAX_SENT = 32 // last answers kept per worker, to send the next ones as changes only
const MAX_STEPS = 500 // live updates before a full run: bounds memory and any drift of the engine
// request.security() on another timeframe or symbol builds a secondary context. PineTS 0.13 is meant to move those
// forward at each live step (updateTail), but checked against whole runs (60 Live steps with a realtime last bar)
// their value stays frozen on the last bar, higher and lower timeframes alike. A call on the chart's own series
// ('' or the chart's timeframe, a call never reached: an "Other timeframe" box left unticked) builds none. So a
// script with request.security() streams like any other until it builds a secondary context; from then on (same
// code, inputs and timeframe) it runs in full. The other request.* functions, and gaps_on, always run in full.
const OTHER_REQUEST = /\brequest\.(?!security\s*\()\w+\s*\(|\bgaps_on\b/

interface PlotEntry {
  time?: unknown
}

export interface LiveContext {
  plots: Record<string, unknown>
  warnings?: unknown
  alerts?: unknown
}

// What the engine notes while it runs: the lower timeframes it asked for and did not get, and whether it built a
// secondary context (request.security on another timeframe or symbol)
export interface FeedNotes {
  asked: Set<string>
  secondary: boolean
  lowestSec: number // seconds of the shortest timeframe below the chart's the script read (Infinity: none)
  warnings: Set<string> // about the data the script was given
}

export const newNotes = (): FeedNotes => ({
  asked: new Set(),
  secondary: false,
  lowestSec: Infinity,
  warnings: new Set()
})

// What the engine reads: the latest candles in PineTS's format (read again at each step)
export interface SessionFeed {
  bars: () => object[]
  notes: FeedNotes
}

export interface SessionDeps {
  // Starts PineTS's live run
  start: (req: IndicatorRunRequest, feed: SessionFeed) => AsyncGenerator<LiveContext | null>
  pineBars: (candles: Candle[]) => object[]
  respond: (ctx: LiveContext, req: IndicatorRunRequest, notes?: FeedNotes) => IndicatorRunResponse
  runFull: (req: IndicatorRunRequest) => Promise<IndicatorRunResponse>
}

interface Session {
  sig: string
  candles: Candle[]
  bars: { current: object[] }
  notes: FeedNotes
  gen: AsyncGenerator<LiveContext | null>
  last: IndicatorRunResponse
  steps: number
}

const sameCandle = (a: Candle, b: Candle): boolean =>
  a.time === b.time &&
  a.open === b.open &&
  a.high === b.high &&
  a.low === b.low &&
  a.close === b.close &&
  a.volume === b.volume

// The new candles only change the last bar or add bars after it
function extendsHistory(old: Candle[], next: Candle[]): boolean {
  const n = old.length
  if (n === 0 || next.length < n || next[n - 1].time !== old[n - 1].time) return false
  for (let i = 0; i < n - 1; i++) if (!sameCandle(old[i], next[i])) return false
  return true
}

const sameCandles = (old: Candle[], next: Candle[]): boolean =>
  old.length === next.length && sameCandle(old[old.length - 1], next[next.length - 1])

const COMPACT_TAIL = 64 // entries looked at from the end of each plot (a step adds a few)

const timeOf = (e: PlotEntry): unknown => (e && typeof e === 'object' ? e.time : undefined)

// Keeps the latest entry for each time, in place of the first one
function dedupe(data: PlotEntry[]): PlotEntry[] {
  const at = new Map<unknown, number>()
  const out: PlotEntry[] = []
  for (const e of data) {
    const t = timeOf(e)
    if (typeof t !== 'number') {
      out.push(e)
      continue
    }
    const k = at.get(t)
    if (k === undefined) {
      at.set(t, out.length)
      out.push(e)
    } else out[k] = e
  }
  return out
}

// A bar run again adds a second entry for its time to every plot: only the latest one is kept, in place,
// so the engine's own arrays do not grow with every update. The head was compacted by the earlier steps: only the
// tail is looked at, unless one of its times is not after the head (many bars added at once: the whole plot).
function compact(plots: Record<string, unknown>): void {
  for (const raw of Object.values(plots)) {
    const p = raw as { data?: unknown } | null
    if (!p || !Array.isArray(p.data)) continue
    const data = p.data as PlotEntry[]
    const cut = data.length - COMPACT_TAIL
    const headLast = cut > 0 ? timeOf(data[cut - 1]) : undefined
    const tailAfterHead =
      typeof headLast === 'number' &&
      data.slice(cut).every((e) => {
        const t = timeOf(e)
        return typeof t !== 'number' || t > headLast
      })
    if (tailAfterHead) {
      const tail = dedupe(data.slice(cut))
      if (tail.length !== COMPACT_TAIL) p.data = data.slice(0, cut).concat(tail)
      continue
    }
    const out = dedupe(data)
    if (out.length !== data.length) p.data = out
  }
}

export const canStream = (req: IndicatorRunRequest): boolean =>
  !!req.timeframe &&
  !req.wantAlerts &&
  !(REQUEST_CALL.test(req.code) && OTHER_REQUEST.test(req.code))

export function createSessions(deps: SessionDeps): {
  run: (key: string, req: IndicatorRunRequest) => Promise<IndicatorRunResponse>
  release: (keys: string[]) => void
} {
  const sessions = new Map<string, Session>() // in order of use: the first one is the oldest
  const fullOnly = new Map<string, string>() // sessions whose script built a secondary context, with its signature
  const markFull = (key: string, sig: string): void => {
    fullOnly.delete(key)
    fullOnly.set(key, sig)
    while (fullOnly.size > MAX_SENT) fullOnly.delete(fullOnly.keys().next().value as string)
  }
  const queues = new Map<string, Promise<unknown>>() // one update at a time per session
  // Last whole answer of each session key, with its version: when the caller still holds it, the next answer only
  // carries the points that changed (shared/indicatorDelta.ts). Also for the scripts that always run in full.
  const sent = new Map<string, { version: number; res: IndicatorRunResponse }>()
  let seq = 0

  const answer = (
    key: string,
    req: IndicatorRunRequest,
    res: IndicatorRunResponse
  ): IndicatorRunResponse => {
    if (!res.ok) {
      sent.delete(key)
      return res
    }
    const prev = sent.get(key)
    const version = ++seq
    sent.delete(key) // most recently used goes last
    sent.set(key, { version, res })
    while (sent.size > MAX_SENT) sent.delete(sent.keys().next().value as string)
    const delta = prev && req.known === prev.version ? makeDelta(prev.res, res, prev.version) : null
    return { ...(delta ?? res), version }
  }

  // An answer of a script that runs on the whole history at every Live step
  const marked = (res: IndicatorRunResponse): IndicatorRunResponse =>
    res.ok ? { ...res, wholeLive: true } : res
  const whole = (job: Promise<IndicatorRunResponse>): Promise<IndicatorRunResponse> =>
    job.then(marked)

  const close = (key: string): void => {
    const s = sessions.get(key)
    sessions.delete(key)
    void s?.gen.return(null).catch(() => undefined)
  }

  const open = async (
    key: string,
    req: IndicatorRunRequest,
    sig: string
  ): Promise<IndicatorRunResponse> => {
    const bars = { current: deps.pineBars(req.candles) } // the generator reads the latest candles from here
    const notes = newNotes()
    const start = performance.now()
    const gen = deps.start(req, { bars: () => bars.current, notes })
    const first = await gen.next()
    if (first.done || !first.value) {
      void gen.return(null).catch(() => undefined)
      return deps.runFull(req)
    }
    const answered = deps.respond(first.value, req, notes)
    const last = answered.ok ? { ...answered, cost: performance.now() - start } : answered
    if (!last.ok || notes.secondary) {
      void gen.return(null).catch(() => undefined)
      if (!notes.secondary) return last
      markFull(key, sig)
      return marked(last) // a whole run: right as it is
    }
    for (const old of [...sessions.keys()].slice(0, Math.max(0, sessions.size + 1 - MAX_SESSIONS)))
      close(old)
    // kept without its cost: given again for the same candles, nothing is computed
    sessions.set(key, {
      sig,
      candles: req.candles,
      bars,
      notes,
      gen,
      last: answered,
      steps: 0
    })
    return last
  }

  const step = async (key: string, req: IndicatorRunRequest): Promise<IndicatorRunResponse> => {
    const sig = JSON.stringify([
      req.code,
      req.inputs ?? {},
      req.timeframe ?? '',
      Object.keys(req.extra ?? {}).sort()
    ])
    if (fullOnly.get(key) === sig) return whole(deps.runFull(req))
    const s = sessions.get(key)
    if (s && s.sig === sig && s.steps < MAX_STEPS && extendsHistory(s.candles, req.candles)) {
      sessions.delete(key) // moved to the end: most recently used
      sessions.set(key, s)
      if (sameCandles(s.candles, req.candles)) return s.last
      s.bars.current = deps.pineBars(req.candles)
      s.candles = req.candles
      const next = await s.gen.next()
      if (!next.done && next.value) {
        compact(next.value.plots)
        s.steps++
        s.last = deps.respond(next.value, req, s.notes)
        if (s.notes.secondary) {
          // a call reached for the first time on this step: its value would not follow from now on
          close(key)
          markFull(key, sig)
          return whole(deps.runFull(req))
        }
        if (s.last.ok) return s.last
      }
    }
    close(key)
    return open(key, req, sig)
  }

  const run = (key: string, req: IndicatorRunRequest): Promise<IndicatorRunResponse> =>
    runWhole(key, req).then((res) => answer(key, req, res))

  const runWhole = (key: string, req: IndicatorRunRequest): Promise<IndicatorRunResponse> => {
    if (!canStream(req)) {
      close(key)
      return whole(deps.runFull(req))
    }
    const prev = queues.get(key) ?? Promise.resolve()
    const job = prev.then(() =>
      step(key, req).catch(() => {
        close(key)
        return deps.runFull(req)
      })
    )
    queues.set(key, job)
    void job.finally(() => {
      if (queues.get(key) === job) queues.delete(key)
    })
    return job
  }

  const release = (keys: string[]): void =>
    keys.forEach((key) => {
      close(key)
      sent.delete(key)
      fullOnly.delete(key)
    })

  return { run, release }
}
