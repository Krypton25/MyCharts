import type { DetailLine, DetailZone } from '../components/DetailChart'
import { t, type TextKey } from '../i18n'
import { onchainMetric } from '../../../shared/onchain'

// What each bitcoin tab of the ₿ panel shows: its detailed charts (lines and chips) and its preview cards.
// Series ids are those of shared/btcMetrics.ts.

export type BtcTab = 'valuation' | 'cycles' | 'onchain' | 'network' | 'derivatives' | 'flows'

export interface DetailSpec {
  id: string
  title: TextKey
  info: TextKey | TextKey[]
  lines: DetailLine[]
  log?: boolean
  leftLog?: boolean
  piMarkers?: boolean
  paneZones?: number[]
  zones?: DetailZone[]
}

const PRICE: DetailLine = { id: 'btc-price', color: '#d1d4dc', width: 2 }
const PRICE_LEFT: DetailLine = {
  id: 'btc-price',
  color: '#d1d4dc',
  scale: 'left',
  on: false,
  context: true
}
const RAINBOW = [
  '#2a5bd7',
  '#2f8fd8',
  '#2fb5a0',
  '#4cc35a',
  '#b6d23d',
  '#f0d438',
  '#f2a33a',
  '#ec6a34',
  '#d93636'
]

// In the order of the values of the market-phase series (main/crypto/onchainModels.ts)
export const MARKET_PHASES = [
  { label: t('cyBull'), color: '#ef5350' },
  { label: t('cyDistribution'), color: '#f7a531' },
  { label: t('cyBear'), color: '#26a65b' },
  { label: t('cyAccumulation'), color: '#3f7cff' }
]

const ALL_DETAILS: Record<BtcTab, DetailSpec[]> = {
  valuation: [
    {
      id: 'projection',
      title: 'ocDtProjection',
      info: 'ocDtProjectionInfo',
      log: true,
      lines: [
        PRICE,
        ...RAINBOW.map((color, i): DetailLine => ({
          id: `rainbow-${i + 1}`,
          color,
          group: 'Rainbow'
        })),
        { id: 'power-law', color: '#ffffff', dashed: true },
        { id: 'power-law-low', color: '#26a69a', dashed: true, group: 'Power law bands' },
        { id: 'power-law-high', color: '#ef5350', dashed: true, group: 'Power law bands' },
        { id: 's2f-model', color: '#9c27b0', on: false },
        ...['350', '1.6', '2', '3', '5', '8', '13', '21'].map((m): DetailLine => ({
          id: `grm-${m}`,
          color: m === '350' ? '#f0b90b' : '#f0b90b88',
          group: 'Golden ratio',
          on: false
        }))
      ]
    },
    {
      id: 'onchain-valuation',
      title: 'ocDtOnchainVal',
      info: 'ocDtOnchainValInfo',
      log: true,
      lines: [
        PRICE,
        { id: 'realized-price', color: '#2962ff', width: 2 },
        { id: 'sth-realized-price', color: '#f7931a' },
        { id: 'lth-realized-price', color: '#26a69a' },
        { id: 'cvdd', color: '#ef5350' },
        { id: 'delta-price', color: '#9c27b0' },
        { id: 'balanced-price', color: '#f0b90b', on: false }
      ]
    }
  ],
  cycles: [
    {
      id: 'market-phases',
      title: 'cyDtPhases',
      info: 'cyDtPhasesInfo',
      log: true,
      lines: [
        { ...PRICE, phases: { id: 'market-phase', phases: MARKET_PHASES } },
        { id: 'ma-200d', color: '#9aa0ae', on: false },
        { id: 'realized-price', color: '#2962ff', on: false }
      ]
    },
    {
      id: 'price-cycles',
      title: 'ocDtCycles',
      info: 'ocDtCyclesInfo',
      log: true,
      piMarkers: true,
      paneZones: [0.8, 2.4],
      lines: [
        PRICE,
        { id: 'ma-200w', color: '#f7931a', width: 2 },
        { id: 'pi-111', color: '#26a69a' },
        { id: 'pi-350x2', color: '#ef5350' },
        { id: 'ma-2y', color: '#4caf50', on: false },
        { id: 'ma-2y-x5', color: '#e040fb', on: false },
        { id: 'mayer-multiple', color: '#f0b90b', pane: 1 }
      ]
    },
    {
      id: 'puell',
      title: 'cyDtPuell',
      info: 'cyDtPuellInfo',
      log: true,
      leftLog: true,
      zones: [
        { v: 0.5, color: '#26a69a' },
        { v: 1, color: '#9aa0ae' },
        { v: 2.2, color: '#f7931a' },
        { v: 4, color: '#ef5350' }
      ],
      lines: [
        { id: 'puell-multiple', color: '#f0b90b' },
        { ...PRICE_LEFT, on: true }
      ]
    },
    {
      id: 'profit-loss',
      title: 'cyDtProfitLoss',
      info: 'cyDtProfitLossInfo',
      leftLog: true,
      zones: [{ v: 50, color: '#9aa0ae' }],
      lines: [
        { id: 'supply-profit', color: '#f7931a' },
        { id: 'supply-loss', color: '#ef5350' },
        { ...PRICE_LEFT, on: true }
      ]
    }
  ],
  onchain: [
    {
      id: 'supply',
      title: 'ocDtSupply',
      info: 'ocDtSupplyInfo',
      leftLog: true,
      lines: [
        { id: 'lth-supply', color: '#26a69a', width: 2 },
        { id: 'sth-supply', color: '#f7931a', width: 2 },
        PRICE_LEFT,
        { id: 'lth-change-30d', color: '#26a69a', pane: 1, type: 'histogram' },
        { id: 'sth-change-30d', color: '#f7931a', pane: 1, on: false }
      ]
    },
    {
      id: 'exchange',
      title: 'ocDtExchange',
      info: 'ocDtExchangeInfo',
      leftLog: true,
      lines: [
        { id: 'exchange-reserve', color: '#2962ff', width: 2 },
        { ...PRICE_LEFT, on: true },
        { id: 'exchange-netflow', color: '#888', pane: 1, type: 'histogram' },
        { id: 'exchange-inflow', color: '#ef5350', pane: 1, on: false },
        { id: 'exchange-outflow', color: '#26a69a', pane: 1, on: false }
      ]
    }
  ],
  network: [
    {
      id: 'hash-difficulty',
      title: 'ocDtHash',
      info: 'ocDtHashInfo',
      log: true,
      leftLog: true,
      paneZones: [10],
      lines: [
        { id: 'hashrate', color: '#f7931a', width: 2 },
        { id: 'difficulty', color: '#2962ff', scale: 'left' },
        { id: 'block-time', color: '#d1d4dc', pane: 1 }
      ]
    },
    {
      id: 'mempool-fees',
      title: 'ocDtMempool',
      info: 'ocDtMempoolInfo',
      lines: [
        { id: 'mempool-size', color: '#2962ff', type: 'area' },
        { id: 'mempool-count', color: '#9c27b0', scale: 'left', on: false },
        { id: 'fee-median', color: '#f7931a', pane: 1 },
        { id: 'fee-p90', color: '#ef5350', pane: 1 },
        { id: 'fees-block-btc', color: '#26a69a', pane: 1, on: false },
        { id: 'fees-block-usd', color: '#f0b90b', pane: 1, on: false }
      ]
    }
  ],
  derivatives: [
    {
      id: 'oi-funding',
      title: 'ocDtOi',
      info: 'ocDtOiInfo',
      leftLog: true,
      lines: [
        { id: 'oi-usd', color: '#2962ff', width: 2 },
        { id: 'oi-btc', color: '#9c27b0', on: false, scale: 'own' },
        { ...PRICE_LEFT, on: true },
        { id: 'funding-rate', color: '#f7931a', pane: 1, type: 'histogram' }
      ]
    },
    {
      id: 'implied-vol',
      title: 'cyDtVol',
      info: ['cyDtVolInfo', 'cyDtVolInfo2', 'cyDtVolInfo3'],
      leftLog: true,
      paneZones: [0],
      lines: [
        { id: 'dvol', color: '#2f7dff', width: 2 },
        { id: 'realized-vol', color: '#9aa0ae', context: true },
        { ...PRICE_LEFT, on: true },
        { id: 'btc-fwd-90', color: '#f7931a', pane: 1, context: true },
        { id: 'btc-fwd-30', color: '#f0d438', pane: 1, on: false, context: true },
        { id: 'btc-fwd-180', color: '#ef5350', pane: 1, on: false, context: true },
        { id: 'btc-past-30', color: '#26a69a', pane: 1, on: false, context: true }
      ]
    }
  ],
  flows: [
    {
      id: 'stablecoins',
      title: 'ocDtStables',
      info: 'ocDtStablesInfo',
      leftLog: true,
      lines: [
        { id: 'stablecoin-cap', color: '#26a69a', type: 'area' },
        { ...PRICE_LEFT, on: true },
        { id: 'stablecoin-issuance', color: '#26a69a', pane: 1, type: 'histogram' },
        { id: 'ssr', color: '#f0b90b', pane: 1, on: false }
      ]
    },
    {
      id: 'eth-exchange',
      title: 'ocDtEthExchange',
      info: 'ocDtEthExchangeInfo',
      lines: [
        { id: 'eth-exchange-reserve', color: '#2962ff', width: 2 },
        { id: 'eth-exchange-netflow', color: '#888', pane: 1, type: 'histogram' }
      ]
    }
  ]
}

// Without the series this edition has no source for. A chart left with only its context is not drawn, and one whose main
// pane is empty is moved up.
const known = (id: string): boolean => onchainMetric(id) !== undefined
const trimmed = (d: DetailSpec): DetailSpec[] => {
  if (d.lines.every((l) => known(l.id))) return [d]
  const lines = d.lines.filter((l) => known(l.id))
  const own = lines.filter((l) => !l.context)
  if (own.length === 0) return []
  const up = Math.min(...own.map((l) => l.pane ?? 0))
  return [{ ...d, lines: up === 0 ? lines : lines.map((l) => ({ ...l, pane: 0 })) }]
}
const perTab = <T, U>(all: Record<BtcTab, T[]>, f: (x: T) => U[]): Record<BtcTab, U[]> => ({
  valuation: all.valuation.flatMap(f),
  cycles: all.cycles.flatMap(f),
  onchain: all.onchain.flatMap(f),
  network: all.network.flatMap(f),
  derivatives: all.derivatives.flatMap(f),
  flows: all.flows.flatMap(f)
})
const ifKnown = (id: string): string[] => (known(id) ? [id] : [])
export const DETAILS = perTab(ALL_DETAILS, trimmed)

const ALL_PREVIEWS: Record<BtcTab, string[]> = {
  valuation: [
    'risk-score',
    'price-zscore',
    'mvrv',
    'mvrv-zscore',
    'nupl',
    'price-vs-cost',
    'thermocap-multiple'
  ],
  cycles: ['btc-return', 'btc-ath-return'],
  onchain: [
    'sopr',
    'nrpl',
    'nupl-sth',
    'nupl-lth',
    'lth-profit-momentum',
    'vdd-multiple',
    'supply-profit',
    'hashprice'
  ],
  network: ['hash-ma-30', 'difficulty-ribbon', 'active-addresses', 'fees-day-usd', 'tx-count'],
  derivatives: [
    'basis-quarterly',
    'basis-perp',
    'oi-mcap',
    'long-short',
    'taker-ratio',
    'put-call',
    'spot-cvd'
  ],
  flows: [
    'ssr',
    'dollar-premium',
    'exchange-netflow',
    'spot-cvd',
    'treasury-holdings',
    'stablecoin-issuance'
  ]
}

export const PREVIEWS = perTab(ALL_PREVIEWS, ifKnown)

// Series whose last value fills a tile of the tab
const ALL_TILE_SERIES: Record<BtcTab, string[]> = {
  valuation: ['btc-price', 'btc-ath-return', 'realized-price'],
  cycles: [],
  onchain: ['lth-supply', 'sth-supply', 'supply-profit', 'exchange-reserve', 'exchange-netflow'],
  network: ['tx-count', 'active-addresses'],
  derivatives: ['oi-usd', 'funding-rate', 'long-short', 'basis-quarterly', 'basis-perp'],
  flows: ['stablecoin-cap', 'stablecoin-issuance', 'exchange-netflow', 'eth-exchange-netflow']
}
export const TILE_SERIES = perTab(ALL_TILE_SERIES, ifKnown)
