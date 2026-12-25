import type { CoinDetails } from '../../shared/coinDetails'
import { coinsBySymbol } from './cryptoMarket'

// Supply, market cap and volume of a coin (cryptoMarket.ts). No source of this edition gives the coming unlocks.
export async function coinDetails(base: string): Promise<CoinDetails> {
  const row = (await coinsBySymbol()).get(base)
  if (!row) throw new Error(`No market cap for ${base}`)
  return {
    id: row.id,
    symbol: row.symbol,
    name: row.name,
    rank: row.rank,
    price: row.price,
    marketCap: row.marketCap,
    fdv: row.fdv,
    volume24h: row.volume24h ?? null,
    circulating: row.circulating,
    total: row.total,
    max: row.max,
    unlocks: null
  }
}
