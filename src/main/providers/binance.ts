import type { Candle, SymbolMatch, Timeframe } from '../../shared/types'
import { makeExchange } from './exchange'
import type { PageRange } from './pageBack'
import { HttpError, UnknownSymbolError, getJson } from './util'

// Two public endpoints: api.binance.com is refused in some countries (HTTP 451), the second one is not.
const BASE_URLS = ['https://api.binance.com', 'https://data-api.binance.vision']

export async function binanceJson(path: string): Promise<unknown> {
  let lastError: unknown
  for (const base of BASE_URLS) {
    try {
      return await getJson(`${base}${path}`)
    } catch (e) {
      if (e instanceof HttpError && e.status === 400) throw e // a wrong parameter: no point trying the other server
      lastError = e
    }
  }
  throw lastError
}

// Row: [open time ms, open, high, low, close, volume, close time, quote volume, ...], oldest first (spot and futures)
export const toCandle = (r: unknown[]): Candle => ({
  time: Math.floor(Number(r[0]) / 1000),
  open: Number(r[1]),
  high: Number(r[2]),
  low: Number(r[3]),
  close: Number(r[4]),
  volume: Number(r[5]),
  quoteVolume: Number(r[7])
})

// Timeframes Binance serves directly (their names match ours)
const NATIVE = ['1m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1d', '1w', '1M'] as const
export const BINANCE_INTERVALS = Object.fromEntries(NATIVE.map((tf) => [tf, tf])) as Partial<
  Record<Timeframe, string>
>

export const klines =
  (get: (path: string) => Promise<unknown>, path: string) =>
  async (symbol: string, interval: string, { end, limit }: PageRange): Promise<Candle[]> => {
    const params = new URLSearchParams({ symbol, interval, limit: String(limit) })
    if (end !== undefined) params.set('endTime', String(end * 1000 + 999))
    try {
      return ((await get(`${path}?${params}`)) as unknown[][]).map(toCandle)
    } catch (e) {
      if (e instanceof HttpError && e.status === 400)
        throw new UnknownSymbolError(`Unknown symbol: ${symbol}`)
      throw e
    }
  }

// Quote currencies we recognise at the end of a pair name (used for the filter and the readable name)
const QUOTES = ['FDUSD', 'USDT', 'USDC', 'BTC', 'ETH', 'BNB', 'EUR', 'TRY', 'BRL', 'GBP', 'JPY']

function toMatch(symbol: string): SymbolMatch {
  const quote = QUOTES.find((q) => symbol.length > q.length && symbol.endsWith(q))
  return {
    symbol,
    name: quote ? `${symbol.slice(0, -quote.length)} / ${quote}` : undefined,
    exchange: 'Binance',
    type: 'Crypto spot',
    quoteType: quote
  }
}

export const binance = makeExchange({
  id: 'binance',
  name: 'Binance',
  intervals: BINANCE_INTERVALS,
  pageSize: 1000,
  page: klines(binanceJson, '/api/v3/klines'),
  quotes: ['USDT', 'USDC', 'FDUSD', 'BTC', 'ETH', 'BNB', 'EUR'],
  search: {
    download: async () =>
      ((await binanceJson('/api/v3/ticker/price')) as { symbol: string }[]).map((r) =>
        toMatch(r.symbol)
      ),
    // Starts with the text first, then the USDT pairs, then the shorter names
    rank: (items, query) => {
      const q = query.toUpperCase()
      const usdt = (m: SymbolMatch): number => Number(q !== '' && m.symbol.endsWith('USDT'))
      return items
        .filter((m) => m.symbol.includes(q))
        .sort(
          (a, b) =>
            Number(b.symbol.startsWith(q)) - Number(a.symbol.startsWith(q)) ||
            usdt(b) - usdt(a) ||
            (q ? a.symbol.length - b.symbol.length : 0) ||
            a.symbol.localeCompare(b.symbol)
        )
    }
  }
})
