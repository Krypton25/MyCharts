import { t } from '../i18n'
import {
  MAX_ALERTS,
  MAX_ALERT_LINES,
  sanitizeAlerts,
  type AlertDef,
  type AlertLine
} from '../../../shared/alerts'
import type { Drawing } from '../../../shared/drawings'
import { KINDS, fibLevelsOf, fibLog, fibPrice } from './drawingKinds'
import { newId } from '../../../shared/newId'
import { setPrefShared } from './prefsBus'
import type { Timeframe } from '../../../shared/types'

// Alerts on drawings: the price crossing a trend line, a level, a channel, the edges of a rectangle or a fib level.
// The alert keeps a copy of the lines in (time, price); moving the drawing updates it, deleting it removes the alert.

const flat = (price: number, from: number): AlertLine => ({
  t1: 0,
  p1: price,
  t2: 0,
  p2: price,
  from
})
const sloped = (
  a: { time: number; price: number },
  b: { time: number; price: number }
): AlertLine =>
  a.time === b.time
    ? flat(a.price, a.time)
    : { t1: a.time, p1: a.price, t2: b.time, p2: b.price, from: Math.min(a.time, b.time) }

// The lines an alert on this drawing watches (null: this kind of drawing cannot carry an alert). log: on a log axis, as
// the chart it is made on
export function alertLinesOf(d: Drawing, log: boolean): AlertLine[] | null {
  if (d.pane) return null // the values of an indicator pane are not prices
  const [a, b, c] = d.points
  switch (d.kind) {
    case 'hline':
      return a ? [flat(a.price, 0)] : null
    case 'hray':
      return a ? [flat(a.price, a.time)] : null
    case 'crossLine':
      return a ? [flat(a.price, 0)] : null
    case 'trend':
    case 'ray':
    case 'arrowMarker':
    case 'infoLine':
    case 'trendAngle':
    case 'arrowLine':
      return a && b ? [sloped(a, b)] : null
    case 'extLine':
      return a && b ? [{ ...sloped(a, b), from: 0 }] : null
    case 'flatChannel':
      return a && b && c ? [sloped(a, b), flat(c.price, Math.min(a.time, b.time))] : null
    case 'disjointChannel': {
      if (!a || !b || !c) return null
      const end = { time: c.time + (b.time - a.time), price: c.price - (b.price - a.price) }
      return [sloped(a, b), sloped(c, end)]
    }
    case 'channel': {
      if (!a || !b || !c) return null
      // the parallel goes through c: the same distance in price, or in % on a log axis
      const base = sloped(a, b)
      const inLog = log && [a, b, c].every((p) => p.price > 0)
      const share = base.t1 === base.t2 ? 0 : (c.time - base.t1) / (base.t2 - base.t1)
      const atC = fibPrice(base.p1, base.p2, share, inLog)
      const shift = (p: number): number => (inLog ? (p * c.price) / atC : p + c.price - atC)
      return [base, { ...base, p1: shift(base.p1), p2: shift(base.p2) }]
    }
    case 'rect': {
      if (!a || !b) return null
      const from = Math.min(a.time, b.time)
      return [flat(Math.max(a.price, b.price), from), flat(Math.min(a.price, b.price), from)]
    }
    case 'fib': {
      if (!a || !b) return null
      const inLog = fibLog(d, { logScale: () => log })
      const from = Math.min(a.time, b.time)
      return fibLevelsOf(d)
        .filter((l) => l.on)
        .slice(0, MAX_ALERT_LINES)
        .map((l) => flat(fibPrice(b.price, a.price, l.value, inLog), from))
    }
    default:
      return null
  }
}

const split = (ticker: string): { providerId: string; symbol: string } => {
  const i = ticker.indexOf('|')
  return { providerId: ticker.slice(0, i), symbol: ticker.slice(i + 1) }
}

async function readAlerts(): Promise<AlertDef[] | null> {
  const res = await window.api.prefs.read('alerts')
  return res.ok ? sanitizeAlerts(res.value) : null
}

// Through the shared bus: the panel, the lines of the charts and the bells follow at once
const ORIGIN = {}
const writeAlerts = (next: AlertDef[]): void => setPrefShared('alerts', next, ORIGIN)

const isFor = (a: AlertDef, id: string): boolean =>
  a.condition.kind === 'drawing' && a.condition.drawingId === id

// Ids of the drawings that have an alert (for the 🔔 of the edit bar)
export async function drawingAlertIds(): Promise<Set<string>> {
  const all = (await readAlerts()) ?? []
  return new Set(
    all.flatMap((a) => (a.condition.kind === 'drawing' ? [a.condition.drawingId] : []))
  )
}

// 🔔 of the edit bar: a new alert on this drawing (price crossing either way), or the existing one removed.
// Returns whether the drawing now has an alert, or an error text.
export async function toggleDrawingAlert(
  ticker: string,
  d: Drawing,
  chart: { timeframe: Timeframe; log: boolean }
): Promise<boolean | string> {
  const all = await readAlerts()
  if (!all) return t('alSaveFailed')
  if (all.some((a) => isFor(a, d.id))) {
    writeAlerts(all.filter((a) => !isFor(a, d.id)))
    return false
  }
  const lines = alertLinesOf(d, chart.log)
  if (!lines || lines.length === 0) return t('alDrawingUnsupported')
  if (all.length >= MAX_ALERTS) return t('alLimit')
  const { providerId, symbol } = split(ticker)
  const label = t(KINDS[d.kind].label)
  const def: AlertDef = {
    id: newId(),
    name: `${symbol} · ${label}`,
    providerId,
    symbol,
    timeframe: '1m',
    condition: {
      kind: 'drawing',
      drawingId: d.id,
      label: label.toLowerCase(),
      lines,
      dir: 'cross',
      axis: chart.timeframe,
      ...(chart.log ? { log: true } : {})
    },
    enabled: true,
    once: false,
    sound: true,
    createdAt: Date.now()
  }
  writeAlerts([...all, def])
  return true
}

// After a change of the drawings of a ticker: alerts follow their drawing, and go away with it
export async function syncDrawingAlerts(list: Drawing[], removedIds: string[] = []): Promise<void> {
  const all = await readAlerts()
  if (!all || !all.some((a) => a.condition.kind === 'drawing')) return
  const gone = new Set(removedIds)
  const byId = new Map(list.map((d) => [d.id, d]))
  let changed = false
  const next = all.flatMap((a): AlertDef[] => {
    if (a.condition.kind !== 'drawing') return [a]
    if (gone.has(a.condition.drawingId)) {
      changed = true
      return []
    }
    const d = byId.get(a.condition.drawingId)
    const lines = d ? alertLinesOf(d, a.condition.log === true) : null
    if (!lines || JSON.stringify(lines) === JSON.stringify(a.condition.lines)) return [a]
    changed = true
    return [{ ...a, condition: { ...a.condition, lines } }]
  })
  if (changed) writeAlerts(next)
}
