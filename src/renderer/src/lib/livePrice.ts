import { livePriceVia, type LivePrice } from '../../../shared/livePrice'

export type { LivePrice }

// Real-time price of a symbol, asked through the window's api (shared/livePrice.ts)
export const livePrice = (
  providerId: string,
  symbol: string,
  sinceMs?: number
): Promise<LivePrice | null> =>
  livePriceVia((req) => window.api.getLiveCandles(req), providerId, symbol, sinceMs)
