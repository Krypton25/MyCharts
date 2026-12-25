import type { SymbolMatch } from '../../../shared/types'

// Finds a source that lists a coin: the big venues against USDT (spot first, then perpetuals), then the smaller
// and single-exchange ones, then a DEX pool. The heatmap coins come from the biggest 500, so some trade only
// on a perpetual (CRO on Bybit), on one exchange (GT on Gate, BTSE on BTSE) or on-chain (OHM). Answers are kept
// for the session.
export interface Venue {
  providerId: string
  symbol: string
}

type Finder = (base: string) => Promise<Venue | null>

const search = (providerId: string, query: string): Promise<SymbolMatch[]> =>
  window.api
    .searchSymbols({ providerId, query })
    .then((res) => (res.ok ? res.results : []))
    .catch(() => [])

// the first of the candidate symbols that the source lists exactly
const exact =
  (providerId: string, ...symbols: ((base: string) => string)[]): Finder =>
  async (base) => {
    for (const symbol of symbols.map((s) => s(base))) {
      const listed = await search(providerId, symbol)
      if (listed.some((m) => m.symbol.toUpperCase() === symbol)) return { providerId, symbol }
    }
    return null
  }

// Kraken writes bitcoin XBT and dogecoin XDG
const krakenBase = (b: string): string => ({ BTC: 'XBT', DOGE: 'XDG' })[b] ?? b

// The first pool (DEX pools sorts its answers by relevance) whose first token is the coin
const dexPool: Finder = async (base) => {
  const hit = (await search('dexpools', base)).find((m) =>
    (m.name ?? '').toUpperCase().startsWith(`${base} /`)
  )
  return hit ? { providerId: 'dexpools', symbol: hit.symbol } : null
}

const FINDERS: Finder[] = [
  exact('binance', (b) => `${b}USDT`),
  exact('bybit', (b) => `${b}USDT`),
  exact('okx', (b) => `${b}-USDT`),
  exact('binancefutures', (b) => `${b}USDT`),
  exact('bybitperp', (b) => `${b}USDT`),
  exact('okx', (b) => `${b}-USDT-SWAP`),
  exact(
    'kraken',
    (b) => `${krakenBase(b)}USD`,
    (b) => `${krakenBase(b)}USDT`
  ),
  exact('mexc', (b) => `${b}USDT`),
  exact(
    'gate',
    (b) => `${b}_USDT`,
    (b) => `${b}_USDC`
  ),
  exact(
    'btse',
    (b) => `${b}-USDT`,
    (b) => `${b}-USD`,
    (b) => `${b}-USDC`
  ),
  dexPool
]

const found = new Map<string, Promise<Venue | null>>()

const firstVenue: Finder = async (base) => {
  for (const find of FINDERS) {
    const v = await find(base)
    if (v) return v
  }
  return null
}

export const cryptoVenue = async (base: string): Promise<Venue> => {
  const key = base.toUpperCase()
  const search = found.get(key) ?? firstVenue(key)
  found.set(key, search)
  const venue = await search
  if (!venue) found.delete(key) // perhaps the sources did not answer: looked for again next time
  return venue ?? { providerId: 'binance', symbol: `${key}USDT` }
}
