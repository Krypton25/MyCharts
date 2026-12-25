import { isOnline } from './online'
import { chartLiveSeconds } from './liveRates'
import type { Candle, Timeframe } from '../../../shared/types'
import { isRefreshDue, type RefreshRate } from '../../../shared/refresh'

// One Live loop for every chart on screen: a single one-second clock looks at all the subscribed charts, asks the
// sources for those whose refresh is due, and sends one request for charts showing the same series. At most
// MAX_INFLIGHT requests run at once, the active chart first, so a grid of eight charts never floods a source. "Live"
// means the seconds of liveRates.ts: the active chart and the other cells, normal or in Performance mode.

export interface LiveSub {
  providerId: string
  symbol: string
  timeframe: Timeframe
  rate: RefreshRate
  priority: boolean // the active chart: served first
  realtime: boolean // the source announces no delay for this symbol (Equities: the active chart may go to 5 s)
  since: () => number | null // first bar time to ask for (null: no bars yet, nothing to ask)
  onCandles: (candles: Candle[], gap: boolean) => void // gap: more bars were missed than a source gives at once
  onError: (error: string | null) => void // the last request failed (null: it worked)
}

interface Entry extends LiveSub {
  last: number // ms of the last request (0: due at once)
}

const TICK_MS = 1000
const MAX_INFLIGHT = 2
const entries = new Set<Entry>()
const inflight = new Set<string>()
const asked = new Map<string, number>() // series -> ms of its last request
let timer = 0

const keyOf = (s: LiveSub): string => `${s.providerId}|${s.symbol}|${s.timeframe}`

const isDue = (e: Entry, now: number): boolean =>
  e.last === 0 ||
  (e.rate === 'live'
    ? now - e.last >= chartLiveSeconds(e.providerId, e.priority, e.realtime) * 1000 - 50
    : isRefreshDue(e.rate, e.providerId, e.last, now))

function tick(): void {
  if (document.hidden || !isOnline()) return // hidden window (tray): nothing to draw, no request
  const now = Date.now()
  const byKey = new Map<string, Entry[]>()
  for (const e of entries) byKey.set(keyOf(e), [...(byKey.get(keyOf(e)) ?? []), e])
  // a series is asked when one of its charts is due: the others showing it take the answer too
  const due = [...byKey.entries()].filter(
    ([key, group]) => !inflight.has(key) && group.some((e) => isDue(e, now))
  )
  // the active chart first, then the series waiting the longest (with more series due than MAX_INFLIGHT, the last
  // ones in the list used to never get a turn)
  const servedAt = (g: Entry[]): number => Math.min(...g.map((e) => e.last))
  const order = due.sort(
    ([, a], [, b]) =>
      Number(b.some((e) => e.priority)) - Number(a.some((e) => e.priority)) ||
      servedAt(a) - servedAt(b)
  )
  for (const [key, group] of order) {
    if (inflight.size >= MAX_INFLIGHT) break
    const starts = group.map((e) => e.since()).filter((t): t is number => t !== null)
    if (starts.length === 0) continue
    group.forEach((e) => (e.last = now))
    asked.set(key, now)
    inflight.add(key)
    const { providerId, symbol, timeframe } = group[0]
    window.api
      .getLiveCandles({ providerId, symbol, timeframe, since: Math.min(...starts) })
      .then((res) => {
        const alive = group.filter((e) => entries.has(e))
        alive.forEach((e) => e.onError(res.ok ? null : res.error))
        if (res.ok && res.candles.length > 0)
          alive.forEach((e) => e.onCandles(res.candles, res.gap === true))
      })
      .catch((err) => console.error('Live update failed:', err))
      .finally(() => inflight.delete(key))
  }
}

// Returns the function that stops it
export function subscribeLive(sub: LiveSub): () => void {
  // a click on another cell subscribes both again: the rate counts from the last request of the series
  const entry: Entry = { ...sub, last: asked.get(keyOf(sub)) ?? 0 }
  entries.add(entry)
  if (!timer) timer = window.setInterval(tick, TICK_MS)
  tick() // the bars missed while it was not subscribed
  return () => {
    entries.delete(entry)
    if (entries.size === 0) {
      window.clearInterval(timer)
      timer = 0
    }
  }
}
