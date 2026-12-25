import { useSyncExternalStore } from 'react'
import type { DrawingsApi } from './useDrawings'

// Lets panels of the side pane (Object tree...) reach the drawings of the chart without prop drilling:
// useDrawings publishes its API here after each render.
let current: DrawingsApi | null = null
const listeners = new Set<() => void>()

export function publishDrawings(api: DrawingsApi | null): void {
  current = api
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useDrawingsApi(): DrawingsApi | null {
  return useSyncExternalStore(subscribe, () => current)
}
