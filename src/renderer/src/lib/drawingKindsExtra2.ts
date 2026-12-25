import type { Drawing, DrawingKind } from '../../../shared/drawings'
import type { KindDef } from './drawingKinds'
import { isLightTheme } from './chartTheme'
import { TOOL_ICONS } from './toolIcons'
import { distanceToSegment } from './drawingGeometry'
import {
  UI_FONT,
  boundsOf,
  dashedLine,
  fmtPrice,
  rayEnd,
  rectDistance,
  segment,
  withAlpha,
  wrapText,
  type Bounds,
  type Env,
  type PaneSize,
  type PxPoint
} from './drawingPaint'
import { segDistance, type Seg } from './drawingKindsExtra'

// Annotations, fib fans / arcs / circles / wedge / pitchfan, Gann and cycle tools (v3.42)

const base = {
  anchor: 'xy',
  drag: 'free',
  handles: (_size: PaneSize, px: PxPoint[]) => px
} as const

// ---------- Annotations ----------

export const ANN_FONT = `13px ${UI_FONT}`
const ANN_LINE = 17
const ANN_PAD = 6
const ANN_MAX = 260
const ANN_MIN = 80

let measureCtx: CanvasRenderingContext2D | null = null
function measure(): CanvasRenderingContext2D {
  if (!measureCtx) {
    measureCtx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D
  }
  measureCtx.font = ANN_FONT
  return measureCtx
}

// Lines of a note (wrapped at ANN_MAX pixels) and the size of its box
const blocks = new Map<string, { lines: string[]; w: number; h: number }>()
function block(text: string | undefined): { lines: string[]; w: number; h: number } {
  const key = text ?? ''
  const hit = blocks.get(key)
  if (hit) return hit
  if (blocks.size > 300) blocks.clear()
  const value = layoutBlock(key)
  blocks.set(key, value)
  return value
}

function layoutBlock(text: string): { lines: string[]; w: number; h: number } {
  const ctx = measure()
  const lines = wrapText(ctx, text, ANN_MAX - ANN_PAD * 2)
  const w = Math.max(ANN_MIN, ...lines.map((l) => ctx.measureText(l).width + ANN_PAD * 2))
  return { lines, w: Math.min(ANN_MAX, w), h: lines.length * ANN_LINE + ANN_PAD * 2 }
}

function writeLines(
  ctx: CanvasRenderingContext2D,
  box: Bounds,
  lines: string[],
  color: string,
  align: CanvasTextAlign = 'left'
): void {
  ctx.font = ANN_FONT
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'top'
  const x = align === 'center' ? (box.minX + box.maxX) / 2 : box.minX + ANN_PAD
  lines.forEach((l, i) => ctx.fillText(l, x, box.minY + ANN_PAD + i * ANN_LINE + 1))
}

function roundRect(ctx: CanvasRenderingContext2D, b: Bounds, r: number): void {
  ctx.beginPath()
  ctx.roundRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY, r)
}

const boxAt = (x: number, y: number, w: number, h: number): Bounds => ({
  minX: x,
  minY: y,
  maxX: x + w,
  maxY: y + h
})

// Pixel row just above the high of the bar at `time` (anchored text, signpost), else the point itself
function aboveBar(px: PxPoint, d: Drawing, env: Env): number {
  const i = env.indexOf(d.points[0].time)
  const c = i === null ? undefined : env.candles()[i]
  const y = c ? env.yAt(c.high) : null
  return y ?? px.y
}

interface TextKind {
  box: (px: PxPoint[], d: Drawing, env: Env) => Bounds
}

function annotation(
  id: DrawingKind,
  icon: string,
  label: KindDef['label'],
  clicks: number,
  t: TextKind & {
    paint: (ctx: CanvasRenderingContext2D, px: PxPoint[], d: Drawing, box: Bounds, env: Env) => void
    anchor?: 'xy' | 'x'
    extra?: (px: PxPoint[], d: Drawing, env: Env) => PxPoint[]
  }
): KindDef {
  return {
    ...base,
    id,
    icon,
    label,
    category: 'text',
    clicks,
    minPoints: clicks,
    hasText: true,
    settings: ['color'],
    anchor: t.anchor ?? 'xy',
    drag: t.anchor === 'x' ? 'horizontal' : 'free',
    draw: (ctx, _size, px, d, _sel, env) => {
      ctx.save()
      ctx.setLineDash([])
      t.paint(ctx, px, d, t.box(px, d, env), env)
      ctx.restore()
    },
    distance: (_size, px, x, y, d, env) => {
      const near = rectDistance(t.box(px, d, env), x, y)
      const pts = t.extra ? t.extra(px, d, env) : px
      return Math.min(near, ...pts.map((p) => Math.hypot(p.x - x, p.y - y) - 4))
    },
    bounds: (_size, px, d, env) => {
      const b = t.box(px, d, env)
      return boundsOf([
        { x: b.minX, y: b.minY },
        { x: b.maxX, y: b.maxY },
        ...(t.extra ? t.extra(px, d, env) : px)
      ])
    },
    textBox: (_size, px, d, env) => t.box(px, d, env),
    // Tied to a bar (anchored text, signpost): the handle sits under the text, not where the click was
    handles: (_size, px, d, env) => {
      if (t.anchor !== 'x') return px
      const b = t.box(px, d, env)
      return [{ x: px[0].x, y: b.maxY + 4 }]
    }
  }
}

const note = annotation('note', '🗒', 'kindNote', 1, {
  box: (px, d) => {
    const b = block(d.text)
    return boxAt(px[0].x + 14, px[0].y - b.h / 2, b.w, b.h)
  },
  paint: (ctx, px, d, box) => {
    const p = px[0]
    ctx.fillStyle = d.color
    ctx.fillRect(p.x - 5, p.y - 6, 10, 12)
    ctx.fillStyle = withAlpha('#ffffff', 0.6)
    ctx.fillRect(p.x - 3, p.y - 3, 6, 1)
    ctx.fillRect(p.x - 3, p.y, 6, 1)
    ctx.fillStyle = withAlpha(d.color, 0.9)
    roundRect(ctx, box, 4)
    ctx.fill()
    writeLines(ctx, box, block(d.text).lines, '#ffffff')
  }
})

const anchoredText = annotation('anchoredText', '⊤', 'kindAnchoredText', 1, {
  anchor: 'x',
  box: (px, d, env) => {
    const b = block(d.text)
    return boxAt(px[0].x - b.w / 2, aboveBar(px[0], d, env) - 10 - b.h, b.w, b.h)
  },
  paint: (ctx, _px, d, box) => writeLines(ctx, box, block(d.text).lines, d.color, 'center'),
  extra: () => []
})

const priceNote = annotation('priceNote', '💬', 'kindPriceNote', 2, {
  box: (px, d) => {
    const b = block(`${fmtPrice(d.points[0].price)}\n${d.text ?? ''}`)
    return boxAt(px[1].x, px[1].y - b.h / 2, b.w, b.h)
  },
  paint: (ctx, px, d, box) => {
    const [p, q] = px
    ctx.strokeStyle = d.color
    ctx.lineWidth = 1
    segment(ctx, p, { x: box.minX, y: q.y })
    ctx.fillStyle = d.color
    ctx.beginPath()
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = withAlpha(d.color, 0.15)
    roundRect(ctx, box, 4)
    ctx.fill()
    ctx.stroke()
    writeLines(ctx, box, block(`${fmtPrice(d.points[0].price)}\n${d.text ?? ''}`).lines, d.color)
  }
})

const callout = annotation('callout', '🗨', 'kindCallout', 2, {
  box: (px, d) => {
    const b = block(d.text)
    return boxAt(px[1].x - b.w / 2, px[1].y - b.h / 2, b.w, b.h)
  },
  paint: (ctx, px, d, box) => {
    const target = px[0]
    const cx = (box.minX + box.maxX) / 2
    const cy = (box.minY + box.maxY) / 2
    const ang = Math.atan2(target.y - cy, target.x - cx)
    const spread = 9
    const along = {
      x: Math.cos(ang + Math.PI / 2) * spread,
      y: Math.sin(ang + Math.PI / 2) * spread
    }
    ctx.fillStyle = d.color
    ctx.beginPath()
    ctx.moveTo(cx + along.x, cy + along.y)
    ctx.lineTo(target.x, target.y)
    ctx.lineTo(cx - along.x, cy - along.y)
    ctx.closePath()
    ctx.fill()
    roundRect(ctx, box, 6)
    ctx.fill()
    writeLines(ctx, box, block(d.text).lines, '#ffffff')
  }
})

const comment = annotation('comment', '💭', 'kindComment', 1, {
  box: (px, d) => {
    const b = block(d.text)
    return boxAt(px[0].x, px[0].y - 14 - b.h, b.w, b.h)
  },
  paint: (ctx, px, d, box) => {
    const p = px[0]
    ctx.fillStyle = withAlpha(d.color, 0.92)
    roundRect(ctx, box, 10)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(box.minX + 8, box.maxY - 1)
    ctx.lineTo(p.x, p.y)
    ctx.lineTo(box.minX + 22, box.maxY - 1)
    ctx.closePath()
    ctx.fill()
    writeLines(ctx, box, block(d.text).lines, '#ffffff')
  }
})

const pin = annotation('pin', '📍', 'kindPin', 1, {
  box: (px, d) => {
    const b = block(d.text)
    return boxAt(px[0].x - b.w / 2, px[0].y - 34 - b.h, b.w, b.h)
  },
  paint: (ctx, px, d, box) => {
    const p = px[0]
    ctx.strokeStyle = d.color
    ctx.lineWidth = 2
    segment(ctx, p, { x: p.x, y: p.y - 18 })
    ctx.fillStyle = d.color
    ctx.beginPath()
    ctx.arc(p.x, p.y - 22, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(p.x, p.y - 22, 2.5, 0, Math.PI * 2)
    ctx.fill()
    if (!d.text) return
    ctx.fillStyle = withAlpha(d.color, 0.9)
    roundRect(ctx, box, 4)
    ctx.fill()
    writeLines(ctx, box, block(d.text).lines, '#ffffff')
  },
  extra: (px) => [px[0], { x: px[0].x, y: px[0].y - 22 }]
})

const signpost = annotation('signpost', '⚑', 'kindSignpost', 1, {
  anchor: 'x',
  box: (px, d, env) => {
    const b = block(d.text)
    return boxAt(px[0].x - b.w / 2, aboveBar(px[0], d, env) - 40 - b.h, b.w, b.h)
  },
  paint: (ctx, px, d, box, env) => {
    const foot = aboveBar(px[0], d, env) - 4
    ctx.strokeStyle = d.color
    ctx.lineWidth = 2
    segment(ctx, { x: px[0].x, y: foot }, { x: px[0].x, y: box.maxY })
    ctx.fillStyle = d.color
    roundRect(ctx, box, 4)
    ctx.fill()
    writeLines(ctx, box, block(d.text).lines, '#ffffff', 'center')
  },
  extra: () => []
})

// Price label: the price of the point in a tag that points at it (no text to type)
function priceLabelBox(px: PxPoint[], d: Drawing): Bounds {
  const w = measure().measureText(fmtPrice(d.points[0].price)).width + ANN_PAD * 2
  return boxAt(px[0].x + 10, px[0].y - 11, w, 22)
}

const priceLabel: KindDef = {
  ...base,
  id: 'priceLabel',
  icon: '🏷',
  label: 'kindPriceLabel',
  category: 'text',
  clicks: 1,
  minPoints: 1,
  settings: ['color'],
  draw: (ctx, _size, px, d) => {
    const b = priceLabelBox(px, d)
    ctx.save()
    ctx.setLineDash([])
    ctx.fillStyle = d.color
    ctx.beginPath()
    ctx.moveTo(px[0].x, px[0].y)
    ctx.lineTo(b.minX, b.minY)
    ctx.lineTo(b.maxX, b.minY)
    ctx.lineTo(b.maxX, b.maxY)
    ctx.lineTo(b.minX, b.maxY)
    ctx.closePath()
    ctx.fill()
    ctx.font = ANN_FONT
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(fmtPrice(d.points[0].price), b.minX + ANN_PAD, px[0].y + 1)
    ctx.restore()
  },
  distance: (_size, px, x, y, d) =>
    rectDistance(boundsOf([px[0], ...corners(priceLabelBox(px, d))]), x, y),
  bounds: (_size, px, d) => boundsOf([px[0], ...corners(priceLabelBox(px, d))])
}

function corners(b: Bounds): PxPoint[] {
  return [
    { x: b.minX, y: b.minY },
    { x: b.maxX, y: b.maxY }
  ]
}

// Table: one row per line, cells separated by "|"
function tableLayout(text: string | undefined): {
  rows: string[][]
  cols: number[]
  w: number
  h: number
} {
  const ctx = measure()
  const rows = (text || ' ').split('\n').map((r) => r.split('|').map((c) => c.trim()))
  const n = Math.max(...rows.map((r) => r.length))
  const cols = Array.from({ length: n }, (_, i) =>
    Math.max(30, ...rows.map((r) => ctx.measureText(r[i] ?? '').width + ANN_PAD * 2))
  )
  return { rows, cols, w: cols.reduce((s, c) => s + c, 0), h: rows.length * (ANN_LINE + 4) }
}

const table = annotation('table', '▦', 'kindTable', 1, {
  box: (px, d) => {
    const l = tableLayout(d.text)
    return boxAt(px[0].x, px[0].y, Math.max(ANN_MIN, l.w), Math.max(ANN_LINE + 4, l.h))
  },
  paint: (ctx, _px, d, box) => {
    const l = tableLayout(d.text)
    ctx.fillStyle = withAlpha(d.color, 0.12)
    ctx.fillRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY)
    ctx.strokeStyle = d.color
    ctx.lineWidth = 1
    ctx.strokeRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY)
    ctx.font = ANN_FONT
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    const rowH = ANN_LINE + 4
    l.rows.forEach((r, i) => {
      const y = box.minY + i * rowH
      if (i > 0) segment(ctx, { x: box.minX, y }, { x: box.maxX, y })
      let x = box.minX
      l.cols.forEach((w, j) => {
        if (j > 0) segment(ctx, { x, y: box.minY }, { x, y: box.maxY })
        ctx.fillStyle =
          i === 0
            ? d.color
            : isLightTheme(document.documentElement.dataset.theme)
              ? '#131722'
              : '#d1d4dc'
        ctx.font = i === 0 ? `bold ${ANN_FONT}` : ANN_FONT
        ctx.fillText(r[j] ?? '', x + ANN_PAD, y + rowH / 2 + 1)
        x += w
      })
    })
  }
})

// ---------- Fibonacci: speed fan and arcs, circles, wedge, pitchfan ----------

const SPEED_LEVELS = [0.25, 0.382, 0.5, 0.618, 0.75, 1]
const ARC_LEVELS = [0.382, 0.5, 0.618, 0.786, 1]
const CIRCLE_LEVELS = [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618]
const FAN_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]
const LEVEL_COLORS = ['#f23645', '#ff9800', '#4caf50', '#089981', '#00bcd4', '#2962ff', '#9c27b0']
const levelColor = (i: number): string => LEVEL_COLORS[i % LEVEL_COLORS.length]

function speedRays(size: PaneSize, px: PxPoint[]): Seg[] {
  const [a, b] = px
  const out: Seg[] = []
  for (const l of SPEED_LEVELS) {
    out.push([a, rayEnd(size, a, b.x - a.x, (b.y - a.y) * l)])
    if (l !== 1) out.push([a, rayEnd(size, a, (b.x - a.x) * l, b.y - a.y)])
  }
  return out
}

const speedFan: KindDef = {
  ...base,
  id: 'speedFan',
  icon: TOOL_ICONS.speedFan,
  label: 'kindSpeedFan',
  category: 'fib',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, size, px) => {
    const [a, b] = px
    ctx.save()
    ctx.lineWidth = 1
    ctx.globalAlpha *= 0.5
    ctx.setLineDash([3, 3])
    ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y))
    ctx.restore()
    speedRays(size, px).forEach(([p, q], i) => {
      ctx.strokeStyle = levelColor(Math.floor(i / 2))
      segment(ctx, p, q)
    })
  },
  distance: (size, px, x, y) => segDistance(speedRays(size, px), x, y),
  bounds: (_size, px) => boundsOf(px)
}

function arcPath(
  ctx: CanvasRenderingContext2D,
  c: PxPoint,
  r: number,
  a0: number,
  a1: number
): void {
  ctx.beginPath()
  ctx.arc(c.x, c.y, Math.max(0.5, r), a0, a1)
  ctx.stroke()
}

const ringDistance = (c: PxPoint, radii: number[], x: number, y: number): number => {
  const dist = Math.hypot(x - c.x, y - c.y)
  return Math.min(...radii.map((r) => Math.abs(dist - r)))
}

const speedArcs: KindDef = {
  ...base,
  id: 'speedArcs',
  icon: '◠',
  label: 'kindSpeedArcs',
  category: 'fib',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, _size, px, d) => {
    const [a, b] = px
    const r = Math.hypot(b.x - a.x, b.y - a.y)
    const up = b.y < a.y // arcs open towards point 2
    dashedLine(ctx, a, b, d.color)
    ARC_LEVELS.forEach((l, i) => {
      ctx.strokeStyle = levelColor(i)
      arcPath(ctx, a, r * l, up ? Math.PI : 0, up ? Math.PI * 2 : Math.PI)
    })
  },
  distance: (_size, px, x, y) => {
    const [a, b] = px
    const line = segDistance([[a, b]], x, y)
    if (y < a.y !== b.y < a.y) return line // the arcs are on the side of point 2
    const r = Math.hypot(b.x - a.x, b.y - a.y)
    return Math.min(
      line,
      ringDistance(
        a,
        ARC_LEVELS.map((l) => r * l),
        x,
        y
      )
    )
  },
  bounds: (_size, px) => {
    const r = Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y)
    return { minX: px[0].x - r, maxX: px[0].x + r, minY: px[0].y - r, maxY: px[0].y + r }
  }
}

const fibCircles: KindDef = {
  ...base,
  id: 'fibCircles',
  icon: '◎',
  label: 'kindFibCircles',
  category: 'fib',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, _size, px, d) => {
    const [a, b] = px
    const r = Math.hypot(b.x - a.x, b.y - a.y)
    dashedLine(ctx, a, b, d.color)
    CIRCLE_LEVELS.forEach((l, i) => {
      ctx.strokeStyle = levelColor(i)
      arcPath(ctx, a, r * l, 0, Math.PI * 2)
    })
  },
  distance: (_size, px, x, y) => {
    const r = Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y)
    return ringDistance(
      px[0],
      CIRCLE_LEVELS.map((l) => r * l),
      x,
      y
    )
  },
  bounds: (_size, px) => {
    const r = Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y) * 1.618
    return { minX: px[0].x - r, maxX: px[0].x + r, minY: px[0].y - r, maxY: px[0].y + r }
  }
}

// Wedge: arcs around point 1, from the direction of point 2 to the direction of point 3
function wedgeAngles(px: PxPoint[]): { r: number; a0: number; a1: number } {
  const [c, p, q] = px
  const a0 = Math.atan2(p.y - c.y, p.x - c.x)
  let a1 = Math.atan2(q.y - c.y, q.x - c.x)
  if (a1 < a0) a1 += Math.PI * 2
  return { r: Math.hypot(p.x - c.x, p.y - c.y), a0, a1 }
}

const fibWedge: KindDef = {
  ...base,
  id: 'fibWedge',
  icon: '◔',
  label: 'kindFibWedge',
  category: 'fib',
  clicks: 3,
  minPoints: 3,
  draw: (ctx, _size, px, d) => {
    const c = px[0]
    const { r, a0, a1 } = wedgeAngles(px)
    const edge = (a: number): PxPoint => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) })
    ctx.beginPath()
    ctx.moveTo(c.x, c.y)
    ctx.arc(c.x, c.y, r, a0, a1)
    ctx.closePath()
    ctx.fillStyle = withAlpha(d.color, 0.06)
    ctx.fill()
    segment(ctx, c, edge(a0))
    segment(ctx, c, edge(a1))
    ARC_LEVELS.forEach((l, i) => {
      ctx.strokeStyle = levelColor(i)
      arcPath(ctx, c, r * l, a0, a1)
    })
  },
  distance: (_size, px, x, y) => {
    const { r, a0, a1 } = wedgeAngles(px)
    const c = px[0]
    const edge = (a: number): PxPoint => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) })
    const sides: Seg[] = [
      [c, edge(a0)],
      [c, edge(a1)]
    ]
    const turn = Math.PI * 2
    const at = (((Math.atan2(y - c.y, x - c.x) - a0) % turn) + turn) % turn
    const rings =
      at <= a1 - a0
        ? ringDistance(
            c,
            ARC_LEVELS.map((l) => r * l),
            x,
            y
          )
        : Infinity
    return Math.min(rings, segDistance(sides, x, y))
  },
  bounds: (_size, px) => {
    const { r } = wedgeAngles(px)
    return { minX: px[0].x - r, maxX: px[0].x + r, minY: px[0].y - r, maxY: px[0].y + r }
  }
}

function pitchfanRays(size: PaneSize, px: PxPoint[]): Seg[] {
  const [o, a, b] = px
  return FAN_LEVELS.map((l) => {
    const t = { x: a.x + (b.x - a.x) * l, y: a.y + (b.y - a.y) * l }
    return [o, rayEnd(size, o, t.x - o.x, t.y - o.y)] as Seg
  })
}

const pitchfan: KindDef = {
  ...base,
  id: 'pitchfan',
  icon: '⋔',
  label: 'kindPitchfan',
  category: 'fib',
  clicks: 3,
  minPoints: 3,
  draw: (ctx, size, px, d) => {
    dashedLine(ctx, px[1], px[2], d.color)
    pitchfanRays(size, px).forEach(([p, q], i) => {
      ctx.strokeStyle = levelColor(i)
      segment(ctx, p, q)
    })
  },
  distance: (size, px, x, y) => segDistance(pitchfanRays(size, px), x, y),
  bounds: (_size, px) => boundsOf(px)
}

// ---------- Gann ----------

const GANN_LEVELS = [0.25, 0.382, 0.5, 0.618, 0.75]

function gridLines(b: Bounds, levels: number[]): Seg[] {
  const w = b.maxX - b.minX
  const h = b.maxY - b.minY
  return levels.flatMap((l): Seg[] => [
    [
      { x: b.minX + w * l, y: b.minY },
      { x: b.minX + w * l, y: b.maxY }
    ],
    [
      { x: b.minX, y: b.minY + h * l },
      { x: b.maxX, y: b.minY + h * l }
    ]
  ])
}

function frame(ctx: CanvasRenderingContext2D, b: Bounds, color: string): void {
  ctx.fillStyle = withAlpha(color, 0.06)
  ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY)
  ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY)
}

function thinLines(ctx: CanvasRenderingContext2D, segs: Seg[]): void {
  ctx.save()
  ctx.lineWidth = 1
  ctx.globalAlpha *= 0.7
  for (const [a, b] of segs) segment(ctx, a, b)
  ctx.restore()
}

const boxEdges = (b: Bounds): Seg[] => {
  const tl = { x: b.minX, y: b.minY }
  const tr = { x: b.maxX, y: b.minY }
  const bl = { x: b.minX, y: b.maxY }
  const br = { x: b.maxX, y: b.maxY }
  return [
    [tl, tr],
    [tr, br],
    [br, bl],
    [bl, tl]
  ]
}

const gannBox: KindDef = {
  ...base,
  id: 'gannBox',
  icon: '⊞',
  label: 'kindGannBox',
  category: 'gann',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, _size, px, d) => {
    const b = boundsOf(px)
    frame(ctx, b, d.color)
    thinLines(ctx, gridLines(b, GANN_LEVELS))
    thinLines(ctx, [
      [px[0], px[1]],
      [
        { x: px[0].x, y: px[1].y },
        { x: px[1].x, y: px[0].y }
      ]
    ])
  },
  distance: (_size, px, x, y) => segDistance(boxEdges(boundsOf(px)), x, y),
  bounds: (_size, px) => boundsOf(px)
}

// Lines of a Gann square: quarters, both diagonals, and the 1x2 / 2x1 angles from point 1
function squareLines(a: PxPoint, b: PxPoint): Seg[] {
  const bx = boundsOf([a, b])
  return [
    ...gridLines(bx, [0.25, 0.5, 0.75]),
    [a, b],
    [
      { x: a.x, y: b.y },
      { x: b.x, y: a.y }
    ],
    [a, { x: b.x, y: (a.y + b.y) / 2 }],
    [a, { x: (a.x + b.x) / 2, y: b.y }]
  ]
}

const gannSquare: KindDef = {
  ...base,
  id: 'gannSquare',
  icon: '⊠',
  label: 'kindGannSquare',
  category: 'gann',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, _size, px, d) => {
    frame(ctx, boundsOf(px), d.color)
    thinLines(ctx, squareLines(px[0], px[1]))
  },
  distance: (_size, px, x, y) => segDistance(boxEdges(boundsOf(px)), x, y),
  bounds: (_size, px) => boundsOf(px)
}

// Fixed square: as wide as the drag, as tall as it is wide on screen (point 2 only gives the size and direction)
function fixedCorner(px: PxPoint[]): PxPoint {
  const [a, b] = px
  const side = Math.abs(b.x - a.x)
  return { x: b.x, y: a.y + (b.y < a.y ? -side : side) }
}

const gannSquareFixed: KindDef = {
  ...base,
  id: 'gannSquareFixed',
  icon: '⊡',
  label: 'kindGannSquareFixed',
  category: 'gann',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, _size, px, d) => {
    const c = fixedCorner(px)
    frame(ctx, boundsOf([px[0], c]), d.color)
    thinLines(ctx, squareLines(px[0], c))
  },
  distance: (_size, px, x, y) => segDistance(boxEdges(boundsOf([px[0], fixedCorner(px)])), x, y),
  bounds: (_size, px) => boundsOf([px[0], fixedCorner(px)]),
  handles: (_size, px) => [px[0], fixedCorner(px)]
}

// Gann fan: angles from point 1, the 1x1 going through point 2
const FAN_RATIOS: [number, string][] = [
  [8, '8x1'],
  [4, '4x1'],
  [3, '3x1'],
  [2, '2x1'],
  [1, '1x1'],
  [1 / 2, '1x2'],
  [1 / 3, '1x3'],
  [1 / 4, '1x4'],
  [1 / 8, '1x8']
]

function gannFanRays(size: PaneSize, px: PxPoint[]): Seg[] {
  const [a, b] = px
  return FAN_RATIOS.map(([r]) => [a, rayEnd(size, a, b.x - a.x, (b.y - a.y) * r)] as Seg)
}

const gannFan: KindDef = {
  ...base,
  id: 'gannFan',
  icon: TOOL_ICONS.gannFan,
  label: 'kindGannFan',
  category: 'gann',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, size, px) => {
    const rays = gannFanRays(size, px)
    ctx.save()
    ctx.font = `11px ${UI_FONT}`
    ctx.textBaseline = 'bottom'
    rays.forEach(([p, q], i) => {
      ctx.strokeStyle = levelColor(i)
      ctx.fillStyle = levelColor(i)
      segment(ctx, p, q)
      const lx = p.x + (q.x - p.x) * 0.85
      const ly = p.y + (q.y - p.y) * 0.85
      ctx.fillText(FAN_RATIOS[i][1], lx + 3, ly - 2)
    })
    ctx.restore()
  },
  distance: (size, px, x, y) => segDistance(gannFanRays(size, px), x, y),
  bounds: (_size, px) => boundsOf(px)
}

// ---------- Cycles ----------

// Positions repeated every (x2 - x1) pixels from point 1 to the right edge: those on screen (at most 200)
function repeats(size: PaneSize, px: PxPoint[]): number[] {
  const step = Math.abs(px[1].x - px[0].x)
  const first = Math.min(px[0].x, px[1].x)
  if (step < 3) return [first]
  const out: number[] = []
  const from = first + Math.max(0, Math.floor(-first / step)) * step
  for (let x = from; x <= size.width && out.length < 200; x += step) out.push(x)
  return out
}

const cyclicLines: KindDef = {
  ...base,
  id: 'cyclicLines',
  icon: '⦀',
  label: 'kindCyclicLines',
  category: 'cycles',
  clicks: 2,
  minPoints: 2,
  anchor: 'x',
  drag: 'horizontal',
  draw: (ctx, size, px) => {
    for (const x of repeats(size, px)) segment(ctx, { x, y: 0 }, { x, y: size.height })
  },
  distance: (size, px, x) => Math.min(...repeats(size, px).map((v) => Math.abs(v - x))),
  bounds: (size, px) => ({ minX: px[0].x, maxX: px[1].x, minY: 0, maxY: size.height }),
  handles: (size, px) => px.map((p) => ({ x: p.x, y: size.height / 2 }))
}

const timeCycles: KindDef = {
  ...base,
  id: 'timeCycles',
  icon: '⌒',
  label: 'kindTimeCycles',
  category: 'cycles',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, size, px, d) => {
    const xs = repeats(size, px)
    const step = Math.abs(px[1].x - px[0].x)
    const ry = Math.abs(px[1].y - px[0].y) || step / 2
    const y = px[0].y
    for (const x of xs) {
      ctx.beginPath()
      ctx.ellipse(x + step / 2, y, step / 2, ry, 0, Math.PI, Math.PI * 2)
      ctx.fillStyle = withAlpha(d.color, 0.05)
      ctx.fill()
      ctx.stroke()
    }
  },
  distance: (size, px, x, y) => {
    const step = Math.abs(px[1].x - px[0].x)
    const ry = Math.abs(px[1].y - px[0].y) || step / 2
    if (step < 3) return Infinity
    let best = Infinity
    for (const x0 of repeats(size, px)) {
      const cx = x0 + step / 2
      const nx = (x - cx) / (step / 2)
      const ny = (y - px[0].y) / ry
      if (y <= px[0].y + 2)
        best = Math.min(best, Math.abs(Math.hypot(nx, ny) - 1) * Math.min(step / 2, ry))
    }
    return best
  },
  bounds: (_size, px) => {
    const step = Math.abs(px[1].x - px[0].x)
    const ry = Math.abs(px[1].y - px[0].y) || step / 2
    return { minX: px[0].x, maxX: px[1].x, minY: px[0].y - ry, maxY: px[0].y }
  }
}

// Sine line through point 1 (top or bottom of a wave) and point 2 (the opposite half a period later)
function sinePoints(size: PaneSize, px: PxPoint[]): PxPoint[] {
  const [a, b] = px
  const period = b.x - a.x
  if (Math.abs(period) < 2) return [a, b]
  const midY = (a.y + b.y) / 2
  const amp = (a.y - b.y) / 2
  const out: PxPoint[] = []
  for (let x = 0; x <= size.width; x += 3)
    out.push({ x, y: midY + amp * Math.cos((Math.PI * (x - a.x)) / period) })
  return out
}

const sineLine: KindDef = {
  ...base,
  id: 'sineLine',
  icon: '∿',
  label: 'kindSineLine',
  category: 'cycles',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, size, px) => {
    const pts = sinePoints(size, px)
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (const p of pts) ctx.lineTo(p.x, p.y)
    ctx.stroke()
  },
  distance: (size, px, x, y) => {
    const pts = sinePoints(size, px)
    let best = Infinity
    for (let i = 1; i < pts.length; i++)
      best = Math.min(best, distanceToSegment(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y))
    return best
  },
  bounds: (_size, px) => boundsOf(px)
}

export const EXTRA_KINDS_B = {
  note,
  anchoredText,
  priceNote,
  callout,
  comment,
  pin,
  signpost,
  priceLabel,
  table,
  speedFan,
  speedArcs,
  fibCircles,
  fibWedge,
  pitchfan,
  gannBox,
  gannSquare,
  gannSquareFixed,
  gannFan,
  cyclicLines,
  timeCycles,
  sineLine
} satisfies Partial<Record<DrawingKind, KindDef>>
