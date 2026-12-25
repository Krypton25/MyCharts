import { EDITION } from '../../../shared/edition'
import { useCallback, useMemo, useRef, useState } from 'react'
import type { EarningsEvent, EconomicEvent } from '../../../shared/calendar'
import { analyzeTf, sanitizeMtfPrefs, type TfAnalysis } from '../../../shared/mtf'
import { PLAN_STYLES, type PlanData, type PlanStyle } from '../../../shared/planCheck'
import {
  PERIOD_TF,
  benchmarkOf,
  planTech,
  previousPeriod,
  sessionOf,
  type ConfluenceData
} from '../../../shared/planConfluence'
import type { Candle, SymbolInfo, Timeframe } from '../../../shared/types'
import { CALENDAR_MONTHS } from './calendarData'
import { CRYPTO_SOURCES, calendarCurrencies } from './calendarMarks'
import { livePrice } from './livePrice'
import { usePref } from './usePref'
import { useVisibleInterval } from './visibility'

const REFRESH_MS = 60_000

type Earnings = EarningsEvent | null | 'none'

// Each part keeps the ticker (and style) it belongs to: an answer for another one is never shown
interface Frames {
  key: string
  now: number
  list: { tf: Timeframe; candles: Candle[] }[]
}
interface Events {
  key: string
  economic: EconomicEvent[] | null
  earnings: Earnings
  market: { label: string; tf: Timeframe; candles: Candle[] } | null | 'none' // trend of the market it moves with
}

const orNull = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null)

// Earnings are asked for stocks only. A stock of a source without that information stays « not known ».
async function earningsOf(
  providerId: string,
  symbol: string,
  info: SymbolInfo | undefined
): Promise<Earnings> {
  if (CRYPTO_SOURCES.has(providerId)) return 'none'
  if (!EDITION.companySources.includes(providerId))
    return providerId === 'twelvedata' && !symbol.includes('/') ? null : 'none'
  if (/[=^/]/.test(symbol)) return 'none' // currencies, futures and indices
  const kind = info?.quoteType?.toUpperCase()
  if (kind !== undefined && kind !== 'EQUITY') return 'none'
  const res = await orNull(window.api.calendar.earnings([symbol]))
  return res?.ok ? (res.events.find((e) => e.symbol === symbol) ?? null) : null
}

async function framesOf(
  providerId: string,
  symbol: string,
  tfs: Timeframe[]
): Promise<{ list: Frames['list']; info: SymbolInfo | undefined }> {
  const answers = await Promise.all(
    tfs.map((timeframe) => orNull(window.api.getCandles({ providerId, symbol, timeframe })))
  )
  return {
    list: answers.flatMap((a, i) =>
      a?.ok && a.candles.length > 0 ? [{ tf: tfs[i], candles: a.candles }] : []
    ),
    info: answers.flatMap((a) => (a?.ok && a.info ? [a.info] : []))[0]
  }
}

async function eventsOf(
  providerId: string,
  symbol: string,
  info: SymbolInfo | undefined,
  tf: Timeframe
): Promise<Omit<Events, 'key'>> {
  const bench = benchmarkOf(providerId, symbol)
  const [econ, earnings, index] = await Promise.all([
    orNull(window.api.calendar.economic(CALENDAR_MONTHS)),
    earningsOf(providerId, symbol, info),
    bench ? framesOf(bench.providerId, bench.symbol, [tf]) : null
  ])
  const currencies = calendarCurrencies(providerId, symbol, info, 'auto')
  return {
    economic: econ?.ok
      ? econ.events.filter((e) => e.country === 'All' || currencies?.has(e.country) !== false)
      : null,
    earnings,
    market: !bench
      ? 'none'
      : index?.list[0]
        ? { label: bench.label, tf, candles: index.list[0].candles }
        : null
  }
}

// What the Plan check reads for a ticker, every minute while the tab is on screen: the candles of its timeframes
// first (`data` is null until then), the live price and the calendar as they come. Outside the sessions the live price
// takes seconds: the last close stands in for it.
export function usePlanData(
  providerId: string,
  symbol: string,
  style: PlanStyle,
  chartTf: Timeframe
): { data: PlanData | null; confluence: ConfluenceData | null; eventsPending: boolean } {
  const ticker = `${providerId}|${symbol}`
  const key = `${ticker}|${style}|${chartTf}`
  const [frames, setFrames] = useState<Frames | null>(null)
  const [live, setLive] = useState<{ key: string; price: number } | null>(null)
  const [events, setEvents] = useState<Events | null>(null)
  const [mtfPrefs] = usePref<unknown>('mtfPanel', null) // the trend is read as in the multi-timeframe panel
  const requestRef = useRef(0)

  const refresh = useCallback(async (): Promise<void> => {
    const id = ++requestRef.current
    const current = (): boolean => id === requestRef.current // a newer request wins
    void orNull(livePrice(providerId, symbol)).then((p) => {
      if (p && current()) setLive({ key: ticker, price: p.last })
    })
    const { tfs, atrTf } = PLAN_STYLES[style]
    const { list, info } = await framesOf(providerId, symbol, [
      ...new Set([...tfs, PERIOD_TF[style], chartTf])
    ])
    if (!current()) return
    setFrames({ key, now: Date.now(), list })
    const next = await eventsOf(providerId, symbol, info, atrTf)
    if (current()) setEvents({ key: ticker, ...next })
  }, [providerId, symbol, style, chartTf, ticker, key])
  useVisibleInterval(refresh, REFRESH_MS)

  const known = events?.key === ticker ? events : null
  const livePriceNow = live?.key === ticker ? live.price : null
  const trend = useMemo(() => sanitizeMtfPrefs(mtfPrefs).trend, [mtfPrefs])
  const all = useMemo(
    () =>
      frames?.key === key
        ? frames.list
            .map((f) => analyzeTf(f.tf, f.candles, trend))
            .filter((a): a is TfAnalysis => a !== null)
        : [],
    [frames, key, trend]
  )
  const data = useMemo(() => {
    if (!frames || frames.key !== key) return null
    const analyses = all.filter((a) => PLAN_STYLES[style].tfs.includes(a.tf))
    return {
      now: frames.now,
      price: livePriceNow ?? analyses[0]?.close ?? null,
      analyses,
      economic: known?.economic ?? null,
      earnings: known ? known.earnings : ('none' as const) // null: the date is not known
    }
  }, [frames, key, style, all, livePriceNow, known])
  const confluence = useMemo<ConfluenceData | null>(() => {
    if (!frames || frames.key !== key) return null
    const { tfs, atrTf } = PLAN_STYLES[style]
    const candlesOf = (tf: Timeframe): Candle[] =>
      frames.list.find((f) => f.tf === tf)?.candles ?? []
    const nowSec = frames.now / 1000
    const chart = all.find((a) => a.tf === chartTf)
    const bench = known?.market ?? null
    const index =
      bench !== null && bench !== 'none' && bench.tf === atrTf
        ? analyzeTf(atrTf, bench.candles, trend)
        : null
    return {
      analyses: all.filter((a) => tfs.includes(a.tf)),
      tech: planTech(candlesOf(atrTf)),
      chart: tfs.includes(chartTf)
        ? 'none'
        : chart
          ? { tf: chartTf, bias: chart.trend.bias }
          : null,
      period: previousPeriod(candlesOf(PERIOD_TF[style]), PERIOD_TF[style], nowSec),
      market:
        bench === 'none'
          ? 'none'
          : bench && index
            ? { label: bench.label, tf: atrTf, bias: index.trend.bias }
            : null,
      session: sessionOf(providerId, symbol, nowSec) ?? 'none'
    }
  }, [frames, key, style, chartTf, all, known, trend, providerId, symbol])
  return { data, confluence, eventsPending: known === null }
}
