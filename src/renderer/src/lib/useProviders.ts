import { useEffect, useSyncExternalStore } from 'react'
import type { ProviderInfo } from '../../../shared/types'

// The sources, one copy for the whole window: a key typed in the settings opens its source in every search at once (each
// panel read the list when it was first shown, and kept that one).

let list: ProviderInfo[] = []
let asked: Promise<void> | null = null
const listeners = new Set<() => void>()
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function setProviderList(next: ProviderInfo[]): void {
  list = next
  listeners.forEach((l) => l())
}

export function useProviders(): ProviderInfo[] {
  useEffect(() => {
    if (list.length > 0) return
    asked ??= window.api
      .listProviders()
      .then(setProviderList)
      .catch(() => undefined) // asked again by the next panel that opens
      .finally(() => (asked = null))
  }, [])
  return useSyncExternalStore(subscribe, () => list)
}
