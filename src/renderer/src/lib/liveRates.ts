import { minSeconds, refreshLabel, type RefreshRate } from '../../../shared/refresh'
import { getPerformanceMode } from './performanceMode'

// What "Live" means in each place, in seconds: [normal, Performance mode ⚡]. The menus of refresh rates show the
// Performance mode value next to "Live" while it is on, and Settings > System > Performance lists this table.
// A source never goes faster than its own floor (shared/refresh SOURCE_MIN_SEC: Equities 15 s), except Equities on the
// active chart for a symbol without delay (EQUITIES_ACTIVE_SEC). The rates slower than Live are never changed.
export type LivePlace = 'chart' | 'cell' | 'watchlist' | 'hot' | 'indicators'

export const LIVE_SEC: Record<LivePlace, readonly [number, number]> = {
  chart: [1, 5], // the active chart
  cell: [1, 5], // the other cells of a grid
  watchlist: [1, 5],
  hot: [1, 60],
  indicators: [2, 10] // indicators in Live: at most one run per script this often (useIndicators)
}
export const EQUITIES_ACTIVE_SEC = 5 // Equities on the active chart, a symbol without delay (unofficial API: no more)

export const liveSecondsOf = (place: LivePlace, perf = getPerformanceMode()): number =>
  LIVE_SEC[place][perf ? 1 : 0]

// The rate a place really uses: 'live' becomes its seconds (the source's floor still applies through
// shared/refresh periodSeconds)
export const effectiveRate = (
  rate: RefreshRate,
  place: LivePlace,
  perf = getPerformanceMode()
): RefreshRate => (rate === 'live' ? liveSecondsOf(place, perf) : rate)

// Seconds between two Live requests of a chart: the active one (`priority`) or another cell of the grid
export function chartLiveSeconds(providerId: string, priority: boolean, realtime: boolean): number {
  const floor =
    priority && realtime && providerId === 'equities' ? EQUITIES_ACTIVE_SEC : minSeconds(providerId)
  return Math.max(liveSecondsOf(priority ? 'chart' : 'cell'), floor)
}

// " ⚡ 5s" after "Live" in a menu while Performance mode is on (empty otherwise)
export const perfSuffix = (place: LivePlace, perf: boolean): string =>
  perf ? ` ⚡ ${refreshLabel(liveSecondsOf(place, true))}` : ''
