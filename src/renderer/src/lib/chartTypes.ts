import type { Candle } from '../../../shared/types'
import { CLEAR, MARKET_COLORS, type ChartType } from './chartTheme'
import { atr } from '../../../shared/ta'
import { toHeikinAshi } from './heikinAshi'

export interface ChartTypeDef {
  id: ChartType
  group: 'bars' | 'lines' | 'areas' | 'other' | 'nonTime'
  label: string
  timeBased: boolean // false: bars are built from price moves, not from time (indicators and drawings do not apply)
}

// Order = order of the menu, grouped by similarity
export const CHART_TYPE_DEFS: ChartTypeDef[] = [
  { id: 'bars', group: 'bars', label: 'Bars', timeBased: true },
  { id: 'candles', group: 'bars', label: 'Candles', timeBased: true },
  { id: 'hollow', group: 'bars', label: 'Hollow candles', timeBased: true },
  { id: 'volumeCandles', group: 'bars', label: 'Volume candles', timeBased: true },
  { id: 'highLow', group: 'bars', label: 'High-low', timeBased: true },
  { id: 'line', group: 'lines', label: 'Line', timeBased: true },
  { id: 'lineMarkers', group: 'lines', label: 'Line with markers', timeBased: true },
  { id: 'step', group: 'lines', label: 'Step line', timeBased: true },
  { id: 'area', group: 'areas', label: 'Area', timeBased: true },
  { id: 'hlcArea', group: 'areas', label: 'HLC area', timeBased: true },
  { id: 'columns', group: 'areas', label: 'Columns', timeBased: true },
  { id: 'heikin', group: 'other', label: 'Heikin Ashi', timeBased: true },
  { id: 'renko', group: 'nonTime', label: 'Renko', timeBased: false },
  { id: 'lineBreak', group: 'nonTime', label: 'Line break', timeBased: false },
  { id: 'kagi', group: 'nonTime', label: 'Kagi', timeBased: false },
  { id: 'pf', group: 'nonTime', label: 'Point & figure', timeBased: false },
  { id: 'range', group: 'nonTime', label: 'Range', timeBased: false }
]

export const CHART_TYPE_IDS = CHART_TYPE_DEFS.map((d) => d.id)
export const isTimeBased = (type: ChartType): boolean =>
  CHART_TYPE_DEFS.find((d) => d.id === type)?.timeBased !== false

// ---------- Points given to the series ----------

export interface OhlcPoint {
  time: number
  open: number
  high: number
  low: number
  close: number
}
export interface HollowPoint extends OhlcPoint {
  color: string
  borderColor: string
  wickColor: string
}
export interface VolCandlePoint extends OhlcPoint {
  w: number
  up: boolean
}
// HLC area and point & figure also carry the open (and close): the markers of the library find the top and the bottom of
// a bar only on a complete one, and drew the others at the top of the chart
export interface HlcPoint {
  time: number
  open: number
  high: number
  low: number
  close: number
}
export interface LinePoint {
  time: number
  value: number
  color?: string
}
export interface PfPoint {
  time: number // the candle that opened the column
  open: number
  high: number
  low: number
  close: number
  box: number
  up: boolean
}

// Two significant digits: a readable size
function nice(x: number, fallback: number): number {
  const v = Number(x.toPrecision(2))
  return v > 0 ? v : fallback > 0 ? fallback : 1
}

// The average range of the closed bars: the bar being made would change the size of every brick as it moves
export function brickSize(candles: Candle[]): number {
  const last = candles[candles.length - 1]
  const range = atr(candles.slice(-200, -1), 14).at(-1) ?? 0
  return nice(range, last ? Math.abs(last.close) * 0.01 : 1)
}

// Times must grow strictly (a source bar can make several bricks)
function stamp<T extends { time: number }>(items: T[]): T[] {
  let prev = -Infinity
  for (const it of items) {
    it.time = Math.max(it.time, prev + 1)
    prev = it.time
  }
  return items
}

export function toRenko(candles: Candle[], size: number): OhlcPoint[] {
  const out: OhlcPoint[] = []
  if (candles.length === 0 || size <= 0) return out
  const anchor = candles[0].close
  for (const c of candles) {
    let guard = 0
    for (;;) {
      if (++guard > 5000) break
      const last = out[out.length - 1]
      if (!last) {
        if (c.close >= anchor + size)
          out.push({
            time: c.time,
            open: anchor,
            close: anchor + size,
            high: anchor + size,
            low: anchor
          })
        else if (c.close <= anchor - size)
          out.push({
            time: c.time,
            open: anchor,
            close: anchor - size,
            high: anchor,
            low: anchor - size
          })
        else break
        continue
      }
      const up = last.close > last.open
      const top = Math.max(last.open, last.close)
      const bottom = Math.min(last.open, last.close)
      if (up && c.close >= top + size)
        out.push({ time: c.time, open: top, close: top + size, high: top + size, low: top })
      else if (up && c.close <= bottom - size)
        out.push({
          time: c.time,
          open: bottom,
          close: bottom - size,
          high: bottom,
          low: bottom - size
        })
      else if (!up && c.close <= bottom - size)
        out.push({
          time: c.time,
          open: bottom,
          close: bottom - size,
          high: bottom,
          low: bottom - size
        })
      else if (!up && c.close >= top + size)
        out.push({ time: c.time, open: top, close: top + size, high: top + size, low: top })
      else break
    }
  }
  return stamp(out)
}

export function toRange(candles: Candle[], size: number): OhlcPoint[] {
  const out: OhlcPoint[] = []
  if (candles.length === 0 || size <= 0) return out
  let open = candles[0].open
  let hi = open
  let lo = open
  let lastHi = true // which extreme was reached last
  for (const c of candles) {
    const path =
      c.close >= c.open ? [c.open, c.low, c.high, c.close] : [c.open, c.high, c.low, c.close]
    for (const p of path) {
      let guard = 0
      for (;;) {
        if (p > hi) {
          hi = p
          lastHi = true
        }
        if (p < lo) {
          lo = p
          lastHi = false
        }
        if (hi - lo < size - size * 1e-9 || ++guard > 5000) break
        if (lastHi) {
          out.push({ time: c.time, open, high: lo + size, low: lo, close: lo + size })
          open = lo + size
        } else {
          out.push({ time: c.time, open, high: hi, low: hi - size, close: hi - size })
          open = hi - size
        }
        hi = open
        lo = open
      }
    }
  }
  return stamp(out)
}

// Three-line break: a line is added when the close passes the last line's extreme; a reversal must pass the last 3 lines
export function toLineBreak(candles: Candle[], lines = 3): OhlcPoint[] {
  const out: OhlcPoint[] = []
  for (const c of candles) {
    const last = out[out.length - 1]
    if (!last) {
      const prev = candles[0].close
      if (c.close !== prev)
        out.push({
          time: c.time,
          open: prev,
          close: c.close,
          high: Math.max(prev, c.close),
          low: Math.min(prev, c.close)
        })
      continue
    }
    const up = last.close > last.open
    const recent = out.slice(-lines)
    if (up) {
      if (c.close > last.close)
        out.push({ time: c.time, open: last.close, close: c.close, high: c.close, low: last.close })
      else if (c.close < Math.min(...recent.map((l) => Math.min(l.open, l.close))))
        out.push({ time: c.time, open: last.open, close: c.close, high: last.open, low: c.close })
    } else {
      if (c.close < last.close)
        out.push({ time: c.time, open: last.close, close: c.close, high: last.close, low: c.close })
      else if (c.close > Math.max(...recent.map((l) => Math.max(l.open, l.close))))
        out.push({ time: c.time, open: last.open, close: c.close, high: c.close, low: last.open })
    }
  }
  return stamp(out)
}

// Kagi: one line that changes direction when the price reverses by `reversal`; drawn as a stepped line
export function toKagi(candles: Candle[], reversal: number): LinePoint[] {
  const out: LinePoint[] = []
  if (candles.length === 0 || reversal <= 0) return out
  out.push({ time: candles[0].time, value: candles[0].close })
  let dir = 0
  for (const c of candles) {
    const last = out[out.length - 1]
    if (dir === 0) {
      if (Math.abs(c.close - last.value) >= reversal) {
        dir = c.close > last.value ? 1 : -1
        out.push({
          time: c.time,
          value: c.close,
          color: dir > 0 ? MARKET_COLORS.up : MARKET_COLORS.down
        })
      }
    } else if (dir > 0) {
      if (c.close > last.value) last.value = c.close
      else if (last.value - c.close >= reversal) {
        dir = -1
        out.push({ time: c.time, value: c.close, color: MARKET_COLORS.down })
      }
    } else if (c.close < last.value) last.value = c.close
    else if (c.close - last.value >= reversal) {
      dir = 1
      out.push({ time: c.time, value: c.close, color: MARKET_COLORS.up })
    }
  }
  return stamp(out)
}

// Point & figure: columns of X (rising) and O (falling) boxes, 3-box reversal
export function toPointFigure(candles: Candle[], box: number, reversal = 3): PfPoint[] {
  const out: PfPoint[] = []
  if (candles.length === 0 || box <= 0) return out
  // A box counts once crossed whole: the last one under a high, the first one over a low
  const idx = (x: number): number => Math.floor(x / box + 1e-9)
  const under = (x: number): number => Math.ceil(x / box - 1e-9)
  let lo = 0
  let hi = 0
  let up = true
  let started = false
  let time = candles[0].time
  const base = idx(candles[0].close)
  const flush = (): void => {
    if (!started) return
    const low = lo * box
    const high = (hi + 1) * box
    out.push({ time, open: up ? low : high, high, low, close: up ? high : low, box, up })
  }
  for (const c of candles) {
    const h = idx(c.high)
    const l = under(c.low)
    if (!started) {
      if (h >= base + 1) {
        started = true
        up = true
        lo = base
        hi = h
        time = c.time
      } else if (l <= base - 1) {
        started = true
        up = false
        hi = base
        lo = l
        time = c.time
      }
      continue
    }
    if (up) {
      if (h > hi) hi = h
      else if (l <= hi - reversal) {
        flush()
        up = false
        const top = hi - 1
        hi = top
        lo = l
        time = c.time
      }
    } else if (l < lo) lo = l
    else if (h >= lo + reversal) {
      flush()
      up = true
      const bottom = lo + 1
      lo = bottom
      hi = h
      time = c.time
    }
  }
  flush()
  return stamp(out)
}

// ---------- Time based types ----------

export function hollowPoints(candles: Candle[]): HollowPoint[] {
  return candles.map((c, i) => {
    const prev = i > 0 ? candles[i - 1].close : c.open
    const color = c.close >= prev ? MARKET_COLORS.up : MARKET_COLORS.down
    const hollow = c.close >= c.open
    return {
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      color: hollow ? CLEAR : color,
      borderColor: color,
      wickColor: color
    }
  })
}

// Candle width follows the volume (square root, 95th percentile as the full width)
export function volumeCandlePoints(candles: Candle[]): VolCandlePoint[] {
  const vols = candles
    .map((c) => c.volume)
    .filter((v) => v > 0)
    .sort((a, b) => a - b)
  const ref = vols.length > 0 ? vols[Math.min(vols.length - 1, Math.floor(vols.length * 0.95))] : 0
  return candles.map((c) => ({
    time: c.time,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    up: c.close >= c.open,
    w: ref > 0 ? Math.max(0.15, Math.min(1, Math.sqrt(c.volume / ref))) : 0.6
  }))
}

export function columnPoints(candles: Candle[]): LinePoint[] {
  return candles.map((c, i) => ({
    time: c.time,
    value: c.close,
    color:
      c.close >= (i > 0 ? candles[i - 1].close : c.open) ? MARKET_COLORS.up : MARKET_COLORS.down
  }))
}

// The bars that stand on the time axis, one per position: the candles, or the bricks / lines / columns of the types
// built from price moves. Everything that counts bars (Home view, marks, legend...) reads these. A brick has no volume.
export function axisBars(type: ChartType, candles: Candle[]): Candle[] {
  if (isTimeBased(type)) return candles
  const brick = (time: number, open: number, high: number, low: number, close: number): Candle => ({
    time,
    open,
    high,
    low,
    close,
    volume: 0
  })
  if (type === 'kagi')
    return (seriesPoints(type, candles) as LinePoint[]).map((p) =>
      brick(p.time, p.value, p.value, p.value, p.value)
    )
  return (seriesPoints(type, candles) as OhlcPoint[]).map((p) =>
    brick(p.time, p.open, p.high, p.low, p.close)
  )
}

// What the main series of a chart type is fed with. Time based types return one point per candle.
export function seriesPoints(type: ChartType, candles: Candle[]): unknown[] {
  switch (type) {
    case 'heikin':
      return toHeikinAshi(candles).map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close
      }))
    case 'hollow':
      return hollowPoints(candles)
    case 'volumeCandles':
      return volumeCandlePoints(candles)
    case 'highLow':
      return candles.map((c) => ({
        time: c.time,
        open: c.high,
        high: c.high,
        low: c.low,
        close: c.low
      }))
    case 'line':
    case 'lineMarkers':
    case 'step':
    case 'area':
      return candles.map((c) => ({ time: c.time, value: c.close }))
    case 'columns':
      return columnPoints(candles)
    case 'hlcArea':
      return candles.map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close
      }))
    case 'renko':
      return toRenko(candles, brickSize(candles))
    case 'range':
      return toRange(candles, brickSize(candles))
    case 'lineBreak':
      return toLineBreak(candles)
    case 'kagi':
      return toKagi(candles, brickSize(candles))
    case 'pf':
      return toPointFigure(candles, brickSize(candles))
    case 'bars':
    case 'candles':
    default:
      return candles.map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close
      }))
  }
}
