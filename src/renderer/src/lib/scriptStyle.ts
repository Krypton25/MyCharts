import type {
  IndicatorCandles,
  IndicatorForced,
  IndicatorRunResponse,
  PlotStyle
} from '../../../shared/indicators'
import type { TextKey } from '../i18n'

// Style tab, beyond the lines: every element a script draws (plots with several colours, fills, backgrounds, markers,
// candles, labels, lines, boxes, tables...) with the colours it uses, and the user's changes applied to its result
// before anything is drawn. A colour is known by its #rrggbb: the shades of one colour (75 % and 50 % see-through) are
// one swatch and keep their ratio. Saved in ActiveIndicator.style beside the plots, under a key with a prefix.

type Ok = Extract<IndicatorRunResponse, { ok: true }>
type Css = string | null | undefined
type Recolor = (c: string) => string

export interface StyleSwatch {
  key: string // the script's colour, '#rrggbb' or '#rrggbbaa' (its most opaque shade); '*' = every colour
  value: string // the colour shown
}
export interface StyleElement {
  key: string // in ActiveIndicator.style
  name: string | null // given by the script
  label: TextKey // kind of element
  swatches: StyleSwatch[]
}

const MAX_SWATCHES = 16 // more colours than that (gradients): one swatch for all of them
const ALL = '*'
const CLEAR = 'rgba(0,0,0,0)'

interface Rgba {
  rgb: string
  a: number
}
const parsed = new Map<string, Rgba | null>()
function parse(css: string): Rgba | null {
  const known = parsed.get(css)
  if (known !== undefined) return known
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(css)
  const fn = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(css)
  const two = (v: string): string => Math.min(255, Number(v)).toString(16).padStart(2, '0')
  const out = hex
    ? { rgb: `#${hex[1].toLowerCase()}`, a: hex[2] ? parseInt(hex[2], 16) / 255 : 1 }
    : fn
      ? {
          rgb: `#${two(fn[1])}${two(fn[2])}${two(fn[3])}`,
          a: fn[4] === undefined ? 1 : Math.min(1, Number(fn[4]))
        }
      : null
  if (parsed.size > 5000) parsed.clear()
  parsed.set(css, out)
  return out
}
const join = ({ rgb, a }: Rgba): string =>
  a >= 1
    ? rgb
    : rgb +
      Math.round(a * 255)
        .toString(16)
        .padStart(2, '0')

// ---------- The elements of a result ----------

type Drawings = IndicatorForced & Pick<Ok, 'polygons' | 'tables'>
const onlyDrawings = (r: Drawings): Drawings => ({
  labels: r.labels,
  lines: r.lines,
  boxes: r.boxes,
  polylines: r.polylines,
  linefills: r.linefills,
  polygons: r.polygons,
  tables: r.tables
})
const drawingsOf = (r: Ok): Drawings[] => [r, ...(r.forced ? [r.forced] : [])]

// One entry per kind of drawing: its colours, the drawings with other colours, and without the kind (hidden; the
// texts alone are only made see-through)
const DRAWINGS: {
  key: string
  label: TextKey
  colors: (d: Drawings) => Css[]
  apply: (d: Drawings, f: (c: Css) => string | null) => Partial<Drawings>
  drop?: Partial<Drawings>
}[] = [
  {
    key: 'labels',
    label: 'styleLabels',
    drop: { labels: [] },
    colors: (d) => d.labels.map((x) => x.color),
    apply: (d, f) => ({ labels: d.labels.map((x) => ({ ...x, color: f(x.color) })) })
  },
  {
    key: 'label-text',
    label: 'styleLabelText',
    colors: (d) => d.labels.flatMap((x) => (x.text ? [x.textColor, x.sub?.color] : [])),
    apply: (d, f) => ({
      labels: d.labels.map((x) => ({
        ...x,
        textColor: f(x.textColor),
        ...(x.sub ? { sub: { ...x.sub, color: f(x.sub.color) ?? CLEAR } } : {})
      }))
    })
  },
  {
    key: 'lines',
    label: 'styleLines',
    colors: (d) => [...d.lines.map((x) => x.color), ...(d.polylines ?? []).map((x) => x.lineColor)],
    apply: (d, f) => ({
      lines: d.lines.map((x) => ({ ...x, color: f(x.color) })),
      ...(d.polylines
        ? { polylines: d.polylines.map((x) => ({ ...x, lineColor: f(x.lineColor) })) }
        : {})
    })
  },
  {
    key: 'areas',
    label: 'styleAreas',
    colors: (d) => [
      ...(d.linefills ?? []).map((x) => x.color),
      ...(d.polylines ?? []).map((x) => x.fillColor),
      ...(d.polygons ?? []).map((x) => x.color)
    ],
    apply: (d, f) => ({
      ...(d.linefills
        ? { linefills: d.linefills.map((x) => ({ ...x, color: f(x.color) ?? CLEAR })) }
        : {}),
      ...(d.polylines
        ? { polylines: d.polylines.map((x) => ({ ...x, fillColor: f(x.fillColor) })) }
        : {}),
      ...(d.polygons
        ? { polygons: d.polygons.map((x) => ({ ...x, color: f(x.color) ?? CLEAR })) }
        : {})
    })
  },
  {
    key: 'boxes',
    label: 'styleBoxes',
    drop: { boxes: [] },
    colors: (d) => d.boxes.flatMap((x) => [x.bgColor, x.borderWidth > 0 ? x.borderColor : null]),
    apply: (d, f) => ({
      boxes: d.boxes.map((x) => ({
        ...x,
        bgColor: f(x.bgColor),
        borderColor: f(x.borderColor)
      }))
    })
  },
  {
    key: 'box-text',
    label: 'styleBoxText',
    colors: (d) => d.boxes.map((x) => (x.text ? x.textColor : null)),
    apply: (d, f) => ({ boxes: d.boxes.map((x) => ({ ...x, textColor: f(x.textColor) })) })
  },
  {
    key: 'tables',
    label: 'styleTables',
    drop: { tables: [] },
    colors: (d) =>
      (d.tables ?? []).flatMap((x) => [
        x.bgColor,
        x.frameWidth > 0 ? x.frameColor : null,
        x.borderWidth > 0 ? x.borderColor : null,
        ...x.rows.flatMap((row) => row.map((c) => c?.bgColor))
      ]),
    apply: (d, f) => ({
      tables: d.tables?.map((x) => ({
        ...x,
        bgColor: f(x.bgColor),
        frameColor: f(x.frameColor),
        borderColor: f(x.borderColor),
        rows: x.rows.map((row) => row.map((c) => c && { ...c, bgColor: f(c.bgColor) }))
      }))
    })
  },
  {
    key: 'table-text',
    label: 'styleTableText',
    colors: (d) =>
      (d.tables ?? []).flatMap((x) =>
        x.rows.flatMap((row) => row.map((c) => (c?.text ? c.textColor : null)))
      ),
    apply: (d, f) => ({
      tables: d.tables?.map((x) => ({
        ...x,
        rows: x.rows.map((row) => row.map((c) => c && { ...c, textColor: f(c.textColor) }))
      }))
    })
  }
]

const drawingKey = (key: string): string => `draw:${key}`
const fillKey = (title: string): string => `fill:${title}`
const backgroundKey = (title: string): string => `bg:${title}`
const shapeKey = (title: string): string => `shape:${title}`
const candlesKey = (title: string): string => `candles:${title}`
const barColorKey = (title: string): string => `bars:${title}`

const candleColors = (c: IndicatorCandles): Css[] => [
  c.color,
  c.wickColor,
  c.borderColor,
  ...c.points.flatMap((p) => [p.color, p.wickColor, p.borderColor])
]

// Titles the engine makes up when the script gives none
const nameOf = (title: string): string | null =>
  title === '' || /^(fill|bgcolor|barcolor|plotshape|plotchar|shape)?#?\d*$/i.test(title)
    ? null
    : title

// The colours of an element, in the order they come, one per #rrggbb; with the user's changes
function swatchesOf(colors: Iterable<Css>, style: PlotStyle | undefined): StyleSwatch[] {
  const found = new Map<string, number>()
  for (const css of new Set(colors)) {
    const c = css ? parse(css) : null
    if (c && c.a > 0) found.set(c.rgb, Math.max(found.get(c.rgb) ?? 0, c.a))
  }
  const own = style?.colors ?? {}
  if (found.size > MAX_SWATCHES) return [{ key: ALL, value: own[ALL] ?? [...found.keys()][0] }]
  return [...found].map(([rgb, a]) => {
    const key = Object.keys(own).find((k) => k.slice(0, 7) === rgb) ?? join({ rgb, a })
    return { key, value: own[key] ?? key }
  })
}

// Colours of a plot whose colour changes along the way (null: it has one colour, edited as such)
export function plotSwatches(
  p: Ok['plots'][number],
  style: PlotStyle | undefined
): StyleSwatch[] | null {
  const list = swatchesOf(
    p.points.map((pt) => pt.color),
    style
  )
  const single = list.length < 2 && list[0]?.key !== ALL && !style?.colors
  return single ? null : list
}

// Everything the result draws besides its plots, with its colours
const elementCache = new WeakMap<Ok, { key: string; list: StyleElement[] }>()
export function styleElements(r: Ok, style: Record<string, PlotStyle> | undefined): StyleElement[] {
  const key = JSON.stringify(style ?? null)
  const hit = elementCache.get(r)
  if (hit?.key === key) return hit.list
  const one = (
    prefixed: string,
    title: string,
    label: TextKey,
    colors: Iterable<Css>
  ): StyleElement => ({
    key: prefixed,
    name: nameOf(title),
    label,
    swatches: swatchesOf(colors, style?.[prefixed])
  })
  const list = [
    ...r.fills.map((x) =>
      one(
        fillKey(x.title),
        x.title,
        'styleFill',
        x.points.flatMap((p) => [p.color, p.color2])
      )
    ),
    ...r.backgrounds.map((x) =>
      one(
        backgroundKey(x.title),
        x.title,
        'styleBackground',
        x.points.map((p) => p.color)
      )
    ),
    ...r.shapes.map((x) =>
      one(shapeKey(x.title), x.title, 'styleMarkers', [
        ...x.points.map((p) => p.color),
        x.text ? x.textColor : null
      ])
    ),
    ...(r.candles ?? []).map((x) =>
      one(candlesKey(x.title), x.title, 'styleCandles', candleColors(x))
    ),
    ...(r.barColors ?? []).map((x) =>
      one(
        barColorKey(x.title),
        x.title,
        'styleBarColors',
        x.points.map((p) => p.color)
      )
    ),
    ...DRAWINGS.map((k) => one(drawingKey(k.key), '', k.label, drawingsOf(r).flatMap(k.colors)))
  ]
    .filter((e) => e.swatches.length > 0)
    .filter((e, i, all) => all.findIndex((x) => x.key === e.key) === i)
  elementCache.set(r, { key, list })
  return list
}

// ---------- The user's changes, applied ----------

function recolorer(colors: Record<string, string>): Recolor {
  const rules = new Map(
    Object.entries(colors).flatMap(([from, to]) => {
      const target = parse(to)
      const source = from === ALL ? { rgb: ALL, a: 1 } : parse(from)
      return target && source ? [[source.rgb, { target, ref: source.a || 1 }] as const] : []
    })
  )
  const done = new Map<string, string>()
  return (css) => {
    const hit = done.get(css)
    if (hit !== undefined) return hit
    const c = parse(css)
    const rule = c ? (rules.get(c.rgb) ?? rules.get(ALL)) : undefined
    const out =
      c && rule
        ? join({ rgb: rule.target.rgb, a: Math.min(1, (c.a / rule.ref) * rule.target.a) })
        : css
    done.set(css, out)
    return out
  }
}

type Look = 'hidden' | Recolor | null // null: as the script draws it
const lookOf = (style: PlotStyle | undefined): Look =>
  style?.visible === false ? 'hidden' : style?.colors ? recolorer(style.colors) : null

// The elements of a list, without the hidden ones, the others through `paint` when they have new colours
const restyle = <T extends { title: string }>(
  list: T[],
  looks: (title: string) => Look,
  paint: (x: T, f: Recolor) => T
): T[] =>
  list.flatMap((x) => {
    const look = looks(x.title)
    return look === 'hidden' ? [] : [look ? paint(x, look) : x]
  })

const styledCache = new WeakMap<Ok, { key: string; res: Ok }>()

// The result as the user styled it (the same object when nothing was changed)
export function applyStyle(r: Ok, style: Record<string, PlotStyle> | undefined): Ok {
  if (!style || !Object.entries(style).some(([k, s]) => s.colors || /^[a-z]+:/.test(k))) return r
  const key = JSON.stringify(style)
  const hit = styledCache.get(r)
  if (hit?.key === key) return hit.res
  const looks =
    (prefixed: (title: string) => string) =>
    (title: string): Look =>
      lookOf(style[prefixed(title)])
  const opt = <T>(f: Recolor, c: T): T | string => (typeof c === 'string' ? f(c) : c)
  const drawn = (d: Drawings): Drawings =>
    DRAWINGS.reduce((acc: Drawings, k) => {
      const look = lookOf(style[drawingKey(k.key)])
      if (!look) return acc
      return {
        ...acc,
        ...(look === 'hidden'
          ? (k.drop ?? k.apply(acc, () => CLEAR))
          : k.apply(acc, (c) => (c ? look(c) : null)))
      }
    }, d)
  const res: Ok = {
    ...r,
    // hiding a plot and its single colour are handled where the series are made (indicatorPlan.ts)
    plots: r.plots.map((p) => {
      const colors = style[p.title]?.colors
      if (!colors) return p
      const f = recolorer(colors)
      return {
        ...p,
        points: p.points.map((pt) => (pt.color ? { ...pt, color: f(pt.color) } : pt))
      }
    }),
    fills: restyle(r.fills, looks(fillKey), (x, f) => ({
      ...x,
      points: x.points.map((p) => ({
        ...p,
        color: p.color && f(p.color),
        ...(p.color2 ? { color2: f(p.color2) } : {})
      }))
    })),
    backgrounds: restyle(r.backgrounds, looks(backgroundKey), (x, f) => ({
      ...x,
      points: x.points.map((p) => ({ ...p, color: f(p.color) }))
    })),
    shapes: restyle(r.shapes, looks(shapeKey), (x, f) => ({
      ...x,
      textColor: f(x.textColor),
      points: x.points.map((p) => ({ ...p, color: f(p.color) }))
    })),
    ...(r.candles
      ? {
          candles: restyle(r.candles, looks(candlesKey), (x, f) => ({
            ...x,
            color: f(x.color),
            wickColor: opt(f, x.wickColor),
            borderColor: opt(f, x.borderColor),
            points: x.points.map((p) => ({
              ...p,
              color: opt(f, p.color),
              wickColor: opt(f, p.wickColor),
              borderColor: opt(f, p.borderColor)
            }))
          }))
        }
      : {}),
    ...(r.barColors
      ? {
          barColors: restyle(r.barColors, looks(barColorKey), (x, f) => ({
            ...x,
            points: x.points.map((p) => ({ ...p, color: f(p.color) }))
          }))
        }
      : {}),
    ...drawn(onlyDrawings(r)),
    ...(r.forced ? { forced: drawn(r.forced) } : {})
  }
  styledCache.set(r, { key, res })
  return res
}
