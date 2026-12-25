import type { ITimeScaleApi, Logical, Time } from 'lightweight-charts'

// Pixel x of a bar position. The chart itself answers 0 for a fractional position (a time between two bars,
// e.g. a drawing made on another timeframe): interpolate from the bar before.
export function xAtLogical(ts: ITimeScaleApi<Time>, logical: number): number | null {
  const f = Math.floor(logical)
  const x0 = ts.logicalToCoordinate(f as Logical)
  // (options() copies them all: only for a position between two bars)
  return x0 === null || f === logical ? x0 : x0 + (logical - f) * ts.options().barSpacing
}

// Distance (pixels) from point P to the segment AB
export function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return Math.hypot(px - ax, py - ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}
