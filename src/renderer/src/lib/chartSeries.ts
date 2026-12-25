import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  LineType,
  type AutoscaleInfo,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type UTCTimestamp
} from 'lightweight-charts'
import { CANDLE_LOOK, CLEAR, MARKET_COLORS, candleOptions, type ChartType } from './chartTheme'

import { HlcAreaView, PointFigureView, VolumeCandlesView } from './customSeries'
import { seriesPoints } from './chartTypes'
import { lwcSafe } from './lwcLimits'
import type { Candle } from '../../../shared/types'

type Autoscale = (base: () => AutoscaleInfo | null) => AutoscaleInfo | null

// Creates the main series of a chart type (empty); fill it with `seriesPoints`
export function createMainSeries(
  chart: IChartApi,
  type: ChartType,
  autoscaleInfoProvider: Autoscale,
  candles: Candle[]
): ISeriesApi<SeriesType> {
  const common = { autoscaleInfoProvider }
  const { up, down, line } = MARKET_COLORS
  switch (type) {
    case 'bars':
      return chart.addSeries(BarSeries, {
        ...common,
        upColor: up,
        downColor: down,
        thinBars: false
      })
    case 'hollow':
      return chart.addSeries(CandlestickSeries, {
        ...common,
        upColor: up,
        downColor: down,
        borderVisible: true,
        wickUpColor: up,
        wickDownColor: down
      })
    case 'highLow':
      return chart.addSeries(CandlestickSeries, {
        ...common,
        upColor: line,
        downColor: line,
        borderVisible: false,
        wickVisible: false
      })
    case 'volumeCandles':
      return chart.addCustomSeries(new VolumeCandlesView(), {
        ...common,
        lastValueVisible: true,
        priceLineVisible: true
      })
    case 'line':
      return chart.addSeries(LineSeries, { ...common, color: line, lineWidth: 2 })
    case 'lineMarkers':
      return chart.addSeries(LineSeries, {
        ...common,
        color: line,
        lineWidth: 2,
        pointMarkersVisible: true
      })
    case 'step':
      return chart.addSeries(LineSeries, {
        ...common,
        color: line,
        lineWidth: 2,
        lineType: LineType.WithSteps
      })
    case 'area':
      return chart.addSeries(AreaSeries, {
        ...common,
        lineColor: line,
        lineWidth: 2,
        topColor: 'rgba(41, 98, 255, 0.35)',
        bottomColor: 'rgba(41, 98, 255, 0.02)'
      })
    case 'hlcArea':
      return chart.addCustomSeries(new HlcAreaView(), {
        ...common,
        lastValueVisible: true,
        priceLineVisible: true
      })
    case 'columns': {
      // columns start from the lowest close
      const closes = candles.map((c) => c.close)
      const base = closes.length > 0 ? Math.min(...closes) : 0
      return chart.addSeries(HistogramSeries, {
        ...common,
        base,
        priceLineVisible: true,
        lastValueVisible: true
      })
    }
    case 'renko':
    case 'range':
      return chart.addSeries(CandlestickSeries, {
        ...common,
        upColor: up,
        downColor: down,
        borderVisible: false,
        wickVisible: false
      })
    case 'lineBreak':
      return chart.addSeries(CandlestickSeries, {
        ...common,
        upColor: up,
        downColor: down,
        borderVisible: false,
        wickVisible: false
      })
    case 'kagi':
      return chart.addSeries(LineSeries, {
        ...common,
        color: line,
        lineWidth: 2,
        lineType: LineType.WithSteps
      })
    case 'pf':
      return chart.addCustomSeries(new PointFigureView(), {
        ...common,
        lastValueVisible: false,
        priceLineVisible: false
      })
    case 'heikin':
    case 'candles':
    default:
      return chart.addSeries(CandlestickSeries, { ...common, ...candleOptions() })
  }
}

// Settings > Appearance > Colour bars from the previous close: the chart types whose bars can take it
export const canColorByPrevClose = (type: ChartType): boolean =>
  type === 'candles' || type === 'bars'

// Up or down: from the bar's own open, or from the close of the bar before it
export const isUpBar = (c: Candle, prev: Candle | undefined): boolean =>
  c.close >= (CANDLE_LOOK.byPrevClose && prev ? prev.close : c.open)

// The points of the main series. A bar whose direction differs from the one the library gives it (its own open)
// carries its colours; the others keep those of the series.
export function mainPoints(type: ChartType, candles: Candle[]): unknown[] {
  const points = seriesPoints(type, candles)
  if (!CANDLE_LOOK.byPrevClose || !canColorByPrevClose(type)) return points
  const o = candleOptions()
  const { up, down } = MARKET_COLORS
  const look = (isUp: boolean): object =>
    type === 'bars'
      ? { color: isUp ? up : down }
      : isUp
        ? { color: o.upColor, borderColor: o.borderUpColor, wickColor: o.wickUpColor }
        : { color: o.downColor, borderColor: o.borderDownColor, wickColor: o.wickDownColor }
  const looks = { up: look(true), down: look(false) }
  return points.map((p, i) => {
    const c = candles[i]
    const isUp = isUpBar(c, candles[i - 1])
    return isUp === c.close >= c.open ? p : { ...(p as object), ...(isUp ? looks.up : looks.down) }
  })
}

// barcolor() of the indicators: color of the chart's own bars by candle time
export type BarColors = Map<number, string>

const PAINTED = new Set<ChartType>(['candles', 'heikin', 'hollow', 'bars'])

// Settings > Appearance changed the look of the candles: applied to the series in place
export function restyleCandles(
  series: ISeriesApi<SeriesType>,
  type: ChartType,
  candles: Candle[],
  colors: BarColors | null
): void {
  const points = paintBars(mainPoints(type, candles), type, colors)
  series.applyOptions({
    ...candleOptions(),
    priceLineColor: lastPriceColor(type, points[points.length - 1])
  })
}

// The points of the main series with the bar colors of the indicators (candle and bar types only: the others draw
// no bar of their own)
export function paintBars(points: unknown[], type: ChartType, colors: BarColors | null): unknown[] {
  if (!colors || colors.size === 0 || !PAINTED.has(type)) return points
  const bars = type === 'bars'
  return points.map((p) => {
    const color = colors.get((p as { time: number }).time)
    if (!color) return p
    return bars
      ? { ...(p as object), color }
      : { ...(p as object), color, wickColor: color, borderColor: color }
  })
}

// The library gives the label and the line of the last price the colour of the last body: a hollow one left a black
// label and no line. They then take the colour the body would have ('' = as the library does).
export function lastPriceColor(type: ChartType, point: unknown): string {
  if ((type !== 'candles' && type !== 'heikin') || !point) return ''
  const p = point as { open?: number; close?: number; color?: string }
  if (p.open === undefined || p.close === undefined || (p.color && p.color !== CLEAR)) return ''
  // a colour of its own that is clear: the direction comes from the previous close, against the bar's own (mainPoints)
  const isUp = p.close >= p.open !== (p.color === CLEAR)
  if (isUp) return CANDLE_LOOK.hollow ? MARKET_COLORS.up : ''
  return CANDLE_LOOK.hollowDown ? MARKET_COLORS.down : ''
}

export function fillMainSeries(
  series: ISeriesApi<SeriesType>,
  type: ChartType,
  candles: Candle[],
  colors: BarColors | null = null
): void {
  const points = paintBars(mainPoints(type, candles), type, colors)
  series.setData(points as never)
  series.applyOptions({ priceLineColor: lastPriceColor(type, points[points.length - 1]) })
}

export const volumeColor = (c: Candle, prev: Candle | undefined): string =>
  isUpBar(c, prev) ? MARKET_COLORS.volumeUp : MARKET_COLORS.volumeDown

// A bar without volume is left empty (a zero still drew a one-pixel bar); a series without any volume gets none
export function fillVolume(series: ISeriesApi<'Histogram'>, candles: Candle[], div: number): void {
  series.setData(
    candles.some((c) => c.volume > 0)
      ? candles.map((c, i) =>
          c.volume > 0
            ? {
                time: c.time as UTCTimestamp,
                value: lwcSafe(c.volume / div),
                color: volumeColor(c, candles[i - 1])
              }
            : { time: c.time as UTCTimestamp }
        )
      : []
  )
}
