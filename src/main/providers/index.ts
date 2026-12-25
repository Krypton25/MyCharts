import { calc } from './calc'
import { PROVIDERS } from './list'
import type { DataProvider } from './types'
import type { ProviderInfo } from '../../shared/types'

const providers = new Map(PROVIDERS.map((p) => [p.id, p]))

export function getProvider(id: string): DataProvider | undefined {
  return providers.get(id)
}

// The calculated source is not a place to search: it is built in the calculator window
export function listProviders(): ProviderInfo[] {
  return [...providers.values()]
    .filter((p) => p.id !== calc.id)
    .map((p) => ({
      id: p.id,
      name: p.name,
      timeframes: p.timeframes,
      ...(p.listable ? { listable: true } : {}),
      searchFilters: p.searchFilters,
      needsKey: p.keyFields !== undefined,
      keyFields: p.keyFields,
      available: p.isConfigured ? p.isConfigured() : true
    }))
}
