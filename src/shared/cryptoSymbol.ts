import { HYPERLIQUID, tradfiBase } from './hyperliquid'
import { cryptoBase, isCryptoSource } from './logos'

// Is the symbol a coin, and which one? Used by the detail strip under the watchlist (a coin gets supply, FDV and crypto
// headlines instead of the stock figures) and by the columns read in the coin table.

// Equities writes coins BTC-USD, ETH-CAD, and tells those of the same ticker apart with a number (UNI7083-USD)
const EQUITIES_COIN = /^([A-Z0-9]+)-(USD|USDT|USDC|EUR|CAD|GBP|JPY|AUD|CHF|BTC|ETH)$/i

// The coin's ticker (BTC), or null when the symbol is not a coin (market cap indices, on-chain metrics and DEX pools
// are not one coin; a stock of Alpaca is not the coin of the same ticker)
export function coinBaseOf(providerId: string, symbol: string): string | null {
  if (providerId === HYPERLIQUID && tradfiBase(symbol)) return null // a stock, not the coin of the same ticker
  if (providerId !== 'equities') return isCryptoSource(providerId) ? cryptoBase(symbol) : null
  const base = EQUITIES_COIN.exec(symbol)?.[1].toUpperCase()
  return base ? base.replace(/(?<=[A-Z])\d{4,5}$/, '') : null
}

// Coins whose price is pegged to a currency: taken out of the "ES" (excluding stablecoins) totals
export const STABLES = new Set([
  'USDT',
  'USDC',
  'USDE',
  'DAI',
  'FDUSD',
  'PYUSD',
  'TUSD',
  'USDS',
  'USD1',
  'BUSD',
  'USDD',
  'USDP',
  'GUSD',
  'FRAX',
  'LUSD',
  'EURC',
  'EURS',
  'RLUSD',
  'USDG',
  'USDY',
  'USDF',
  'USDTB',
  'USAT',
  'USD0',
  'BFUSD',
  'GHO',
  'CRVUSD',
  'U',
  'USDX',
  'USDC.E',
  'BSC-USD'
])

// Wrapped / staked copies of another coin: counted once, with the coin they stand for
export const COPIES = new Set([
  'WBTC',
  'CBBTC',
  'LBTC',
  'SOLVBTC',
  'BTCB',
  'BGBTC',
  'STETH',
  'WSTETH',
  'WETH',
  'WEETH',
  'RETH',
  'METH',
  'WBETH',
  'EZETH',
  'RSETH',
  'BETH',
  'JITOSOL',
  'BNSOL',
  'WSOL',
  'MSOL',
  'STRX',
  'EETH',
  'LSETH',
  'FBTC',
  'RNDR', // the former ticker of RENDER
  'SUSDE',
  'SUSDS'
])

// Not a coin of its own in a top list: the copies, tokenised loans whose "market cap" is a book value
// (FIGR_HELOC), funds and gold
export const NOT_COINS = new Set([
  ...COPIES,
  'FIGR_HELOC',
  'BUIDL',
  'USYC',
  'USTB',
  'OUSG',
  'PAXG', // gold
  'XAUT'
])
