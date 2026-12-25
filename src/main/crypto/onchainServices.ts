import { STABLES } from '../../shared/cryptoSymbol'
import type { EtfFlows, MarketSnapshot, OnchainSnapshot } from '../../shared/onchain'
import { countedCoins } from './capUniverse'
import { realCoins, type CoinRow } from './cryptoMarket'

// The live figures of the ₿ panel whose source differs between the two editions. Each step fills what it knows; one that
// fails leaves the others in place.

export type Step<T> = [name: string, run: (out: T) => Promise<void>]

// A bitcoin node with a public API (data under CC BY 4.0)
export const NODE_API = 'https://bitview.space/api'

export const NETWORK_STEPS: Step<OnchainSnapshot>[] = []

const TOP = 10
const sum = (rows: CoinRow[], f = (r: CoinRow): number => r.marketCap ?? 0): number =>
  rows.reduce((s, r) => s + f(r), 0)
export const MARKET_STEPS: Step<MarketSnapshot>[] = [
  [
    'market caps',
    async (out) => {
      const rows = await countedCoins()
      const total = sum(rows)
      if (total <= 0) throw new Error('No market cap')
      // a coin without a pair on Binance counts as unchanged
      const before = sum(rows, (r) => (r.marketCap ?? 0) / (1 + (r.pct24h ?? 0) / 100))
      const share = (of: CoinRow[]): number => (sum(of) / total) * 100
      out.marketCap = total
      out.marketCapChangePct = (total / before - 1) * 100
      out.btcDominance = share(rows.filter((r) => r.symbol === 'BTC'))
      out.ethDominance = share(rows.filter((r) => r.symbol === 'ETH'))
      out.stableDominance = share(rows.filter((r) => STABLES.has(r.symbol)))
      out.activeCoins = rows.length
      out.top = realCoins(rows)
        .filter((r) => r.volume24h) // its tile opens the pair on Binance
        .slice(0, TOP)
        .map((r) => ({
          symbol: r.symbol,
          name: r.name,
          price: r.price,
          changePct: r.pct24h,
          marketCap: r.marketCap
        }))
    }
  ]
]

export const etfFlows = async (_force = false): Promise<EtfFlows> => ({
  ok: false,
  error: 'No free source for this edition',
  days: [],
  attribution: ''
})
