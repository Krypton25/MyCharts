import { BINANCE_INTERVALS, klines } from './binance'
import { makeExchange } from './exchange'
import { getJson } from './util'

// Binance USD-M futures (perpetual and quarterly contracts). Public endpoints, no key.
const BASE_URL = 'https://fapi.binance.com'

export const binanceFutures = makeExchange({
  id: 'binancefutures',
  name: 'Binance Futures',
  intervals: BINANCE_INTERVALS,
  pageSize: 1500,
  page: klines((path) => getJson(BASE_URL + path), '/fapi/v1/klines'),
  quotes: ['USDT', 'USDC'],
  search: {
    download: async () => {
      const data = (await getJson(`${BASE_URL}/fapi/v1/exchangeInfo`)) as {
        symbols?: {
          symbol: string
          status: string
          contractType: string
          baseAsset: string
          quoteAsset: string
        }[]
      }
      return (data.symbols ?? [])
        .filter((s) => s.status === 'TRADING')
        .map((s) => {
          // TRADIFI_PERPETUAL: stocks, metals, oil, currencies
          const perpetual = s.contractType.endsWith('PERPETUAL')
          return {
            symbol: s.symbol,
            name: `${s.baseAsset} / ${s.quoteAsset}${perpetual ? ' Perpetual' : ' Delivery'}`,
            exchange: 'Binance Futures',
            type: perpetual ? 'Perpetual' : 'Futures',
            quoteType: s.quoteAsset
          }
        })
    }
  }
})
