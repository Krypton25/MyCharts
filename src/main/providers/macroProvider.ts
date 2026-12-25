import { MACRO_SYMBOLS, macroCandles } from '../macro/macro'
import type { SymbolMatch, Timeframe } from '../../shared/types'
import type { CandleBatch, DataProvider } from './types'
import { DAILY_BASED, fromDaily } from './aggregate'

// Macro series (money supply, central bank balance sheets, government bond yields) as a data source:
// USM2, CAM2, CA01Y, US10Y, GLOBALM2… can be charted, compared and used by indicators like any symbol.
// Where the numbers come from is explained in main/macro/macro.ts.

export const macroProvider: DataProvider = {
  id: 'macro',
  name: 'Macro (central banks, treasuries)',
  timeframes: DAILY_BASED,
  uncachedTimeframes: DAILY_BASED, // revised figures: the series have their own cache (main/macro/macro.ts)
  providesInfo: true,
  listable: true,

  async searchSymbols(query: string, limit: number): Promise<SymbolMatch[]> {
    const q = query.trim().toUpperCase()
    return MACRO_SYMBOLS.filter((d) => d.group !== 'FX' || q !== '')
      .filter(
        (d) =>
          q === '' ||
          d.symbol.includes(q) ||
          d.name.toUpperCase().includes(q) ||
          d.group.toUpperCase().includes(q)
      )
      .slice(0, limit)
      .map((d) => ({
        symbol: d.symbol,
        name: d.name,
        exchange: d.group === 'Global' ? 'Macro' : d.group
      }))
  },

  async getCandles(symbol: string, timeframe: Timeframe): Promise<CandleBatch> {
    const def = MACRO_SYMBOLS.find((d) => d.symbol === symbol.toUpperCase())
    if (!def) throw new Error(`Unknown macro symbol: ${symbol}`)
    const candles = fromDaily(await macroCandles(def.symbol), timeframe)
    return {
      candles,
      hasMore: false,
      info: {
        name: def.name,
        exchange: def.group === 'Global' ? 'Macro' : def.group,
        currency: def.unit
      }
    }
  }
}
