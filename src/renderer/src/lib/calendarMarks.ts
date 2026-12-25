import { useEffect, useState, type RefObject } from 'react'
import type { IChartApi, Logical, UTCTimestamp } from 'lightweight-charts'
import type { Candle } from '../../../shared/types'
import type { EconomicEvent, EventImpact } from '../../../shared/calendar'
import type { Appearance } from './appearance'
import { useMarkCard } from './chartEvents'
import { currencyOf, guessCurrency } from './useCurrency'
import { indexAtOrBefore, timeToLogical } from '../../../shared/barAxis'

// Economic calendar marks (C) on daily and shorter charts: every event of one bar in a single mark, its colour the
// strongest impact, a click lists them. Which currencies count depends on the instrument (see calendarCurrencies).

export const CALENDAR_MAX_BAR_SEC = 86400 // daily and shorter

// Sources that only carry crypto: every pair there counts as US dollar (BTCUSDT, ETHBTC, SOL-EUR…)
export const CRYPTO_SOURCES: ReadonlySet<string> = new Set([
  'binance',
  'binancefutures',
  'hyperliquid',
  'bitstamp',
  'bybit',
  'bybitperp',
  'okx',
  'mexc',
  'gate',
  'btse',
  'kraken',
  'dexpools',
  'coins',
  'cryptocap',
  'onchain'
])

// The currencies whose events move this instrument: both sides of a currency pair (EURUSD=X: EUR and USD; CAD=X:
// USD and CAD), crypto the US dollar, anything else the currency it is quoted in (SHOP.TO: CAD only).
// null = every currency.
export function calendarCurrencies(
  providerId: string,
  symbol: string,
  info: { currency?: string; quoteType?: string } | null | undefined,
  scope: Appearance['calScope']
): Set<string> | null {
  if (scope === 'all') return null
  if (scope === 'usd') return new Set(['USD'])
  const s = symbol.toUpperCase()
  if (CRYPTO_SOURCES.has(providerId) || info?.quoteType?.toUpperCase() === 'CRYPTOCURRENCY')
    return new Set(['USD'])
  const pair = /^([A-Z]{3})([A-Z]{3})=X$/.exec(s)
  if (pair) return new Set([pair[1], pair[2]])
  const vsUsd = /^([A-Z]{3})=X$/.exec(s)
  if (vsUsd) return new Set(['USD', vsUsd[1]])
  return new Set([currencyOf(guessCurrency(symbol, info?.currency)).code])
}

const RANK: Record<EventImpact, number> = { high: 3, medium: 2, low: 1, holiday: 0 }

export function filterCalendar(
  events: EconomicEvent[],
  currencies: Set<string> | null,
  a: Pick<Appearance, 'calImpact'>
): EconomicEvent[] {
  // the level chosen and everything above it; holidays come with the low impact events
  const floor = RANK[a.calImpact]
  const wanted = (i: EventImpact): boolean => Math.max(RANK[i], RANK.low) >= floor
  return events.filter(
    (e) =>
      wanted(e.impact) &&
      (currencies === null || e.country === 'All' || currencies.has(e.country.toUpperCase()))
  )
}

export interface CalendarMark {
  key: string
  x: number
  events: EconomicEvent[] // in time order
  impact: EventImpact // the strongest of them
}

// Marks placed on the time scale: an event goes on the bar that contains it, or on the next bar when it falls in a
// gap (a release at 8:30 before a 9:30 open); after the last bar, at its place in the empty space on the right.
export function useCalendarMarks(
  chartRef: RefObject<IChartApi | null>,
  candles: Candle[],
  events: EconomicEvent[] | undefined,
  barSec: number
): {
  calMarks: CalendarMark[]
  calPick: CalendarMark | null
  setCalPick: (m: CalendarMark | null) => void
} {
  const [calMarks, setCalMarks] = useState<CalendarMark[]>([])
  const [calPick, setCalPick] = useState<CalendarMark | null>(null)
  useMarkCard(calPick !== null, '.cal-pop, .cal-mark', setCalPick)
  useEffect(() => {
    const chart = chartRef.current
    const list = events ?? []
    if (!chart || list.length === 0 || candles.length === 0 || barSec > CALENDAR_MAX_BAR_SEC) {
      setCalMarks([])
      setCalPick(null)
      return
    }
    const last = candles.length - 1
    // logical index of the bar an event belongs to (fractional bars never: whole indices only)
    const indexOf = (sec: number): number | null => {
      if (sec < candles[0].time) return null
      if (sec >= candles[last].time + barSec) return Math.floor(timeToLogical(candles, sec) ?? last)
      const i = indexAtOrBefore(candles, sec)
      return sec < candles[i].time + barSec ? i : Math.min(last, i + 1)
    }
    const groups = new Map<number, EconomicEvent[]>()
    for (const e of list) {
      const i = indexOf(Math.floor(e.time / 1000))
      if (i === null) continue
      const g = groups.get(i)
      if (g) g.push(e)
      else groups.set(i, [e])
    }
    const place = (): CalendarMark[] => {
      const scale = chart.timeScale()
      const out: CalendarMark[] = []
      for (const [i, evs] of groups) {
        const x =
          i <= last
            ? scale.timeToCoordinate(candles[i].time as UTCTimestamp)
            : scale.logicalToCoordinate(i as Logical)
        if (x === null) continue
        const sorted = evs.slice().sort((a, b) => a.time - b.time)
        const impact = sorted.reduce<EventImpact>(
          (m, e) => (RANK[e.impact] > RANK[m] ? e.impact : m),
          'holiday'
        )
        out.push({ key: `${i}`, x, events: sorted, impact })
      }
      setCalMarks(out)
      return out
    }
    const placed = place()
    // the open card follows its events: a value released while it is open shows up in it
    setCalPick((p) => p && (placed.find((m) => m.events[0].id === p.events[0].id) ?? null))
    const scale = chart.timeScale()
    const onMove = (): void => void place()
    scale.subscribeVisibleLogicalRangeChange(onMove)
    return () => scale.unsubscribeVisibleLogicalRangeChange(onMove)
  }, [chartRef, events, candles, barSec]) // chartRef never changes

  return { calMarks, calPick, setCalPick }
}
