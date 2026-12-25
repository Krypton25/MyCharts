import type { HeatmapQuote } from '../../shared/heatmap'
import { asArray, asNumber, asRecord } from '../../shared/values'
import { lastSessions } from '../providers/iex'
import { sharesOf } from './shares'
import { getJson } from '../providers/util'

// Quotes of the heatmaps. The US companies take their market value (shares.ts); the foreign ones, whose number of shares
// is not known here, what is traded of them: the average of the last sessions on IEX. The contracts on metals and energy
// come from Binance, live.

const SESSIONS = 5
const TICKERS_URL = 'https://fapi.binance.com/fapi/v1/ticker/24hr'
const isContract = (symbol: string): boolean => symbol.endsWith('USDT')

async function contracts(symbols: string[]): Promise<HeatmapQuote[]> {
  if (symbols.length === 0) return []
  const wanted = new Set(symbols)
  return asArray(await getJson(TICKERS_URL))
    .map(asRecord)
    .filter((x) => wanted.has(String(x.symbol)))
    .map((x) => ({
      symbol: String(x.symbol),
      price: asNumber(Number(x.lastPrice)),
      changePct: asNumber(Number(x.priceChangePercent)),
      capUsd: asNumber(Number(x.quoteVolume)),
      currency: 'USD'
    }))
}

async function stocks(symbols: string[]): Promise<HeatmapQuote[]> {
  if (symbols.length === 0) return []
  const [sessions, shares] = await Promise.all([
    lastSessions(SESSIONS),
    sharesOf(symbols).catch(() => new Map<string, number>())
  ])
  const byCap = shares.size > symbols.length / 2
  return symbols.flatMap((symbol) => {
    const bars = sessions.flatMap((bar) => bar(symbol) ?? [])
    const last = bars.at(-1)
    if (!last) return []
    const before = bars.at(-2)
    return {
      symbol,
      price: last.close,
      changePct: before ? (last.close / before.close - 1) * 100 : null,
      ...(byCap
        ? { capUsd: shares.has(symbol) ? last.close * (shares.get(symbol) as number) : null }
        : {
            capUsd: bars.reduce((sum, b) => sum + b.close * b.volume, 0) / bars.length,
            traded: true as const
          }),
      currency: 'USD'
    }
  })
}

// One source that does not answer leaves the tiles of the other
export async function heatmapQuotes(symbols: string[]): Promise<Record<string, HeatmapQuote>> {
  const answers = await Promise.allSettled([
    contracts(symbols.filter(isContract)),
    stocks(symbols.filter((s) => !isContract(s)))
  ])
  const quotes = answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : []))
  const refused = answers.find((a) => a.status === 'rejected')
  if (quotes.length === 0 && refused) throw refused.reason
  return Object.fromEntries(quotes.map((q) => [q.symbol, q]))
}
