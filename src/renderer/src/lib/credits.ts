import { EDITION_CREDITS, EDITION_DATA_CREDITS } from './creditsEdition'
import { LOGO_CREDIT_URL } from '../../../shared/logos'

// Credits of Settings > About. The wording between quotes in DATA_NOTICES is the one each publisher asks for: copy it from
// their terms, never rewrite it.

export interface Credit {
  name: string
  by: string
  license: string
  url: string
}
export interface DataCredit {
  name: string
  terms: string
  url: string
}

// Libraries shipped inside the app. Lightweight Charts asks for a visible TradingView attribution (Apache-2.0 NOTICE).
export const CREDITS: Credit[] = [
  {
    name: 'TradingView Lightweight Charts™',
    by: 'TradingView',
    license: 'Apache-2.0',
    url: 'https://www.tradingview.com/'
  },
  { name: 'PineTS', by: 'LuxAlgo', license: 'AGPL-3.0', url: 'https://github.com/LuxAlgo/PineTS' },
  {
    name: 'Monaco Editor',
    by: 'Microsoft',
    license: 'MIT',
    url: 'https://github.com/microsoft/monaco-editor'
  },
  { name: 'Electron', by: 'OpenJS Foundation', license: 'MIT', url: 'https://www.electronjs.org/' },
  { name: 'React', by: 'Meta', license: 'MIT', url: 'https://react.dev/' },
  // required attribution of the free logo service (symbol logos of the tabs, watchlists, status line)
  {
    name: 'Logos by AllInvestView',
    by: 'AllInvestView (Ticker Logos)',
    license: 'Free with attribution',
    url: LOGO_CREDIT_URL
  },
  ...EDITION_CREDITS,
  {
    name: 'web3icons',
    by: '0xa3k5 (coin logos)',
    license: 'MIT',
    url: 'https://github.com/0xa3k5/web3icons'
  },
  {
    name: 'Contract Metadata',
    by: 'MetaMask (coin logos)',
    license: 'ISC',
    url: 'https://github.com/MetaMask/contract-metadata'
  },
  {
    name: 'Chain Registry',
    by: 'Cosmos (coin logos)',
    license: 'CC BY 4.0',
    url: 'https://github.com/cosmos/chain-registry'
  },
  {
    name: 'Cryptocurrency Icons',
    by: 'spothq',
    license: 'CC0-1.0',
    url: 'https://github.com/spothq/cryptocurrency-icons'
  },
  {
    name: 'NS indicator suite',
    by: 'NightShadow1824 (included scripts whose name starts with NS)',
    license: 'MPL-2.0',
    url: 'https://mozilla.org/MPL/2.0/'
  },
  {
    name: 'Lexend',
    by: 'The Lexend Project Authors (font of the name MyCharts)',
    license: 'SIL OFL 1.1',
    url: 'https://github.com/googlefonts/lexend'
  }
]

// Data published under a licence, or free on condition that its source is named
export const DATA_CREDITS: DataCredit[] = [
  { name: 'Bitview (bitview.space)', terms: 'CC BY 4.0', url: 'https://bitview.space/' },
  {
    name: 'alternative.me',
    terms: 'Crypto Fear & Greed Index',
    url: 'https://alternative.me/crypto/fear-and-greed-index/'
  },
  { name: 'Coinalyze', terms: 'liquidations', url: 'https://coinalyze.net/' },
  {
    name: 'European Central Bank',
    terms: 'euro foreign exchange reference rates; the other pairs are calculated by the app',
    url: 'https://data.ecb.europa.eu/'
  },
  ...EDITION_DATA_CREDITS
]
