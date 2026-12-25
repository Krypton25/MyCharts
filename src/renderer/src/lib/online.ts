import { useSyncExternalStore } from 'react'

// "Main: Online / Offline": when off, no live or periodic request leaves the app (charts, panels, quotes, alerts).
// Shared by every window like the Ext setting; the main process keeps the value (app-settings.json) and refuses
// network requests itself while offline, so this flag only spares the renderer from asking.

let current = true
const listeners = new Set<() => void>()

export function setOnlineLocal(value: boolean): void {
  if (current === value) return
  current = value
  listeners.forEach((l) => l())
}

export const isOnline = (): boolean => current

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline)
}
