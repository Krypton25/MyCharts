import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  ISeriesPrimitiveAxisView,
  Logical,
  SeriesAttachedParameter,
  Time
} from 'lightweight-charts'
import { MismatchDirection, PriceScaleMode } from 'lightweight-charts'
import type { Candle } from '../../../shared/types'
import type { Drawing, DrawingOptions, DrawingPoint } from '../../../shared/drawings'
import { indexAtOrBefore, logicalToTime, timeToLogical } from '../../../shared/barAxis'
import { xAtLogical } from './drawingGeometry'
import { backdropSeries } from './indicatorPlan'
import { onImageLoad } from './imageCache'
import {
  KINDS,
  axisLabelsOf,
  dashOf,
  drawLabel,
  drawValues,
  rotateHandleOf,
  turnOf,
  type Bounds,
  type Env,
  type PaneSize,
  type PxPoint,
  type Turn,
  type ValueFormat
} from './drawingKinds'

type DrawTarget = Parameters<IPrimitivePaneRenderer['draw']>[0]
type Attached = SeriesAttachedParameter<Time>

const HIT_LINE_PX = 6 // click tolerance on a line
const HIT_HANDLE_PX = 9 // click tolerance on a handle
const HANDLE_RADIUS = 4
const ROTATE_RADIUS = 7 // the round rotation handle with its curved arrow

export interface DrawingsViewState {
  drawings: Drawing[]
  selectedIds: ReadonlySet<string>
  override: Record<string, DrawingPatch> | null // drawings being dragged or resized (not saved yet)
  preview: Drawing | null // drawing being created
  marquee: Bounds | null // multi-select box being dragged
  hidden: boolean // "hide all drawings"
  hiddenFolders: ReadonlySet<string> // folders of the Object tree switched off
  axisLabels: boolean // "Drawing labels" option of the price axis
  hideLocked: boolean // "hide all drawings" also hides the locked ones (default: they stay visible)
  editingId: string | null // text drawing being edited (its text is shown by the editor, not drawn)
  magnet: DrawingPoint | null // where the magnet would put the point being placed or dragged
}

export interface DrawingHit {
  id: string
  part: 'body' | 'rotate' | number // number = index of the handle (point) grabbed; rotate = rotation handle
}

// What the magnet is attracted to: the point (time + price of the bar) and where it is on screen
export interface Snap {
  point: DrawingPoint
  px: PxPoint
}

// Where the settings cogwheel goes: the single selected drawing (null = no cogwheel)
export type CogInfo = { id: string; bounds: Bounds } | null

const intersects = (a: Bounds, b: Bounds): boolean =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY

// The drawing with other points (the ones being dragged)
// What a drag changes before it is saved: the points, or the size of a stamp
export interface DrawingPatch {
  points?: DrawingPoint[]
  options?: DrawingOptions
}

const withPoints = (d: Drawing, p?: DrawingPatch): Drawing =>
  !p
    ? d
    : {
        ...d,
        ...(p.points ? { points: p.points } : {}),
        ...(p.options ? { options: { ...d.options, ...p.options } } : {})
      }

const axisView = (
  coordinate: number,
  text: string,
  textColor: string,
  backColor: string
): ISeriesPrimitiveAxisView => ({
  coordinate: () => coordinate,
  text: () => text,
  textColor: () => textColor,
  backColor: () => backColor
})
// Black or white text, whichever reads better on the drawing's color
const inkOn = (hex: string): string => {
  const n = parseInt(hex.slice(1, 7), 16)
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)
  return lum > 150 ? '#131722' : '#ffffff'
}

// One primitive per pane draws the drawings of that pane: the price pane's is attached to the main series, an
// indicator pane's to a series of that indicator (its values are the pane's scale).
export class DrawingsPrimitive implements ISeriesPrimitive<Time> {
  private paneIndex = 0
  private accept: (d: Drawing) => boolean = () => true // the drawings of this pane, out of the ticker's list
  private chart: Attached['chart'] | null = null
  private series: Attached['series'] | null = null
  private requestUpdate: (() => void) | null = null
  private offImages: (() => void) | null = null
  private size: PaneSize = { width: 1000, height: 600 } // updated at each paint
  private state: DrawingsViewState = {
    drawings: [],
    selectedIds: new Set(),
    override: null,
    preview: null,
    marquee: null,
    hidden: false,
    hiddenFolders: new Set(),
    axisLabels: true,
    hideLocked: false,
    editingId: null,
    magnet: null
  }
  private getCandles: () => Candle[] = () => []
  private paintListener: ((info: CogInfo) => void) | null = null
  private snapTargets = { candles: true, indicators: false }
  private readonly views: IPrimitivePaneView[]
  private priceViews: ISeriesPrimitiveAxisView[] = []
  private timeViews: ISeriesPrimitiveAxisView[] = []

  // What drawings may ask the chart (price -> pixel, bars between two times)
  private readonly env: Env = {
    yAt: (price) => this.series?.priceToCoordinate(price) ?? null,
    spanOf: (t0, t1) => {
      const c = this.getCandles()
      const [a, b] = [t0, t1].map((t) => Math.round(timeToLogical(c, t) ?? 0))
      const [from, to] = [a, b].map((l) => logicalToTime(c, l))
      return from === null || to === null
        ? null
        : { bars: Math.abs(b - a), seconds: Math.abs(to - from) }
    },
    candles: () => this.getCandles(),
    logicalOf: (time) => {
      const l = timeToLogical(this.getCandles(), time)
      return l === null ? null : Math.round(l)
    },
    indexOf: (time) => {
      const c = this.getCandles()
      if (c.length === 0) return null
      const l = timeToLogical(c, time)
      return l === null ? null : Math.max(0, Math.min(c.length - 1, Math.round(l)))
    },
    barOf: (time) => {
      const c = this.getCandles()
      return c.length === 0 ? null : Math.max(0, indexAtOrBefore(c, time))
    },
    visible: () => this.chart?.timeScale().getVisibleLogicalRange() ?? null,
    xOfIndex: (i) => (this.chart ? xAtLogical(this.chart.timeScale(), i) : null),
    logScale: () =>
      this.chart?.priceScale('right', this.paneIndex).options().mode === PriceScaleMode.Logarithmic
  }

  // indicator: a pane of an indicator, whose magnet is attracted by the lines of that pane (no bars there)
  constructor(private readonly indicator = false) {
    const renderer: IPrimitivePaneRenderer = { draw: (target) => this.draw(target) }
    this.views = [{ renderer: () => renderer, zOrder: () => 'top' }]
  }

  attached(param: Attached): void {
    this.chart = param.chart
    this.series = param.series
    this.requestUpdate = param.requestUpdate
    this.offImages = onImageLoad(() => this.requestUpdate?.()) // a pasted picture finished decoding
  }

  detached(): void {
    this.offImages?.()
    this.offImages = null
    this.chart = null
    this.series = null
    this.requestUpdate = null
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views
  }

  // ---------- Labels on the axes: price of horizontal lines, date of vertical lines, points of the selection ----------

  updateAllViews(): void {
    const series = this.series
    const prices: ISeriesPrimitiveAxisView[] = []
    const times: ISeriesPrimitiveAxisView[] = []
    if (series) {
      const { drawings, selectedIds, override, preview, axisLabels } = this.state
      const all = preview ? [...drawings, preview] : drawings
      const fmt = this.valueFormat()
      for (const d0 of all) {
        if (this.off(d0)) continue
        const d = withPoints(d0, override?.[d0.id])
        const labels = axisLabelsOf(d, selectedIds.has(d.id) || d === preview, axisLabels)
        const back = d.color.slice(0, 7)
        const text = inkOn(back)
        for (const price of labels.prices) {
          const y = series.priceToCoordinate(price)
          if (y !== null) prices.push(axisView(y, fmt.price(price), text, back))
        }
        for (const time of labels.times) {
          const x = this.toXY({ time, price: 0 }).x
          if (x !== null) times.push(axisView(x, fmt.date(time), text, back))
        }
      }
    }
    this.priceViews = prices
    this.timeViews = times
  }

  // On a percent axis, the close every price is compared with: the first bar on screen (null on the other scales)
  private percentBase(): number | null {
    const series = this.series
    const range = this.chart?.timeScale().getVisibleLogicalRange()
    if (!series || !range || series.priceScale().options().mode !== PriceScaleMode.Percentage)
      return null
    const bar = series.dataByIndex(Math.floor(range.from), MismatchDirection.NearestRight)
    if (!bar) return null
    const base = 'close' in bar ? bar.close : 'value' in bar ? bar.value : null
    return typeof base === 'number' && base !== 0 ? base : null
  }

  // Prices as the axis writes them, dates as the crosshair does (zone, hours on intraday charts)
  private valueFormat(): ValueFormat {
    const prices = this.series?.priceFormatter()
    const base = this.percentBase()
    const localization = this.chart?.options().localization as
      { timeFormatter?: (time: Time) => string } | undefined
    return {
      price: (v) =>
        base === null
          ? (prices?.format(v) ?? '')
          : `${((100 * (v - base)) / Math.abs(base)).toFixed(2)}%`,
      date: (time) => localization?.timeFormatter?.(time as Time) ?? ''
    }
  }

  priceAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this.priceViews
  }

  timeAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this.timeViews
  }

  setPane(index: number): void {
    this.paneIndex = index
  }

  // Which drawings of the list this pane shows; the list given to setState is filtered with it
  setFilter(fn: (d: Drawing) => boolean): void {
    this.accept = fn
  }

  setCandlesGetter(fn: () => Candle[]): void {
    this.getCandles = fn
  }

  // What the magnet is attracted to (toolbar sub-menu): the bars themselves, the indicator lines, or both
  setSnapTargets(t: { candles: boolean; indicators: boolean }): void {
    this.snapTargets = t
  }

  // Called at the end of each paint with the place of the cogwheel
  setPaintListener(fn: ((info: CogInfo) => void) | null): void {
    this.paintListener = fn
  }

  setState(patch: Partial<DrawingsViewState>): void {
    const own = patch.drawings ? { drawings: patch.drawings.filter(this.accept) } : {}
    this.state = { ...this.state, ...patch, ...own }
    this.requestUpdate?.()
  }

  refresh(): void {
    this.requestUpdate?.()
  }

  // ---------- Conversions between (time, price) and screen pixels ----------

  toXY(p: DrawingPoint): { x: number | null; y: number | null } {
    const chart = this.chart
    const series = this.series
    if (!chart || !series) return { x: null, y: null }
    const logical = timeToLogical(this.getCandles(), p.time)
    const x = logical === null ? null : xAtLogical(chart.timeScale(), logical)
    return { x, y: series.priceToCoordinate(p.price) }
  }

  // onBar: the time of the nearest bar (a VWAP, a profile start on one). Rounded: the figures saved with a stroke of
  // the brush were three times as long.
  fromXY(x: number, y: number, onBar = false): DrawingPoint | null {
    const chart = this.chart
    const series = this.series
    if (!chart || !series) return null
    const logical = chart.timeScale().coordinateToLogical(x)
    const price = series.coordinateToPrice(y)
    if (logical === null || price === null) return null
    const time = logicalToTime(this.getCandles(), onBar ? Math.round(logical) : logical)
    return time === null ? null : { time: Math.round(time), price: Number(price.toPrecision(10)) }
  }

  // Puts the crosshair of the chart on a price of this pane (no crosshair event follows)
  moveCrosshair(price: number, time: Time): void {
    if (this.chart && this.series) this.chart.setCrosshairPosition(price, time, this.series)
  }

  // The nearest attraction point of the bar under pixel x, to pixel y (the magnet): the open / high / low / close
  // of the bar, and / or the value of each indicator line drawn on the price pane at that bar.
  // Returns the point (time + price of that bar) and where it is on screen; null when no bar is there.
  snap(x: number, y: number): Snap | null {
    const chart = this.chart
    const series = this.series
    const candles = this.getCandles()
    if (!chart || !series || candles.length === 0) return null
    const logical = chart.timeScale().coordinateToLogical(x)
    if (logical === null) return null
    const i = Math.round(logical)
    if (i < 0 || i > candles.length - 1) return null
    const c = candles[i]
    const bx = chart.timeScale().logicalToCoordinate(i as Logical)
    if (bx === null) return null
    const prices: number[] = []
    if (this.indicator) prices.push(...this.indicatorPrices(i))
    else {
      if (this.snapTargets.candles) prices.push(c.open, c.high, c.low, c.close)
      if (this.snapTargets.indicators) prices.push(...this.indicatorPrices(i))
    }
    let best: Snap | null = null
    for (const price of prices) {
      const by = series.priceToCoordinate(price)
      if (by === null) continue
      if (best === null || Math.abs(by - y) < Math.abs(best.px.y - y)) {
        best = { point: { time: c.time, price }, px: { x: bx, y: by } }
      }
    }
    return best
  }

  // Values, at bar `i`, of the other series drawn on the pane (price pane: moving averages, bands, VWAP…; indicator
  // pane: every line of it but the reference lines, hline and the like). What is not drawn does not attract: hidden
  // plots, and the invisible series that carry the fills and shapes of a script.
  // Read from the chart itself, so an indicator added later is taken into account without anything to register.
  private indicatorPrices(i: number): number[] {
    const chart = this.chart
    const main = this.series
    if (!chart || !main) return []
    const out: number[] = []
    try {
      const pane = chart.panes()[this.paneIndex]
      for (const s of pane?.getSeries() ?? []) {
        if (this.indicator ? backdropSeries.has(s) : s === main) continue
        const o = s.options() as {
          visible?: boolean
          lineVisible?: boolean
          pointMarkersVisible?: boolean
        }
        if (o.visible === false || (o.lineVisible === false && !o.pointMarkersVisible)) continue
        const d = (s as { dataByIndex?: (n: number) => unknown }).dataByIndex?.(i) as
          | {
              value?: number
              close?: number
              high?: number
              low?: number
              open?: number
              upper?: number
              lower?: number
            }
          | null
          | undefined
        if (!d) continue
        for (const v of [d.value, d.close, d.high, d.low, d.open, d.upper, d.lower]) {
          if (typeof v === 'number' && Number.isFinite(v)) out.push(v)
        }
      }
    } catch {
      /* a chart being taken down: no attraction point */
    }
    return out
  }

  // Positions of the handles of a drawing (also the ones that are not stored as points yet)
  handlesOf(d: Drawing): PxPoint[] {
    const px = this.pixelsOf(d)
    return px ? KINDS[d.kind].handles(this.size, px, d, this.env) : []
  }

  // Centre, angle and upright box of a rotatable drawing (null for the others)
  turnOf(d: Drawing): Turn | null {
    const px = this.pixelsOf(d)
    return px ? turnOf(this.size, px, d, this.env) : null
  }

  // Where the text of an annotation is typed (null for the drawings without a text box)
  textBoxOf(d: Drawing): Bounds | null {
    const def = KINDS[d.kind]
    const px = this.pixelsOf(d)
    return px && def.textBox ? def.textBox(this.size, px, d, this.env) : null
  }

  // Pixel positions of a drawing's points (null if they cannot be placed on screen)
  // The points a drag of the body grabbed at (x, y) moves (all of them unless the kind is made of separate parts)
  bodyPointsOf(d: Drawing, x: number, y: number): number[] | null {
    const def = KINDS[d.kind]
    const px = this.pixelsOf(d)
    return px && def.bodyPoints ? def.bodyPoints(this.size, px, x, y, d, this.env) : null
  }

  pixelsOf(d: Drawing, points: DrawingPoint[] = d.points): PxPoint[] | null {
    const anchor = KINDS[d.kind].anchor
    const out: PxPoint[] = []
    for (const p of points) {
      const { x, y } = this.toXY(p)
      const xx = x ?? (anchor === 'y' ? 0 : null)
      const yy = y ?? (anchor === 'x' ? 0 : null)
      if (xx === null || yy === null) return null
      out.push({ x: xx, y: yy })
    }
    return out
  }

  // Not drawn: hidden one by one (Object tree) or by "hide all drawings" (locked ones only if asked)
  private off(d: Drawing): boolean {
    return (
      !!d.hidden ||
      (d.folder !== undefined && this.state.hiddenFolders.has(d.folder)) ||
      (this.state.hidden && (!d.locked || this.state.hideLocked))
    )
  }

  // ---------- Which drawing is under the pointer (top-most first) ----------
  // (not named hitTest: that name is reserved by the chart library for its own primitives)

  // slack: extra pixels of tolerance (a finger is less precise than a mouse)
  findHit(x: number, y: number, slack = 0): DrawingHit | null {
    const { drawings, override, selectedIds } = this.state
    for (let i = drawings.length - 1; i >= 0; i--) {
      if (this.off(drawings[i])) continue
      const d = withPoints(drawings[i], override?.[drawings[i].id])
      const def = KINDS[d.kind]
      const px = this.pixelsOf(d)
      if (!px || px.length < def.minPoints) continue
      if (selectedIds.has(d.id)) {
        const t = d.locked ? null : turnOf(this.size, px, d, this.env)
        if (t) {
          const { at } = rotateHandleOf(t)
          if (Math.hypot(x - at.x, y - at.y) <= ROTATE_RADIUS + 3 + slack)
            return { id: d.id, part: 'rotate' }
        }
        const hs = def.handles(this.size, px, d, this.env)
        for (let h = 0; h < hs.length; h++) {
          if (Math.hypot(x - hs[h].x, y - hs[h].y) <= HIT_HANDLE_PX + slack)
            return { id: d.id, part: h }
        }
      }
      if (def.distance(this.size, px, x, y, d, this.env) <= HIT_LINE_PX + slack)
        return { id: d.id, part: 'body' }
    }
    return null
  }

  // Drawings touched by a rectangle (multi-select box); based on each drawing's bounding box
  findInRect(rect: Bounds): string[] {
    const ids: string[] = []
    for (const d of this.state.drawings) {
      if (this.off(d)) continue
      const px = this.pixelsOf(d)
      if (
        px &&
        px.length >= KINDS[d.kind].minPoints &&
        intersects(KINDS[d.kind].bounds(this.size, px, d, this.env), rect)
      ) {
        ids.push(d.id)
      }
    }
    return ids
  }

  // ---------- Painting ----------

  private draw(target: DrawTarget): void {
    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      this.size = { width: mediaSize.width, height: mediaSize.height }
      const { drawings, selectedIds, override, preview, marquee, editingId, magnet } = this.state
      const all = preview ? [...drawings, preview] : drawings
      for (const d of all) {
        if (this.off(d)) continue
        this.drawOne(context, d, override?.[d.id], selectedIds.has(d.id), d.id === editingId)
      }
      if (marquee) {
        const w = marquee.maxX - marquee.minX
        const h = marquee.maxY - marquee.minY
        context.save()
        context.fillStyle = 'rgba(41, 98, 255, 0.12)'
        context.strokeStyle = '#2962ff'
        context.lineWidth = 1
        context.setLineDash([4, 3])
        context.fillRect(marquee.minX, marquee.minY, w, h)
        context.strokeRect(marquee.minX, marquee.minY, w, h)
        context.restore()
      }
      const mark = magnet && this.toXY(magnet) // placed at each paint: it follows a zoom without a mouse move
      if (mark && mark.x !== null && mark.y !== null) {
        context.save()
        context.beginPath()
        context.arc(mark.x, mark.y, 6, 0, Math.PI * 2)
        context.fillStyle = 'rgba(41, 98, 255, 0.25)'
        context.fill()
        context.lineWidth = 2
        context.strokeStyle = '#2962ff'
        context.stroke()
        context.restore()
      }
      this.paintListener?.(this.cogInfo())
    })
  }

  // The cogwheel appears next to a drawing that is alone in the selection
  private cogInfo(): CogInfo {
    const { drawings, selectedIds, override, preview, editingId } = this.state
    if (preview || selectedIds.size !== 1) return null
    const id = selectedIds.values().next().value as string
    if (id === editingId) return null
    const d0 = drawings.find((d) => d.id === id)
    if (!d0 || this.off(d0)) return null
    const d = withPoints(d0, override?.[id])
    const def = KINDS[d.kind]
    const px = this.pixelsOf(d)
    if (!px || px.length < def.minPoints) return null
    const b = def.bounds(this.size, px, d, this.env)
    // the rotation handle counts as part of the drawing: the edit bar above it covered it (rotation impossible)
    const t = d.locked ? null : turnOf(this.size, px, d, this.env)
    if (!t) return { id, bounds: b }
    const { at } = rotateHandleOf(t)
    const r = ROTATE_RADIUS + 3
    return {
      id,
      bounds: {
        minX: Math.min(b.minX, at.x - r),
        maxX: Math.max(b.maxX, at.x + r),
        minY: Math.min(b.minY, at.y - r),
        maxY: Math.max(b.maxY, at.y + r)
      }
    }
  }

  private handle(ctx: CanvasRenderingContext2D, p: PxPoint, color: string): void {
    ctx.beginPath()
    ctx.arc(p.x, p.y, HANDLE_RADIUS, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = color
    ctx.stroke()
  }

  // Rotation handle: a stem from the top of the shape to a round button with a curved arrow
  private rotateHandle(ctx: CanvasRenderingContext2D, t: Turn, color: string): void {
    const { at, foot } = rotateHandleOf(t)
    ctx.beginPath()
    ctx.moveTo(foot.x, foot.y)
    ctx.lineTo(at.x, at.y)
    ctx.lineWidth = 1
    ctx.strokeStyle = color
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(at.x, at.y, ROTATE_RADIUS, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.stroke()
    // curved arrow: three quarters of a circle, head at its end
    const r = ROTATE_RADIUS - 3
    const end = -Math.PI / 2 + t.a
    ctx.beginPath()
    ctx.arc(at.x, at.y, r, end - Math.PI * 1.5, end)
    ctx.stroke()
    const hx = at.x + r * Math.cos(end)
    const hy = at.y + r * Math.sin(end)
    const dir = end + Math.PI / 2 // tangent, clockwise
    ctx.beginPath()
    ctx.moveTo(hx + 3 * Math.cos(dir), hy + 3 * Math.sin(dir))
    ctx.lineTo(hx + 2.5 * Math.cos(dir - 2.2), hy + 2.5 * Math.sin(dir - 2.2))
    ctx.lineTo(hx + 2.5 * Math.cos(dir + 2.2), hy + 2.5 * Math.sin(dir + 2.2))
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }

  private drawOne(
    ctx: CanvasRenderingContext2D,
    d0: Drawing,
    points: DrawingPatch | undefined,
    selected: boolean,
    editing: boolean
  ): void {
    const d = withPoints(d0, points)
    const def = KINDS[d.kind]
    const px = this.pixelsOf(d)
    if (!px || px.length < def.minPoints) return
    ctx.save()
    ctx.strokeStyle = d.color
    ctx.lineWidth = d.lineWidth
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.setLineDash(dashOf(d))
    if (d.opacity !== undefined) ctx.globalAlpha = d.opacity
    def.draw(ctx, this.size, px, editing ? { ...d, text: '' } : d, selected, this.env)
    if (d.options?.label || d.options?.showValue) {
      const fmt = this.valueFormat()
      drawLabel(ctx, this.size, px, d, this.env, fmt)
      drawValues(ctx, this.size, px, d, fmt)
    }
    ctx.restore()
    if (!selected) return
    const hs = def.handles(this.size, px, d, this.env)
    const t = d.locked ? null : turnOf(this.size, px, d, this.env)
    ctx.save()
    if (hs.length === 0) {
      // No handles (brush, stamps...): a dashed box shows the selection (turned with the drawing)
      const b = t ? t.raw : def.bounds(this.size, px, d, this.env)
      if (t?.a) {
        ctx.translate(t.c.x, t.c.y)
        ctx.rotate(t.a)
        ctx.translate(-t.c.x, -t.c.y)
      }
      ctx.strokeStyle = d.color
      ctx.lineWidth = 1
      ctx.setLineDash([4, 3])
      ctx.strokeRect(b.minX - 4, b.minY - 4, b.maxX - b.minX + 8, b.maxY - b.minY + 8)
    } else {
      for (const h of hs) this.handle(ctx, h, d.color)
    }
    ctx.restore()
    if (t) {
      ctx.save()
      this.rotateHandle(ctx, t, d.color)
      ctx.restore()
    }
  }
}
