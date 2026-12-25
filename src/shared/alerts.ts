import type { InputValue } from './indicators'
import { isRefreshRate, type RefreshRate } from './refresh'
import { isTimeframeName } from './timeframes'
import type { Timeframe } from './types'
import { isChartNative, type ChartNative } from './autodraw/chartPatternSetup'
import { renamedHarmonicInputs } from './autodraw/harmonicSetup'

// Types shared by main, preload and renderer for alerts.
// Alerts live in the profile preferences (key "alerts"); the journal in "alertLog". The main process checks them
// (it keeps working while the window is hidden in the system tray) and tells the window when one fires.

// cross = either way. above / below are states, not crossings: the alert fires as soon as a check finds the value
// on that side (the first check included), then waits until the value has gone back to the other side.
export type AlertDirection = 'up' | 'down' | 'cross' | 'above' | 'below'
export const isStateDir = (d: AlertDirection): d is 'above' | 'below' =>
  d === 'above' || d === 'below'

// A snapshot of the indicator at the time the alert was made (later changes of the script do not alter the alert)
export interface AlertScript {
  name: string
  code: string
  inputs: Record<string, InputValue>
  native?: 'autoHarmonics' | ChartNative // a drawing computed by the app (inputs: every value, defaults included)
}

// Figures of the watchlist columns an alert can watch (in %): the day, the hour (crypto), 7 and 30 days, the extended session
export const ALERT_METRICS = [
  'changePct',
  'pct1h',
  'pct7d',
  'pct30d',
  'extPct',
  'marketCap'
] as const // marketCap: in dollars, not in %
export type AlertMetric = (typeof ALERT_METRICS)[number]
// Their names in a sentence, the level and its unit come after ("7d change up through 5%")
export const ALERT_METRIC_NAME: Record<AlertMetric, string> = {
  changePct: 'Change',
  pct1h: '1h change',
  pct7d: '7d change',
  pct30d: '30d change',
  extPct: 'Pre/post-market change',
  marketCap: 'Market cap'
}

// A line of a drawing watched by an alert, in (time, price): through (t1, p1) and (t2, p2), a flat line when t1 = t2.
// It counts from `from` (seconds) onwards, extended to the right without end.
export interface AlertLine {
  t1: number
  p1: number
  t2: number
  p2: number
  from: number
}

// Price of a line at `time`, on the clock (null before it starts)
export function linePrice(l: AlertLine, time: number): number | null {
  if (time < l.from) return null
  return l.t1 === l.t2 ? l.p1 : l.p1 + ((l.p2 - l.p1) * (time - l.t1)) / (l.t2 - l.t1)
}

export const MAX_ALERT_LINES = 24

export type AlertCondition =
  | { kind: 'price'; level: number; dir: AlertDirection } // the price crosses a level (or is above / below it)
  | { kind: 'metric'; metric: AlertMetric; level: number; dir: AlertDirection } // a change in % (or the market cap, in dollars) crosses a level
  | { kind: 'event'; event: 'earnings'; days: number } // the next earnings announcement of the stock is at most `days` days away
  | {
      kind: 'plot'
      script: AlertScript
      plot: string
      level: number
      dir: AlertDirection
      plot2?: string
    } // a line of an indicator crosses a level, or another line of it (plot2: level unused)
  | { kind: 'pine'; script: AlertScript } // alertcondition() / alert() calls of a Pine script
  | {
      kind: 'drawing'
      drawingId: string
      label: string // kind of drawing, for the messages ("Trend line")
      lines: AlertLine[] // kept in step with the drawing when it is moved
      // The chart it was made on: a sloped line is straight on its bars (no axis: on the clock, older alerts), and on
      // the logarithm of the price when its scale is
      axis?: Timeframe
      log?: boolean
      dir: 'up' | 'down' | 'cross'
    } // the price crosses a line of a drawing (trend line, level, channel, rectangle edges, fib levels)

export interface AlertDef {
  id: string
  name: string
  providerId: string
  symbol: string
  timeframe: Timeframe // timeframe of the indicator (price alerts watch the price itself); the first of `timeframes`
  timeframes?: Timeframe[] // indicator alerts: every timeframe examined (2 or more; absent = `timeframe` alone)
  watchlistId?: string // every ticker of this watchlist is examined instead of `symbol` (not for price and drawing alerts)
  condition: AlertCondition
  enabled: boolean
  live?: RefreshRate // refresh rate of the checks ("live" mode: the forming bar is examined too). Without it (Auto): price alerts watch the 1-minute candles, indicators are examined once their bar has closed
  once: boolean // turns itself off after it fires
  sound: boolean
  webhook?: boolean // also sent to the address of Settings > System > Webhook (main/alerts/webhook.ts)
  createdAt: number
  lastFiredAt?: number
}

export interface AlertLogEntry {
  id: string
  alertId: string
  name: string
  providerId: string
  symbol: string
  timeframe: Timeframe
  time: number // ms since epoch
  message: string
}

// What the main process sends to the window when an alert fires
export interface AlertFiredEvent {
  entry: AlertLogEntry
  sound: boolean
}

// Live state of the checks, for the panel (alert id -> state)
export interface AlertRuntime {
  checkedAt?: number // ms
  error?: string
  targets?: number // symbol × timeframe pairs examined (watchlist or several timeframes)
  failing?: number // how many of them failed at their last check
}

export const MAX_ALERTS = 100
export const MAX_ALERT_TIMEFRAMES = 8
export const MAX_ALERT_TARGETS = 300 // symbol × timeframe pairs one alert examines at most

// Alerts that may watch a whole watchlist, and those that may run on several timeframes
export const scansWatchlist = (c: AlertCondition): boolean =>
  c.kind !== 'price' && c.kind !== 'drawing'
export const hasTimeframes = (c: AlertCondition): boolean => c.kind === 'plot' || c.kind === 'pine'
export const alertTimeframes = (a: AlertDef): Timeframe[] =>
  hasTimeframes(a.condition) && a.timeframes && a.timeframes.length > 1
    ? a.timeframes
    : [a.timeframe]
export const MAX_LOG = 200

// Timeframe in Pine's notation
export const PINE_TF: Record<string, string> = {
  '1m': '1',
  '5m': '5',
  '15m': '15',
  '30m': '30',
  '1h': '60',
  '2h': '120',
  '4h': '240',
  '6h': '360',
  '12h': '720',
  '1d': 'D',
  '1w': 'W',
  '1M': 'M',
  '3M': '3M',
  '6M': '6M',
  '1Y': '12M'
}
// Seconds in a Pine timeframe string ("1", "60", "D", "W", "3M"...); null if it is not one
export function tfSeconds(tf: string): number | null {
  const m = /^(\d*)([SDWMsdwm]?)$/.exec(tf.trim())
  if (!m || (m[1] === '' && m[2] === '')) return null
  const k = m[1] === '' ? 1 : Number(m[1])
  switch (m[2].toUpperCase()) {
    case 'S':
      return k
    case 'D':
      return k * 86400
    case 'W':
      return k * 7 * 86400
    case 'M':
      return k * 2628003
    default:
      return k * 60 // plain number = minutes
  }
}

// The app timeframe of a Pine timeframe string, among the plain ones ("D" -> 1d, "240" -> 4h); null if none
export function appTimeframeOf(pineTf: string): Timeframe | null {
  const sec = tfSeconds(pineTf)
  if (sec === null) return null
  const hit = Object.entries(PINE_TF).find(([, p]) => tfSeconds(p) === sec)
  return hit ? (hit[0] as Timeframe) : null
}
export const pineTimeframeOf = (tf: Timeframe): string => {
  const known = PINE_TF[tf]
  if (known) return known
  const m = /^(\d+)([mhd])$/.exec(tf) // custom timeframe
  if (!m) return 'D'
  return m[2] === 'm' ? m[1] : m[2] === 'h' ? String(Number(m[1]) * 60) : m[1] + 'D'
}

// Validates saved alerts (never trust saved data blindly)
export function sanitizeAlerts(raw: unknown): AlertDef[] {
  if (!Array.isArray(raw)) return []
  const out: AlertDef[] = []
  const ids = new Set<string>()
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  const dirOf = (v: unknown): AlertDirection =>
    v === 'up' || v === 'down' || v === 'above' || v === 'below' ? v : 'cross'
  const scriptOf = (v: unknown): AlertScript | null => {
    if (typeof v !== 'object' || v === null) return null
    const s = v as Record<string, unknown>
    if (typeof s.code !== 'string' || s.code.length > 200_000) return null
    const inputs: Record<string, InputValue> = {}
    if (typeof s.inputs === 'object' && s.inputs !== null) {
      for (const [k, x] of Object.entries(s.inputs as Record<string, unknown>)) {
        if (typeof x === 'boolean' || num(x) || (typeof x === 'string' && x.length <= 200))
          inputs[k] = x
      }
    }
    return {
      name: typeof s.name === 'string' ? s.name.slice(0, 80) : 'Script',
      code: s.code,
      inputs: s.native === 'autoHarmonics' ? renamedHarmonicInputs(inputs) : inputs,
      ...(s.native === 'autoHarmonics' || isChartNative(s.native) ? { native: s.native } : {})
    }
  }
  for (const r of raw) {
    if (typeof r !== 'object' || r === null || out.length >= MAX_ALERTS) continue
    const x = r as Record<string, unknown>
    if (
      typeof x.id !== 'string' ||
      ids.has(x.id) ||
      typeof x.providerId !== 'string' ||
      typeof x.symbol !== 'string'
    )
      continue
    const c = (
      typeof x.condition === 'object' && x.condition !== null ? x.condition : {}
    ) as Record<string, unknown>
    let condition: AlertCondition | null = null
    if (c.kind === 'price' && num(c.level))
      condition = { kind: 'price', level: c.level, dir: dirOf(c.dir) }
    else if (
      c.kind === 'metric' &&
      num(c.level) &&
      (ALERT_METRICS as readonly unknown[]).includes(c.metric)
    )
      condition = {
        kind: 'metric',
        metric: c.metric as AlertMetric,
        level: c.level,
        dir: dirOf(c.dir)
      }
    else if (
      c.kind === 'event' &&
      c.event === 'earnings' &&
      num(c.days) &&
      c.days >= 0 &&
      c.days <= 60
    )
      condition = { kind: 'event', event: 'earnings', days: Math.round(c.days) }
    else if (c.kind === 'plot' && num(c.level) && typeof c.plot === 'string') {
      const script = scriptOf(c.script)
      if (script) {
        condition = {
          kind: 'plot',
          script,
          plot: c.plot.slice(0, 120),
          level: c.level,
          dir: dirOf(c.dir)
        }
        if (typeof c.plot2 === 'string' && c.plot2 !== '') condition.plot2 = c.plot2.slice(0, 120)
      }
    } else if (c.kind === 'drawing' && typeof c.drawingId === 'string' && Array.isArray(c.lines)) {
      const lines = (c.lines as unknown[])
        .map((v) => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}))
        .filter((l) => num(l.t1) && num(l.p1) && num(l.t2) && num(l.p2) && num(l.from))
        .slice(0, MAX_ALERT_LINES)
        .map((l) => ({
          t1: l.t1 as number,
          p1: l.p1 as number,
          t2: l.t2 as number,
          p2: l.p2 as number,
          from: l.from as number
        }))
      const dir = dirOf(c.dir)
      if (lines.length > 0)
        condition = {
          kind: 'drawing',
          drawingId: c.drawingId.slice(0, 40),
          label: typeof c.label === 'string' ? c.label.slice(0, 60) : 'Drawing',
          lines,
          dir: dir === 'up' || dir === 'down' ? dir : 'cross',
          ...(isTimeframeName(c.axis) ? { axis: c.axis } : {}),
          ...(c.log === true ? { log: true } : {})
        }
    } else if (c.kind === 'pine') {
      const script = scriptOf(c.script)
      if (script) condition = { kind: 'pine', script }
    }
    if (!condition) continue
    ids.add(x.id)
    const a: AlertDef = {
      id: x.id,
      name: typeof x.name === 'string' && x.name ? x.name.slice(0, 80) : x.symbol,
      providerId: x.providerId,
      symbol: x.symbol,
      timeframe: (typeof x.timeframe === 'string' ? x.timeframe : '1d') as Timeframe,
      condition,
      enabled: x.enabled !== false,
      once: x.once === true,
      sound: x.sound !== false,
      createdAt: num(x.createdAt) ? x.createdAt : Date.now()
    }
    if (num(x.lastFiredAt)) a.lastFiredAt = x.lastFiredAt
    if (x.webhook === true) a.webhook = true
    if (isRefreshRate(x.live)) a.live = x.live // (older versions saved a number of seconds: still valid)
    if (typeof x.watchlistId === 'string' && x.watchlistId && scansWatchlist(condition))
      a.watchlistId = x.watchlistId.slice(0, 60)
    if (Array.isArray(x.timeframes) && hasTimeframes(condition)) {
      const tfs = [
        ...new Set(
          (x.timeframes as unknown[]).filter(
            (v): v is Timeframe => typeof v === 'string' && /^\d*[a-zA-Z]{1,2}$/.test(v)
          )
        )
      ].slice(0, MAX_ALERT_TIMEFRAMES)
      if (tfs.length > 1) {
        a.timeframes = tfs
        a.timeframe = tfs[0]
      }
    }
    out.push(a)
  }
  return out
}

export function sanitizeAlertLog(raw: unknown): AlertLogEntry[] {
  if (!Array.isArray(raw)) return []
  const out: AlertLogEntry[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null || out.length >= MAX_LOG) continue
    const x = r as Record<string, unknown>
    if (typeof x.id !== 'string' || typeof x.alertId !== 'string' || typeof x.time !== 'number')
      continue
    out.push({
      id: x.id,
      alertId: x.alertId,
      name: String(x.name ?? '').slice(0, 80),
      providerId: String(x.providerId ?? ''),
      symbol: String(x.symbol ?? ''),
      timeframe: String(x.timeframe ?? '1d') as Timeframe,
      time: x.time,
      message: String(x.message ?? '').slice(0, 300)
    })
  }
  return out
}
