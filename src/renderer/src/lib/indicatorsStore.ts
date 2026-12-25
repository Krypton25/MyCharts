import { useSyncExternalStore } from 'react'
import type { IndicatorsApi } from './useIndicatorManager'

// Lets the panels of the side pane (Pine editor...) reach the indicators of the profile without prop drilling:
// useIndicatorManager publishes its API here.
let current: IndicatorsApi | null = null
const listeners = new Set<() => void>()

export function publishIndicators(api: IndicatorsApi | null): void {
  if (current === api) return
  current = api
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useIndicatorsApi(): IndicatorsApi | null {
  return useSyncExternalStore(subscribe, () => current)
}
