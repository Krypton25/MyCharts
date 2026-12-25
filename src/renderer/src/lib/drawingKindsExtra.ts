import { TOOL_ICONS } from './toolIcons'
import type { DrawingKind } from '../../../shared/drawings'
import type { KindDef } from './drawingKinds'
import { distanceToSegment } from './drawingGeometry'
import {
  DEFAULT_DOWN_COLOR,
  arrowHead,
  barsText,
  boundsOf,
  dashedLine,
  deltaText,
  fillPolygon,
  labelPoints,
  memoOnCandles,
  mid,
  pctText,
  polyline,
  polylineDistance,
  rayEnd,
  rectDistance,
  segment,
  tag,
  withAlpha,
  type Env,
  type PaneSize,
  type PxPoint
} from './drawingPaint'

// Drawing tools added in v3.42 (lines, channels, pitchfork variants, measures, forecasts, Elliott combinations,
// annotations, fib fans / arcs / circles, Gann, cycles). Merged into KINDS by lib/drawingKinds.ts.

type Seg = [PxPoint, PxPoint]

const segDistance = (segs: Seg[], x: number, y: number): number =>
  segs.reduce(
    (best, [a, b]) => Math.min(best, distanceToSegment(x, y, a.x, a.y, b.x, b.y)),
    Infinity
  )

// The whole line through a and b, edge to edge of the pane
function fullLine(size: PaneSize, a: PxPoint, b: PxPoint): Seg {
  const dx = b.x - a.x
  const dy = b.y - a.y
  return [rayEnd(size, a, -dx, -dy), rayEnd(size, a, dx, dy)]
}

// Angle of a segment on screen, in degrees (up = positive)
const angleDeg = (a: PxPoint, b: PxPoint): number =>
  (Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI

const base = {
  anchor: 'xy',
  drag: 'free',
  handles: (_size: PaneSize, px: PxPoint[]) => px
} as const

// ---------- Lines ----------

const extLine: KindDef = {
  ...base,
  id: 'extLine',
  icon: '⟷',
  label: 'kindExtLine',
  category: 'lines',
  clicks: 2,
  minPoints: 2,
  labelMode: 'line',
  draw: (ctx, size, px) => {
    const [a, b] = fullLine(size, px[0], px[1])
    segment(ctx, a, b)
  },
  distance: (size, px, x, y) => segDistance([fullLine(size, px[0], px[1])], x, y),
  bounds: (_size, px) => boundsOf(px)
}

const infoLine: KindDef = {
  ...base,
  id: 'infoLine',
  icon: 'ⓘ',
  label: 'kindInfoLine',
  category: 'lines',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, size, px, d, _sel, env) => {
    segment(ctx, px[0], px[1])
    const [p0, p1] = d.points
    tag(
      ctx,
      size,
      px[1],
      [
        deltaText(p0.price, p1.price),
        barsText(env, p0.time, p1.time),
        `${angleDeg(px[0], px[1]).toFixed(1)}°`
      ],
      d.color,
      px[1].y < px[0].y ? 'above' : 'below'
    )
  },
  distance: (_size, px, x, y) => segDistance([[px[0], px[1]]], x, y),
  bounds: (_size, px) => boundsOf(px)
}

const trendAngle: KindDef = {
  ...base,
  id: 'trendAngle',
  icon: '∠',
  label: 'kindTrendAngle',
  category: 'lines',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, size, px, d) => {
    const [a, b] = px
    segment(ctx, a, b)
    const len = Math.min(80, Math.max(30, Math.hypot(b.x - a.x, b.y - a.y) / 2))
    const dir = b.x >= a.x ? 1 : -1
    dashedLine(ctx, a, { x: a.x + dir * len, y: a.y }, d.color)
    const ang = Math.atan2(b.y - a.y, b.x - a.x)
    const flat = dir > 0 ? 0 : Math.PI
    ctx.save()
    ctx.setLineDash([])
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(a.x, a.y, len * 0.6, Math.min(flat, ang), Math.max(flat, ang))
    ctx.stroke()
    ctx.restore()
    tag(
      ctx,
      size,
      { x: a.x + dir * (len + 20), y: a.y },
      [`${angleDeg(a, b).toFixed(1)}°`],
      d.color,
      'right'
    )
  },
  distance: (_size, px, x, y) => segDistance([[px[0], px[1]]], x, y),
  bounds: (_size, px) => boundsOf(px)
}

const crossLine: KindDef = {
  ...base,
  id: 'crossLine',
  icon: '┼',
  label: 'kindCrossLine',
  category: 'lines',
  clicks: 1,
  minPoints: 1,
  draw: (ctx, size, px) => {
    const p = px[0]
    segment(ctx, { x: 0, y: p.y }, { x: size.width, y: p.y })
    segment(ctx, { x: p.x, y: 0 }, { x: p.x, y: size.height })
  },
  distance: (_size, px, x, y) => Math.min(Math.abs(y - px[0].y), Math.abs(x - px[0].x)),
  bounds: (_size, px) => ({
    minX: px[0].x - 10,
    maxX: px[0].x + 10,
    minY: px[0].y - 10,
    maxY: px[0].y + 10
  })
}

const arrowLine: KindDef = {
  ...base,
  id: 'arrowLine',
  icon: '→',
  label: 'kindArrowLine',
  category: 'shapes',
  clicks: 2,
  minPoints: 2,
  labelMode: 'line',
  draw: (ctx, _size, px, d) => {
    segment(ctx, px[0], px[1])
    ctx.setLineDash([])
    arrowHead(ctx, px[0], px[1], 8 + d.lineWidth * 2)
  },
  distance: (_size, px, x, y) => segDistance([[px[0], px[1]]], x, y),
  bounds: (_size, px) => boundsOf(px)
}

// S-shaped curve: from point 1 to point 3, bending through point 2 and its mirror
function doubleCurvePoints(px: PxPoint[]): PxPoint[] {
  const [a, c1, b] = px
  const m = mid(a, b)
  const c2 = { x: 2 * m.x - c1.x, y: 2 * m.y - c1.y }
  const out: PxPoint[] = []
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const u = 1 - t
    out.push({
      x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
      y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y
    })
  }
  return out
}

const doubleCurve: KindDef = {
  ...base,
  id: 'doubleCurve',
  icon: TOOL_ICONS.doubleCurve,
  label: 'kindDoubleCurve',
  category: 'shapes',
  clicks: 3,
  minPoints: 3,
  draw: (ctx, _size, px) => polyline(ctx, doubleCurvePoints(px)),
  distance: (_size, px, x, y) => polylineDistance(doubleCurvePoints(px), x, y),
  bounds: (_size, px) => boundsOf([...doubleCurvePoints(px), ...px])
}

// ---------- Channels ----------

interface Regression {
  x0: number
  x1: number
  c0: number // centre line, in price, at the first and last bar
  c1: number
  dev: number // standard deviation of the closes around the line
  log: boolean // these three are logarithms of prices
}

// Least-squares line of the closes between the two times, with the spread around it
function regressionOf(t0: number, t1: number, env: Env): Regression | null {
  const fit = memoOnCandles(env.candles(), `reg|${t0}|${t1}|${env.logScale()}`, () =>
    fitCloses(t0, t1, env)
  )
  if (!fit) return null
  const x0 = env.xOfIndex(fit.a)
  const x1 = env.xOfIndex(fit.b)
  return x0 === null || x1 === null ? null : { ...fit, x0, x1 }
}

function fitCloses(
  t0: number,
  t1: number,
  env: Env
): { a: number; b: number; c0: number; c1: number; dev: number; log: boolean } | null {
  const a = env.barOf(Math.min(t0, t1))
  const b = env.barOf(Math.max(t0, t1))
  if (a === null || b === null || b - a < 2) return null
  const c = env.candles().slice(a, b + 1)
  const n = c.length
  const log = env.logScale() && c.every((bar) => bar.close > 0) // straight on the axis it is drawn on
  const ys = c.map((bar) => (log ? Math.log(bar.close) : bar.close))
  let sx = 0
  let sy = 0
  let sxy = 0
  let sxx = 0
  for (let k = 0; k < n; k++) {
    const y = ys[k]
    sx += k
    sy += y
    sxy += k * y
    sxx += k * k
  }
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx)
  const icpt = (sy - slope * sx) / n
  let ss = 0
  for (let k = 0; k < n; k++) ss += (ys[k] - (icpt + slope * k)) ** 2
  return { a, b, c0: icpt, c1: icpt + slope * (n - 1), dev: Math.sqrt(ss / n), log }
}

const REG_DEVS = 2

function regressionLines(px: PxPoint[], d: Parameters<KindDef['draw']>[3], env: Env): Seg[] | null {
  const r = regressionOf(d.points[0].time, d.points[1].time, env)
  if (!r) return null
  const at = (x: number, v: number): PxPoint | null => {
    const y = env.yAt(r.log ? Math.exp(v) : v)
    return y === null ? null : { x, y }
  }
  const out: Seg[] = []
  for (const k of [0, REG_DEVS, -REG_DEVS]) {
    const a = at(r.x0, r.c0 + k * r.dev)
    const b = at(r.x1, r.c1 + k * r.dev)
    if (!a || !b) return null
    out.push([a, b])
  }
  return px.length > 0 ? out : null
}

const regression: KindDef = {
  id: 'regression',
  onBar: true,
  icon: '⫽',
  label: 'kindRegression',
  category: 'lines',
  clicks: 2,
  minPoints: 2,
  anchor: 'x',
  drag: 'horizontal',
  draw: (ctx, _size, px, d, _sel, env) => {
    const lines = regressionLines(px, d, env)
    if (!lines) {
      dashedLine(ctx, px[0], px[1], d.color)
      return
    }
    const [centre, up, down] = lines
    fillPolygon(ctx, [up[0], up[1], down[1], down[0]], d.color, 0.1)
    segment(ctx, up[0], up[1])
    segment(ctx, down[0], down[1])
    ctx.save()
    ctx.setLineDash([6, 4])
    segment(ctx, centre[0], centre[1])
    ctx.restore()
  },
  distance: (_size, px, x, y, d, env) => {
    const lines = regressionLines(px, d, env)
    return lines ? segDistance(lines, x, y) : segDistance([[px[0], px[1]]], x, y)
  },
  bounds: (_size, px, d, env) => {
    const lines = regressionLines(px, d, env)
    return boundsOf(lines ? lines.flat() : px)
  },
  handles: (_size, px, d, env) => {
    const lines = regressionLines(px, d, env)
    return lines ? [lines[0][0], lines[0][1]] : px
  }
}

const flatChannel: KindDef = {
  ...base,
  id: 'flatChannel',
  icon: '⊿',
  label: 'kindFlatChannel',
  category: 'lines',
  clicks: 3,
  minPoints: 3,
  draw: (ctx, _size, px, d) => {
    const [a, b, c] = px
    const fa = { x: a.x, y: c.y }
    const fb = { x: b.x, y: c.y }
    fillPolygon(ctx, [a, b, fb, fa], d.color, 0.1)
    segment(ctx, a, b)
    segment(ctx, fa, fb)
  },
  distance: (_size, px, x, y) =>
    segDistance(
      [
        [px[0], px[1]],
        [
          { x: px[0].x, y: px[2].y },
          { x: px[1].x, y: px[2].y }
        ]
      ],
      x,
      y
    ),
  bounds: (_size, px) => boundsOf(px)
}

// Point 3 starts a second line with the opposite slope of the first, over the same width
function disjointSecond(px: PxPoint[]): Seg {
  const [a, b, c] = px
  return [c, { x: c.x + (b.x - a.x), y: c.y - (b.y - a.y) }]
}

const disjointChannel: KindDef = {
  ...base,
  id: 'disjointChannel',
  icon: '⋖',
  label: 'kindDisjointChannel',
  category: 'lines',
  clicks: 3,
  minPoints: 3,
  draw: (ctx, _size, px, d) => {
    const [c, e] = disjointSecond(px)
    fillPolygon(ctx, [px[0], px[1], e, c], d.color, 0.1)
    segment(ctx, px[0], px[1])
    segment(ctx, c, e)
  },
  distance: (_size, px, x, y) => segDistance([[px[0], px[1]], disjointSecond(px)], x, y),
  bounds: (_size, px) => boundsOf([...px, disjointSecond(px)[1]])
}

// ---------- Pitchforks ----------

type ForkVariant = 'andrews' | 'schiff' | 'modSchiff' | 'inside'

// Andrews: the median line goes from point 1 through the middle of points 2-3, with a parallel through each of them.
// Schiff: the median starts halfway (in price) between points 1 and 2; modified Schiff: halfway in time and price.
// Inside: the median of Andrews' pitchfork, with the side lines starting halfway from point 1.
function forkRays(size: PaneSize, px: PxPoint[], variant: ForkVariant): Seg[] {
  const [p0, p1, p2] = px
  const m = mid(p1, p2)
  const origin =
    variant === 'schiff'
      ? { x: p0.x, y: (p0.y + p1.y) / 2 }
      : variant === 'modSchiff'
        ? mid(p0, p1)
        : p0
  const dx = m.x - origin.x
  const dy = m.y - origin.y
  if (variant === 'inside') {
    const s1 = mid(p0, p1)
    const s2 = mid(p0, p2)
    return [
      [origin, rayEnd(size, origin, dx, dy)],
      [s1, rayEnd(size, s1, dx, dy)],
      [s2, rayEnd(size, s2, dx, dy)]
    ]
  }
  return [
    [origin, rayEnd(size, origin, dx, dy)],
    [p1, rayEnd(size, p1, dx, dy)],
    [p2, rayEnd(size, p2, dx, dy)]
  ]
}

function forkKind(
  id: 'pitchfork' | 'schiffPitchfork' | 'modSchiffPitchfork' | 'insidePitchfork',
  variant: ForkVariant,
  label: KindDef['label']
): KindDef {
  return {
    ...base,
    id,
    icon: 'Ψ',
    label,
    category: 'lines',
    clicks: 3,
    minPoints: 3,
    draw: (ctx, size, px, d) => {
      const [median, upper, lower] = forkRays(size, px, variant)
      fillPolygon(ctx, [upper[0], upper[1], lower[1], lower[0]], d.color, 0.1)
      segment(ctx, median[0], median[1])
      segment(ctx, upper[0], upper[1])
      segment(ctx, lower[0], lower[1])
      dashedLine(ctx, px[1], px[2], d.color)
      if (median[0] !== px[0]) dashedLine(ctx, px[0], median[0], d.color)
    },
    distance: (size, px, x, y) =>
      Math.min(segDistance(forkRays(size, px, variant), x, y), segDistance([[px[1], px[2]]], x, y)),
    bounds: (size, px) => boundsOf([...px, ...forkRays(size, px, variant).map((r) => r[1])])
  }
}

// ---------- Measures ----------

const priceRange: KindDef = {
  ...base,
  id: 'priceRange',
  icon: '↕',
  label: 'kindPriceRange',
  category: 'measure',
  clicks: 2,
  minPoints: 2,
  settings: ['color', 'width', 'style', 'down'],
  draw: (ctx, size, px, d) => {
    const [a, b] = px
    const [p0, p1] = d.points
    const col = p1.price >= p0.price ? d.color : (d.options?.downColor ?? DEFAULT_DOWN_COLOR)
    ctx.strokeStyle = col
    const bx = boundsOf(px)
    ctx.fillStyle = withAlpha(col, 0.12)
    ctx.fillRect(bx.minX, bx.minY, bx.maxX - bx.minX, bx.maxY - bx.minY)
    segment(ctx, { x: bx.minX, y: a.y }, { x: bx.maxX, y: a.y })
    segment(ctx, { x: bx.minX, y: b.y }, { x: bx.maxX, y: b.y })
    const mx = (a.x + b.x) / 2
    segment(ctx, { x: mx, y: a.y }, { x: mx, y: b.y })
    ctx.setLineDash([])
    arrowHead(ctx, { x: mx, y: a.y }, { x: mx, y: b.y })
    tag(
      ctx,
      size,
      { x: mx, y: b.y },
      [deltaText(p0.price, p1.price)],
      col,
      b.y < a.y ? 'above' : 'below'
    )
  },
  distance: (_size, px, x, y) => rectDistance(boundsOf(px), x, y),
  bounds: (_size, px) => boundsOf(px)
}

const dateRange: KindDef = {
  ...base,
  id: 'dateRange',
  icon: '↔',
  label: 'kindDateRange',
  category: 'measure',
  clicks: 2,
  minPoints: 2,
  draw: (ctx, size, px, d, _sel, env) => {
    const [a, b] = px
    const bx = boundsOf(px)
    ctx.fillStyle = withAlpha(d.color, 0.12)
    ctx.fillRect(bx.minX, bx.minY, bx.maxX - bx.minX, bx.maxY - bx.minY)
    segment(ctx, { x: a.x, y: bx.minY }, { x: a.x, y: bx.maxY })
    segment(ctx, { x: b.x, y: bx.minY }, { x: b.x, y: bx.maxY })
    const my = (a.y + b.y) / 2
    segment(ctx, { x: a.x, y: my }, { x: b.x, y: my })
    ctx.setLineDash([])
    arrowHead(ctx, { x: a.x, y: my }, { x: b.x, y: my })
    const [p0, p1] = d.points
    tag(
      ctx,
      size,
      { x: (a.x + b.x) / 2, y: bx.maxY },
      [barsText(env, p0.time, p1.time)],
      d.color,
      'below'
    )
  },
  distance: (_size, px, x, y) => rectDistance(boundsOf(px), x, y),
  bounds: (_size, px) => boundsOf(px)
}

// ---------- Forecasts ----------

const forecast: KindDef = {
  ...base,
  id: 'forecast',
  icon: '⇗',
  label: 'kindForecast',
  category: 'position',
  clicks: 2,
  minPoints: 2,
  settings: ['color', 'width', 'style', 'down'],
  draw: (ctx, size, px, d, _sel, env) => {
    const [p0, p1] = d.points
    const col = p1.price >= p0.price ? d.color : (d.options?.downColor ?? DEFAULT_DOWN_COLOR)
    ctx.strokeStyle = col
    ctx.fillStyle = col
    segment(ctx, px[0], px[1])
    ctx.setLineDash([])
    arrowHead(ctx, px[0], px[1], 10)
    ctx.beginPath()
    ctx.arc(px[0].x, px[0].y, 4, 0, Math.PI * 2)
    ctx.fill()
    tag(
      ctx,
      size,
      px[1],
      [deltaText(p0.price, p1.price), barsText(env, p0.time, p1.time)],
      col,
      px[1].y < px[0].y ? 'above' : 'below'
    )
  },
  distance: (_size, px, x, y) => segDistance([[px[0], px[1]]], x, y),
  bounds: (_size, px) => boundsOf(px)
}

// Multi-segment forecast: a path of several moves (one click each, right-click / double-click / Enter finishes);
// each leg takes the up or down color of its own move, the last point is the tip of the arrow, which shows the
// total change and duration from the first point
const forecastPath: KindDef = {
  ...base,
  id: 'forecastPath',
  icon: '⇝',
  label: 'kindForecastPath',
  category: 'position',
  clicks: 1000,
  minPoints: 2,
  variable: true,
  settings: ['color', 'width', 'style', 'down'],
  draw: (ctx, size, px, d, _sel, env) => {
    const pts = d.points
    const down = d.options?.downColor ?? DEFAULT_DOWN_COLOR
    const colorOf = (a: number, b: number): string =>
      pts[b].price >= pts[a].price ? d.color : down
    for (let i = 1; i < px.length; i++) {
      ctx.strokeStyle = colorOf(i - 1, i)
      segment(ctx, px[i - 1], px[i])
    }
    const n = px.length - 1
    const tip = colorOf(n - 1, n)
    ctx.save()
    ctx.setLineDash([])
    ctx.strokeStyle = tip
    ctx.fillStyle = tip
    arrowHead(ctx, px[n - 1], px[n], 10)
    ctx.fillStyle = colorOf(0, 1)
    ctx.beginPath()
    ctx.arc(px[0].x, px[0].y, 4, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 1; i < n; i++) {
      ctx.fillStyle = colorOf(i - 1, i)
      ctx.beginPath()
      ctx.arc(px[i].x, px[i].y, 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    const total = colorOf(0, n)
    tag(
      ctx,
      size,
      px[n],
      [deltaText(pts[0].price, pts[n].price), barsText(env, pts[0].time, pts[n].time)],
      total,
      px[n].y < px[n - 1].y ? 'above' : 'below'
    )
  },
  distance: (_size, px, x, y) => polylineDistance(px, x, y),
  bounds: (_size, px) => boundsOf(px)
}

// Ghost feed: made-up candles along the path clicked (one per bar), to sketch a scenario
function ghostCandles(
  px: PxPoint[],
  env: Env
): { x: number; o: number; c: number; h: number; l: number }[] {
  const a = env.xOfIndex(0)
  const b = env.xOfIndex(1)
  const step = a !== null && b !== null && b - a > 1 ? b - a : 8
  const out: { x: number; o: number; c: number; h: number; l: number }[] = []
  let prev = px[0].y
  let n = 0
  for (let i = 1; i < px.length; i++) {
    const p = px[i - 1]
    const q = px[i]
    const bars = Math.max(1, Math.round(Math.abs(q.x - p.x) / step))
    for (let k = 1; k <= bars; k++) {
      const t = k / bars
      const y = p.y + (q.y - p.y) * t
      const wiggle = Math.sin(++n * 2.399) * Math.max(2, Math.abs(q.y - p.y) / bars) * 0.8
      const close = y + (k === bars ? 0 : wiggle)
      const spread = Math.max(2, Math.abs(close - prev) * 0.6)
      out.push({
        x: p.x + (q.x - p.x) * t,
        o: prev,
        c: close,
        h: Math.min(prev, close) - spread,
        l: Math.max(prev, close) + spread
      })
      prev = close
    }
  }
  return out
}

const ghostFeed: KindDef = {
  ...base,
  id: 'ghostFeed',
  icon: '▯',
  label: 'kindGhostFeed',
  category: 'position',
  clicks: 1000,
  minPoints: 2,
  variable: true,
  settings: ['color', 'down'],
  draw: (ctx, _size, px, d, selected, env) => {
    const up = d.color
    const down = d.options?.downColor ?? DEFAULT_DOWN_COLOR
    const a = env.xOfIndex(0)
    const b = env.xOfIndex(1)
    const half = Math.max(1, ((a !== null && b !== null ? b - a : 8) * 0.7) / 2)
    ctx.save()
    ctx.setLineDash([])
    ctx.lineWidth = 1
    ctx.globalAlpha *= 0.55
    for (const k of ghostCandles(px, env)) {
      const col = k.c <= k.o ? up : down // screen y grows downwards
      ctx.strokeStyle = col
      ctx.fillStyle = withAlpha(col, 0.5)
      segment(ctx, { x: k.x, y: k.h }, { x: k.x, y: k.l })
      const top = Math.min(k.o, k.c)
      ctx.fillRect(k.x - half, top, half * 2, Math.max(1, Math.abs(k.c - k.o)))
    }
    ctx.restore()
    if (selected) dashedLine(ctx, px[0], px[px.length - 1], d.color)
  },
  distance: (_size, px, x, y) => polylineDistance(px, x, y),
  bounds: (_size, px) => boundsOf(px)
}

// Sector: a cone of possible paths from point 1, between the rays through points 2 and 3
const sector: KindDef = {
  ...base,
  id: 'sector',
  icon: '◸',
  label: 'kindSector',
  category: 'position',
  clicks: 3,
  minPoints: 3,
  draw: (ctx, size, px, d) => {
    const [o, a, b] = px
    const ea = rayEnd(size, o, a.x - o.x, a.y - o.y)
    const eb = rayEnd(size, o, b.x - o.x, b.y - o.y)
    fillPolygon(ctx, [o, ea, eb], d.color, 0.1)
    segment(ctx, o, ea)
    segment(ctx, o, eb)
    const [p0, p1, p2] = d.points
    tag(ctx, size, a, [pctText(p0.price, p1.price)], d.color, a.y < o.y ? 'above' : 'below')
    tag(ctx, size, b, [pctText(p0.price, p2.price)], d.color, b.y < o.y ? 'above' : 'below')
  },
  distance: (size, px, x, y) => {
    const [o, a, b] = px
    return segDistance(
      [
        [o, rayEnd(size, o, a.x - o.x, a.y - o.y)],
        [o, rayEnd(size, o, b.x - o.x, b.y - o.y)]
      ],
      x,
      y
    )
  },
  bounds: (_size, px) => boundsOf(px)
}

// ---------- Elliott combinations ----------

function waveKind(
  id: 'elliottTriangle' | 'elliottDouble' | 'elliottTriple',
  labels: string[],
  label: KindDef['label']
): KindDef {
  return {
    ...base,
    id,
    icon: TOOL_ICONS[id],
    label,
    category: 'patterns',
    clicks: labels.length,
    minPoints: labels.length,
    settings: ['color', 'width', 'style'],
    draw: (ctx, _size, px, d) => {
      polyline(ctx, px)
      labelPoints(ctx, px, labels, d.color)
    },
    distance: (_size, px, x, y) => polylineDistance(px, x, y),
    bounds: (_size, px) => boundsOf(px)
  }
}

export const EXTRA_KINDS_A = {
  extLine,
  infoLine,
  trendAngle,
  crossLine,
  arrowLine,
  doubleCurve,
  regression,
  flatChannel,
  disjointChannel,
  pitchfork: forkKind('pitchfork', 'andrews', 'kindPitchfork'),
  schiffPitchfork: forkKind('schiffPitchfork', 'schiff', 'kindSchiffPitchfork'),
  modSchiffPitchfork: forkKind('modSchiffPitchfork', 'modSchiff', 'kindModSchiffPitchfork'),
  insidePitchfork: forkKind('insidePitchfork', 'inside', 'kindInsidePitchfork'),
  priceRange,
  dateRange,
  forecast,
  forecastPath,
  ghostFeed,
  sector,
  elliottTriangle: waveKind(
    'elliottTriangle',
    ['', 'A', 'B', 'C', 'D', 'E'],
    'kindElliottTriangle'
  ),
  elliottDouble: waveKind('elliottDouble', ['', 'W', 'X', 'Y'], 'kindElliottDouble'),
  elliottTriple: waveKind('elliottTriple', ['', 'W', 'X', 'Y', 'X', 'Z'], 'kindElliottTriple')
} satisfies Partial<Record<DrawingKind, KindDef>>

export { segDistance, fullLine, type Seg }
