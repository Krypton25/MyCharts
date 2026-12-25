import { Indicator, PineTS, aggregateCandles } from 'pinets'
import type { Candle } from '../../shared/types'
import { tfSeconds } from '../../shared/alerts'
import { logicalToTime, timeToLogical } from '../../shared/barAxis'
import { tickDecimals } from '../../shared/mintick'
import { exchangeZone } from '../../shared/zones'
import { equityAfter } from '../../shared/strategyStats'
import { parseAlertMessage, rewriteAlertConditions } from './alertSource'
import { applyStrategySettings } from '../strategy/strategy'
import { entryUnits } from '../strategy/entrySize'
import { unpackCandles } from '../../shared/candlePack'
import { onchainMetric } from '../../shared/btcMetrics'
import { SERIES_PREFIXES, type ScriptSeries } from '../../shared/scriptSeries'
import { createSessions, newNotes, type FeedNotes, type LiveContext } from './sessions'
import { isPlainScript, runsAsCode } from '../../shared/scriptLanguage'
import { runPlain } from './plainScript'
import { isOverlayScript } from '../../shared/pineInputs'
import { uniqueInputTitles } from '../../shared/pineTitles'
import type {
  StrategyReport,
  StrategyRunRequest,
  StrategyRunResponse,
  StrategyTrade
} from '../../shared/strategy'
import type {
  IndicatorAlertEvent,
  IndicatorBackground,
  IndicatorBarColors,
  IndicatorBox,
  IndicatorCandles,
  IndicatorExtras,
  IndicatorForced,
  IndicatorLabel,
  IndicatorLinefill,
  IndicatorPolyline,
  IndicatorTable,
  IndicatorTableCell,
  IndicatorFill,
  IndicatorLabelEvent,
  IndicatorLine,
  IndicatorPlot,
  IndicatorRunRequest,
  IndicatorRunResponse,
  IndicatorShape,
  PlotPoint
} from '../../shared/indicators'
import { errorText } from '../../shared/values'

// The script engine. Built apart (tools/script-sandbox.ts) and run in the isolated process of sandbox.ts, inside a
// JavaScript context without any Node function (scriptHost.ts): nothing here may import from node: or electron.

const PALETTE = ['#2962ff', '#ff9800', '#e91e63', '#9c27b0', '#00bcd4', '#4caf50']
const NO_COLOR = 'rgba(0,0,0,0)'
const DEFAULT_DRAWING = '#2962ff' // color of a line.new() / polyline.new() that gives none
const MAX_POINTS_EXTRA = 20000

// PineTS gives colors as "#RRGGBB", "#RRGGBBAA", "rgb(r, g, b)" or "rgba(r, g, b, a)": returns a CSS color, or null for na
// Colours repeat across the bars: each string is read once (bounded, cleared when full)
const cssMemo = new Map<string, string | null>()
function cssOf(c: unknown): string | null {
  if (typeof c !== 'string') return null
  const hit = cssMemo.get(c)
  if (hit !== undefined) return hit
  if (cssMemo.size > 4096) cssMemo.clear()
  const css = cssOfText(c)
  cssMemo.set(c, css)
  return css
}

function cssOfText(c: string): string | null {
  const s = c.trim()
  const m = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(s)
  if (m) {
    if (!m[2]) return `#${m[1]}`
    const a = parseInt(m[2], 16) / 255
    const n = parseInt(m[1], 16)
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.round(a * 1000) / 1000})`
  }
  return /^rgba?\(/.test(s) ? s : null
}

// "#rrggbb" of a CSS color (alpha dropped), or null
function hex6Of(css: string | null): string | null {
  if (!css || css === NO_COLOR) return null
  if (/^#[0-9a-fA-F]{6}$/.test(css)) return css
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(css)
  if (!m) return null
  return (
    '#' +
    [m[1], m[2], m[3]].map((x) => Math.min(255, Number(x)).toString(16).padStart(2, '0')).join('')
  )
}

// The engine makes a new date formatter each time a script reads an hour or a day in the zone of an exchange, ten times
// the cost of the reading (1.2 s over 5,000 bars): each one is made once. Frozen: the scripts share this context.
const formatters = new Map<string, Intl.DateTimeFormat>()
Intl.DateTimeFormat = new Proxy(Intl.DateTimeFormat, {
  construct(real, args: ConstructorParameters<typeof Intl.DateTimeFormat>) {
    const key = JSON.stringify(args)
    const known = formatters.get(key)
    if (known) return known
    const made = Object.freeze(new real(...args))
    if (formatters.size < 100) formatters.set(key, made)
    return made
  }
})

// Fully transparent: nothing to draw
function isClear(css: string | null): boolean {
  if (css === null) return true
  const m = /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([\d.]+)\s*\)$/.exec(css)
  return m !== null && Number(m[1]) === 0
}

function readValue(d: unknown): number | null {
  const v = typeof d === 'number' ? d : (d as { value?: unknown } | null)?.value
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

// Time of bar `index`, also after the last bar (plot offsets shift lines into the future)
function timeAtIndex(candles: Candle[], index: number): number | null {
  if (index < 0) return null
  if (index < candles.length) return candles[index].time
  const time = logicalToTime(candles, index)
  return time === null ? null : Math.round(time)
}

interface RawPlot {
  data?: unknown
  options?: Record<string, unknown>
  plot1?: string
  plot2?: string
}
interface RawEntry {
  time?: unknown
  value?: unknown
  options?: Record<string, unknown>
}

function entriesOf(raw: unknown): RawEntry[] {
  const p = (raw ?? {}) as RawPlot
  return (Array.isArray(raw) ? raw : Array.isArray(p.data) ? p.data : []) as RawEntry[]
}

// Time (seconds) of entry k of a plot that has one entry per candle, shifted by `offset` bars
function entryTime(candles: Candle[], k: number, offset: number): number | null {
  return timeAtIndex(candles, k + offset)
}

function offsetOf(opt: Record<string, unknown>): number {
  return typeof opt.offset === 'number' && Number.isFinite(opt.offset) ? Math.round(opt.offset) : 0
}

function lineStyleOf(s: unknown): 'solid' | 'dashed' | 'dotted' {
  const x = String(s ?? '').toLowerCase()
  return x.includes('dash') ? 'dashed' : x.includes('dot') ? 'dotted' : 'solid'
}

// line.style_arrow_left / _right / _both
function arrowOf(s: unknown): IndicatorLine['arrow'] {
  const x = String(s ?? '').toLowerCase()
  return x.includes('arrow_both')
    ? 'both'
    : x.includes('arrow_left')
      ? 'left'
      : x.includes('arrow_right')
        ? 'right'
        : undefined
}

function extendOf(s: unknown): 'none' | 'left' | 'right' | 'both' {
  const c = String(s ?? 'n').toLowerCase()[0]
  return c === 'l' ? 'left' : c === 'r' ? 'right' : c === 'b' ? 'both' : 'none'
}

function locationOf(s: unknown): IndicatorShape['location'] {
  const x = String(s ?? '').toLowerCase()
  return x.includes('top')
    ? 'top'
    : x.includes('bottom')
      ? 'bottom'
      : x.includes('above')
        ? 'abovebar'
        : x.includes('below')
          ? 'belowbar'
          : x.includes('abs')
            ? 'absolute'
            : 'abovebar'
}

// Points built from each engine entry. In a Live session the entries of the bars that did not move are the same
// objects from one step to the next: the same point object comes back for them, so the answer's comparison with the
// previous one (shared/indicatorDelta.ts) is an identity test on those, and fewer objects are made and collected.
// A cached point is only reused when every field is the same; points are never changed once made.
const linePoints = new WeakMap<object, PlotPoint>()
const plainPoints = new WeakMap<PlotPoint, PlotPoint>() // the same point without its colour (one-colour plots)
const fillPoints = new WeakMap<object, IndicatorFill['points'][number]>()
const bgPoints = new WeakMap<object, IndicatorBackground['points'][number]>()

function linePoint(d: unknown, time: number, value: number | null, css: string | null): PlotPoint {
  const hit = d !== null && typeof d === 'object' ? linePoints.get(d) : undefined
  if (hit && hit.time === time && hit.value === value && (hit.color ?? null) === css) return hit
  const pt: PlotPoint = css === null ? { time, value } : { time, value, color: css }
  if (d !== null && typeof d === 'object') linePoints.set(d, pt)
  return pt
}

function plainPoint(pt: PlotPoint): PlotPoint {
  if (pt.color === undefined) return pt
  const hit = plainPoints.get(pt)
  if (hit) return hit
  const plain = { time: pt.time, value: pt.value }
  plainPoints.set(pt, plain)
  return plain
}

function samePoint<T extends object>(a: T | undefined, b: T): a is T {
  if (!a) return false
  const ka = Object.keys(a) as (keyof T)[]
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k])
}

// The cached point when it says the same as `fresh`, else `fresh` (cached for the next run)
function reuse<T extends object>(cache: WeakMap<object, T>, d: unknown, fresh: T): T {
  if (d === null || typeof d !== 'object') return fresh
  const hit = cache.get(d)
  if (samePoint(hit, fresh)) return hit
  cache.set(d, fresh)
  return fresh
}

// Turns what PineTS returns into plain data: lines aligned on the candle times, fills, markers, backgrounds, drawings.
function normalize(
  plots: unknown,
  candles: Candle[],
  warnings: string[],
  overlay: boolean
): { plots: IndicatorPlot[] } & IndicatorExtras {
  const raws = Object.entries((plots ?? {}) as Record<string, unknown>)
  const out: IndicatorPlot[] = []
  const extras: IndicatorExtras = {
    fills: [],
    backgrounds: [],
    shapes: [],
    labels: [],
    lines: [],
    boxes: []
  }
  const titleOf = new Map<string, string>() // PineTS key -> displayed title
  const valuesOf = new Map<string, Map<number, number | null>>() // key -> value by time
  const offsetOfKey = new Map<string, number>() // key -> plot offset (bars)
  let n = 0

  // 1. Lines, histograms, dots and reference lines
  for (const [key, raw] of raws) {
    if (key.startsWith('__')) continue
    const p = (raw ?? {}) as RawPlot
    const style0 = String(p.options?.style ?? '').toLowerCase()
    if (NOT_LINES.has(style0)) continue
    const data = entriesOf(raw)
    const firstWithOptions = data.find(
      (d) => d !== null && typeof d === 'object' && d.options && Object.keys(d.options).length > 0
    )
    const opt = { ...(firstWithOptions?.options ?? {}), ...(p.options ?? {}) }
    const offset = offsetOf(opt)
    const sameLength = data.length === candles.length // one entry per candle: align by position

    const byTime = new Map<number, PlotPoint>()
    const colors = new Set<string>()
    let lastColor: string | null = null
    data.forEach((d, k) => {
      const value = readValue(d)
      let time: number | null = null
      if (sameLength) {
        time = entryTime(candles, k, offset)
      } else {
        if (value === null) return
        const t = d?.time
        if (typeof t === 'number') time = t > 1e11 ? Math.round(t / 1000) : t
      }
      if (time === null) return
      const css = value === null ? null : (cssOf(d?.options?.color) ?? NO_COLOR)
      if (css !== null) {
        colors.add(css)
        if (css !== NO_COLOR) lastColor = css
      }
      byTime.set(time, linePoint(d, time, value, css))
    })
    const sorted = [...byTime.values()].sort((a, b) => a.time - b.time)
    if (sorted.every((pt) => pt.value === null) && data.length > 0 && !sameLength) {
      warnings.push(`Plot "${key}": unexpected data shape, nothing to draw`)
    }
    const uniform = colors.size <= 1
    const points = uniform ? sorted.map(plainPoint) : sorted

    const title = key.startsWith('#') ? `Plot ${key.slice(1)}` : key
    titleOf.set(key, title)
    valuesOf.set(key, new Map(points.map((pt) => [pt.time, pt.value] as const)))
    offsetOfKey.set(key, offset)

    const lw =
      typeof opt.linewidth === 'number'
        ? opt.linewidth
        : typeof opt.lineWidth === 'number'
          ? opt.lineWidth
          : 1 // Pine's default is 1 px
    const styleName = String(opt.style ?? '').toLowerCase()
    const base = lastColor ?? cssOf(opt.color)
    const plot: IndicatorPlot = {
      title,
      color: hex6Of(base) ?? PALETTE[n % PALETTE.length],
      lineWidth: Math.max(1, Math.min(4, Math.round(lw))),
      style:
        styleName.includes('histogram') || styleName.includes('columns')
          ? 'histogram'
          : styleName === 'hline'
            ? 'level'
            : styleName.includes('circles') || styleName.includes('cross')
              ? 'points'
              : styleName.includes('area')
                ? 'area'
                : 'line',
      points
    }
    if (uniform && base && base !== NO_COLOR) plot.cssColor = base
    if (String(opt.display ?? '').toLowerCase() === 'none') plot.hidden = true
    // color = cond ? x : na with cond false on every bar: PineTS gives color na (NaN) and no colour on any point.
    // TradingView draws nothing (the plot still feeds fill()); without this the palette colour was used.
    const rawColor = (p.options as { color?: unknown } | undefined)?.color
    if (
      p.options &&
      'color' in p.options &&
      (rawColor === null || Number.isNaN(rawColor)) &&
      lastColor === null
    )
      plot.hidden = true
    // plot.style_linebr / plot.style_areabr: Pine does not join the points on both sides of an na value
    if (styleName.endsWith('br') && plot.style === 'line') plot.breaks = true
    if (styleName.includes('step')) plot.step = true
    if (offset !== 0) plot.offset = offset
    if (
      typeof opt.histbase === 'number' &&
      opt.histbase !== 0 &&
      (plot.style === 'histogram' || plot.style === 'area')
    )
      plot.histBase = opt.histbase
    if (plot.style === 'level' && opt.linestyle !== undefined)
      plot.lineStyle = lineStyleOf(opt.linestyle)
    out.push(plot)
    n++
  }

  // 2. fill(), bgcolor(), plotshape() / plotchar()
  for (const [key, raw] of raws) {
    if (key.startsWith('__')) continue
    const p = (raw ?? {}) as RawPlot
    const style0 = String(p.options?.style ?? '').toLowerCase()
    const data = entriesOf(raw)
    if (data.length !== candles.length) continue
    const opt0 = p.options ?? {}
    const offset = offsetOf(opt0)

    if (style0 === 'fill') {
      const k1 = p.plot1 ?? String(opt0.plot1 ?? '')
      const k2 = p.plot2 ?? String(opt0.plot2 ?? '')
      const m1 = valuesOf.get(k1)
      const m2 = valuesOf.get(k2)
      if (!m1 || !m2) {
        warnings.push(`fill "${key}": plots not found`)
        continue
      }
      // Like TradingView, a fill between two plots shifted by the same offset (Ichimoku cloud) moves with them
      const o1 = offsetOfKey.get(k1) ?? 0
      const fillOffset = offset !== 0 ? offset : o1 === (offsetOfKey.get(k2) ?? 0) ? o1 : 0
      const points: IndicatorFill['points'] = []
      const gradient = (p.options as { gradient?: unknown } | undefined)?.gradient === true
      data.forEach((d, k) => {
        const time = entryTime(candles, k, fillOffset)
        if (time === null) return
        const v1 = m1.get(time) ?? null
        const v2 = m2.get(time) ?? null
        if (gradient) {
          // fill(p1, p2, top_value, bottom_value, top_color, bottom_color)
          const o = d?.options ?? {}
          const c1 = cssOf(o.top_color)
          const c2 = cssOf(o.bottom_color)
          const top = readValue(o.top_value)
          const bottom = readValue(o.bottom_value)
          if (top === null || bottom === null || (isClear(c1) && isClear(c2))) return
          points.push(
            reuse(fillPoints, d, {
              time,
              v1,
              v2,
              color: c1 ?? NO_COLOR,
              color2: c2 ?? NO_COLOR,
              top,
              bottom
            })
          )
          return
        }
        const color = cssOf(d?.options?.color)
        if (isClear(color)) return
        points.push(reuse(fillPoints, d, { time, v1, v2, color }))
      })
      if (points.length > 0)
        extras.fills.push({ title: key.startsWith('#') ? `Fill ${key.slice(1)}` : key, points })
    } else if (style0 === 'background') {
      const points: IndicatorBackground['points'] = []
      data.forEach((d, k) => {
        const time = entryTime(candles, k, offset)
        const color = cssOf(d?.options?.color)
        if (time !== null && !isClear(color))
          points.push(reuse(bgPoints, d, { time, color: color as string }))
      })
      if (points.length > 0)
        extras.backgrounds.push({ title: key, ...(offset !== 0 ? { offset } : {}), points })
    } else if (style0 === 'shape' || style0 === 'char') {
      extras.shapes.push(...shapesOf(key, style0, opt0, offset, data, candles))
    } else if (style0 === 'candle' || style0 === 'bar') {
      const c = candlesOf(key, style0, opt0, data, candles)
      if (c) (extras.candles ??= []).push(c)
    } else if (style0 === 'barcolor') {
      const points: IndicatorBarColors['points'] = []
      data.forEach((d, k) => {
        const time = entryTime(candles, k, offset)
        const color = cssOf(d?.options?.color)
        if (time !== null && !isClear(color)) points.push({ time, color: color as string })
      })
      if (points.length > 0) (extras.barColors ??= []).push({ title: key, points })
    }
  }

  // 3. label.new / line.new / box.new / polyline.new / linefill.new (the last state of each list). With
  // force_overlay = true the engine keeps them in lists of their own: they belong to the price chart.
  const lastList = (key: string): Record<string, unknown>[] => {
    const entries = entriesOf((plots as Record<string, unknown>)?.[key])
    for (let i = entries.length - 1; i >= 0; i--) {
      const v = entries[i]?.value
      if (Array.isArray(v))
        return v.filter((x) => x && typeof x === 'object' && x._deleted !== true) as Record<
          string,
          unknown
        >[]
    }
    return []
  }
  // (polylines stay in the common list, marked force_overlay)
  const isForced = (x: Record<string, unknown>): boolean => x.force_overlay === true
  const own = drawingsOf((k) => lastList(`__${k}__`).filter((x) => !isForced(x)), candles)
  const forced = drawingsOf(
    (k) => [...lastList(`__${k}__`).filter(isForced), ...lastList(`__${k}_overlay__`)],
    candles
  )
  const merged = overlay ? joinDrawings(own, forced) : own
  extras.labels = merged.labels
  extras.lines = merged.lines
  extras.boxes = merged.boxes
  if (merged.polylines?.length) extras.polylines = merged.polylines
  if (merged.linefills?.length) extras.linefills = merged.linefills
  if (!overlay && drawingCount(forced) > 0) extras.forced = forced
  const tables = lastList('__tables__').map(tableOf)
  return { plots: out, ...extras, ...(tables.length > 0 ? { tables } : {}) }
}

// Styles of the plots that are not lines (drawn in step 2 of normalize, or not in the pane at all)
const NOT_LINES = new Set(['fill', 'background', 'shape', 'char', 'candle', 'bar', 'barcolor'])

// plotshape() / plotchar() / plotarrow(): markers. plotarrow gives the shape and place on each bar (up arrows below
// the bar for positive values, down arrows above it for negative ones): one marker list per shape and place.
function shapesOf(
  key: string,
  style0: string,
  opt0: Record<string, unknown>,
  offset: number,
  data: RawEntry[],
  candles: Candle[]
): IndicatorShape[] {
  const groups = new Map<string, IndicatorShape>()
  data.forEach((d, k) => {
    const o = d?.options ?? {}
    const location = locationOf(o.location ?? opt0.location)
    const v = d?.value
    const on =
      location === 'absolute'
        ? typeof v === 'number' && Number.isFinite(v)
        : v === true || (typeof v === 'number' && Number.isFinite(v) && v !== 0)
    if (!on) return
    const time = entryTime(candles, k, offset)
    if (time === null) return
    const rawShape = String(o.shape ?? opt0.shape ?? 'shape_circle')
    const arrow = rawShape.includes('arrow') && o.shape !== undefined && opt0.shape === undefined
    const color =
      cssOf(o.color) ??
      cssOf(opt0.color) ??
      (arrow ? (rawShape.includes('up') ? ARROW_UP : ARROW_DOWN) : null)
    if (isClear(color)) return
    const shape = style0 === 'char' ? 'char' : rawShape.replace(/^shape_/, '').replace(/_/g, '')
    const id = `${shape}|${location}`
    let g = groups.get(id)
    if (!g) {
      g = {
        title: key,
        shape,
        location,
        size: String(opt0.size ?? 'auto').replace(/^size\./, ''),
        text: String((style0 === 'char' ? opt0.char : opt0.text) ?? ''),
        textColor: cssOf(opt0.textcolor) ?? '#ffffff',
        ...(offset !== 0 ? { offset } : {}),
        points: []
      }
      groups.set(id, g)
    }
    g.points.push({
      time,
      price: location === 'absolute' ? (v as number) : null,
      color: color as string
    })
  })
  return [...groups.values()]
}
const ARROW_UP = '#4caf50' // plotarrow's default colorup / colordown
const ARROW_DOWN = '#f23645'

// plotcandle() / plotbar(): [open, high, low, close] on each bar, colors of the bar in its options
function candlesOf(
  key: string,
  style0: string,
  opt0: Record<string, unknown>,
  data: RawEntry[],
  candles: Candle[]
): IndicatorCandles | null {
  const base = cssOf(opt0.color) ?? PALETTE[0]
  const wick = cssOf(opt0.wickcolor)
  const border = cssOf(opt0.bordercolor)
  const points: IndicatorCandles['points'] = []
  let any = false
  data.forEach((d, k) => {
    const time = entryTime(candles, k, 0)
    if (time === null) return
    const v = Array.isArray(d?.value) ? (d.value as unknown[]) : []
    const [o, h, l, c] = [0, 1, 2, 3].map((i) => readValue(v[i]))
    if (o === null || h === null || l === null || c === null) {
      points.push({ time, open: null, high: null, low: null, close: null })
      return
    }
    any = true
    const x = d?.options ?? {}
    const color = cssOf(x.color)
    const wc = cssOf(x.wickcolor)
    const bc = cssOf(x.bordercolor)
    points.push({
      time,
      open: o,
      high: h,
      low: l,
      close: c,
      ...(color !== null && color !== base ? { color } : {}),
      ...(wc !== null && wc !== wick ? { wickColor: wc } : {}),
      ...(bc !== null && bc !== border ? { borderColor: bc } : {})
    })
  })
  if (!any) return null
  return {
    title: key.startsWith('#') ? `Candles ${key.slice(1)}` : key,
    kind: style0 === 'bar' ? 'bar' : 'candle',
    color: base,
    wickColor: wick,
    borderColor: border,
    points
  }
}

type Drawings = Required<IndicatorForced>

const drawingCount = (d: Drawings): number =>
  d.labels.length + d.lines.length + d.boxes.length + d.polylines.length + d.linefills.length

const joinDrawings = (a: Drawings, b: Drawings): Drawings => ({
  labels: [...a.labels, ...b.labels],
  lines: [...a.lines, ...b.lines],
  boxes: [...a.boxes, ...b.boxes],
  polylines: [...a.polylines, ...b.polylines],
  linefills: [...a.linefills, ...b.linefills]
})

// The labels, lines, boxes, polylines and linefills of one set of lists (`list('labels')` = its last state)
function drawingsOf(
  list: (
    kind: 'labels' | 'lines' | 'boxes' | 'polylines' | 'linefills'
  ) => Record<string, unknown>[],
  candles: Candle[]
): Drawings {
  const xOf = (v: unknown, xloc: unknown): number | null => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return null
    return String(xloc ?? 'bi') === 'bt'
      ? (timeToLogical(candles, v > 1e11 ? v / 1000 : v) ?? 0)
      : v
  }
  const num = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? v : null
  const lineOf = (l: Record<string, unknown>): IndicatorLine | null => {
    const x1 = xOf(l.x1, l.xloc)
    const x2 = xOf(l.x2, l.xloc)
    const y1 = num(l.y1)
    const y2 = num(l.y2)
    if (x1 === null || x2 === null || y1 === null || y2 === null) return null
    const arrow = arrowOf(l.style)
    return {
      x1,
      y1,
      x2,
      y2,
      extend: extendOf(l.extend),
      color: l.color === '' ? DEFAULT_DRAWING : cssOf(l.color), // '' = not given, na = none
      style: lineStyleOf(l.style),
      width: Math.max(1, Math.min(8, num(l.width) ?? 1)),
      ...(arrow ? { arrow } : {})
    }
  }

  const labels: IndicatorLabel[] = []
  for (const l of list('labels').slice(-MAX_POINTS_EXTRA)) {
    const x = xOf(l.x, l.xloc)
    if (x === null) continue
    const yl = String(l.yloc ?? 'pr')
    const yloc: IndicatorLabel['yloc'] =
      yl === 'ab' || yl.startsWith('above')
        ? 'abovebar'
        : yl === 'bl' || yl.startsWith('below')
          ? 'belowbar'
          : 'price'
    // yloc.abovebar / belowbar: the label sits on the high / low of its bar, whatever y says (often na)
    const bar = yloc === 'price' ? undefined : candles[Math.round(x)]
    const y = yloc === 'price' ? num(l.y) : bar ? (yloc === 'abovebar' ? bar.high : bar.low) : null
    if (y === null) continue
    labels.push({
      ...(typeof l.id === 'number' ? { id: l.id } : {}),
      x,
      y,
      text: String(l.text ?? ''),
      yloc,
      style: String(l.style ?? 'style_label_down').replace(/^style_/, ''),
      color: cssOf(l.color),
      textColor: cssOf(l.textcolor),
      size: String(l.size ?? 'normal').replace(/^size\./, ''),
      ...(typeof l.tooltip === 'string' && l.tooltip !== '' ? { tooltip: l.tooltip } : {})
    })
  }
  const lines: IndicatorLine[] = []
  for (const l of list('lines').slice(-MAX_POINTS_EXTRA)) {
    const line = lineOf(l)
    if (line) lines.push(line)
  }
  const boxes: IndicatorBox[] = []
  for (const b of list('boxes').slice(-MAX_POINTS_EXTRA)) {
    const top = num(b.top)
    const bottom = num(b.bottom)
    if (top === null || bottom === null) continue
    boxes.push({
      left: xOf(b.left, b.xloc),
      top,
      right: xOf(b.right, b.xloc),
      bottom,
      extend: extendOf(b.extend),
      borderColor: cssOf(b.border_color),
      borderStyle: lineStyleOf(b.border_style),
      borderWidth: Math.max(0, Math.min(8, num(b.border_width) ?? 1)),
      bgColor: cssOf(b.bgcolor),
      text: String(b.text ?? ''),
      textColor: cssOf(b.text_color)
    })
  }
  const polylines: IndicatorPolyline[] = []
  for (const p of list('polylines').slice(-MAX_POINTS_EXTRA)) {
    const xloc = p.xloc
    const points = (Array.isArray(p.points) ? p.points : []).flatMap((q: unknown) => {
      const c = (q ?? {}) as Record<string, unknown>
      const x = String(xloc ?? 'bi') === 'bt' ? xOf(c.time, 'bt') : xOf(c.index, 'bi')
      const y = num(c.price)
      return x === null || y === null ? [] : [{ x, y }]
    })
    if (points.length < 2) continue
    const arrow = arrowOf(p.line_style)
    polylines.push({
      points,
      closed: p.closed === true,
      curved: p.curved === true,
      lineColor: cssOf(p.line_color),
      fillColor: cssOf(p.fill_color),
      style: lineStyleOf(p.line_style),
      width: Math.max(1, Math.min(8, num(p.line_width) ?? 1)),
      ...(arrow ? { arrow } : {})
    })
  }
  const linefills: IndicatorLinefill[] = []
  for (const f of list('linefills').slice(-MAX_POINTS_EXTRA)) {
    const r1 = f.line1 as Record<string, unknown> | null
    const r2 = f.line2 as Record<string, unknown> | null
    const color = cssOf(f.color)
    if (!r1 || !r2 || r1._deleted === true || r2._deleted === true || isClear(color)) continue
    const line1 = lineOf(r1)
    const line2 = lineOf(r2)
    if (line1 && line2) linefills.push({ line1, line2, color: color as string })
  }
  return { labels, lines, boxes, polylines, linefills }
}

// A table of PineTS (cells[row][column], merged cells marked) as plain data
function tableOf(t: Record<string, unknown>): IndicatorTable {
  const num = (v: unknown, d: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : d
  const merges = (Array.isArray(t.merges) ? t.merges : []) as Record<string, unknown>[]
  const spanOf = (r: number, c: number): number => {
    const m = merges.find((x) => x.startRow === r && x.startCol === c)
    return m ? Math.max(1, num(m.endCol, c) - c + 1) : 1
  }
  const rows = (Array.isArray(t.cells) ? t.cells : []).map((row: unknown, r) =>
    (Array.isArray(row) ? row : []).map((cell: unknown, c): IndicatorTableCell | null => {
      if (!cell || typeof cell !== 'object') return null
      const x = cell as Record<string, unknown>
      if (x._merged === true && x._merge_parent !== null) return null
      const align = String(x.text_halign ?? 'center').replace(/^text\.align_/, '')
      return {
        text: String(x.text ?? ''),
        textColor: cssOf(x.text_color),
        bgColor: cssOf(x.bgcolor),
        halign: align === 'left' || align === 'right' ? align : 'center',
        size: String(x.text_size ?? 'normal').replace(/^size\./, ''),
        colSpan: spanOf(r, c),
        // table.cell(tooltip =) / table.cell_set_tooltip()
        ...(typeof x.tooltip === 'string' && x.tooltip !== '' ? { tooltip: x.tooltip } : {})
      }
    })
  )
  return {
    position: String(t.position ?? 'top_right').replace(/^position\./, ''),
    bgColor: cssOf(t.bgcolor),
    frameColor: cssOf(t.frame_color),
    frameWidth: Math.max(0, Math.min(8, num(t.frame_width, 0))),
    borderColor: cssOf(t.border_color),
    borderWidth: Math.max(0, Math.min(8, num(t.border_width, 0))),
    rows
  }
}

// PineTS wants milliseconds and a close time
function toPineData(candles: Candle[]): object[] {
  const last = candles.length - 1
  return candles.map((c, i) => {
    const next =
      i < last ? candles[i + 1].time : c.time + (i > 0 ? c.time - candles[i - 1].time : 60)
    return {
      openTime: c.time * 1000,
      closeTime: next * 1000,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume
    }
  })
}

// The chart's candles in the form PineTS's providers return
function pineBars(candles: Candle[]): object[] {
  return toPineData(candles).map((d) => ({
    ...(d as object),
    quoteAssetVolume: 0,
    numberOfTrades: 0,
    takerBuyBaseAssetVolume: 0,
    takerBuyQuoteAssetVolume: 0,
    ignore: 0
  }))
}

interface PineBar {
  openTime: number
  closeTime: number
  high: number
  low: number
  close: number
}

// The real candles of a higher timeframe come from the cache: in live mode the chart's newer bars carry on its last
// one (high, low, close), and a period the cache has not seen yet is built from them. A built bar starting within
// half a period of the last real one is that same period (the calendar grid and the source may differ by hours).
function withLiveTail(own: object[], tail: object[], periodMs: number): object[] {
  const list = own as PineBar[]
  const last = list[list.length - 1]
  if (!last) return own
  const half = periodMs / 2
  const built = tail as PineBar[]
  const same = built.filter((b) => Math.abs(b.openTime - last.openTime) < half)
  const newer = built.filter((b) => b.openTime >= last.openTime + half)
  const merged =
    same.length === 0
      ? last
      : {
          ...last,
          high: Math.max(last.high, ...same.map((b) => b.high)),
          low: Math.min(last.low, ...same.map((b) => b.low)),
          close: same[same.length - 1].close
        }
  return [...list.slice(0, -1), merged, ...newer]
}

const CHART_TICKER = 'CHART' // the chart's own series for the engine (any other: a request.security symbol)

const aggregated = (base: object[], timeframe: string, from: string): object[] => {
  try {
    return aggregateCandles(base as never, timeframe, from, { calendarGrid: true })
  } catch {
    return base
  }
}

const DAY = 86400
const isoDay = (sec: number): string => new Date(sec * 1000).toISOString().slice(0, 10)

// The daily bars of a series a script names (the engine drops the source, "ONCHAIN:", before asking), undefined for any
// other symbol. A day without a value (skipped, a closed market, not published yet) carries the last one, up to the last
// day of the chart: the engine gives na outside the bars it gets, where Pine carries the last value.
function seriesBars(
  tickerId: string,
  sec: number | null,
  series: Record<string, ScriptSeries>,
  chart: PineBar[],
  notes: FeedNotes
): object[] | undefined {
  const id = tickerId.toLowerCase()
  const found = Object.hasOwn(series, id) ? series[id] : undefined
  if (!found) {
    if (!onchainMetric(tickerId)) return undefined
    throw new Error(`Write the whole name in the script, in quotes: "ONCHAIN:${id}"`)
  }
  const { name, lateDays } = found
  // a price has shorter bars, which are not here; an on-chain or macro value has none
  if (sec !== null && sec < DAY && !/^(ONCHAIN|MACRO):/.test(name)) return undefined
  if ('error' in found) throw new Error(`${name}: ${found.error}`)
  const own = unpackCandles(found.packed)
  if (own.length === 0) throw new Error(`${name}: no value`)
  const end = Math.floor((chart.at(-1)?.openTime ?? 0) / 1000 / DAY) * DAY
  const last = own[own.length - 1].time
  if (end - last > lateDays * DAY)
    notes.warnings.add(`${name} stops on ${isoDay(last)}: its last value is carried on`)
  const days: Candle[] = own.flatMap((c, i) => {
    const next = own[i + 1]?.time ?? end + DAY
    const missing = Math.max(0, Math.ceil((next - c.time) / DAY) - 1)
    return [
      c,
      ...Array.from({ length: missing }, (_, k) => ({ ...c, time: c.time + (k + 1) * DAY }))
    ]
  })
  return pineBars(days)
}

type ProviderRequest = Pick<IndicatorRunRequest, 'timeframe' | 'extra' | 'series' | 'feed'>

// Serves the candles of the chart to the engine, and other timeframes (request.security). There is no network
// here: the candles of another timeframe come from `extra` (loaded by the main process); when they are missing the
// timeframe is noted in `notes.asked` (the main process then loads it and runs the script again: only the
// timeframes a script really reads are loaded) and, meanwhile, a lower one gets the chart's bars and a higher one is
// built from them. A higher timeframe built from the chart's bars is not the real one: a week that straddles two
// months goes whole to the month it starts in (its close becomes that month's close), and a short intraday history
// leaves a daily or weekly calculation without its past.
// `bars` is read at each call: in live mode the engine asks again for the latest candles.
// Of the other symbols, only the daily series the script names can be read (seriesBars); any other gets the chart's bars, and the
// person is told.
function chartProvider(
  bars: () => object[],
  { timeframe: chartTf = '', extra = {}, series = {}, feed }: ProviderRequest,
  notes: FeedNotes = newNotes()
): object {
  const chartSec = tfSeconds(chartTf) ?? 0
  const frames = new Map(
    Object.entries(extra).map(([tf, candles]) => [tfSeconds(tf), candles] as const)
  )
  const built = (base: object[], timeframe: string): object[] =>
    aggregated(base, timeframe, chartTf)
  return {
    getMarketData: async (tickerId: string, timeframe: string): Promise<object[]> => {
      const sec = tfSeconds(timeframe)
      const base = bars()
      if (tickerId !== CHART_TICKER || sec !== chartSec) notes.secondary = true
      const daily = seriesBars(tickerId, sec, series, base as PineBar[], notes)
      if (daily) return sec !== null && sec > DAY ? aggregated(daily, timeframe, 'D') : daily
      const [ticker] = tickerId.split(';') // "CHART;heikinashi": the chart's own series, transformed
      if (ticker !== CHART_TICKER && ticker !== feed?.symbol)
        notes.warnings.add(
          `request.security("${ticker}"): only the symbol of the chart and the daily series of ${SERIES_PREFIXES.join(' ')} can be read, the bars of the chart were used`
        )
      if (sec === null || sec === chartSec) return base
      if (sec < chartSec) notes.lowestSec = Math.min(notes.lowestSec, sec)
      const own = frames.get(sec)
      if (own && own.length > 0)
        return sec < chartSec
          ? pineBars(own)
          : withLiveTail(pineBars(own), built(base, timeframe), sec * 1000)
      notes.asked.add(timeframe)
      return sec < chartSec ? base : built(base, timeframe)
    },
    // the price step from the last closes (shared/mintick.ts)
    getSymbolInfo: async (tickerId: string): Promise<object> => {
      const decimals = tickDecimals(bars() as { close?: number }[])
      return {
        tickerid: tickerId,
        ticker: tickerId,
        mintick: Number(`1e-${decimals}`),
        pricescale: 10 ** decimals,
        minmove: 1,
        // the days and hours a script reads (VWAP, sessions, weekday): those of the exchange
        ...(feed ? { timezone: exchangeZone(feed.providerId, feed.symbol) } : {})
      }
    },
    configure: (): void => {}
  }
}

// alert() calls recorded by PineTS (time in ms or seconds depending on the data feed)
function alertEvents(raw: unknown): IndicatorAlertEvent[] {
  if (!Array.isArray(raw)) return []
  const out: IndicatorAlertEvent[] = []
  for (const a of raw) {
    if (typeof a !== 'object' || a === null) continue
    const x = a as { time?: unknown; message?: unknown }
    if (typeof x.time !== 'number') continue
    const { title, message } = parseAlertMessage(String(x.message ?? ''))
    out.push({ time: x.time > 1e11 ? Math.round(x.time / 1000) : x.time, title, message })
  }
  return out
}

// PineTS fires alert() / alertcondition() on the realtime bar only by default (TradingView's behaviour): the app
// wants every bar where they fired (alert checks, screener), and filters by time itself
function withAlerts(pine: PineTS, req: IndicatorRunRequest): PineTS {
  if (req.wantAlerts) pine.setAlertMode('all')
  return pine
}

// ---------- Label history (rule strategies) ----------
// PineTS keeps only the labels still there at the end of a run, and does not give the bar that drew each one. A
// backtest needs both: a pivot label drawn back in time is only known on the bar that drew it, and a label the
// script deleted is a signal too. The engine notes the bar itself (_createdAtBar); the label helper and the label
// object are wrapped once per worker to also note the bar of a deletion (_goneAtBar) and to keep the labels that
// leave the list (deleted, or pushed out by max_labels_count). Bookkeeping only: the script runs as before.
interface EngineLabel {
  _createdAtBar?: number
  _goneAtBar?: number
  _deleted?: boolean
  _helper?: LabelHelper
  text?: unknown
  style?: unknown
  color?: unknown
}
interface LabelHelper {
  context?: { idx?: number }
  _labels?: EngineLabel[]
  _past?: EngineLabel[]
}
type Method = (...args: unknown[]) => unknown
const MAX_PAST_LABELS = 20000
let labelHooks: Promise<void> | null = null

const labelHelperOf = (ctx: unknown): LabelHelper | undefined =>
  ((ctx as { _drawingHelpers?: unknown[] })._drawingHelpers ?? []).find((h): h is LabelHelper =>
    Array.isArray((h as LabelHelper | null)?._labels)
  )

function keepPast(helper: LabelHelper | undefined, l: EngineLabel, gone: boolean): void {
  if (!helper || l._deleted) return
  if (gone) l._goneAtBar = helper.context?.idx
  helper._past ??= []
  if (helper._past.length < MAX_PAST_LABELS) helper._past.push(l)
}

function hookLabels(): Promise<void> {
  labelHooks ??= (async () => {
    const warm = await new PineTS(
      toPineData([{ time: 0, open: 1, high: 1, low: 1, close: 1, volume: 0 }]) as never
    ).run('//@version=6\nindicator("w")\nlabel.new(bar_index, high, "w")')
    const helper = labelHelperOf(warm)
    const label = helper?._labels?.[0]
    if (!helper || !label) return
    const hp = Object.getPrototypeOf(helper) as Record<string, unknown>
    const lp = Object.getPrototypeOf(label) as Record<string, unknown>
    const [helperDelete, enforce, labelDelete] = [hp.delete, hp._enforceMaxCount, lp.delete] as (
      Method | undefined
    )[]
    if (typeof helperDelete !== 'function' || typeof enforce !== 'function') return
    hp.delete = function (this: LabelHelper, l: unknown, ...rest: unknown[]) {
      if (l && typeof l === 'object') keepPast(this, l as EngineLabel, true)
      return helperDelete.call(this, l, ...rest)
    }
    hp._enforceMaxCount = function (this: LabelHelper, ...rest: unknown[]) {
      const before = (this._labels ?? []).filter((l) => !l._deleted)
      const res = enforce.apply(this, rest)
      const after = new Set((this._labels ?? []).filter((l) => !l._deleted))
      for (const l of before) if (!after.has(l)) keepPast(this, { ...l, _deleted: false }, false)
      return res
    }
    if (typeof labelDelete === 'function')
      lp.delete = function (this: EngineLabel, ...rest: unknown[]) {
        keepPast(this._helper, this, true)
        return labelDelete.apply(this, rest)
      }
  })().catch(() => undefined)
  return labelHooks
}

// log.info() / log.warning() / log.error(): the engine prints them on the worker's console, where nobody sees them.
// Its log object is wrapped once per worker to keep them on the run's context instead (the latest MAX_LOGS);
// they reach the user with the warnings of the indicator.
const MAX_LOGS = 20
const LOG_LEVELS = ['info', 'warning', 'error'] as const
interface LogLine {
  text: string
  version: number // of the data, one more at every Live step
  last: boolean // written on the last bar, which the next Live step runs again
}
interface LogContext {
  isSecondaryContext?: boolean
  idx: number
  length: number
  dataVersion: number
  fullContext?: LogContext // a Live session answers with a page of this one, which keeps the lines
  _logs?: LogLine[]
}
interface EngineLog {
  context?: LogContext
  _formatTimestamp: () => string
  logFormat: (...args: unknown[]) => string
}
let logHooks: Promise<void> | null = null

function hookLogs(): Promise<void> {
  logHooks ??= (async () => {
    const warm = await new PineTS(
      toPineData([{ time: 0, open: 1, high: 1, low: 1, close: 1, volume: 0 }]) as never
    ).run('//@version=6\nindicator("w")\nplot(close)')
    const log = (warm as unknown as { pine?: { log?: object } }).pine?.log
    if (!log) return
    const proto = Object.getPrototypeOf(log) as Record<string, unknown>
    if (LOG_LEVELS.some((level) => typeof proto[level] !== 'function')) return
    for (const level of LOG_LEVELS)
      proto[level] = function (this: EngineLog, ...args: unknown[]) {
        const c = this.context
        if (!c || c.isSecondaryContext) return
        const line = {
          text: `log.${level} ${this._formatTimestamp()} ${this.logFormat(...args)}`,
          version: c.dataVersion,
          last: c.idx >= c.length - 1
        }
        c._logs = [...currentLogs(c), line].slice(-MAX_LOGS)
      }
  })().catch(() => undefined)
  return logHooks
}

// The lines still true: those of a last bar are dropped once a Live step has run that bar again
const currentLogs = (c: LogContext): LogLine[] =>
  (c._logs ?? []).filter((l) => !l.last || l.version === c.dataVersion)

function logsOf(ctx: unknown): string[] {
  const c = ctx as LogContext | null
  return c ? currentLogs(c.fullContext ?? c).map((l) => l.text) : []
}

function labelEventsOf(ctx: unknown, candles: Candle[]): IndicatorLabelEvent[] {
  const helper = labelHelperOf(ctx)
  if (!helper) return []
  const timeOf = (idx: unknown): number | null =>
    typeof idx === 'number' && idx >= 0 && idx < candles.length
      ? candles[Math.floor(idx)].time
      : null
  const all = new Set([...(helper._past ?? []), ...(helper._labels ?? [])])
  const out: IndicatorLabelEvent[] = []
  for (const l of all) {
    const created = timeOf(l._createdAtBar)
    if (created === null) continue
    out.push({
      created,
      gone: timeOf(l._goneAtBar),
      text: String(l.text ?? ''),
      style: String(l.style ?? 'style_label_down').replace(/^style_/, ''),
      color: cssOf(l.color)
    })
  }
  return out
}

// An Indicator keeps its transpiled code (Indicator.prepare caches it on the instance): reusing the same instance
// for the same script and inputs saves the transpile pass (~10 % of a whole run)
const INDICATOR_CACHE_MAX = 32
const indicatorCache = new Map<string, Indicator>()

// The script, with the user's inputs, ready to give to PineTS
function runnable(req: IndicatorRunRequest): Indicator {
  const key = `${req.wantAlerts ? 1 : 0}|${JSON.stringify(req.inputs ?? {})}|${req.code}`
  const hit = indicatorCache.get(key)
  if (hit) {
    indicatorCache.delete(key)
    indicatorCache.set(key, hit)
    return hit
  }
  const unique = uniqueInputTitles(req.code) // inputs are overridden by title: see shared/pineTitles
  const source = req.wantAlerts ? rewriteAlertConditions(unique) : unique
  const ind = new Indicator(source, req.inputs ?? {})
  indicatorCache.set(key, ind)
  if (indicatorCache.size > INDICATOR_CACHE_MAX)
    indicatorCache.delete(indicatorCache.keys().next().value as string)
  return ind
}

function respond(
  ctx: LiveContext,
  req: IndicatorRunRequest,
  notes?: FeedNotes
): IndicatorRunResponse {
  const warnings: string[] = Array.isArray(ctx.warnings)
    ? ctx.warnings.map((w: unknown) => (typeof w === 'string' ? w : JSON.stringify(w)))
    : []
  for (const line of logsOf(ctx)) warnings.push(line)
  if (notes) warnings.push(...notes.warnings)
  const overlay = isOverlayScript(req.code)
  const res = normalize(ctx.plots, req.candles, warnings, overlay)
  const alerts = req.wantAlerts ? alertEvents(ctx.alerts) : undefined
  const labelEvents = req.wantLabelEvents ? labelEventsOf(ctx, req.candles) : undefined
  const lowerAsked = notes && notes.asked.size > 0 ? [...notes.asked] : undefined
  const lowerSec = notes && Number.isFinite(notes.lowestSec) ? notes.lowestSec : undefined
  return {
    ok: true,
    overlay,
    warnings,
    alerts,
    labelEvents,
    lowerAsked,
    lowerSec,
    ...res
  }
}

// The timeframes the script reads and the request does not bring, found on the last bars only: on the whole history,
// each of them built from the chart's bars, it took as long as the run that counts
const ASK_BARS = 60
async function framesAsked(req: IndicatorRunRequest): Promise<string[]> {
  const notes = newNotes()
  const candles = req.candles.slice(-ASK_BARS)
  const bars = pineBars(candles)
  const provider = chartProvider(() => bars, req, notes)
  await new PineTS(provider as never, CHART_TICKER, req.timeframe, candles.length)
    .run(runnable(req))
    .catch(() => undefined) // an error is told by the whole run
  return [...notes.asked]
}

export async function run(req: IndicatorRunRequest): Promise<IndicatorRunResponse> {
  if (req.candles.length === 0) return { ok: false, error: 'No candles to run on' }
  try {
    await hookLogs()
    if (req.wantLabelEvents) await hookLabels()
    const start = performance.now()
    const bars = pineBars(req.candles)
    const notes = newNotes()
    const pine = req.timeframe
      ? new PineTS(
          chartProvider(() => bars, req, notes) as never,
          CHART_TICKER,
          req.timeframe,
          req.candles.length
        )
      : new PineTS(toPineData(req.candles) as never)
    withAlerts(pine, req)
    const res = respond(await pine.run(runnable(req)), req, notes)
    return res.ok ? { ...res, cost: performance.now() - start } : res
  } catch (e) {
    return { ok: false, error: errorText(e) }
  }
}

// Live mode of PineTS: a page size bigger than any chart runs every bar at once, then each next() takes the
// latest candles from the provider and runs only the bars that changed
const sessions = createSessions({
  start: (req, feed) =>
    withAlerts(
      new PineTS(
        chartProvider(feed.bars, req, feed.notes) as never,
        CHART_TICKER,
        req.timeframe,
        req.candles.length
      ),
      req
    ).run(
      runnable(req),
      undefined,
      Number.MAX_SAFE_INTEGER
    ) as unknown as AsyncGenerator<LiveContext | null>,
  pineBars,
  respond,
  runFull: run
})

// ---------- Strategies ----------

const nOf = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const sOf = (v: unknown): string => (typeof v === 'string' ? v : '')
const entryKey = (id: string, dir: number): string => `${dir}|${id}`

// Why the engine closed a trade: the comment of the exit order, else what its id tells. strategy.close and close_all
// have a fixed id, a reversal carries the id of the entry of the other side; any other id is the name the script gave
// to its strategy.exit (the engine does not say whether its stop or its limit filled).
const CLOSE_ID = /^Close (entry\(s\) order|position order)/
function exitOf(
  x: Record<string, unknown>,
  isEntry: (id: string) => boolean // of the other side
): Pick<StrategyTrade, 'exitId' | 'exitKind'> {
  const id = sOf(x.exit_id)
  const comment = sOf(x.exit_comment).trim()
  if (comment === 'Margin call' && CLOSE_ID.test(id)) return { exitKind: 'margin' }
  if (id !== '' && isEntry(id)) return { exitKind: 'reverse' }
  if (comment !== '') return { exitId: comment }
  if (CLOSE_ID.test(id)) return { exitKind: 'signal' }
  return id === '' ? {} : { exitId: id }
}

// opened: the entries of the run (entryKey), to tell a reversal from an exit order
function tradesOf(raw: unknown, open: boolean, opened: ReadonlySet<string>): StrategyTrade[] {
  const list = Array.isArray(raw) ? raw : []
  return list.map((r) => {
    const x = (typeof r === 'object' && r !== null ? r : {}) as Record<string, unknown>
    const size = nOf(x.size)
    return {
      dir: size >= 0 ? ('long' as const) : ('short' as const),
      entryTime: Math.round(nOf(x.entry_time) / 1000),
      entryPrice: nOf(x.entry_price),
      exitTime: open ? null : Math.round(nOf(x.exit_time) / 1000),
      exitPrice: open ? null : nOf(x.exit_price),
      size: Math.abs(size),
      profit: open ? null : nOf(x.profit),
      fees: nOf(x.commission),
      entryId: sOf(x.entry_id) || sOf(x.entry_comment),
      ...(open ? {} : exitOf(x, (id) => opened.has(entryKey(id, -Math.sign(size)))))
    }
  })
}

// ---------- Entries skipped for lack of cash ----------
// The engine drops an entry its cash cannot pay (or fills only the closing leg of a reversal) without a word. Its list
// of pending orders is replaced right after each round of fills: what the round dropped is read there, bookkeeping only.
interface EngineOrder {
  id?: unknown
  status?: string
  category?: string
  type?: string
  bar?: number
  direction?: unknown
  limit?: number
  stop?: number
  oca_name?: unknown
  qty?: number
  _base_qty?: number // its own size, without the position it reverses
  _placed?: number // its number, in the order they were placed
  _isReversalEntry?: boolean
}
interface EngineBroker {
  pending_orders?: EngineOrder[]
  opentrades?: { entry_id?: unknown; entry_bar_index?: number; entry_price: number; size: number }[]
  config?: EngineConfig
  risk_rules?: object
  initial_capital?: number
  netprofit?: number
  position_size?: number
}
interface EngineConfig {
  pyramiding?: number
  default_qty_value?: number
  commission_type?: string
  commission_value?: number
  slippage?: number
  margin_long?: number
  margin_short?: number
}
interface EngineContext {
  idx?: number
  _pathAt?: number // where the broker is in the bar: -1 = a margin call left from the bar before
  _fillOnVertex?: boolean // true while an order fills at the open
  data?: { open?: { get: (back: number) => number } }
  pine?: { syminfo?: { mintick?: number; mincontract?: number; pointvalue?: number } }
  strategy?: EngineBroker
}
const isShort = (direction: unknown): boolean => direction === -1 || direction === 'short'

function skippedByRound(ctx: EngineContext, broker: EngineBroker, candles: Candle[]): number {
  const idx = ctx.idx ?? 0
  const open = broker.opentrades ?? []
  // strategy.risk rules drop entries for other reasons
  if (ctx._pathAt === -1 || Object.keys(broker.risk_rules ?? {}).length > 0) return 0
  return (broker.pending_orders ?? []).filter((o) => {
    if ((o.category ?? 'entry') !== 'entry' || !((o.bar ?? idx) < idx)) return false
    if (o.status === 'filled')
      return (
        o._isReversalEntry === true &&
        !open.some((x) => x.entry_id === o.id && x.entry_bar_index === idx)
      )
    if (o.status !== 'cancelled' || o.oca_name) return false
    // already as many trades of that side as the script allows (a lot below the quantity step is a rounding leftover)
    const dir = isShort(o.direction) ? -1 : 1
    const same = open.filter((x) => x.size * dir >= 1e-6).length
    if (same >= (broker.config?.pyramiding ?? 1)) return false
    // a level the bar did not reach: the script cancelled that order itself
    const k = candles[idx]
    if (o.type === 'stop') return !!k && (dir === 1 ? k.high >= o.stop! : k.low <= o.stop!)
    if (o.type === 'limit') return !!k && (dir === 1 ? k.low <= o.limit! : k.high >= o.limit!)
    return o.type === 'market'
  }).length
}

// ---------- Entries sized at the open they fill at ----------
// The engine sizes a market entry at the close of the signal, then drops it when the next open makes it dearer than the
// cash. An entry of the default size is sized again as it fills (entrySize.ts): its quantity is read for the first time
// just before the engine's cash check, which is then met. An entry with a quantity of its own is left alone.
// Returns what prepares an order, to call on each one waiting.
function sizeEntriesAtOpen(ctx: EngineContext, broker: EngineBroker): (o: EngineOrder) => void {
  const first = broker.config ?? {}
  const pct = first.default_qty_value ?? 100
  const commissionType = first.commission_type
  const commissionPct = first.commission_value ?? 0
  // Which orders have the default size: the engine reads the default quantity to size any order, the commission only
  // when the order has no quantity of its own, then numbers it
  const byDefault = new Set<number>()
  let usesDefault = false
  const tracked = (config: EngineConfig): EngineConfig =>
    Object.defineProperties(config, {
      default_qty_value: {
        enumerable: true,
        configurable: true,
        get: () => {
          usesDefault = false
          return pct
        }
      },
      commission_type: {
        enumerable: true,
        configurable: true,
        get: () => {
          usesDefault = true
          return commissionType
        }
      }
    })
  // strategy() runs on every bar and replaces the settings by a copy
  let config = tracked(first)
  let count = 0
  // the account the cash check of a market order reads, once, right after its quantity
  let placement: object | undefined
  let checked: object | null = null
  Object.defineProperties(broker, {
    config: {
      enumerable: true,
      configurable: true,
      get: () => config,
      set: (next: EngineConfig) => {
        config = tracked(next)
      }
    },
    _placeCount: {
      configurable: true,
      get: () => count,
      set: (n: number) => {
        count = n
        if (usesDefault) byDefault.add(n)
        usesDefault = false
      }
    },
    _placement: {
      configurable: true,
      get: () => {
        const answer = checked ?? placement
        checked = null
        return answer
      },
      set: (next: object | undefined) => {
        placement = next
        checked = null
      }
    }
  })

  const sizeOf = (o: EngineOrder, asked: number): number => {
    const { mintick = 0.01, mincontract, pointvalue = 1 } = ctx.pine?.syminfo ?? {}
    const open = ctx.data?.open?.get(0) ?? NaN
    const dir = isShort(o.direction) ? -1 : 1
    const position = broker.position_size ?? 0
    const against = position * dir < 0
    // strategy.order against a position only reduces it
    if (!Number.isFinite(open) || (against && o.category !== 'entry')) return asked
    const price = open + dir * (config.slippage ?? 0) * mintick
    const marginPct = (dir === 1 ? config.margin_long : config.margin_short) ?? 100
    const mark = against ? price : open
    const profit = (broker.opentrades ?? []).reduce(
      (sum, x) => sum + (mark - x.entry_price) * x.size * pointvalue,
      0
    )
    const closing = against ? Math.abs(position) : 0
    const units = entryUnits({
      equity:
        (broker.initial_capital ?? 0) +
        (broker.netprofit ?? 0) +
        profit -
        (closing * price * pointvalue * commissionPct) / 100,
      held: against ? 0 : (Math.abs(position) * open * pointvalue * marginPct) / 100,
      price: price * pointvalue,
      pct,
      commissionPct,
      marginPct
    })
    const step = mincontract && mincontract > 0 ? mincontract : 1e-6
    const decimals = Math.min(10, Math.max(0, Math.ceil(-Math.log10(step))))
    const own = Number((Math.floor((units / step) * (1 + 1e-10)) * step).toFixed(decimals))
    // no cash left: the check refuses it (a reversal still closes the position)
    if (own <= 0 && closing === 0) {
      if (marginPct > 0) checked = { idx: ctx.idx, price: open, equity: -Infinity }
      return asked
    }
    if (own > 0 && marginPct > 0) checked = { idx: ctx.idx, price: open, equity: Infinity }
    if (o._base_qty !== undefined) o._base_qty = own
    return closing + own
  }

  const prepared = new WeakSet<EngineOrder>()
  return (o) => {
    if (prepared.has(o) || o.type !== 'market' || (o.category ?? 'entry') !== 'entry') return
    if (o._placed === undefined || !byDefault.has(o._placed)) return
    prepared.add(o)
    let qty = o.qty ?? 0
    let sized = false
    Object.defineProperty(o, 'qty', {
      enumerable: true,
      configurable: true,
      get: () => {
        if (!sized && ctx._fillOnVertex === true && (ctx.idx ?? 0) > (o.bar ?? Infinity)) {
          sized = true
          qty = sizeOf(o, qty)
        }
        return qty
      },
      set: (next: number) => {
        qty = next
      }
    })
  }
}

// Sizes the entries at their open, and counts those skipped all the same
function followOrders(pine: PineTS, candles: Candle[]): () => number[] {
  const skipped: number[] = [] // time of the bar of each one
  const watch = (ctx: EngineContext, broker: EngineBroker): void => {
    const prepare = sizeEntriesAtOpen(ctx, broker)
    let orders = broker.pending_orders ?? []
    Object.defineProperty(broker, 'pending_orders', {
      enumerable: true,
      configurable: true,
      get: () => {
        orders.forEach(prepare)
        return orders
      },
      set: (next: EngineOrder[]) => {
        const time = candles[ctx.idx ?? 0]?.time ?? 0
        skipped.push(...Array<number>(skippedByRound(ctx, broker, candles)).fill(time))
        orders = next
      }
    })
  }
  const engine = pine as unknown as { _initializeContext: (...a: unknown[]) => EngineContext }
  const init = engine._initializeContext
  if (typeof init !== 'function') return () => []
  engine._initializeContext = function (this: unknown, ...args: unknown[]) {
    const ctx = init.apply(this, args)
    let broker = ctx.strategy
    Object.defineProperty(ctx, 'strategy', {
      enumerable: true,
      configurable: true,
      get: () => broker,
      set: (next: EngineBroker | undefined) => {
        broker = next
        if (next) watch(ctx, next)
      }
    })
    return ctx
  }
  return () => skipped
}

export async function runStrategy(req: StrategyRunRequest): Promise<StrategyRunResponse> {
  if (req.candles.length < 30) return { ok: false, error: 'Not enough candles to backtest' }
  try {
    const code = applyStrategySettings(uniqueInputTitles(req.code), req.settings)
    const notes = newNotes()
    const pine = req.timeframe
      ? new PineTS(
          chartProvider(() => pineBars(req.candles), req, notes) as never,
          CHART_TICKER,
          req.timeframe,
          req.candles.length
        )
      : new PineTS(toPineData(req.candles) as never)
    const skipped = followOrders(pine, req.candles)
    const hasInputs = req.inputs !== undefined && Object.keys(req.inputs).length > 0
    const ctx = hasInputs ? await pine.run(new Indicator(code, req.inputs)) : await pine.run(code)
    const s = (ctx as unknown as { strategy?: Record<string, unknown> }).strategy
    if (!s) return { ok: false, error: 'The engine returned no strategy result' }
    const opened = new Set(
      [s.closedtrades, s.opentrades]
        .flatMap((l) => (Array.isArray(l) ? (l as Record<string, unknown>[]) : []))
        .map((x) => entryKey(sOf(x.entry_id), Math.sign(nOf(x.size))))
    )
    const closed = tradesOf(s.closedtrades, false, opened)
    const open = tradesOf(s.opentrades, true, opened)
    const initialCapital = nOf(s.initial_capital)
    const grossProfit = nOf(s.grossprofit)
    const grossLoss = nOf(s.grossloss)
    const win = nOf(s.wintrades)
    const loss = nOf(s.losstrades)
    const report: StrategyReport = {
      initialCapital,
      equityFinal: nOf(s.equity),
      netProfit: nOf(s.netprofit),
      netProfitPct: initialCapital > 0 ? (nOf(s.netprofit) / initialCapital) * 100 : 0,
      grossProfit,
      grossLoss,
      maxDrawdown: nOf(s.max_drawdown),
      maxDrawdownPct: nOf(s.max_drawdown_percent_value),
      winTrades: win,
      lossTrades: loss,
      winRate: win + loss > 0 ? (win / (win + loss)) * 100 : null,
      profitFactor: grossLoss > 0 ? grossProfit / grossLoss : null,
      sharpe: nOf(s.sharpe_ratio) || null,
      sortino: nOf(s.sortino_ratio) || null,
      cagr: nOf(s.cagr),
      buyHoldPct: nOf(s.buy_and_hold_per_gain),
      openProfit: nOf(s.openprofit),
      positionSize: nOf(s.position_size),
      skippedEntries: skipped().length,
      skippedAt: skipped(),
      trades: [...closed, ...open],
      equity: equityAfter(closed, initialCapital),
      bars: req.candles.length,
      from: req.candles[0].time,
      to: req.candles[req.candles.length - 1].time,
      warnings: [
        ...(Array.isArray(ctx.warnings) ? ctx.warnings : []).map((w: unknown) =>
          typeof w === 'string' ? w : JSON.stringify(w)
        ),
        ...notes.warnings
      ]
    }
    return { ok: true, report }
  } catch (e) {
    return { ok: false, error: errorText(e) }
  }
}

interface WorkerMessage {
  id: number
  req: IndicatorRunRequest
  strategyReq?: StrategyRunRequest
  release?: string[]
}

// The door of the isolated context: scriptHost.ts gives it as a variable of the function that wraps this file
declare const scriptPort: {
  onmessage: ((event: { data: WorkerMessage }) => void) | null
  postMessage: (value: unknown) => void
}

// Errors of a JavaScript / TypeScript script, with the line of its source. The engine trims the source and wraps it in
// a function that starts one line above, so its « (line:column) » is moved back; an error met while running gives no
// line: the only line with the name it complains about, when there is just one.
function withLine(raw: string, code: string): string {
  if (!runsAsCode(code)) return raw
  const error = raw.replace(
    /^'import' and 'export' may only.*$/,
    'import and export are not available in scripts'
  )
  const at = /\s*\((\d+):\d+\)$/.exec(error)
  if (at) {
    const above = (/^\s*/.exec(code)?.[0].match(/\n/g) ?? []).length
    return `Line ${Number(at[1]) - 1 + above}: ${error.slice(0, at.index)}`
  }
  const name =
    /^([\w$]+) is not (?:defined|a function)/.exec(error) ?? /\(reading '([\w$]+)'\)/.exec(error)
  if (!name) return error
  const word = new RegExp(`(?<![\\w$])${name[1].replace(/\$/g, '\\$')}(?![\\w$])`)
  const lines = code
    .split('\n')
    .flatMap((text, i) => (!/^\s*\/\//.test(text) && word.test(text) ? [i + 1] : []))
  return lines.length === 1 ? `Line ${lines[0]}: ${error}` : error
}

async function answer(msg: WorkerMessage): Promise<unknown> {
  if (isPlainScript((msg.strategyReq ?? msg.req).code))
    return msg.strategyReq
      ? { ok: false, error: 'This script draws on the chart: it gives no trades to test' }
      : runPlain(msg.req)
  await hookLogs()
  const needs = !msg.strategyReq && msg.req.askFirst ? await framesAsked(msg.req) : []
  if (needs.length > 0) return { ok: false, error: 'Other timeframes to load', needs }
  const res = msg.strategyReq
    ? await runStrategy(msg.strategyReq)
    : msg.req.session && msg.req.candles.length > 0
      ? await sessions.run(msg.req.session, msg.req)
      : await run(msg.req)
  return res.ok ? res : { ...res, error: withLine(res.error, (msg.strategyReq ?? msg.req).code) }
}

const reply = (id: number, res: unknown): void => {
  try {
    scriptPort.postMessage({ id, res })
  } catch (e) {
    // a value that cannot be copied out of the process (a function in a plot...)
    scriptPort.postMessage({ id, res: { ok: false, error: errorText(e) } })
  }
}

scriptPort.onmessage = ({ data: msg }) => {
  if (msg.release) return sessions.release(msg.release)
  const req = msg.strategyReq ?? msg.req
  if (req.packed) {
    req.candles = unpackCandles(req.packed)
    delete req.packed
  }
  answer(msg).then(
    (res) => reply(msg.id, res),
    (e) => reply(msg.id, { ok: false, error: errorText(e) })
  )
}
