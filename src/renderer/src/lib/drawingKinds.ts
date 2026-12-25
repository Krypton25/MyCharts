import { isLightTheme } from './chartTheme'
import type { ReactNode } from 'react'
import type { TextKey } from '../i18n'
import type { Drawing, DrawingKind, DrawingOptions, FibLevel } from '../../../shared/drawings'
import type { Candle } from '../../../shared/types'
import {
  DEFAULT_DOWN_COLOR,
  PATTERN_FONT,
  UI_FONT,
  arrowHead,
  barsText,
  boundsOf,
  dashedLine,
  deltaText,
  fillPolygon,
  fmtPrice,
  labelPoints,
  memoOnCandles,
  mid,
  polyline,
  polylineDistance,
  rayEnd,
  rectDistance,
  segment,
  tag,
  withAlpha,
  wrapText,
  type Bounds,
  type Env,
  type PaneSize,
  type PxPoint
} from './drawingPaint'
export type { Bounds, Env, PaneSize, PxPoint } from './drawingPaint'
import { EXTRA_KINDS_A } from './drawingKindsExtra'
import { EXTRA_KINDS_B } from './drawingKindsExtra2'
export { DEFAULT_DOWN_COLOR, dashOf, fmtPrice, withAlpha } from './drawingPaint'
import { distanceToSegment } from './drawingGeometry'
import { TOOL_ICONS } from './toolIcons'
import { glyphFont } from './stampGlyphs'
import { HARMONIC_ICONS } from './harmonicIcons'
import {
  DEFAULT_TOLERANCE,
  HARMONIC_TABLE,
  adTargets,
  harmonicSpec,
  harmonicTier,
  completedScales,
  scaleNote,
  inRatio,
  legRatios,
  or,
  ratioRanges,
  ratioText,
  type HarmonicId,
  type HarmonicRatios,
  type HarmonicSpec,
  type HarmonicTier,
  type Ratio,
  type RatioSet
} from '../../../shared/autodraw/harmonics'
import { imageOf } from './imageCache'

// Family of a drawing kind (the toolbar menus group these, see TOOL_MENUS)
export type ToolCategory =
  | 'lines'
  | 'shapes'
  | 'stamps'
  | 'text'
  | 'fib'
  | 'gann'
  | 'cycles'
  | 'patterns'
  | 'position'
  | 'analysis'
  | 'measure'

// What the settings panel offers for a kind of drawing
export type SettingKey =
  | 'color'
  | 'width'
  | 'style'
  | 'fib'
  | 'down'
  | 'position'
  | 'vwap'
  | 'profile'
  | 'pattern'
  | 'harmonic'
  | 'rotation'
export const DEFAULT_SETTINGS: SettingKey[] = ['color', 'width', 'style']

// Text boxes: the font and layout are shared by the canvas drawing and the editor on the chart
export const TEXT_FONT_SIZE = 14
export const TEXT_LINE = 1.3 // line height, in font sizes
export const TEXT_FONT = `${TEXT_FONT_SIZE}px ${UI_FONT}`
export const MIN_TEXT_WIDTH = 60
const DEFAULT_TEXT_WIDTH = 180
const TEXT_PAD_X = 6
const TEXT_PAD_Y = 4

// Stamps keep their size in pixels (options.size), set by dragging the corner handle when selected. Fixed pixels,
// not a share of the pane: the old 200 px cap made them look small on a large chart.
export const STAMP_MIN = 10
export const STAMP_MAX = 800
const SYMBOL_SIZE = 22 // default font size of an emoji / symbol
const symbolRadius = (d: Drawing): number => Math.round((d.options?.size ?? SYMBOL_SIZE) * 0.6)
const ARROW_HEAD_W = 9
const ARROW_HEAD_H = 12
const ARROW_SHAFT_W = 4
const ARROW_LEN = 28 // default size of an arrow stamp: its length
const clampStamp = (v: number): number => Math.max(STAMP_MIN, Math.min(STAMP_MAX, Math.round(v)))
// Pasted pictures: their top-left corner is anchored, their width in pixels set by the corner handle
export const IMAGE_MIN = 16
export const IMAGE_MAX = 2000
export const IMAGE_WIDTH = 240 // width of a freshly pasted picture (smaller if the picture itself is)
export const clampImage = (v: number): number =>
  Math.max(IMAGE_MIN, Math.min(IMAGE_MAX, Math.round(v)))
const imageBox = (px: PxPoint[], d: Drawing): Bounds => {
  const w = d.options?.width ?? IMAGE_WIDTH
  return {
    minX: px[0].x,
    minY: px[0].y,
    maxX: px[0].x + w,
    maxY: px[0].y + w * (d.options?.aspect ?? 1)
  }
}
// Rotatable drawings turn around their centre by options.rotation degrees (clockwise)
const angleOf = (d: Drawing): number => ((d.options?.rotation ?? 0) * Math.PI) / 180
const boxCentre = (b: Bounds): PxPoint => ({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 })
const turn = (p: PxPoint, c: PxPoint, a: number): PxPoint => ({
  x: c.x + (p.x - c.x) * Math.cos(a) - (p.y - c.y) * Math.sin(a),
  y: c.y + (p.x - c.x) * Math.sin(a) + (p.y - c.y) * Math.cos(a)
})
const boxCorners = (b: Bounds, a: number): PxPoint[] =>
  [
    { x: b.minX, y: b.minY },
    { x: b.maxX, y: b.minY },
    { x: b.maxX, y: b.maxY },
    { x: b.minX, y: b.maxY }
  ].map((p) => turn(p, boxCentre(b), a))
const HIGHLIGHTER_FACTOR = 7 // highlighter width = line width x 7
const NOT_LOADED = 'history not loaded'
const LABEL_FONT = `11px ${UI_FONT}`
const MEASURE_FONT = `12px ${UI_FONT}`

// Everything the app needs to know about a kind of drawing. To add a tool: one entry in KINDS + its place in MENU_LAYOUT
// (+ its texts in i18n.ts). All geometry here is in PIXELS of the chart pane.
export interface KindDef {
  id: DrawingKind
  icon: ReactNode
  label: TextKey
  category: ToolCategory
  clicks: number // points placed by clicking (0 for freehand tools: press and drag)
  minPoints: number // a saved drawing needs at least this many points
  freehand?: boolean // drawn by dragging
  variable?: boolean // any number of points: one click each, double-click or Enter finishes
  sticky?: boolean // the tool stays active after a drawing is made
  menuHidden?: boolean // not listed in its category menu (reached another way)
  hasText?: boolean // has editable text
  noTemplates?: boolean // no templates nor "use as default" (their options are the drawing's own: a picture's size)
  labelMode?: 'line' | 'box' // can carry a text label (options.label): along a line, or inside a shape
  defaultColor?: string // color of new drawings (instead of the toolbar color)
  defaultWidth?: number // line width of new drawings (default: 1 px for the fib tools, else 2 px)
  settings?: SettingKey[] // what the ⚙ panel offers (default: color, width, style)
  anchor: 'xy' | 'x' | 'y' // which coordinates matter (a horizontal line only has a price...)
  drag: 'free' | 'vertical' | 'horizontal' // how a drag of the whole drawing may move its points
  handleDrag?: 'free' | 'vertical' | 'horizontal' // same, when a handle is dragged (default: drag)
  // A drawing made of separate parts: the points a drag of its body moves, from where it was grabbed (default: all)
  bodyPoints?: (
    size: PaneSize,
    px: PxPoint[],
    x: number,
    y: number,
    d: Drawing,
    env: Env
  ) => number[]
  draw: (
    ctx: CanvasRenderingContext2D,
    size: PaneSize,
    px: PxPoint[],
    d: Drawing,
    selected: boolean,
    env: Env
  ) => void
  distance: (size: PaneSize, px: PxPoint[], x: number, y: number, d: Drawing, env: Env) => number // pixels from the drawing
  bounds: (size: PaneSize, px: PxPoint[], d: Drawing, env: Env) => Bounds // used by the multi-select box and the ⚙
  handles: (size: PaneSize, px: PxPoint[], d: Drawing, env: Env) => PxPoint[] // one per point (or none)
  textBox?: (size: PaneSize, px: PxPoint[], d: Drawing, env: Env) => Bounds // where the text is typed (annotations)
  // Stamps: their handle sets a size in pixels (options) instead of moving a point
  resize?: (px: PxPoint[], x: number, y: number, d: Drawing) => DrawingOptions
  expand?: (px: PxPoint[], up: 1 | -1) => PxPoint[] // completes the clicked points into the full shape (text box width); up: -1 on an inverted axis
  onBar?: boolean // its times are those of bars (computed from the bar they hold)
  normalize?: (px: PxPoint[]) => PxPoint[] // keeps a shape consistent while its points are placed / dragged
  rotatable?: boolean // turns around its centre (options.rotation): set by rotatable() below
  rawBounds?: (size: PaneSize, px: PxPoint[], d: Drawing, env: Env) => Bounds // its box before the rotation
}

const HANDLE_OFFSET = 48 // where the handle of an infinite line is drawn

// ---------- Parallel channel ----------

// Points 0-1 = base line, point 2 = a point of the parallel line.
// Returns the parallel line, as a segment above/below the base line (same horizontal extent).
function channelParallel(px: PxPoint[]): [PxPoint, PxPoint] {
  const [p0, p1, p2] = px
  const dx = p1.x - p0.x
  const baseAtP2 = dx === 0 ? p0.y : p0.y + ((p1.y - p0.y) * (p2.x - p0.x)) / dx
  const off = p2.y - baseAtP2
  return [
    { x: p0.x, y: p0.y + off },
    { x: p1.x, y: p1.y + off }
  ]
}

// ---------- Text box ----------

let measureCtx: CanvasRenderingContext2D | null = null
function measurer(): CanvasRenderingContext2D {
  if (!measureCtx)
    measureCtx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D
  measureCtx.font = TEXT_FONT
  return measureCtx
}

// Points 0 and 1 = top-left and top-right corners: the width is resizable, the height follows the text
function textBox(px: PxPoint[], text: string): { box: Bounds; lines: string[]; lineH: number } {
  const left = px[0].x
  const top = px[0].y
  const width = Math.max(MIN_TEXT_WIDTH, px[1].x - px[0].x)
  const lines = wrapText(measurer(), text, width - 2 * TEXT_PAD_X)
  const lineH = TEXT_FONT_SIZE * TEXT_LINE
  return {
    box: {
      minX: left,
      minY: top,
      maxX: left + width,
      maxY: top + lines.length * lineH + 2 * TEXT_PAD_Y
    },
    lines,
    lineH
  }
}

// ---------- Arrow stamps ----------

function arrowKind(
  id: 'arrowUp' | 'arrowDown',
  icon: string,
  label: TextKey,
  s: 1 | -1, // 1: tip on top, body below (up arrow) ; -1: tip at the bottom, body above (down arrow)
  color: string
): KindDef {
  const k = (d: Drawing): number => (d.options?.size ?? ARROW_LEN) / ARROW_LEN // scale of this arrow
  const box = (px: PxPoint[], d: Drawing): Bounds => ({
    minX: px[0].x - ARROW_HEAD_W * k(d),
    maxX: px[0].x + ARROW_HEAD_W * k(d),
    minY: Math.min(px[0].y, px[0].y + ARROW_LEN * k(d) * s),
    maxY: Math.max(px[0].y, px[0].y + ARROW_LEN * k(d) * s)
  })
  return {
    id,
    icon,
    label,
    category: 'stamps',
    clicks: 1,
    minPoints: 1,
    settings: ['color'],
    anchor: 'xy',
    drag: 'free',
    defaultColor: color,
    draw: (ctx, _size, px, d) => {
      const { x, y } = px[0] // the tip is on the clicked price
      const m = k(d)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + ARROW_HEAD_W * m, y + ARROW_HEAD_H * m * s)
      ctx.lineTo(x + ARROW_SHAFT_W * m, y + ARROW_HEAD_H * m * s)
      ctx.lineTo(x + ARROW_SHAFT_W * m, y + ARROW_LEN * m * s)
      ctx.lineTo(x - ARROW_SHAFT_W * m, y + ARROW_LEN * m * s)
      ctx.lineTo(x - ARROW_SHAFT_W * m, y + ARROW_HEAD_H * m * s)
      ctx.lineTo(x - ARROW_HEAD_W * m, y + ARROW_HEAD_H * m * s)
      ctx.closePath()
      ctx.fillStyle = d.color
      ctx.fill()
    },
    distance: (_size, px, x, y, d) => rectDistance(box(px, d), x, y),
    bounds: (_size, px, d) => box(px, d),
    // the handle sits at the end of the shaft: dragging it sets the length
    handles: (_size, px, d) => [{ x: px[0].x, y: px[0].y + ARROW_LEN * k(d) * s }],
    resize: (px, _x, y) => ({ size: clampStamp(Math.abs(y - px[0].y)) })
  }
}

// ---------- Fibonacci retracement ----------

// Usual levels on, unusual ones off (the panel lets the user switch them)
const FIB_DEFAULTS: [number, boolean, string][] = [
  [0, true, '#787b86'],
  [0.236, true, '#f23645'],
  [0.382, true, '#ff9800'],
  [0.5, true, '#4caf50'],
  [0.618, true, '#089981'],
  [0.65, false, '#00bcd4'],
  [0.786, true, '#2962ff'],
  [0.886, false, '#9c27b0'],
  [1, true, '#787b86'],
  [1.13, false, '#e91e63'],
  [1.272, true, '#ff5252'],
  [1.618, true, '#2962ff'],
  [2.618, true, '#f23645']
]

// Trend-based extension: levels are multiples of the first swing, projected from the third point
const FIB_EXT_DEFAULTS: [number, boolean, string][] = [
  [0, true, '#787b86'],
  [0.236, false, '#f23645'],
  [0.382, false, '#ff9800'],
  [0.5, false, '#4caf50'],
  [0.618, true, '#089981'],
  [0.786, false, '#2962ff'],
  [1, true, '#787b86'],
  [1.272, false, '#00bcd4'],
  [1.414, false, '#9c27b0'],
  [1.618, true, '#2962ff'],
  [2, false, '#e91e63'],
  [2.618, true, '#f23645'],
  [3.618, false, '#ff9800'],
  [4.236, false, '#9c27b0']
]

// Fib channel: parallel lines at multiples of the channel width
const FIB_CHANNEL_DEFAULTS: [number, boolean, string][] = [
  [0, true, '#787b86'],
  [0.236, false, '#f23645'],
  [0.382, true, '#ff9800'],
  [0.5, true, '#4caf50'],
  [0.618, true, '#089981'],
  [0.786, false, '#2962ff'],
  [1, true, '#787b86'],
  [1.382, false, '#00bcd4'],
  [1.618, true, '#2962ff'],
  [2, false, '#e91e63'],
  [2.618, true, '#f23645'],
  [3.618, false, '#ff9800'],
  [4.236, false, '#9c27b0']
]

// Fib time zone: Fibonacci numbers of bars from the start
const FIB_ZONE_DEFAULTS: [number, boolean, string][] = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89].map(
  (v) => [v, true, '#2962ff']
)

// Trend-based fib time: ratios of the first bar distance, projected from the third point
const FIB_TIME_DEFAULTS: [number, boolean, string][] = [
  [0, true, '#787b86'],
  [0.382, true, '#ff9800'],
  [0.5, true, '#4caf50'],
  [0.618, true, '#089981'],
  [0.786, false, '#2962ff'],
  [1, true, '#787b86'],
  [1.272, false, '#00bcd4'],
  [1.618, true, '#2962ff'],
  [2, false, '#e91e63'],
  [2.618, true, '#f23645'],
  [3.618, false, '#ff9800'],
  [4.236, false, '#9c27b0']
]

export function defaultFibLevels(kind: DrawingKind = 'fib'): FibLevel[] {
  const src =
    kind === 'fibExt'
      ? FIB_EXT_DEFAULTS
      : kind === 'fibChannel'
        ? FIB_CHANNEL_DEFAULTS
        : kind === 'fibTimeZone'
          ? FIB_ZONE_DEFAULTS
          : kind === 'trendFibTime'
            ? FIB_TIME_DEFAULTS
            : FIB_DEFAULTS
  return src.map(([value, on, color]) => ({ value, on, color }))
}

export function fibLevelsOf(d: Drawing): FibLevel[] {
  const levels = d.options?.fibLevels ?? defaultFibLevels(d.kind)
  return [...levels].sort((a, b) => a.value - b.value)
}

// Which options of the fib tools each one really draws: its ⚙ panel offers only these
type FibOption = 'fibScale' | 'showPrices' | 'showTrend' | 'extendRight' | 'fillBands'
const FIB_OPTIONS: Partial<Record<DrawingKind, FibOption[]>> = {
  fib: ['fibScale', 'showPrices', 'showTrend', 'extendRight', 'fillBands'],
  fibExt: ['fibScale', 'showPrices', 'showTrend', 'extendRight', 'fillBands'],
  fibChannel: ['showTrend', 'extendRight', 'fillBands'],
  fibTimeZone: ['fillBands'],
  trendFibTime: ['showTrend', 'fillBands']
}
export const fibOptionsOf = (kind: DrawingKind): FibOption[] => FIB_OPTIONS[kind] ?? []

// Fib levels in log price: the chart's scale by default, or forced by the drawing's settings (prices must be > 0)
export function fibLog(d: Drawing, env: Pick<Env, 'logScale'>): boolean {
  const mode = d.options?.fibScale ?? 'auto'
  const log = mode === 'log' || (mode === 'auto' && env.logScale())
  return log && d.points.every((p) => p.price > 0)
}

// Price at `level` of the way from `from` to `to` (log: the same share of the move in percent terms)
export function fibPrice(from: number, to: number, level: number, log: boolean): number {
  return log
    ? Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * level)
    : from + (to - from) * level
}

// Visible levels with their price and pixel row. Level 0 sits on point 2, level 1 on point 1.
function fibRows(px: PxPoint[], d: Drawing, env: Env): (FibLevel & { price: number; y: number })[] {
  const pa = d.points[0].price
  const pb = d.points[1].price
  return fibLevelsOf(d)
    .filter((l) => l.on)
    .map((l) => {
      const price = fibPrice(pb, pa, l.value, fibLog(d, env))
      return { ...l, price, y: env.yAt(price) ?? px[1].y + (px[0].y - px[1].y) * l.value }
    })
}

function fibSpan(px: PxPoint[], size: PaneSize, d: Drawing): [number, number] {
  return [
    Math.min(px[0].x, px[1].x),
    d.options?.extendRight ? size.width : Math.max(px[0].x, px[1].x)
  ]
}

// The levels of a retracement or an extension: bands, lines with their label, and the dashed line of the points
function drawFibRows(
  ctx: CanvasRenderingContext2D,
  rows: (FibLevel & { price: number; y: number })[],
  [x0, x1]: [number, number],
  px: PxPoint[],
  d: Drawing
): void {
  const o = d.options ?? {}
  if (o.fillBands !== false)
    for (let i = 1; i < rows.length; i++) {
      ctx.fillStyle = withAlpha(rows[i].color, 0.08)
      const y = Math.min(rows[i - 1].y, rows[i].y)
      ctx.fillRect(x0, y, x1 - x0, Math.abs(rows[i].y - rows[i - 1].y))
    }
  ctx.font = LABEL_FONT
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  for (const l of rows) {
    ctx.strokeStyle = l.color
    segment(ctx, { x: x0, y: l.y }, { x: x1, y: l.y })
    ctx.fillStyle = l.color
    const label = o.showPrices === false ? `${l.value}` : `${l.value} (${fmtPrice(l.price)})`
    ctx.fillText(label, Math.max(x0, 0) + 4, l.y - 2)
  }
  if (o.showTrend === false) return
  ctx.save()
  ctx.strokeStyle = d.color
  ctx.lineWidth = 1
  ctx.setLineDash([4, 4])
  polyline(ctx, px)
  ctx.restore()
}

// ---------- Vertical fib lines (time zone, trend-based fib time) ----------

// Vertical lines at x positions with the level value on top; bands between them are lightly filled
function verticalFibLines(
  ctx: CanvasRenderingContext2D,
  size: PaneSize,
  d: Drawing,
  lines: { x: number; value: number; color: string }[]
): void {
  const o = d.options ?? {}
  const sorted = [...lines].sort((a, b) => a.x - b.x)
  if (o.fillBands !== false) {
    for (let i = 1; i < sorted.length; i += 2) {
      const x0 = sorted[i - 1].x
      const x1 = sorted[i].x
      if (x1 < 0 || x0 > size.width) continue
      ctx.fillStyle = withAlpha(sorted[i].color, 0.07)
      ctx.fillRect(x0, 0, x1 - x0, size.height)
    }
  }
  ctx.font = LABEL_FONT
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (const l of sorted) {
    if (l.x < -1 || l.x > size.width + 1) continue
    ctx.strokeStyle = l.color
    segment(ctx, { x: l.x, y: 0 }, { x: l.x, y: size.height })
    ctx.fillStyle = l.color
    ctx.fillText(`${l.value}`, l.x, 4)
  }
}

function zoneLines(px: PxPoint[], d: Drawing): { x: number; value: number; color: string }[] {
  const unit = px[1].x - px[0].x
  return fibLevelsOf(d)
    .filter((l) => l.on)
    .map((l) => ({ x: px[0].x + l.value * unit, value: l.value, color: l.color }))
}

function trendTimeLines(px: PxPoint[], d: Drawing): { x: number; value: number; color: string }[] {
  const span = px[1].x - px[0].x
  return fibLevelsOf(d)
    .filter((l) => l.on)
    .map((l) => ({ x: px[2].x + l.value * span, value: l.value, color: l.color }))
}

function xDistance(lines: { x: number }[], x: number): number {
  let best = Infinity
  for (const l of lines) best = Math.min(best, Math.abs(x - l.x))
  return best
}

function xBounds(size: PaneSize, xs: number[]): Bounds {
  return { minX: Math.min(...xs), minY: 0, maxX: Math.max(...xs), maxY: size.height }
}

// ---------- Fib spiral ----------

const PHI = 1.618033988749895
const SPIRAL_TURNS = 3

// Golden spiral: centre = point 1, passes through point 2; the radius grows by PHI every quarter turn
function spiralPoints(px: PxPoint[]): PxPoint[] {
  const [c, p] = px
  const r0 = Math.hypot(p.x - c.x, p.y - c.y)
  if (r0 < 1) return [c, p]
  const a0 = Math.atan2(p.y - c.y, p.x - c.x)
  const out: PxPoint[] = []
  const steps = SPIRAL_TURNS * 48
  for (let i = 0; i <= steps; i++) {
    const turn = -SPIRAL_TURNS + (SPIRAL_TURNS * i) / steps // from the centre outwards, ending on point 2
    const angle = a0 + turn * Math.PI * 2
    const r = r0 * Math.pow(PHI, turn * 4)
    out.push({ x: c.x + r * Math.cos(angle), y: c.y + r * Math.sin(angle) })
  }
  return out
}

// ---------- ABCD, triangle, Elliott correction ----------

// Intersection of the lines (a1 a2) and (b1 b2), or null when they are parallel
function intersect(a1: PxPoint, a2: PxPoint, b1: PxPoint, b2: PxPoint): PxPoint | null {
  const d1x = a2.x - a1.x
  const d1y = a2.y - a1.y
  const d2x = b2.x - b1.x
  const d2y = b2.y - b1.y
  const den = d1x * d2y - d1y * d2x
  if (Math.abs(den) < 1e-9) return null
  const t = ((b1.x - a1.x) * d2y - (b1.y - a1.y) * d2x) / den
  return { x: a1.x + t * d1x, y: a1.y + t * d1y }
}

// The two lines of a triangle pattern (A-C and B-D) run to where they meet, or to the right edge when they do not converge ahead
function triangleLines(size: PaneSize, px: PxPoint[]): [PxPoint, PxPoint][] {
  const [A, B, C, D] = px
  const hit = intersect(A, C, B, D)
  const xEnd = Math.max(C.x, D.x)
  if (hit && hit.x > xEnd && hit.x < size.width * 4 && Math.abs(hit.y) < size.height * 8)
    return [
      [A, hit],
      [B, hit]
    ]
  const at = (p: PxPoint, q: PxPoint, x: number): PxPoint => ({
    x,
    y: q.x === p.x ? q.y : p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x)
  })
  const xr = Math.max(size.width, xEnd)
  return [
    [A, at(A, C, xr)],
    [B, at(B, D, xr)]
  ]
}

// ---------- Chart patterns (XABCD, head & shoulders, Elliott) ----------

// Bullish patterns use the drawing color, bearish ones the "down" color (like TradingView)
function patternColor(d: Drawing, bullish: boolean): string {
  return bullish ? d.color : (d.options?.downColor ?? DEFAULT_DOWN_COLOR)
}

const ratioOf = (n: number, dd: number): number | null => (dd === 0 ? null : Math.abs(n / dd))

// Ratio in a small box at the middle of a line (0.618, 1.272...)
function ratioLabel(
  ctx: CanvasRenderingContext2D,
  a: PxPoint,
  b: PxPoint,
  ratio: number | null,
  color: string
): void {
  if (ratio === null) return
  const m = mid(a, b)
  const text = ratio.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
  ctx.font = LABEL_FONT
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const w = ctx.measureText(text).width + 8
  ctx.fillStyle = color
  ctx.fillRect(m.x - w / 2, m.y - 8, w, 16)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(text, m.x, m.y)
}

// Neckline of a head & shoulders: through the two troughs (points 2 and 4), extended on both sides
function neckline(px: PxPoint[]): [PxPoint, PxPoint] {
  const a = px[2]
  const b = px[4]
  const xl = Math.min(px[0].x, a.x)
  const xr = Math.max(px[6].x, b.x)
  const dx = b.x - a.x
  const at = (x: number): number => (dx === 0 ? a.y : a.y + ((b.y - a.y) * (x - a.x)) / dx)
  return [
    { x: xl, y: at(xl) },
    { x: xr, y: at(xr) }
  ]
}

// ---------- Harmonic patterns (Gartley, Bat, Butterfly, Crab, Shark, Cypher) ----------

// The ratios come from the one table of src/shared/autodraw/harmonics.ts (also read by Auto Harmonics). A tool
// draws one pattern; its second completion (options.harmAlt) also names the variant drawn with the same shape,
// from the leg that tells them apart: Alt Bat when XB is 0.382, Deep Crab when XB is 0.886 (within 5 %), Deep
// Butterfly when BD is 1.318 or 2.2. The drawing is then graded against that pattern only.
type HarmonicTool =
  'harmGartley' | 'harmBat' | 'harmButterfly' | 'harmCrab' | 'harmShark' | 'cypher'
interface HarmonicToolDef {
  main: HarmonicId
  alt?: HarmonicId
  isAlt?: (r: HarmonicRatios) => boolean
}
export const HARMONIC_TOOLS: Record<HarmonicTool, HarmonicToolDef> = {
  harmGartley: { main: 'gartley' },
  harmBat: { main: 'bat', alt: 'altBat', isAlt: (r) => inRatio(r.ab, 0.382, DEFAULT_TOLERANCE) },
  harmButterfly: {
    main: 'butterfly',
    alt: 'deepButterfly',
    isAlt: (r) => inRatio(r.cd, or(1.318, 2.2), DEFAULT_TOLERANCE)
  },
  harmCrab: {
    main: 'crab',
    alt: 'deepCrab',
    isAlt: (r) => inRatio(r.ab, 0.886, DEFAULT_TOLERANCE)
  },
  harmShark: { main: 'shark' },
  cypher: { main: 'cypher' } // id kept from the old Chart patterns tool (saved drawings)
}
export const harmonicAltName = (kind: DrawingKind): string | null => {
  const alt = (HARMONIC_TOOLS as Partial<Record<DrawingKind, { alt?: HarmonicId }>>)[kind]?.alt
  return alt ? harmonicSpec(alt).name : null
}
const HARM_TOL = DEFAULT_TOLERANCE // a single ratio within 5 %, a range widened by 5 %
const HARM_OK = '#22ab94'
const HARM_BAD = '#f23645'
const HARM_PERFECT = '#f5a400' // a pattern that fits the perfect ratios
const HARM_NOTE = '#9598a1' // the price scales after the name

// The scales an X-A-B-C-D drawing is measured in (options.harmScale, default both: log, then linear). Log needs
// positive prices.
function harmonicLogs(d: Drawing, env: Env): boolean[] {
  const canLog = d.points.every((p) => p.price > 0)
  const scale = d.options?.harmScale ?? 'both'
  const logs =
    scale === 'both' ? [true, false] : scale === 'auto' ? [env.logScale()] : [scale === 'log']
  const ok = logs.filter((l) => !l || canLog)
  return ok.length > 0 ? ok : [false]
}

// The pattern of a drawing in each of its scales, the better grade first (perfect, fair, none; log first on a tie)
const TIER_ORDER = (t: HarmonicTier | null): number => (t === 'perfect' ? 0 : t === 'fair' ? 1 : 2)
function harmonicFit(
  d: Drawing,
  env: Env,
  specOf: (r: HarmonicRatios) => HarmonicSpec
): { r: HarmonicRatios; spec: HarmonicSpec; tier: HarmonicTier | null } {
  const prices = d.points.map((p) => p.price)
  return harmonicLogs(d, env)
    .map((log) => {
      const r = legRatios(prices, log)
      const spec = specOf(r)
      return { r, spec, tier: harmonicTier(r, spec, HARM_TOL) }
    })
    .reduce((best, f) => (TIER_ORDER(f.tier) < TIER_ORDER(best.tier) ? f : best))
}

// Auto-detect: the pattern is identified from the three legs that tell them apart, XB, then BD, then XD (XC for
// Shark and Cypher), each within its fair range; among the patterns that pass, the best grade (AC included) and
// then the closest to the perfect ratios wins. When none passes, the closest one is shown as failed.
const gap = (v: number | null, r: Ratio): number =>
  v === null
    ? Infinity
    : ratioRanges(r, 0).reduce(
        (m, [lo, hi]) => Math.min(m, v < lo ? lo / v - 1 : v > hi ? v / hi - 1 : 0),
        Infinity
      )
const TIER_RANK = { perfect: 0, fair: 1 } as const
export function detectHarmonic(r: HarmonicRatios): HarmonicSpec {
  const ranked = HARMONIC_TABLE.map((spec) => {
    const last = spec.dOfXc ? r.xc : r.xd
    const legs = [
      [r.ab, spec.fair.ab],
      [r.cd, spec.fair.cd],
      [last, spec.fair.xd]
    ] as const
    const tier = harmonicTier(r, spec, HARM_TOL)
    return {
      spec,
      legsFit: legs.every(([v, q]) => inRatio(v, q, HARM_TOL)),
      rank: tier === null ? 2 : TIER_RANK[tier],
      score: gap(r.ab, spec.perfect.ab) + gap(r.cd, spec.perfect.cd) + gap(last, spec.perfect.xd)
    }
  })
  const pool = ranked.some((c) => c.legsFit) ? ranked.filter((c) => c.legsFit) : ranked
  return [...pool].sort((a, b) => a.rank - b.rank || a.score - b.score)[0].spec
}

function harmonicKind(id: HarmonicTool | 'harmAuto', label: TextKey): KindDef {
  const tool = id === 'harmAuto' ? null : HARMONIC_TOOLS[id]
  const main = tool ? harmonicSpec(tool.main) : null
  const alt = tool?.alt ? harmonicSpec(tool.alt) : null
  // the pattern checked: auto-detect identifies it; a fixed tool checks its variant when the telltale leg says
  // so (second completion, on by default: harmAlt false turns it off), else its main pattern
  const specOf =
    (d: Drawing) =>
    (r: HarmonicRatios): HarmonicSpec =>
      !tool || !main
        ? detectHarmonic(r)
        : alt && d.options?.harmAlt !== false && tool.isAlt?.(r) === true
          ? alt
          : main
  return {
    id,
    icon: id === 'cypher' ? TOOL_ICONS.cypher : HARMONIC_ICONS[id],
    label,
    category: 'patterns',
    clicks: 5,
    minPoints: 5,
    defaultColor: '#2962ff',
    settings: ['color', 'width', 'style', 'down', 'harmonic'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d, selected, env) => {
      const [X, A, B, C, D] = px
      const p = d.points
      const col = patternColor(d, p[1].price >= p[0].price) // first leg up = bullish
      const { r, spec, tier } = harmonicFit(d, env, specOf(d))
      const perfect = tier === 'perfect'
      const valid = tier !== null
      const q = spec.fair
      const last = spec.dOfXc ? r.xc : r.xd
      const ok = {
        ab: inRatio(r.ab, q.ab, HARM_TOL),
        bc: inRatio(r.bc, q.bc, HARM_TOL),
        cd: inRatio(r.cd, q.cd, HARM_TOL),
        d: inRatio(last, q.xd, HARM_TOL)
      }
      const good = perfect ? HARM_PERFECT : HARM_OK
      const fill = valid ? good : HARM_BAD
      fillPolygon(ctx, [X, A, B], fill, perfect ? 0.22 : 0.14)
      fillPolygon(ctx, [B, C, D], fill, perfect ? 0.22 : 0.14)
      ctx.strokeStyle = col
      polyline(ctx, px)
      dashedLine(ctx, X, B, col)
      dashedLine(ctx, A, C, col)
      dashedLine(ctx, B, D, col)
      if (spec.dOfXc) dashedLine(ctx, X, C, col)
      dashedLine(ctx, spec.dOfXc ? C : X, D, col)
      ratioLabel(ctx, X, B, r.ab, ok.ab ? good : HARM_BAD)
      ratioLabel(ctx, A, C, r.bc, ok.bc ? good : HARM_BAD)
      ratioLabel(ctx, B, D, r.cd, ok.cd ? good : HARM_BAD)
      ratioLabel(ctx, spec.dOfXc ? C : X, D, last, ok.d ? good : HARM_BAD)
      labelPoints(ctx, px, ['X', 'A', 'B', 'C', 'D'], col)
      // Profit targets, dotted and without text: minor at 0.382 and 0.618 of A -> D, full at 0.786 (thicker)
      if (d.options?.harmTarget !== false) {
        const reach = Math.max(60, Math.abs(D.x - C.x))
        ctx.save()
        ctx.strokeStyle = col
        ctx.setLineDash([2, 3])
        for (const t of adTargets(p[1].price, p[4].price)) {
          const y = env.yAt(t.price)
          if (y === null) continue
          ctx.lineWidth = t.full ? 2 : 1
          segment(ctx, { x: D.x, y }, { x: D.x + reach, y })
        }
        ctx.restore()
      }
      // Name of the pattern under the middle of B-D, and the expected ratios when selected
      const m = mid(B, D)
      ctx.font = PATTERN_FONT
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.fillStyle = valid ? good : HARM_BAD
      const title = perfect ? `★ ${spec.name} (perfect)` : `${spec.name} ${valid ? '✓' : '✗'}`
      // then, in grey, the price scales the pattern holds in (both always checked, whatever its scale setting)
      const note = valid
        ? ` ${scaleNote(
            completedScales(
              p.map((q) => q.price),
              spec,
              HARM_TOL
            )
          )}`
        : ''
      const titleW = ctx.measureText(title).width
      const noteW = note ? ctx.measureText(note).width : 0
      const nameY = Math.max(B.y, D.y) + 22
      ctx.textAlign = 'left'
      ctx.fillText(title, m.x - (titleW + noteW) / 2, nameY)
      if (note) {
        ctx.fillStyle = HARM_NOTE
        ctx.fillText(note, m.x - (titleW + noteW) / 2 + titleW, nameY)
      }
      ctx.textAlign = 'center'
      if (selected) {
        const xd = spec.dOfXc ? 'XC' : 'XD'
        const line = (t: string, set: RatioSet): string =>
          `${t}: XB ${ratioText(set.ab)}; AC ${ratioText(set.bc)}; BD ${ratioText(set.cd)}; ${xd} ${ratioText(set.xd)}`
        ctx.font = LABEL_FONT
        ctx.fillStyle = col
        ctx.fillText(line('Perfect', spec.perfect), m.x, Math.max(B.y, D.y) + 40)
        ctx.fillText(line('Fair', spec.fair), m.x, Math.max(B.y, D.y) + 54)
      }
    },
    distance: (_size, px, x, y) => polylineDistance(px, x, y),
    bounds: (_size, px) =>
      boundsOf(
        px.length === 5
          ? [...px, { x: px[4].x + Math.max(60, Math.abs(px[4].x - px[3].x)), y: px[4].y }]
          : px
      ),
    handles: (_size, px) => px
  }
}

// ---------- Tools computed from the candles (positions, bars pattern, anchored VWAP, volume profile) ----------

function fmtPct(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`
}

function fmtAmount(v: number): string {
  return Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtMoney(v: number): string {
  return `${v < 0 ? '-' : '+'}${fmtAmount(v)}`
}

function fmtQty(q: number): string {
  return q >= 100 ? q.toFixed(2) : q >= 1 ? q.toFixed(4) : q.toFixed(6)
}

// Lines of text centered on a point
function textLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  cx: number,
  cy: number,
  color: string
): void {
  ctx.font = PATTERN_FONT
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  lines.forEach((l, i) => ctx.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * 15))
}

// Lines of white text in a colored box centered on a point
function labelBox(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  cx: number,
  cy: number,
  bg: string
): void {
  ctx.font = MEASURE_FONT
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 12
  const h = lines.length * 15 + 6
  ctx.fillStyle = bg
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  lines.forEach((l, i) => ctx.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * 15))
}

// Bars between two times, as indexes of the loaded candles
function candleRange(env: Env, t0: number, t1: number): { i0: number; i1: number } | null {
  const a = env.barOf(t0)
  const b = env.barOf(t1)
  return a === null || b === null ? null : { i0: Math.min(a, b), i1: Math.max(a, b) }
}

// Long / short position: point 0 = entry (left), point 1 = target and point 2 = stop (both on the right edge)
function positionKind(id: 'long' | 'short', icon: string, label: TextKey): KindDef {
  const dir = id === 'long' ? 1 : -1
  const box = (px: PxPoint[]): Bounds => ({
    minX: px[0].x,
    maxX: Math.max(px[1].x, px[2].x),
    minY: Math.min(px[0].y, px[1].y, px[2].y),
    maxY: Math.max(px[0].y, px[1].y, px[2].y)
  })
  return {
    id,
    icon,
    label,
    category: 'position',
    clicks: 1,
    minPoints: 3,
    defaultColor: '#089981', // profit; the stop uses the "down" color
    settings: ['color', 'width', 'down', 'position'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const [e, tg, st] = px
      const o = d.options ?? {}
      const left = e.x
      const right = Math.max(tg.x, st.x)
      const profitCol = d.color
      const lossCol = o.downColor ?? DEFAULT_DOWN_COLOR
      ctx.fillStyle = withAlpha(profitCol, 0.2)
      ctx.fillRect(left, Math.min(e.y, tg.y), right - left, Math.abs(tg.y - e.y))
      ctx.fillStyle = withAlpha(lossCol, 0.2)
      ctx.fillRect(left, Math.min(e.y, st.y), right - left, Math.abs(st.y - e.y))
      ctx.strokeStyle = profitCol
      segment(ctx, { x: left, y: tg.y }, { x: right, y: tg.y })
      ctx.strokeStyle = lossCol
      segment(ctx, { x: left, y: st.y }, { x: right, y: st.y })
      ctx.strokeStyle = '#787b86'
      segment(ctx, { x: left, y: e.y }, { x: right, y: e.y })

      const entry = d.points[0].price
      const target = d.points[1].price
      const stop = d.points[2].price
      const risk = dir * (entry - stop)
      const reward = dir * (target - entry)
      const rr = risk > 0 && reward > 0 ? reward / risk : null // none with a target or a stop on the wrong side
      const pct = (p: number): number => (entry !== 0 ? ((dir * (p - entry)) / entry) * 100 : 0)
      const tLines = [`Target ${fmtPrice(target)} (${fmtPct(pct(target))})`]
      const sLines = [`Stop ${fmtPrice(stop)} (${fmtPct(pct(stop))})`]
      const eLines = [`R:R ${rr === null ? '-' : rr.toFixed(2)}`]
      if (o.account && o.riskPct && risk > 0) {
        // Position size from the risk: quantity = (account x risk%) / distance to the stop
        const qty = (o.account * o.riskPct) / 100 / risk
        tLines.push(fmtMoney(reward * qty))
        sLines.push(fmtMoney(-risk * qty))
        eLines.push(`Qty ${fmtQty(qty)}`, `Size ${fmtAmount(qty * entry)}`)
      }
      const cx = (left + right) / 2
      textLines(ctx, tLines, cx, (e.y + tg.y) / 2, profitCol)
      textLines(ctx, sLines, cx, (e.y + st.y) / 2, lossCol)
      labelBox(ctx, eLines, cx, e.y, '#787b86')
    },
    distance: (_size, px, x, y) => rectDistance(box(px), x, y),
    bounds: (_size, px) => box(px),
    handles: (_size, px) => px,
    // One click gives a default target and stop
    expand: (px, up) => [
      px[0],
      { x: px[0].x + 160, y: px[0].y - 70 * dir * up },
      { x: px[0].x + 160, y: px[0].y + 35 * dir * up }
    ],
    // Target and stop share the right edge, and the box keeps a minimum width
    normalize: (px) => {
      const x1 = Math.max(px[0].x + 40, px[1].x)
      return [px[0], { x: x1, y: px[1].y }, { x: x1, y: px[2].y }]
    }
  }
}

// Bars pattern: bars of a source range (points 0-1) copied at a destination (point 2)
interface PatternLayout {
  bars: { o: number; h: number; l: number; c: number }[]
  first: number // bar position of the first copied bar
  step: number // pixels between bars
  src: Bounds
  dst: Bounds
  xs: number // horizontal stretch of the copy (1 = same bar spacing as the chart)
  topHandle: PxPoint // handle that resizes the copy (vertically; in both ways for the stretchable tool)
}

function patternLayout(d: Drawing, env: Env, stretch = false): PatternLayout | null {
  const c = env.candles()
  const r = candleRange(env, d.points[0].time, d.points[1].time)
  const first = env.logicalOf(d.points[2].time)
  if (!r || first === null || c.length === 0) return null
  const base = c[r.i0].close
  if (!base) return null
  const flip = d.options?.flipped === true
  const anchor = d.points[2].price
  const src = c.slice(r.i0, r.i1 + 1)
  const ratio = (v: number): number => (flip ? 2 - v / base : v / base)
  // The 4th point (a handle at the top of the copy) sets its vertical scale; without it the scale is 1
  // (relative to the anchor price, so that moving the whole drawing keeps the scale)
  const rawRel = Math.max(...src.map((b) => Math.max(ratio(b.high), ratio(b.low)))) - 1
  let scale = 1
  const p3 = d.points[3]
  if (p3 && anchor > 0 && Math.abs(rawRel) > 1e-9) {
    const k = (p3.price / anchor - 1) / rawRel
    scale = k > 0.02 ? Math.min(k, 30) : 0.02
  }
  const map = (v: number): number => anchor * (1 + (ratio(v) - 1) * scale) // percentage-preserving
  const bars = src.map((b) => {
    const h = map(b.high)
    const l = map(b.low)
    return { o: map(b.open), c: map(b.close), h: Math.max(h, l), l: Math.min(h, l) }
  })
  const n = bars.length
  // The stretchable tool: the time of the 4th point sets where the last copied bar lands (the copy is stretched or squeezed)
  let xs = 1
  if (stretch && p3 && n > 1) {
    const last = env.logicalOf(p3.time)
    if (last !== null) xs = Math.min(30, Math.max(0.05, (last - first) / (n - 1)))
  }
  const xa = env.xOfIndex(first)
  const xb = env.xOfIndex(first + 1)
  const baseStep = xa !== null && xb !== null && xb - xa > 0 ? xb - xa : 8
  const step = baseStep * xs
  const sx0 = env.xOfIndex(r.i0)
  const sx1 = env.xOfIndex(r.i1)
  const dx1 = env.xOfIndex(first + (n - 1) * xs)
  const sTop = env.yAt(Math.max(...src.map((b) => b.high)))
  const sBot = env.yAt(Math.min(...src.map((b) => b.low)))
  const dTop = env.yAt(Math.max(...bars.map((b) => b.h)))
  const dBot = env.yAt(Math.min(...bars.map((b) => b.l)))
  const yHandle = env.yAt(anchor * (1 + rawRel * scale))
  if (
    yHandle === null ||
    xa === null ||
    sx0 === null ||
    sx1 === null ||
    dx1 === null ||
    sTop === null ||
    sBot === null ||
    dTop === null ||
    dBot === null
  ) {
    return null
  }
  const h2 = step / 2
  const srcH = baseStep / 2
  return {
    bars,
    first,
    step,
    xs,
    src: {
      minX: sx0 - srcH,
      maxX: sx1 + srcH,
      minY: Math.min(sTop, sBot),
      maxY: Math.max(sTop, sBot)
    },
    dst: { minX: xa - h2, maxX: dx1 + h2, minY: Math.min(dTop, dBot), maxY: Math.max(dTop, dBot) },
    topHandle: { x: stretch ? dx1 : dx1 + h2, y: yHandle }
  }
}

// Anchored VWAP: cumulative from the anchor bar to the last bar (equal weights when there is no volume at all)
interface VwapRow {
  k: number
  vwap: number
  sd: number
}

// Older than the loaded bars: what is computed from it starts late, and says so
const notLoaded = (time: number, env: Env): boolean => time < (env.candles()[0]?.time ?? 0)

const vwapRows = (d: Drawing, env: Env): VwapRow[] =>
  memoOnCandles(env.candles(), `vwap|${d.points[0].time}`, () => computeVwap(d, env))
function computeVwap(d: Drawing, env: Env): VwapRow[] {
  const c = env.candles()
  const i0 = env.barOf(d.points[0].time)
  if (i0 === null) return []
  let anyVolume = false
  for (let k = i0; k < c.length; k++) {
    if (c[k].volume > 0) {
      anyVolume = true
      break
    }
  }
  const rows: VwapRow[] = []
  let sv = 0
  let spv = 0
  let spv2 = 0
  for (let k = i0; k < c.length; k++) {
    const tp = (c[k].high + c[k].low + c[k].close) / 3
    const w = anyVolume ? c[k].volume : 1
    sv += w
    spv += w * tp
    spv2 += w * tp * tp
    if (sv <= 0) continue
    const vwap = spv / sv
    rows.push({ k, vwap, sd: Math.sqrt(Math.max(0, spv2 / sv - vwap * vwap)) })
  }
  return rows
}

// The part on screen: the anchor may be thousands of bars back, and this runs at every mouse move
function vwapLine(rows: VwapRow[], env: Env, mult: number): PxPoint[] {
  const view = env.visible()
  if (rows.length === 0 || !view) return []
  const k0 = rows[0].k
  return rows
    .slice(Math.max(0, Math.floor(view.from) - 1 - k0), Math.max(0, Math.ceil(view.to) + 2 - k0))
    .flatMap((r) => {
      const x = env.xOfIndex(r.k)
      const y = env.yAt(r.vwap + mult * r.sd)
      return x !== null && y !== null ? [{ x, y }] : []
    })
}
function vwapStart(rows: VwapRow[], env: Env): PxPoint | null {
  const x = rows.length > 0 ? env.xOfIndex(rows[0].k) : null
  const y = rows.length > 0 ? env.yAt(rows[0].vwap) : null
  return x !== null && y !== null ? { x, y } : null
}

// Fixed range volume profile: volume of the bars of the range spread over price rows
interface Profile {
  lo: number
  hi: number
  step: number
  rows: { up: number; down: number }[]
  poc: number // row with the most volume
  vaLo: number // value area (70% of the volume) rows
  vaHi: number
  maxTotal: number
}

function volumeProfile(d: Drawing, env: Env): Profile | null {
  const c = env.candles()
  return memoOnCandles(
    c,
    `vp|${d.points[0].time}|${d.points[1].time}|${d.options?.rows ?? 24}`,
    () => computeProfile(d, env, c)
  )
}

function computeProfile(d: Drawing, env: Env, c: Candle[]): Profile | null {
  const r = candleRange(env, d.points[0].time, d.points[1].time)
  if (!r) return null
  const n = d.options?.rows ?? 24
  let lo = Infinity
  let hi = -Infinity
  for (let k = r.i0; k <= r.i1; k++) {
    lo = Math.min(lo, c[k].low)
    hi = Math.max(hi, c[k].high)
  }
  if (!(hi > lo)) return null
  const step = (hi - lo) / n
  const rows = Array.from({ length: n }, () => ({ up: 0, down: 0 }))
  for (let k = r.i0; k <= r.i1; k++) {
    const b = c[k]
    if (!(b.volume > 0)) continue
    const a = Math.min(n - 1, Math.max(0, Math.floor((b.low - lo) / step)))
    const z = Math.min(n - 1, Math.max(a, Math.floor((b.high - lo) / step)))
    const share = b.volume / (z - a + 1)
    for (let i = a; i <= z; i++) {
      if (b.close >= b.open) rows[i].up += share
      else rows[i].down += share
    }
  }
  const tot = (i: number): number => rows[i].up + rows[i].down
  let total = 0
  let poc = 0
  for (let i = 0; i < n; i++) {
    total += tot(i)
    if (tot(i) > tot(poc)) poc = i
  }
  let a = poc
  let z = poc
  let sum = tot(poc)
  while (sum < total * 0.7 && (a > 0 || z < n - 1)) {
    const below = a > 0 ? tot(a - 1) : -1
    const above = z < n - 1 ? tot(z + 1) : -1
    if (above >= below) {
      z++
      sum += tot(z)
    } else {
      a--
      sum += tot(a)
    }
  }
  return { lo, hi, step, rows, poc, vaLo: a, vaHi: z, maxTotal: tot(poc) }
}

// The frame of a volume profile (the whole price range of its bars)
function profileFrame(px: PxPoint[], d: Drawing, env: Env): Bounds {
  const p = volumeProfile(d, env)
  const top = p ? env.yAt(p.hi) : null
  const bottom = p ? env.yAt(p.lo) : null
  const xl = Math.min(px[0].x, px[1].x)
  const xr = Math.max(px[0].x, px[1].x)
  if (top === null || bottom === null) return boundsOf(px)
  return { minX: xl, maxX: xr, minY: Math.min(top, bottom), maxY: Math.max(top, bottom) }
}

// ---------- Shapes ----------

function insidePolygon(pts: PxPoint[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]
    const b = pts[j]
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

// Distance to a closed polygon (0 inside: the fill can be clicked)
function polygonDistance(pts: PxPoint[], x: number, y: number): number {
  if (pts.length >= 3 && insidePolygon(pts, x, y)) return 0
  return polylineDistance([...pts, pts[0]], x, y)
}

// Filled (light) and outlined closed shape
function fillStrokePolygon(ctx: CanvasRenderingContext2D, pts: PxPoint[], d: Drawing): void {
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
  ctx.fillStyle = withAlpha(d.color, 0.15)
  ctx.fill()
  ctx.stroke()
}

// Rotated rectangle: points 0-1 = one side, point 2 = the middle of the opposite side
function rotRectCorners(px: PxPoint[]): PxPoint[] {
  const [p0, p1, p2] = px
  const dx = p1.x - p0.x
  const dy = p1.y - p0.y
  const len = Math.hypot(dx, dy)
  if (len === 0) return [p0, p1, p1, p0]
  const nx = -dy / len
  const ny = dx / len
  const w = (p2.x - p0.x) * nx + (p2.y - p0.y) * ny // signed distance of point 2 from the first side
  return [p0, p1, { x: p1.x + nx * w, y: p1.y + ny * w }, { x: p0.x + nx * w, y: p0.y + ny * w }]
}

// Circle through three points (null when they are aligned)
function circleThrough(
  a: PxPoint,
  b: PxPoint,
  c: PxPoint
): { cx: number; cy: number; r: number } | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y))
  if (Math.abs(d) < 1e-6) return null
  const a2 = a.x * a.x + a.y * a.y
  const b2 = b.x * b.x + b.y * b.y
  const c2 = c.x * c.x + c.y * c.y
  const cx = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d
  const cy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d
  return { cx, cy, r: Math.hypot(a.x - cx, a.y - cy) }
}

// Arc from point 0 to point 1 passing through point 2, as a list of pixels
function arcPoints(px: PxPoint[]): PxPoint[] {
  const [a, b, m] = px
  const c = circleThrough(a, b, m)
  if (!c) return [a, m, b]
  const TWO = Math.PI * 2
  const angle = (p: PxPoint): number => Math.atan2(p.y - c.cy, p.x - c.cx)
  const mod = (v: number): number => ((v % TWO) + TWO) % TWO
  const a0 = angle(a)
  const d1 = mod(angle(b) - a0)
  const dm = mod(angle(m) - a0)
  const sweep = dm < d1 ? d1 : d1 - TWO // the way round that goes through point 2
  const n = Math.max(12, Math.min(360, Math.ceil((Math.abs(sweep) * c.r) / 4)))
  const out: PxPoint[] = []
  for (let i = 0; i <= n; i++) {
    const t = a0 + (sweep * i) / n
    out.push({ x: c.cx + c.r * Math.cos(t), y: c.cy + c.r * Math.sin(t) })
  }
  return out
}

// Curve from point 0 to point 1 passing through point 2 (quadratic Bezier)
function curvePoints(px: PxPoint[]): PxPoint[] {
  const [a, b, m] = px
  const cx = 2 * m.x - (a.x + b.x) / 2
  const cy = 2 * m.y - (a.y + b.y) / 2
  const out: PxPoint[] = []
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const u = 1 - t
    out.push({
      x: u * u * a.x + 2 * u * t * cx + t * t * b.x,
      y: u * u * a.y + 2 * u * t * cy + t * t * b.y
    })
  }
  return out
}

// Arrow marker: a filled arrow from point 0 (tail) to point 1 (tip); head and body grow with its length
function arrowMarkerPolygon(px: PxPoint[]): PxPoint[] {
  const [a, b] = px
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len < 1) return [a, b, b]
  const ux = dx / len
  const uy = dy / len
  const nx = -uy
  const ny = ux
  const headL = Math.min(len * 0.5, 10 + len * 0.3)
  const headW = headL * 0.75 // half width of the head
  const shaft = headW * 0.35 // half width of the body next to the head
  const tail = Math.max(0.5, shaft * 0.3) // the body narrows towards the tail
  const bx = b.x - ux * headL
  const by = b.y - uy * headL
  const at = (px0: number, py0: number, k: number): PxPoint => ({
    x: px0 + nx * k,
    y: py0 + ny * k
  })
  return [
    at(a.x, a.y, tail),
    at(bx, by, shaft),
    at(bx, by, headW),
    b,
    at(bx, by, -headW),
    at(bx, by, -shaft),
    at(a.x, a.y, -tail)
  ]
}

// ---------- Fibonacci extension and channel ----------

// Extension: level 0 sits on point 3 (C), level 1 is one more swing A->B further
function fibExtRows(
  px: PxPoint[],
  d: Drawing,
  env: Env
): (FibLevel & { price: number; y: number })[] {
  const [a, b, c] = d.points.map((p) => p.price)
  const log = fibLog(d, env)
  return fibLevelsOf(d)
    .filter((l) => l.on)
    .map((l) => {
      const price = log ? c * Math.pow(b / a, l.value) : c + (b - a) * l.value
      return { ...l, price, y: env.yAt(price) ?? px[2].y + (px[1].y - px[0].y) * l.value }
    })
}

function fibExtSpan(px: PxPoint[], size: PaneSize, d: Drawing): [number, number] {
  const xs = px.map((p) => p.x)
  return [Math.min(...xs), d.options?.extendRight ? size.width : Math.max(...xs)]
}

// Fib channel: points 0-1 = base line (level 0), point 2 = the line of level 1 (middle of it, see normalize)
interface FibChannelLine {
  value: number
  color: string
  a: PxPoint
  b: PxPoint
}

function fibChannelLines(px: PxPoint[], size: PaneSize, d: Drawing): FibChannelLine[] {
  const [p0, p1, p2] = px
  const dx = p1.x - p0.x
  const slope = dx === 0 ? 0 : (p1.y - p0.y) / dx
  const off = p2.y - (p0.y + slope * (p2.x - p0.x))
  const x1 = d.options?.extendRight ? Math.max(size.width, p1.x) : p1.x
  return fibLevelsOf(d)
    .filter((l) => l.on)
    .map((l) => {
      const y0 = p0.y + off * l.value
      return {
        value: l.value,
        color: l.color,
        a: { x: p0.x, y: y0 },
        b: { x: x1, y: y0 + slope * (x1 - p0.x) }
      }
    })
}

// ---------- Three drives ----------

const DRIVES_LABELS = ['', '1', 'A', '2', 'B', '3', '']

// Bars pattern: the copy keeps the chart's bar spacing; the stretchable one also lets the right-hand handle change it
function barsPatternKind(stretch: boolean): KindDef {
  return {
    id: stretch ? 'barsPatternXY' : 'barsPattern',
    icon: stretch ? '▧' : '▦',
    label: stretch ? 'kindBarsPatternXY' : 'kindBarsPattern',
    category: 'analysis',
    clicks: 3,
    minPoints: 3,
    defaultColor: '#089981',
    settings: ['color', 'down', 'pattern'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, _px, d, _selected, env) => {
      const lay = patternLayout(d, env, stretch)
      if (!lay) return
      const up = d.color
      const down = d.options?.downColor ?? DEFAULT_DOWN_COLOR
      // The source range
      ctx.fillStyle = withAlpha(d.color, 0.08)
      ctx.fillRect(
        lay.src.minX,
        lay.src.minY,
        lay.src.maxX - lay.src.minX,
        lay.src.maxY - lay.src.minY
      )
      ctx.save()
      ctx.lineWidth = 1
      ctx.setLineDash([4, 3])
      ctx.strokeRect(
        lay.src.minX,
        lay.src.minY,
        lay.src.maxX - lay.src.minX,
        lay.src.maxY - lay.src.minY
      )
      ctx.restore()
      // The copy
      if (d.options?.asLine) {
        ctx.beginPath()
        let started = false
        lay.bars.forEach((b, k) => {
          const x = env.xOfIndex(lay.first + k * lay.xs)
          const y = env.yAt(b.c)
          if (x === null || y === null) return
          if (started) ctx.lineTo(x, y)
          else ctx.moveTo(x, y)
          started = true
        })
        ctx.stroke()
        return
      }
      const half = Math.max(1, lay.step * 0.35)
      lay.bars.forEach((b, k) => {
        const x = env.xOfIndex(lay.first + k * lay.xs)
        const yo = env.yAt(b.o)
        const yc = env.yAt(b.c)
        const yh = env.yAt(b.h)
        const yl = env.yAt(b.l)
        if (x === null || yo === null || yc === null || yh === null || yl === null) return
        const col = b.c >= b.o ? up : down
        ctx.strokeStyle = col
        ctx.fillStyle = col
        segment(ctx, { x, y: yh }, { x, y: yl })
        ctx.fillRect(x - half, Math.min(yo, yc), half * 2, Math.max(1, Math.abs(yo - yc)))
      })
    },
    distance: (_size, px, x, y, d, env) => {
      const lay = patternLayout(d, env, stretch)
      if (!lay) return polylineDistance(px, x, y)
      return Math.min(rectDistance(lay.src, x, y), rectDistance(lay.dst, x, y))
    },
    bounds: (_size, px, d, env) => {
      const lay = patternLayout(d, env, stretch)
      if (!lay) return boundsOf(px)
      return {
        minX: Math.min(lay.src.minX, lay.dst.minX),
        maxX: Math.max(lay.src.maxX, lay.dst.maxX),
        minY: Math.min(lay.src.minY, lay.dst.minY),
        maxY: Math.max(lay.src.maxY, lay.dst.maxY)
      }
    },
    // the source range and the copy move apart: grabbing one leaves the other where it is
    bodyPoints: (_size, px, x, y, d, env) => {
      const lay = patternLayout(d, env, stretch)
      if (!lay) return px.map((_, i) => i)
      return rectDistance(lay.src, x, y) < rectDistance(lay.dst, x, y) ? [0, 1] : [2, 3]
    },
    handles: (_size, px, d, env) => {
      const lay = patternLayout(d, env, stretch)
      if (!lay) return px
      return [
        { x: px[0].x, y: lay.src.minY },
        { x: px[1].x, y: lay.src.minY },
        px[2],
        lay.topHandle // drag it to resize the copy vertically
      ]
    }
  }
}

// Anchored volume profile: from the bar clicked to the last bar (follows new bars)
function anchoredProfileKind(): KindDef {
  const span = (d: Drawing, env: Env): Drawing | null => {
    const c = env.candles()
    const last = c[c.length - 1]
    return last
      ? { ...d, points: [d.points[0], { time: last.time, price: d.points[0].price }] }
      : null
  }
  const pixels = (px: PxPoint[], d2: Drawing, env: Env): PxPoint[] | null => {
    const i = env.indexOf(d2.points[1].time)
    const x = i === null ? null : env.xOfIndex(i)
    return x === null ? null : [px[0], { x, y: px[0].y }]
  }
  const both = (px: PxPoint[], d: Drawing, env: Env): [PxPoint[], Drawing] | null => {
    const d2 = span(d, env)
    const p2 = d2 ? pixels(px, d2, env) : null
    return d2 && p2 ? [p2, d2] : null
  }
  return {
    id: 'anchoredVP',
    onBar: true,
    icon: '⊢',
    label: 'kindAnchoredVP',
    category: 'analysis',
    clicks: 1,
    minPoints: 1,
    defaultColor: '#089981',
    settings: ['color', 'down', 'profile'],
    anchor: 'x',
    drag: 'horizontal',
    draw: (ctx, size, px, d, selected, env) => {
      const b = both(px, d, env)
      if (b) KINDS.volProfile.draw(ctx, size, b[0], b[1], selected, env)
    },
    distance: (size, px, x, y, d, env) => {
      const b = both(px, d, env)
      return b ? KINDS.volProfile.distance(size, b[0], x, y, b[1], env) : Infinity
    },
    bounds: (size, px, d, env) => {
      const b = both(px, d, env)
      return b ? KINDS.volProfile.bounds(size, b[0], b[1], env) : boundsOf(px)
    },
    handles: (_size, px) => [px[0]]
  }
}

export const KINDS: Record<DrawingKind, KindDef> = {
  ...EXTRA_KINDS_A,
  ...EXTRA_KINDS_B,
  anchoredVP: anchoredProfileKind(),
  trend: {
    id: 'trend',
    icon: '╱',
    label: 'kindTrend',
    category: 'lines',
    clicks: 2,
    minPoints: 2,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px) => segment(ctx, px[0], px[1]),
    distance: (_size, px, x, y) => distanceToSegment(x, y, px[0].x, px[0].y, px[1].x, px[1].y),
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  ray: {
    id: 'ray',
    icon: '↗',
    label: 'kindRay',
    category: 'lines',
    clicks: 2,
    minPoints: 2,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, size, px) => {
      const e = rayEnd(size, px[0], px[1].x - px[0].x, px[1].y - px[0].y)
      segment(ctx, px[0], e)
    },
    distance: (size, px, x, y) => {
      const e = rayEnd(size, px[0], px[1].x - px[0].x, px[1].y - px[0].y)
      return distanceToSegment(x, y, px[0].x, px[0].y, e.x, e.y)
    },
    bounds: (size, px) =>
      boundsOf([...px, rayEnd(size, px[0], px[1].x - px[0].x, px[1].y - px[0].y)]),
    handles: (_size, px) => px
  },
  arrowMarker: {
    id: 'arrowMarker',
    icon: '➤',
    label: 'kindArrowMarker',
    category: 'lines',
    clicks: 2,
    minPoints: 2,
    settings: ['color'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const poly = arrowMarkerPolygon(px)
      ctx.beginPath()
      ctx.moveTo(poly[0].x, poly[0].y)
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y)
      ctx.closePath()
      ctx.fillStyle = d.color
      ctx.fill()
    },
    distance: (_size, px, x, y) => polygonDistance(arrowMarkerPolygon(px), x, y),
    bounds: (_size, px) => boundsOf(arrowMarkerPolygon(px)),
    handles: (_size, px) => px
  },
  rotRect: {
    id: 'rotRect',
    icon: '◇',
    label: 'kindRotRect',
    category: 'shapes',
    clicks: 3,
    minPoints: 3,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => fillStrokePolygon(ctx, rotRectCorners(px), d),
    distance: (_size, px, x, y) => polygonDistance(rotRectCorners(px), x, y),
    bounds: (_size, px) => boundsOf(rotRectCorners(px)),
    handles: (_size, px) => px,
    // The third point always sits in the middle of the opposite side (where its handle is shown)
    normalize: (px) => {
      const c = rotRectCorners(px)
      return [px[0], px[1], mid(c[2], c[3])]
    }
  },
  circle: {
    id: 'circle',
    icon: '◯',
    label: 'kindCircle',
    category: 'shapes',
    clicks: 2,
    minPoints: 2,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const r = Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y)
      ctx.beginPath()
      ctx.arc(px[0].x, px[0].y, r, 0, Math.PI * 2)
      ctx.fillStyle = withAlpha(d.color, 0.15)
      ctx.fill()
      ctx.stroke()
    },
    distance: (_size, px, x, y) =>
      Math.max(
        0,
        Math.hypot(x - px[0].x, y - px[0].y) - Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y)
      ),
    bounds: (_size, px) => {
      const r = Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y)
      return { minX: px[0].x - r, minY: px[0].y - r, maxX: px[0].x + r, maxY: px[0].y + r }
    },
    handles: (_size, px) => px
  },
  ellipse: {
    id: 'ellipse',
    icon: '⬭',
    label: 'kindEllipse',
    category: 'shapes',
    clicks: 2,
    minPoints: 2,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const b = boundsOf(px)
      ctx.beginPath()
      ctx.ellipse(
        (b.minX + b.maxX) / 2,
        (b.minY + b.maxY) / 2,
        Math.max(0.5, (b.maxX - b.minX) / 2),
        Math.max(0.5, (b.maxY - b.minY) / 2),
        0,
        0,
        Math.PI * 2
      )
      ctx.fillStyle = withAlpha(d.color, 0.15)
      ctx.fill()
      ctx.stroke()
    },
    distance: (_size, px, x, y) => {
      const b = boundsOf(px)
      const rx = (b.maxX - b.minX) / 2
      const ry = (b.maxY - b.minY) / 2
      if (rx < 1 || ry < 1) return rectDistance(b, x, y)
      const k = Math.hypot((x - (b.minX + b.maxX) / 2) / rx, (y - (b.minY + b.maxY) / 2) / ry)
      return k <= 1 ? 0 : (k - 1) * Math.min(rx, ry)
    },
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  triangle: {
    id: 'triangle',
    icon: '△',
    label: 'kindTriangle',
    category: 'shapes',
    clicks: 3,
    minPoints: 3,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => fillStrokePolygon(ctx, px, d),
    distance: (_size, px, x, y) => polygonDistance(px, x, y),
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  arc: {
    id: 'arc',
    icon: '◠',
    label: 'kindArc',
    category: 'shapes',
    clicks: 3,
    minPoints: 3,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const pts = arcPoints(px)
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
      ctx.save()
      ctx.closePath()
      ctx.fillStyle = withAlpha(d.color, 0.12) // the area between the arc and its chord
      ctx.fill()
      ctx.restore()
      polyline(ctx, pts)
    },
    distance: (_size, px, x, y) => polylineDistance(arcPoints(px), x, y),
    bounds: (_size, px) => boundsOf(arcPoints(px)),
    handles: (_size, px) => px
  },
  path: {
    id: 'path',
    icon: '↝',
    label: 'kindPath',
    category: 'shapes',
    clicks: 1000,
    minPoints: 2,
    variable: true,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      polyline(ctx, px)
      ctx.setLineDash([])
      arrowHead(ctx, px[px.length - 2], px[px.length - 1], 8 + d.lineWidth * 2)
    },
    distance: (_size, px, x, y) => polylineDistance(px, x, y),
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  curve: {
    id: 'curve',
    icon: TOOL_ICONS.curve,
    label: 'kindCurve',
    category: 'shapes',
    clicks: 3,
    minPoints: 3,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px) => polyline(ctx, curvePoints(px)),
    distance: (_size, px, x, y) => polylineDistance(curvePoints(px), x, y),
    bounds: (_size, px) => boundsOf(curvePoints(px)),
    handles: (_size, px) => px
  },
  fibExt: {
    id: 'fibExt',
    icon: '⇶',
    label: 'kindFibExt',
    category: 'fib',
    clicks: 3,
    minPoints: 3,
    settings: ['color', 'width', 'style', 'fib'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, size, px, d, _selected, env) => {
      drawFibRows(ctx, fibExtRows(px, d, env), fibExtSpan(px, size, d), px, d)
    },
    distance: (size, px, x, y, d, env) => {
      const [x0, x1] = fibExtSpan(px, size, d)
      let best = polylineDistance(px, x, y)
      for (const l of fibExtRows(px, d, env))
        best = Math.min(best, distanceToSegment(x, y, x0, l.y, x1, l.y))
      return best
    },
    bounds: (size, px, d, env) => {
      const [x0, x1] = fibExtSpan(px, size, d)
      const ys = [...fibExtRows(px, d, env).map((l) => l.y), ...px.map((p) => p.y)]
      return { minX: x0, maxX: x1, minY: Math.min(...ys), maxY: Math.max(...ys) }
    },
    handles: (_size, px) => px
  },
  fibChannel: {
    id: 'fibChannel',
    icon: TOOL_ICONS.fibChannel,
    label: 'kindFibChannel',
    category: 'fib',
    clicks: 3,
    minPoints: 3,
    settings: ['color', 'width', 'style', 'fib'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, size, px, d) => {
      const o = d.options ?? {}
      const lines = fibChannelLines(px, size, d).sort((a, b) => a.value - b.value)
      if (o.fillBands !== false) {
        for (let i = 1; i < lines.length; i++) {
          ctx.beginPath()
          ctx.moveTo(lines[i - 1].a.x, lines[i - 1].a.y)
          ctx.lineTo(lines[i - 1].b.x, lines[i - 1].b.y)
          ctx.lineTo(lines[i].b.x, lines[i].b.y)
          ctx.lineTo(lines[i].a.x, lines[i].a.y)
          ctx.closePath()
          ctx.fillStyle = withAlpha(lines[i].color, 0.08)
          ctx.fill()
        }
      }
      ctx.font = LABEL_FONT
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      for (const l of lines) {
        ctx.strokeStyle = l.color
        segment(ctx, l.a, l.b)
        ctx.fillStyle = l.color
        ctx.fillText(`${l.value}`, l.b.x + 4, l.b.y)
      }
      if (o.showTrend !== false) {
        ctx.save()
        ctx.strokeStyle = d.color
        ctx.lineWidth = 1
        ctx.setLineDash([4, 4])
        segment(ctx, px[0], px[1])
        ctx.restore()
      }
    },
    distance: (size, px, x, y, d) => {
      let best = Infinity
      for (const l of fibChannelLines(px, size, d))
        best = Math.min(best, distanceToSegment(x, y, l.a.x, l.a.y, l.b.x, l.b.y))
      return best
    },
    bounds: (size, px, d) =>
      boundsOf([...px, ...fibChannelLines(px, size, d).flatMap((l) => [l.a, l.b])]),
    handles: (_size, px) => px,
    // The third point always sits in the middle of the level-1 line (where its handle is shown)
    normalize: (px) => {
      const [q0, q1] = channelParallel(px)
      return [px[0], px[1], mid(q0, q1)]
    }
  },
  threeDrives: {
    id: 'threeDrives',
    icon: TOOL_ICONS.threeDrives,
    label: 'kindThreeDrives',
    category: 'patterns',
    clicks: 7,
    minPoints: 7,
    defaultColor: '#089981',
    settings: ['color', 'width', 'style', 'down'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const p = d.points
      const col = patternColor(d, p[1].price < p[0].price) // drives going down, then a reversal up = bullish
      ctx.strokeStyle = col
      polyline(ctx, px)
      dashedLine(ctx, px[1], px[3], col)
      dashedLine(ctx, px[3], px[5], col)
      ratioLabel(ctx, px[1], px[2], ratioOf(p[1].price - p[2].price, p[1].price - p[0].price), col) // A / drive 1
      ratioLabel(ctx, px[2], px[3], ratioOf(p[3].price - p[2].price, p[1].price - p[2].price), col) // drive 2 / A
      ratioLabel(ctx, px[3], px[4], ratioOf(p[3].price - p[4].price, p[3].price - p[2].price), col) // B / drive 2
      ratioLabel(ctx, px[4], px[5], ratioOf(p[5].price - p[4].price, p[3].price - p[4].price), col) // drive 3 / B
      labelPoints(ctx, px, DRIVES_LABELS, col)
    },
    distance: (_size, px, x, y) => polylineDistance(px, x, y),
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  fibTimeZone: {
    id: 'fibTimeZone',
    icon: '⫼',
    label: 'kindFibTimeZone',
    category: 'fib',
    clicks: 2,
    minPoints: 2,
    settings: ['color', 'width', 'style', 'fib'],
    anchor: 'x',
    drag: 'horizontal',
    draw: (ctx, size, px, d) => verticalFibLines(ctx, size, d, zoneLines(px, d)),
    distance: (_size, px, x, _y, d) => xDistance(zoneLines(px, d), x),
    bounds: (size, px, d) =>
      xBounds(
        size,
        zoneLines(px, d).map((l) => l.x)
      ),
    handles: (size, px) => px.map((p) => ({ x: p.x, y: size.height / 2 })) // middle of the lines, any scale
  },
  trendFibTime: {
    id: 'trendFibTime',
    icon: TOOL_ICONS.trendFibTime,
    label: 'kindTrendFibTime',
    category: 'fib',
    clicks: 3,
    minPoints: 3,
    settings: ['color', 'width', 'style', 'fib'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, size, px, d) => {
      verticalFibLines(ctx, size, d, trendTimeLines(px, d))
      if (d.options?.showTrend !== false) {
        dashedLine(ctx, px[0], px[1], d.color)
        dashedLine(ctx, px[1], { x: px[2].x, y: px[1].y }, d.color)
      }
    },
    distance: (_size, px, x, y, d) =>
      Math.min(
        xDistance(trendTimeLines(px, d), x),
        distanceToSegment(x, y, px[0].x, px[0].y, px[1].x, px[1].y)
      ),
    bounds: (size, px, d) =>
      xBounds(size, [...px.map((p) => p.x), ...trendTimeLines(px, d).map((l) => l.x)]),
    handles: (_size, px) => px
  },
  fibSpiral: {
    id: 'fibSpiral',
    icon: '@',
    label: 'kindFibSpiral',
    category: 'fib',
    clicks: 2,
    minPoints: 2,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const pts = spiralPoints(px)
      polyline(ctx, pts)
      dashedLine(ctx, px[0], px[1], d.color)
    },
    distance: (_size, px, x, y) => polylineDistance(spiralPoints(px), x, y),
    bounds: (_size, px) => boundsOf(spiralPoints(px)),
    handles: (_size, px) => px
  },
  abcd: {
    id: 'abcd',
    icon: TOOL_ICONS.abcd,
    label: 'kindAbcd',
    category: 'patterns',
    clicks: 4,
    minPoints: 4,
    defaultColor: '#089981',
    settings: ['color', 'width', 'style', 'down'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const [A, B, C, D] = px
      const p = d.points
      const col = patternColor(d, p[1].price < p[0].price) // first leg down = bullish (buy at D)
      fillPolygon(ctx, [A, B, C], col, 0.12)
      fillPolygon(ctx, [B, C, D], col, 0.12)
      ctx.strokeStyle = col
      polyline(ctx, px)
      dashedLine(ctx, A, C, col)
      dashedLine(ctx, B, D, col)
      ratioLabel(ctx, A, C, ratioOf(p[2].price - p[1].price, p[1].price - p[0].price), col) // BC / AB
      ratioLabel(ctx, B, D, ratioOf(p[3].price - p[2].price, p[2].price - p[1].price), col) // CD / BC
      labelPoints(ctx, px, ['A', 'B', 'C', 'D'], col)
    },
    distance: (_size, px, x, y) => polylineDistance(px, x, y),
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  trianglePattern: {
    id: 'trianglePattern',
    icon: '◁',
    label: 'kindTrianglePattern',
    category: 'patterns',
    clicks: 4,
    minPoints: 4,
    defaultColor: '#089981',
    settings: ['color', 'width', 'style', 'down'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, size, px, d) => {
      const p = d.points
      const col = patternColor(d, p[1].price < p[0].price) // starts with a low (A high, B low): converging upwards = bullish
      const [l1, l2] = triangleLines(size, px)
      fillPolygon(ctx, [l1[0], l1[1], l2[0]], col, 0.1)
      ctx.strokeStyle = col
      polyline(ctx, px)
      segment(ctx, l1[0], l1[1])
      segment(ctx, l2[0], l2[1])
      labelPoints(ctx, px, ['A', 'B', 'C', 'D'], col)
    },
    distance: (size, px, x, y) => {
      let best = polylineDistance(px, x, y)
      for (const [a, b] of triangleLines(size, px))
        best = Math.min(best, distanceToSegment(x, y, a.x, a.y, b.x, b.y))
      return best
    },
    bounds: (size, px) => boundsOf([...px, ...triangleLines(size, px).map((l) => l[1])]),
    handles: (_size, px) => px
  },
  harmAuto: harmonicKind('harmAuto', 'kindHarmAuto'),
  harmGartley: harmonicKind('harmGartley', 'kindHarmGartley'),
  harmBat: harmonicKind('harmBat', 'kindHarmBat'),
  harmButterfly: harmonicKind('harmButterfly', 'kindHarmButterfly'),
  harmCrab: harmonicKind('harmCrab', 'kindHarmCrab'),
  harmShark: harmonicKind('harmShark', 'kindHarmShark'),
  cypher: harmonicKind('cypher', 'kindCypher'),
  elliottCorrection: {
    id: 'elliottCorrection',
    icon: TOOL_ICONS.elliottCorrection,
    label: 'kindElliottCorrection',
    category: 'patterns',
    clicks: 4,
    minPoints: 4,
    settings: ['color', 'width', 'style'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      polyline(ctx, px)
      labelPoints(ctx, px, ['', '(A)', '(B)', '(C)'], d.color)
    },
    distance: (_size, px, x, y) => polylineDistance(px, x, y),
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  hray: {
    id: 'hray',
    icon: '↦',
    label: 'kindHRay',
    category: 'lines',
    clicks: 1,
    minPoints: 1,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, size, px) => segment(ctx, px[0], { x: size.width, y: px[0].y }),
    distance: (size, px, x, y) => distanceToSegment(x, y, px[0].x, px[0].y, size.width, px[0].y),
    bounds: (size, px) => ({
      minX: Math.min(px[0].x, size.width),
      minY: px[0].y,
      maxX: Math.max(px[0].x, size.width),
      maxY: px[0].y
    }),
    handles: (_size, px) => px
  },
  hline: {
    id: 'hline',
    icon: '―',
    label: 'kindHLine',
    category: 'lines',
    clicks: 1,
    minPoints: 1,
    anchor: 'y',
    drag: 'vertical',
    draw: (ctx, size, px) => segment(ctx, { x: 0, y: px[0].y }, { x: size.width, y: px[0].y }),
    distance: (_size, px, _x, y) => Math.abs(y - px[0].y),
    bounds: (size, px) => ({ minX: 0, minY: px[0].y, maxX: size.width, maxY: px[0].y }),
    handles: (_size, px) => [{ x: HANDLE_OFFSET, y: px[0].y }]
  },
  vline: {
    id: 'vline',
    icon: '│',
    label: 'kindVLine',
    category: 'lines',
    clicks: 1,
    minPoints: 1,
    anchor: 'x',
    drag: 'horizontal',
    draw: (ctx, size, px) => segment(ctx, { x: px[0].x, y: 0 }, { x: px[0].x, y: size.height }),
    distance: (_size, px, x) => Math.abs(x - px[0].x),
    bounds: (size, px) => ({ minX: px[0].x, minY: 0, maxX: px[0].x, maxY: size.height }),
    handles: (_size, px) => [{ x: px[0].x, y: HANDLE_OFFSET }]
  },
  channel: {
    id: 'channel',
    icon: '▱',
    label: 'kindChannel',
    category: 'lines',
    clicks: 3,
    minPoints: 3,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const [p0, p1] = px
      const [q0, q1] = channelParallel(px)
      ctx.beginPath()
      ctx.moveTo(p0.x, p0.y)
      ctx.lineTo(p1.x, p1.y)
      ctx.lineTo(q1.x, q1.y)
      ctx.lineTo(q0.x, q0.y)
      ctx.closePath()
      ctx.fillStyle = withAlpha(d.color, 0.12)
      ctx.fill()
      segment(ctx, p0, p1)
      segment(ctx, q0, q1)
      ctx.save()
      ctx.setLineDash([5, 5])
      ctx.lineWidth = 1
      segment(ctx, mid(p0, q0), mid(p1, q1)) // middle line
      ctx.restore()
    },
    distance: (_size, px, x, y) => {
      const [q0, q1] = channelParallel(px)
      return Math.min(
        distanceToSegment(x, y, px[0].x, px[0].y, px[1].x, px[1].y),
        distanceToSegment(x, y, q0.x, q0.y, q1.x, q1.y)
      )
    },
    bounds: (_size, px) => boundsOf([px[0], px[1], ...channelParallel(px)]),
    handles: (_size, px) => px,
    // The third point always sits in the middle of the parallel line (where its handle is shown)
    normalize: (px) => {
      const [q0, q1] = channelParallel(px)
      return [px[0], px[1], mid(q0, q1)]
    }
  },
  rect: {
    id: 'rect',
    icon: '▭',
    label: 'kindRect',
    category: 'shapes',
    clicks: 2,
    minPoints: 2,
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const b = boundsOf(px)
      ctx.fillStyle = withAlpha(d.color, 0.15)
      ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY)
      ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY)
    },
    distance: (_size, px, x, y) => rectDistance(boundsOf(px), x, y), // 0 inside: the fill can be clicked
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  brush: {
    id: 'brush',
    icon: '✎',
    label: 'kindBrush',
    category: 'shapes',
    clicks: 0,
    minPoints: 2,
    freehand: true,
    sticky: true,
    settings: ['color', 'width'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px) => {
      ctx.lineJoin = 'round'
      polyline(ctx, px)
    },
    distance: (_size, px, x, y) => polylineDistance(px, x, y),
    bounds: (_size, px) => boundsOf(px),
    handles: () => []
  },
  highlighter: {
    id: 'highlighter',
    icon: '▬',
    label: 'kindHighlighter',
    category: 'shapes',
    clicks: 0,
    minPoints: 2,
    freehand: true,
    sticky: true,
    defaultColor: '#ffeb3b',
    settings: ['color', 'width'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      ctx.globalAlpha = 0.35
      ctx.lineWidth = d.lineWidth * HIGHLIGHTER_FACTOR
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      polyline(ctx, px)
    },
    distance: (_size, px, x, y, d) =>
      Math.max(0, polylineDistance(px, x, y) - (d.lineWidth * HIGHLIGHTER_FACTOR) / 2),
    bounds: (_size, px) => boundsOf(px),
    handles: () => []
  },
  arrowUp: arrowKind('arrowUp', '⬆', 'kindArrowUp', 1, '#26a69a'),
  arrowDown: arrowKind('arrowDown', '⬇', 'kindArrowDown', -1, '#ef5350'),
  symbol: {
    id: 'symbol',
    icon: '☺',
    label: 'kindSymbol',
    category: 'stamps',
    clicks: 1,
    minPoints: 1,
    menuHidden: true, // chosen from the glyph grid of the stamps menu
    settings: ['color'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      ctx.font = glyphFont(d.options?.size ?? SYMBOL_SIZE, d.text ?? '')
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = d.color
      ctx.fillText(d.text ?? '?', px[0].x, px[0].y)
    },
    distance: (_size, px, x, y, d) =>
      Math.max(0, Math.hypot(x - px[0].x, y - px[0].y) - symbolRadius(d)),
    bounds: (_size, px, d) => ({
      minX: px[0].x - symbolRadius(d),
      minY: px[0].y - symbolRadius(d),
      maxX: px[0].x + symbolRadius(d),
      maxY: px[0].y + symbolRadius(d)
    }),
    // bottom-right corner: dragging it sets the size (the glyph stays centred on its point)
    handles: (_size, px, d) => [{ x: px[0].x + symbolRadius(d), y: px[0].y + symbolRadius(d) }],
    resize: (px, x, y) => ({
      size: clampStamp(Math.max(Math.abs(x - px[0].x), Math.abs(y - px[0].y)) / 0.6)
    })
  },
  image: {
    id: 'image',
    icon: '🖼',
    label: 'kindImage',
    category: 'stamps',
    clicks: 1,
    minPoints: 1,
    menuHidden: true, // made by pasting a picture (Ctrl+V) on the chart
    noTemplates: true, // a template would carry another picture's width and proportions
    settings: [],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d, selected) => {
      const b = imageBox(px, d)
      const img = d.image ? imageOf(d.image) : null
      if (img) ctx.drawImage(img, b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY)
      if (!img || selected) {
        ctx.lineWidth = 1
        ctx.strokeStyle = d.color
        ctx.setLineDash([4, 3])
        ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY)
      }
    },
    distance: (_size, px, x, y, d) => rectDistance(imageBox(px, d), x, y),
    bounds: (_size, px, d) => imageBox(px, d),
    handles: (_size, px, d) => [{ x: imageBox(px, d).maxX, y: imageBox(px, d).maxY }],
    // the bottom-right corner sets the width; the height follows the picture's proportions
    resize: (px, x, y, d) => {
      const aspect = d.options?.aspect ?? 1
      return {
        width: clampImage(Math.max(x - px[0].x, (y - px[0].y) / aspect)),
        aspect
      }
    }
  },
  text: {
    id: 'text',
    icon: 'T',
    label: 'kindText',
    category: 'text',
    clicks: 1,
    minPoints: 2,
    hasText: true,
    settings: ['color'],
    anchor: 'xy',
    drag: 'free',
    handleDrag: 'horizontal', // the side handles only change the width
    draw: (ctx, _size, px, d, selected) => {
      const { box, lines, lineH } = textBox(px, d.text ?? '')
      ctx.font = TEXT_FONT
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillStyle = d.color
      lines.forEach((l, i) =>
        ctx.fillText(l, box.minX + TEXT_PAD_X, box.minY + TEXT_PAD_Y + i * lineH)
      )
      if (selected) {
        ctx.save()
        ctx.lineWidth = 1
        ctx.setLineDash([4, 3])
        ctx.strokeRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY)
        ctx.restore()
      }
    },
    distance: (_size, px, x, y, d) => rectDistance(textBox(px, d.text ?? '').box, x, y),
    bounds: (_size, px, d) => textBox(px, d.text ?? '').box,
    handles: (_size, px, d) => {
      const { box } = textBox(px, d.text ?? '')
      const midY = (box.minY + box.maxY) / 2
      return [
        { x: box.minX, y: midY },
        { x: box.maxX, y: midY }
      ]
    },
    expand: (px) => [px[0], { x: px[0].x + DEFAULT_TEXT_WIDTH, y: px[0].y }],
    // The right corner stays on the same line as the left one, and the box keeps a minimum width
    normalize: (px) => [px[0], { x: Math.max(px[0].x + MIN_TEXT_WIDTH, px[1].x), y: px[0].y }]
  },
  fib: {
    id: 'fib',
    icon: '☰',
    label: 'kindFib',
    category: 'fib',
    clicks: 2,
    minPoints: 2,
    settings: ['color', 'width', 'style', 'fib'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, size, px, d, _selected, env) => {
      drawFibRows(ctx, fibRows(px, d, env), fibSpan(px, size, d), px, d)
    },
    distance: (size, px, x, y, d, env) => {
      const [x0, x1] = fibSpan(px, size, d)
      let best = distanceToSegment(x, y, px[0].x, px[0].y, px[1].x, px[1].y)
      for (const l of fibRows(px, d, env))
        best = Math.min(best, distanceToSegment(x, y, x0, l.y, x1, l.y))
      return best
    },
    bounds: (size, px, d, env) => {
      const [x0, x1] = fibSpan(px, size, d)
      const ys = [...fibRows(px, d, env).map((l) => l.y), px[0].y, px[1].y]
      return { minX: x0, maxX: x1, minY: Math.min(...ys), maxY: Math.max(...ys) }
    },
    handles: (_size, px) => px
  },
  measure: {
    id: 'measure',
    icon: TOOL_ICONS.ruler,
    label: 'kindMeasure',
    category: 'measure',
    clicks: 2,
    minPoints: 2,
    settings: ['color', 'width', 'style', 'down'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, size, px, d, _selected, env) => {
      const [a, b] = px
      const p0 = d.points[0]
      const p1 = d.points[1]
      const delta = p1.price - p0.price
      const col = delta >= 0 ? d.color : (d.options?.downColor ?? DEFAULT_DOWN_COLOR)
      const bx = boundsOf(px)
      ctx.strokeStyle = col
      ctx.fillStyle = withAlpha(col, 0.15)
      ctx.fillRect(bx.minX, bx.minY, bx.maxX - bx.minX, bx.maxY - bx.minY)
      ctx.save()
      ctx.lineWidth = 1
      ctx.strokeRect(bx.minX, bx.minY, bx.maxX - bx.minX, bx.maxY - bx.minY)
      ctx.restore()
      // Cross with arrow heads
      const m = mid(a, b)
      segment(ctx, { x: m.x, y: a.y }, { x: m.x, y: b.y })
      segment(ctx, { x: a.x, y: m.y }, { x: b.x, y: m.y })
      ctx.setLineDash([])
      arrowHead(ctx, { x: m.x, y: a.y }, { x: m.x, y: b.y })
      arrowHead(ctx, { x: a.x, y: m.y }, { x: b.x, y: m.y })
      const up = delta >= 0
      tag(
        ctx,
        size,
        { x: m.x, y: up ? bx.minY : bx.maxY },
        [deltaText(p0.price, p1.price), barsText(env, p0.time, p1.time)],
        col,
        up ? 'above' : 'below'
      )
    },
    distance: (_size, px, x, y) => rectDistance(boundsOf(px), x, y),
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  xabcd: {
    id: 'xabcd',
    icon: TOOL_ICONS.xabcd,
    label: 'kindXabcd',
    category: 'patterns',
    clicks: 5,
    minPoints: 5,
    defaultColor: '#089981',
    settings: ['color', 'width', 'style', 'down'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const [X, A, B, C, D] = px
      const p = d.points
      const col = patternColor(d, p[1].price >= p[0].price) // first leg up = bullish
      fillPolygon(ctx, [X, A, B], col, 0.15)
      fillPolygon(ctx, [B, C, D], col, 0.15)
      ctx.strokeStyle = col
      polyline(ctx, px)
      dashedLine(ctx, X, B, col)
      dashedLine(ctx, A, C, col)
      dashedLine(ctx, B, D, col)
      dashedLine(ctx, X, D, col)
      ratioLabel(ctx, X, B, ratioOf(p[2].price - p[1].price, p[1].price - p[0].price), col) // AB / XA
      ratioLabel(ctx, A, C, ratioOf(p[3].price - p[2].price, p[2].price - p[1].price), col) // BC / AB
      ratioLabel(ctx, B, D, ratioOf(p[4].price - p[3].price, p[3].price - p[2].price), col) // CD / BC
      ratioLabel(ctx, X, D, ratioOf(p[4].price - p[1].price, p[1].price - p[0].price), col) // AD / XA
      labelPoints(ctx, px, ['X', 'A', 'B', 'C', 'D'], col)
    },
    distance: (_size, px, x, y) => polylineDistance(px, x, y),
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  hs: {
    id: 'hs',
    icon: '⛰',
    label: 'kindHS',
    category: 'patterns',
    clicks: 7,
    minPoints: 7,
    defaultColor: '#089981',
    settings: ['color', 'width', 'style', 'down'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      const p = d.points
      const bullish = p[3].price < (p[2].price + p[4].price) / 2 // inverse head & shoulders = bullish
      const col = patternColor(d, bullish)
      fillPolygon(ctx, [px[0], px[1], px[2]], col, 0.12)
      fillPolygon(ctx, [px[2], px[3], px[4]], col, 0.12)
      fillPolygon(ctx, [px[4], px[5], px[6]], col, 0.12)
      ctx.strokeStyle = col
      polyline(ctx, px)
      const [n0, n1] = neckline(px)
      dashedLine(ctx, n0, n1, col)
      labelPoints(ctx, px, ['', 'Left Shoulder', '', 'Head', '', 'Right Shoulder', ''], col)
    },
    distance: (_size, px, x, y) => {
      const [n0, n1] = neckline(px)
      return Math.min(polylineDistance(px, x, y), distanceToSegment(x, y, n0.x, n0.y, n1.x, n1.y))
    },
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  elliott: {
    id: 'elliott',
    icon: TOOL_ICONS.elliott,
    label: 'kindElliott',
    category: 'patterns',
    clicks: 6,
    minPoints: 6,
    settings: ['color', 'width', 'style'],
    anchor: 'xy',
    drag: 'free',
    draw: (ctx, _size, px, d) => {
      polyline(ctx, px)
      labelPoints(ctx, px, ['', '(1)', '(2)', '(3)', '(4)', '(5)'], d.color)
    },
    distance: (_size, px, x, y) => polylineDistance(px, x, y),
    bounds: (_size, px) => boundsOf(px),
    handles: (_size, px) => px
  },
  long: positionKind('long', '↗', 'kindLong'),
  short: positionKind('short', '↘', 'kindShort'),
  barsPattern: barsPatternKind(false),
  barsPatternXY: barsPatternKind(true),
  avwap: {
    id: 'avwap',
    onBar: true,
    icon: '≈',
    label: 'kindAvwap',
    category: 'analysis',
    clicks: 1,
    minPoints: 1,
    settings: ['color', 'width', 'style', 'vwap'],
    anchor: 'x',
    drag: 'horizontal', // only the anchor bar matters
    draw: (ctx, _size, _px, d, _selected, env) => {
      const rows = vwapRows(d, env)
      if (rows.length === 0) return
      const main = vwapLine(rows, env, 0)
      if (d.options?.showBands) {
        ctx.save()
        ctx.lineWidth = 1
        ctx.globalAlpha = 0.6
        ctx.setLineDash([])
        for (const m of [1, 2, -1, -2]) {
          const band = vwapLine(rows, env, m)
          if (band.length >= 2) polyline(ctx, band)
        }
        ctx.restore()
      }
      const late = notLoaded(d.points[0].time, env)
      if (late) ctx.setLineDash([2, 6])
      if (main.length >= 2) polyline(ctx, main)
      ctx.fillStyle = d.color
      const start = vwapStart(rows, env)
      if (start) {
        ctx.beginPath()
        ctx.arc(start.x, start.y, 3, 0, Math.PI * 2)
        ctx.fill()
      }
      const last = main.at(-1)
      if (last) {
        ctx.font = LABEL_FONT
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(late ? `VWAP (${NOT_LOADED})` : 'VWAP', last.x + 6, last.y)
      }
    },
    distance: (_size, px, x, y, d, env) => {
      const pts = vwapLine(vwapRows(d, env), env, 0)
      if (pts.length < 2) return Math.hypot(x - px[0].x, y - px[0].y)
      return polylineDistance(pts, x, y)
    },
    bounds: (_size, px, d, env) => {
      const pts = vwapLine(vwapRows(d, env), env, 0)
      return pts.length > 0 ? boundsOf(pts) : boundsOf(px)
    },
    handles: (_size, px, d, env) => {
      return [vwapStart(vwapRows(d, env), env) ?? px[0]]
    }
  },
  volProfile: {
    id: 'volProfile',
    onBar: true,
    icon: '▤',
    label: 'kindVolProfile',
    category: 'analysis',
    clicks: 2,
    minPoints: 2,
    defaultColor: '#089981',
    settings: ['color', 'down', 'profile'],
    anchor: 'x',
    drag: 'horizontal', // the range covers every price: only the times matter
    draw: (ctx, _size, px, d, _selected, env) => {
      const p = volumeProfile(d, env)
      if (!p) return
      const frame = profileFrame(px, d, env)
      const w = frame.maxX - frame.minX
      ctx.fillStyle = withAlpha(d.color, 0.04)
      ctx.fillRect(frame.minX, frame.minY, w, frame.maxY - frame.minY)
      ctx.save()
      ctx.lineWidth = 1
      ctx.globalAlpha = 0.6
      ctx.setLineDash([4, 3])
      ctx.strokeRect(frame.minX, frame.minY, w, frame.maxY - frame.minY)
      ctx.restore()
      if (notLoaded(Math.min(d.points[0].time, d.points[1].time), env)) {
        ctx.fillStyle = d.color
        ctx.font = LABEL_FONT
        ctx.textAlign = 'left'
        ctx.textBaseline = 'bottom'
        ctx.fillText(NOT_LOADED, Math.max(frame.minX, 0) + 4, frame.minY - 2)
      }
      if (p.maxTotal <= 0) return // no volume in this range
      const up = d.color
      const down = d.options?.downColor ?? DEFAULT_DOWN_COLOR
      const maxLen = w * 0.7
      p.rows.forEach((r, i) => {
        const y0 = env.yAt(p.lo + i * p.step)
        const y1 = env.yAt(p.lo + (i + 1) * p.step)
        if (y0 === null || y1 === null) return
        const alpha = i >= p.vaLo && i <= p.vaHi ? 0.6 : 0.28 // value area stands out
        const top = Math.min(y0, y1)
        const h = Math.max(1, Math.abs(y1 - y0) - 1)
        const lenUp = (r.up / p.maxTotal) * maxLen
        const lenDown = (r.down / p.maxTotal) * maxLen
        ctx.fillStyle = withAlpha(up, alpha)
        ctx.fillRect(frame.minX, top, lenUp, h)
        ctx.fillStyle = withAlpha(down, alpha)
        ctx.fillRect(frame.minX + lenUp, top, lenDown, h)
      })
      const yPoc = env.yAt(p.lo + (p.poc + 0.5) * p.step) // point of control
      if (yPoc !== null) {
        ctx.save()
        ctx.strokeStyle = '#ff9800'
        ctx.lineWidth = 1
        ctx.setLineDash([5, 4])
        segment(ctx, { x: frame.minX, y: yPoc }, { x: frame.maxX, y: yPoc })
        ctx.restore()
      }
    },
    distance: (_size, px, x, y, d, env) => rectDistance(profileFrame(px, d, env), x, y),
    bounds: (_size, px, d, env) => profileFrame(px, d, env),
    handles: (_size, px, d, env) => {
      const f = profileFrame(px, d, env)
      const midY = (f.minY + f.maxY) / 2
      return [
        { x: px[0].x, y: midY },
        { x: px[1].x, y: midY }
      ]
    }
  }
}

// Tools that can carry a text label (Text section of the settings)
const LABEL_MODES: Partial<Record<DrawingKind, 'line' | 'box'>> = {
  trend: 'line',
  ray: 'line',
  hray: 'line',
  hline: 'line',
  channel: 'line',
  arrowMarker: 'line',
  rect: 'box',
  rotRect: 'box',
  circle: 'box',
  ellipse: 'box',
  triangle: 'box',
  highlighter: 'box'
}
for (const [kind, mode] of Object.entries(LABEL_MODES)) KINDS[kind as DrawingKind].labelMode = mode

// ---------- Rotation (shapes, stamps, pictures) ----------
// The kind draws itself upright; the wrapper turns the canvas, the hit test and the handles around
// the centre of its upright box. A drag on a handle is turned back first (useDrawingTools).

const ROTATABLE: DrawingKind[] = [
  'rect',
  'ellipse',
  'triangle',
  'arc',
  'path',
  'curve',
  'brush',
  'highlighter',
  'arrowUp',
  'arrowDown',
  'symbol',
  'image'
]
export const ROTATE_GAP = 26 // the rotation handle sits this far above the top of the upright box

export interface Turn {
  c: PxPoint // centre of the upright box
  a: number // angle, radians clockwise
  raw: Bounds // upright box
}

export function turnOf(size: PaneSize, px: PxPoint[], d: Drawing, env: Env): Turn | null {
  const def = KINDS[d.kind]
  if (!def.rotatable || !def.rawBounds) return null
  const raw = def.rawBounds(size, px, d, env)
  return { c: boxCentre(raw), a: angleOf(d), raw }
}

// Where the rotation handle is drawn, and the stem from the top of the box to it
export function rotateHandleOf(t: Turn): { at: PxPoint; foot: PxPoint } {
  const top = { x: t.c.x, y: t.raw.minY }
  return { at: turn({ x: top.x, y: top.y - ROTATE_GAP }, t.c, t.a), foot: turn(top, t.c, t.a) }
}

// Pointer position in the drawing's upright frame
export const unturn = (p: PxPoint, t: Turn): PxPoint => turn(p, t.c, -t.a)

// Angle (degrees, -180..180, undefined for 0) given by the rotation handle dragged to p
export function angleAt(p: PxPoint, t: Turn, snap: boolean): number | undefined {
  let deg = (Math.atan2(p.y - t.c.y, p.x - t.c.x) * 180) / Math.PI + 90
  deg = snap ? Math.round(deg / 15) * 15 : Math.round(deg)
  const a = ((((deg + 180) % 360) + 360) % 360) - 180
  return a === 0 ? undefined : a
}

function rotatable(base: KindDef): KindDef {
  const frame = (size: PaneSize, px: PxPoint[], d: Drawing, env: Env): Turn => {
    const raw = base.bounds(size, px, d, env)
    return { c: boxCentre(raw), a: angleOf(d), raw }
  }
  return {
    ...base,
    rotatable: true,
    rawBounds: base.bounds,
    settings: [...(base.settings ?? DEFAULT_SETTINGS), 'rotation'],
    draw: (ctx, size, px, d, selected, env) => {
      const { c, a } = frame(size, px, d, env)
      if (!a) return base.draw(ctx, size, px, d, selected, env)
      ctx.save()
      ctx.translate(c.x, c.y)
      ctx.rotate(a)
      ctx.translate(-c.x, -c.y)
      base.draw(ctx, size, px, d, selected, env)
      ctx.restore()
    },
    distance: (size, px, x, y, d, env) => {
      const t = frame(size, px, d, env)
      const p = unturn({ x, y }, t)
      return base.distance(size, px, p.x, p.y, d, env)
    },
    bounds: (size, px, d, env) => {
      const t = frame(size, px, d, env)
      return t.a ? boundsOf(boxCorners(t.raw, t.a)) : t.raw
    },
    handles: (size, px, d, env) => {
      const t = frame(size, px, d, env)
      return base.handles(size, px, d, env).map((p) => turn(p, t.c, t.a))
    }
  }
}
for (const kind of ROTATABLE) KINDS[kind] = rotatable(KINDS[kind])

// The segment a text label runs along (lines)
function labelSegment(d: Drawing, size: PaneSize, px: PxPoint[]): [PxPoint, PxPoint] {
  switch (d.kind) {
    case 'hline':
      return [
        { x: 0, y: px[0].y },
        { x: size.width, y: px[0].y }
      ]
    case 'hray':
      // from the edge of the pane when it starts off-screen: a text on the left stays in view
      return [
        { x: Math.min(Math.max(px[0].x, 0), size.width), y: px[0].y },
        { x: size.width, y: px[0].y }
      ]
    case 'ray':
      return [px[0], rayEnd(size, px[0], px[1].x - px[0].x, px[1].y - px[0].y)]
    default:
      return [px[0], px[1] ?? px[0]]
  }
}

const LABEL_SIZE = 12
const LABEL_PAD = 6

// ---------- Price / date written on the drawing (options.showValue) ----------

// level: one price along a horizontal line; time: the date of a vertical line; cross: both; ends: the price at each
// point of a line; edges: the price of the top and bottom sides of a box
export type ValueMode = 'level' | 'time' | 'cross' | 'ends' | 'edges'
const VALUE_MODES: Partial<Record<DrawingKind, ValueMode>> = {
  hline: 'level',
  hray: 'level',
  vline: 'time',
  crossLine: 'cross',
  trend: 'ends',
  ray: 'ends',
  extLine: 'ends',
  trendAngle: 'ends',
  arrowMarker: 'ends',
  arrowLine: 'ends',
  rect: 'edges'
}
export const valueModeOf = (kind: DrawingKind): ValueMode | null => VALUE_MODES[kind] ?? null
type LabelV = NonNullable<DrawingOptions['valueV']>
type LabelH = NonNullable<DrawingOptions['valueH']>
export const valuePlace = (d: Drawing): { v: LabelV; h: LabelH } => ({
  v: d.options?.valueV ?? (d.kind === 'vline' ? 'bottom' : 'top'),
  h: d.options?.valueH ?? 'right'
})
export interface ValueFormat {
  price: (v: number) => string
  date: (time: number) => string
}

// Lines of text at x (h = the side they are aligned on), above / on / below y
function drawLines(
  ctx: CanvasRenderingContext2D,
  d: Drawing,
  lines: string[],
  x: number,
  top: number,
  h: LabelH
): void {
  const o = d.options
  const fs = o?.labelSize ?? LABEL_SIZE
  const lh = fs * 1.25
  ctx.save()
  ctx.setLineDash([])
  ctx.font = `${o?.labelBold ? 'bold ' : ''}${fs}px ${UI_FONT}`
  ctx.textAlign = h
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 3
  ctx.strokeStyle = isLightTheme(document.documentElement.dataset.theme)
    ? 'rgba(255,255,255,0.85)'
    : 'rgba(15,17,21,0.85)'
  ctx.fillStyle = o?.labelColor ?? d.color
  lines.forEach((line, i) => {
    const y = top + i * lh + lh / 2
    ctx.strokeText(line, x, y)
    ctx.fillText(line, x, y)
  })
  ctx.restore()
}
const lineTop = (y: number, block: number, v: LabelV): number =>
  v === 'top' ? y - block - 4 : v === 'bottom' ? y + 4 : y - block / 2
const alongX = (a: number, b: number, h: LabelH): number =>
  h === 'left' ? a + LABEL_PAD : h === 'right' ? b - LABEL_PAD : (a + b) / 2

// The text label at the same place as the price of a level: they are written as one block (drawLabel)
const joined = (d: Drawing): boolean => {
  const o = d.options
  if (!o?.showValue || !o.label || valueModeOf(d.kind) !== 'level') return false
  const { v, h } = valuePlace(d)
  return v === (o.labelV ?? 'top') && h === (o.labelH ?? 'center')
}

export function drawValues(
  ctx: CanvasRenderingContext2D,
  size: PaneSize,
  px: PxPoint[],
  d: Drawing,
  fmt: ValueFormat
): void {
  const mode = valueModeOf(d.kind)
  if (!d.options?.showValue || !mode || joined(d)) return
  const { v, h } = valuePlace(d)
  const lh = (d.options.labelSize ?? LABEL_SIZE) * 1.25
  const put = (text: string, x: number, y: number, side: LabelH): void =>
    drawLines(ctx, d, [text], x, lineTop(y, lh, v), side)
  const [a, b] = px
  // The date beside a vertical line (or on it), at the top, middle or bottom of the pane
  const putDate = (place: LabelV, side: LabelH): void => {
    const x = a.x + (side === 'left' ? -LABEL_PAD : side === 'right' ? LABEL_PAD : 0)
    const align = side === 'left' ? 'right' : side === 'right' ? 'left' : 'center'
    const top =
      place === 'top'
        ? LABEL_PAD
        : place === 'bottom'
          ? size.height - lh - LABEL_PAD
          : (size.height - lh) / 2
    drawLines(ctx, d, [fmt.date(d.points[0].time)], x, top, align)
  }
  if (mode === 'level') {
    const [from, to] = labelSegment(d, size, px)
    put(fmt.price(d.points[0].price), alongX(from.x, to.x, h), from.y, h)
  } else if (mode === 'time') putDate(v, h)
  else if (mode === 'cross') {
    put(fmt.price(d.points[0].price), alongX(0, size.width, h), a.y, h)
    putDate('bottom', h === 'left' ? 'left' : 'right')
  } else if (mode === 'ends')
    [a, b].forEach((p, i) => put(fmt.price(d.points[i].price), p.x, p.y, 'center'))
  else if (!d.options.rotation) {
    // a turned box has no top and bottom price
    const x = alongX(Math.min(a.x, b.x), Math.max(a.x, b.x), h)
    ;[a, b].forEach((p, i) => put(fmt.price(d.points[i].price), x, p.y, h))
  }
}

// Text label of a drawing (options.label): above / on / below a line, or inside a shape
export function drawLabel(
  ctx: CanvasRenderingContext2D,
  size: PaneSize,
  px: PxPoint[],
  d: Drawing,
  env: Env,
  fmt: ValueFormat
): void {
  const o = d.options
  const mode = KINDS[d.kind].labelMode
  if (!o?.label || !mode) return
  const fs = o.labelSize ?? LABEL_SIZE
  const lh = fs * 1.25
  const lines = [...o.label.split('\n'), ...(joined(d) ? [fmt.price(d.points[0].price)] : [])]
  const h = o.labelH ?? 'center'
  const v = o.labelV ?? (mode === 'line' ? 'top' : 'middle')
  let ax: number
  let ay: number
  if (mode === 'line') {
    const [a, b] = labelSegment(d, size, px)
    const k = h === 'left' ? 0 : h === 'right' ? 1 : 0.5
    ax = a.x + (b.x - a.x) * k + (h === 'left' ? LABEL_PAD : h === 'right' ? -LABEL_PAD : 0)
    ay = a.y + (b.y - a.y) * k
  } else {
    const b = KINDS[d.kind].bounds(size, px, d, env)
    ax =
      h === 'left' ? b.minX + LABEL_PAD : h === 'right' ? b.maxX - LABEL_PAD : (b.minX + b.maxX) / 2
    ay =
      v === 'top' ? b.minY + LABEL_PAD : v === 'bottom' ? b.maxY - LABEL_PAD : (b.minY + b.maxY) / 2
  }
  const block = lines.length * lh
  // Top of the text block
  let top: number
  if (mode === 'line') top = lineTop(ay, block, v)
  else top = v === 'top' ? ay : v === 'bottom' ? ay - block : ay - block / 2
  drawLines(ctx, d, lines, ax, top, h)
}

// Order of the tools in the menus
// The drawing toolbar: a few menus, each split into titled sections.
// A kind left out of every section still shows up, at the end of the menu of its category.
export type ToolMenuId =
  'lines' | 'fibGann' | 'patterns' | 'forecast' | 'measure' | 'shapes' | 'text' | 'stamps'

export interface ToolSection {
  label: TextKey
  kinds: DrawingKind[]
}

export interface ToolMenu {
  id: ToolMenuId
  icon: ReactNode
  label: TextKey
  sections: ToolSection[]
}

const MENU_LAYOUT: ToolMenu[] = [
  {
    id: 'lines',
    icon: '╱',
    label: 'catLines',
    sections: [
      {
        label: 'secLines',
        kinds: [
          'trend',
          'ray',
          'infoLine',
          'extLine',
          'trendAngle',
          'hline',
          'hray',
          'vline',
          'crossLine'
        ]
      },
      { label: 'secChannels', kinds: ['channel', 'regression', 'flatChannel', 'disjointChannel'] },
      {
        label: 'secPitchforks',
        kinds: ['pitchfork', 'schiffPitchfork', 'modSchiffPitchfork', 'insidePitchfork']
      }
    ]
  },
  {
    id: 'fibGann',
    icon: '☰',
    label: 'menuFibGann',
    sections: [
      {
        label: 'catFib',
        kinds: [
          'fib',
          'fibExt',
          'fibChannel',
          'fibTimeZone',
          'trendFibTime',
          'speedFan',
          'speedArcs',
          'fibCircles',
          'fibSpiral',
          'fibWedge',
          'pitchfan'
        ]
      },
      { label: 'catGann', kinds: ['gannBox', 'gannSquare', 'gannSquareFixed', 'gannFan'] }
    ]
  },
  {
    id: 'patterns',
    icon: '∿',
    label: 'menuPatterns',
    sections: [
      {
        label: 'secChartPatterns',
        kinds: ['hs', 'abcd', 'trianglePattern', 'threeDrives']
      },
      {
        label: 'secHarmonic',
        kinds: [
          'harmAuto',
          'harmGartley',
          'harmBat',
          'harmButterfly',
          'harmCrab',
          'harmShark',
          'cypher',
          'xabcd'
        ]
      },
      {
        label: 'secElliott',
        kinds: ['elliott', 'elliottCorrection', 'elliottTriangle', 'elliottDouble', 'elliottTriple']
      },
      { label: 'catCycles', kinds: ['cyclicLines', 'timeCycles', 'sineLine'] }
    ]
  },
  {
    id: 'forecast',
    icon: '↗',
    label: 'menuForecast',
    sections: [
      { label: 'secPositions', kinds: ['long', 'short'] },
      {
        label: 'secProjection',
        kinds: ['forecast', 'forecastPath', 'barsPattern', 'barsPatternXY', 'ghostFeed', 'sector']
      },
      { label: 'secVolume', kinds: ['avwap', 'volProfile', 'anchoredVP'] }
    ]
  },
  {
    id: 'measure',
    icon: TOOL_ICONS.ruler,
    label: 'catMeasure',
    sections: [{ label: 'catMeasure', kinds: ['measure', 'priceRange', 'dateRange'] }]
  },
  {
    id: 'shapes',
    icon: '▭',
    label: 'catShapes',
    sections: [
      {
        label: 'catShapes',
        kinds: ['rect', 'rotRect', 'circle', 'ellipse', 'triangle', 'arc', 'path']
      },
      { label: 'secArrows', kinds: ['arrowMarker', 'arrowLine'] },
      { label: 'secBrushes', kinds: ['curve', 'doubleCurve', 'brush', 'highlighter'] }
    ]
  },
  {
    id: 'text',
    icon: 'T',
    label: 'menuText',
    sections: [
      {
        label: 'secNotes',
        kinds: ['text', 'anchoredText', 'note', 'priceNote', 'callout', 'comment']
      },
      { label: 'secLabels', kinds: ['pin', 'signpost', 'priceLabel', 'table'] }
    ]
  },
  {
    id: 'stamps',
    icon: '☺',
    label: 'catStamps',
    sections: [{ label: 'secArrows', kinds: ['arrowUp', 'arrowDown'] }]
  }
]

// Where a kind missing from MENU_LAYOUT lands
const MENU_OF_CATEGORY: Record<ToolCategory, ToolMenuId> = {
  lines: 'lines',
  shapes: 'shapes',
  stamps: 'stamps',
  text: 'text',
  fib: 'fibGann',
  gann: 'fibGann',
  cycles: 'patterns',
  patterns: 'patterns',
  position: 'forecast',
  analysis: 'forecast',
  measure: 'measure'
}

const LISTED = new Set(MENU_LAYOUT.flatMap((m) => m.sections.flatMap((s) => s.kinds)))
const UNLISTED = (Object.values(KINDS) as KindDef[]).filter(
  (k) => !k.menuHidden && !LISTED.has(k.id)
)

export const TOOL_MENUS: ToolMenu[] = MENU_LAYOUT.map((m) => {
  const extra = UNLISTED.filter((k) => MENU_OF_CATEGORY[k.category] === m.id).map((k) => k.id)
  return extra.length ? { ...m, sections: [...m.sections, { label: 'secMore', kinds: extra }] } : m
})

export const menuOfKind = (kind: DrawingKind): ToolMenuId =>
  TOOL_MENUS.find((m) => m.sections.some((s) => s.kinds.includes(kind)))?.id ??
  MENU_OF_CATEGORY[KINDS[kind].category]

// Every tool that can be picked, in menu order (command palette)
export const KIND_LIST: KindDef[] = TOOL_MENUS.flatMap((m) =>
  m.sections.flatMap((s) => s.kinds.map((k) => KINDS[k]))
)

// Labels a drawing puts on the axes. By default it follows the "Drawing labels" option of the price axis: when on,
// horizontal / vertical lines show theirs (price, date) and another drawing the prices and dates of its points while it
// is selected; when off, none. "Axis label" in its ⚙ panel overrides the option: shown (another drawing keeps its
// prices on the axis) or hidden (selected or not).
const AXIS_ALWAYS: Partial<Record<DrawingKind, 'price' | 'time' | 'both'>> = {
  hline: 'price',
  hray: 'price',
  vline: 'time',
  crossLine: 'both'
}
const AXIS_MAX_POINTS = 6 // tools with more points (brush, path...) show none
export const hasAxisLabel = (kind: DrawingKind): boolean => {
  const { freehand, clicks, category, anchor } = KINDS[kind]
  if (AXIS_ALWAYS[kind]) return true
  return (
    !freehand &&
    clicks <= AXIS_MAX_POINTS &&
    category !== 'stamps' &&
    category !== 'text' &&
    anchor !== 'x'
  )
}
// A saved choice. It used to be a tick: one equal to the tool's own default was no choice, so it follows the axis.
export const axisLabelFrom = (raw: unknown, kind: DrawingKind): DrawingOptions['axisLabel'] =>
  raw === 'shown' || raw === 'hidden'
    ? raw
    : typeof raw !== 'boolean' || raw === (AXIS_ALWAYS[kind] !== undefined)
      ? undefined
      : raw
        ? 'shown'
        : 'hidden'
export function axisLabelsOf(
  d: Drawing,
  selected: boolean,
  axisOn: boolean // the "Drawing labels" option of the price axis
): { prices: number[]; times: number[] } {
  const always = AXIS_ALWAYS[d.kind]
  const def = KINDS[d.kind]
  const own = d.options?.axisLabel
  const allowed = own ? own === 'shown' : axisOn
  const kept = hasAxisLabel(d.kind) && (own === 'shown' || always !== undefined)
  if (!allowed || !(selected || kept)) return { prices: [], times: [] }
  if (always) {
    const p = d.points[0]
    return {
      prices: p && always !== 'time' ? [p.price] : [],
      times: p && always !== 'price' ? [p.time] : []
    }
  }
  if (def.freehand || d.points.length > AXIS_MAX_POINTS) return { prices: [], times: [] }
  return {
    prices: def.anchor === 'x' ? [] : d.points.map((p) => p.price),
    times: def.anchor === 'y' || !selected ? [] : d.points.map((p) => p.time)
  }
}

// Tools whose ⚙ panel has a Coordinates section (price / time of each point typed in)
const COORD_KINDS = new Set<DrawingKind>([
  'trend',
  'ray',
  'infoLine',
  'extLine',
  'trendAngle',
  'hline',
  'hray',
  'vline',
  'crossLine',
  'priceLabel'
])
export const hasCoordinates = (kind: DrawingKind): boolean => COORD_KINDS.has(kind)

// Line width of a new drawing of this kind (before its saved defaults or active template)
export const defaultWidthOf = (kind: DrawingKind): number =>
  KINDS[kind].defaultWidth ?? (KINDS[kind].category === 'fib' ? 1 : 2)

export function isDrawingKind(value: string): value is DrawingKind {
  return Object.prototype.hasOwnProperty.call(KINDS, value)
}
