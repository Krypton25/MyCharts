import { getEarningsDates } from '../market/calendar'
import { getProvider } from '../providers'
import { firstRunAnswer, isHeld } from '../indicators/scriptHolds'
import { isOver } from './schedule'
import type { Memory } from './memory'
import {
  ALERT_METRIC_NAME,
  isStateDir,
  linePrice,
  pineTimeframeOf,
  type AlertCondition,
  type AlertDef,
  type AlertDirection,
  type AlertLine,
  type AlertMetric
} from '../../shared/alerts'
import { chartPatternAlerts, isChartNative } from '../../shared/autodraw/chartPatternSetup'
import { harmonicAlerts } from '../../shared/autodraw/harmonicSetup'
import { timeToLogical } from '../../shared/barAxis'
import type { IndicatorRunRequest, IndicatorRunResponse } from '../../shared/indicators'
import { barSeen, movesSince } from '../../shared/priceMoves'
import { priceText } from '../../shared/smallPrice'
import { timeframeSeconds } from '../../shared/timeframes'
import { splitSignal } from '../../shared/webhook'
import type { Candle, CandlesRequest, CandlesResponse, Timeframe } from '../../shared/types'

// One check of one alert: what it says when it fires, null otherwise

export interface Firing {
  message: string
  data?: Record<string, unknown> // the latest object a script gave with its signal (shared/webhook.ts)
}
const said = (message: string | null): Firing | null => (message === null ? null : { message })

export interface AlertSources {
  // The candles and the scripts of the charts: an alert sees what the chart shows
  candlesFor: (req: CandlesRequest) => Promise<CandlesResponse>
  runIndicator: (req: IndicatorRunRequest) => Promise<IndicatorRunResponse>
  // The figures of the watchlist columns for one symbol
  metrics: (
    providerId: string,
    symbol: string
  ) => Promise<Partial<Record<AlertMetric, number | null>> | undefined>
}
// The latest bars of a symbol, asked once per round however many alerts watch it
export type Minutes = (a: AlertDef) => Promise<Candle[]>

const INDICATOR_BARS = 800
const AXIS_PAGES = 30 // older pages loaded at most to reach the first point of a drawing
const MAX_SEEN = 100

const big = (v: number): string => {
  const a = Math.abs(v)
  const [d, u] = a >= 1e12 ? [1e12, 'T'] : a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : [1, '']
  return `$${(v / d).toFixed(2).replace(/\.?0+$/, '')}${u}`
}
const dirText = (up: boolean): string => (up ? 'crossed above' : 'crossed below')

const wants = (dir: AlertDirection, up: boolean): boolean =>
  dir === 'cross' || dir === (up ? 'up' : 'down')

// Above / below: true when the value has just come to the watched side (the first check counts); it fires again
// only after the value went back to the other side
function entered(m: Memory, cur: number, level: number, dir: 'above' | 'below'): boolean {
  const holds = dir === 'above' ? cur > level : cur < level
  const fresh = holds && m.inState !== true
  m.inState = holds
  return fresh
}

// ---------- The price against levels: a price alert has one, a drawing the price of each of its lines ----------
// A sloped line moves between two checks: the side the price was on is told by where the line was then.
function checkLevels(
  m: Memory,
  candles: Candle[],
  levels: (number | null)[],
  dir: AlertDirection,
  name: string // "the trend line at ", or nothing for a price
): string | null {
  const last = candles[candles.length - 1]
  const { prevClose, bar, levels: were } = m
  m.prevClose = last.close
  m.bar = barSeen(last)
  m.levels = levels
  if (isStateDir(dir)) {
    const level = levels[0]
    return level !== null && entered(m, last.close, level, dir)
      ? `Price is ${dir} ${priceText(level)} (now ${priceText(last.close)})`
      : null
  }
  if (prevClose === undefined || !bar) return null // first check: only remember where we are
  const moves = movesSince(candles, bar)
  const high = Math.max(last.close, ...moves.map((x) => x.high))
  const low = Math.min(last.close, ...moves.map((x) => x.low))
  for (const [i, level] of levels.entries()) {
    if (level === null) continue
    const was = were?.[i] ?? level
    const up = prevClose < was && high >= level
    const down = prevClose > was && low <= level
    if ((up && wants(dir, true)) || (down && wants(dir, false)))
      return `Price ${dirText(up)} ${name}${priceText(level)} (now ${priceText(last.close)})`
  }
  return null
}

// Times of the bars a drawing was made on, from its first point on: a trend line is straight on the axis of the chart,
// where nights and weekends take no room. Kept, and only the newest bars asked again.
const axes = new Map<string, { time: number }[]>()
async function axisOf(
  a: AlertDef,
  timeframe: Timeframe,
  from: number,
  sources: AlertSources
): Promise<{ time: number }[]> {
  const feed = { providerId: a.providerId, symbol: a.symbol, timeframe }
  const key = `${a.providerId}|${a.symbol}|${timeframe}`
  const kept = axes.get(key)
  const end = kept?.at(-1)?.time
  if (kept && end !== undefined && kept[0].time <= from)
    if (Date.now() / 1000 < end + timeframeSeconds(timeframe)) return kept
  const page = await sources.candlesFor(feed)
  if (!page.ok) throw new Error(page.error)
  let bars: { time: number }[] = page.candles.map(({ time }) => ({ time }))
  let more = page.hasMore
  if (kept && kept[0].time <= from && end !== undefined && bars[0] && bars[0].time <= end)
    bars = [...kept.filter((b) => b.time < bars[0].time), ...bars]
  for (let i = 0; i < AXIS_PAGES && more && bars.length > 0 && bars[0].time > from; i++) {
    const older = await sources.candlesFor({ ...feed, before: bars[0].time })
    if (!older.ok || older.candles.length === 0) break
    bars = [...older.candles.map(({ time }) => ({ time })), ...bars]
    more = older.hasMore
  }
  axes.set(key, bars)
  return bars
}

type DrawingCondition = Extract<AlertCondition, { kind: 'drawing' }>
async function linePrices(
  a: AlertDef,
  { lines, axis, log }: DrawingCondition,
  time: number,
  sources: AlertSources
): Promise<(number | null)[]> {
  const isSloped = (l: AlertLine): boolean => l.t1 !== l.t2 && l.p1 !== l.p2
  const sloped = lines.filter(isSloped)
  if (!axis || sloped.length === 0) return lines.map((l) => linePrice(l, time)) // made before v3.151: on the clock
  const bars = await axisOf(a, axis, Math.min(...sloped.flatMap((l) => [l.t1, l.t2])), sources)
  const at = (t: number): number => timeToLogical(bars, t) ?? 0
  const now = Math.floor(at(time)) // the bar being made, as on the chart
  return lines.map((l) => {
    if (!isSloped(l) || time < l.from) return linePrice(l, time)
    const share = (now - at(l.t1)) / (at(l.t2) - at(l.t1) || 1)
    return log && l.p1 > 0 && l.p2 > 0
      ? l.p1 * (l.p2 / l.p1) ** share
      : l.p1 + (l.p2 - l.p1) * share
  })
}

// ---------- Figures of the watchlist, in % (or a market cap) ----------
async function checkMetric(
  a: AlertDef,
  m: Memory,
  { metric, level, dir }: Extract<AlertCondition, { kind: 'metric' }>,
  sources: AlertSources
): Promise<string | null> {
  const v = (await sources.metrics(a.providerId, a.symbol))?.[metric]
  if (typeof v !== 'number' || !Number.isFinite(v)) return null // no such figure right now (e.g. no pre-market)
  const prev = m.prevClose
  m.prevClose = v
  const text = metric === 'marketCap' ? big : (x: number): string => `${priceText(x)}%`
  if (isStateDir(dir))
    return entered(m, v, level, dir)
      ? `${ALERT_METRIC_NAME[metric]} is ${dir} ${text(level)} (now ${text(v)})`
      : null
  if (prev === undefined || !crossed(prev, v, level, dir)) return null
  return `${ALERT_METRIC_NAME[metric]} ${dirText(v > prev)} ${text(level)} (now ${text(v)})`
}

function crossed(prev: number, cur: number, level: number, dir: AlertDirection): boolean {
  return (
    (prev < level && cur >= level && wants(dir, true)) ||
    (prev > level && cur <= level && wants(dir, false))
  )
}

// ---------- Earnings of a stock coming up: once for each date that enters the window of `days` days ----------
async function checkEvent(a: AlertDef, m: Memory, days: number): Promise<string | null> {
  const res = await getEarningsDates([a.symbol])
  if (!res.ok) throw new Error(res.error)
  const ev =
    res.events.find((e) => e.symbol.toUpperCase() === a.symbol.toUpperCase()) ?? res.events[0]
  if (!ev) return null
  const left = ev.time - Date.now()
  if (left < 0 || left > days * 86_400_000 + 3_600_000) return null
  if (m.events?.includes(ev.time)) return null
  m.events = [...(m.events ?? []), ev.time].slice(-8)
  const d = Math.max(0, Math.round(left / 86_400_000))
  const day = new Date(ev.time).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  })
  return `Earnings ${d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`} (${day})`
}

// ---------- Signals and lines of an indicator ----------
type ScriptCondition = Extract<AlertCondition, { kind: 'plot' | 'pine' }>
async function checkIndicator(
  a: AlertDef,
  m: Memory,
  cond: ScriptCondition,
  sources: AlertSources
): Promise<Firing | null> {
  // Its question is asked in the window, and the other alerts do not wait for the answer
  if (isHeld(cond.script.code)) {
    void firstRunAnswer(cond.script.code)
    throw new Error('Waits for a yes in the app: first run of a script written by an agent')
  }
  const feed = { providerId: a.providerId, symbol: a.symbol }
  const got = await sources.candlesFor({
    ...feed,
    timeframe: a.timeframe,
    bars: INDICATOR_BARS,
    maxAgeSec: 3
  })
  if (!got.ok) throw new Error(got.error)
  const candles = got.candles.slice(-INDICATOR_BARS)
  if (candles.length < 3) return null
  const live = a.live !== undefined
  const n = candles.length
  m.lastBar = candles[n - 1].time
  const closed = isOver(a, candles[n - 1].time, Date.now() / 1000) ? candles[n - 1] : candles[n - 2]
  const examined = live ? candles[n - 1] : closed // live mode also looks at the forming bar
  if (!live && m.baseline === closed.time) return null // nothing has closed since the last run
  const first = m.baseline === undefined // first check: only remember where we are
  const from = m.baseline ?? closed.time

  // a drawing computed by the app gives its events itself
  const native = cond.kind === 'pine' ? cond.script.native : undefined
  const res = native
    ? null
    : await sources.runIndicator({
        code: cond.script.code,
        inputs: cond.script.inputs,
        candles,
        timeframe: pineTimeframeOf(a.timeframe),
        feed,
        wantAlerts: cond.kind === 'pine'
      })
  if (res && !res.ok) throw new Error(res.error)
  m.baseline = closed.time // only now: a run that failed is made again on the same bars

  if (cond.kind === 'pine') {
    const all = res?.ok
      ? (res.alerts ?? [])
      : isChartNative(native)
        ? chartPatternAlerts(candles, cond.script.inputs, native)
        : harmonicAlerts(candles, cond.script.inputs)
    const idOf = (e: { time: number; title?: string; message?: string }): string =>
      `${e.time}|${e.title ?? ''}|${e.message ?? ''}`
    const events = all.filter((e) => e.time > from && e.time <= examined.time)
    const fresh = events.filter((e) => !m.seen?.includes(idOf(e)))
    if (live) m.seen = [...new Set([...(m.seen ?? []), ...events.map(idOf)])].slice(-MAX_SEEN)
    if (first || fresh.length === 0) return null
    const signals = fresh.map((e) => ({ title: e.title, ...splitSignal(e.message ?? '') }))
    const parts = signals.map(
      (s) => [s.title, s.text].filter(Boolean).join(': ') || cond.script.name
    )
    const data = signals.findLast((s) => s.data)?.data
    return { message: [...new Set(parts)].join(' · ').slice(0, 280), ...(data ? { data } : {}) }
  }

  if (!res?.ok) return null // (a line alert always runs its script)
  const pointsOf = (title: string): Map<number, number | null> => {
    const plot = res.plots.find((p) => p.title === title)
    if (!plot) throw new Error(`Plot "${title}" not found in ${cond.script.name}`)
    return new Map(plot.points.map((p) => [p.time, p.value] as const))
  }
  const own = pointsOf(cond.plot)
  // Line against line: the difference crosses 0 (crossover = up, crossunder = down)
  const other = cond.plot2 !== undefined ? pointsOf(cond.plot2) : null
  const valueAt = (t: number): number | null => {
    const v = own.get(t) ?? null
    if (!other) return v
    const w = other.get(t) ?? null
    return v === null || w === null ? null : v - w
  }
  const level = other ? 0 : cond.level
  const target = other ? cond.plot2 : priceText(cond.level)
  const shown = (t: number): string => priceText(own.get(t) ?? 0)
  const line = `${cond.script.name} · ${cond.plot}`
  if (isStateDir(cond.dir)) {
    const cur = valueAt(examined.time)
    return cur !== null && entered(m, cur, level, cond.dir)
      ? said(`${line} is ${cond.dir} ${target} (${shown(examined.time)})`)
      : null
  }
  for (let i = 1; i <= candles.indexOf(examined); i++) {
    const { time } = candles[i]
    const prev = valueAt(candles[i - 1].time)
    const cur = valueAt(time)
    if (time <= from || prev === null || cur === null) continue
    if (!crossed(prev, cur, level, cond.dir)) continue
    const already = m.firedBar !== undefined && time <= m.firedBar // the same bar was already reported
    m.firedBar = time
    return first || already
      ? null
      : said(`${line} ${dirText(cur > prev)} ${target} (${shown(time)})`)
  }
  return null
}

export async function checkAlert(
  a: AlertDef,
  m: Memory,
  minutes: Minutes,
  sources: AlertSources
): Promise<Firing | null> {
  const c = a.condition
  if (!getProvider(a.providerId)) throw new Error(`Unknown source: ${a.providerId}`)
  if (c.kind === 'metric') return said(await checkMetric(a, m, c, sources))
  if (c.kind === 'event') return said(await checkEvent(a, m, c.days))
  if (c.kind !== 'price' && c.kind !== 'drawing') return checkIndicator(a, m, c, sources)
  const candles = await minutes(a)
  if (candles.length === 0) return null
  return said(
    c.kind === 'price'
      ? checkLevels(m, candles, [c.level], c.dir, '')
      : checkLevels(
          m,
          candles,
          await linePrices(a, c, candles[candles.length - 1].time, sources),
          c.dir,
          `the ${c.label} at `
        )
  )
}
