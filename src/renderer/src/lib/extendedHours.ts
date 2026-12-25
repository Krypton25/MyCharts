import { useSyncExternalStore } from 'react'

// Whether the charts ask Equities for the pre-market and after-hours bars. It is an application setting (shared by
// every window and written to app-settings.json by the main process), kept here so the price-axis menu, the
// settings window and the charts all see the same value at once.

let current = false
const listeners = new Set<() => void>()

export function setExtendedHoursLocal(value: boolean): void {
  if (current === value) return
  current = value
  listeners.forEach((l) => l())
}

export function getExtendedHours(): boolean {
  return current
}

// Changes the setting for the whole application; the charts reload because they watch this value
export function applyExtendedHours(value: boolean): void {
  setExtendedHoursLocal(value)
  void window.api.app
    .setSettings({ extendedHours: value })
    .then((s) => setExtendedHoursLocal(s.extendedHours))
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useExtendedHours(): boolean {
  return useSyncExternalStore(subscribe, getExtendedHours)
}
