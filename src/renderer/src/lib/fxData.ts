import type { Candle } from '../../../shared/types'
import { t } from '../i18n'
import { DOLLAR_INDEX, FX_LEGS, FX_SOURCE } from './overviewEdition'
import { useKept, type KeptState } from './useKept'

// Daily closes of each major currency against the US dollar, shared by the currency strength map and the
// DXY tile. A cross (EUR/JPY) is the ratio of two dollar legs, so 8 downloads give the 28 pairs.

export const CURRENCIES = ['USD', 'EUR', 'JPY', 'GBP', 'CHF', 'CAD', 'AUD', 'NZD', 'SEK'] as const
export type Currency = (typeof CURRENCIES)[number]
export const MAJORS: Currency[] = ['USD', 'EUR', 'JPY', 'GBP', 'CHF', 'CAD', 'AUD', 'NZD']

export type FxPeriod = '1d' | '1w' | '1m'
const BACK: Record<FxPeriod, number> = { '1d': 0, '1w': 7 * 86400, '1m': 30 * 86400 }

type FxData = { ok: true; candles: ReadonlyMap<string, Candle[]>; oldAt?: number }
let candles: ReadonlyMap<string, Candle[]> = new Map() // a leg that does not answer keeps its last closes

async function loadFx(): Promise<FxData | { ok: false; error: string }> {
  const symbols = [
    ...Object.values(FX_LEGS).map((l) => l.symbol),
    ...(DOLLAR_INDEX ? [DOLLAR_INDEX] : [])
  ]
  const answers = await Promise.all(
    symbols.map((symbol) =>
      window.api.getCandles({ providerId: FX_SOURCE, symbol, timeframe: '1d', maxAgeSec: 290 })
    )
  )
  const came = answers.flatMap((res, i): [string, Candle[]][] =>
    res.ok && res.candles.length > 1 ? [[symbols[i], res.candles]] : []
  )
  if (came.length === 0) {
    const refused = answers.find((res) => !res.ok)
    return { ok: false, error: refused && !refused.ok ? refused.error : t('fxNoData') }
  }
  candles = new Map([...candles, ...came])
  const copies = answers.flatMap((res) => (res.ok && res.oldAt !== undefined ? [res.oldAt] : []))
  return { ok: true, candles, oldAt: copies.length > 0 ? Math.min(...copies) : undefined }
}

const NONE: ReadonlyMap<string, Candle[]> = new Map()
export function useFx(): { candles: ReadonlyMap<string, Candle[]>; state: KeptState<FxData> } {
  const state = useKept('fx', loadFx, 5 * 60_000)
  return { candles: state.data?.candles ?? NONE, state }
}

// Last close and the close `period` ago (1d: the bar before the last one)
export function closes(
  c: Candle[] | undefined,
  period: FxPeriod
): { now: number; then: number } | null {
  if (!c || c.length < 2) return null
  const last = c[c.length - 1]
  if (period === '1d') return { now: last.close, then: c[c.length - 2].close }
  const limit = last.time - BACK[period]
  for (let i = c.length - 2; i >= 0; i--)
    if (c[i].time <= limit) return { now: last.close, then: c[i].close }
  return null
}

// Move of each currency against the dollar over the period, as a fraction (USD = 0)
export function usdMoves(
  candles: ReadonlyMap<string, Candle[]>,
  period: FxPeriod
): Partial<Record<Currency, number>> {
  const out: Partial<Record<Currency, number>> = { USD: 0 }
  for (const [cur, leg] of Object.entries(FX_LEGS) as [
    Exclude<Currency, 'USD'>,
    (typeof FX_LEGS)['EUR']
  ][]) {
    const c = closes(candles.get(leg.symbol), period)
    if (!c || c.then === 0 || c.now === 0) continue
    out[cur] = leg.inverse ? c.then / c.now - 1 : c.now / c.then - 1
  }
  return out
}

// Move of a against b, %: (1 + move of a in USD) / (1 + move of b in USD) - 1
export const crossMove = (ra: number, rb: number): number => ((1 + ra) / (1 + rb) - 1) * 100
