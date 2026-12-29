import {
  colorKeyMatches,
  colorMatches,
  labelTextMatches,
  markerLabels,
  type ScriptFilter
} from '../../shared/screener'
import {
  groupsOf,
  type PriceVsCondition,
  type RuleCondition,
  type RuleGroupId,
  type RuleSet
} from '../../shared/ruleStrategy'
import { measureSeries } from '../indicators/scalars'
import { ema, sma } from '../../shared/ta'
import type { IndicatorRunResponse } from '../../shared/indicators'
import type { FilterOp } from '../../shared/screener'
import type { Candle } from '../../shared/types'

// Conditions of a rule strategy (shared/ruleStrategy.ts), bar by bar. Pure functions: the caller runs the
// indicator scripts on the candles of the backtest and gives the results here.
//
// Unlike the screener, which only looks at the last bars, a backtest must not see the future: every signal is
// placed on the bar where the script KNEW it.
// - A plot, background or marker drawn with an offset (plot(x, offset = -2): computed now, drawn 2 bars back)
//   counts on the bar that computed it.
// - A label.new() counts on the bar that drew it (a pivot label sits back in time but appears later), and its
//   deletion on the bar that deleted it (IndicatorLabelEvent, noted by the worker).

export type RunOk = Extract<IndicatorRunResponse, { ok: true }>
type Series = (number | null)[]

// True on bar i when `bars` is true on one of the bars i - lookback + 1 .. i
export function within(bars: boolean[], lookback: number): boolean[] {
  if (lookback <= 1) return bars
  let last = -Infinity
  return bars.map((on, i) => {
    if (on) last = i
    return i - last < lookback
  })
}

function compare(own: Series, ref: (i: number) => number | null, op: FilterOp): boolean[] {
  return own.map((v, i) => {
    const r = ref(i)
    if (v === null || r === null) return false
    if (op === '>') return v > r
    if (op === '<') return v < r
    if (i === 0) return false
    const pv = own[i - 1]
    const pr = ref(i - 1)
    if (pv === null || pr === null) return false
    return op === 'crossUp' ? pv <= pr && v > r : pv >= pr && v < r
  })
}

// Index of each candle time, and the bar that knew what is drawn on bar `shown` with an offset
function indexer(candles: Candle[]): (time: number, offset?: number) => number | null {
  const at = new Map(candles.map((c, i) => [c.time, i] as const))
  return (time, offset = 0) => {
    const i = at.get(time)
    if (i === undefined) return null
    const known = i - offset
    return known >= 0 && known < candles.length ? known : null
  }
}

// A line of a script, on the bar that computed each value (null = no value, or no such line)
export function plotSeries(res: RunOk, title: string, candles: Candle[]): Series | null {
  const plot = res.plots.find((p) => p.title === title)
  if (!plot) return null
  const indexOf = indexer(candles)
  const out: Series = new Array<number | null>(candles.length).fill(null)
  for (const p of plot.points) {
    const i = indexOf(p.time, plot.offset)
    if (i !== null) out[i] = p.value
  }
  return out
}

// The highest of the `len` values before each one, in one pass: `at` keeps the places of the values nothing later has
// beaten, the highest first
function extremeBefore(values: number[], len: number): Series {
  const at: number[] = []
  let head = 0
  return values.map((v, i) => {
    while (head < at.length && at[head] < i - len) head++
    const best = i >= len ? values[at[head]] : null
    while (at.length > head && values[at[at.length - 1]] <= v) at.pop()
    at.push(i)
    return best
  })
}

// The reference line of a "price vs" condition, on every bar
function refSeries(c: PriceVsCondition, candles: Candle[], runs: Map<string, RunOk>): Series {
  const closes = candles.map((k) => k.close)
  const len = Math.max(1, Math.round(c.value))
  switch (c.ref) {
    case 'level':
      return candles.map(() => c.value)
    case 'sma':
      return sma(closes, Math.max(2, len))
    case 'ema':
      return ema(closes, Math.max(2, len))
    case 'highN':
    case 'lowN':
      // the previous `len` bars, this one left out: a close above the 20-bar high is a breakout
      return c.ref === 'highN'
        ? extremeBefore(
            candles.map((k) => k.high),
            len
          )
        : extremeBefore(
            candles.map((k) => -k.low),
            len
          ).map((v) => (v === null ? null : -v))
    case 'line': {
      const res = runs.get(runKey(c))
      return (res && plotSeries(res, c.plot, candles)) ?? candles.map(() => null)
    }
  }
}

// The price against its reference, bar by bar (see PriceEvent)
export function priceVsBars(
  c: PriceVsCondition,
  candles: Candle[],
  runs: Map<string, RunOk>
): boolean[] {
  const r = refSeries(c, candles, runs)
  const ok = (i: number): boolean => i >= 0 && r[i] !== null
  const above = (i: number): boolean => ok(i) && candles[i].close > (r[i] as number)
  const below = (i: number): boolean => ok(i) && candles[i].close < (r[i] as number)
  const crossUp = (i: number): boolean => above(i) && ok(i - 1) && !above(i - 1)
  const crossDown = (i: number): boolean => below(i) && ok(i - 1) && !below(i - 1)
  const span = Math.max(1, c.span)
  // a crossing the other way on one of the `span` bars before
  const after = (i: number, test: (k: number) => boolean): boolean => {
    for (let k = i - 1; k >= Math.max(0, i - span); k--) if (test(k)) return true
    return false
  }
  return candles.map((k, i) => {
    if (!ok(i)) return false
    const v = r[i] as number
    switch (c.event) {
      case 'above':
        return above(i)
      case 'below':
        return below(i)
      case 'crossUp':
        return crossUp(i)
      case 'crossDown':
        return crossDown(i)
      // was above, the wick went through, the close held above (support); the mirror for a resistance
      case 'bounceUp':
        return above(i - 1) && k.low < v && k.close > v
      case 'bounceDown':
        return below(i - 1) && k.high > v && k.close < v
      case 'touch':
        return k.low <= v && k.high >= v
      // crossed down, then back up within `span` bars (V recovery), and the mirror
      case 'vUp':
        return crossUp(i) && after(i, crossDown)
      case 'vDown':
        return crossDown(i) && after(i, crossUp)
      case 'holdAbove':
      case 'holdBelow': {
        if (i + 1 < span) return false
        for (let j = i - span + 1; j <= i; j++)
          if (!(c.event === 'holdAbove' ? above(j) : below(j))) return false
        return true
      }
      case 'rising':
        return ok(i - span) && v > (r[i - span] as number)
      case 'falling':
        return ok(i - span) && v < (r[i - span] as number)
    }
  })
}

export function scriptBars(f: ScriptFilter, res: RunOk, candles: Candle[]): boolean[] {
  const n = candles.length
  const indexOf = indexer(candles)
  const flags = (): boolean[] => new Array<boolean>(n).fill(false)
  const mark = (out: boolean[], i: number | null): void => {
    if (i !== null) out[i] = true
  }

  if (f.op === 'labelNew' || f.op === 'labelGone') {
    const out = flags()
    const wanted = (text: string, style: string, color: string | null): boolean =>
      labelTextMatches(text, f.text) &&
      (!f.shape || style === f.shape) &&
      colorKeyMatches(color, f.color)
    for (const e of res.labelEvents ?? []) {
      if (!wanted(e.text, e.style, e.color)) continue
      if (f.op === 'labelNew') mark(out, indexOf(e.created))
      else if (e.gone !== null) mark(out, indexOf(e.gone))
    }
    // plotshape() markers drawn as labels appear, they never disappear
    if (f.op === 'labelNew')
      for (const s of res.shapes)
        for (const m of markerLabels([s]))
          if (wanted(m.text, m.style, m.color)) mark(out, indexOf(m.time, s.offset))
    return out
  }
  if (f.op === 'shape') {
    const out = flags()
    for (const s of res.shapes) {
      if ((f.plot !== '' && s.title !== f.plot) || (f.shape && s.shape !== f.shape)) continue
      for (const p of s.points)
        if (colorKeyMatches(p.color, f.color)) mark(out, indexOf(p.time, s.offset))
    }
    return out
  }
  if (f.op === 'alert') {
    const out = flags()
    for (const e of res.alerts ?? [])
      if (f.plot === '' || e.title === f.plot) mark(out, indexOf(e.time))
    return out
  }
  if (f.op === 'bgOn' || f.op === 'bgEnter' || f.op === 'bgExit') {
    // every bgcolor() of the script: a bar counts when one of them has the colour
    const on = flags()
    for (const bg of res.backgrounds)
      for (const p of bg.points)
        if (colorMatches(p.color, f.plot)) mark(on, indexOf(p.time, bg.offset))
    return on.map((v, i) =>
      f.op === 'bgOn' ? v : i === 0 ? false : f.op === 'bgEnter' ? v && !on[i - 1] : !v && on[i - 1]
    )
  }
  const seriesOf = (title: string): Series | null => plotSeries(res, title, candles)
  const own = seriesOf(f.plot)
  if (!own) return flags()
  if (f.op === 'value' || f.op === 'noValue')
    return own.map((v) => (v !== null) === (f.op === 'value'))
  const other = f.vs === 'plot' ? seriesOf(f.plot2) : null
  if (f.vs === 'plot' && !other) return flags()
  return compare(
    own,
    (i) => (f.vs === 'close' ? candles[i].close : f.vs === 'plot' ? (other?.[i] ?? null) : f.value),
    f.op
  )
}

// One condition on every bar, its lookback applied. runs: the result of each script run, by runKey()
export const runKey = (f: { scriptId: string; inputs?: Record<string, unknown> }): string =>
  `${f.scriptId}|${JSON.stringify(f.inputs ?? {})}`
export function conditionBars(
  c: RuleCondition,
  candles: Candle[],
  runs: Map<string, RunOk>
): boolean[] {
  if (c.kind === 'script') {
    const res = runs.get(runKey(c))
    return within(res ? scriptBars(c, res, candles) : candles.map(() => false), c.lookback)
  }
  if (c.kind === 'priceVs') return within(priceVsBars(c, candles, runs), c.lookback)
  if (c.kind === 'measure') {
    const series = measureSeries(candles, c.measure, c.length)
    return within(
      compare(series, () => c.value, c.op),
      c.lookback ?? 1
    )
  }
  const series: Series = candles.map((k, i) =>
    c.field === 'close'
      ? k.close
      : c.field === 'volume'
        ? k.volume
        : i > 0 && candles[i - 1].close
          ? (k.close / candles[i - 1].close - 1) * 100
          : null
  )
  return within(
    compare(series, () => c.value, c.op),
    c.lookback
  )
}

// A condition read on a higher timeframe, on the bars of the backtest: the value of the last higher bar that has
// closed by the end of each bar (like request.security() without lookahead), held until the next one closes. A bar
// ends where the next one starts (gaps of a session or a weekend included), the last one after its length.
export function onBaseBars(
  bars: boolean[],
  frame: Candle[],
  frameSec: number,
  base: Candle[],
  baseSec: number
): boolean[] {
  const ends = frame.map((k, j) => frame[j + 1]?.time ?? k.time + frameSec)
  let j = -1
  return base.map((k, i) => {
    const end = base[i + 1]?.time ?? k.time + baseSec
    while (j + 1 < frame.length && ends[j + 1] <= end) j++
    return j >= 0 && bars[j] === true
  })
}

// Every group of the direction in use, bar by bar: true when its conditions are (all / any of them). A group
// without conditions is never true. barsOf: one condition on every bar of the backtest (conditionBars, or a
// higher timeframe brought down by onBaseBars).
export function ruleSignals(
  rules: RuleSet,
  candles: Candle[],
  barsOf: (c: RuleCondition) => boolean[]
): Record<RuleGroupId, boolean[]> {
  const none = candles.map(() => false)
  const out: Record<RuleGroupId, boolean[]> = {
    enterLong: none,
    exitLong: none,
    enterShort: none,
    exitShort: none
  }
  for (const id of groupsOf(rules.side)) {
    const g = rules.groups[id]
    if (g.conditions.length === 0) continue
    const each = g.conditions.map(barsOf)
    out[id] = candles.map((_, i) =>
      g.join === 'or' ? each.some((b) => b[i]) : each.every((b) => b[i])
    )
  }
  return out
}

// The generated Pine strategy: the signals ride in a string, one letter per bar (a 4-bit mask: enter long,
// exit long, enter short, exit short), read back with bar_index. The candles of the backtest and of the
// indicator runs are the same list, so bar_index is the position in it.
const LETTERS = 'abcdefghijklmnop'
export function ruleStrategyCode(signals: Record<RuleGroupId, boolean[]>, pyramiding = 1): string {
  const n = signals.enterLong.length
  let mask = ''
  for (let i = 0; i < n; i++)
    mask +=
      LETTERS[
        (signals.enterLong[i] ? 1 : 0) |
          (signals.exitLong[i] ? 2 : 0) |
          (signals.enterShort[i] ? 4 : 0) |
          (signals.exitShort[i] ? 8 : 0)
      ]
  // An entry against an open position reverses it (strategy.entry closes the other side itself), so the exit of
  // that side is not sent on the same bar. Both entries on one bar cancel out. With pyramiding, an entry of the side
  // held adds a trade while there are fewer than `pyramiding` open, unless that side exits on the bar.
  const pyr = Math.max(1, Math.round(pyramiding))
  return `//@version=6
strategy("Rules", overlay = true, pyramiding = ${pyr})
string SIG = "${mask}"
int f = bar_index < str.length(SIG) ? str.pos("${LETTERS}", str.substring(SIG, bar_index, bar_index + 1)) : 0
bool enterLong = f % 2 == 1
bool exitLong = math.floor(f / 2) % 2 == 1
bool enterShort = math.floor(f / 4) % 2 == 1
bool exitShort = math.floor(f / 8) % 2 == 1
bool goLong = enterLong and not enterShort
bool goShort = enterShort and not enterLong
if exitLong and not goShort and strategy.position_size > 0
    strategy.close("Long")
if exitShort and not goLong and strategy.position_size < 0
    strategy.close("Short")
if goLong and not (exitLong and strategy.position_size > 0) and (strategy.position_size <= 0 or strategy.opentrades < ${pyr})
    strategy.entry("Long", strategy.long)
if goShort and not (exitShort and strategy.position_size < 0) and (strategy.position_size >= 0 or strategy.opentrades < ${pyr})
    strategy.entry("Short", strategy.short)
`
}
