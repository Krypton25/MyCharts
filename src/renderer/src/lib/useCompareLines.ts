import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { LineSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts'
import type { CompareLine } from '../components/CompareSettingsForm'
import type { Candle } from '../../../shared/types'
import { patchSeries, type Row } from './indicatorPlan'

// The compared symbols, drawn as plain lines on the price scale. The scale is in percent while they are there
// (ChartCell takes care of that), so each line starts at 0 % on the left edge of the screen and what is read between two
// curves is the distance travelled since then — the same thing TradingView shows.

// One value per bar of the chart: the last close of the symbol at that time (null before its first bar). Its own times
// must never reach the chart: they would stand on the time axis between the bars, and everything placed by bar number
// (drawings, patterns, the Home view) would move.
function closesOn(bars: Candle[], other: Candle[]): (number | null)[] {
  let i = -1
  return bars.map((b) => {
    while (i + 1 < other.length && other[i + 1].time <= b.time) i++
    return i < 0 ? null : other[i].close
  })
}

interface Lines {
  // change in % of each symbol since the left edge of the screen, at a bar of the chart
  changeAt: (id: string, index: number) => number | null
}

export function useCompareLines(
  chartRef: RefObject<IChartApi | null>,
  compares: CompareLine[] | undefined,
  bars: Candle[], // on the time axis, Live included
  seriesToken: unknown // changes with the main series: the lines are made again above it
): Lines {
  const list = compares ?? NOTHING
  const closes = useMemo(
    () => new Map(list.map((c) => [c.id, closesOn(bars, c.candles)])),
    [list, bars]
  )
  const drawn = useRef(new Map<string, { line: ISeriesApi<'Line'>; rows: Row[] }>())
  const look = JSON.stringify(
    list.filter((c) => c.visible).map((c) => [c.id, c.color, c.width, c.symbol])
  )
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const lines = drawn.current
    for (const [id, color, width, title] of JSON.parse(look) as [string, string, number, string][])
      lines.set(id, {
        rows: [],
        line: chart.addSeries(
          LineSeries,
          {
            color,
            lineWidth: Math.max(1, Math.min(4, width)) as 1 | 2 | 3 | 4,
            priceScaleId: 'right',
            lastValueVisible: false,
            priceLineVisible: false,
            crosshairMarkerVisible: false,
            title
          },
          0
        )
      })
    return () => {
      for (const { line } of lines.values())
        try {
          chart.removeSeries(line)
        } catch {
          /* the chart is already gone */
        }
      lines.clear()
    }
  }, [chartRef, look, seriesToken])
  // A Live tick only moves the last point: patched
  useEffect(() => {
    for (const [id, was] of drawn.current) {
      const values = closes.get(id) ?? []
      const rows = values.flatMap((value, i): Row[] =>
        value === null ? [] : [{ time: bars[i].time as UTCTimestamp, value }]
      )
      if (was.rows.length > 0 && rows.length > 0) patchSeries(was.line, was.rows, rows)
      else was.line.setData(rows)
      was.rows = rows
    }
  }, [closes, bars, look, seriesToken])

  // Bar at the left edge, where every line starts at 0 %: the legend counts from there too
  const [from, setFrom] = useState(0)
  const on = list.length > 0
  useEffect(() => {
    const scale = chartRef.current?.timeScale()
    if (!scale || !on) return
    const update = (): void =>
      setFrom(Math.max(0, Math.ceil(scale.getVisibleLogicalRange()?.from ?? 0)))
    update()
    scale.subscribeVisibleLogicalRangeChange(update)
    return () => scale.unsubscribeVisibleLogicalRangeChange(update)
  }, [chartRef, on, seriesToken])

  return {
    changeAt: (id, index) => {
      const values = closes.get(id) ?? []
      const start = values.find((v, i) => i >= from && v !== null)
      const value = values[index]
      return start && value !== null && value !== undefined ? (value / start - 1) * 100 : null
    }
  }
}
const NOTHING: CompareLine[] = []
