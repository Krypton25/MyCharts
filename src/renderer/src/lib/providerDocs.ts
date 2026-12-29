import { EDITION_DOCS } from './providerDocsEdition'

// What each data source gives and what it limits: shown in Settings > Market data. Written by hand from the
// documentation of each service (free plans), so check the service itself if a limit matters to you.
export interface SourceDoc {
  id: string // provider id when it is one (providers/index.ts), otherwise a service name
  name: string
  gives: string
  limits: string
  key: 'none' | 'free' // an API key is needed (free account)
  group: SourceGroup
}

// Sections of Settings > Market data, in this order
export type SourceGroup = 'stocks' | 'other' | 'crypto'
export const SOURCE_GROUPS: SourceGroup[] = ['stocks', 'other', 'crypto']

export const SOURCE_DOCS: SourceDoc[] = [
  {
    id: 'binance',
    name: 'Binance (spot)',
    gives: 'Crypto spot pairs, candles from 1m, full history, 24h quotes.',
    limits:
      'Public endpoints, about 6000 weight/min per IP; the app asks 1000 candles per request and waits when it nears the limit.',
    key: 'none',
    group: 'crypto'
  },
  {
    id: 'binancefutures',
    name: 'Binance Futures',
    gives:
      'USD-M perpetual and quarterly contracts, candles from 1m. Also feeds the liquidation heatmap estimate.',
    limits:
      'Public, 2400 weight/min per IP. Open interest and long/short ratio history: the last 30 days only.',
    key: 'none',
    group: 'crypto'
  },
  {
    id: 'hyperliquid',
    name: 'Hyperliquid',
    gives:
      'Perpetual contracts traded on a blockchain, at any hour: coins, and US stocks, indices, metals, energy and a few currencies (NVDA:XYZ, SP500:XYZ). Candles from 1m.',
    limits:
      'Public, 1200 points/min per IP. The latest 5000 candles of each timeframe. Stocks and indices start between late 2025 and 2026; a contract follows a price, it is not the share itself.',
    key: 'none',
    group: 'crypto'
  },
  {
    id: 'bitstamp',
    name: 'Bitstamp',
    gives:
      'Spot pairs against real dollars, euros and pounds (BTCUSD, ETHEUR), bitcoin since 2011. Candles from 1m to 3 days, weeks and months built from the days.',
    limits: 'Public, no key. 10,000 requests every 10 minutes.',
    key: 'none',
    group: 'crypto'
  },
  {
    id: 'twelvedata',
    name: 'Twelve Data',
    gives: 'Stocks, ETFs, forex, indices, commodities, crypto.',
    limits:
      'Free plan: 8 calls per minute and 800 per day; data can be delayed. Each symbol search costs a call.',
    key: 'free',
    group: 'stocks'
  },
  {
    id: 'alpaca',
    name: 'Alpaca',
    gives:
      'US stocks and ETFs since 2016, whole market. The last 15 minutes come from the IEX exchange only: right price, small part of the volume.',
    limits:
      'Free plan: 200 calls per minute. Needs the key id and the secret of a free paper trading account.',
    key: 'free',
    group: 'stocks'
  },
  {
    id: 'iex',
    name: 'IEX (US stocks)',
    gives:
      'US stocks and funds without an account: daily, weekly and monthly candles of all of them, and from 5 minutes to 4 hours for the thousand most traded, pre-market and after-hours included. Data provided for free by IEX. By accessing or using IEX Historical Data, you agree to the IEX Historical Data Terms of Use (iex.io/legal/hist-data-terms).',
    limits:
      'Trades made on the IEX exchange only: right prices, but a few percent of the volume, and a high or a low can be missed. A day comes during the next night. The daily history starts in September 2022, the intraday one at the end of December 2026. Splits are found from the prices and the SEC filings: one of a very small company can be missing.',
    key: 'none',
    group: 'stocks'
  },
  {
    id: 'coinalyze',
    name: 'Coinalyze (liquidations)',
    gives:
      'Daily long / short liquidations of the BTC perpetual markets (Cryptocurrencies & Bitcoin).',
    limits: 'Free account, 40 calls per minute per key. Without a key the histogram stays empty.',
    key: 'free',
    group: 'crypto'
  },
  {
    id: 'logos',
    name: 'Symbol logos (Ticker Logos, web3icons, Contract Metadata, Chain Registry, Cryptocurrency Icons)',
    gives:
      'Company logos by ticker (AllInvestView Ticker Logos; a fund shows its issuer, a tokenised stock its company) and coin logos (web3icons, MIT; for the coins it does not have, MetaMask Contract Metadata, ISC, Cosmos Chain Registry, CC BY 4.0, read on GitHub, and cryptocurrency-icons, CC0, via jsDelivr), shown in the tabs, watchlists and status line. Kept in the local database.',
    limits:
      'No key. Ticker search 60 requests/min, logos 20,000/day per IP; the app asks each logo once and spaces its searches. Coins: open-license sets only, so many small coins have none. A symbol without a logo gets a badge drawn by the app: letters, flags or a simple icon. The logos stay trademarks of their owners and only identify the symbol. Attribution link required for the company logos (under the lists and in Settings > About).',
    key: 'none',
    group: 'other'
  },
  {
    id: 'ecb',
    name: 'ECB reference rates',
    gives:
      'Currencies: 30 of them, any pair (EURUSD, USDJPY), one value a day since 1999. Source: European Central Bank; the pairs without the euro are calculated by the app.',
    limits:
      'Public, no key. Reference values set at 14:15 in Frankfurt, for information only: not prices one can trade at. No open, high, low or volume.',
    key: 'none',
    group: 'other'
  },
  ...EDITION_DOCS
]
