// Where the bitcoin series come from, as their descriptions say it. The credit is asked by the licence of the data.

export const CHAIN = 'Bitview, bitview.space, CC BY 4.0' // price, supply, activity
export const NODE = CHAIN // mining, fees
export const EXCHANGES = 'Coin Metrics, CC BY-NC 4.0' // coins on the exchanges
export const STABLECOINS = 'Coin Metrics, CC BY-NC 4.0, the ones among the biggest coins'
export const BLOCK_TIME = `over a week (${CHAIN})`
export const HOLD_DAYS = 150 // a coin that has not moved for longer belongs to a long-term holder
export const RECENT = `${CHAIN}.`
export const HOLDERS = RECENT
// Source of the coin data, whose terms ask for a visible link
export const COIN_CREDIT_URL = 'https://bitview.space/'

// Volatility and open interest of the options
export const IV_INDEX = 'BVOL'
export const IV_ABOUT =
  'Binance bitcoin volatility index: the 30-day implied volatility of its options, since June 2023.'
export const OPTIONS_VENUE = 'Binance'
// How far back these two go, and how to say it
interface Kept {
  text: string
  history: 'full' | 'local'
}
export const MEMPOOL_KEPT: Kept = {
  text: 'one value a day kept by the app from the first launch',
  history: 'local'
}
export const STRATEGY_COST: Kept = {
  text: 'Its cost comes from its quarterly reports to the SEC: it moves four times a year.',
  history: 'full'
}

// Series replaced by another: a chart, an alert or a script that names the former one reads the new one
export const REPLACED: Partial<Record<string, string>> = {}
