import type { SymbolMatch } from '../../../shared/types'
import { matchTier } from '../../../shared/symbolSearch'

// Order of the symbol search results when several sources answer: the best match first, whatever its source.
// Sort keys, in this order: DEX pools always last (thousands of look-alike tokens), then how well the text matches
// (exact ticker > ticker of a pair in a common quote currency > name or ticker starting with it > a word of the
// name starting with it > anywhere), then the source (stocks and indices before crypto exchanges), then the order
// the source itself gave.

export type RankedHit = SymbolMatch & { providerId: string }

const DEX_SOURCES = new Set(['dexpools'])
// Sources first in a tie: the general market source, then the biggest crypto exchange
const SOURCE_ORDER = [
  'equities',
  'twelvedata',
  'alpaca',
  'iex',
  'binance',
  'binancefutures',
  'hyperliquid',
  'bitstamp'
]
const sourceRank = (pid: string): number => {
  const i = SOURCE_ORDER.indexOf(pid)
  return i < 0 ? SOURCE_ORDER.length : i
}

// `lists`: the answer of each source, in the source's own order (already cut to what is kept per source)
export function rankHits(lists: RankedHit[][], query: string): RankedHit[] {
  return lists
    .flatMap((list) =>
      list.map((hit, pos) => ({
        hit,
        key: [
          DEX_SOURCES.has(hit.providerId) ? 1 : 0,
          matchTier(hit, query),
          sourceRank(hit.providerId),
          pos
        ]
      }))
    )
    .sort((a, b) => {
      for (let i = 0; i < a.key.length; i++) if (a.key[i] !== b.key[i]) return a.key[i] - b.key[i]
      return 0
    })
    .map((x) => x.hit)
}
