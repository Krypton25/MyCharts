// Names of price levels that would be written over each other ("15m ADX BO Gap" on "4h ADX BO Gap") become one name:
// "15m · 4h ADX BO Gap". Decided in pixels at each paint: zooming in sets them apart again. The lines do not move.

import type { IndicatorLabel } from '../../../shared/indicators'
import { isClear } from './readableColor'

export interface LevelName {
  x: number // candle position, as the labels
  y: number // px
  size: string
  parts: { text: string; color: string | null }[] // what differs, in the order the script drew them
  rest: string // what they share
  tooltip?: string
}

interface Row {
  y: number
  labels: IndicatorLabel[]
}

// A name right of its point, without a box, of two words or more: the first one tells the levels apart
const NAME = /^(\S+) ([^\n]+)$/
const nameOf = (l: IndicatorLabel): RegExpExecArray | null =>
  l.style === 'label_left' && l.yloc === 'price' && !l.note && !l.sub && isClear(l.color)
    ? NAME.exec(l.text)
    : null

const joined = (a: Row, b: Row): Row => {
  const n = a.labels.length + b.labels.length
  return {
    y: (a.y * a.labels.length + b.y * b.labels.length) / n,
    labels: [...a.labels, ...b.labels]
  }
}
// A row joined to the one above it moves the name: the result can then touch the next one above
const settle = (rows: Row[], row: Row, gap: number): Row[] => {
  const last = rows.at(-1)
  return last && row.y - last.y < gap
    ? settle(rows.slice(0, -1), joined(last, row), gap)
    : [...rows, row]
}

const unique = <T>(list: T[], key: (v: T) => string): T[] =>
  [...new Map(list.map((v) => [key(v), v] as const).reverse()).values()].reverse()

// The names to draw as one, and the labels they replace
export function mergeLevelNames(
  labels: IndicatorLabel[],
  toY: (price: number) => number | null,
  pxOf: (size: string) => number
): { names: LevelName[]; replaced: Set<IndicatorLabel> } {
  const groups = Map.groupBy(
    labels.flatMap((label) => {
      const rest = nameOf(label)?.[2]
      const y = rest ? toY(label.y) : null
      return rest && y !== null ? [{ label, rest, y }] : []
    }),
    (e) => `${e.label.x}|${e.label.size}|${e.rest}`
  )
  const order = new Map(labels.map((l, i) => [l, i]))
  const names = [...groups.values()].flatMap((group) => {
    const { label, rest } = group[0]
    return group
      .toSorted((a, b) => a.y - b.y)
      .reduce<Row[]>((rows, e) => settle(rows, { y: e.y, labels: [e.label] }, pxOf(label.size)), [])
      .filter((row) => row.labels.length > 1)
      .map((row) => {
        const members = row.labels.toSorted((a, b) => order.get(a)! - order.get(b)!)
        const tips = unique(
          members.flatMap((l) => l.tooltip ?? []),
          (t) => t
        )
        return {
          members,
          name: {
            x: label.x,
            y: row.y,
            size: label.size,
            rest,
            parts: unique(
              members.map((l) => ({ text: nameOf(l)![1], color: l.textColor })),
              (p) => p.text
            ),
            ...(tips.length > 0 ? { tooltip: tips.join('\n') } : {})
          }
        }
      })
  })
  return {
    names: names.map((n) => n.name),
    replaced: new Set(names.flatMap((n) => n.members))
  }
}
