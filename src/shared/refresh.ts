// Refresh rates, shared by the watchlist quotes, the chart's Live mode and the alerts.
//   'live'      the fastest rate the source gives for free (see SOURCE_MIN_SEC)
//   number      every N seconds (never faster than the source tolerates)
//   'openclose' at the open and at the close of the market (stocks: 9:30 and 16:00 New York; crypto: 00:00 UTC)
//   'daily'     once every 24 hours
export type RefreshRate = number | 'live' | 'openclose' | 'daily'

export const REFRESH_WATCHLIST: RefreshRate[] = [
  'live',
  5,
  15,
  60,
  300,
  900,
  3600,
  14400,
  'openclose',
  'daily'
]
// Auto watchlists hold dozens of tickers: no live mode, 15 s at the fastest (the default; only while the panel is open)
export const REFRESH_AUTO: RefreshRate[] = [15, 60, 300, 900, 3600, 14400, 'openclose', 'daily']
// Background preloading of the Auto lists (even with the window closed): never faster than every hour, so a short
// refresh rate chosen for the open list cannot turn into constant requests in the background
export const REFRESH_BACKGROUND: RefreshRate[] = [3600, 14400, 'openclose', 'daily']
export const MIN_BACKGROUND_SEC = 3600
export const REFRESH_CHART: RefreshRate[] = ['live', 15, 60, 300, 900, 3600, 'openclose', 'daily']

// Shortest refresh (seconds) a source gives for free
export const SOURCE_MIN_SEC: Record<string, number> = {
  binance: 1,
  binancefutures: 1,
  hyperliquid: 5, // requests counted by the minute
  bybit: 1,
  bybitperp: 1,
  okx: 1,
  equities: 15, // unofficial API, rate-limited
  twelvedata: 60, // 8 calls per minute
  alpaca: 15
}
const DEFAULT_MIN_SEC = 15
const CRYPTO_24_7 = new Set([
  'binance',
  'binancefutures',
  'hyperliquid',
  'bitstamp',
  'bybit',
  'bybitperp',
  'okx',
  'mexc',
  'gate',
  'btse',
  'kraken',
  'dexpools'
])
const DAY_MS = 86_400_000

export const minSeconds = (providerId: string): number =>
  SOURCE_MIN_SEC[providerId] ?? DEFAULT_MIN_SEC

export function isRefreshRate(v: unknown): v is RefreshRate {
  return (
    v === 'live' ||
    v === 'openclose' ||
    v === 'daily' ||
    (typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= DAY_MS / 1000)
  )
}

export const isIntradayRate = (r: RefreshRate): boolean => r !== 'openclose' && r !== 'daily'

// Seconds between two refreshes for the rates that are periodic (null for 'openclose')
export function periodSeconds(rate: RefreshRate, providerId: string): number | null {
  if (rate === 'openclose') return null
  if (rate === 'daily') return 86_400
  if (rate === 'live') return minSeconds(providerId)
  return Math.max(rate, minSeconds(providerId))
}

// Offset of New York from UTC (ms) at a given instant (handles daylight saving time)
function nyOffsetMs(at: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).formatToParts(new Date(at))
  const g = (k: string): number => Number(parts.find((p) => p.type === k)?.value)
  return (
    Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) -
    Math.floor(at / 60_000) * 60_000
  )
}

// First open or close of the market strictly after `after` (ms)
export function nextOpenCloseMs(providerId: string, after: number): number {
  if (CRYPTO_24_7.has(providerId)) return (Math.floor(after / DAY_MS) + 1) * DAY_MS
  const off = nyOffsetMs(after)
  const nyNow = new Date(after + off) // the New York wall clock, read through the UTC getters
  for (let d = 0; d < 9; d++) {
    const day = new Date(
      Date.UTC(nyNow.getUTCFullYear(), nyNow.getUTCMonth(), nyNow.getUTCDate() + d)
    )
    const dow = day.getUTCDay()
    if (dow === 0 || dow === 6) continue
    for (const [h, m] of [
      [9, 30],
      [16, 0]
    ]) {
      const wall = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h, m)
      const utc = wall - nyOffsetMs(wall - off) // the offset can differ across a daylight saving change
      if (utc > after) return utc
    }
  }
  return after + DAY_MS
}

// Is a refresh due? `last` = when the previous one happened (ms)
export function isRefreshDue(
  rate: RefreshRate,
  providerId: string,
  last: number,
  now: number
): boolean {
  const period = periodSeconds(rate, providerId)
  if (period !== null) return now - last >= period * 1000 - 50
  return nextOpenCloseMs(providerId, last) <= now
}

// How often to look at the clock: the period itself, or every 30 s for 'openclose'
export function tickMs(rate: RefreshRate, providerId: string): number {
  const period = periodSeconds(rate, providerId)
  return period === null ? 30_000 : Math.min(period, 30) * 1000
}

export function refreshLabel(rate: RefreshRate): string {
  if (rate === 'live') return 'Live'
  if (rate === 'openclose') return 'Open/close'
  if (rate === 'daily') return 'Daily'
  if (rate < 60) return `${rate}s`
  if (rate < 3600) return `${rate / 60}m`
  return `${rate / 3600}h`
}
