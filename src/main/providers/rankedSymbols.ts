import { matchTier } from '../../shared/symbolSearch'
import type { SymbolMatch } from '../../shared/types'

// Search in a list of stocks and funds kept here (usListing.ts, main/market/symbolIndex.ts)

export interface RankedSymbol extends SymbolMatch {
  rank?: number // 1 = first; absent = after the ranked ones
}
const UNRANKED = 1e6
const orderOf = (m: RankedSymbol): number =>
  (m.rank || UNRANKED) + (m.quoteType === 'EQUITY' ? 0 : UNRANKED)

// Best match first, then the largest companies, the other stocks, the funds
export function pickByMatch<T extends RankedSymbol>(items: T[], query: string, limit: number): T[] {
  const q = query.trim().toUpperCase()
  if (!q) return []
  return items
    .filter((m) => m.symbol.toUpperCase().includes(q) || m.name?.toUpperCase().includes(q))
    .map((m) => ({ m, tier: matchTier(m, q), order: orderOf(m) }))
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        a.order - b.order ||
        a.m.symbol.length - b.m.symbol.length ||
        a.m.symbol.localeCompare(b.m.symbol)
    )
    .slice(0, limit)
    .map((x) => x.m)
}
