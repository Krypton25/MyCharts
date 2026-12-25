import { useSyncExternalStore } from 'react'

// Performance mode (⚡): an application setting (app-settings.json, shared by every window) that makes the app
// lighter on older computers. What it changes:
//   - "Live" of the charts, the watchlist, the hot tickers and the indicators: the slower column of liveRates.ts;
//   - indicators in Live: whole-history runs take a smaller share of a core (useIndicators.ts);
//   - visual upkeep of the charts (axis width, Auto buttons of the panes, high / low labels) checked less often.
// Off, every place runs Live at the fastest rate of liveRates.ts. Rates slower than Live are never changed.

let current = true
const listeners = new Set<() => void>()

export function setPerformanceModeLocal(value: boolean): void {
  if (current === value) return
  current = value
  listeners.forEach((l) => l())
}

export const getPerformanceMode = (): boolean => current

// Changes the setting for the whole application (a remote client may not change app settings: it gets the PC's
// value back)
export function applyPerformanceMode(value: boolean): void {
  setPerformanceModeLocal(value)
  window.api.app
    .setSettings({ performanceMode: value })
    .then((s) => setPerformanceModeLocal(s.performanceMode))
    .catch(() =>
      window.api.app
        .getSettings()
        .then((s) => setPerformanceModeLocal(s.performanceMode))
        .catch(() => undefined)
    )
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function usePerformanceMode(): boolean {
  return useSyncExternalStore(subscribe, getPerformanceMode)
}
