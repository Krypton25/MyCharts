import { CAP_SYMBOLS, capCandles, capSymbols } from '../crypto/cryptocap'
import type { SymbolMatch, Timeframe } from '../../shared/types'
import type { CandleBatch, DataProvider } from './types'
import { DAILY_BASED, fromDaily } from './aggregate'

// The market capitalisation indices as a data source: TOTAL, TOTAL3ES, BTC.D… behave like any other symbol,
// so they can be charted as candles, compared, put in a watchlist or watched by an alert.
// How the series are built — and the approximations that come with it — is explained in main/crypto/cryptocap.ts.
export const cryptocapProvider: DataProvider = {
  id: 'cryptocap',
  name: 'Market caps',
  timeframes: DAILY_BASED, // weekly and longer candles are grouped from the daily ones
  // Computed here from cached pairs: stored again, old days of an older method stayed next to the new ones (v3.14)
  uncachedTimeframes: DAILY_BASED,
  providesInfo: true,
  listable: true, // a short list of indices: the search shows them without typing

  async searchSymbols(query: string, limit: number): Promise<SymbolMatch[]> {
    const q = query.trim().toUpperCase()
    const all = await capSymbols()
    return all
      .filter((s) => q === '' || s.symbol.includes(q) || s.name.toUpperCase().includes(q))
      .slice(0, limit)
      .map((s) => ({ symbol: s.symbol, name: s.name, exchange: 'CryptoCap' }))
  },

  async getCandles(symbol: string, timeframe: Timeframe): Promise<CandleBatch> {
    const candles = fromDaily(await capCandles(symbol), timeframe)
    const known = CAP_SYMBOLS.find((d) => d.symbol === symbol.toUpperCase())
    const dominance = symbol.toUpperCase().endsWith('.D')
    return {
      candles,
      hasMore: false,
      info: {
        name: known?.about ?? `${symbol.toUpperCase()} market cap`,
        exchange: 'CryptoCap',
        currency: dominance ? '%' : 'USD'
      }
    }
  }
}
