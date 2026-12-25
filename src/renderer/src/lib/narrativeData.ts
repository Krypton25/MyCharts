import type { NarrativeBoard, NarrativeCoin } from '../../../shared/cryptoBoard'
import { NARRATIVES, NARRATIVE_OF } from '../../../shared/cryptoBoard'
import { useKept, type KeptState } from './useKept'

// The coins by narrative, for the crypto heatmap and the rotation tile (one request for both)
export const useNarratives = (): KeptState<{ ok: true; data: NarrativeBoard }> =>
  useKept('narratives', () => window.api.cryptoNarratives(), 2 * 60_000)

export type Period = 'pct24h' | 'pct7d' | 'pct30d'

// Weighted move of a group of coins over a period, %
export function weightedMove(coins: NarrativeCoin[], period: Period): number | null {
  let w = 0
  let s = 0
  for (const c of coins) {
    const p = c[period]
    if (p === null) continue
    w += c.size
    s += c.size * p
  }
  return w > 0 ? s / w : null
}

// Coins of each narrative, biggest first
export function byNarrative(
  coins: NarrativeCoin[]
): { id: string; name: string; coins: NarrativeCoin[] }[] {
  return NARRATIVES.map((n) => ({
    id: n.id,
    name: n.name,
    coins: coins.filter((c) => NARRATIVE_OF.get(c.id) === n.id).sort((a, b) => b.size - a.size)
  })).filter((n) => n.coins.length > 0)
}
