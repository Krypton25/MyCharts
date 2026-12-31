import { lwcSafe } from './lwcLimits'
import { markTipsOf } from './markTips'
import {
  LineStyle,
  LineType,
  type ISeriesApi,
  type SeriesType,
  type UTCTimestamp
} from 'lightweight-charts'
import type { Candle } from '../../../shared/types'
import type {
  ActiveIndicator,
  IndicatorPlot,
  IndicatorRunResponse,
  PlotPoint,
  ScriptDef
} from '../../../shared/indicators'
import { clipResult } from './replayClip'
import { MAX_BREAK_LINES, endColors, valueRuns } from './plotSegments'
import type { VrvpOptions } from './VrvpPrimitive'
import { readable } from './readableColor'
import { withAlpha } from './drawingPaint'

// What the indicators of a chart need on screen, as plain data: one entry per series, in creation order.
// Series are added or removed only when this plan changes shape (another indicator, plot, style, pane...).
// When only values move (a Live update, a new bar) the existing series are patched point by point instead.

type Ok = Extract<IndicatorRunResponse, { ok: true }>

export interface Row {
  time: UTCTimestamp
  value?: number // no value: whitespace (the time slot stays, nothing is drawn there)
  color?: string
  // candles / bars (plotcandle, plotbar): no open = whitespace
  open?: number
  high?: number
  low?: number
  close?: number
  wickColor?: string
  borderColor?: string
}

export type PrimPlan =
  | {
      kind: 'pine'
      extras: Ok
      candles: Candle[]
      overlay: boolean
      markTips?: Record<string, string>
    }
  | { kind: 'vrvp'; candles: Candle[]; options: VrvpOptions }

export interface SeriesPlan {
  kind: 'line' | 'histogram' | 'area' | 'candle' | 'bar'
  pane: number
  options: Record<string, unknown> // plain values only: they are part of the shape of the plan
  scale: 'own' | 'overlay' | 'none' // overlay: shares the price pane's autoscale; none: never moves the scale
  data: Row[]
  backdrop?: boolean // reference line (hline, constant plot): the magnet ignores it in the indicator panes
  prim?: PrimPlan // drawn by a primitive attached to this (hidden) series
}

export interface PanePlan {
  uid: string
  pane: number
  log: boolean
}

export interface DrawPlan {
  series: SeriesPlan[]
  owners: string[] // uid of the indicator of each series
  panes: PanePlan[]
}

export interface PlanInput {
  drawActive: ActiveIndicator[]
  results: Record<string, IndicatorRunResponse>
  byId: Map<string, ScriptDef>
  visible: Candle[]
  anchorRows: Row[] // one row per visible candle, shared by every anchor
  visibleCount: number | null
  clipTime: number
  axisLabels: boolean
  background: string // chart background of the theme: script colours too close to it are flipped (readableColor)
  vrvpOptions: (def: ScriptDef, inputs: ActiveIndicator['inputs']) => VrvpOptions
}

// The series on the chart that are reference lines (filled by useIndicators, read by the magnet)
export const backdropSeries = new WeakSet<object>()

// The same value on every bar: a level drawn with plot() instead of hline()
function isFlat(points: readonly PlotPoint[]): boolean {
  const first = points.find((pt) => pt.value !== null)?.value
  return first !== undefined && points.every((pt) => pt.value === null || pt.value === first)
}

const DASH = { solid: LineStyle.Solid, dashed: LineStyle.Dashed, dotted: LineStyle.Dotted } as const

// Hidden series that carries what is not a line: fills, markers, backgrounds, drawings of the script, the volume profile.
// One value per candle: a series gives price <-> pixel conversions only if it has a bar at the left edge of the screen.
const anchor = (pane: number, rows: Row[], prim: PrimPlan): SeriesPlan => ({
  kind: 'line',
  pane,
  options: {
    lineVisible: false,
    lastValueVisible: false,
    priceLineVisible: false,
    crosshairMarkerVisible: false
  },
  scale: 'none',
  data: rows,
  prim
})

const hasExtras = (r: Ok): boolean =>
  r.fills.length +
    r.backgrounds.length +
    r.shapes.length +
    r.labels.length +
    r.lines.length +
    r.boxes.length +
    (r.polygons?.length ?? 0) +
    (r.tables?.length ?? 0) +
    (r.polylines?.length ?? 0) +
    (r.linefills?.length ?? 0) >
  0

// The force_overlay drawings of a script in its own pane, as the answer of a script drawn on the price chart
const forcedCache = new WeakMap<object, Ok>()
function forcedResult(forced: NonNullable<Ok['forced']>): Ok {
  const hit = forcedCache.get(forced)
  if (hit) return hit
  const res: Ok = {
    ok: true,
    overlay: true,
    plots: [],
    warnings: [],
    fills: [],
    backgrounds: [],
    shapes: [],
    ...forced
  }
  forcedCache.set(forced, res)
  return res
}

// plotcandle() / plotbar(): candle or bar series in the indicator's pane
function candleSeries(r: Ok, paneIndex: number, lastValueVisible: boolean): SeriesPlan[] {
  return (r.candles ?? []).map((c) => {
    const wick = c.wickColor ?? c.color
    const border = c.borderColor ?? c.color
    const data: Row[] = c.points.map((pt) =>
      pt.open === null || pt.high === null || pt.low === null || pt.close === null
        ? { time: pt.time as UTCTimestamp }
        : {
            time: pt.time as UTCTimestamp,
            open: lwcSafe(pt.open),
            high: lwcSafe(pt.high),
            low: lwcSafe(pt.low),
            close: lwcSafe(pt.close),
            ...(pt.color ? { color: pt.color } : {}),
            ...(c.kind === 'candle' && pt.wickColor ? { wickColor: pt.wickColor } : {}),
            ...(c.kind === 'candle' && pt.borderColor ? { borderColor: pt.borderColor } : {})
          }
    )
    const options =
      c.kind === 'candle'
        ? {
            upColor: c.color,
            downColor: c.color,
            wickUpColor: wick,
            wickDownColor: wick,
            borderUpColor: border,
            borderDownColor: border,
            borderVisible: true
          }
        : { upColor: c.color, downColor: c.color, thinBars: false }
    return {
      kind: c.kind,
      pane: paneIndex,
      options: { ...options, priceLineVisible: false, lastValueVisible },
      scale: r.overlay ? 'overlay' : 'own',
      data
    }
  })
}

// The series of the plots of one indicator. They only depend on its result and look: an answer that did not
// change gives back the very same rows, which the chart then skips without comparing them point by point.
const plotCache = new WeakMap<object, { key: string; series: SeriesPlan[] }>()

// Rows of each plot of each indicator from its last answer. A Live answer keeps the point objects of the bars that did
// not change (applyDelta): their rows are kept too, so the next comparison (patchSeries) is an identity test instead
// of comparing every field of every point of the history.
const rowCache = new Map<string, { points: readonly PlotPoint[]; data: Row[]; look: string }>()
const ROW_CACHE_MAX = 400

export function plotRows(
  cacheKey: string | null,
  p: IndicatorPlot,
  ownColor: boolean, // the user picked the plot's colour: the points' own colours are ignored
  background: string
): Row[] {
  const toRow = (pt: PlotPoint): Row =>
    pt.value === null
      ? { time: pt.time as UTCTimestamp }
      : {
          time: pt.time as UTCTimestamp,
          value: lwcSafe(pt.value),
          ...(pt.color && !ownColor ? { color: readable(pt.color, background) } : {})
        }
  // A line takes Pine's segment colors (the color of the bar where a segment ends); dots, columns and steps
  // keep each point's own color
  const segments = p.style === 'line' && !p.step
  const finish = (rows: Row[]): Row[] => (segments ? endColors(rows) : rows)
  if (cacheKey === null) return finish(p.points.map(toRow))
  const look = JSON.stringify([ownColor, background, segments])
  const prev = rowCache.get(cacheKey)
  let from = 0
  if (prev && prev.look === look) {
    const n = Math.min(prev.points.length, p.points.length)
    while (from < n && prev.points[from] === p.points[from]) from++
    if (from === n && prev.points.length === p.points.length) return prev.data
    // endColors: a row takes the colour of the next row with a value. Starting again from the last row with a
    // value before the change keeps every earlier row as it was (their next row with a value is unchanged).
    if (segments) {
      while (from > 0 && p.points[from - 1].value === null) from--
      if (from > 0) from--
    }
  } else from = 0
  const data =
    prev && from > 0
      ? prev.data.slice(0, from).concat(finish(p.points.slice(from).map(toRow)))
      : finish(p.points.map(toRow))
  if (rowCache.size >= ROW_CACHE_MAX && !rowCache.has(cacheKey)) rowCache.clear()
  rowCache.set(cacheKey, { points: p.points, data, look })
  return data
}

function plotSeries(
  a: ActiveIndicator,
  r: Ok,
  paneIndex: number,
  axisLabels: boolean,
  lastTime: number | undefined,
  cacheable: boolean,
  background: string
): SeriesPlan[] {
  const key = JSON.stringify([
    a.style ?? null,
    a.axis ?? null,
    paneIndex,
    axisLabels,
    lastTime ?? null,
    background
  ])
  const hit = cacheable ? plotCache.get(r) : undefined
  if (hit && hit.key === key) return hit.series
  const out: SeriesPlan[] = []
  const scale = r.overlay ? 'overlay' : 'own'
  for (const [index, p] of r.plots.entries()) {
    const st = a.style?.[p.title]
    const shown = st?.visible !== false && !p.hidden
    const color = st?.color ?? readable(p.cssColor ?? p.color, background)
    // A bar without value becomes whitespace: the time slot stays, but the series holds no point there and
    // Lightweight Charts joins the points on both sides, like Pine's plot.style_line
    const data = plotRows(
      cacheable ? `${a.uid}|${index}|${p.title}` : null,
      p,
      !!st?.color,
      background
    )
    const rows = data
    const common = {
      priceLineVisible: false,
      lastValueVisible: axisLabels && a.axis?.labels !== false, // value label on the price axis (settings, or right-click on the axis)
      visible: shown
    }
    if (p.style === 'histogram') {
      out.push({
        kind: 'histogram',
        pane: paneIndex,
        options: { color, ...(p.histBase !== undefined ? { base: p.histBase } : {}), ...common },
        scale,
        data
      })
      continue
    }
    if (p.style === 'area') {
      // plot.style_area: the line, and the area down to its base (0 unless histbase says otherwise)
      const fill = withAlpha(st?.color ?? p.color, 0.25)
      out.push({
        kind: 'area',
        pane: paneIndex,
        options: {
          baseValue: { type: 'price', price: p.histBase ?? 0 },
          topLineColor: color,
          bottomLineColor: color,
          topFillColor1: fill,
          topFillColor2: fill,
          bottomFillColor1: fill,
          bottomFillColor2: fill,
          lineWidth: st?.lineWidth ?? p.lineWidth,
          ...(st?.lineStyle ? { lineStyle: DASH[st.lineStyle] } : {}),
          crosshairMarkerVisible: false,
          ...common
        },
        scale,
        data: rows.map((row) => ({ time: row.time, value: row.value }))
      })
      continue
    }
    const level = p.style === 'level' // hline(): thin reference line
    const backdrop = level || isFlat(p.points)
    const dash = st?.lineStyle ?? (level ? (p.lineStyle ?? 'dashed') : undefined)
    const options = {
      color,
      lineWidth: st?.lineWidth ?? p.lineWidth,
      crosshairMarkerVisible: false,
      ...(level ? { lastValueVisible: false } : {}),
      ...(dash ? { lineStyle: DASH[dash] } : {}),
      ...(p.step ? { lineType: LineType.WithSteps } : {}),
      ...(p.style === 'points'
        ? {
            lineVisible: false,
            pointMarkersVisible: true,
            pointMarkersRadius: 2 + (st?.lineWidth ?? p.lineWidth) / 2
          }
        : {}),
      ...common
    }
    const line = (rows: Row[], priceLabel: boolean): SeriesPlan => ({
      kind: 'line',
      pane: paneIndex,
      options: { ...options, lastValueVisible: options.lastValueVisible && priceLabel },
      scale,
      data: rows,
      backdrop
    })
    if (!p.breaks || p.style === 'points') {
      out.push(line(data, true))
      continue
    }
    // plot.style_linebr: nothing is drawn over the bars without value, so each run of values is its own
    // series. The price label belongs to the run that reaches the last bar: elsewhere it would show an old value.
    // A lone value draws no line, so all of them go into one series of dots instead of one series each:
    // a plot that only has isolated values (pivots, signals) would otherwise cost hundreds of series.
    const runs = valueRuns(data, (pt) => pt.value !== undefined)
    const dots = runs.filter((run) => run.length === 1).map((run) => run[0])
    for (const run of runs.filter((run) => run.length > 1).slice(-MAX_BREAK_LINES))
      out.push(line(run, run[run.length - 1].time === lastTime))
    if (dots.length > 0)
      out.push({
        kind: 'line',
        pane: paneIndex,
        options: {
          ...options,
          lastValueVisible: false,
          lineVisible: false,
          pointMarkersVisible: true,
          pointMarkersRadius: 1 + (st?.lineWidth ?? p.lineWidth) / 2
        },
        scale,
        data: dots
      })
  }
  out.push(...candleSeries(r, paneIndex, axisLabels && a.axis?.labels !== false))
  if (cacheable) plotCache.set(r, { key, series: out })
  return out
}

export function buildPlan(input: PlanInput): DrawPlan {
  const { drawActive, results, byId, visible, anchorRows, visibleCount, clipTime } = input
  const series: SeriesPlan[] = []
  const panes: PanePlan[] = []
  const owners: string[] = []
  let pane = 0
  for (const a of drawActive) {
    const add = (...list: SeriesPlan[]): void => {
      series.push(...list)
      owners.push(...list.map(() => a.uid))
    }
    const raw = results[a.uid]
    const def = byId.get(a.scriptId)
    if (!a.visible || !raw || !raw.ok) continue
    const r = visibleCount === null ? raw : clipResult(raw, visible.length, clipTime)
    if (def?.native === 'vrvp') {
      add(
        anchor(0, anchorRows, {
          kind: 'vrvp',
          candles: visible,
          options: input.vrvpOptions(def, a.inputs)
        })
      )
      continue
    }
    const extras = hasExtras(r)
    const forced = !r.overlay && r.forced ? r.forced : null
    // barcolor() alone draws nothing in a pane of its own: it colors the chart's candles (useIndicators)
    if (r.plots.length > 0 || extras || (r.candles?.length ?? 0) > 0) {
      const paneIndex = r.overlay ? 0 : ++pane
      const lastTime = visible[visible.length - 1]?.time
      add(
        ...plotSeries(
          a,
          r,
          paneIndex,
          input.axisLabels,
          lastTime,
          visibleCount === null,
          input.background
        )
      )
      if (extras)
        add(
          anchor(paneIndex, anchorRows, {
            kind: 'pine',
            extras: r,
            candles: visible,
            overlay: r.overlay,
            markTips: markTipsOf(a.scriptId)
          })
        )
      if (!r.overlay) panes.push({ uid: a.uid, pane: paneIndex, log: a.axis?.log === true })
    }
    // force_overlay = true: those drawings go on the price chart
    if (forced)
      add(
        anchor(0, anchorRows, {
          kind: 'pine',
          extras: forcedResult(forced),
          candles: visible,
          overlay: true
        })
      )
  }
  return { series, owners, panes }
}

// What forces series to be added or removed (indicatorSeries.ts): everything but the values
export const planShape = (plan: DrawPlan): string =>
  JSON.stringify([
    plan.series.map((s, i) => [
      plan.owners[i],
      s.kind,
      s.pane,
      s.options,
      s.scale,
      s.prim?.kind ?? null
    ]),
    plan.panes
  ])

const sameRow = (a: Row, b: Row): boolean =>
  a === b ||
  (a.time === b.time &&
    a.value === b.value &&
    a.color === b.color &&
    a.open === b.open &&
    a.high === b.high &&
    a.low === b.low &&
    a.close === b.close &&
    a.wickColor === b.wickColor &&
    a.borderColor === b.borderColor)

const MAX_PATCH = 64 // beyond that many changed points, one setData is cheaper than point updates

// Brings a series from the rows it shows to the new ones: point updates for a changed tail (Live, new bars),
// setData when older points moved or points went away
export function patchSeries(s: ISeriesApi<SeriesType>, old: Row[], next: Row[]): void {
  if (old === next) return
  const n = old.length
  let i = 0
  while (i < n && i < next.length && sameRow(old[i], next[i])) i++
  if (i === n && next.length === n) return
  // a changed point that is not at the same time as before (rows shifted, offset plots like the Ichimoku spans):
  // the chart cannot update a point it does not hold, the whole series is set again
  const shifted = (): boolean => {
    for (let k = i; k < n; k++) if (next[k].time !== old[k].time) return true
    return false
  }
  if (next.length < n || next.length - i > MAX_PATCH || shifted()) {
    s.setData(next)
    return
  }
  for (let k = i; k < next.length; k++) s.update(next[k], k < n - 1)
}
