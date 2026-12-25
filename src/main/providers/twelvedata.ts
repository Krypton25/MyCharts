import type { SymbolMatch, Timeframe } from '../../shared/types'
import { barSeconds } from '../../shared/timeframes'
import { getKeys, hasKeys } from './keys'
import type { CandleBatch, DataProvider } from './types'
import { TokenBucket, UnknownSymbolError, cleanCandles, getJson } from './util'

// Twelve Data: stocks, ETFs, forex, indices, commodities, crypto. Free plan: 8 calls per minute, 800 per day,
// data of the free plan can be delayed. Needs a (free) API key: Settings.
const BASE_URL = 'https://api.twelvedata.com'
const MAX_OUTPUT = 5000
const FIELDS = ['apiKey']
const bucket = new TokenBucket(8, 60_000) // free plan: 8 calls per minute

const INTERVALS: Partial<Record<Timeframe, string>> = {
  '1m': '1min',
  '5m': '5min',
  '15m': '15min',
  '30m': '30min',
  '1h': '1h',
  '2h': '2h',
  '4h': '4h',
  '1d': '1day',
  '1w': '1week',
  '1M': '1month'
}

const key = (): string => {
  const k = getKeys('twelvedata', FIELDS)
  if (!k) throw new Error('Twelve Data: API key missing (Settings > Market data)')
  return k.apiKey
}

async function call(
  path: string,
  params: Record<string, string>
): Promise<Record<string, unknown>> {
  const apikey = key()
  await bucket.take()
  const res = (await getJson(
    `${BASE_URL}${path}?${new URLSearchParams({ ...params, apikey })}`
  )) as Record<string, unknown>
  if (res.status === 'error') {
    const code = Number(res.code)
    const message = String(res.message ?? 'error')
    if ((code === 400 || code === 404) && /symbol|not found|figi/i.test(message))
      throw new UnknownSymbolError(message)
    if (code === 429) throw new Error('Twelve Data: rate limit reached, try again in a minute')
    throw new Error(`Twelve Data: ${message}`)
  }
  return res
}

// "2024-05-06 15:30:00" or "2024-05-06" (the request asks for UTC) -> seconds
function parseTime(s: string): number {
  const iso = s.length <= 10 ? `${s}T00:00:00Z` : `${s.replace(' ', 'T')}Z`
  return Math.floor(Date.parse(iso) / 1000)
}

const fmtTime = (sec: number): string =>
  new Date(sec * 1000).toISOString().slice(0, 19).replace('T', ' ')

async function fetchSeries(
  symbol: string,
  interval: string,
  outputsize: number,
  endTime?: number
): Promise<CandleBatch> {
  const params: Record<string, string> = {
    symbol,
    interval,
    outputsize: String(outputsize),
    timezone: 'UTC',
    order: 'DESC'
  }
  if (endTime !== undefined) params.end_date = fmtTime(endTime)
  const res = await call('/time_series', params)
  const values = (res.values as Record<string, string>[] | undefined) ?? []
  const candles = cleanCandles(
    values.map((v) => ({
      time: parseTime(v.datetime),
      open: Number(v.open),
      high: Number(v.high),
      low: Number(v.low),
      close: Number(v.close),
      volume: Number(v.volume ?? 0) || 0
    }))
  )
  return { candles, hasMore: values.length >= outputsize }
}

// Search results are kept for a while: every search costs one of the 8 calls of the minute
const searchCache = new Map<string, { at: number; results: SymbolMatch[] }>()
const SEARCH_TTL_MS = 10 * 60 * 1000

export const twelvedata: DataProvider = {
  id: 'twelvedata',
  name: 'Twelve Data',
  timeframes: Object.keys(INTERVALS) as Timeframe[],
  keyFields: [{ id: 'apiKey', label: 'API key' }],
  isConfigured: () => hasKeys('twelvedata', FIELDS),
  async searchSymbols(query, limit): Promise<SymbolMatch[]> {
    const q = query.trim()
    if (!q) return []
    const hit = searchCache.get(q.toLowerCase())
    if (hit && Date.now() - hit.at < SEARCH_TTL_MS) return hit.results.slice(0, limit)
    const res = await call('/symbol_search', { symbol: q, outputsize: String(Math.max(limit, 15)) })
    const rows =
      (res.data as
        | {
            symbol: string
            instrument_name?: string
            exchange?: string
            instrument_type?: string
            currency?: string
          }[]
        | undefined) ?? []
    const results: SymbolMatch[] = rows.map((r) => ({
      symbol: r.symbol.toUpperCase(),
      name: r.instrument_name,
      exchange: r.exchange,
      type: r.instrument_type,
      quoteType: r.currency
    }))
    searchCache.set(q.toLowerCase(), { at: Date.now(), results })
    return results.slice(0, limit)
  },
  async getCandles(symbol, timeframe, options = {}) {
    const { maxCandles = 5000, before, since } = options
    const interval = INTERVALS[timeframe]
    if (!interval) throw new Error(`Twelve Data does not support timeframe ${timeframe}`)
    if (since !== undefined) {
      const missing = (Date.now() / 1000 - since) / (barSeconds(timeframe) ?? 60)
      const size = Math.min(MAX_OUTPUT, maxCandles, Math.max(30, Math.ceil(missing) + 5))
      const batch = await fetchSeries(symbol, interval, size)
      const first = batch.candles[0]
      return {
        candles: batch.candles.filter((c) => c.time >= since),
        hasMore: false,
        gap: batch.hasMore && first !== undefined && first.time > since
      }
    }
    // end_date is inclusive: stop one second before the oldest candle already loaded
    return fetchSeries(
      symbol,
      interval,
      Math.min(MAX_OUTPUT, maxCandles),
      before !== undefined ? before - 1 : undefined
    )
  }
}
