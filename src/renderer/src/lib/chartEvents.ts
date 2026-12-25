import { useEffect, useState, type RefObject } from 'react'
import type { IChartApi, UTCTimestamp } from 'lightweight-charts'
import { useEscape } from './useDismiss'
import type { Candle } from '../../../shared/types'
import type { ChartEvent } from '../../../shared/marketExtras'
import { indexAtOrBefore } from '../../../shared/barAxis'
import { sessionAt, type Market } from '../../../shared/usMarket'

export interface EventMark {
  ev: ChartEvent
  x: number
  bar: Candle
}

// The card opened by a mark closes with Escape and at a press anywhere but on it or on another mark
export function useMarkCard(open: boolean, inside: string, set: (none: null) => void): void {
  useEscape(open, () => set(null))
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent): void => {
      if (!(e.target as HTMLElement | null)?.closest(inside)) set(null)
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [open, inside, set])
}

// Dividends (D), splits (S) and results (E) on one line just above the volume, so they line up whatever the price
// does. Positions are read from the time scale and refreshed when the view moves. `events` undefined: none shown.
export function useEventMarks(
  chartRef: RefObject<IChartApi | null>,
  candles: Candle[],
  events: ChartEvent[] | undefined,
  resetKey: unknown
): {
  eventMarks: EventMark[]
  eventPick: EventMark | null
  setEventPick: (m: EventMark | null) => void
} {
  const [eventMarks, setEventMarks] = useState<EventMark[]>([])
  const [eventPick, setEventPick] = useState<EventMark | null>(null)
  // The details close at the first click elsewhere, and with a new symbol or timeframe
  useEffect(() => setEventPick(null), [resetKey])
  useMarkCard(eventPick !== null, '.ev-pop, .ev-mark', setEventPick)
  useEffect(() => {
    const chart = chartRef.current
    const list = events ?? []
    if (!chart || list.length === 0 || candles.length === 0) {
      setEventMarks([])
      return
    }
    const place = (): void => {
      const scale = chart.timeScale()
      const out: EventMark[] = []
      for (const ev of list) {
        const bar = candles[indexAtOrBefore(candles, ev.time)]
        const x = bar ? scale.timeToCoordinate(bar.time as UTCTimestamp) : null
        if (x !== null) out.push({ ev, x, bar })
      }
      setEventMarks(out)
    }
    place()
    const scale = chart.timeScale()
    scale.subscribeVisibleTimeRangeChange(place)
    return () => scale.unsubscribeVisibleTimeRangeChange(place)
  }, [chartRef, events, candles]) // chartRef never changes

  return { eventMarks, eventPick, setEventPick }
}

// Earnings surprise in % of the estimate (null when one of the two is missing)
export function surprise(ev: ChartEvent): number | null {
  if (ev.epsActual === undefined || ev.epsEstimate === undefined || ev.epsEstimate === 0)
    return null
  return ((ev.epsActual - ev.epsEstimate) / Math.abs(ev.epsEstimate)) * 100
}
// beat (green), miss (red), in line within 2 % or not reported yet (white)
export function surpriseClass(ev: ChartEvent): string {
  const s = surprise(ev)
  if (s === null) return ev.epsActual === undefined ? 'ev-future' : 'ev-flat'
  return s > 2 ? 'ev-beat' : s < -2 ? 'ev-miss' : 'ev-flat'
}

// Consecutive bars outside the regular US session, as [first time, last time]
export function extendedRanges(candles: Candle[], market: Market): [number, number][] {
  const out: [number, number][] = []
  let start: number | null = null
  let prev = 0
  for (const c of candles) {
    const ext = sessionAt(market, c.time) !== 'regular'
    if (ext && start === null) start = c.time
    if (!ext && start !== null) {
      out.push([start, prev])
      start = null
    }
    prev = c.time
  }
  if (start !== null) out.push([start, prev])
  return out
}

// How many dividends the company pays in a year, read from the spacing around this one (quarterly 4, monthly 12…)
export function paymentsPerYear(events: ChartEvent[], ev: ChartEvent): number {
  const times = events
    .filter((e) => e.kind === 'dividend')
    .map((e) => e.time)
    .sort((a, b) => a - b)
  const i = times.indexOf(ev.time)
  if (i < 0 || times.length < 2) return 4
  const gaps: number[] = []
  for (let k = Math.max(1, i - 2); k <= Math.min(times.length - 1, i + 2); k++)
    gaps.push((times[k] - times[k - 1]) / 86400)
  gaps.sort((a, b) => a - b)
  const median = gaps[Math.floor(gaps.length / 2)]
  return median > 0 ? Math.max(1, Math.min(12, Math.round(365 / median))) : 4
}
