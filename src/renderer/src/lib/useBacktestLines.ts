import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import {
  LineSeries,
  LineType,
  PriceScaleMode,
  type AutoscaleInfo,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp
} from 'lightweight-charts'
import type { Candle } from '../../../shared/types'
import { followRange } from './followScale'
import { patchSeries, type Row } from './indicatorPlan'
import type { BacktestValue } from './strategyMarks'
import type { PriceRange } from './useAxisMouse'
import { cssVar, useTheme } from './useTheme'

// The last backtest over the price of its symbol: what the capital became with the strategy (after each closed trade, in
// steps) and with a buy & hold. Both on a scale of their own, never on the price axis, which follows it when the axis is
// zoomed or moved by hand. Only on the bars of the chart: a
// time of its own would shift everything placed by bar number.

const SCALE = 'backtest'
const MARGINS = { top: 0.1, bottom: 0.25 } // over the volume
const COLORS = { strategy: '--accent', hold: '--warning' } as const
type Name = keyof typeof COLORS

function rowsOf(value: BacktestValue, bars: Candle[]): Record<Name, Row[]> {
  let next = 0
  let equity = value.capital
  const tested = bars.filter((b) => b.time >= value.from && b.time <= value.to)
  return {
    hold: tested.map((b) => ({ time: b.time as UTCTimestamp, value: b.close * value.holdUnits })),
    strategy: tested.map((b) => {
      while (next < value.equity.length && value.equity[next].t <= b.time)
        equity = value.equity[next++].v
      return {
        time: b.time as UTCTimestamp,
        value: b.time === value.to ? value.equityFinal : equity
      }
    })
  }
}

export function useBacktestLines(
  chartRef: RefObject<IChartApi | null>,
  value: BacktestValue | null,
  bars: Candle[], // on the time axis, Live included
  logScale: boolean,
  seriesToken: unknown, // changes with the main series: the lines are made again above it
  axis: {
    manualRangeRef: RefObject<PriceRange | null> // null: automatic
    leftAutoRangeRef: RefObject<PriceRange | null>
  }
): void {
  const { manualRangeRef, leftAutoRangeRef } = axis
  const theme = useTheme()
  const rows = useMemo(() => value && rowsOf(value, bars), [value, bars])
  const drawn = useRef(new Map<Name, { line: ISeriesApi<'Line'>; rows: Row[] }>())
  const on = value !== null
  // Automatic range of each line, kept while the axis is manual, and the range of the axis it goes with
  const auto = useRef(new Map<Name, PriceRange>())
  const from = useRef<PriceRange | null>(null)
  useEffect(() => {
    auto.current.clear() // another backtest: another capital, another period
    from.current = null
  }, [value])
  const autoscale = useCallback(
    (name: Name, base: () => AutoscaleInfo | null): AutoscaleInfo | null => {
      const manual = manualRangeRef.current
      const known = auto.current.has(name)
      const info = manual && known ? null : base()
      if (info?.priceRange)
        auto.current.set(name, { min: info.priceRange.minValue, max: info.priceRange.maxValue })
      if (!manual) {
        from.current = null
        return info
      }
      // lines that appear on an axis already manual start from the range on screen
      from.current ??= (known ? leftAutoRangeRef.current : null) ?? manual
      const ranges = [...auto.current.values()]
      const price = chartRef.current?.priceScale('right').options()
      if (ranges.length === 0 || !price) return info
      const range = {
        min: Math.min(...ranges.map((r) => r.min)),
        max: Math.max(...ranges.map((r) => r.max))
      }
      const next = followRange(
        { range, log: logScale && range.min > 0, margins: MARGINS },
        {
          log: price.mode === PriceScaleMode.Logarithmic && manual.min > 0 && from.current.min > 0,
          margins: price.scaleMargins,
          inverted: price.invertScale
        },
        from.current,
        manual
      )
      return next ? { priceRange: { minValue: next.min, maxValue: next.max } } : info
    },
    [chartRef, manualRangeRef, leftAutoRangeRef, logScale]
  )
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || !on) return
    const lines = drawn.current
    for (const name of ['hold', 'strategy'] as const) {
      const line = chart.addSeries(
        LineSeries,
        {
          color: cssVar(COLORS[name]),
          lineWidth: 2,
          lineType: name === 'strategy' ? LineType.WithSteps : LineType.Simple,
          priceScaleId: SCALE,
          lastValueVisible: false,
          priceLineVisible: false,
          crosshairMarkerVisible: false,
          autoscaleInfoProvider: (base: () => AutoscaleInfo | null) => autoscale(name, base)
        },
        0
      )
      line.priceScale().applyOptions({
        mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        scaleMargins: MARGINS
      })
      lines.set(name, { line, rows: [] })
    }
    return () => {
      for (const { line } of lines.values())
        try {
          chart.removeSeries(line)
        } catch {
          /* the chart is already gone */
        }
      lines.clear()
    }
  }, [chartRef, on, logScale, theme, seriesToken, autoscale])
  useEffect(() => {
    if (!rows) return
    for (const [name, was] of drawn.current) {
      const next = rows[name]
      if (was.rows.length > 0 && next.length > 0) patchSeries(was.line, was.rows, next)
      else was.line.setData(next)
      was.rows = next
    }
  }, [rows, logScale, theme, seriesToken, autoscale])
}
