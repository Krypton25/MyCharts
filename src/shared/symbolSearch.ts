// Symbol search: how well a result matches the text (used by the local index in the main process and by the order of
// the results in the window), and the types of the local symbol index.
import type { SymbolMatch } from './types'

// A pair is "the ticker" when what follows it is a quote currency (BTCUSDT, BTC-USD, ETH/EUR, BTC-USDT-SWAP)
const QUOTE_REST = /^(USDT|USDC|USD|FDUSD|BUSD|EUR|GBP|JPY|BTC|ETH)(SWAP|PERP|P)?$/

const squash = (s: string): string => s.toUpperCase().replace(/[-_/:.\s]/g, '')

// 0 = the exact ticker … 5 = no visible match
export function matchTier(hit: SymbolMatch, query: string): number {
  const q = query.trim().toUpperCase()
  if (!q) return 0
  const sym = hit.symbol.toUpperCase()
  const name = (hit.name ?? '').toUpperCase()
  if (sym === q) return 0
  const flat = squash(sym)
  const fq = squash(q)
  if (flat === fq || (flat.startsWith(fq) && QUOTE_REST.test(flat.slice(fq.length)))) return 1
  if (name === q) return 1
  if (sym.startsWith(q) || name.startsWith(q)) return 2
  if (name.split(/[\s,.()-]+/).some((w) => w.startsWith(q))) return 3
  if (sym.includes(q) || name.includes(q)) return 4
  return 5
}

// on unless the user turned it off. Older settings files may hold 'ask' (never answered): read as the default, on.
export type SymbolIndexMode = 'on' | 'off'
export const isSymbolIndexMode = (v: unknown): v is SymbolIndexMode => v === 'on' || v === 'off'

export interface SymbolIndexSource {
  id: string
  name: string
  count: number
  at: number | null // last complete list downloaded (ms); null = results met in searches only, or not downloaded yet
  publishes: boolean // the source (or an exchange directory) publishes a list; otherwise only results already seen
  error: string | null // why the last download failed
}

export interface SymbolIndexStatus {
  mode: SymbolIndexMode
  building: { done: number; total: number; source: string } | null
  count: number
  bytes: number // approximate size on disk
  at: number | null // most recent list downloaded (ms)
  sources: SymbolIndexSource[]
}

export interface LocalSearchRequest {
  query: string
  providerIds: string[]
  filters?: Record<string, string>
}

// `done`: the source has nothing to add online for this text
export interface LocalSearchResponse {
  enabled: boolean
  sources: { providerId: string; results: SymbolMatch[]; done: boolean }[]
}
