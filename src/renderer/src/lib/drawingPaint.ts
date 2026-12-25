import type { Drawing } from '../../../shared/drawings'
import type { Candle } from '../../../shared/types'
import { distanceToSegment } from './drawingGeometry'
import { axisBig, formatPriceChange } from './format'
import { smallPrice } from '../../../shared/smallPrice'

// Types and painting helpers shared by every kind of drawing (lib/drawingKinds.ts, lib/drawingKindsExtra.ts)

export const UI_FONT = `system-ui, 'Segoe UI', sans-serif` // of the texts written on the canvas
export const PATTERN_FONT = `bold 12px ${UI_FONT}`
export const DEFAULT_DOWN_COLOR = '#f23645'

// Results computed from the bars (volume profile, regression...) kept until the bars change: a paint happens at every
// mouse move, and these walk hundreds of bars
const byCandles = new WeakMap<Candle[], Map<string, unknown>>()
export function memoOnCandles<T>(candles: Candle[], key: string, compute: () => T): T {
  const last = candles[candles.length - 1]
  const full = `${key}|${candles.length}|${last?.time ?? 0}|${last?.close ?? 0}|${last?.volume ?? 0}`
  let cache = byCandles.get(candles)
  if (!cache) {
    cache = new Map()
    byCandles.set(candles, cache)
  }
  if (cache.has(full)) return cache.get(full) as T
  if (cache.size > 200) cache.clear()
  const value = compute()
  cache.set(full, value)
  return value
}

export interface PxPoint {
  x: number
  y: number
}

export interface PaneSize {
  width: number
  height: number
}

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

// What a drawing may ask the chart while it is painted / hit-tested
export interface Env {
  yAt: (price: number) => number | null // price -> pixel (follows log scale / manual range)
  spanOf: (t0: number, t1: number) => { bars: number; seconds: number } | null // between the bars of two times
  candles: () => Candle[] // bars on screen (real prices)
  logicalOf: (time: number) => number | null // bar position of a time (rounded, may be beyond the data)
  indexOf: (time: number) => number | null // same, limited to the loaded bars
  barOf: (time: number) => number | null // the loaded bar that holds this time (the first one when it is older)
  visible: () => { from: number; to: number } | null // bar positions at the edges of the pane
  xOfIndex: (i: number) => number | null // bar position -> pixel
  logScale: () => boolean // the price axis is logarithmic
}

export function boundsOf(points: PxPoint[]): Bounds {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys)
  }
}

// Distance from a point to a rectangle (0 inside)
export function rectDistance(b: Bounds, x: number, y: number): number {
  return Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minY - y, 0, y - b.maxY))
}

export function polylineDistance(px: PxPoint[], x: number, y: number): number {
  let best = Infinity
  for (let i = 1; i < px.length; i++) {
    best = Math.min(best, distanceToSegment(x, y, px[i - 1].x, px[i - 1].y, px[i].x, px[i].y))
  }
  return best
}

// #rrggbb(aa) with an opacity on top of its own (other colour syntaxes are returned as they are)
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const a = m[2] ? (parseInt(m[2], 16) / 255) * alpha : alpha
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.round(a * 1000) / 1000})`
}

// Dash pattern of a drawing (solid / dashed / dotted: dots rely on the round line caps)
export function dashOf(d: Drawing): number[] {
  const w = d.lineWidth
  switch (d.options?.lineStyle) {
    case 'dashed':
      return [w * 4 + 2, w * 3]
    case 'dotted':
      return [0.1, w * 2.5 + 2]
    default:
      return []
  }
}

// Price with a sensible number of decimals; large numbers as on the price axis (123,457, 3.012T)
export function fmtPrice(v: number): string {
  const a = Math.abs(v)
  return axisBig(v) ?? smallPrice(v) ?? v.toFixed(a >= 10 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 5 : 8)
}

export function fmtDuration(seconds: number): string {
  const s = Math.abs(seconds)
  const days = Math.floor(s / 86400)
  const hours = Math.floor((s % 86400) / 3600)
  const mins = Math.floor((s % 3600) / 60)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${mins}m`
  return `${mins}m`
}

export function segment(ctx: CanvasRenderingContext2D, a: PxPoint, b: PxPoint): void {
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
}

export function polyline(ctx: CanvasRenderingContext2D, px: PxPoint[]): void {
  ctx.beginPath()
  ctx.moveTo(px[0].x, px[0].y)
  for (let i = 1; i < px.length; i++) ctx.lineTo(px[i].x, px[i].y)
  ctx.stroke()
}

export function arrowHead(
  ctx: CanvasRenderingContext2D,
  from: PxPoint,
  to: PxPoint,
  size = 7
): void {
  const ang = Math.atan2(to.y - from.y, to.x - from.x)
  ctx.beginPath()
  ctx.moveTo(to.x, to.y)
  ctx.lineTo(to.x - size * Math.cos(ang - 0.4), to.y - size * Math.sin(ang - 0.4))
  ctx.moveTo(to.x, to.y)
  ctx.lineTo(to.x - size * Math.cos(ang + 0.4), to.y - size * Math.sin(ang + 0.4))
  ctx.stroke()
}

export const mid = (a: PxPoint, b: PxPoint): PxPoint => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

// Where a half-line starting at `a` and going in direction (dx, dy) leaves the pane
export function rayEnd(size: PaneSize, a: PxPoint, dx: number, dy: number): PxPoint {
  if (dx === 0 && dy === 0) return a
  const tx = dx > 0 ? (size.width - a.x) / dx : dx < 0 ? -a.x / dx : Infinity
  const ty = dy > 0 ? (size.height - a.y) / dy : dy < 0 ? -a.y / dy : Infinity
  const t = Math.max(0, Math.min(tx, ty))
  return { x: a.x + dx * t, y: a.y + dy * t }
}

// A point is a "high" when it sits above its neighbours on screen: its label goes above it, otherwise below
export function isHigh(px: PxPoint[], i: number): boolean {
  const y = px[i].y
  const prev = i > 0 ? px[i - 1].y : null
  const next = i < px.length - 1 ? px[i + 1].y : null
  return (prev === null || y < prev) && (next === null || y < next)
}

export function labelPoints(
  ctx: CanvasRenderingContext2D,
  px: PxPoint[],
  labels: string[],
  color: string
): void {
  ctx.font = PATTERN_FONT
  ctx.textAlign = 'center'
  ctx.fillStyle = color
  px.forEach((p, i) => {
    const text = labels[i]
    if (!text) return
    const high = isHigh(px, i)
    ctx.textBaseline = high ? 'bottom' : 'top'
    ctx.fillText(text, p.x, p.y + (high ? -6 : 6))
  })
}

export function fillPolygon(
  ctx: CanvasRenderingContext2D,
  pts: PxPoint[],
  color: string,
  alpha: number
): void {
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
  ctx.fillStyle = withAlpha(color, alpha)
  ctx.fill()
}

export function dashedLine(
  ctx: CanvasRenderingContext2D,
  a: PxPoint,
  b: PxPoint,
  color: string
): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 1
  ctx.setLineDash([4, 4])
  segment(ctx, a, b)
  ctx.restore()
}

// Cuts the text into lines that fit the width (words first, characters for words wider than the box)
export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(' ')) {
      const candidate = line === '' ? word : `${line} ${word}`
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate
        continue
      }
      if (line !== '') out.push(line) // `line` takes the last chunk of the word below
      let chunk = ''
      for (const ch of word) {
        if (chunk !== '' && ctx.measureText(chunk + ch).width > maxWidth) {
          out.push(chunk)
          chunk = ch
        } else {
          chunk += ch
        }
      }
      line = chunk
    }
    out.push(line)
  }
  return out
}

// A filled box with lines of text (white on the drawing's color), kept inside the pane
export function tag(
  ctx: CanvasRenderingContext2D,
  size: PaneSize,
  at: PxPoint,
  lines: string[],
  color: string,
  place: 'above' | 'below' | 'right' = 'above'
): Bounds {
  ctx.save()
  ctx.font = `12px ${UI_FONT}`
  ctx.setLineDash([])
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 12
  const h = lines.length * 16 + 6
  const rawX = place === 'right' ? at.x + 8 : at.x - w / 2
  const rawY = place === 'above' ? at.y - h - 8 : place === 'below' ? at.y + 8 : at.y - h / 2
  const x = Math.max(2, Math.min(rawX, size.width - w - 2))
  const y = Math.max(2, Math.min(rawY, size.height - h - 2))
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  lines.forEach((l, i) => ctx.fillText(l, x + 6, y + 3 + 8 + i * 16))
  ctx.restore()
  return { minX: x, minY: y, maxX: x + w, maxY: y + h }
}

export const pctText = (from: number, to: number): string => {
  const pct = from !== 0 ? ((to - from) / Math.abs(from)) * 100 : 0
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`
}

export const deltaText = (from: number, to: number): string => {
  const dlt = to - from
  return `${dlt >= 0 ? '+' : ''}${formatPriceChange(dlt, to)} (${pctText(from, to)})`
}

// Both ends on their bars: the count and the duration agree
export const barsText = (env: Env, t0: number, t1: number): string => {
  const span = env.spanOf(t0, t1)
  return span ? `${span.bars} bars, ${fmtDuration(span.seconds)}` : ''
}
