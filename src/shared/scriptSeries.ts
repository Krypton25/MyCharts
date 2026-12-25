import { onchainMetric } from './btcMetrics'
import { REQUEST_CALL, type InputValue } from './indicators'

// The daily series of other symbols in a script: request.security("ONCHAIN:mvrv-zscore", "D", close), "MACRO:GLI",
// "EQUITIES:DX-Y.NYB"… A script has no network: the main process reads the names written in it, or in its text inputs, and
// sends the series along (main/indicators/runner.ts); the engine serves them (chartProvider, main/indicators/worker.ts).

// lateDays: a series that stopped longer before the last bar of the chart is told (macro figures come every month)
const SOURCES = {
  ONCHAIN: { providerId: 'onchain', lateDays: 4 },
  MACRO: { providerId: 'macro', lateDays: 100 },
  EQUITIES: { providerId: 'equities', lateDays: 6 },
  IEX: { providerId: 'iex', lateDays: 6 },
  ECB: { providerId: 'ecb', lateDays: 6 },
  BINANCE: { providerId: 'binance', lateDays: 4 },
  CRYPTOCAP: { providerId: 'cryptocap', lateDays: 4 }
} as const
type Source = keyof typeof SOURCES
export const SERIES_PREFIXES = Object.keys(SOURCES).map((s) => `${s}:`)
const TICKER = new RegExp(`\\b(${Object.keys(SOURCES).join('|')}):([\\w^][\\w.^=-]*)`, 'gi')

export interface SeriesRef {
  id: string // what the engine asks for: it drops the source, and the case is ours
  name: string // as written: "EQUITIES:DX-Y.NYB"
  providerId: string
  symbol: string
  lateDays: number
}

// Candles of the series (shared/candlePack.ts), or why it could not be read
export type ScriptSeries = { name: string; lateDays: number } & (
  { packed: Float64Array } | { error: string }
)

export function seriesIn(code: string, inputs: Record<string, InputValue> = {}): SeriesRef[] {
  if (!REQUEST_CALL.test(code)) return []
  const texts = [code, ...Object.values(inputs).filter((v) => typeof v === 'string')]
  const refs = texts.flatMap((text) =>
    [...text.matchAll(TICKER)].map((m): SeriesRef => {
      const source = m[1].toUpperCase() as Source
      const symbol = source === 'ONCHAIN' ? m[2].toLowerCase() : m[2].toUpperCase()
      return { id: symbol.toLowerCase(), name: `${source}:${symbol}`, symbol, ...SOURCES[source] }
    })
  )
  return [...new Map(refs.map((r) => [r.name, r])).values()]
}

// Why a script cannot read this series; null when it can. The returns AFTER each date are in the ₿ panel to look back:
// read by a strategy, they would be the future.
export function seriesProblem(ref: SeriesRef, all: SeriesRef[]): string | null {
  const twin = all.find((r) => r.id === ref.id && r.name !== ref.name)
  if (twin) return `${twin.name} has the same symbol: a script can only read one of them`
  if (ref.providerId !== 'onchain') return null
  if (!onchainMetric(ref.symbol))
    return 'it does not exist, the ids are the symbols of the On-chain source'
  return ref.symbol.startsWith('btc-fwd-')
    ? 'it holds what the price did after each date, a script cannot read it'
    : null
}
