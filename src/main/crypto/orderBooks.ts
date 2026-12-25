import { binanceJson } from '../providers/binance'
import { getJson } from '../providers/util'
import { asNumber, asRecord } from '../../shared/values'

// Books of bitcoin (spot, USD / USDT) added up by liquidations.ts: public endpoints without a key
const num = (v: unknown): number => asNumber(v) ?? 0
type Level = [number, number] // price, BTC
export interface VenueBook {
  bids: Level[]
  asks: Level[]
}
const levels = (raw: unknown): Level[] =>
  Array.isArray(raw)
    ? raw
        .map((r) => [num((r as unknown[])[0]), num((r as unknown[])[1])] as Level)
        .filter((l) => l[0] > 0 && l[1] > 0)
    : []

export const VENUES: { name: string; load: () => Promise<VenueBook> }[] = [
  {
    name: 'Binance',
    load: async () => {
      const r = asRecord(await binanceJson('/api/v3/depth?symbol=BTCUSDT&limit=1000'))
      return { bids: levels(r.bids), asks: levels(r.asks) }
    }
  },
  {
    name: 'Bitstamp',
    load: async () => {
      const r = asRecord(await getJson('https://www.bitstamp.net/api/v2/order_book/btcusd/'))
      return { bids: levels(r.bids), asks: levels(r.asks) }
    }
  }
]
