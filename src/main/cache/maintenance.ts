import { getAppSettings } from '../appSettings'
import { kvPrune } from './kvCache'
import type { CacheKey, CandleCache, SeriesGuard } from './candleCache'
import { getProvider } from '../providers'
import type { CachedTicker, CleanupInfo, ResetRisk, TickerSeries } from '../../shared/storage'
import type { Timeframe } from '../../shared/types'
import { isServed } from '../../shared/timeframes'

// Keeps the market data cache within the limits of the settings: old series are purged, then the least recently
// refreshed ones until the size fits. Runs shortly after the start, every few hours, and on demand.

const FIRST_RUN_MS = 45_000
const EVERY_MS = 6 * 3600_000
const WORTH_COMPACTING = 0.1 // share of the file that is free
const KV_KEPT_MS = 180 * 86_400_000

let last: CleanupInfo | null = null
export const lastCleanup = (): CleanupInfo | null => last

// Symbols ("provider|symbol") of the watchlists marked "Protect data": read at each cleanup, so the list follows them
let retained: () => Set<string> = () => new Set()
export function setRetainedSymbols(source: () => Set<string>): void {
  retained = source
}

// Does the series hold bars older than what its source still serves? The number of days served, else null
function servedDays(key: CacheKey, oldest: number): number | null {
  const days = getProvider(key.providerId)?.historyLimitDays?.(key.timeframe) ?? null
  return days !== null && oldest < Date.now() / 1000 - (days - 1) * 86400 ? days : null
}

// Kept out of the automatic cleanup: the series of a protected watchlist, and (setting on by default) the series
// holding bars older than what the source still serves (Equities 1 h: 730 days, 5 min: 60 days…), which could
// never be downloaded again. Deleting them by hand stays possible.
function guard(): SeriesGuard {
  const keepSymbols = retained()
  const protect = getAppSettings().protectUnrecoverable
  return (key, oldest) => {
    if (keepSymbols.has(`${key.providerId}|${key.symbol}`)) return true
    return protect && servedDays(key, oldest) !== null
  }
}

// ---------- Reset of one ticker (Settings > Database) ----------

const sourceName = (id: string): string => getProvider(id)?.name ?? id

// The tickers with stored candles; the same symbol on several sources is one line
export function cachedTickers(cache: CandleCache): CachedTicker[] {
  const out = new Map<string, CachedTicker>()
  for (const r of cache.listSymbols()) {
    const t = out.get(r.symbol)
    out.set(r.symbol, {
      symbol: r.symbol,
      name: t?.name ?? r.name,
      sources: [...(t?.sources ?? []), sourceName(r.providerId)],
      series: (t?.series ?? 0) + r.series
    })
  }
  return [...out.values()]
}

// The stored series of a ticker, each with the reasons why it may not come back in full
export function tickerSeries(cache: CandleCache, symbol: string): TickerSeries[] {
  const keepSymbols = retained()
  return cache.listSeries(symbol).map((r) => {
    const provider = getProvider(r.providerId)
    const timeframe = r.timeframe as Timeframe
    const days = servedDays({ ...r, timeframe }, r.oldest)
    const served =
      provider !== undefined &&
      (provider.isConfigured?.() ?? true) &&
      isServed(timeframe, provider.timeframes)
    const risks: [ResetRisk, boolean][] = [
      ['kept', r.kept],
      ['watchlist', keepSymbols.has(`${r.providerId}|${r.symbol}`)],
      ['limited', days !== null],
      ['unavailable', !served]
    ]
    return {
      ...r,
      source: sourceName(r.providerId),
      days,
      risks: risks.filter(([, on]) => on).map(([id]) => id)
    }
  })
}

export function runCleanup(cache: CandleCache, minFreeShare = 0): CleanupInfo {
  const s = getAppSettings()
  let removed = 0
  try {
    const keep = guard()
    if (s.cacheMaxAgeDays > 0) removed += cache.purgeOlderThan(s.cacheMaxAgeDays, keep)
    if (s.cacheMaxMB > 0) removed += cache.trimToBytes(s.cacheMaxMB * 1024 * 1024, keep)
    kvPrune(KV_KEPT_MS)
    cache.compact(minFreeShare) // also gives back the room of series deleted one by one elsewhere
  } catch (e) {
    console.error('[cache] cleanup failed:', e)
  }
  last = { at: Date.now(), removedSeries: removed, sizeBytes: cache.sizeBytes() }
  if (removed > 0)
    console.info(
      `[cache] cleanup: ${removed} series removed, ${(last.sizeBytes / 1048576).toFixed(0)} MB`
    )
  return last
}

export function scheduleCleanup(cache: CandleCache): void {
  const run = (): CleanupInfo => runCleanup(cache, WORTH_COMPACTING)
  setTimeout(run, FIRST_RUN_MS)
  setInterval(run, EVERY_MS).unref()
}
