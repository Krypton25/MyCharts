import { isIntraday, timeframeSeconds } from './timeframes'
import type { Timeframe } from '../../../shared/types'

// How late the figures on screen are. Two different things are shown:
//   - the delay the source itself announces for its free data (a fixed number, below)
//   - how old the last bar is compared with the timeframe, which is what is actually on screen
// Nothing is guessed from the market calendar: a closed market simply has an old last bar, and the badge says so
// with its tooltip rather than pretending the data is late.

// Delay of the free plan of each source, in minutes (0 = real time). Sources not listed announce nothing.
export const PROVIDER_DELAY_MIN: Record<string, number> = {
  equities: 0, // per symbol: the delay Equities announces in each answer (US stocks real time, Toronto 15 min…), see announcedMin
  alpaca: 0, // the last 15 minutes come from IEX, live
  twelvedata: 0,
  iex: 1440, // the exchange publishes a day during the next night
  binance: 0,
  binancefutures: 0,
  hyperliquid: 0,
  bitstamp: 0,
  bybit: 0,
  okx: 0,
  mexc: 0,
  gate: 0,
  btse: 0,
  kraken: 0,
  dexpools: 1, // pools are indexed from the chain, about a minute late
  coins: 2, // the coin table is recomputed every minute or two
  cryptocap: 2,
  onchain: 60, // on-chain indicators: one point a day, published with a lag
  macro: 1440 // macro series: daily to monthly, published with a delay of their own
}

export const providerDelayMin = (providerId: string): number => PROVIDER_DELAY_MIN[providerId] ?? 0

// Minutes between the end of the last bar and now. 0 when the bar is the one in progress.
export function barLateMin(
  lastBarTime: number | undefined,
  timeframe: Timeframe,
  now = Date.now()
): number {
  if (lastBarTime === undefined) return 0
  const step = timeframeSeconds(timeframe) ?? 60
  const late = Math.floor(now / 1000) - (lastBarTime + step)
  return late > 0 ? Math.floor(late / 60) : 0
}

export const delayLabel = (minutes: number): string => {
  if (minutes < 60) return `${minutes} min`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h`
  return `${Math.floor(minutes / 1440)} d`
}

// What the chart shows next to the date. null = nothing worth saying (real-time source, bar in progress).
export function chartDelay(
  providerId: string,
  lastBarTime: number | undefined,
  timeframe: Timeframe,
  now = Date.now(),
  announcedMin?: number, // what the source said for this very symbol, when it says it
  inSession = true // false outside the regular session of a stock (pre / post / closed): an old bar is not a delay then
): { text: string; announced: number; late: number } | null {
  const announced = announcedMin ?? providerDelayMin(providerId)
  const late = inSession ? barLateMin(lastBarTime, timeframe, now) : 0
  // an old bar is only worth a badge on an intraday chart: on a daily one it just means the market is closed
  const show =
    announced > 0 ||
    (isIntraday(timeframe) &&
      late >= Math.max(2, Math.ceil(((timeframeSeconds(timeframe) ?? 60) / 60) * 1.5)))
  if (!show) return null
  const minutes = Math.max(announced, late)
  return { text: delayLabel(minutes), announced, late }
}
