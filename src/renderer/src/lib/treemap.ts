// Treemap layout and colours shared by the heatmaps of the Market overview.

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}
export interface Weighted {
  value: number
}

// Squarified treemap (Bruls, Huizing, van Wijk): rows of tiles laid along the shorter side, a row grows while it
// makes its tiles closer to squares. Returns one rectangle per item, in the order given (sorted by value, largest first).
export function squarify<T extends Weighted>(items: T[], box: Rect): { item: T; rect: Rect }[] {
  const total = items.reduce((s, i) => s + i.value, 0)
  if (total <= 0 || box.w <= 0 || box.h <= 0) return []
  const scale = (box.w * box.h) / total
  const areas = items.map((i) => i.value * scale)
  const out: { item: T; rect: Rect }[] = []
  let rect = { ...box }
  let start = 0
  const worst = (from: number, to: number, side: number): number => {
    let sum = 0
    let max = 0
    let min = Infinity
    for (let k = from; k < to; k++) {
      sum += areas[k]
      max = Math.max(max, areas[k])
      min = Math.min(min, areas[k])
    }
    const s2 = sum * sum
    const side2 = side * side
    return Math.max((side2 * max) / s2, s2 / (side2 * min))
  }
  while (start < items.length) {
    const side = Math.min(rect.w, rect.h)
    let end = start + 1
    while (end < items.length && worst(start, end + 1, side) <= worst(start, end, side)) end++
    const sum = areas.slice(start, end).reduce((s, a) => s + a, 0)
    if (rect.w >= rect.h) {
      // a column on the left
      const w = sum / rect.h
      let y = rect.y
      for (let k = start; k < end; k++) {
        const h = areas[k] / w
        out.push({ item: items[k], rect: { x: rect.x, y, w, h } })
        y += h
      }
      rect = { x: rect.x + w, y: rect.y, w: rect.w - w, h: rect.h }
    } else {
      // a row on top
      const h = sum / rect.w
      let x = rect.x
      for (let k = start; k < end; k++) {
        const w = areas[k] / h
        out.push({ item: items[k], rect: { x, y: rect.y, w, h } })
        x += w
      }
      rect = { x: rect.x, y: rect.y + h, w: rect.w, h: rect.h - h }
    }
    start = end
  }
  return out
}

// Red under 0, green over, grey near 0; full colour at ±`full` %
export function colorOf(pct: number | null, full = 3): string {
  if (pct === null) return '#4a4e58'
  const k = Math.min(1, Math.abs(pct) / full)
  const from = [74, 78, 88]
  const to = pct >= 0 ? [8, 153, 129] : [242, 54, 69]
  const c = from.map((f, i) => Math.round(f + (to[i] - f) * k))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}
