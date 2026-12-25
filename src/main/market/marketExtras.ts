import type { GexProfile } from '../../shared/gex'
import type { ChartEvent, OptionChain } from '../../shared/marketExtras'
import { splitsOf } from '../providers/iex'
import { alpacaChain } from './alpacaMarket'
import { earningsReleases } from './edgar'
import { gexProfileOf } from './gexProfile'

// "2:1", or "1:10" when ten shares became one
const written = (ratio: number): string =>
  ratio >= 1 ? `${Number(ratio.toFixed(2))}:1` : `1:${Number((1 / ratio).toFixed(2))}`

// The splits of a US stock and the days it published its results (SEC filings), drawn under the bars
export const chartEvents = async (symbol: string): Promise<ChartEvent[]> => {
  const [splits, results] = await Promise.all([splitsOf(symbol), earningsReleases(symbol)])
  return [
    ...splits.map(({ time, ratio }) => ({
      time,
      kind: 'split' as const,
      text: `Split ${written(ratio)}`,
      ratio: written(ratio)
    })),
    ...(results.ok ? results.releases : []).map(({ accepted }) => ({
      time: accepted,
      kind: 'earnings' as const,
      text: 'Results published'
    }))
  ]
}

const CHAIN_TTL_MS = 60_000
const chains = new Map<string, { at: number; value: OptionChain }>()

export async function optionChain(symbol: string, expiration?: number): Promise<OptionChain> {
  const key = `${symbol}|${expiration ?? 'first'}`
  const hit = chains.get(key)
  if (hit && Date.now() - hit.at < CHAIN_TTL_MS) return hit.value
  const value = await alpacaChain(symbol, expiration)
  chains.delete(key)
  chains.set(key, { at: Date.now(), value })
  if (chains.size > 30) chains.delete(chains.keys().next().value as string)
  return value
}

export const gexProfile = (symbol: string): Promise<GexProfile> => gexProfileOf(symbol, optionChain)
