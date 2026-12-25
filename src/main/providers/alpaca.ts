import type { Candle, Timeframe } from '../../shared/types'
import { getKeys, hasKeys } from './keys'
import { listSearch } from './listSearch'
import type { CandleBatch, DataProvider } from './types'
import { HttpError, UnknownSymbolError, getJson, rankByQuery } from './util'

// Alpaca market data, free plan: US stocks and ETFs, 200 calls per minute. The whole market (SIP feed) since 2016, except
// its last 15 minutes, which only the IEX exchange gives for free (a small part of the volume). Needs the key id and the secret of a (free) Alpaca account: Settings.
export const ALPACA_DATA_URL = 'https://data.alpaca.markets'
export const ALPACA_TRADING_URL = 'https://paper-api.alpaca.markets'
const PAGE_LIMIT = 10_000
const FIRST_DATE = Date.UTC(2016, 0, 1) / 1000 // oldest data of the free plan
const FIELDS = ['keyId', 'secret']

const FRAMES: Partial<Record<Timeframe, string>> = {
  '1m': '1Min',
  '5m': '5Min',
  '15m': '15Min',
  '30m': '30Min',
  '1h': '1Hour',
  '2h': '2Hour',
  '4h': '4Hour',
  '1d': '1Day',
  '1w': '1Week',
  '1M': '1Month'
}

function headers(): Record<string, string> {
  const k = getKeys('alpaca', FIELDS)
  if (!k) throw new Error('Alpaca: API keys missing (Settings > Market data)')
  return { 'APCA-API-KEY-ID': k.keyId, 'APCA-API-SECRET-KEY': k.secret, accept: 'application/json' }
}

// Any other question with the same key (main/market/alpacaMarket.ts)
export async function alpacaJson(url: string): Promise<unknown> {
  try {
    return await getJson(url, { headers: headers() })
  } catch (e) {
    if (e instanceof HttpError && e.status === 403)
      throw new Error('Alpaca refused: this is not part of the plan of this key', { cause: e })
    throw e
  }
}

interface Bar {
  t: string
  o: number
  h: number
  l: number
  c: number
  v: number
  vw?: number // volume-weighted average price
}

// Daily and longer bars come stamped at midnight New York (04:00 or 05:00 UTC): the app dates them at midnight UTC of
// their day, like the other sources
const DAILY_FRAMES = new Set(['1Day', '1Week', '1Month'])
const toCandle = (b: Bar, daily: boolean): Candle => ({
  time: daily
    ? Math.floor(Date.parse(b.t) / 86_400_000) * 86400
    : Math.floor(Date.parse(b.t) / 1000),
  open: b.o,
  high: b.h,
  low: b.l,
  close: b.c,
  volume: b.v,
  ...(b.vw === undefined ? {} : { quoteVolume: b.vw * b.v })
})

// The latest bars from `start` on, `limit` at most (before `end` when given). The answer may come in several pages.
async function fetchBack(
  symbol: string,
  timeframe: string,
  limit: number,
  feed: 'sip' | 'iex',
  start: string,
  end?: number // seconds, included
): Promise<{ bars: Bar[]; hasMore: boolean }> {
  const bars: Bar[] = []
  let token: string | null | undefined
  do {
    const query = new URLSearchParams({
      timeframe,
      adjustment: 'split',
      feed,
      sort: 'desc',
      start,
      limit: String(Math.min(PAGE_LIMIT, limit - bars.length)),
      ...(end !== undefined ? { end: new Date(end * 1000).toISOString() } : {}),
      ...(token ? { page_token: token } : {})
    })
    try {
      const res = (await getJson(
        `${ALPACA_DATA_URL}/v2/stocks/${encodeURIComponent(symbol)}/bars?${query}`,
        { headers: headers() }
      )) as { bars?: Bar[] | null; next_page_token?: string | null }
      bars.push(...(res.bars ?? []))
      token = res.next_page_token
    } catch (e) {
      if (e instanceof HttpError && [400, 404, 422].includes(e.status))
        throw new UnknownSymbolError(`Unknown symbol: ${symbol}`)
      throw e
    }
  } while (token && bars.length < limit)
  return { bars: bars.reverse(), hasMore: !!token }
}

const SIP_DELAY_SEC = 16 * 60 // 15 minutes, and a clock that may be a little off
const FRAME_SEC: Record<string, number> = {
  '1Min': 60,
  '5Min': 300,
  '15Min': 900,
  '30Min': 1800,
  '1Hour': 3600,
  '2Hour': 7200,
  '4Hour': 14_400,
  '1Day': 86_400,
  '1Week': 7 * 86_400,
  '1Month': 31 * 86_400
}

// The bar both feeds have: the market up to 15 minutes ago, then where IEX trades now
const joined = (sip: Bar, iex: Bar): Bar => ({
  ...sip,
  h: Math.max(sip.h, iex.h),
  l: Math.min(sip.l, iex.l),
  c: iex.c
})

// The whole market, completed by IEX for the minutes it does not give yet
async function market(
  symbol: string,
  timeframe: string,
  limit: number,
  from: number,
  before?: number
): Promise<CandleBatch> {
  const now = Math.floor(Date.now() / 1000)
  const border = now - SIP_DELAY_SEC
  const iso = (sec: number): string => new Date(sec * 1000).toISOString()
  const recent = before === undefined || before > border
  const [sip, iex] = await Promise.all([
    from < border
      ? fetchBack(symbol, timeframe, limit, 'sip', iso(from), Math.min(border, (before ?? now) - 1))
      : { bars: [], hasMore: false },
    recent
      ? fetchBack(
          symbol,
          timeframe,
          limit,
          'iex',
          iso(Math.max(from, border - FRAME_SEC[timeframe])),
          before && before - 1
        )
      : { bars: [], hasMore: false }
  ])
  const last = sip.bars.at(-1)
  const shared = last && iex.bars.find((b) => b.t === last.t)
  const later = iex.bars.filter((b) => !last || b.t > last.t)
  const bars = [
    ...sip.bars.slice(0, shared ? -1 : undefined),
    ...(last && shared ? [joined(last, shared)] : []),
    ...later
  ]
  const daily = DAILY_FRAMES.has(timeframe)
  return {
    candles: bars.slice(-limit).map((b) => toCandle(b, daily)),
    hasMore: sip.hasMore || bars.length > limit
  }
}

// --- Symbols: the list of assets is downloaded once ---
const search = listSearch({
  ttlMs: 12 * 3600 * 1000,
  download: async () => {
    const rows = (await getJson(
      `${ALPACA_TRADING_URL}/v2/assets?status=active&asset_class=us_equity`,
      { headers: headers() },
      60_000
    )) as {
      symbol: string
      name?: string
      exchange?: string
      tradable?: boolean
    }[]
    return rows
      .filter((r) => r.tradable !== false)
      .map((r) => ({
        symbol: r.symbol,
        name: r.name ?? '',
        exchange: r.exchange ?? '',
        type: 'US stock'
      }))
  },
  // The symbol first; the name too when the text is longer than a few letters
  rank: (items, q) => {
    const up = q.toUpperCase()
    const byName =
      q.length >= 3
        ? items.filter((a) => a.name?.toUpperCase().includes(up) && !a.symbol.includes(up))
        : []
    return [...rankByQuery(items, q, (a) => a.symbol), ...byName]
  }
})

export const alpaca: DataProvider = {
  id: 'alpaca',
  quoteVolume: true,
  name: 'Alpaca',
  timeframes: Object.keys(FRAMES) as Timeframe[],
  keyFields: [
    { id: 'keyId', label: 'Key ID' },
    { id: 'secret', label: 'Secret key' }
  ],
  isConfigured: () => hasKeys('alpaca', FIELDS),
  ...search,
  async getCandles(symbol, timeframe, options = {}) {
    const { maxCandles = 5000, before, since } = options
    const sym = symbol.toUpperCase()
    const frame = FRAMES[timeframe]
    if (!frame) throw new Error(`Alpaca does not support timeframe ${timeframe}`)
    if (since === undefined) return market(sym, frame, maxCandles, FIRST_DATE, before)
    // a little further back: the bars that came from IEX get the volume of the whole market
    const batch = await market(sym, frame, maxCandles, since - 2 * SIP_DELAY_SEC)
    return { ...batch, hasMore: false, gap: batch.hasMore }
  }
}
