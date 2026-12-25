import type { Candle, SymbolMatch } from '../../shared/types'
import { ECB_CURRENCIES, ecbPair } from '../../shared/ecb'
import { aggregateCandles } from './aggregate'
import type { DataProvider } from './types'
import { getText } from './util'

// Euro foreign exchange reference rates of the European Central Bank: one value a day since 1999, set at 14:15 Frankfurt
// time and published around 16:00. Any pair of the list is worked out from the two rates against the euro. Free to
// reuse when the ECB is named, and the calculation said (providerDocs.ts).

const URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml' // every currency, 1 MB
const KEPT_MS = 3600_000
const FIRST_DAY = Date.UTC(1999, 0, 4) / 1000

// By day, oldest first: how many units of each currency one euro is worth
type Day = { time: number; perEuro: Record<string, number> }
let kept: { at: number; days: Promise<Day[]> } | null = null

async function download(): Promise<Day[]> {
  const xml = await getText(URL, {}, 60_000)
  const days = xml
    .split('<Cube time=')
    .slice(1)
    .map((part) => ({
      time: Date.parse(`${part.slice(1, 11)}T00:00:00Z`) / 1000,
      perEuro: {
        EUR: 1,
        ...Object.fromEntries(
          [...part.matchAll(/currency=["'](\w{3})["'] rate=["']([\d.]+)["']/g)].map((m) => [
            m[1],
            Number(m[2])
          ])
        )
      }
    }))
    .filter((d) => Number.isFinite(d.time))
  if (days.length === 0) throw new Error('The ECB sent no rates')
  return days.sort((x, y) => x.time - y.time)
}

function rates(): Promise<Day[]> {
  if (!kept || Date.now() - kept.at > KEPT_MS) {
    const days = download()
    kept = { at: Date.now(), days }
    days.catch(() => (kept = null)) // asked again next time
  }
  return kept.days
}

const nameOf = (symbol: string): string => {
  const pair = ecbPair(symbol)
  return pair ? `${ECB_CURRENCIES[pair[0]]} / ${ECB_CURRENCIES[pair[1]]}` : symbol
}
const PAIRS: SymbolMatch[] = Object.keys(ECB_CURRENCIES).flatMap((base) =>
  Object.keys(ECB_CURRENCIES)
    .filter((quote) => quote !== base)
    .map((quote) => ({
      symbol: base + quote,
      name: nameOf(base + quote),
      exchange: 'ECB',
      type: 'Currency',
      quoteType: 'CURRENCY'
    }))
)

export const ecb: DataProvider = {
  id: 'ecb',
  name: 'ECB reference rates',
  timeframes: ['1d', '1w', '1M'],
  providesInfo: true,
  symbolList: {
    complete: true,
    load: async () => PAIRS,
    pick: (items, query, limit) => {
      const words = query.toUpperCase().replace(/[/=]/g, ' ').split(/\s+/).filter(Boolean)
      return items
        .filter((m) => words.every((w) => `${m.symbol} ${m.name}`.toUpperCase().includes(w)))
        .slice(0, limit)
    }
  },
  async searchSymbols(query, limit) {
    return this.symbolList?.pick(PAIRS, query, limit) ?? []
  },
  async getCandles(symbol, timeframe, options = {}) {
    const pair = ecbPair(symbol)
    if (!pair) throw new Error(`Unknown currency pair: ${symbol} (written like EURUSD)`)
    const daily = (await rates()).flatMap(({ time, perEuro }): Candle[] => {
      const [base, quote] = pair.map((code) => perEuro[code])
      if (!base || !quote) return []
      const rate = quote / base
      return [{ time, open: rate, high: rate, low: rate, close: rate, volume: 0 }]
    })
    const all =
      timeframe === '1d'
        ? daily
        : aggregateCandles(daily, timeframe === '1w' ? 'week' : 'month').map((c, i, bars) => ({
            ...c,
            open: bars[i - 1]?.close ?? c.open
          }))
    const { since = FIRST_DAY, before = Infinity, maxCandles } = options
    const wanted = all.filter((c) => c.time >= since && c.time < before)
    const candles = maxCandles ? wanted.slice(-maxCandles) : wanted
    return {
      candles,
      hasMore: candles.length < wanted.length,
      info: {
        name: nameOf(symbol.toUpperCase()),
        exchange: 'ECB',
        currency: pair[1],
        quoteType: 'CURRENCY'
      }
    }
  }
}
