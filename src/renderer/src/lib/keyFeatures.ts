import { useEffect, useSyncExternalStore } from 'react'
import type { TextKey } from '../i18n'
import { EDITION, type KeyedFeature } from '../../../shared/edition'
import type { ServiceInfo } from '../../../shared/types'
import { useProviders } from './useProviders'

// What the keys of the user turn on. Which key opens which feature is in shared/edition.ts; the settings and the banners
// both read it from there, so they cannot say two different things.

export const FEATURE_TEXT: Record<KeyedFeature, { title: TextKey; more: TextKey }> = {
  stocksLive: { title: 'kfStocksLive', more: 'kfStocksLiveMore' },
  options: { title: 'kfOptions', more: 'kfOptionsMore' },
  stockMovers: { title: 'kfStockMovers', more: 'kfStockMoversMore' },
  headlines: { title: 'kfHeadlines', more: 'kfHeadlinesMore' },
  world: { title: 'kfWorld', more: 'kfWorldMore' },
  liquidations: { title: 'kfLiquidations', more: 'kfLiquidationsMore' },
  usMacro: { title: 'kfUsMacro', more: 'kfUsMacroMore' }
}

export const KEY_OWNERS = EDITION.keyOwners

export const featuresOf = (keyId: string): KeyedFeature[] =>
  (Object.keys(EDITION.keyed) as KeyedFeature[]).filter((f) => EDITION.keyed[f]?.includes(keyId))

// The services (keys without a source of candles), one copy for the window like the sources
let services: ServiceInfo[] = []
let asked = false
const listeners = new Set<() => void>()
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export function setServiceList(next: ServiceInfo[]): void {
  services = next
  listeners.forEach((l) => l())
}
export function useServices(): ServiceInfo[] {
  useEffect(() => {
    if (asked) return
    asked = true
    window.api.services
      .list()
      .then(setServiceList)
      .catch(() => (asked = false)) // asked again by the next one shown
  }, [])
  return useSyncExternalStore(subscribe, () => services)
}

// The keys that would turn a feature on; null when it is on, when it needs none, or while the keys are not known yet
export function useMissingKeys(feature: KeyedFeature): string[] | null {
  const providers = useProviders()
  const known = [...providers, ...useServices()]
  const wanted = EDITION.keyed[feature]
  if (!wanted) return null
  const states = wanted.map((id) => known.find((k) => k.id === id)?.available)
  return states.some((s) => s === undefined || s) ? null : wanted
}
