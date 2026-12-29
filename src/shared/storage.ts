// Storage of the market data cache (marketdata.sqlite): numbers shown in Settings and the limits that keep it small.
// Profile data (watchlists, drawings, alerts, indicators) is NOT part of it and is never touched by a cleanup.

import type { SymbolIndexMode } from './symbolSearch'

// Settings of the app itself (app-settings.json)
export interface AppSettingsView {
  symbolIndex: SymbolIndexMode // local list of symbols for the search
  trayMode: boolean
  cacheMaxMB: number // 0 = no limit
  cacheMaxAgeDays: number // 0 = never
  extendedHours: boolean // Equities and IEX, intraday: include the pre-market and after-hours sessions
  online: boolean // Main: Online / Offline
  performanceMode: boolean // lighter Live and fewer visual refreshes
  protectUnrecoverable: boolean // the automatic cleanup keeps series that cannot be downloaded again
  startAtLogin: boolean // the app starts with the session (Windows / macOS login items); read from the system
}

export interface StorageStats {
  ok: true
  sizeBytes: number // size of the database file
  candles: number
  series: number // symbol + timeframe pairs stored
  symbols: number
  oldestUseSec: number | null // when the least recently used series was refreshed (seconds since epoch)
  lastCleanup: CleanupInfo | null
}

export interface CleanupInfo {
  at: number // ms since epoch
  removedSeries: number
  sizeBytes: number // size after the cleanup
}

// One stored series, as listed in Settings > Storage (to keep it out of the automatic cleanup)
export interface SeriesRow {
  providerId: string
  symbol: string
  timeframe: string
  bars: number
  oldest: number // seconds since epoch
  newest: number
  updatedAt: number // last refresh, seconds since epoch
  kept: boolean // no automatic cleanup deletes it
}

// A ticker with stored candles, all sources together (Settings > Database > Reset one ticker)
export interface CachedTicker {
  symbol: string
  name: string | null
  sources: string[] // names, for the list
  series: number
}
// Why the candles of a series may not come back in full once deleted:
//   kept / watchlist: the user protects them; limited: bars older than the `days` the source still serves;
//   unavailable: the source is gone, needs a key, or no longer has this timeframe
export type ResetRisk = 'kept' | 'watchlist' | 'limited' | 'unavailable'
export interface TickerSeries extends SeriesRow {
  source: string // name of the provider
  risks: ResetRisk[]
  days: number | null // what the source serves, for `limited`
}
export interface SeriesKey {
  providerId: string
  symbol: string
  timeframe: string
}
export type TickersResponse = { ok: true; tickers: CachedTicker[] } | { ok: false; error: string }
export type TickerSeriesResponse =
  { ok: true; series: TickerSeries[] } | { ok: false; error: string }
export type ClearSeriesResponse =
  { ok: true; series: number; bars: number } | { ok: false; error: string }

export type SeriesListResponse = { ok: true; series: SeriesRow[] } | { ok: false; error: string }
export type BackupResponse =
  { ok: true; path: string; bytes: number } | { ok: false; error: string; cancelled?: boolean }
export type RestoreResponse =
  { ok: true; path: string } | { ok: false; error: string; cancelled?: boolean }

export type StorageResponse = StorageStats | { ok: false; error: string }
export type CleanupResponse = { ok: true; info: CleanupInfo } | { ok: false; error: string }

export const CACHE_SIZES_MB = [256, 512, 1024, 2048, 5120, 0] // 0 = no limit
export const CACHE_AGES_DAYS = [30, 90, 180, 365, 0] // 0 = never purge by age
