import { EDITION } from './edition'
import { timeframeSeconds } from './timeframes'
import type { Candle, Timeframe } from './types'
import { coinBaseOf } from './cryptoSymbol'
import { marketOf, sessionAt } from './usMarket'
import { atr, ema, last, sma } from './ta'
import { findSwings, structureOf, type Structure, type Swing } from './autodraw/swings'
import { type Bias, type SrLevel, type TfAnalysis } from './mtf'
import {
  PLAN_STYLES,
  type CriterionId,
  type CriterionStatus,
  type PlanStyle,
  type TradePlan
} from './planCheck'

// Plan check: the lines that are counted, not graded. Each one tells whether a reading goes with the plan, against it
// or neither. They overlap (a trend shows in the averages, the RSI and the swings), so their number is not a
// probability and never enters the grade of planCheck.ts. Pure: codes and numbers, the texts are in the renderer.

export const PLAN_SECTIONS = ['risk', 'technicals', 'context', 'discipline'] as const
export type PlanSection = (typeof PLAN_SECTIONS)[number]

export const CRITERION_SECTION: Record<CriterionId, PlanSection> = {
  rr: 'risk',
  stop: 'risk',
  levels: 'risk',
  trend: 'technicals',
  economic: 'context',
  earnings: 'context'
}

// --- Lines ticked by hand --------------------------------------------------------------------------------------------

export const MANUAL_CHECKS = {
  Amount: 'risk',
  Exposure: 'risk',
  Trigger: 'technicals',
  News: 'context',
  SameBet: 'context',
  Setup: 'discipline',
  Wrong: 'discipline',
  Manage: 'discipline',
  Revenge: 'discipline',
  Wait: 'discipline'
} as const satisfies Record<string, PlanSection>
export type ManualId = keyof typeof MANUAL_CHECKS
export const manualOf = (section: PlanSection): ManualId[] =>
  (Object.keys(MANUAL_CHECKS) as ManualId[]).filter((id) => MANUAL_CHECKS[id] === section)

// --- What is read ----------------------------------------------------------------------------------------------------

export interface PlanTech {
  ema20: number | null
  sma50: number | null
  sma200: number | null
  atr: number
  swings: Swing[]
  structure: Structure | null // null = fewer than two swing highs and two swing lows
}

const PIVOT = 3 // bars each side of a swing, as in the multi-timeframe panel (mtf.ts)
const SWING_BARS = 300

export function planTech(candles: Candle[]): PlanTech | null {
  const range = last(atr(candles, 14))
  if (!range) return null
  const closes = candles.map((c) => c.close)
  const swings = findSwings(candles.slice(-SWING_BARS), PIVOT)
  return {
    ema20: last(ema(closes, 20)) ?? null,
    sma50: last(sma(closes, 50)) ?? null,
    sma200: last(sma(closes, 200)) ?? null,
    atr: range,
    swings,
    structure: swings.length >= 4 ? structureOf(swings) : null
  }
}

// Day, week or month whose range counts for a style
export const PERIOD_TF: Record<PlanStyle, Timeframe> = {
  intraday: '1d',
  swing: '1w',
  position: '1M'
}
export interface PeriodRange {
  tf: Timeframe
  high: number
  low: number
}

const LONGEST_SEC: Partial<Record<Timeframe, number>> = { '1M': 31 * 86400 }

// The last period that is over: the bar before the last one, or the last one when its time has passed (weekend)
export function previousPeriod(
  candles: Candle[],
  tf: Timeframe,
  nowSec: number
): PeriodRange | null {
  const end = candles[candles.length - 1]
  const running = end && nowSec < end.time + (LONGEST_SEC[tf] ?? timeframeSeconds(tf))
  const c = running ? candles[candles.length - 2] : end
  return c ? { tf, high: c.high, low: c.low } : null
}

export interface Benchmark {
  providerId: string
  symbol: string
  label: string
}

// The market a ticker moves with: Bitcoin for the other coins, the main index for US and Toronto stocks
export function benchmarkOf(providerId: string, symbol: string): Benchmark | null {
  const coin = coinBaseOf(providerId, symbol)
  if (coin !== null)
    return coin === 'BTC' ? null : { providerId: 'binance', symbol: 'BTCUSDT', label: 'Bitcoin' }
  const market = marketOf(providerId, symbol)
  if (market === 'us' && !['SPY', 'VOO', 'IVV'].includes(symbol)) return EDITION.benchmarks.us
  if (market === 'tsx') return EDITION.benchmarks.tsx
  return null
}

export type SessionState = 'Open' | 'Opening' | 'Extended' | 'Closed' | 'Weekday' | 'Weekend'
const OPENING_SEC = 1800

// null: the hours of this market are not known
export function sessionOf(providerId: string, symbol: string, nowSec: number): SessionState | null {
  if (coinBaseOf(providerId, symbol) !== null)
    return [0, 6].includes(new Date(nowSec * 1000).getUTCDay()) ? 'Weekend' : 'Weekday'
  const market = marketOf(providerId, symbol)
  if (!market) return null
  const s = sessionAt(market, nowSec)
  if (s === 'closed') return 'Closed'
  if (s !== 'regular') return 'Extended'
  return sessionAt(market, nowSec - OPENING_SEC) === 'regular' ? 'Open' : 'Opening'
}

// null = could not be read (the line says so); 'none' = nothing to tell for this ticker (no line)
export interface ConfluenceData {
  analyses: TfAnalysis[] // the timeframes of the style
  tech: PlanTech | null // on the middle timeframe of the style (PLAN_STYLES.atrTf), like the lines below
  chart: { tf: Timeframe; bias: Bias } | null | 'none' // 'none': the chart's timeframe is one of the style's
  period: PeriodRange | null
  market: { label: string; tf: Timeframe; bias: Bias } | null | 'none'
  session: SessionState | 'none'
}

// --- The lines -------------------------------------------------------------------------------------------------------

export type CheckId =
  | 'StopLevel'
  | 'ChartTrend'
  | 'Swings'
  | 'Mas'
  | 'Mean'
  | 'Rsi'
  | 'Div'
  | 'Adx'
  | 'Vol'
  | 'Atr'
  | 'Near'
  | 'Fib'
  | 'Period'
  | 'Market'
  | 'Session'

export type CheckCode =
  | 'Na'
  | `StopLevel${'Behind' | 'Before' | 'None'}`
  | `ChartTrend${'With' | 'Flat' | 'Against'}`
  | `Swings${'Up' | 'Down' | 'Range'}`
  | `Mas${'Right' | 'Mixed' | 'Wrong'}`
  | `Mean${'Close' | 'Far' | 'TooFar' | 'Other'}`
  | `Rsi${'With' | 'Flat' | 'Stretched' | 'Against'}`
  | `Div${'With' | 'Against' | 'Both' | 'None'}`
  | `Adx${'With' | 'Weak' | 'Against'}`
  | `Vol${'With' | 'Flat' | 'Against'}`
  | `Atr${'Quiet' | 'Normal' | 'High' | 'Extreme'}`
  | `Near${'Close' | 'Mid' | 'Far' | 'None'}`
  | `Fib${'Past' | 'Shallow' | 'Zone' | 'Deep' | 'Broken'}`
  | `Period${'Above' | 'Inside' | 'Below'}`
  | `Market${'With' | 'Flat' | 'Against'}`
  | `Session${SessionState}`

export interface CheckValues {
  p?: number // prices
  q?: number
  n?: number // a number with one decimal
  c?: number // a whole number
  tf?: Timeframe
  list?: string // names of averages, timeframes, index
}

export interface Check {
  id: CheckId
  section: PlanSection
  status: CriterionStatus
  code: CheckCode
  values: CheckValues
}

type Found = [CriterionStatus, CheckCode, CheckValues?]
const NOT_READ: Found = ['na', 'Na']

// Bias against the direction of the plan
const byBias = <C extends CheckCode>(
  agree: number,
  codes: [C, C, C],
  values: CheckValues
): Found =>
  agree > 0
    ? ['good', codes[0], values]
    : agree < 0
      ? ['poor', codes[2], values]
      : ['fair', codes[1], values]

// Levels behind the entry (supports of a long, resistances of a short), nearest first, with their distance to it.
// Same choice as the « levels on the way »: those of the main timeframe and above, and the confirmed ones below it.
const behindEntry = (p: TradePlan, list: TfAnalysis[]): { level: SrLevel; away: number }[] => {
  const from = timeframeSeconds(PLAN_STYLES[p.style].atrTf)
  const dir = p.side === 'long' ? 1 : -1
  return list
    .flatMap((a) => [...a.structure.supports, ...a.structure.resistances])
    .filter((l) => l.strength >= 2 || timeframeSeconds(l.tf) >= from)
    .map((level) => ({ level, away: (p.entry - level.price) * dir }))
    .filter((x) => x.away >= 0)
    .sort((x, y) => x.away - y.away)
}

function stopLevel(p: TradePlan, d: ConfluenceData): Found {
  if (!d.tech || d.analyses.length === 0) return NOT_READ
  const risk = Math.abs(p.entry - p.stop)
  const levels = behindEntry(p, d.analyses)
  const { atr: range } = d.tech
  const covered = levels.filter((x) => x.away <= risk - 0.1 * range).at(-1)
  if (covered) return ['good', 'StopLevelBehind', { p: covered.level.price, tf: covered.level.tf }]
  const next = levels.find((x) => x.away <= risk + 0.5 * range)
  return next
    ? ['poor', 'StopLevelBefore', { p: next.level.price, tf: next.level.tf }]
    : ['fair', 'StopLevelNone']
}

function nearLevel(p: TradePlan, d: ConfluenceData): Found {
  if (!d.tech || d.analyses.length === 0) return NOT_READ
  const x = behindEntry(p, d.analyses)[0]
  if (!x) return ['fair', 'NearNone']
  const n = x.away / d.tech.atr
  const values = { p: x.level.price, tf: x.level.tf, n }
  return n <= 1
    ? ['good', 'NearClose', values]
    : n <= 2.5
      ? ['fair', 'NearMid', values]
      : ['poor', 'NearFar', values]
}

function averages(p: TradePlan, dir: number, tech: PlanTech, tf: Timeframe): Found {
  const known = (
    [
      ['EMA 20', tech.ema20],
      ['SMA 50', tech.sma50],
      ['SMA 200', tech.sma200]
    ] as const
  ).flatMap(([name, v]) => (v === null ? [] : [{ name, right: (p.entry - v) * dir > 0 }]))
  if (known.length === 0) return NOT_READ
  const names = (right: boolean): string =>
    known
      .filter((m) => m.right === right)
      .map((m) => m.name)
      .join(', ')
  if (known.every((m) => m.right)) return ['good', 'MasRight', { list: names(true), tf }]
  return known.some((m) => m.right)
    ? ['fair', 'MasMixed', { list: names(false), tf }]
    : ['poor', 'MasWrong', { list: names(false), tf }]
}

function mean(p: TradePlan, dir: number, tech: PlanTech, tf: Timeframe): Found {
  if (tech.ema20 === null) return NOT_READ
  const away = ((p.entry - tech.ema20) * dir) / tech.atr
  const values = { n: Math.abs(away), tf }
  return away > 3
    ? ['poor', 'MeanTooFar', values]
    : away > 1.5
      ? ['fair', 'MeanFar', values]
      : away >= -1.5
        ? ['good', 'MeanClose', values]
        : ['fair', 'MeanOther', values]
}

// Where the entry sits in the last leg that goes the way of the plan
function fibZone(p: TradePlan, tech: PlanTech, tf: Timeframe): Found {
  const long = p.side === 'long'
  const k = tech.swings.findLastIndex((s, i) => i > 0 && s.high === long)
  if (k < 1) return NOT_READ
  const from = tech.swings[k - 1].price
  const to = tech.swings[k].price
  if (from === to) return NOT_READ
  const back = (to - p.entry) / (to - from)
  const values = { c: back * 100, p: from, q: to, tf }
  return back < 0
    ? ['fair', 'FibPast', values]
    : back < 0.382
      ? ['fair', 'FibShallow', values]
      : back <= 0.786
        ? ['good', 'FibZone', values]
        : back <= 1
          ? ['fair', 'FibDeep', values]
          : ['poor', 'FibBroken', values]
}

function momentum(dir: number, a: TfAnalysis | undefined): Found {
  if (!a?.rsi) return NOT_READ
  const values = { c: a.rsi.value, tf: a.tf }
  const v = dir > 0 ? a.rsi.value : 100 - a.rsi.value // read as for a long
  return v >= 70
    ? ['fair', 'RsiStretched', values]
    : v >= 55
      ? ['good', 'RsiWith', values]
      : v > 45
        ? ['fair', 'RsiFlat', values]
        : ['poor', 'RsiAgainst', values]
}

function divergence(dir: number, list: TfAnalysis[], label: (tf: Timeframe) => string): Found {
  const read = list.filter((a) => a.rsi)
  if (read.length === 0) return NOT_READ
  const on = (side: number): string =>
    read
      .filter((a) => (a.rsi?.divergence?.bias ?? 0) * dir === side)
      .map((a) => label(a.tf))
      .join(' ')
  const [good, bad] = [on(1), on(-1)]
  if (good && bad) return ['fair', 'DivBoth', { list: `${good} / ${bad}` }]
  return good
    ? ['good', 'DivWith', { list: good }]
    : bad
      ? ['poor', 'DivAgainst', { list: bad }]
      : ['fair', 'DivNone']
}

function strength(dir: number, a: TfAnalysis | undefined): Found {
  if (!a?.adx) return NOT_READ
  const agree = a.adx.state === 'bull' ? dir : a.adx.state === 'bear' ? -dir : 0
  return byBias(agree, ['AdxWith', 'AdxWeak', 'AdxAgainst'], { c: a.adx.adx, tf: a.tf })
}

function volume(dir: number, a: TfAnalysis | undefined): Found {
  if (!a?.volume) return NOT_READ
  const up = a.volume.upShare
  return byBias((up > 55 ? 1 : up < 45 ? -1 : 0) * dir, ['VolWith', 'VolFlat', 'VolAgainst'], {
    c: up,
    tf: a.tf
  })
}

function volatility(a: TfAnalysis | undefined): Found {
  if (!a?.volatility) return NOT_READ
  const values = { n: a.volatility.atrPct, c: a.volatility.percentile, tf: a.tf }
  const found: Record<typeof a.volatility.regime, Found> = {
    compressed: ['fair', 'AtrQuiet', values],
    normal: ['good', 'AtrNormal', values],
    elevated: ['fair', 'AtrHigh', values],
    extreme: ['poor', 'AtrExtreme', values]
  }
  return found[a.volatility.regime]
}

const SESSION_STATUS: Record<SessionState, CriterionStatus> = {
  Open: 'good',
  Opening: 'fair',
  Extended: 'poor',
  Closed: 'fair',
  Weekday: 'good',
  Weekend: 'fair'
}

// The plan must be possible (planProblem is null). `label` writes a timeframe (the renderer's own names).
export function planChecks(
  p: TradePlan,
  d: ConfluenceData,
  label: (tf: Timeframe) => string
): Check[] {
  const dir = p.side === 'long' ? 1 : -1
  const { tech, chart, period, market, session } = d
  const { atrTf: tf, tfs } = PLAN_STYLES[p.style]
  const style = d.analyses.filter((a) => tfs.includes(a.tf))
  const main = style.find((a) => a.tf === tf)
  const own = { ...d, analyses: style }
  const line = (id: CheckId, section: PlanSection, [status, code, values = {}]: Found): Check => ({
    id,
    section,
    status,
    code,
    values
  })
  return [
    line('StopLevel', 'risk', stopLevel(p, own)),
    ...(chart === 'none'
      ? []
      : [
          line(
            'ChartTrend',
            'technicals',
            chart
              ? byBias(
                  chart.bias * dir,
                  ['ChartTrendWith', 'ChartTrendFlat', 'ChartTrendAgainst'],
                  {
                    tf: chart.tf
                  }
                )
              : NOT_READ
          )
        ]),
    line(
      'Swings',
      'technicals',
      !tech?.structure
        ? NOT_READ
        : tech.structure === 'range'
          ? ['fair', 'SwingsRange', { tf }]
          : [
              (tech.structure === 'up') === dir > 0 ? 'good' : 'poor',
              tech.structure === 'up' ? 'SwingsUp' : 'SwingsDown',
              { tf }
            ]
    ),
    line('Mas', 'technicals', tech ? averages(p, dir, tech, tf) : NOT_READ),
    line('Mean', 'technicals', tech ? mean(p, dir, tech, tf) : NOT_READ),
    line('Rsi', 'technicals', momentum(dir, main)),
    line('Div', 'technicals', divergence(dir, style, label)),
    line('Adx', 'technicals', strength(dir, main)),
    line('Vol', 'technicals', volume(dir, main)),
    line('Atr', 'technicals', volatility(main)),
    line('Near', 'technicals', nearLevel(p, own)),
    line('Fib', 'technicals', tech ? fibZone(p, tech, tf) : NOT_READ),
    line(
      'Period',
      'technicals',
      period
        ? p.entry > period.high || p.entry < period.low
          ? [
              p.entry > period.high === dir > 0 ? 'good' : 'poor',
              p.entry > period.high ? 'PeriodAbove' : 'PeriodBelow',
              { p: period.low, q: period.high, tf: period.tf }
            ]
          : ['fair', 'PeriodInside', { p: period.low, q: period.high, tf: period.tf }]
        : NOT_READ
    ),
    ...(market === 'none'
      ? []
      : [
          line(
            'Market',
            'context',
            market
              ? byBias(market.bias * dir, ['MarketWith', 'MarketFlat', 'MarketAgainst'], {
                  list: market.label,
                  tf: market.tf
                })
              : NOT_READ
          )
        ]),
    ...(session === 'none'
      ? []
      : [line('Session', 'context', [SESSION_STATUS[session], `Session${session}`])])
  ]
}

// --- Counting --------------------------------------------------------------------------------------------------------

export interface Tally {
  good: number
  fair: number
  poor: number
  na: number
  ticked: number
  manual: number // lines to tick by hand, ticked or not
}

export const tally = (lines: { status: CriterionStatus; ticked?: boolean }[]): Tally => {
  const auto = lines.filter((l) => l.ticked === undefined)
  const count = (s: CriterionStatus): number => auto.filter((l) => l.status === s).length
  return {
    good: count('good'),
    fair: count('fair'),
    poor: count('poor'),
    na: count('na'),
    ticked: lines.filter((l) => l.ticked === true).length,
    manual: lines.length - auto.length
  }
}
