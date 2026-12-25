import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { lwcSafe } from './lwcLimits'
import {
  MismatchDirection,
  type ISeriesApi,
  type SeriesType,
  type UTCTimestamp
} from 'lightweight-charts'
import type { Candle } from '../../../shared/types'
import type { ChartType } from './chartTheme'
import {
  fillMainSeries,
  lastPriceColor,
  mainPoints,
  paintBars,
  volumeColor,
  type BarColors
} from './chartSeries'
import { axisBars, isTimeBased } from './chartTypes'
import { mergeCandles, type LiveUpdate } from './live'

// Applies live candles to the existing series with update() (no rebuild: the view does not move).
// Returns the candles to show in the legend (props + live changes).
const same = (a: Candle, b: Candle): boolean =>
  a.time === b.time &&
  a.open === b.open &&
  a.high === b.high &&
  a.low === b.low &&
  a.close === b.close &&
  a.volume === b.volume

// Time of the last bar a series holds. One filled again with the live bars (a colour changed) can be ahead of the bars
// it was built with, and the library refuses an update older than its last bar.
const lastTimeOf = (s: ISeriesApi<SeriesType>): number =>
  Number(s.dataByIndex(Number.MAX_SAFE_INTEGER, MismatchDirection.NearestLeft)?.time ?? 0)

export function useLiveUpdate(
  liveUpdate: LiveUpdate | null,
  candles: Candle[],
  chartType: ChartType,
  mainSeriesRef: MutableRefObject<ISeriesApi<SeriesType> | null>,
  volumeRef: MutableRefObject<ISeriesApi<'Histogram'> | null>,
  busyRef?: MutableRefObject<boolean>, // true while the user is dragging the chart: the update waits for the end
  volumeDivRef?: MutableRefObject<number>, // the volume bars are divided by this (see lwcLimits.ts)
  barColorsRef?: MutableRefObject<BarColors | null>, // barcolor() of the indicators
  keepPlace: (redraw: () => Candle[]) => void = (redraw) => void redraw() // bricks: redraws without moving the view
): Candle[] {
  // Live changes, with the props they were applied to: new props make them stale from the very render they arrive in
  // (a bar replay that starts handed the whole history to the indicators for one render, and the view moved)
  const [liveCandles, setLiveCandles] = useState<{ base: Candle[]; list: Candle[] } | null>(null)
  const [retry, setRetry] = useState(0)
  const latestRef = useRef<Candle[]>(candles) // props + live changes
  // Last bar drawn on the current series (the series is rebuilt when the props change)
  const drawnRef = useRef<{ series: unknown; last: number }>({ series: null, last: 0 })

  // New data from the app (symbol change, older history...): start again from the props
  useEffect(() => {
    latestRef.current = candles
    setLiveCandles(null)
  }, [candles])

  useEffect(() => {
    const series = mainSeriesRef.current
    const volume = volumeRef.current
    if (!liveUpdate || !series || !volume || candles.length === 0) return undefined
    // Hands off while the chart is being dragged or scaled: redrawing in the middle of a move makes it jump
    if (busyRef?.current) {
      const id = window.setTimeout(() => setRetry((n) => n + 1), 200)
      return () => window.clearTimeout(id)
    }
    // Nothing moved (the same last bar sent again, which is most answers of a quiet market): no redraw, no re-render
    const before = latestRef.current
    const last = before[before.length - 1]
    if (
      last !== undefined &&
      liveUpdate.candles.every(
        (c) => c.time < last.time || (c.time === last.time && same(c, last))
      ) &&
      drawnRef.current.series === series
    ) {
      return undefined
    }

    // Freshly rebuilt series: it contains exactly the props, so it ends at the props' last bar
    if (drawnRef.current.series !== series) {
      drawnRef.current = { series, last: candles[candles.length - 1].time }
    }
    const merged = mergeCandles(latestRef.current, liveUpdate.candles)
    latestRef.current = merged
    const fromTime = drawnRef.current.last
    const tail = merged.filter((c) => c.time >= fromTime) // includes bars missed since the series was built

    try {
      if (isTimeBased(chartType)) {
        // one point per candle: update the bars that changed
        const points = mainPoints(chartType, merged)
        const s = series as ISeriesApi<SeriesType>
        const changed = paintBars(
          points.slice(points.length - tail.length),
          chartType,
          barColorsRef?.current ?? null
        )
        const from = lastTimeOf(s)
        for (const p of changed) if ((p as { time: number }).time >= from) s.update(p as never)
        const lineColor = lastPriceColor(chartType, changed[changed.length - 1])
        if (s.options().priceLineColor !== lineColor) s.applyOptions({ priceLineColor: lineColor })
      } else {
        // bricks / boxes depend on the whole history: rebuild them
        keepPlace(() => {
          fillMainSeries(series, chartType, merged, barColorsRef?.current ?? null)
          return axisBars(chartType, merged)
        })
      }
      const first = merged.length - tail.length
      const volumeFrom = lastTimeOf(volume as ISeriesApi<SeriesType>)
      tail.forEach((c, i) => {
        if (c.time < volumeFrom || !isTimeBased(chartType)) return // no volume under bricks
        volume.update({
          time: c.time as UTCTimestamp,
          value: lwcSafe(c.volume / (volumeDivRef?.current ?? 1)),
          color: volumeColor(c, merged[first + i - 1])
        })
      })
      drawnRef.current.last = merged[merged.length - 1].time
    } catch (e) {
      console.error('Live chart update failed:', e)
    }
    setLiveCandles({ base: candles, list: merged })
    return undefined
    // Runs once per batch of live candles only (other changes rebuild the series from the props)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveUpdate, retry])

  return liveCandles?.base === candles ? liveCandles.list : candles
}
