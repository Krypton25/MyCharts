// A second scale of the price pane that follows a manual zoom or move of the price axis: what the axis did to the
// candles on screen since its automatic range is done to the curves of the other scale, to the pixel.

interface Range {
  min: number
  max: number
}
interface Margins {
  top: number // shares of the height of the pane left empty
  bottom: number
}
interface Axis {
  log: boolean
  margins: Margins
  inverted: boolean
}
export interface AxisView {
  range: Range
  log: boolean
  margins: Margins
}

const inLog = (v: Range, log: boolean): Range =>
  log ? { min: Math.log(v.min), max: Math.log(v.max) } : v

// own: the automatic range of the other scale; was / now: the range of the price axis then and now
export function followRange(own: AxisView, axis: Axis, was: Range, now: Range): Range | null {
  const p0 = inLog(was, axis.log)
  const p1 = inLog(now, axis.log)
  const q = inLog(own.range, own.log)
  const span = q.max - q.min
  const inner = 1 - axis.margins.top - axis.margins.bottom
  const ownInner = 1 - own.margins.top - own.margins.bottom
  // a point at the share f of the height went to zoom * f + shift
  const zoom = (p0.max - p0.min) / (p1.max - p1.min)
  const shift =
    axis.margins.top * (1 - zoom) +
    (inner * (axis.inverted ? p0.min - p1.min : p1.max - p0.max)) / (p1.max - p1.min)
  const valueAt = (f: number): number =>
    q.max - (((f - shift) / zoom - own.margins.top) / ownInner) * span
  const max = valueAt(own.margins.top)
  const min = valueAt(1 - own.margins.bottom)
  const out = own.log ? { min: Math.exp(min), max: Math.exp(max) } : { min, max }
  return Number.isFinite(out.min) && Number.isFinite(out.max) && out.max > out.min ? out : null
}
