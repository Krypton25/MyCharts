import type { Candle, CandlesResponse } from './types'

// Volume in the quote currency (USDT for BTCUSDT). Most exchanges send it with each bar (Candle.quoteVolume);
// otherwise it is estimated: volume x typical price (high + low + close) / 3.

const typical = (c: Candle): number => (c.high + c.low + c.close) / 3

// Sources whose `volume` is already in the quote currency: BTSE, DEX pools (US dollars) and the crypto pairs of
// Equities (BTC-USD, ETH-BTC; not the share classes, BRK-B)
const EQUITIES_PAIR = /-(USD|EUR|GBP|CAD|AUD|JPY|CHF|CNY|HKD|INR|KRW|BRL|RUB|BTC|ETH|USDT|USDC)$/i
export const volumeInQuote = (providerId: string, symbol: string): boolean =>
  providerId === 'btse' ||
  providerId === 'dexpools' ||
  (providerId === 'equities' && EQUITIES_PAIR.test(symbol))

// The answer of such a source: its volume is the quote volume, the base volume is the estimate
export function withQuoteUnits(
  providerId: string,
  symbol: string,
  res: CandlesResponse
): CandlesResponse {
  if (!res.ok || !volumeInQuote(providerId, symbol)) return res
  return {
    ...res,
    candles: res.candles.map((c) => {
      const price = typical(c)
      return { ...c, quoteVolume: c.volume, baseVolume: price > 0 ? c.volume / price : 0 }
    })
  }
}

// Quote volume of two bars merged into one: unknown as soon as one of them has none
export const sumQuote = (a: Candle, b: Candle): number | undefined =>
  a.quoteVolume === undefined || b.quoteVolume === undefined
    ? undefined
    : a.quoteVolume + b.quoteVolume

// Fixes the quote volume of a bar whose prices are about to be replaced by something else (market cap)
export const keepQuote = (c: Candle): Candle =>
  c.quoteVolume !== undefined
    ? c
    : { ...c, quoteVolume: c.volume * typical(c), quoteEstimated: true }

export interface VolumeOf {
  value: number
  estimated: boolean
}
export const quoteVolumeOf = (c: Candle): VolumeOf =>
  c.quoteVolume !== undefined
    ? { value: c.quoteVolume, estimated: c.quoteEstimated === true }
    : { value: c.volume * typical(c), estimated: true }
export const baseVolumeOf = (c: Candle): VolumeOf =>
  c.baseVolume !== undefined
    ? { value: c.baseVolume, estimated: true }
    : { value: c.volume, estimated: false }
