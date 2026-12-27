import { HYPERLIQUID, tradfiBase, TRADFI_NAMES } from './hyperliquid'
import { STOCK_TOKENS } from './stockTokens'

// Symbol logos (main/market/logos.ts fetches and caches them, the renderer shows them). Which logo a symbol has: a company
// looked up by its Equities-style ticker, a coin by its base asset, or none (indices, futures, FX, calculated symbols):
// those get a drawn badge (renderer, lib/symbolBadge.ts).

export type LogoTarget = { kind: 'stock'; symbol: string } | { kind: 'crypto'; base: string }

// Put in the data URL of a coin's picture (main/market/logos.ts): drawn as a disc, a company logo as a tile
export const COIN_MARK = ';kind=coin'
export const isCoinLogo = (src: string): boolean => src.slice(0, 60).includes(COIN_MARK)

export type LogoResponse = { ok: true; src: string | null } | { ok: false; error: string }

// Sources whose symbols are crypto pairs (base + quote, with or without a separator)
const CRYPTO_SOURCES = new Set([
  'binance',
  'binancefutures',
  'hyperliquid',
  'bitstamp',
  'bybit',
  'bybitperp',
  'okx',
  'kraken',
  'mexc',
  'gate',
  'btse'
])
export const isCryptoSource = (providerId: string): boolean => CRYPTO_SOURCES.has(providerId)
// Sources whose symbols are tickers of listed companies and funds
const STOCK_SOURCES = new Set(['equities', 'twelvedata', 'alpaca', 'iex'])

// Longest first. No BUSD / TUSD (retired): "DOTUSD" would read as DO + TUSD
const QUOTES = [
  'FDUSD',
  'USDT',
  'USDC',
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'TRY',
  'BRL',
  'BTC',
  'ETH',
  'BNB',
  'XBT'
]

// The service whose logos of companies need a visible link
export const LOGO_CREDIT_URL = 'https://www.allinvestview.com/tools/ticker-logos/'
const ALIASES: Record<string, string> = { XBT: 'BTC', XXBT: 'BTC', XETH: 'ETH', XDG: 'DOGE' }

// "BTCUSDT", "BTC-USDT-SWAP", "ETH_USDT", "BTCUSDT_260327", "BTCPERP", "1000PEPEUSDT" -> the coin ("BTC"), or null
export function cryptoBase(symbol: string): string | null {
  const s = symbol
    .trim()
    .toUpperCase()
    .replace(/_\d{6}$/, '') // quarterly contract
    .replace(/\.P$|[-_]?(PERP|SWAP)$/, '')
  const parts = s.split(/[-/_:]/).filter(Boolean)
  const first = parts[0] ?? ''
  // "BTC-USDT": the quote is apart; "BTCUSDT" (or "BTCUSDT-27MAR26"): it is glued to the coin
  const glued = QUOTES.includes(parts[1])
    ? undefined
    : QUOTES.find((x) => first.length > x.length && first.endsWith(x))
  const base = glued ? first.slice(0, -glued.length) : first
  const coin = base.replace(/^10{3,}(?=[A-Z])/, '') // contracts of 1000 coins or more
  if (!/^[A-Z0-9]{1,12}$/.test(coin)) return null
  return ALIASES[coin] ?? coin
}

const CURRENCIES = new Set(
  (
    'USD EUR GBP JPY CAD AUD NZD CHF CNY CNH HKD MXN BRL SEK NOK DKK TRY INR KRW SGD ZAR PLN IDR HUF RUB THB ILS ' +
    'CZK TWD PHP MYR CLP COP ARS PEN RON UAH NGN SAR AED EGP KZT'
  ).split(' ')
)
export const METAL_CODES = new Set(['XAU', 'XAG', 'XPT', 'XPD'])
const DOLLARS = new Set(['USDT', 'USDC', 'FDUSD'])

// "EURUSD=X", "JPY=X" (US dollar in yens), "EUR/USD", "EURUSDT" -> the two currencies. The first may be a metal
// ("XAU/USD"). null when it is anything else, a coin included.
export function currencyPair(providerId: string, symbol: string): [string, string] | null {
  const s = symbol.trim().toUpperCase()
  const crypto = isCryptoSource(providerId)
  const equities = /^([A-Z]{3})([A-Z]{3})?=X$/.exec(s)
  // glued codes only where they cannot be a listed company
  const other = (
    crypto
      ? /^([A-Z]{3})[-/_]?([A-Z]{3,5})$/
      : providerId === 'ecb'
        ? /^([A-Z]{3})([A-Z]{3})$/
        : /^([A-Z]{3})\/([A-Z]{3})$/
  ).exec(s)
  const [base, quote] = equities
    ? equities[2]
      ? [equities[1], equities[2]]
      : ['USD', equities[1]]
    : other
      ? [other[1], other[2]]
      : ['', '']
  const known =
    (CURRENCIES.has(base) || METAL_CODES.has(base)) &&
    (CURRENCIES.has(quote) || (crypto && DOLLARS.has(quote)))
  return known ? [base, quote] : null
}

// "GC=F", "GCZ26.CMX" -> the root of the future ("GC"), or null
export const futureRoot = (symbol: string): string | null =>
  /^([A-Z0-9]{1,4})=F$/.exec(symbol)?.[1] ??
  /^([A-Z0-9]{1,3})[FGHJKMNQUVXZ]\d{2}\.(CMX|NYM|CBT|CME|NYB)$/.exec(symbol)?.[1] ??
  null
// Futures on a coin show the coin
const COIN_FUTURES: Record<string, string> = {
  BTC: 'BTC',
  MBT: 'BTC',
  ETH: 'ETH',
  MET: 'ETH',
  SOL: 'SOL',
  XRP: 'XRP'
}

export function logoTarget(providerId: string, symbol: string): LogoTarget | null {
  const sym = symbol.trim().toUpperCase()
  if (!sym || currencyPair(providerId, sym)) return null
  const tradfi = providerId === HYPERLIQUID ? tradfiBase(sym) : null
  if (tradfi) return tradfi in TRADFI_NAMES ? null : { kind: 'stock', symbol: tradfi }
  if (CRYPTO_SOURCES.has(providerId)) {
    const base = cryptoBase(sym)
    const share = providerId === 'binance' && base ? STOCK_TOKENS[base] : undefined
    if (share) return { kind: 'stock', symbol: share }
    return base ? { kind: 'crypto', base } : null
  }
  // the market caps source also has the price of two coins; its other series are aggregates and shares
  if (providerId === 'cryptocap' && /^(BTC|ETH)USD$/.test(sym))
    return { kind: 'crypto', base: sym.slice(0, 3) }
  if (!STOCK_SOURCES.has(providerId)) return null
  // Equities crypto ("BTC-USD"), Alpaca crypto ("BTC/USD")
  const pair = /^([A-Z0-9]{2,12})[-/](USD|USDT|USDC|EUR|GBP|JPY|CAD|AUD|BTC|ETH)$/.exec(sym)
  if (pair) {
    // Equities tells coins of the same ticker apart with a number: "UNI7083-USD"
    const base = providerId === 'equities' ? pair[1].replace(/(?<=[A-Z])\d{4,5}$/, '') : pair[1]
    return { kind: 'crypto', base: ALIASES[base] ?? base }
  }
  const root = futureRoot(sym)
  if (root) return COIN_FUTURES[root] ? { kind: 'crypto', base: COIN_FUTURES[root] } : null
  // indices (^GSPC, 000001.SS, DX-Y.NYB), currencies (EURUSD=X), calculated: no company behind them
  if (/^000\d{3}\.SS$|^399\d{3}\.SZ$|\.NYB$/.test(sym)) return null
  if (/[\^=]/.test(sym) || !/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(sym)) return null
  // share classes: "BRK.B" on the US sources, "BRK-B" on Equities (whose tickers the logo search knows)
  const stock = providerId === 'equities' ? sym : sym.replace(/\.([A-Z])$/, '-$1')
  return { kind: 'stock', symbol: stock }
}

export const logoKey = (t: LogoTarget): string =>
  t.kind === 'stock' ? `stock:${t.symbol}` : `crypto:${t.base}`
