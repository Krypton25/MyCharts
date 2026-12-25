import { useEffect, useMemo, useRef, type RefObject } from 'react'
import {
  LineSeries,
  LineType,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp
} from 'lightweight-charts'
import type { Candle } from '../../../shared/types'
import { patchSeries, type Row } from './indicatorPlan'
import type { BacktestValue } from './strategyMarks'
import { cssVar, useTheme } from './useTheme'

// The last backtest over the price of its symbol: what the capital became with the strategy (after each closed trade, in
// steps) and with a buy & hold. Both on a scale of their own, never on the price axis. Only on the bars of the chart: a
// time of its own would shift everything placed by bar number.

const SCALE = 'backtest'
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
  seriesToken: unknown // changes with the main series: the lines are made again above it
): void {
  const theme = useTheme()
  const rows = useMemo(() => value && rowsOf(value, bars), [value, bars])
  const drawn = useRef(new Map<Name, { line: ISeriesApi<'Line'>; rows: Row[] }>())
  const on = value !== null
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
          crosshairMarkerVisible: false
        },
        0
      )
      line.priceScale().applyOptions({
        mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        scaleMargins: { top: 0.1, bottom: 0.25 } // over the volume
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
  }, [chartRef, on, logScale, theme, seriesToken])
  useEffect(() => {
    if (!rows) return
    for (const [name, was] of drawn.current) {
      const next = rows[name]
      if (was.rows.length > 0 && next.length > 0) patchSeries(was.line, was.rows, next)
      else was.line.setData(next)
      was.rows = next
    }
  }, [rows, logScale, theme, seriesToken])
}
