import { readJson, writeJson } from './jsonFile'
import { asRecord } from '../shared/values'
import { isSymbolIndexMode, type SymbolIndexMode } from '../shared/symbolSearch'
import { isIexHistory, type IexHistory } from '../shared/iex'

// Argument of the login item: the app was started with the session (it then stays in the tray when tray mode is on)
export const HIDDEN_START_ARG = '--start-hidden'

// Settings of the app itself (not of a profile): read once, saved at each change.
export interface AppSettings {
  trayMode: boolean // closing the window keeps the app running in the system tray (alerts keep being checked)
  cacheMaxMB: number // size limit of the market data cache (0 = none)
  cacheMaxAgeDays: number // series not refreshed for this long are purged (0 = never)
  extendedHours: boolean // Equities and IEX, intraday: include the pre-market and after-hours sessions
  online: boolean // Main: Online / Offline (offline: no request leaves the app)
  protectUnrecoverable: boolean // the automatic cleanup keeps the series that cannot be downloaded again
  performanceMode: boolean // lighter Live and fewer visual refreshes (renderer: lib/performanceMode.ts)
  symbolIndex: SymbolIndexMode // local list of symbols for the search (main/market/symbolIndex.ts)
  updateCheck: boolean // looks for a newer version once a day (main/updates.ts)
  iexHistory: IexHistory // days of the free US stocks kept here (main/providers/iex.ts)
}

const DEFAULTS: AppSettings = {
  trayMode: false,
  cacheMaxMB: 2048,
  cacheMaxAgeDays: 180,
  extendedHours: false,
  online: true,
  protectUnrecoverable: true,
  performanceMode: true,
  symbolIndex: 'on',
  updateCheck: true,
  iexHistory: 'demand'
}
const limit = (v: unknown, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : null
const FILE = 'app-settings.json'
let cache: AppSettings | null = null

// Only the values of the right kind are taken: from the file, from the window
const isFlag = (key: keyof AppSettings): boolean => typeof DEFAULTS[key] === 'boolean'
function merged(base: AppSettings, patch: Record<string, unknown>): AppSettings {
  const flags = Object.entries(patch).filter(
    ([key, v]) => isFlag(key as keyof AppSettings) && typeof v === 'boolean'
  )
  return {
    ...base,
    ...Object.fromEntries(flags),
    symbolIndex: isSymbolIndexMode(patch.symbolIndex) ? patch.symbolIndex : base.symbolIndex,
    iexHistory: isIexHistory(patch.iexHistory) ? patch.iexHistory : base.iexHistory,
    cacheMaxMB: limit(patch.cacheMaxMB, 1_000_000) ?? base.cacheMaxMB,
    cacheMaxAgeDays: limit(patch.cacheMaxAgeDays, 36_500) ?? base.cacheMaxAgeDays
  }
}

export const getAppSettings = (): AppSettings =>
  (cache ??= merged(DEFAULTS, asRecord(readJson(FILE))))

export function setAppSettings(patch: Partial<AppSettings>): AppSettings {
  cache = merged(getAppSettings(), asRecord(patch))
  writeJson(FILE, cache)
  return cache
}
