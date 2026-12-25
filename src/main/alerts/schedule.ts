import { nextOpenCloseMs, periodSeconds } from '../../shared/refresh'
import { barSeconds, customSeconds, timeframeSeconds } from '../../shared/timeframes'
import { marketOf, regularClose, sessionAt } from '../../shared/usMarket'
import type { AlertDef } from '../../shared/alerts'

// When the alerts are looked at, and when a bar is over

const MIN_INTERVAL_SEC: Record<string, number> = { equities: 60, twelvedata: 300 } // sources with tight limits
const DEFAULT_MIN_INTERVAL_SEC = 20
const ENGINE_MIN_SEC = 5 // the loop looks at the alerts every 5 s
export const isTight = (providerId: string): boolean => MIN_INTERVAL_SEC[providerId] !== undefined

export function intervalSec(a: AlertDef): number {
  if (a.condition.kind === 'event') return 3600 // announcement dates change rarely
  if (a.live !== undefined)
    return Math.max(ENGINE_MIN_SEC, periodSeconds(a.live, a.providerId) ?? ENGINE_MIN_SEC)
  const floor = MIN_INTERVAL_SEC[a.providerId] ?? DEFAULT_MIN_INTERVAL_SEC
  const wanted =
    a.condition.kind === 'price' || a.condition.kind === 'drawing'
      ? 0
      : a.condition.kind === 'metric'
        ? 60
        : Math.min(300, timeframeSeconds(a.timeframe) / 6)
  return Math.max(floor, wanted)
}

// The moment (s) a bar is over. A stock's ends with the session, not when the next one starts, the day after. null for
// the months and longer: over once the next one is there.
export function barEnd(a: AlertDef, start: number): number | null {
  const market = marketOf(a.providerId, a.symbol)
  const length = barSeconds(a.timeframe)
  if (length === null || /^\d+(M|Y)$/.test(a.timeframe)) return null
  if (!market) return start + length
  // daily and weekly bars start at midnight UTC of their (first) day: noon is the same day in New York
  if (a.timeframe === '1d') return regularClose(market, start + 43_200)
  if (a.timeframe === '1w') return regularClose(market, start + 4 * 86_400 + 43_200)
  if (customSeconds(a.timeframe) === null || length >= 86_400) return start + length
  return sessionAt(market, start) === 'regular'
    ? Math.min(start + length, regularClose(market, start))
    : start + length
}
// The last trades of a bar take a moment to reach the source; the official close of a day, some minutes
export const settleSec = (a: AlertDef): number =>
  a.providerId !== 'equities' ? 5 : timeframeSeconds(a.timeframe) >= 86_400 ? 1200 : 60

export function isOver(a: AlertDef, start: number, nowSec: number): boolean {
  const end = barEnd(a, start)
  return end !== null && nowSec >= end + settleSec(a)
}

// Delay (ms) before the next check. last: the newest bar read by an alert on an indicator, looked at when it closes.
export function nextDelayMs(a: AlertDef, now: number, last?: number): number {
  if (a.live === 'openclose') return Math.max(1000, nextOpenCloseMs(a.providerId, now) - now)
  const usual = intervalSec(a) * 1000
  if (a.live !== undefined || last === undefined) return usual
  const end = barEnd(a, last)
  if (end === null) return usual
  const wait = (end + settleSec(a)) * 1000 - now
  if (wait > 0) return wait + 1000
  // the last bar is over and the next one has not started: a closed market
  const market = marketOf(a.providerId, a.symbol)
  return market && sessionAt(market, now / 1000) !== 'regular'
    ? Math.max(usual, nextOpenCloseMs(a.providerId, now) - now)
    : usual
}
