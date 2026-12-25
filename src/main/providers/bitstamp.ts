import type { Candle, Timeframe } from '../../shared/types'
import { asArray, asRecord } from '../../shared/values'
import { fromDaily } from './aggregate'
import { makeExchange } from './exchange'
import type { PageRange } from './pageBack'
import type { DataProvider } from './types'
import { HttpError, Spacer, UnknownSymbolError, getJson } from './util'

// Bitstamp spot, public REST, no key: coins against real dollars and euros, bitcoin since 2011. Symbols are written like
// their pair (BTCUSD, ETHEUR). 1,000 candles a request, from the newest back.
const BASE_URL = 'https://www.bitstamp.net/api/v2'
const PAGE = 1000
const spacer = new Spacer(200) // far under their limit (400 requests a second, 10,000 every 10 minutes)

// step in seconds
const INTERVALS: Partial<Record<Timeframe, number>> = {
  '1m': 60,
  '3m': 180,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '2h': 7200,
  '4h': 14400,
  '6h': 21600,
  '12h': 43200,
  '1d': 86400,
  '3d': 259200
}

async function call(path: string): Promise<unknown> {
  await spacer.wait()
  try {
    return await getJson(`${BASE_URL}/${path}`)
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) throw new UnknownSymbolError('Unknown pair')
    throw e
  }
}

const toCandle = (raw: unknown): Candle => {
  const r = asRecord(raw)
  return {
    time: Number(r.timestamp),
    open: Number(r.open),
    high: Number(r.high),
    low: Number(r.low),
    close: Number(r.close),
    volume: Number(r.volume)
  }
}

async function ohlc(pair: string, step: number, { end, limit }: PageRange): Promise<Candle[]> {
  const query = new URLSearchParams({ step: String(step), limit: String(limit) })
  if (end !== undefined) query.set('end', String(end))
  const raw = asRecord(await call(`ohlc/${encodeURIComponent(pair.toLowerCase())}/?${query}`))
  return asArray(asRecord(raw.data).ohlc)
    .map(toCandle)
    .filter((c) => c.close > 0 && (end === undefined || c.time <= end))
}

const native = makeExchange({
  id: 'bitstamp',
  name: 'Bitstamp',
  intervals: INTERVALS,
  pageSize: PAGE,
  quoteVolume: false,
  page: ohlc,
  quotes: ['USD', 'EUR', 'GBP', 'BTC', 'USDT', 'USDC'],
  search: {
    clean: (q) => q.replace(/[/_-]/g, ''),
    download: async () =>
      asArray(await call('markets/'))
        .map(asRecord)
        .filter((m) => m.trading === 'Enabled' && m.market_type === 'SPOT')
        .map((m) => ({
          symbol: String(m.market_symbol).toUpperCase(),
          name: String(m.name).replace('/', ' / '),
          exchange: 'Bitstamp',
          type: 'Crypto spot',
          quoteType: String(m.counter_currency)
        }))
  }
})

// Weeks and months are made here from the days (about 5,600 since 2011)
const EVERY_DAY = 10_000
export const bitstamp: DataProvider = {
  ...native,
  timeframes: [...native.timeframes, '1w', '1M'],
  async getCandles(symbol, timeframe, options = {}) {
    if (timeframe !== '1w' && timeframe !== '1M')
      return native.getCandles(symbol, timeframe, options)
    const { before, since } = options
    const days = await native.getCandles(symbol, '1d', { before, maxCandles: EVERY_DAY })
    return {
      candles: fromDaily(days.candles, timeframe).filter(
        (c) => since === undefined || c.time >= since
      ),
      hasMore: days.hasMore
    }
  }
}
