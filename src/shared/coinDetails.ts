// Figures of a coin for the detail strip under the watchlist (the stock figures, P/E, EPS..., mean nothing for a
// coin). Sources: main/crypto/coinDetails.ts.

export interface TokenUnlock {
  time: number // seconds
  amount: number // tokens
  recipients: string[] // "Team", "Investors"...
}

export interface CoinDetails {
  id: string
  symbol: string
  name: string
  rank: number | null
  price: number
  marketCap: number | null
  fdv: number | null
  volume24h: number | null // US dollars
  circulating: number | null
  total: number | null
  max: number | null | undefined // null: no maximum supply; undefined: not known
  unlocks: TokenUnlock[] | null // coming cliff unlocks, nearest first; null: no schedule published for this coin
}

export type CoinDetailsResponse = { ok: true; data: CoinDetails } | { ok: false; error: string }
