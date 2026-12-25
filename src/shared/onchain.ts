// Bitcoin network state and on-chain indicators (the ₿ panel).
// Everything comes from free sources that need no key; the values are kept in the market-data database
// because the on-chain ones are limited to a handful of requests a day.

export interface OnchainSnapshot {
  asOf: number // ms
  blockHeight?: number
  hashrate?: number // EH/s, 7-day average
  difficulty?: number
  difficultyChangePct?: number // expected change at the next retarget
  retargetInBlocks?: number
  retargetInDays?: number
  halvingInBlocks?: number
  halvingInDays?: number
  subsidy?: number // BTC paid to the miner of a block, fees excluded
  feePerBlock?: number // BTC of fees in a block, average of the last 144
  feeFastest?: number // sat/vB
  feeHour?: number // sat/vB
  mempoolCount?: number
  mempoolVsize?: number // vMB waiting
  avgBlockSize?: number // MB, average of the last blocks
  priceUsd?: number
  fearGreed?: number // 0-100
  fearGreedLabel?: string
  // v3.15
  avgBlockMinutes?: number // average time between blocks since the last retarget
  feeEconomy?: number // sat/vB
  hashpriceUsd?: number // miner revenue per PH/s per day, USD
  minerRevenueUsd?: number // per day, subsidy + fees, USD
  feeSharePct?: number // fees in the miner revenue, %
  productionCost?: number // electricity cost of one bitcoin, USD (same model as the Production cost card)
  supplyMined?: number // BTC issued so far
  halvingDate?: number // ms, estimate at 10 minutes a block
  lightningCapacity?: number // BTC in public channels
  lightningChannels?: number
  topPools?: { name: string; share: number }[] // last week, % of blocks
  errors: string[] // sources that did not answer (the rest is still shown)
}

// Halving dates (UTC): the four-year cycles are counted from them
export const HALVINGS = ['2012-11-28', '2016-07-09', '2020-05-11', '2024-04-20', '2028-04-01'].map(
  (d) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 1000)
)

// Crypto market as a whole (the "market overview" of the aggregators)
export interface MarketSnapshot {
  asOf: number
  marketCap?: number // USD
  marketCapChangePct?: number // over 24 h
  volume24h?: number
  btcDominance?: number // %
  ethDominance?: number
  stableDominance?: number
  activeCoins?: number
  markets?: number
  fearGreed?: number
  fearGreedLabel?: string
  fearGreedHistory?: { yesterday?: number; week?: number; month?: number } // value then (alternative.me)
  top?: {
    symbol: string
    name: string
    price: number
    changePct: number | null
    marketCap: number | null
  }[]
  errors: string[]
}

export type OnchainSeries =
  // due: older than its source's refresh time, a refresh would download it; queued: waits for the bitcoin-data quota
  | {
      ok: true
      metric: string
      points: { t: number; v: number }[]
      fetchedAt: number
      stale: boolean
      due?: boolean
      queued?: boolean
    }
  | { ok: false; error: string; queued?: boolean }

// What the window or a browser gets. tag: fingerprint of the points; a later call gives it back (`have`) and, when they
// are still the same, the answer says so instead of sending them again.
export type OnchainSeriesResponse =
  | (Extract<OnchainSeries, { ok: true }> & { same?: false; tag: string })
  | { ok: true; same: true; fetchedAt: number; stale: boolean; due?: boolean }
  | Extract<OnchainSeries, { ok: false }>

export {
  ONCHAIN_METRICS,
  onchainMetric,
  type OnchainMetricDef,
  type MetricHistory
} from './btcMetrics'

// Bitcoin held by listed companies, the five biggest
export interface Treasuries {
  ok: boolean
  error?: string
  total?: number // BTC
  companies: { name: string; symbol: string; btc: number }[]
}

// US spot bitcoin ETF flows (The Commoner Bitcoin ETF Tracker by TFTC, CC BY 4.0)
export interface EtfFlows {
  ok: boolean
  error?: string
  days: { date: string; flow: number }[] // last 60 trading days, oldest first, USD
  outflowRuns?: { t: number; v: number }[] // sessions of outflows in a row at each session, since launch
  cumulative?: number // since launch, USD
  netAssets?: number // total net assets, USD
  updatedThrough?: string
  attribution: string
}

// Altcoin Season Index, worked out here: share of the 50 biggest coins (stablecoins, wrapped and staked tokens
// left out) that did better than bitcoin over the last 90 days. 75+ altcoin season, 25- bitcoin season.
export interface AltSeason {
  ok: boolean
  error?: string
  index?: number // 0-100
  beat?: number
  count?: number
  history?: { yesterday?: number; week?: number; month?: number }
  best?: { symbol: string; vsBtc: number }[] // the five that did best against bitcoin, %
}

// Liquidations of the bitcoin futures, day by day (Coinalyze, free key): what was wiped out, in USD
export interface LiqDaily {
  ok: boolean
  error?: string
  needsKey?: boolean // no Coinalyze key yet (Settings > Data sources)
  days: { date: string; long: number; short: number }[] // oldest first; long = long positions liquidated
  markets?: number // perpetual markets added up
  attribution: string
}

// Liquidation heatmap of bitcoin, ESTIMATED from the open interest and the long/short ratio of Binance futures: new
// positions are spread over typical leverages and wait at their liquidation price until the price touches it.
export interface LiqHeatmap {
  ok: boolean
  error?: string
  bars: { t: number; o: number; h: number; l: number; c: number }[] // hourly, oldest first
  segs: { x0: number; x1: number; price: number; usd: number; side: 'long' | 'short' }[] // from bar x0 to bar x1 (inclusive)
  step: number // height of a price level, USD
  asOf: number // ms
  note: string
}

// One combined order book of bitcoin: the books of several exchanges added up around the mid price
export interface BookSnapshot {
  ok: boolean
  error?: string
  asOf: number // ms
  mid?: number
  rangePct: number // the curve covers mid ± this %
  bids: { price: number; cum: number }[] // cumulative BTC, from the mid price outwards
  asks: { price: number; cum: number }[]
  venues: {
    name: string
    ok: boolean
    error?: string
    bestBid?: number
    bestAsk?: number
    bidBtc?: number
    askBtc?: number
  }[]
}
