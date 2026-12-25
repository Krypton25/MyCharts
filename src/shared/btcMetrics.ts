// Every bitcoin series of the ₿ panel (v3.27). Each one is also a symbol of the `onchain` source, so it can be
// charted, put in a watchlist or watched by an alert. The values are worked out in the main process
// (main/crypto/onchainModels.ts) from raw series downloaded by family (main/crypto/onchainSources.ts); the ids never change,
// a saved chart keeps opening.

import { EDITION } from './edition'
import {
  BLOCK_TIME,
  CHAIN,
  EXCHANGES,
  HOLDERS,
  HOLD_DAYS,
  IV_ABOUT,
  IV_INDEX,
  MEMPOOL_KEPT,
  NODE,
  OPTIONS_VENUE,
  RECENT,
  REPLACED,
  STABLECOINS,
  STRATEGY_COST
} from './btcSources'

// How far back a series goes, so the panel can say it (and grey the ranges it cannot fill)
export type MetricHistory = 'full' | '4y' | '30d' | 'local'

export interface OnchainMetricDef {
  id: string
  label: string
  about: string // what it is and how it is read, one or two sentences
  zones?: { high?: number; low?: number; highLabel?: string; lowLabel?: string }
  decimals?: number
  unit?: string // written after the value: '%', ' $', ' BTC'…
  history?: MetricHistory // 'full' when absent
  overlay?: string // another series drawn faintly on the same card
  hidden?: true // only a line of a detailed chart (model bands): no card, not listed by the search
  linear?: true // never opened in log: it crosses zero, or is read on a bounded or narrow scale (0-100, around 1)
  rebase?: true // a return: in the cycles view each cycle restarts at 0 on its halving day
}

const ALL_METRICS: OnchainMetricDef[] = [
  // ---------- Valuation ----------
  {
    id: 'btc-price',
    label: 'BTC price (USD)',
    about: `Daily close from ${CHAIN}, back to 2010.`,
    decimals: 0,
    unit: ' $'
  },
  {
    id: 'btc-return',
    label: 'BTC return since first price (%)',
    about:
      'Gain in percent since the first price of the series (2010). In the cycles view every cycle restarts at 0 on its halving day.',
    zones: { low: 0 },
    decimals: 0,
    unit: '%',
    rebase: true
  },
  {
    id: 'btc-ath-return',
    linear: true,
    label: 'Return since ATH (%)',
    about: 'Distance of the price below its all-time high, in percent (0 = at the high).',
    decimals: 1,
    unit: '%',
    zones: { low: -75, lowLabel: 'Deep drawdown' }
  },
  {
    id: 'realized-price',
    label: 'Realized price',
    about: `Average price at which the coins in circulation last moved (realized cap / supply, ${CHAIN}). Price below it: the market as a whole is at a loss.`,
    decimals: 0,
    unit: ' $',
    overlay: 'btc-price'
  },
  {
    id: 'mvrv',
    label: 'MVRV',
    about: `Market cap divided by realized cap (${CHAIN}, full history). Above 1 the average coin is in profit; above 3.5 historically a top area.`,
    zones: { high: 3.5, low: 1 },
    decimals: 2
  },
  {
    id: 'mvrv-zscore',
    linear: true,
    label: 'MVRV Z-score',
    about: `Market cap minus realized cap, in standard deviations of the market cap (${CHAIN}, full history). Above 7 historically a cycle top, below 0 a bottom area.`,
    zones: { high: 7, low: 0, highLabel: 'Euphoria', lowLabel: 'Accumulation' },
    decimals: 2
  },
  {
    id: 'nupl',
    linear: true,
    label: 'NUPL',
    about: `Net unrealized profit and loss: (market cap − realized cap) / market cap = 1 − 1/MVRV (${CHAIN}). Above 0.75 euphoria, below 0 capitulation.`,
    zones: { high: 0.75, low: 0, highLabel: 'Euphoria', lowLabel: 'Capitulation' },
    decimals: 3
  },
  {
    id: 'production-cost',
    label: 'Production cost (USD)',
    about:
      'Electricity cost of mining one bitcoin, worked out here: hashrate × average efficiency of the machines in use (J/TH, from 1,000 in 2014 to about 18 in 2026) × 0.05 $/kWh (the global average used by Cambridge), divided by the coins issued that day. Electricity only: the full break-even is higher. The price is drawn behind it.',
    overlay: 'btc-price',
    decimals: 0,
    unit: ' $'
  },
  {
    id: 'risk-score',
    linear: true,
    label: 'Risk score',
    about:
      'Where the market stands in its cycle, from 0 to 100, worked out here: mean rank of nine gauges, each one within its own last four years (MVRV Z-score, Mayer and Puell multiples, supply in profit, NUPL of short and long-term holders, VDD multiple, RSI, Fear & Greed). Near 0 everything is depressed, as at the end of the bear markets; near 100 everything is stretched.',
    zones: { high: 85, low: 15, highLabel: 'Stretched', lowLabel: 'Depressed' },
    decimals: 0
  },
  {
    id: 'price-zscore',
    linear: true,
    label: 'Price Z-score (120 days)',
    about:
      'Distance of the price (log) from its 120-day average, in standard deviations. Above 0 the momentum is up, below 0 it is down; past 2 on either side the move is unusual.',
    zones: { high: 2, low: -2, highLabel: 'Stretched up', lowLabel: 'Stretched down' },
    decimals: 2
  },
  {
    id: 'price-vs-cost',
    label: 'Price / production cost',
    about:
      'Bitcoin price divided by the production cost. Below 1 the average miner loses money on electricity alone: historically a zone of capitulation and bottoms.',
    zones: { high: 3, low: 1, highLabel: 'Rich miners', lowLabel: 'Below cost' },
    decimals: 2
  },
  {
    id: 'thermocap-multiple',
    label: 'Thermocap multiple',
    about: `Market cap divided by the thermocap (all the USD ever paid to miners, subsidy + fees, ${CHAIN}). Replaces Reserve Risk (no free source): high = price far above what securing the chain has cost.`,
    zones: { high: 25, low: 4 },
    decimals: 1
  },
  {
    id: 'ma-200w',
    label: '200-week moving average',
    about:
      'Average daily price of the last 1,400 days. Bear markets have usually bottomed near it.',
    decimals: 0,
    unit: ' $',
    overlay: 'btc-price'
  },
  {
    id: 'ma-200d',
    label: '200-day moving average',
    about:
      'Average daily price of the last 200 days: the usual line between an up and a down trend.',
    decimals: 0,
    unit: ' $',
    hidden: true
  },
  {
    id: 'market-phase',
    linear: true,
    label: 'Market phase',
    about:
      'Phase of the market worked out here: 0 bull, 1 distribution, 2 bear, 3 accumulation. It colors the price of the Market phases chart.',
    decimals: 0,
    hidden: true
  },
  {
    id: 'mayer-multiple',
    label: 'Mayer multiple',
    about:
      'Price divided by its 200-day average. Below 0.8 historically a buying zone, above 2.4 overheated.',
    zones: { high: 2.4, low: 0.8 },
    decimals: 2
  },
  {
    id: 'ma-4y-multiple',
    label: 'Price / 4-year average',
    about:
      'Price divided by its average over 1,460 days, one full cycle. Peaks shrink each cycle: 16.5 in 2017, 6.5 in 2021, 2.5 in 2025; around or below 1 at the bottoms.',
    decimals: 2,
    zones: { high: 3.5, low: 1 }
  },
  {
    id: 'ma-2y-multiple',
    label: 'Price / 2-year average',
    about:
      'The 2-year MA multiplier as one number: at 5 or more the price is above the red line (tops of 2013 and 2017, just missed in 2021), below 1 under the green one (bear markets).',
    decimals: 2,
    zones: { high: 5, low: 1 }
  },
  {
    id: 'ma-200w-multiple',
    label: 'Price / 200-week average',
    about:
      'Price divided by its 200-week average. Around or below 1 at the bottoms of 2015, 2018 and 2022.',
    decimals: 2,
    zones: { low: 1 }
  },
  {
    id: 'golden-multiple',
    label: 'Price / 350-day average',
    about:
      'The golden ratio multiplier as one number: the multiple of the 350-day average the price stands at. Cycle tops fell on ever lower Fibonacci steps (about 5 in 2017, 3 in 2021, 1.6 in 2025).',
    decimals: 2,
    zones: { high: 2 }
  },
  {
    id: 'ahr999',
    label: 'Ahr999 index',
    about:
      "Price against its 200-day geometric mean, times price against a growth model based on the age of bitcoin. Below 0.45: the author's bottom zone; above 4: overheated.",
    decimals: 2,
    zones: { high: 4, low: 0.45 }
  },
  {
    id: 'rsi-22',
    linear: true,
    label: 'RSI, 22 days',
    about:
      'Relative strength index over 22 days. Above 80 at the tops of 2013, 2017 and 2021; around 30 or less at the bottoms.',
    decimals: 1,
    zones: { high: 80, low: 30 }
  },
  {
    id: 'pi-top-ratio',
    label: 'Pi cycle top (ratio)',
    about:
      '111-day average divided by twice the 350-day one. At 1 the two lines cross: the Pi cycle top signal.',
    decimals: 2,
    zones: { high: 1 }
  },
  {
    id: 'pi-bottom-ratio',
    label: 'Pi cycle bottom (ratio)',
    about:
      '150-day exponential average divided by 0.745 × the 471-day average. At 1 and below: the Pi cycle bottom signal (2015, 2018, 2022).',
    decimals: 2,
    zones: { low: 1 }
  },
  {
    id: 'rainbow-band',
    linear: true,
    label: 'Rainbow band (0 to 9)',
    about:
      'How many of the nine rainbow lines the price is above. The bands are fitted again each day on the whole history, so past values move a little.',
    decimals: 0,
    zones: { high: 8, low: 3 }
  },
  {
    id: 'cbbi',
    linear: true,
    label: 'CBBI (bull run index)',
    about:
      'ColinTalksCrypto Bitcoin Bull Run Index, 0 to 100: average of nine cycle indicators, published daily by its author since 2011. 90 and above near the tops.',
    decimals: 0,
    zones: { high: 90, low: 10 }
  },
  {
    id: 'mstr-cost-ratio',
    label: 'Price / Strategy average cost',
    about: `Bitcoin price divided by the average price paid by Strategy, the biggest corporate holder. ${STRATEGY_COST.text}`,
    decimals: 2,
    history: STRATEGY_COST.history,
    zones: { high: 2.07, low: 1 }
  },
  {
    id: 'usdt-yield',
    linear: true,
    label: 'USDT savings rate (%)',
    about:
      'Yearly rate paid on USDT savings by OKX: it jumps when traders borrow dollars to buy with leverage. Only today is served: the app keeps one value a day.',
    decimals: 1,
    unit: '%',
    history: 'local',
    zones: { high: 29 }
  },
  {
    id: 'pi-111',
    label: 'Pi cycle: 111-day MA',
    about:
      'Fast line of the Pi cycle top indicator: when it crosses above twice the 350-day average, a top has often followed within days.',
    decimals: 0,
    unit: ' $',
    hidden: true
  },
  {
    id: 'pi-350x2',
    label: 'Pi cycle: 350-day MA × 2',
    about: 'Slow line of the Pi cycle top indicator.',
    decimals: 0,
    unit: ' $',
    hidden: true
  },
  {
    id: 'ma-2y',
    label: '2-year MA',
    about: 'Average price of the last 730 days: the floor of the 2-year MA multiplier.',
    decimals: 0,
    unit: ' $',
    hidden: true
  },
  {
    id: 'ma-2y-x5',
    label: '2-year MA × 5',
    about:
      'Five times the 2-year average: the ceiling of the 2-year MA multiplier, historically touched at cycle tops.',
    decimals: 0,
    unit: ' $',
    hidden: true
  },
  {
    id: 'power-law',
    label: 'Power law (fit)',
    about:
      'Fit of log(price) against log(days since the genesis block) over the whole history, recomputed each day. The bands are ±1.5 standard deviations of the distance to the fit.',
    decimals: 0,
    unit: ' $',
    overlay: 'btc-price'
  },
  {
    id: 'power-law-low',
    label: 'Power law support',
    about: 'Fit − 1.5 standard deviations (log scale).',
    decimals: 0,
    unit: ' $',
    hidden: true
  },
  {
    id: 'power-law-high',
    label: 'Power law resistance',
    about: 'Fit + 1.5 standard deviations (log scale).',
    decimals: 0,
    unit: ' $',
    hidden: true
  },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k): OnchainMetricDef => ({
    id: `rainbow-${k}`,
    label: `Rainbow band ${k}`,
    about: 'Rainbow chart: bands spaced evenly in log around the log regression of the price.',
    decimals: 0,
    unit: ' $',
    hidden: true
  })),
  {
    id: 's2f-model',
    label: 'Stock-to-flow model',
    about: `PlanB model price from the supply divided by the coins issued over the last year (${CHAIN}). The model has been far off since 2022: kept for reference only.`,
    decimals: 0,
    unit: ' $',
    overlay: 'btc-price'
  },
  {
    id: 'grm-350',
    label: 'Golden ratio: 350-day MA',
    about:
      'Base of the golden ratio multiplier: the 350-day average, then × 1.6, 2, 3, 5, 8, 13, 21.',
    decimals: 0,
    unit: ' $',
    hidden: true
  },
  ...['1.6', '2', '3', '5', '8', '13', '21'].map((m): OnchainMetricDef => ({
    id: `grm-${m}`,
    label: `350-day MA × ${m}`,
    about: 'Golden ratio multiplier band.',
    decimals: 0,
    unit: ' $',
    hidden: true
  })),
  {
    id: 'delta-price',
    label: 'Delta price',
    about: `Realized cap minus the average market cap since 2010, divided by the supply (${CHAIN}). Bear market bottoms have come close to it.`,
    decimals: 0,
    unit: ' $',
    overlay: 'btc-price'
  },
  {
    id: 'cvdd',
    label: 'CVDD',
    about: `Cumulative value-days destroyed: a floor model that bear markets have touched. ${HOLDERS}`,
    decimals: 0,
    unit: ' $'
  },
  {
    id: 'balanced-price',
    label: 'Balanced price',
    about: `Realized price minus transferred price: another floor model. ${HOLDERS}`,
    decimals: 0,
    unit: ' $'
  },
  {
    id: 'sth-realized-price',
    label: 'STH realized price',
    about: `Average cost of the coins moved in the last ${HOLD_DAYS} days: the line of the recent buyers. ${HOLDERS}`,
    decimals: 0,
    unit: ' $'
  },
  {
    id: 'lth-realized-price',
    label: 'LTH realized price',
    about: `Average cost of the coins held more than ${HOLD_DAYS} days. ${RECENT}`,
    decimals: 0,
    unit: ' $',
    history: '4y'
  },

  // ---------- On-chain ----------
  {
    id: 'lth-supply',
    label: 'LTH supply (BTC)',
    about: `Coins unmoved for more than about 155 days (age bands of 6 months and more of the HODL waves). ${HOLDERS}`,
    decimals: 0,
    unit: ' BTC'
  },
  {
    id: 'sth-supply',
    label: 'STH supply (BTC)',
    about: `Coins moved in the last 6 months (the younger age bands). ${HOLDERS}`,
    decimals: 0,
    unit: ' BTC'
  },
  {
    id: 'lth-pct',
    linear: true,
    label: 'LTH share (%)',
    about: 'Long-term holders in percent of the supply.',
    decimals: 1,
    unit: '%'
  },
  {
    id: 'sth-pct',
    linear: true,
    label: 'STH share (%)',
    about: 'Short-term holders in percent of the supply.',
    decimals: 1,
    unit: '%'
  },
  {
    id: 'lth-change-30d',
    linear: true,
    label: 'LTH supply change, 30 days (BTC)',
    about:
      'Change of the long-term holder supply over 30 days: the usual approximation of the LTH net position change (the exact series is not free). Negative = old coins being spent.',
    decimals: 0,
    unit: ' BTC',
    zones: { low: 0 }
  },
  {
    id: 'sth-change-30d',
    linear: true,
    label: 'STH supply change, 30 days (BTC)',
    about: 'Change of the short-term holder supply over 30 days.',
    decimals: 0,
    unit: ' BTC',
    zones: { low: 0 }
  },
  {
    id: 'supply-profit',
    linear: true,
    label: 'Supply in profit (%)',
    about: `Share of the coins whose price at their last move is below today's price. ${HOLDERS}`,
    decimals: 1,
    unit: '%',
    zones: { high: 95, low: 50 }
  },
  {
    id: 'supply-loss',
    linear: true,
    label: 'Supply in loss (%)',
    about: `The rest of the coins: those that last moved at a higher price (100% minus the supply in profit). Above 50%, the majority is under water, as at the end of the bear markets. ${HOLDERS}`,
    decimals: 1,
    unit: '%',
    zones: { high: 50, low: 5 }
  },
  {
    id: 'exchange-reserve',
    label: 'Exchange reserves (BTC)',
    about: `Coins held on the exchanges ${EXCHANGES} tracks. Falling reserves = coins leaving for self-custody.`,
    decimals: 0,
    unit: ' BTC'
  },
  {
    id: 'exchange-netflow',
    linear: true,
    label: 'Exchange netflow (BTC)',
    about: `Coins sent to exchanges minus coins withdrawn, per day (${EXCHANGES}). The last value is the last complete day, not a sliding 24 hours. Positive = selling pressure.`,
    decimals: 0,
    unit: ' BTC',
    zones: { low: 0 }
  },
  {
    id: 'exchange-inflow',
    label: 'Exchange inflow (BTC)',
    about: `Coins sent to exchanges per day (${EXCHANGES}).`,
    decimals: 0,
    unit: ' BTC'
  },
  {
    id: 'exchange-outflow',
    label: 'Exchange outflow (BTC)',
    about: `Coins withdrawn from exchanges per day (${EXCHANGES}).`,
    decimals: 0,
    unit: ' BTC'
  },
  {
    id: 'eth-exchange-reserve',
    label: 'Exchange reserves (ETH)',
    about: `Ether held on the exchanges ${EXCHANGES} tracks. Falling reserves = coins leaving for self-custody or staking.`,
    decimals: 0,
    unit: ' ETH'
  },
  {
    id: 'eth-exchange-netflow',
    linear: true,
    label: 'Exchange netflow (ETH)',
    about: `Ether sent to exchanges minus ether withdrawn, per day (${EXCHANGES}). The last value is the last complete day. Positive = selling pressure.`,
    decimals: 0,
    unit: ' ETH',
    zones: { low: 0 }
  },
  {
    id: 'sopr',
    linear: true,
    label: 'SOPR',
    about: `Spent output profit ratio: > 1 = the coins spent that day were sold at a profit. ${HOLDERS}`,
    zones: { high: 1.05, low: 1 },
    decimals: 3
  },
  {
    id: 'nrpl',
    linear: true,
    label: 'Net realized profit / loss (USD)',
    about: `Profit minus loss of the coins spent that day, at their last move price. ${RECENT}`,
    decimals: 0,
    unit: ' $',
    history: '4y',
    zones: { low: 0 }
  },
  {
    id: 'vdd-multiple',
    label: 'VDD multiple',
    about: `Value days destroyed against its yearly average: high = old coins moving at high prices (distribution). ${HOLDERS}`,
    zones: { high: 2.9, low: 0.75 },
    decimals: 2
  },
  {
    id: 'nupl-sth',
    linear: true,
    label: 'NUPL of short-term holders',
    about: `Unrealized profit of the recent buyers. Below 0 they are at a loss. ${HOLDERS}`,
    zones: { high: 0.25, low: 0 },
    decimals: 3
  },
  {
    id: 'nupl-lth',
    linear: true,
    label: 'NUPL of long-term holders',
    about: `Unrealized profit of the long-term holders. Above 0.75 historically a top area. ${HOLDERS}`,
    zones: { high: 0.75, low: 0 },
    decimals: 3
  },
  {
    id: 'lth-profit-momentum',
    linear: true,
    label: 'Long-term holder profit momentum',
    about: `NUPL of the long-term holders: its 10-day average minus its 45-day one. Above 0 their profit grows, below 0 it melts. ${HOLDERS}`,
    zones: { low: 0 },
    decimals: 3
  },
  {
    id: 'hashprice',
    label: 'Hashprice ($/PH/day)',
    about: `Miner revenue (subsidy + fees) per PH/s per day (${CHAIN}). Replaces the miner net position change (no free source): a low hashprice forces miners to sell.`,
    decimals: 2,
    unit: ' $'
  },

  {
    id: 'lth-mvrv',
    label: 'LTH MVRV',
    about: `Price divided by the average cost of the long-term holders. Below 1 even they are at a loss: seen only around the cycle bottoms. ${RECENT}`,
    decimals: 2,
    history: '4y',
    zones: { low: 1 }
  },
  {
    id: 'rhodl',
    label: 'RHODL ratio',
    about: `Value held in coins moved within a week against coins of one to two years, corrected for the age of the market. High: young, expensive coins dominate, as near the tops. ${RECENT}`,
    decimals: 0,
    history: '4y',
    zones: { high: 10000 }
  },

  // ---------- Network ----------
  {
    id: 'hashrate',
    label: 'Hashrate (EH/s)',
    about: `Computing power securing the network, daily estimate (${CHAIN}).`,
    decimals: 0
  },
  {
    id: 'difficulty',
    label: 'Mining difficulty (T)',
    about: `Difficulty set at each retarget, every 2,016 blocks (${NODE}).`,
    decimals: 1
  },
  {
    id: 'block-time',
    linear: true,
    label: 'Block time (minutes)',
    about: `Average time between blocks ${BLOCK_TIME}. 10 minutes is the target.`,
    decimals: 2,
    zones: { high: 10, low: 10 }
  },
  {
    id: 'tx-count',
    label: 'Transactions per day',
    about: `Transactions confirmed per day (${CHAIN}).`,
    decimals: 0
  },
  {
    id: 'active-addresses',
    label: 'Active addresses',
    about: `Addresses that sent or received coins that day (${CHAIN}): a rough measure of use.`,
    decimals: 0
  },
  {
    id: 'mempool-size',
    label: 'Mempool size (vMB)',
    about: `Virtual megabytes of transactions waiting, ${MEMPOOL_KEPT.text} (${NODE}).`,
    decimals: 1,
    history: MEMPOOL_KEPT.history
  },
  {
    id: 'mempool-count',
    label: 'Mempool transactions',
    about: `Transactions waiting to be confirmed (${NODE}).`,
    decimals: 0,
    history: MEMPOOL_KEPT.history
  },
  {
    id: 'fee-median',
    label: 'Median fee rate (sat/vB)',
    about: `Median fee rate of the blocks of the day (${NODE}).`,
    decimals: 1
  },
  {
    id: 'fee-p90',
    label: '90th percentile fee rate (sat/vB)',
    about: `Fee rate paid by the 10% most urgent transactions of the day (${NODE}).`,
    decimals: 1,
    hidden: true
  },
  {
    id: 'fees-block-btc',
    label: 'Fees per block (BTC)',
    about: `Average fees collected per block (${NODE}).`,
    decimals: 3,
    unit: ' BTC'
  },
  {
    id: 'fees-block-usd',
    label: 'Fees per block (USD)',
    about: `Average fees per block in dollars at the price of the day (${NODE}).`,
    decimals: 0,
    unit: ' $',
    hidden: true
  },
  {
    id: 'fees-day-btc',
    label: 'Transaction fees per day (BTC)',
    about: `All the fees paid in a day (${CHAIN}).`,
    decimals: 2,
    unit: ' BTC'
  },
  {
    id: 'fees-day-usd',
    label: 'Transaction fees per day (USD)',
    about: `All the fees paid in a day, in dollars (${CHAIN}).`,
    decimals: 0,
    unit: ' $'
  },
  {
    id: 'puell-multiple',
    label: 'Puell multiple',
    about: `Selling pressure of the miners: their revenue of the day (coins issued × price, ${CHAIN}) against its one-year average. Green below 0.5, red above 3.5.`,
    zones: { high: 3.5, low: 0.5 },
    decimals: 2
  },
  {
    id: 'hash-ma-30',
    label: 'Hash ribbons (30 / 60-day MA)',
    about:
      '30-day average of the hashrate, the 60-day one behind it. 30 below 60 = miner capitulation; crossing back up has marked recoveries. Computed, no quota.',
    decimals: 0,
    overlay: 'hash-ma-60'
  },
  {
    id: 'hash-ma-60',
    label: 'Hashrate 60-day MA',
    about: 'Slow line of the hash ribbons.',
    decimals: 0,
    hidden: true
  },
  {
    id: 'hash-ribbon',
    linear: true,
    label: 'Hash ribbon (30d / 60d)',
    about:
      '30-day average of the hashrate divided by the 60-day one. Below 1: miners switch machines off, the capitulation phase of the hash ribbons.',
    decimals: 3,
    zones: { low: 1 }
  },
  {
    id: 'difficulty-ribbon',
    linear: true,
    label: 'Difficulty ribbon compression (%)',
    about:
      'Spread of the 9 to 200-day averages of the difficulty, in percent of their mean. A compressed ribbon (low value) has come with miner stress and good entry points.',
    decimals: 1,
    unit: '%'
  },

  // ---------- Derivatives ----------
  {
    id: 'oi-usd',
    label: 'Open interest (USD)',
    about:
      'Open interest of the Binance BTCUSDT perpetual. Binance serves only 30 days: older days are the ones the app kept.',
    decimals: 0,
    unit: ' $',
    history: '30d'
  },
  {
    id: 'oi-btc',
    label: 'Open interest (BTC)',
    about: 'Same open interest in bitcoin.',
    decimals: 0,
    unit: ' BTC',
    history: '30d'
  },
  {
    id: 'funding-rate',
    linear: true,
    label: 'Funding rate (%, daily)',
    about:
      'Funding of the Binance BTCUSDT perpetual, sum of the day (3 payments), since 2019. Positive = longs pay shorts.',
    decimals: 4,
    unit: '%',
    zones: { high: 0.1, low: 0 }
  },
  {
    id: 'long-short',
    linear: true,
    label: 'Long / short ratio (accounts)',
    about: 'Accounts long divided by accounts short on Binance BTCUSDT futures (30 days served).',
    decimals: 2,
    history: '30d',
    zones: { high: 2, low: 1 }
  },
  {
    id: 'taker-ratio',
    linear: true,
    label: 'Taker buy / sell ratio',
    about:
      'Volume bought by market orders divided by volume sold, Binance BTCUSDT futures (30 days served).',
    decimals: 3,
    history: '30d',
    zones: { high: 1, low: 1 }
  },
  {
    id: 'basis-quarterly',
    linear: true,
    label: 'Futures basis, quarterly (% annualized)',
    about:
      'Premium of the current-quarter future over the index, annualized (Binance, 30 days served).',
    decimals: 2,
    unit: '%',
    history: '30d'
  },
  {
    id: 'basis-perp',
    linear: true,
    label: 'Futures basis, perpetual (%)',
    about:
      'Premium of the perpetual over the index (Binance, 30 days served). Usually close to 0: the funding keeps it there.',
    decimals: 3,
    unit: '%',
    history: '30d'
  },
  {
    id: 'oi-mcap',
    linear: true,
    label: 'Open interest / market cap (%)',
    about: 'Binance open interest in percent of the bitcoin market cap: leverage in the system.',
    decimals: 3,
    unit: '%',
    history: '30d'
  },
  {
    id: 'put-call',
    linear: true,
    label: 'Options put / call ratio (OI)',
    about: `Open interest of the puts divided by the calls on ${OPTIONS_VENUE}. Only today is served: the app keeps one value a day from the first launch.`,
    decimals: 2,
    history: 'local',
    zones: { high: 1, low: 0.5 }
  },
  {
    id: 'dvol',
    linear: true,
    label: `Options implied volatility (${IV_INDEX})`,
    about: IV_ABOUT,
    decimals: 1
  },
  {
    id: 'realized-vol',
    linear: true,
    label: 'Realized volatility (30 days)',
    about:
      'What the price really did: standard deviation of the daily returns of the last 30 days, in % a year. To compare with the implied one.',
    decimals: 1
  },
  {
    id: 'btc-past-30',
    linear: true,
    label: 'BTC, last 30 days',
    about: 'Return of bitcoin over the 30 days before each date.',
    decimals: 1,
    unit: '%',
    hidden: true
  },
  {
    id: 'btc-fwd-30',
    linear: true,
    label: 'BTC, next month',
    about:
      'Return of bitcoin over the 30 days that followed each date, so the last 30 days are empty. To read what came after a level of volatility.',
    decimals: 1,
    unit: '%',
    hidden: true
  },
  {
    id: 'btc-fwd-90',
    linear: true,
    label: 'BTC, next 3 months',
    about:
      'Return of bitcoin over the 90 days that followed each date, so the last 90 days are empty. To read what came after a level of volatility.',
    decimals: 1,
    unit: '%',
    hidden: true
  },
  {
    id: 'btc-fwd-180',
    linear: true,
    label: 'BTC, next 6 months',
    about:
      'Return of bitcoin over the 180 days that followed each date, so the last 180 days are empty. To read what came after a level of volatility.',
    decimals: 1,
    unit: '%',
    hidden: true
  },
  {
    id: 'spot-cvd',
    linear: true,
    label: 'Spot CVD (BTC)',
    about:
      'Cumulative volume delta of Binance spot BTCUSDT: coins bought by market orders minus coins sold, added up since 2017 (from the daily candles).',
    decimals: 0,
    unit: ' BTC'
  },

  // ---------- Flows ----------
  {
    id: 'stablecoin-cap',
    label: 'Stablecoin market cap (USD)',
    about: `USD stablecoins in circulation (${STABLECOINS}).`,
    decimals: 0,
    unit: ' $'
  },
  {
    id: 'stablecoin-issuance',
    linear: true,
    label: 'Stablecoin net issuance, 30 days (USD)',
    about:
      'Change of the stablecoin supply over 30 days: new dry powder entering crypto when positive.',
    decimals: 0,
    unit: ' $',
    zones: { low: 0 }
  },
  {
    id: 'ssr',
    label: 'Stablecoin supply ratio',
    about:
      'Bitcoin market cap divided by the stablecoin market cap. Low = much buying power parked in stablecoins relative to bitcoin.',
    decimals: 2
  },
  {
    id: 'dollar-premium',
    linear: true,
    label: 'Dollar premium (%)',
    about:
      'Bitcoin paid in dollars on Bitstamp minus bitcoin paid in USDT on Binance, in percent of the price (daily closes). Positive = buyers with dollars pay more than those with USDT. A USDT away from one dollar moves it too.',
    decimals: 3,
    unit: '%',
    zones: { high: 0, low: 0 }
  },
  {
    id: 'treasury-holdings',
    label: 'Public company holdings (BTC)',
    about: `Bitcoin held by listed companies. Only today is served: the curve grows one day at a time from the first launch.`,
    decimals: 0,
    unit: ' BTC',
    history: 'local'
  },

  // ---------- Market ----------
  {
    id: 'fear-greed',
    linear: true,
    label: 'Fear & Greed',
    about:
      'Sentiment index of the crypto market, 0 = extreme fear, 100 = extreme greed (alternative.me).',
    zones: { high: 75, low: 25, highLabel: 'Greed', lowLabel: 'Fear' },
    decimals: 0
  },
  {
    id: 'btc-dominance',
    linear: true,
    label: 'Bitcoin dominance (%)',
    about:
      'Share of bitcoin in the whole crypto market cap (BTC.D of the CryptoCap source). Rising: money hides in bitcoin; falling: the altcoins gain.',
    decimals: 1,
    unit: '%'
  },
  {
    id: 'stable-dominance',
    linear: true,
    label: 'Stablecoin dominance (%)',
    about:
      'Share of the stablecoins in the whole crypto market cap (STABLE.C.D of the CryptoCap source). Rising: money leaves crypto for dollars (risk-off); it usually moves against the market.',
    decimals: 1,
    unit: '%'
  },
  {
    id: 'eth-btc',
    label: 'ETH / BTC',
    about:
      'Price of ether in bitcoin (Binance ETHBTC, daily close). The classic gauge of rotation: rising when money moves from bitcoin to the altcoins.',
    decimals: 4
  }
]

// A series without a source in this edition is not listed at all
export const ONCHAIN_METRICS = ALL_METRICS.filter((m) => !EDITION.metricsOff.includes(m.id))

export const onchainMetric = (id: string): OnchainMetricDef | undefined =>
  ONCHAIN_METRICS.find((m) => m.id === (REPLACED[id] ?? id))
