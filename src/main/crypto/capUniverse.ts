import { binance } from '../providers/binance'
import { COPIES } from '../../shared/cryptoSymbol'
import type { Candle } from '../../shared/types'
import type { CapsCheck } from '../../shared/caps'
import { coinTable, type CoinRow } from './cryptoMarket'
import { DAY, dayOf } from './onchainCommon'
import {
  assetCaps,
  capHistories,
  earlyDays,
  forgetHistory,
  historyProgress,
  type AssetCap,
  type EarlyDays
} from './coinMetrics'

// Where the market cap indices (cryptocap.ts) take the daily capitalisation of each coin: the figures of Coin Metrics
// for the biggest coins of today, since June 2019, and for the day under way their supply times the price on Binance.
// Coins that were big and are gone are missing from the old totals. One value a day: a bar runs from the day before to it.

export interface Member {
  coin: CoinRow
  candles: Candle[]
}
export interface Universe {
  coins: CoinRow[]
  members: Member[]
  missing: CoinRow[]
}
type DailyReader = (symbol: string, maxAgeSec: number) => Promise<Candle[]>
let readDaily: DailyReader = async (symbol) =>
  (await binance.getCandles(symbol, '1d', { maxCandles: 4000 })).candles
export function setCapDailyReader(reader: DailyReader): void {
  readDaily = reader
}
export const FRESH_AGE_SEC = 3600
export const pairCandles = (symbol: string): Promise<Candle[]> => readDaily(symbol, FRESH_AGE_SEC)

const UNIVERSE = 200 // the ones after weigh less than a thousandth of the total

// A wrapped or staked copy would count its coin twice. Ranked again without them.
export async function countedCoins(): Promise<CoinRow[]> {
  return (await coinTable())
    .filter((c) => !COPIES.has(c.symbol))
    .slice(0, UNIVERSE)
    .map((c, i) => ({ ...c, rank: i + 1 }))
}

const toCandles = (points: [number, number][]): Candle[] =>
  points.slice(1).map(([time, close], i) => {
    const open = points[i][1]
    return {
      time,
      open,
      high: Math.max(open, close),
      low: Math.min(open, close),
      close,
      volume: 0
    }
  })

export async function buildUniverse(_maxAgeSec: number): Promise<Universe> {
  const coins = await countedCoins()
  const assets = new Map((await assetCaps()).map((a) => [a.asset, a]))
  const histories = await capHistories(
    coins.map((c) => assets.get(c.id)).filter((a): a is AssetCap => a !== undefined)
  )
  const today = dayOf(Date.now() / 1000)
  const members: Member[] = []
  const missing: CoinRow[] = []
  for (const coin of coins) {
    const points = histories.get(coin.id) ?? []
    const last = points[points.length - 1]
    if (points.length < 2) {
      missing.push(coin)
      continue
    }
    // the days not published yet: the live value today, the last known one in between
    const live: [number, number][] = []
    if (coin.marketCap !== null && today - last[0] <= 4 * DAY)
      for (let t = last[0] + DAY; t <= today; t += DAY)
        live.push([t, t === today ? coin.marketCap : last[1]])
    members.push({ coin, candles: toCandles([...points, ...live]) })
  }
  return { coins, members, missing }
}

// The years of bitcoin and ether before the universe starts
let early: EarlyDays = {}
export function capHistory(coin: CoinRow, field: 'points' | 'price' = 'points'): Candle[] | null {
  const points = early[coin.symbol]?.[field]
  return points && points.length > 1 ? toCandles(points) : null
}
export async function completeUniverse(_built: Universe, forget: () => void): Promise<boolean> {
  if (Object.keys(early).length > 0) return false
  try {
    early = await earlyDays()
    forget()
  } catch {
    // asked again at the next build
  }
  return false
}

export const fillProgress = historyProgress

export function forgetCaps(full: boolean): void {
  if (full) forgetHistory()
}

// No source of this edition publishes figures of the whole market
export const capReference = async (): Promise<CapsCheck['reference']> => undefined
