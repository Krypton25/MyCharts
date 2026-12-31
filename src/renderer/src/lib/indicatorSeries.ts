import {
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  type AutoscaleInfo,
  type BarSeriesPartialOptions,
  type BaselineSeriesPartialOptions,
  type CandlestickSeriesPartialOptions,
  type HistogramSeriesPartialOptions,
  type IChartApi,
  type ISeriesApi,
  type LineSeriesPartialOptions,
  type SeriesType
} from 'lightweight-charts'
import { axisBig, enNumber } from './format'
import {
  backdropSeries,
  type DrawPlan,
  type PrimPlan,
  type Row,
  type SeriesPlan
} from './indicatorPlan'
import { PinePrimitive } from './PinePrimitive'
import { VrvpPrimitive } from './VrvpPrimitive'

// The series of the indicators on the chart. Adding or removing one series makes Lightweight Charts go through every
// point of every other series: with ten indicators, creating all of them again to show one took over a second. Here
// the series whose kind and options did not change stay as they are, only the others are removed or added.

// Axis and value tags of the indicator lines: whole numbers from 100,000, M / B / T from a million, like the price
// axis (OBV, volume-based lines)
const INDICATOR_FORMAT = {
  type: 'custom' as const,
  formatter: (p: number): string => axisBig(p) ?? enNumber(2, 2).format(p),
  minMove: 0.01
}

export type Autoscale = (base: () => AutoscaleInfo | null) => AutoscaleInfo | null

// One series on the chart with what it shows now
export interface Built {
  s: ISeriesApi<SeriesType>
  uid: string // its indicator
  key: string // what cannot change without creating it again
  pane: number
  data: Row[]
  prim: PinePrimitive | VrvpPrimitive | null
  primPlan: PrimPlan | null
}

export function setPrim(prim: PinePrimitive | VrvpPrimitive, plan: PrimPlan): void {
  if (plan.kind === 'vrvp' && prim instanceof VrvpPrimitive)
    prim.setData(plan.candles, plan.options)
  if (plan.kind === 'pine' && prim instanceof PinePrimitive)
    prim.setData(plan.extras, plan.candles, plan.overlay, plan.markTips)
}

function attachPrim(s: ISeriesApi<SeriesType>, plan: PrimPlan): PinePrimitive | VrvpPrimitive {
  const prim = plan.kind === 'vrvp' ? new VrvpPrimitive() : new PinePrimitive()
  s.attachPrimitive(prim)
  setPrim(prim, plan)
  return prim
}

function addSeries(
  chart: IChartApi,
  sp: SeriesPlan,
  pane: number,
  overlayAutoscale: Autoscale
): ISeriesApi<SeriesType> {
  const autoscale =
    sp.scale === 'overlay'
      ? { autoscaleInfoProvider: overlayAutoscale }
      : sp.scale === 'none'
        ? { autoscaleInfoProvider: () => null }
        : {}
  const options = { ...sp.options, priceFormat: INDICATOR_FORMAT, ...autoscale }
  switch (sp.kind) {
    case 'histogram':
      return chart.addSeries(HistogramSeries, options as HistogramSeriesPartialOptions, pane)
    case 'area':
      return chart.addSeries(BaselineSeries, options as BaselineSeriesPartialOptions, pane)
    case 'candle':
      return chart.addSeries(CandlestickSeries, options as CandlestickSeriesPartialOptions, pane)
    case 'bar':
      return chart.addSeries(BarSeries, options as BarSeriesPartialOptions, pane)
    default:
      return chart.addSeries(LineSeries, options as LineSeriesPartialOptions, pane)
  }
}

// Removing a series makes the library go through every point of all the others. `pop` only touches the points of its own
// series: emptied that way first, the others cost next to nothing when their turn comes. The last one that holds bars
// is removed as it is: `pop` on the last points of the chart would leave the time scale with their dates.
export function removeBuilt(chart: IChartApi, built: Built[]): void {
  const attempt = (change: () => void): void => {
    try {
      change()
    } catch {
      /* the chart is already gone */
    }
  }
  // The library does not tell a primitive that its series is gone: one that listens to the crosshair would stay for good,
  // with its data
  for (const { s, prim } of built) if (prim) attempt(() => s.detachPrimitive(prim))
  const full = built.filter((b) => b.data.length > 0)
  const last = full.at(-1)
  for (const { s, data } of full) if (s !== last?.s) attempt(() => s.pop(data.length))
  for (const b of built) if (b !== last) attempt(() => chart.removeSeries(b.s)) // an emptied pane goes with its last series
  if (last) attempt(() => chart.removeSeries(last.s))
}

const keyOf = (uid: string, sp: SeriesPlan): string =>
  JSON.stringify([uid, sp.pane === 0, sp.kind, sp.options, sp.scale, sp.prim?.kind ?? null])

// Puts the panes of the indicators in the order of the plan (a new pane is always created last)
function orderPanes(chart: IChartApi, built: Built[], plan: DrawPlan): void {
  for (const { uid, pane } of plan.panes) {
    const at = built
      .find((b) => b.uid === uid && b.pane === pane)
      ?.s.getPane()
      .paneIndex()
    if (at !== undefined && at !== pane && pane < chart.panes().length) chart.swapPanes(at, pane)
  }
}

// Last in their pane and in the order of the plan, as if they had all just been created
function orderSeries(built: Built[]): void {
  for (const pane of new Set(built.map((b) => b.pane))) {
    const own = built.filter((b) => b.pane === pane).map((b) => b.s)
    const all = own[0].getPane().getSeries()
    const tail = all.slice(all.length - own.length)
    if (own.every((s, i) => s === tail[i])) continue
    for (const s of own) s.setSeriesOrder(all.length)
  }
}

// Brings the chart from the series it has to those of the plan. The series kept still show their old values: the
// caller patches them.
export function syncSeries(
  chart: IChartApi,
  old: Built[],
  plan: DrawPlan,
  overlayAutoscale: Autoscale
): Built[] {
  const free = new Map<string, Built[]>()
  for (const b of old) free.set(b.key, [...(free.get(b.key) ?? []), b])
  const wanted = plan.series.map((sp, i) => {
    const uid = plan.owners[i]
    const key = keyOf(uid, sp)
    return { sp, uid, key, kept: free.get(key)?.shift() }
  })
  removeBuilt(chart, [...free.values()].flat())
  // series of the panes of their own already there, by indicator: a new series joins them
  const inPane = new Map<string, ISeriesApi<SeriesType>>()
  for (const w of wanted) if (w.kept && w.sp.pane > 0) inPane.set(w.uid, w.kept.s)
  const built = wanted.map(({ sp, uid, key, kept }): Built => {
    if (kept) return { ...kept, pane: sp.pane }
    const at = sp.pane === 0 ? 0 : (inPane.get(uid)?.getPane().paneIndex() ?? chart.panes().length)
    const s = addSeries(chart, sp, at, overlayAutoscale)
    if (sp.pane > 0) inPane.set(uid, s)
    s.setData(sp.data)
    if (sp.backdrop) backdropSeries.add(s)
    return {
      s,
      uid,
      key,
      pane: sp.pane,
      data: sp.data,
      prim: sp.prim ? attachPrim(s, sp.prim) : null,
      primPlan: sp.prim ?? null
    }
  })
  orderPanes(chart, built, plan)
  orderSeries(built)
  return built
}
