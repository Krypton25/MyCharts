import type { IndicatorDelta, IndicatorRunResponse } from './indicators'

// Live runs of a chart's indicators: an answer only carries what changed since the caller's last one.
// A Live tick moves the last bar or two, but a full answer is every point of every plot of the whole history
// (megabytes per cycle for a chart with a dozen scripts), copied from the worker to the main process and again
// to the window. Here each array of points is cut at its first difference; the rest of the answer (titles,
// colors, labels, lines, boxes, warnings) is small and always sent whole.

type Ok = Extract<IndicatorRunResponse, { ok: true }>
type Pt = {
  time: number
  value?: unknown
  color?: unknown
  v1?: unknown
  v2?: unknown
  price?: unknown
  color2?: unknown
  top?: unknown
  bottom?: unknown
  open?: unknown
  high?: unknown
  low?: unknown
  close?: unknown
  wickColor?: unknown
  borderColor?: unknown
}
type WithPoints = { title: string; points: Pt[] }

const PARTS = ['plots', 'fills', 'backgrounds', 'shapes', 'candles', 'barColors'] as const
type Part = (typeof PARTS)[number]

// The same object first: a Live session's answers keep the points of the bars that did not move (worker.ts)
const samePt = (a: Pt, b: Pt): boolean =>
  a === b ||
  (a.time === b.time &&
    a.value === b.value &&
    a.color === b.color &&
    a.v1 === b.v1 &&
    a.v2 === b.v2 &&
    a.price === b.price &&
    a.color2 === b.color2 &&
    a.top === b.top &&
    a.bottom === b.bottom &&
    a.open === b.open &&
    a.high === b.high &&
    a.low === b.low &&
    a.close === b.close &&
    a.wickColor === b.wickColor &&
    a.borderColor === b.borderColor)

// Index of the first point that differs (the shorter length when one is the start of the other)
function firstDiff(a: Pt[], b: Pt[]): number {
  if (a === b) return a.length // the same answer again (no new candle data)
  const n = Math.min(a.length, b.length)
  let k = 0
  while (k < n && samePt(a[k], b[k])) k++
  return k
}

// candles / barColors are optional: absent = none
const items = (r: Ok, part: Part): WithPoints[] => (r[part] ?? []) as unknown as WithPoints[]

// Same lists of plots / fills / backgrounds / shapes, in the same order: only their points can be cut
function sameShape(a: Ok, b: Ok): boolean {
  return PARTS.every((part) => {
    const x = items(a, part)
    const y = items(b, part)
    return x.length === y.length && x.every((it, i) => it.title === y[i].title)
  })
}

// `next` as changes since `prev` (sent under version `base`), or null when the shapes differ: send `next` whole
export function makeDelta(
  prev: IndicatorRunResponse,
  next: IndicatorRunResponse,
  base: number
): Ok | null {
  if (!prev.ok || !next.ok || !sameShape(prev, next)) return null
  const delta: Required<IndicatorDelta> = {
    base,
    plots: [],
    fills: [],
    backgrounds: [],
    shapes: [],
    candles: [],
    barColors: []
  }
  const out: Ok = { ...next }
  for (const part of PARTS) {
    const before = items(prev, part)
    const cut = items(next, part).map((it, i) => {
      const from = firstDiff(before[i].points, it.points)
      delta[part].push(from)
      return { ...it, points: it.points.slice(from) }
    })
    ;(out as unknown as Record<Part, WithPoints[]>)[part] = cut
  }
  out.delta = delta
  return out
}

// The whole answer again from the one the caller holds (`prev`, version `delta.base`) and the changes;
// null when they do not fit together (the caller then asks for a whole answer)
export function applyDelta(
  prev: IndicatorRunResponse,
  res: IndicatorRunResponse
): IndicatorRunResponse | null {
  if (!res.ok || !res.delta) return res
  if (!prev.ok || !sameShape(prev, res)) return null
  const delta = res.delta
  const out: Ok = { ...res }
  delete out.delta
  for (const part of PARTS) {
    const before = items(prev, part)
    const froms = delta[part] ?? []
    const tails = items(res, part)
    if (froms.length !== tails.length) return null
    const merged: WithPoints[] = []
    for (let i = 0; i < tails.length; i++) {
      const from = froms[i]
      if (!Number.isInteger(from) || from < 0 || from > before[i].points.length) return null
      // unchanged arrays are kept as they were: the drawing code skips them by identity
      merged.push(
        tails[i].points.length === 0 && from === before[i].points.length
          ? { ...tails[i], points: before[i].points }
          : { ...tails[i], points: before[i].points.slice(0, from).concat(tails[i].points) }
      )
    }
    ;(out as unknown as Record<Part, WithPoints[]>)[part] = merged
  }
  return out
}
