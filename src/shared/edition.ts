import type { AssetClass } from './screener'
import type { OverviewTabId } from './marketOverview'
import type { NewsRegion } from './news'

// What a key of the user can turn on (texts: i18n/keys.ts, banner: components/KeyBanner.tsx)
export type KeyedFeature =
  'stocksLive' | 'options' | 'stockMovers' | 'headlines' | 'world' | 'liquidations' | 'usMacro'

export interface Reference {
  providerId: string
  symbol: string
  label: string
}

// Only sources whose terms allow an app given to others.
export interface Edition {
  name: string // shown to the user
  appId: string // Windows identity of the app: two editions live side by side
  dataFolder: string // in %APPDATA%
  serverPort: number
  updates: boolean // its versions are published: it can check, download and install them (main/updates.ts)
  sources: string[] | 'all' // ids of the sources (main/providers/list.ts)
  companySources: string[] // their tickers are companies whose figures and events are known
  currencyRates: 'equities' | 'ecb' // where the rates to show a chart in another currency come from
  benchmarks: Record<'us' | 'tsx', Reference | null> // the index a stock is compared with (trade plan)
  seasonCompare: Reference[] // first comparison of the seasonality panel
  marketCaps: boolean // a source gives the supply of the coins: Caps tab, dominance, alt season, figures of a coin
  fundFlows: boolean // ETF flows, bitcoin held by companies
  metricsOff: string[] // bitcoin series (btcMetrics.ts) no source of the edition gives
  optionSource: string // the source whose tickers have option chains
  services: string[] | 'all' // keys that open no source of candles (main/providers/services.ts)
  keyed: Partial<Record<KeyedFeature, string[]>> // what a key turns on, and which one (any of the list)
  keyOwners: Record<string, { name: string; url: string }> // where to get each key
  signalsOff: { id: string; label: string; why: string }[] // recession signals (recession.ts) no source of the edition gives
  offerKeys: boolean // the first start presents the keys
  banksInMacro: boolean // the Macro panel shows them too, not only the Market overview
  start: {
    providerId: string
    symbol: string // chart of an empty workspace
    example: string // the example view of a new user (shared/starterView.ts): its first tab, then the second one
    second: { providerId: string; symbol: string }
    watchlist: { id: string; name: string; symbols: string[]; providerId?: string }[] // source: the first one unless said
  }
  hiddenPanels: string[] // ids of panels/registry.ts
  overviewTabs: OverviewTabId[] | 'all'
  valuations: boolean // gauges of the US market (Buffett, CAPE) in the Market overview
  news: boolean
  newsRegions: NewsRegion[] | 'all'
  newsCredit: { name: string; url: string } | null // under the headlines, asked by their source
  assetClasses: AssetClass[] | 'all' // hot tickers, screener
  autoLists: string[] | 'all' // ids of lib/autoWatchlists.ts
}

export const EDITION: Edition = {
  name: 'MyCharts',
  appId: 'com.mycharts.public',
  dataFolder: 'MyCharts-public',
  serverPort: 8775,
  updates: true,
  sources: [
    'binance',
    'binancefutures',
    'hyperliquid',
    'bitstamp',
    'ecb',
    'iex',
    'twelvedata',
    'alpaca',
    'onchain',
    'cryptocap',
    'macro',
    'calc'
  ],
  companySources: ['iex', 'alpaca', 'twelvedata'],
  currencyRates: 'ecb',
  benchmarks: { us: { providerId: 'iex', symbol: 'SPY', label: 'S&P 500 (SPY)' }, tsx: null },
  seasonCompare: [
    { providerId: 'binance', symbol: 'BTCUSDT', label: 'BTCUSDT' },
    { providerId: 'binance', symbol: 'ETHUSDT', label: 'ETHUSDT' },
    { providerId: 'iex', symbol: 'SPY', label: 'SPY' }
  ],
  marketCaps: true,
  fundFlows: false,
  metricsOff: ['cbbi', 'usdt-yield', 'treasury-holdings'],
  optionSource: 'alpaca',
  services: ['coinalyze'],
  keyOwners: {
    alpaca: { name: 'Alpaca', url: 'https://alpaca.markets/' },
    twelvedata: { name: 'Twelve Data', url: 'https://twelvedata.com/' },
    coinalyze: { name: 'Coinalyze', url: 'https://coinalyze.net/' }
  },
  signalsOff: [],
  offerKeys: true,
  banksInMacro: true,
  keyed: {
    stocksLive: ['alpaca', 'twelvedata'],
    options: ['alpaca'],
    stockMovers: ['alpaca'],
    headlines: ['alpaca'],
    world: ['twelvedata'],
    liquidations: ['coinalyze']
  },
  start: {
    providerId: 'binance',
    symbol: 'BTCUSDT',
    example: 'BTCUSDT',
    second: { providerId: 'binance', symbol: 'ETHUSDT' },
    watchlist: [
      {
        id: 'starter-majors',
        name: 'Majors',
        symbols: ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT']
      },
      {
        id: 'starter-infrastructure',
        name: 'Infrastructure',
        symbols: ['LINKUSDT', 'AVAXUSDT', 'DOTUSDT', 'NEARUSDT']
      },
      // Contracts that follow a price, live and without a key: not the shares themselves
      {
        id: 'starter-stocks',
        name: 'Stock contracts',
        providerId: 'binancefutures',
        symbols: ['SPYUSDT', 'QQQUSDT', 'AAPLUSDT', 'MSFTUSDT', 'NVDAUSDT', 'TSLAUSDT']
      },
      {
        id: 'starter-commodities',
        name: 'Metals and oil contracts',
        providerId: 'binancefutures',
        symbols: ['XAUUSDT', 'XAGUSDT', 'CLUSDT']
      }
    ]
  },
  hiddenPanels: [],
  overviewTabs: 'all',
  valuations: true,
  news: true,
  newsRegions: 'all',
  newsCredit: { name: 'GDELT Project', url: 'https://www.gdeltproject.org/' },
  assetClasses: ['stocks', 'crypto', 'futures', 'forex'],
  autoLists: ['sectors', 'etfs', 'narratives', 'cryptoIndexes', 'macro', 'indices', 'mega']
}

export const kept = <T extends string>(list: T[] | 'all', id: T): boolean =>
  list === 'all' || list.includes(id)
