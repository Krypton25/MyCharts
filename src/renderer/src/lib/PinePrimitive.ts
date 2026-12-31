import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  Logical,
  MouseEventParams,
  SeriesAttachedParameter,
  SeriesType,
  Time
} from 'lightweight-charts'
import type { Candle } from '../../../shared/types'
import type {
  IndicatorBox,
  IndicatorPolygon,
  IndicatorExtras,
  IndicatorLabel,
  IndicatorLine,
  IndicatorLinefill,
  IndicatorPolyline,
  IndicatorShape,
  IndicatorTable
} from '../../../shared/indicators'
import { timeToLogical } from '../../../shared/barAxis'
import { mergeLevelNames, type LevelName } from './levelNames'
import { inkOnBox, onChart } from './readableColor'

type DrawTarget = Parameters<IPrimitivePaneRenderer['draw']>[0]
type Ctx = CanvasRenderingContext2D

const SHAPE_HALF: Record<string, number> = {
  tiny: 2.5,
  small: 4,
  auto: 5,
  normal: 6,
  large: 9,
  huge: 12
}
const FONT_PX: Record<string, number> = {
  tiny: 8,
  small: 10,
  auto: 11,
  normal: 12,
  large: 14,
  huge: 18
}
const labelPx = (size: string): number =>
  FONT_PX[size] ?? (Number(size) > 0 ? Number(size) : FONT_PX.normal)
const EDGE_PX = 9 // distance of top / bottom markers from the pane edge
const IMAGE_MIN_MARKERS = 150 // from this many markers in view, a move of the crosshair paints an image of them

interface Gradient {
  top: number
  bottom: number
  c1: string
  c2: string
}
interface PreparedFill {
  x: Float64Array
  v1: (number | null)[]
  v2: (number | null)[]
  color: (string | null)[]
  grad: (Gradient | null)[] // fill() with top / bottom colors: each bar is shaded from `top` to `bottom`
}
interface PreparedShape {
  def: IndicatorShape
  slot: number // row of the markers at the top / bottom of the pane
  away: Float32Array // px from the high / low of the bar to the middle of each marker above / below it
  x: Float64Array
}

const MARK_HIT = 8 // px around the middle of a marker where the mouse shows its tooltip, at least
const MARK_GAP = 3 // px between a bar and its first marker, then between two markers
// Half height of the drawn marker, in half sizes, when it is not 1
const MARK_REACH: Record<string, number> = {
  diamond: 1.3,
  arrowup: 1.4,
  arrowdown: 1.4,
  flag: 1.4,
  char: 0.9
}

// px a marker takes on each side of its anchor: towards the bar, and away from it (its text included)
function markExtent(def: IndicatorShape): { near: number; far: number } {
  const lines = def.text ? def.text.split('\n').length : 0
  // a label touches the bar with its pointer
  if (def.shape === 'labelup' || def.shape === 'labeldown')
    return { near: 0, far: BUBBLE_TIP + BUBBLE_PAD * 2 + Math.max(1, lines) * 14 }
  const half = (SHAPE_HALF[def.size] ?? SHAPE_HALF.auto) * (MARK_REACH[def.shape] ?? 1)
  return { near: half, far: half + (def.shape !== 'char' && lines > 0 ? 12 : 0) }
}

// The markers above (or below) one bar are stacked in the order of the script, from the bar outwards. Only those
// really on that bar count: a script with ten kinds of markers keeps each of them against its candle.
function stackMarks(shapes: IndicatorShape[]): Float32Array[] {
  const taken: Record<string, Map<number, number>> = { abovebar: new Map(), belowbar: new Map() }
  return shapes.map((def) => {
    const used = taken[def.location]
    if (!used) return new Float32Array(0)
    const { near, far } = markExtent(def)
    return Float32Array.from(def.points, (p) => {
      const middle = (used.get(p.time) ?? 0) + MARK_GAP + near
      used.set(p.time, middle + far)
      return middle
    })
  })
}

// First index with xs[i] >= x
function lowerBound(xs: Float64Array, x: number): number {
  let lo = 0
  let hi = xs.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (xs[mid] < x) lo = mid + 1
    else hi = mid
  }
  return lo
}

function dashOf(style: 'solid' | 'dashed' | 'dotted', width: number): number[] {
  return style === 'dashed' ? [width * 4, width * 3] : style === 'dotted' ? [width, width * 2] : []
}

const TABLE_PAD_X = 7
const TABLE_PAD_Y = 3
const TABLE_MARGIN = 8
// Top of the first pane: below the chart's buttons (.cell-tools in panels.css: 4 px down, 20 px high)
const TABLE_TOP_FIRST_PANE = 30
const TABLE_WIDE = 0.6 // share of the width of the pane

// A table of the script, at its place in the pane. Columns and rows take the size of their widest / tallest cell;
// a row or column without any cell takes no room. A merged cell spans its columns.
// `stacked`: the height already taken at each position by the tables painted before, of any indicator: the next one
// goes under them (over them at the bottom).
// Returns the areas of the cells that have a tooltip
function drawTable(
  ctx: Ctx,
  t: IndicatorTable,
  W: number,
  H: number,
  top: number,
  stacked: Map<string, number>,
  underLegend: () => number // where the legend of the pane ends
): TipArea[] {
  const tips: TipArea[] = []
  const fontOf = (size: string): number => FONT_PX[size] ?? (Number(size) > 0 ? Number(size) : 12)
  const nCols = Math.max(0, ...t.rows.map((r) => r.length))
  const colW = new Array<number>(nCols).fill(0)
  const rowH = t.rows.map((r) =>
    Math.max(0, ...r.map((c) => (c ? fontOf(c.size) + TABLE_PAD_Y * 2 : 0)))
  )
  const widthOf = (text: string, px: number): number => {
    ctx.font = `${px}px sans-serif`
    return ctx.measureText(text).width + TABLE_PAD_X * 2
  }
  t.rows.forEach((r) =>
    r.forEach((c, j) => {
      if (c && c.colSpan === 1) colW[j] = Math.max(colW[j], widthOf(c.text, fontOf(c.size)))
    })
  )
  // A merged cell wider than its columns widens the last of them
  t.rows.forEach((r) =>
    r.forEach((c, j) => {
      if (!c || c.colSpan === 1) return
      const end = Math.min(nCols, j + c.colSpan)
      const have = colW.slice(j, end).reduce((a, b) => a + b, 0)
      colW[end - 1] += Math.max(0, widthOf(c.text, fontOf(c.size)) - have)
    })
  )
  const tw = colW.reduce((a, b) => a + b, 0)
  const th = rowH.reduce((a, b) => a + b, 0)
  if (tw === 0 || th === 0) return tips
  const [v, h] = t.position.split('_')
  const x0 = h === 'left' ? TABLE_MARGIN : h === 'center' ? (W - tw) / 2 : W - tw - TABLE_MARGIN
  const used = stacked.get(t.position) ?? 0
  stacked.set(t.position, used + th + TABLE_MARGIN)
  // Across most of a narrow chart (a phone): the legend would be written over its first rows, it goes under
  const start =
    tw > W * TABLE_WIDE ? Math.max(top, Math.min(underLegend(), H - th - TABLE_MARGIN)) : top
  const y0 =
    v === 'top' ? start + used : v === 'middle' ? (H - th) / 2 + used : H - th - TABLE_MARGIN - used
  if (t.bgColor) {
    ctx.fillStyle = t.bgColor
    ctx.fillRect(x0, y0, tw, th)
  }
  ctx.textBaseline = 'middle'
  let y = y0
  t.rows.forEach((r, i) => {
    let x = x0
    r.forEach((c, j) => {
      const w = colW.slice(j, j + (c?.colSpan ?? 1)).reduce((a, b) => a + b, 0)
      if (c) {
        if (c.bgColor) {
          ctx.fillStyle = c.bgColor
          ctx.fillRect(x, y, w, rowH[i])
        }
        ctx.font = `${fontOf(c.size)}px sans-serif`
        ctx.fillStyle = c.textColor ?? '#d1d4dc'
        ctx.textAlign = c.halign
        const tx =
          c.halign === 'left'
            ? x + TABLE_PAD_X
            : c.halign === 'right'
              ? x + w - TABLE_PAD_X
              : x + w / 2
        ctx.fillText(c.text, tx, y + rowH[i] / 2)
        if (c.tooltip) tips.push({ x0: x, y0: y, x1: x + w, y1: y + rowH[i], tip: c.tooltip })
      }
      x += colW[j]
    })
    y += rowH[i]
  })
  if (t.borderWidth > 0 && t.borderColor) {
    ctx.strokeStyle = t.borderColor
    ctx.lineWidth = t.borderWidth
    ctx.beginPath()
    let x = x0
    colW.slice(0, -1).forEach((cw) => {
      x += cw
      ctx.moveTo(x, y0)
      ctx.lineTo(x, y0 + th)
    })
    let yy = y0
    rowH.slice(0, -1).forEach((rh) => {
      yy += rh
      if (rh === 0) return
      ctx.moveTo(x0, yy)
      ctx.lineTo(x0 + tw, yy)
    })
    ctx.stroke()
  }
  if (t.frameWidth > 0 && t.frameColor) {
    ctx.strokeStyle = t.frameColor
    ctx.lineWidth = t.frameWidth
    ctx.strokeRect(x0, y0, tw, th)
  }
  return tips
}

// What an indicator draws besides its lines: fills between plots, pane background, markers (plotshape),
// labels, lines and boxes of the script. Attached to a hidden series of the indicator's pane.
// Text of a label's note (IndicatorLabel.note): readable over a coloured box and on both themes
const NOTE_GREY = '#9598a1'
const BUBBLE_PAD = 4
const BUBBLE_TIP = 4

// Box of a text bubble: its lines, the grey note after the last one, the sub line under them
function bubbleSize(
  ctx: Ctx,
  text: string,
  fontPx: number,
  note = '',
  sub?: { text: string; color: string }
): { w: number; h: number; lh: number; noteW: number } {
  const lines = text.split('\n')
  const rows = lines.length + (sub ? 1 : 0)
  ctx.font = `${fontPx}px sans-serif`
  const lh = fontPx * 1.25
  const noteW = note ? ctx.measureText(` ${note}`).width : 0
  const tw = Math.max(
    0,
    ...lines.map((t, i) => ctx.measureText(t).width + (i === lines.length - 1 ? noteW : 0)),
    sub ? ctx.measureText(sub.text).width : 0
  )
  return { w: tw + BUBBLE_PAD * 2, h: rows * lh + BUBBLE_PAD * 2 - (lh - fontPx), lh, noteW }
}

// Several levels under one name: each first word in the colour of its level, what they share in grey
function drawLevelName(ctx: Ctx, n: LevelName, X: (l: number) => number | null): Rect | null {
  const x = X(n.x)
  if (x === null) return null
  const px = labelPx(n.size)
  ctx.font = `${px}px sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  const left = x + BUBBLE_TIP + BUBBLE_PAD
  const top = n.y - px / 2
  const runs = [
    ...n.parts.flatMap((p, i) => [
      ...(i > 0 ? [{ text: ' · ', color: NOTE_GREY }] : []),
      { text: p.text, color: p.color ?? '#ffffff' }
    ]),
    { text: ` ${n.rest}`, color: NOTE_GREY }
  ]
  const end = runs.reduce((at, run) => {
    ctx.fillStyle = onChart(run.color)
    ctx.fillText(run.text, at, top)
    return at + ctx.measureText(run.text).width
  }, left)
  return { x0: x, y0: top - BUBBLE_PAD, x1: end + BUBBLE_PAD, y1: top + px + BUBBLE_PAD }
}

const shifted = (x: number | null, dx: number): number | null => (x === null ? null : x + dx)

// What the indicators of a pane share during one paint of the chart (one canvas per pane), dropped once the chart has
// painted all its panes (in one go, so a microtask comes after):
// - placed: the nudged labels already drawn, by any indicator: the labels of one drawing move clear of those of
//   another (a double top and a harmonic pattern on one bar);
// - tables: the height taken at each table position, so the tables of several drawings do not cover each other;
// - after: what is painted once every indicator is (the tooltip, over the labels of the indicators drawn later).
interface PaneFrame {
  placed: Rect[]
  tables: Map<string, number>
  after: (() => void)[]
}
const frames = new WeakMap<object, PaneFrame>()
function frameOf(canvas: object): PaneFrame {
  const known = frames.get(canvas)
  if (known) return known
  const fresh: PaneFrame = { placed: [], tables: new Map(), after: [] }
  frames.set(canvas, fresh)
  queueMicrotask(() => {
    frames.delete(canvas)
    for (const f of fresh.after) f()
  })
  return fresh
}

export class PinePrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null
  private series: ISeriesApi<SeriesType> | null = null
  private requestUpdate: (() => void) | null = null
  private candles: Candle[] = []
  private overlay = false
  private extras: IndicatorExtras | null = null
  private fills: PreparedFill[] = []
  private bgX = new Float64Array(0)
  private bgColor: string[] = []
  private shapes: PreparedShape[] = []
  private markTips: Record<string, string> = {} // tooltips of the markers, by the title of their plot (markTips.ts)
  // The mouse over this pane
  private mouse: { x: number; y: number } | null = null
  private tipPane: number | null = null // index of the pane, when something in it has a tooltip
  // Image of the markers in view, while only the crosshair moves (paintMarkers)
  private markers: HTMLCanvasElement | null = null
  private markersState: 'stale' | 'painted' | 'ready' = 'stale'
  private readonly views: IPrimitivePaneView[]
  muted = false // draws nothing: a hidden series still paints its primitives (image of the chart without indicators)

  constructor() {
    const bottom: IPrimitivePaneRenderer = { draw: (t) => this.paint(t, true) }
    const top: IPrimitivePaneRenderer = { draw: (t) => this.paint(t, false) }
    this.views = [
      { renderer: () => (this.muted ? null : bottom), zOrder: () => 'bottom' },
      { renderer: () => (this.muted ? null : top), zOrder: () => 'top' }
    ]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart
    this.series = param.series
    this.requestUpdate = param.requestUpdate
    param.chart.subscribeCrosshairMove(this.onMove)
  }

  detached(): void {
    this.chart?.unsubscribeCrosshairMove(this.onMove)
    this.chart = null
    this.series = null
    this.requestUpdate = null
    this.mouse = null
    this.tipPane = null
    this.markers = null
    this.markersState = 'stale'
  }

  // Tooltips: only the place of the mouse is kept here. The chart repaints its top layer, where they are, at each move
  // of the crosshair: asking for an update would repaint the whole chart. Never asks the series for its pane here: while a series is being removed the chart still sends a crosshair move, and getPane() then
  // throws ("Value is null"); the pane index comes from the last paint instead.
  private readonly onMove = (p: MouseEventParams<Time>): void => {
    if (this.tipPane === null && this.mouse === null) return
    this.mouse =
      p.point && this.tipPane !== null && p.paneIndex === this.tipPane
        ? { x: p.point.x, y: p.point.y }
        : null
  }

  // Bottom of the legend the app lays over this pane, from the top of the pane
  private readonly legendEnd = (): number => {
    const pane = this.series?.getPane()
    const box = pane?.getHTMLElement()?.getBoundingClientRect()
    const legends = this.chart?.chartElement().closest('.chart-cell')?.querySelectorAll('.legend')
    if (!box || !legends) return 0
    const ends = [...legends]
      .map((l) => l.getBoundingClientRect())
      .filter((r) => r.top >= box.top && r.top < box.bottom)
      .map((r) => r.bottom - box.top + TABLE_MARGIN)
    return Math.max(0, ...ends)
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views
  }

  setData(
    extras: IndicatorExtras | null,
    candles: Candle[],
    overlay: boolean,
    markTips: Record<string, string> = {}
  ): void {
    this.markTips = markTips
    this.extras = extras
    this.candles = candles
    this.overlay = overlay
    const logical = (time: number): number => timeToLogical(candles, time) ?? 0
    this.fills = (extras?.fills ?? []).map((f) => ({
      x: Float64Array.from(f.points, (p) => logical(p.time)),
      v1: f.points.map((p) => p.v1),
      v2: f.points.map((p) => p.v2),
      color: f.points.map((p) => p.color),
      grad: f.points.map((p) =>
        p.top !== undefined && p.bottom !== undefined && p.color && p.color2
          ? { top: p.top, bottom: p.bottom, c1: p.color, c2: p.color2 }
          : null
      )
    }))
    const bgs = (extras?.backgrounds ?? []).flatMap((b) => b.points)
    bgs.sort((a, b) => a.time - b.time)
    this.bgX = Float64Array.from(bgs, (p) => logical(p.time))
    this.bgColor = bgs.map((p) => p.color)
    const slots: Record<string, number> = {}
    const shapes = extras?.shapes ?? []
    const away = stackMarks(shapes)
    this.shapes = shapes.map((def, i) => {
      const slot = slots[def.location] ?? 0
      slots[def.location] = slot + 1
      return {
        def,
        slot,
        away: away[i],
        x: Float64Array.from(def.points, (p) => logical(p.time))
      }
    })
    this.requestUpdate?.()
  }

  // ---------- Painting ----------

  private paint(target: DrawTarget, bottom: boolean): void {
    if (bottom) this.markersState = 'stale' // a whole repaint: the view, the prices or the size may have changed
    const chart = this.chart
    const series = this.series
    const extras = this.extras
    if (!chart || !series || !extras) return
    const ts = chart.timeScale()
    const range = ts.getVisibleLogicalRange()
    if (!range) return
    const from = range.from - 2
    const to = range.to + 2
    // The chart answers 0 for a fractional bar index: interpolate from the bar before
    const barSpacing = Math.max(1, ts.options().barSpacing)
    const X = (l: number): number | null => {
      const f = Math.floor(l)
      const x0 = ts.logicalToCoordinate(f as Logical)
      return x0 === null ? null : x0 + (l - f) * barSpacing
    }
    const Y = (p: number): number | null => series.priceToCoordinate(p)
    if (bottom && this.bgX.length > 0) {
      // Background: whole device pixels, each bar from the middle of the gap before it to the middle of the gap after it,
      // so neighbors share their edge exactly (no seam, no border)
      target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio, bitmapSize }) => {
        for (let i = lowerBound(this.bgX, from); i < this.bgX.length && this.bgX[i] <= to; i++) {
          const xc = X(this.bgX[i])
          if (xc === null) continue
          const a = Math.round((xc - barSpacing / 2) * horizontalPixelRatio)
          const b = Math.round((xc + barSpacing / 2) * horizontalPixelRatio)
          context.fillStyle = this.bgColor[i]
          context.fillRect(a, 0, Math.max(1, b - a), bitmapSize.height)
        }
      })
    }
    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      const W = mediaSize.width
      const H = mediaSize.height
      context.save()
      if (bottom) {
        this.drawFills(context, from, to, X, Y)
        for (const f of extras.linefills ?? []) drawLinefill(context, f, X, Y, W, H)
        for (const b of extras.boxes) this.drawBox(context, b, X, Y, W)
        for (const p of extras.polygons ?? []) this.drawPolygon(context, p, X, Y)
        for (const p of extras.polylines ?? []) drawPolyline(context, p, X, Y)
      } else {
        for (const l of extras.lines) this.drawLine(context, l, X, Y, W, H)
        this.paintMarkers(context, from, to, (ctx) => {
          for (const s of this.shapes) this.drawShapes(ctx, s, from, to, X, Y, H)
        })
        const areas: TipArea[] = []
        const frame = frameOf(context.canvas)
        const taken = frame.placed // nudged labels already drawn in this pane, any indicator
        const { names, replaced } = mergeLevelNames(extras.labels, Y, labelPx)
        for (const n of names) {
          const r = n.x < from || n.x > to ? null : drawLevelName(context, n, X)
          if (r && n.tooltip) areas.push({ ...r, tip: n.tooltip })
        }
        for (const l of extras.labels) {
          if (l.x < from || l.x > to || replaced.has(l)) continue
          const { dx, dy } = l.nudge ? this.nudgeOf(context, l, X, Y, taken) : { dx: 0, dy: 0 }
          const r = this.drawLabel(
            context,
            l,
            dx === 0 ? X : (v) => shifted(X(v), dx),
            dy === 0 ? Y : (v) => shifted(Y(v), dy)
          )
          if (r && l.nudge) taken.push(r)
          if (r && l.tooltip) areas.push({ ...r, tip: l.tooltip })
        }
        const tables = extras.tables ?? []
        if (tables.length > 0) {
          const top = series.getPane().paneIndex() === 0 ? TABLE_TOP_FIRST_PANE : TABLE_MARGIN
          for (const t of tables)
            areas.push(...drawTable(context, t, W, H, top, frame.tables, this.legendEnd))
        }
        const tipped = this.shapes.filter((s) => this.markTips[s.def.title] !== undefined)
        this.tipPane = areas.length > 0 || tipped.length > 0 ? paneOf(series) : null
        const mouse = this.mouse
        const tip =
          mouse && (tipAt(areas, mouse) ?? this.markTipAt(tipped, mouse, from, to, X, Y, H))
        if (tip && mouse) {
          // over everything the other indicators of the pane paint after this one: drawn last, same scale
          const m = context.getTransform()
          frame.after.push(() => {
            context.save()
            context.setTransform(m)
            drawTooltip(context, tip, mouse, W, H)
            context.restore()
          })
        }
      }
      context.restore()
    })
  }

  // The chart paints this layer again at each move of the crosshair, and each marker is a shape of its own: thousands
  // of them, zoomed out, took five screen refreshes. They are painted as usual after a whole repaint, then into an image
  // at the first move of the crosshair alone, which the next moves reuse.
  private paintMarkers(ctx: Ctx, from: number, to: number, draw: (ctx: Ctx) => void): void {
    const count = this.shapes.reduce((n, s) => n + lowerBound(s.x, to) - lowerBound(s.x, from), 0)
    const { width, height } = ctx.canvas
    if (count < IMAGE_MIN_MARKERS || this.markersState === 'stale') {
      this.markersState = 'painted'
      draw(ctx)
      return
    }
    const image = (this.markers ??= document.createElement('canvas'))
    if (this.markersState !== 'ready') {
      image.width = width // also clears it
      image.height = height
      const own = image.getContext('2d')
      if (!own) return draw(ctx)
      own.setTransform(ctx.getTransform())
      draw(own)
      this.markersState = 'ready'
    }
    ctx.save()
    ctx.resetTransform()
    ctx.drawImage(image, 0, 0)
    ctx.restore()
  }

  private drawFills(
    ctx: Ctx,
    from: number,
    to: number,
    X: (l: number) => number | null,
    Y: (p: number) => number | null
  ): void {
    for (const f of this.fills) {
      const start = Math.max(1, lowerBound(f.x, from))
      let run: { color: string; first: number; last: number } | null = null
      const flush = (): void => {
        if (!run) return
        ctx.beginPath()
        for (let i = run.first; i <= run.last; i++) {
          const x = X(f.x[i])
          const y = Y(f.v1[i] as number)
          if (x === null || y === null) continue
          if (i === run.first) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        for (let i = run.last; i >= run.first; i--) {
          const x = X(f.x[i])
          const y = Y(f.v2[i] as number)
          if (x !== null && y !== null) ctx.lineTo(x, y)
        }
        ctx.closePath()
        ctx.fillStyle = run.color
        ctx.fill()
        run = null
      }
      const ok = (i: number): boolean => f.v1[i] !== null && f.v2[i] !== null
      for (let i = start; i < f.x.length && f.x[i - 1] <= to; i++) {
        const color = f.color[i]
        // The area between bar i-1 and bar i takes the color of bar i
        if (color === null || !ok(i - 1) || !ok(i) || f.x[i] - f.x[i - 1] > 1.5) {
          flush()
          continue
        }
        const g = f.grad[i]
        if (g) {
          flush()
          drawGradientStep(ctx, f, i, g, X, Y)
          continue
        }
        if (run && run.color === color && run.last === i - 1) run.last = i
        else {
          flush()
          run = { color, first: i - 1, last: i }
        }
      }
      flush()
    }
  }

  private drawPolygon(
    ctx: Ctx,
    p: IndicatorPolygon,
    X: (l: number) => number | null,
    Y: (p: number) => number | null
  ): void {
    const pts = p.points.map((q) => [X(q.x), Y(q.y)] as const)
    if (pts.length < 3 || pts.some(([x, y]) => x === null || y === null)) return
    ctx.fillStyle = p.color
    ctx.beginPath()
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x!, y!) : ctx.lineTo(x!, y!)))
    ctx.closePath()
    ctx.fill()
  }

  private drawBox(
    ctx: Ctx,
    b: IndicatorBox,
    X: (l: number) => number | null,
    Y: (p: number) => number | null,
    W: number
  ): void {
    const y1 = Y(b.top)
    const y2 = Y(b.bottom)
    if (y1 === null || y2 === null) return
    let x1 = b.left === null ? -10 : X(b.left)
    let x2 = b.right === null ? W + 10 : X(b.right)
    if (x1 === null || x2 === null) return
    if (b.extend === 'left' || b.extend === 'both') x1 = -10
    if (b.extend === 'right' || b.extend === 'both') x2 = W + 10
    const left = Math.min(x1, x2)
    const top = Math.min(y1, y2)
    const w = Math.max(1, Math.abs(x2 - x1))
    const h = Math.max(1, Math.abs(y2 - y1))
    if (left > W || left + w < 0) return
    if (b.bgColor) {
      ctx.fillStyle = b.bgColor
      ctx.fillRect(left, top, w, h)
    }
    if (b.borderWidth > 0 && b.borderColor) {
      ctx.strokeStyle = b.borderColor
      ctx.lineWidth = b.borderWidth
      ctx.setLineDash(dashOf(b.borderStyle, b.borderWidth))
      ctx.strokeRect(left, top, w, h)
      ctx.setLineDash([])
    }
    if (b.text) {
      ctx.fillStyle = b.textColor ?? '#ffffff'
      ctx.font = '11px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(b.text, left + w / 2 + (b.textDx ?? 0), top + h / 2)
    }
  }

  private drawLine(
    ctx: Ctx,
    l: IndicatorLine,
    X: (l: number) => number | null,
    Y: (p: number) => number | null,
    W: number,
    H: number
  ): void {
    const e = lineEnds(l, X, Y, W, H)
    if (!e || !l.color) return
    ctx.strokeStyle = l.color
    ctx.lineWidth = l.width
    ctx.setLineDash(dashOf(l.style, l.width))
    ctx.beginPath()
    ctx.moveTo(e.ax, e.ay)
    ctx.lineTo(e.bx, e.by)
    ctx.stroke()
    ctx.setLineDash([])
    if (l.arrow) {
      // the heads sit on the points of the line, not at the end of an extension
      const p1 = { x: e.x1, y: e.y1 }
      const p2 = { x: e.x2, y: e.y2 }
      if (l.arrow !== 'right') arrowHead(ctx, p2, p1, l.width, l.color)
      if (l.arrow !== 'left') arrowHead(ctx, p1, p2, l.width, l.color)
    }
  }

  // Marker (plotshape / plotchar) at every bar where the condition is true
  private drawShapes(
    ctx: Ctx,
    s: PreparedShape,
    from: number,
    to: number,
    X: (l: number) => number | null,
    Y: (p: number) => number | null,
    H: number
  ): void {
    const d = s.def
    const half = SHAPE_HALF[d.size] ?? SHAPE_HALF.auto
    const loc = this.placeOf(d)
    const up = loc !== 'bottom' && loc !== 'belowbar' // the marker sits above its anchor (text goes further up)
    for (let i = lowerBound(s.x, from); i < s.x.length && s.x[i] <= to; i++) {
      const x = X(s.x[i])
      const y = x === null ? null : this.markY(s, i, Y, H)
      if (x === null || y === null) continue
      const color = d.points[i].color
      this.drawShape(ctx, d.shape, x, y, half, color, d.text, d.textColor, up, loc === 'absolute')
    }
  }

  // In a pane of its own there is no candle: the markers go to the edges
  private placeOf(d: IndicatorShape): IndicatorShape['location'] {
    if (this.overlay) return d.location
    return d.location === 'abovebar' ? 'top' : d.location === 'belowbar' ? 'bottom' : d.location
  }

  // Middle of a marker, from the top of the pane
  private markY(
    s: PreparedShape,
    i: number,
    Y: (p: number) => number | null,
    H: number
  ): number | null {
    const d = s.def
    const half = SHAPE_HALF[d.size] ?? SHAPE_HALF.auto
    const loc = this.placeOf(d)
    const edge = EDGE_PX + half + s.slot * (half * 2 + 3)
    if (loc === 'top') return edge
    if (loc === 'bottom') return H - edge
    if (loc === 'absolute') {
      const price = d.points[i].price
      return price === null ? null : Y(price)
    }
    const bar = this.candles[Math.max(0, Math.min(this.candles.length - 1, Math.round(s.x[i])))]
    if (!bar) return null
    const y = Y(loc === 'abovebar' ? bar.high : bar.low)
    return y === null ? null : loc === 'abovebar' ? y - s.away[i] : y + s.away[i]
  }

  // The tooltip of the marker nearest to the mouse, looked for when it moves: thousands can be in view
  private markTipAt(
    shapes: PreparedShape[],
    m: { x: number; y: number },
    from: number,
    to: number,
    X: (l: number) => number | null,
    Y: (p: number) => number | null,
    H: number
  ): string | null {
    let best: { tip: string; far: number } | null = null
    for (const s of shapes) {
      const reach = Math.max(MARK_HIT, (SHAPE_HALF[s.def.size] ?? SHAPE_HALF.auto) + 2)
      for (let i = lowerBound(s.x, from); i < s.x.length && s.x[i] <= to; i++) {
        const x = X(s.x[i])
        if (x === null || x < m.x - reach) continue
        if (x > m.x + reach) break
        const y = this.markY(s, i, Y, H)
        const far = y === null ? Infinity : Math.hypot(x - m.x, y - m.y)
        if (far <= reach && far < (best?.far ?? Infinity))
          best = { tip: this.markTips[s.def.title], far }
      }
    }
    return best?.tip ?? null
  }

  private drawShape(
    ctx: Ctx,
    shape: string,
    x: number,
    y: number,
    half: number,
    color: string,
    text: string,
    textColor: string,
    up: boolean,
    absolute: boolean
  ): void {
    const drawn = onChart(color)
    ctx.fillStyle = drawn
    ctx.strokeStyle = drawn
    ctx.lineWidth = 1.5
    const label = shape === 'labelup' || shape === 'labeldown'
    if (label) {
      // Text in a box with a pointer: "labelup" has its pointer up (box below the price), "labeldown" the opposite
      const below = shape === 'labelup'
      this.drawBubble(ctx, x, y, text, color, textColor, below ? 'up' : 'down', 11)
      return
    }
    ctx.beginPath()
    switch (shape) {
      case 'square':
        ctx.rect(x - half, y - half, half * 2, half * 2)
        ctx.fill()
        break
      // app's own drawings: ˄ or ˅, thick, thin, or thin with a bar in front of its tip
      case 'chevron_up':
      case 'chevron_down':
      case 'chevron_up_thin':
      case 'chevron_down_thin':
      case 'chevron_up_barred':
      case 'chevron_down_barred': {
        const dir = shape.startsWith('chevron_up') ? -1 : 1 // where the tip is on the screen
        const thick = shape === 'chevron_up' || shape === 'chevron_down'
        const tip = y + dir * half * 0.55
        ctx.lineWidth = thick ? Math.max(3, half * 0.46) : Math.max(1.8, half * 0.24)
        ctx.moveTo(x - half, y - dir * half * 0.55)
        ctx.lineTo(x, tip)
        ctx.lineTo(x + half, y - dir * half * 0.55)
        if (shape.endsWith('_barred')) {
          ctx.moveTo(x - half, tip + dir * 3)
          ctx.lineTo(x + half, tip + dir * 3)
        }
        ctx.stroke()
        break
      }
      case 'diamond':
        ctx.moveTo(x, y - half * 1.3)
        ctx.lineTo(x + half * 1.3, y)
        ctx.lineTo(x, y + half * 1.3)
        ctx.lineTo(x - half * 1.3, y)
        ctx.closePath()
        ctx.fill()
        break
      case 'triangleup':
        ctx.moveTo(x, y - half)
        ctx.lineTo(x + half, y + half)
        ctx.lineTo(x - half, y + half)
        ctx.closePath()
        ctx.fill()
        break
      case 'triangledown':
        ctx.moveTo(x, y + half)
        ctx.lineTo(x + half, y - half)
        ctx.lineTo(x - half, y - half)
        ctx.closePath()
        ctx.fill()
        break
      case 'arrowup':
        ctx.moveTo(x, y - half * 1.4)
        ctx.lineTo(x + half * 1.2, y)
        ctx.lineTo(x + half * 0.5, y)
        ctx.lineTo(x + half * 0.5, y + half * 1.4)
        ctx.lineTo(x - half * 0.5, y + half * 1.4)
        ctx.lineTo(x - half * 0.5, y)
        ctx.lineTo(x - half * 1.2, y)
        ctx.closePath()
        ctx.fill()
        break
      case 'arrowdown':
        ctx.moveTo(x, y + half * 1.4)
        ctx.lineTo(x + half * 1.2, y)
        ctx.lineTo(x + half * 0.5, y)
        ctx.lineTo(x + half * 0.5, y - half * 1.4)
        ctx.lineTo(x - half * 0.5, y - half * 1.4)
        ctx.lineTo(x - half * 0.5, y)
        ctx.lineTo(x - half * 1.2, y)
        ctx.closePath()
        ctx.fill()
        break
      case 'cross':
        ctx.moveTo(x - half, y)
        ctx.lineTo(x + half, y)
        ctx.moveTo(x, y - half)
        ctx.lineTo(x, y + half)
        ctx.stroke()
        break
      case 'xcross':
        ctx.moveTo(x - half, y - half)
        ctx.lineTo(x + half, y + half)
        ctx.moveTo(x + half, y - half)
        ctx.lineTo(x - half, y + half)
        ctx.stroke()
        break
      case 'flag': {
        const pole = Math.max(1, half * 0.35)
        const left = x - half
        ctx.rect(left, y - half * 1.4, pole, half * 2.8)
        ctx.moveTo(left + pole, y - half * 1.4)
        ctx.lineTo(x + half * 1.4, y - half * 1.4)
        ctx.lineTo(x + half * 0.8, y - half * 0.5)
        ctx.lineTo(x + half * 1.4, y + half * 0.4)
        ctx.lineTo(left + pole, y + half * 0.4)
        ctx.closePath()
        ctx.fill()
        break
      }
      case 'char':
        ctx.font = `${Math.round(half * 2.4)}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(text.slice(0, 2), x, y)
        return
      default: // circle
        ctx.arc(x, y, half, 0, Math.PI * 2)
        ctx.fill()
    }
    if (text) {
      ctx.fillStyle = onChart(textColor)
      ctx.font = '10px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = up || absolute ? 'bottom' : 'top'
      ctx.fillText(text, x, up || absolute ? y - half - 2 : y + half + 2)
    }
  }

  // Text in a rounded box with a small pointer to (x, y). `pointer` says where the pointer is: 'down' = box above the point.
  private drawBubble(
    ctx: Ctx,
    x: number,
    y: number,
    text: string,
    color: string | null,
    textColor: string | null,
    pointer: 'up' | 'down' | 'left' | 'right' | 'center',
    fontPx: number,
    note = '',
    sub?: { text: string; color: string }
  ): Rect {
    const lines = text.split('\n')
    // the note follows the last line, after a space
    const { w: bw, h: bh, lh, noteW } = bubbleSize(ctx, text, fontPx, note, sub)
    const pad = BUBBLE_PAD
    const tip = BUBBLE_TIP
    let bx = x - bw / 2
    let by = y - bh - tip
    if (pointer === 'up') by = y + tip
    else if (pointer === 'left') {
      bx = x + tip
      by = y - bh / 2
    } else if (pointer === 'right') {
      bx = x - bw - tip
      by = y - bh / 2
    } else if (pointer === 'center') by = y - bh / 2
    if (color) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.roundRect(bx, by, bw, bh, 3)
      ctx.fill()
      if (pointer !== 'center') {
        ctx.beginPath()
        if (pointer === 'down') {
          ctx.moveTo(x - tip, by + bh - 0.5)
          ctx.lineTo(x + tip, by + bh - 0.5)
          ctx.lineTo(x, y)
        } else if (pointer === 'up') {
          ctx.moveTo(x - tip, by + 0.5)
          ctx.lineTo(x + tip, by + 0.5)
          ctx.lineTo(x, y)
        } else if (pointer === 'left') {
          ctx.moveTo(bx + 0.5, y - tip)
          ctx.lineTo(bx + 0.5, y + tip)
          ctx.lineTo(x, y)
        } else {
          ctx.moveTo(bx + bw - 0.5, y - tip)
          ctx.lineTo(bx + bw - 0.5, y + tip)
          ctx.lineTo(x, y)
        }
        ctx.closePath()
        ctx.fill()
      }
    }
    const ink = textColor ?? '#ffffff'
    ctx.fillStyle = color ? inkOnBox(color, ink) : onChart(ink)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    const rowY = (i: number): number => by + pad - (lh - fontPx) / 2 + i * lh
    const lastRow = lines.length - 1
    lines.forEach((t, i) => {
      if (i < lastRow || !note) ctx.fillText(t, bx + bw / 2, rowY(i))
    })
    if (note) {
      const t = lines[lastRow]
      const left = bx + bw / 2 - (ctx.measureText(t).width + noteW) / 2
      ctx.textAlign = 'left'
      ctx.fillText(t, left, rowY(lastRow))
      ctx.fillStyle = NOTE_GREY
      ctx.fillText(` ${note}`, left + ctx.measureText(t).width, rowY(lastRow))
    }
    if (sub) {
      ctx.textAlign = 'center'
      ctx.fillStyle = color ? inkOnBox(color, sub.color) : onChart(sub.color)
      ctx.fillText(sub.text, bx + bw / 2, rowY(lines.length))
    }
    return { x0: bx, y0: by, x1: bx + bw, y1: by + bh }
  }

  // How far a nudged label moves so that it covers none of the nudged labels drawn before it ({0, 0}: stays).
  // A label pointing left (a level's name) moves right and keeps its price; a box above its bar moves up, one under
  // its bar moves down (two pattern names on one bar are stacked).
  private nudgeOf(
    ctx: Ctx,
    l: IndicatorLabel,
    X: (l: number) => number | null,
    Y: (p: number) => number | null,
    taken: Rect[]
  ): { dx: number; dy: number } {
    const x = X(l.x)
    const y0 = Y(l.y)
    if (x === null || y0 === null || taken.length === 0) return { dx: 0, dy: 0 }
    const size = bubbleSize(ctx, l.text, labelPx(l.size), l.note, l.sub)
    const h = size.h
    const GAP = 3
    const sideways = l.style === 'label_left'
    const above = l.yloc !== 'belowbar'
    const gap = l.gap ?? 0
    const y = l.yloc === 'abovebar' ? y0 - gap : l.yloc === 'belowbar' ? y0 + gap : y0
    // the area the label covers once moved by (dx, dy)
    const area = (dx: number, dy: number): Rect =>
      sideways
        ? { x0: x + dx, y0: y - h / 2, x1: x + dx + size.w + BUBBLE_TIP, y1: y + h / 2 }
        : above
          ? { x0: x - size.w / 2, y0: y + dy - h - BUBBLE_TIP, x1: x + size.w / 2, y1: y + dy }
          : { x0: x - size.w / 2, y0: y + dy, x1: x + size.w / 2, y1: y + dy + h + BUBBLE_TIP }
    let dx = 0
    let dy = 0
    // a move can land on another label: again until free (each pass clears one, so it ends)
    for (let pass = 0; pass <= taken.length; pass++) {
      const a = area(dx, dy)
      const hit = taken.find(
        (r) => a.x0 < r.x1 + GAP && a.x1 > r.x0 - GAP && a.y0 < r.y1 + GAP && a.y1 > r.y0 - GAP
      )
      if (!hit) break
      if (sideways) dx = hit.x1 + GAP - x
      else if (above) dy = hit.y0 - GAP - y
      else dy = hit.y1 + GAP - y
    }
    return { dx, dy }
  }

  // label.new(): text only, a text box, or a small shape. Returns the area it covers (for its tooltip).
  private drawLabel(
    ctx: Ctx,
    l: IndicatorLabel,
    X: (l: number) => number | null,
    Y: (p: number) => number | null
  ): Rect | null {
    const x = X(l.x)
    const y = Y(l.y)
    if (x === null || y === null) return null
    const fontPx = labelPx(l.size)
    const st = l.style
    const textOnly = st === 'none' || st === 'text_outline'
    if (textOnly) {
      const lines = l.text.split('\n')
      ctx.font = `${fontPx}px sans-serif`
      ctx.fillStyle = onChart(l.textColor ?? '#ffffff')
      ctx.textAlign = 'center'
      const lh = fontPx * 1.2
      const total = lines.length * lh
      const top =
        l.yloc === 'abovebar' ? y - 4 - total : l.yloc === 'belowbar' ? y + 4 : y - total / 2
      ctx.textBaseline = 'top'
      lines.forEach((t, i) => ctx.fillText(t, x, top + i * lh))
      const half = Math.max(0, ...lines.map((t) => ctx.measureText(t).width)) / 2
      return { x0: x - half, y0: top, x1: x + half, y1: top + total }
    }
    if (st.startsWith('label')) {
      // label_down: the box is above the point (pointer pointing down)
      const dir: 'up' | 'down' | 'left' | 'right' | 'center' =
        st === 'label_up'
          ? 'up'
          : st === 'label_left'
            ? 'left'
            : st === 'label_right'
              ? 'right'
              : st === 'label_center'
                ? 'center'
                : 'down'
      const pointer =
        l.yloc === 'abovebar' && dir === 'up'
          ? 'down'
          : l.yloc === 'belowbar' && dir === 'down'
            ? 'up'
            : dir
      const gap = l.gap ?? 0
      return this.drawBubble(
        ctx,
        x,
        l.yloc === 'abovebar' ? y - gap : l.yloc === 'belowbar' ? y + gap : y,
        l.text,
        l.color ?? '#2962ff',
        l.textColor,
        pointer,
        fontPx,
        l.note,
        l.sub
      )
    }
    // Small shape (cross, triangle, arrow, circle...) at the point, text next to it
    const half = Math.max(3, fontPx * 0.5)
    const sy = l.yloc === 'abovebar' ? y - half - 3 : l.yloc === 'belowbar' ? y + half + 3 : y
    const above = l.yloc !== 'belowbar'
    const area = { x0: x - half - 2, y0: sy - half - 2, x1: x + half + 2, y1: sy + half + 2 }
    this.drawShape(
      ctx,
      st,
      x,
      sy,
      half,
      l.color ?? '#ffffff',
      l.text,
      l.textColor ?? '#ffffff',
      above,
      l.yloc === 'price'
    )
    return area
  }
}

// ---------- Lines, polylines, linefills, gradient fills ----------

type Pt = { x: number; y: number }

// Screen ends of a line: its points, and the ends of what is drawn once extended (null when off the scale)
function lineEnds(
  l: IndicatorLine,
  X: (l: number) => number | null,
  Y: (p: number) => number | null,
  W: number,
  H: number
): {
  x1: number
  y1: number
  x2: number
  y2: number
  ax: number
  ay: number
  bx: number
  by: number
} | null {
  const x1 = X(l.x1)
  const x2 = X(l.x2)
  const y1 = Y(l.y1)
  const y2 = Y(l.y2)
  if (x1 === null || x2 === null || y1 === null || y2 === null) return null
  let ax = x1
  let ay = y1
  let bx = x2
  let by = y2
  const dx = bx - ax
  const dy = by - ay
  const len = Math.hypot(dx, dy)
  if (len > 0 && l.extend !== 'none') {
    const k = ((W + H) * 20) / len
    if (l.extend === 'left' || l.extend === 'both') {
      ax -= dx * k
      ay -= dy * k
    }
    if (l.extend === 'right' || l.extend === 'both') {
      bx += dx * k
      by += dy * k
    }
  }
  return { x1, y1, x2, y2, ax, ay, bx, by }
}

// Filled arrowhead at `to`, pointing away from `from`
function arrowHead(ctx: Ctx, from: Pt, to: Pt, width: number, color: string): void {
  const a = Math.atan2(to.y - from.y, to.x - from.x)
  if (!Number.isFinite(a) || (from.x === to.x && from.y === to.y)) return
  const size = 6 + width * 2
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(to.x, to.y)
  ctx.lineTo(to.x - size * Math.cos(a - 0.45), to.y - size * Math.sin(a - 0.45))
  ctx.lineTo(to.x - size * Math.cos(a + 0.45), to.y - size * Math.sin(a + 0.45))
  ctx.closePath()
  ctx.fill()
}

// polyline.new(): straight segments, or a smooth curve through the middles of the segments (curved = true)
function drawPolyline(
  ctx: Ctx,
  p: IndicatorPolyline,
  X: (l: number) => number | null,
  Y: (p: number) => number | null
): void {
  const pts: Pt[] = []
  for (const q of p.points) {
    const x = X(q.x)
    const y = Y(q.y)
    if (x === null || y === null) return
    pts.push({ x, y })
  }
  if (pts.length < 2) return
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  if (p.curved && pts.length > 2) {
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2
      const my = (pts[i].y + pts[i + 1].y) / 2
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my)
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y)
  } else for (const q of pts.slice(1)) ctx.lineTo(q.x, q.y)
  if (p.closed) ctx.closePath()
  if (p.fillColor) {
    ctx.fillStyle = p.fillColor
    ctx.fill()
  }
  if (p.lineColor) {
    ctx.strokeStyle = p.lineColor
    ctx.lineWidth = p.width
    ctx.setLineDash(dashOf(p.style, p.width))
    ctx.stroke()
    ctx.setLineDash([])
    if (p.arrow && !p.closed) {
      const n = pts.length
      if (p.arrow !== 'right') arrowHead(ctx, pts[1], pts[0], p.width, p.lineColor)
      if (p.arrow !== 'left') arrowHead(ctx, pts[n - 2], pts[n - 1], p.width, p.lineColor)
    }
  }
}

// linefill.new(): the area between two lines, as far as each is drawn (extensions included)
function drawLinefill(
  ctx: Ctx,
  f: IndicatorLinefill,
  X: (l: number) => number | null,
  Y: (p: number) => number | null,
  W: number,
  H: number
): void {
  const a = lineEnds(f.line1, X, Y, W, H)
  const b = lineEnds(f.line2, X, Y, W, H)
  if (!a || !b) return
  ctx.fillStyle = f.color
  ctx.beginPath()
  ctx.moveTo(a.ax, a.ay)
  ctx.lineTo(a.bx, a.by)
  ctx.lineTo(b.bx, b.by)
  ctx.lineTo(b.ax, b.ay)
  ctx.closePath()
  ctx.fill()
}

// The area of a gradient fill between bar i-1 and bar i, shaded from the top color to the bottom color
function drawGradientStep(
  ctx: Ctx,
  f: PreparedFill,
  i: number,
  g: Gradient,
  X: (l: number) => number | null,
  Y: (p: number) => number | null
): void {
  const xa = X(f.x[i - 1])
  const xb = X(f.x[i])
  const a1 = Y(f.v1[i - 1] as number)
  const b1 = Y(f.v1[i] as number)
  const a2 = Y(f.v2[i - 1] as number)
  const b2 = Y(f.v2[i] as number)
  const yt = Y(g.top)
  const yb = Y(g.bottom)
  if ([xa, xb, a1, b1, a2, b2, yt, yb].some((v) => v === null)) return
  const shade = ctx.createLinearGradient(0, yt as number, 0, yb as number)
  shade.addColorStop(0, g.c1)
  shade.addColorStop(1, g.c2)
  ctx.fillStyle = yt === yb ? g.c1 : shade
  ctx.beginPath()
  ctx.moveTo(xa as number, a1 as number)
  ctx.lineTo(xb as number, b1 as number)
  ctx.lineTo(xb as number, b2 as number)
  ctx.lineTo(xa as number, a2 as number)
  ctx.closePath()
  ctx.fill()
}

// ---------- Tooltips ----------

interface Rect {
  x0: number
  y0: number
  x1: number
  y1: number
}
type TipArea = Rect & { tip: string }

// Index of a series' pane, or null while the chart holds it in no pane (getPane() throws then)
function paneOf(series: ISeriesApi<SeriesType>): number | null {
  try {
    return series.getPane().paneIndex()
  } catch {
    return null
  }
}

// The tooltip under the mouse: the label painted last (on top) wins
function tipAt(areas: TipArea[], m: { x: number; y: number }): string | null {
  const hit = areas.findLast((a) => m.x >= a.x0 && m.x <= a.x1 && m.y >= a.y0 && m.y <= a.y1)
  return hit ? hit.tip : null
}

const TIP_FONT_PX = 12
const TIP_MAX_W = 460

// A line of text cut at the spaces so that no part is wider than maxW (its inner spacing kept)
const wrapText = (ctx: Ctx, t: string, maxW: number): string[] =>
  t.split(' ').reduce<string[]>((out, word, i) => {
    const longer = i === 0 ? word : `${out[out.length - 1]} ${word}`
    return i === 0 || ctx.measureText(longer).width > maxW
      ? [...out, word]
      : [...out.slice(0, -1), longer]
  }, [])

// Dark box with light text: readable over the chart in both themes
export function drawTooltip(
  ctx: Ctx,
  tip: string,
  m: { x: number; y: number },
  W: number,
  H: number
): void {
  ctx.font = `${TIP_FONT_PX}px sans-serif`
  const lines = tip.split('\n').flatMap((t) => wrapText(ctx, t, Math.min(TIP_MAX_W, W - 20)))
  const lh = TIP_FONT_PX * 1.35
  const pad = 6
  const w = Math.max(0, ...lines.map((t) => ctx.measureText(t).width)) + pad * 2
  const h = lines.length * lh + pad * 2
  // below right of the mouse, flipped to the other side near an edge, kept inside the pane
  const x = Math.max(0, m.x + 14 + w > W ? m.x - 14 - w : m.x + 14)
  const y = Math.max(0, m.y + 14 + h > H ? m.y - 14 - h : m.y + 14)
  ctx.fillStyle = 'rgba(19, 23, 34, 0.94)'
  ctx.strokeStyle = '#434651'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(x + 0.5, y + 0.5, w, h, 4)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#d1d4dc'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  lines.forEach((t, i) => ctx.fillText(t, x + pad, y + pad + i * lh + (lh - TIP_FONT_PX) / 2))
}
