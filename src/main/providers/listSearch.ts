import type { SymbolMatch } from '../../shared/types'
import type { DataProvider, SymbolList } from './types'
import { rankByQuery } from './util'

// Symbol search of the sources that publish their whole list of symbols: it is downloaded once, then filtered here.
// The same list feeds the local symbol index (main/market/symbolIndex.ts), which searches it with the same `pick`.

interface ListSearchOptions {
  download: () => Promise<SymbolMatch[]> // the complete list; must throw rather than return a part of it
  ttlMs?: number
  clean?: (query: string) => string // the way this source writes its symbols (BTC-USD -> BTC_USD)
  matches?: (m: SymbolMatch, filters: Record<string, string>) => boolean
  rank?: (items: SymbolMatch[], query: string) => SymbolMatch[] // matching items only, best first
}

const byQuote = (m: SymbolMatch, filters: Record<string, string>): boolean =>
  !filters.quote || m.quoteType === filters.quote

export function listSearch(
  o: ListSearchOptions
): Required<Pick<DataProvider, 'searchSymbols' | 'symbolList'>> {
  const { ttlMs = 6 * 3600 * 1000, clean = (q) => q, matches = byQuote } = o
  const rank = o.rank ?? ((items, q) => rankByQuery(items, q, (m) => m.symbol))
  let kept: { list: SymbolMatch[]; at: number } | null = null

  const symbolList: SymbolList = {
    complete: true,
    async load(force = false) {
      if (!force && kept && Date.now() - kept.at < ttlMs) return kept.list
      try {
        kept = { list: await o.download(), at: Date.now() }
        return kept.list
      } catch (e) {
        if (kept && !force) return kept.list // an old list is better than nothing
        throw e
      }
    },
    // With a filter, an empty text lists the symbols (alphabetical order)
    pick(items, query, limit, filters = {}) {
      const q = clean(query.trim())
      const filtered = Object.values(filters).some((v) => v !== '')
      if (!q && !filtered) return []
      return rank(filtered ? items.filter((m) => matches(m, filters)) : items, q).slice(0, limit)
    }
  }
  return {
    symbolList,
    searchSymbols: async (query, limit, filters) =>
      symbolList.pick(await symbolList.load(), query, limit, filters)
  }
}
