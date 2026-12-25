import type { Candle } from '../../shared/types'
import type {
  IndicatorAlertEvent,
  IndicatorBox,
  IndicatorLabel,
  IndicatorLine,
  IndicatorPlot,
  IndicatorPolygon,
  IndicatorRunRequest,
  IndicatorRunResponse,
  IndicatorTable,
  IndicatorTableCell
} from '../../shared/indicators'
import { appTimeframeOf } from '../../shared/alerts'
import { inputValues, isOverlayScript } from '../../shared/pineInputs'

// Plain scripts (shared/scriptLanguage.ts): TypeScript that gets the bars and gives back lines, labels, boxes, plots
// and tables, without the Pine engine. The editable copies of the app's own drawings (tools/native-scripts.ts). Part
// of the script engine (worker.ts): runs in the isolated process, in the context without any Node function, with the
// code the host already took the types from.

type Raw = Record<string, unknown>
type Main = (candles: Candle[], inputs: Raw, chart: Raw) => unknown

const KEPT = 8
const factories = new Map<string, () => unknown>()

// The compiled source. It runs from its first line at each call: nothing a script keeps goes from one run to another.
function factoryOf(code: string): () => unknown {
  const known = factories.get(code)
  if (known) return known
  // (this `Function` is the stand-in of scriptHost.ts)
  const made = new Function(
    `'use strict';${code}\n;return typeof main === 'function' ? main : null`
  ) as () => unknown
  if (factories.size >= KEPT) factories.delete(factories.keys().next().value as string)
  factories.set(code, made)
  return made
}

// ---------- What the script gave back, field by field: the window draws it without looking at it again ----------

const MAX_ITEMS = 20_000
const isRecord = (x: unknown): x is Raw => typeof x === 'object' && x !== null && !Array.isArray(x)
const list = (x: unknown): Raw[] => (Array.isArray(x) ? x.slice(0, MAX_ITEMS).filter(isRecord) : [])
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const num = (x: unknown, d: number): number => (finite(x) ? x : d)
const textOf = (x: unknown, d = ''): string => (typeof x === 'string' ? x : d)
const orNull = (x: unknown): string | null => (typeof x === 'string' ? x : null)
const oneOf = <T extends string>(x: unknown, all: readonly T[], d: T): T =>
  all.includes(x as T) ? (x as T) : d
// Only the optional fields that are there
const some = <T extends object>(fields: T): Partial<T> =>
  Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as Partial<T>
const optNum = (x: unknown): number | undefined => (finite(x) ? x : undefined)
const optText = (x: unknown): string | undefined => (typeof x === 'string' ? x : undefined)
const optTrue = (x: unknown): true | undefined => (x === true ? true : undefined)

const DASHES = ['solid', 'dashed', 'dotted'] as const
const EXTENDS = ['none', 'left', 'right', 'both'] as const
const ARROWS = ['left', 'right', 'both'] as const

const lineOf = (l: Raw): IndicatorLine[] =>
  finite(l.x1) && finite(l.y1) && finite(l.x2) && finite(l.y2)
    ? [
        {
          x1: l.x1,
          y1: l.y1,
          x2: l.x2,
          y2: l.y2,
          extend: oneOf(l.extend, EXTENDS, 'none'),
          color: orNull(l.color),
          style: oneOf(l.style, DASHES, 'solid'),
          width: num(l.width, 1),
          ...some({ arrow: ARROWS.find((a) => a === l.arrow) })
        }
      ]
    : []

const labelOf = (l: Raw): IndicatorLabel[] =>
  finite(l.x) && finite(l.y)
    ? [
        {
          x: l.x,
          y: l.y,
          text: textOf(l.text),
          yloc: oneOf(l.yloc, ['price', 'abovebar', 'belowbar'] as const, 'price'),
          style: textOf(l.style, 'none'),
          color: orNull(l.color),
          textColor: orNull(l.textColor),
          size: textOf(l.size, 'small'),
          ...some({
            id: optNum(l.id),
            note: optText(l.note),
            sub: isRecord(l.sub)
              ? { text: textOf(l.sub.text), color: textOf(l.sub.color, '#ffffff') }
              : undefined,
            tooltip: optText(l.tooltip),
            gap: optNum(l.gap),
            nudge: optTrue(l.nudge)
          })
        }
      ]
    : []

const boxOf = (b: Raw): IndicatorBox[] =>
  finite(b.top) && finite(b.bottom)
    ? [
        {
          left: finite(b.left) ? b.left : null,
          top: b.top,
          right: finite(b.right) ? b.right : null,
          bottom: b.bottom,
          extend: oneOf(b.extend, EXTENDS, 'none'),
          borderColor: orNull(b.borderColor),
          borderStyle: oneOf(b.borderStyle, DASHES, 'solid'),
          borderWidth: num(b.borderWidth, 0),
          bgColor: orNull(b.bgColor),
          text: textOf(b.text),
          textColor: orNull(b.textColor),
          ...some({ textDx: optNum(b.textDx) })
        }
      ]
    : []

const polygonOf = (p: Raw): IndicatorPolygon[] => {
  const points = list(p.points).flatMap(({ x, y }) => (finite(x) && finite(y) ? [{ x, y }] : []))
  return points.length > 2 ? [{ points, color: textOf(p.color, 'rgba(0, 0, 0, 0)') }] : []
}

const cellOf = (c: unknown): IndicatorTableCell | null =>
  isRecord(c)
    ? {
        text: textOf(c.text),
        textColor: orNull(c.textColor),
        bgColor: orNull(c.bgColor),
        halign: oneOf(c.halign, ['left', 'center', 'right'] as const, 'center'),
        size: textOf(c.size, 'small'),
        colSpan: Math.max(1, Math.round(num(c.colSpan, 1))),
        ...some({ tooltip: optText(c.tooltip) })
      }
    : null

const tableOf = (t: Raw): IndicatorTable => ({
  position: textOf(t.position, 'top_right'),
  bgColor: orNull(t.bgColor),
  frameColor: orNull(t.frameColor),
  frameWidth: num(t.frameWidth, 0),
  borderColor: orNull(t.borderColor),
  borderWidth: num(t.borderWidth, 0),
  rows: (Array.isArray(t.rows) ? t.rows : [])
    .filter((r): r is unknown[] => Array.isArray(r))
    .map((r) => r.map(cellOf))
})

const STYLES = ['line', 'histogram', 'points', 'level', 'area'] as const
// One value per bar, in the order of the bars, whatever the script gave: the chart refuses anything else
function plotOf(p: Raw, i: number, candles: Candle[]): IndicatorPlot {
  const at = new Map(list(p.points).map((pt) => [pt.time, pt] as const))
  return {
    title: textOf(p.title, `Plot ${i + 1}`),
    color: textOf(p.color, '#2962ff'),
    lineWidth: num(p.lineWidth, 1),
    style: oneOf(p.style, STYLES, 'line'),
    ...some({
      cssColor: optText(p.cssColor),
      hidden: optTrue(p.hidden),
      breaks: optTrue(p.breaks),
      step: optTrue(p.step),
      histBase: optNum(p.histBase)
    }),
    points: candles.map(({ time }) => {
      const pt = at.get(time)
      return {
        time,
        value: finite(pt?.value) ? pt.value : null,
        ...some({ color: optText(pt?.color) })
      }
    })
  }
}

const alertOf = (e: Raw): IndicatorAlertEvent[] =>
  finite(e.time) ? [{ time: e.time, title: textOf(e.title), message: textOf(e.message) }] : []

const lineOfError = (e: unknown): string => {
  const at = /script\.js:(\d+)/.exec(String((e as { stack?: unknown } | null)?.stack ?? ''))
  return at ? `Line ${at[1]}: ` : ''
}

export function runPlain(req: IndicatorRunRequest): IndicatorRunResponse {
  if (req.candles.length === 0) return { ok: false, error: 'No candles to run on' }
  const start = performance.now()
  try {
    const main = factoryOf(req.code)()
    if (typeof main !== 'function')
      return { ok: false, error: 'The script has no function main(candles, inputs, chart)' }
    const raw = (main as Main)(req.candles, inputValues(req.code, req.inputs ?? {}), {
      timeframe: req.chart?.timeframe ?? appTimeframeOf(req.timeframe ?? '') ?? '1d',
      log: req.chart?.log === true,
      alerts: req.wantAlerts === true
    })
    if (!isRecord(raw)) return { ok: false, error: 'main() must return an object' }
    return {
      ok: true,
      overlay: isOverlayScript(req.code),
      plots: list(raw.plots).map((p, i) => plotOf(p, i, req.candles)),
      warnings: (Array.isArray(raw.warnings) ? raw.warnings : []).slice(0, 50).map(String),
      fills: [],
      backgrounds: [],
      shapes: [],
      labels: list(raw.labels).flatMap(labelOf),
      lines: list(raw.lines).flatMap(lineOf),
      boxes: list(raw.boxes).flatMap(boxOf),
      ...(raw.polygons === undefined ? {} : { polygons: list(raw.polygons).flatMap(polygonOf) }),
      ...(raw.tables === undefined ? {} : { tables: list(raw.tables).map(tableOf) }),
      ...(req.wantAlerts ? { alerts: list(raw.alerts).flatMap(alertOf) } : {}),
      cost: performance.now() - start
    }
  } catch (e) {
    return { ok: false, error: lineOfError(e) + String((e as Error | null)?.message ?? e) }
  }
}
