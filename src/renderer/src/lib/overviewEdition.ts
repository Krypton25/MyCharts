import type { Currency } from './fxData'

// Where the maps and tiles of the Market overview read this edition's figures (the tiles: shared/overviewTabs.ts)

export const STOCK_SOURCE = 'iex'

// By family. The weight sets the tile size: roughly the weights of the broad commodity indices (%), so gold, crude and
// the grains count more than orange juice.
// Contracts that follow a price, live, and funds, daily.
export const COMMODITIES: {
  name: string
  items: [symbol: string, name: string, short: string, weight: number, providerId: string][]
}[] = [
  {
    name: 'Energy',
    items: [
      ['CLUSDT', 'WTI crude', 'WTI', 8, 'binancefutures'],
      ['BZUSDT', 'Brent crude', 'Brent', 7, 'binancefutures'],
      ['NATGASUSDT', 'Natural gas', 'Nat gas', 8, 'binancefutures']
    ]
  },
  {
    name: 'Precious metals',
    items: [
      ['XAUUSDT', 'Gold', 'Gold', 15, 'binancefutures'],
      ['XAGUSDT', 'Silver', 'Silver', 5, 'binancefutures'],
      ['XPTUSDT', 'Platinum', 'Plat', 1, 'binancefutures'],
      ['XPDUSDT', 'Palladium', 'Pall', 0.5, 'binancefutures']
    ]
  },
  {
    name: 'Industrial metals',
    items: [
      ['COPPERUSDT', 'Copper', 'Copper', 6, 'binancefutures'],
      ['DBB', 'Aluminium, zinc and copper (fund)', 'Base', 4, 'iex']
    ]
  },
  {
    name: 'Agriculture',
    items: [
      ['DBA', 'Farm products (fund)', 'Farm', 6, 'iex'],
      ['SOYB', 'Soybeans (fund)', 'Soy', 6, 'iex'],
      ['CORN', 'Corn (fund)', 'Corn', 5, 'iex'],
      ['WEAT', 'Wheat (fund)', 'Wheat', 4.5, 'iex'],
      ['CANE', 'Sugar (fund)', 'Sugar', 3, 'iex']
    ]
  }
]

export type RatioId = 'gs' | 'cg' | 'go' | 'ge' | 'gc'
export const RATIO_EXPR: Record<RatioId, string> = {
  gs: 'binancefutures:XAUUSDT / binancefutures:XAGUSDT',
  cg: 'binancefutures:COPPERUSDT / binancefutures:XAUUSDT * 1000',
  go: 'binancefutures:XAUUSDT / binancefutures:CLUSDT',
  ge: 'binancefutures:XAUUSDT / ecb:EURUSD',
  gc: 'binancefutures:XAUUSDT * ecb:USDCAD'
}

export const FX_SOURCE = 'ecb'
// Symbol of each currency and whether it quotes the currency in dollars (EURUSD) or dollars in it (USDJPY)
export const FX_LEGS: Record<Exclude<Currency, 'USD'>, { symbol: string; inverse: boolean }> = {
  EUR: { symbol: 'EURUSD', inverse: false },
  GBP: { symbol: 'GBPUSD', inverse: false },
  AUD: { symbol: 'AUDUSD', inverse: false },
  NZD: { symbol: 'NZDUSD', inverse: false },
  JPY: { symbol: 'JPYUSD', inverse: false },
  CHF: { symbol: 'CHFUSD', inverse: false },
  CAD: { symbol: 'CADUSD', inverse: false },
  SEK: { symbol: 'SEKUSD', inverse: false }
}
export const pairSymbol = (a: Currency, b: Currency): string => a + b

// The quoted dollar index; null: only its move, worked out from the six currencies
export const DOLLAR_INDEX: string | null = null
