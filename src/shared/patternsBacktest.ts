import type { InputValue } from './indicators'
import type { Timeframe } from './types'
import { timeframeSeconds, isTimeframeName } from './timeframes'
import { tabSettingsOf, type TabValues, type TradeTab } from './backtestSettings'

// Patterns backtest panel: results of pattern trades compiled over several timeframes of one symbol. Two engines (tabs):
// - harmonics: the Results table of Auto Harmonics (blind entry in the projected D zones), the same harmonicBacktest as
//   the chart table (shared/autodraw/harmonicSetup.ts);
// - chart: classic chart patterns entered on their breakout close, three targets (shared/autodraw/chartPatterns.ts);
// - candles, gaps, fib, divergence: candlestick patterns, gaps, Fibonacci retracements, RSI divergences
//   (shared/autodraw/*Backtest.ts), each with an entry, a stop and three targets (tradeStats.ts).
// The settings of every tab are the panel's own (backtestSettings.ts), apart from the drawings of the chart.
// The main process loads the candles (cache, merged bars for the timeframes a source does not serve) and a worker
// computes each timeframe.

export type PatternEngine = 'harmonics' | 'chart' | 'candles' | 'gaps' | 'fib' | 'divergence'
export const PATTERN_ENGINES: readonly PatternEngine[] = [
  'harmonics',
  'chart',
  'candles',
  'gaps',
  'fib',
  'divergence'
]

// One row of a results table: a pattern (or 'all', the total) and how its trades went
export interface ResultRow {
  id: string
  name: string
  n: number // trades
  open: number // still running
  targets: { hit: number; decided: number }[] // T1, T2, T3: reached / reached or stopped before
  pnl?: Pnl // theoretical result of every trade taken (tradeStats.tradeR)
}
// Sum of the trades' results in R (1R = the amount risked: entry to stop), over the closed trades
export interface Pnl {
  r: number
  closed: number
}

// One trade of the figures, for the marks on the chart. Times in seconds (open of the bar), prices of the source.
export type TradeExit = 'stop' | 'entry' | 'target' | 'time' // stop, stop moved to the entry, last target, max bars
export interface PatternTrade {
  id: string // row of the results it counts in
  perfect?: true // counted in the second section (harmonics: a ★ zone)
  up: boolean
  entryTime: number
  entry: number
  stop: number // as placed at the entry
  hits: { n: number; time: number }[] // targets reached: 1 = T1
  exitTime: number | null // bar that ended the trade; null: still open
  exit: number | null // price of the last part closed
  how: TradeExit | null
  r: number | null // result as counted in the P&L (tradeStats.tradeR)
}

// The timeframe pills: the ones most sources serve as they are (2d is built from daily bars, short anyway). Others (3m,
// 45m, 3h...) are added by hand per tab (HbPrefs.custom): built from a smaller timeframe, they take several times longer
// to load.
export const HB_TIMEFRAMES: readonly Timeframe[] = [
  '1m',
  '5m',
  '15m',
  '30m',
  '1h',
  '2h',
  '4h',
  '6h',
  '12h',
  '1d',
  '2d',
  '1w',
  '1M'
]
// A timeframe the panel can run: a pill or a custom one ("7m", "90m", "3h", "2d")
export const isHbTimeframe = (tf: unknown): tf is Timeframe =>
  isTimeframeName(tf) && !['3M', '6M', '1Y'].includes(tf) // too few bars for a pattern
// Valid timeframes of a list, once each, shortest first
export function hbTimeframes(list: readonly unknown[]): Timeframe[] {
  return [...new Set(list.filter(isHbTimeframe))].sort(
    (a, b) => timeframeSeconds(a) - timeframeSeconds(b)
  )
}
export const HB_DEFAULT_TIMEFRAMES: readonly Timeframe[] = ['15m', '1h', '4h', '1d', '1w']
export const HB_BAR_CHOICES = [5000, 10000, 20000, 50000] as const
export const HB_DEFAULT_BARS = 5000
// Below this many bars a timeframe is shown greyed: too little history for the figures to mean much
export const HB_MIN_BARS = 500

export interface PatternsBacktestRequest {
  engine: PatternEngine
  providerId: string
  symbol: string
  timeframes: Timeframe[]
  values: Record<string, InputValue> // the settings of the tab (backtestSettings.ts)
  axisLog: boolean | null // the chart's price axis is logarithmic: what a scale on Auto follows
  maxBars: number // the latest bars of each timeframe
}

export type HbStatus = 'ok' | 'short' | 'unsupported' | 'error'
export interface HbTfResult {
  timeframe: Timeframe
  status: HbStatus
  bars: number
  from: number | null // time of the first bar used (s)
  error?: string
  fair: ResultRow[] // total row first, then one row per pattern (empty when not computed); gaps: fill trades
  perfect: ResultRow[] // second section: harmonics, the ★ zones; gaps, the retests; else empty
  trades: PatternTrade[] // every trade counted in the two sections
}

export type HbPhase = 'waiting' | 'loading' | 'computing' | 'done'
export interface PatternsBacktestProgress {
  runId: number
  timeframe: Timeframe
  phase: HbPhase
  result?: HbTfResult // with phase 'done'
}

export type PatternsBacktestResponse =
  | { ok: true; runId: number; results: HbTfResult[]; stopped: boolean }
  | { ok: false; error: string }

export const HARMONIC_ENTRIES = ['confirmed', 'zone', 'early'] as const
export type HarmonicEntry = (typeof HARMONIC_ENTRIES)[number]

// Panel preferences (pref 'harmonicsBacktest'), sanitized at read
export interface HbPrefs {
  tab: PatternEngine
  seasonality: boolean // the Seasonality tab is shown in place of `tab`
  timeframes: Record<PatternEngine, Timeframe[]> // ticked timeframes of each tab
  custom: Record<PatternEngine, Timeframe[]> // timeframes added by hand in each tab (pills after the usual ones)
  excluded: Record<PatternEngine, string[]> // patterns (row ids) unticked in each tab: left out of the totals
  maxBars: number
  onChart: boolean // the trades of the run shown are drawn on the chart
  // Harmonics tab: null until the first run or change, the tab then shows the settings of the chart's drawing (what it
  // always used up to v3.145) with harmonicEntry, the only setting it had
  harmonics: TabValues | null
  harmonicEntry: HarmonicEntry
  settings: Record<TradeTab, TabValues> // settings of the other tabs
}
export function sanitizeHbPrefs(raw: unknown): HbPrefs {
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const savedCustom =
    typeof o.custom === 'object' && o.custom !== null ? (o.custom as Record<string, unknown>) : {}
  const custom = Object.fromEntries(
    PATTERN_ENGINES.map((e) => {
      const v = savedCustom[e]
      return [
        e,
        Array.isArray(v) ? hbTimeframes(v).filter((tf) => !HB_TIMEFRAMES.includes(tf)) : []
      ]
    })
  ) as Record<PatternEngine, Timeframe[]>
  // Up to v3.123.1 one list for the whole panel: every tab starts from it. A ticked timeframe is a pill or a custom one
  // of the tab (3m, 45m, 3h were pills up to v3.126: left out unless added by hand).
  const tfsOf = (e: PatternEngine, v: unknown): Timeframe[] =>
    Array.isArray(v)
      ? hbTimeframes(v).filter((tf) => HB_TIMEFRAMES.includes(tf) || custom[e].includes(tf))
      : [...HB_DEFAULT_TIMEFRAMES]
  const tfs = Object.fromEntries(
    PATTERN_ENGINES.map((e) => [
      e,
      tfsOf(
        e,
        Array.isArray(o.timeframes)
          ? o.timeframes
          : typeof o.timeframes === 'object' && o.timeframes !== null
            ? (o.timeframes as Record<string, unknown>)[e]
            : undefined
      )
    ])
  ) as Record<PatternEngine, Timeframe[]>
  const bars = HB_BAR_CHOICES.find((b) => b === o.maxBars) ?? HB_DEFAULT_BARS
  const tab = PATTERN_ENGINES.find((e) => e === o.tab) ?? 'harmonics'
  const saved =
    typeof o.settings === 'object' && o.settings !== null
      ? (o.settings as Record<string, unknown>)
      : {}
  const settings = Object.fromEntries(
    PATTERN_ENGINES.filter((e): e is TradeTab => e !== 'harmonics').map((e) => [
      e,
      tabSettingsOf(e, saved[e] ?? (e === 'divergence' ? o.div : undefined)) // div: v3.121 prefs
    ])
  ) as Record<TradeTab, TabValues>
  const savedOut =
    typeof o.excluded === 'object' && o.excluded !== null
      ? (o.excluded as Record<string, unknown>)
      : {}
  const excluded = Object.fromEntries(
    PATTERN_ENGINES.map((e) => {
      const v = savedOut[e]
      return [
        e,
        Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== 'all') : []
      ]
    })
  ) as Record<PatternEngine, string[]>
  const harmonicEntry = HARMONIC_ENTRIES.find((e) => e === o.harmonicEntry) ?? 'zone'
  return {
    tab,
    seasonality: o.seasonality === true,
    timeframes: tfs,
    custom,
    excluded,
    maxBars: bars,
    onChart: o.onChart === true,
    harmonics:
      typeof o.harmonics === 'object' && o.harmonics !== null
        ? tabSettingsOf('harmonics', o.harmonics)
        : null,
    harmonicEntry,
    settings
  }
}

// Rows of several timeframes added up: counts, open trades and per target hits / decided, by pattern. Total row first,
// then the patterns in the order given.
export function sumResultRows(
  lists: ResultRow[][],
  order: readonly { id: string; name: string }[]
): ResultRow[] {
  const rows = lists.flat()
  if (rows.length === 0) return []
  const width = Math.max(...rows.map((r) => r.targets.length))
  const add = (id: string, name: string): ResultRow => {
    const same = rows.filter((r) => r.id === id)
    return {
      id,
      name,
      n: same.reduce((a, r) => a + r.n, 0),
      open: same.reduce((a, r) => a + r.open, 0),
      targets: Array.from({ length: width }, (_, k) => ({
        hit: same.reduce((a, r) => a + (r.targets[k]?.hit ?? 0), 0),
        decided: same.reduce((a, r) => a + (r.targets[k]?.decided ?? 0), 0)
      })),
      pnl: same.some((r) => r.pnl)
        ? {
            r: same.reduce((a, r) => a + (r.pnl?.r ?? 0), 0),
            closed: same.reduce((a, r) => a + (r.pnl?.closed ?? 0), 0)
          }
        : undefined
    }
  }
  return [
    add('all', 'All'),
    ...order.filter((s) => rows.some((r) => r.id === s.id && r.n > 0)).map((s) => add(s.id, s.name))
  ]
}

// A results table with some patterns unticked: the total row becomes the sum of the patterns still ticked (every
// trade belongs to one pattern, so with none unticked the total is unchanged). The unticked rows stay, shown dimmed.
export function withoutPatterns(rows: ResultRow[], excluded: readonly string[]): ResultRow[] {
  if (rows.length === 0 || !rows.slice(1).some((r) => excluded.includes(r.id))) return rows
  const kept = rows.slice(1).filter((r) => !excluded.includes(r.id))
  const total = sumResultRows([kept.map((r) => ({ ...r, id: 'all' }))], [])[0] ?? {
    ...rows[0],
    n: 0,
    open: 0,
    targets: rows[0].targets.map(() => ({ hit: 0, decided: 0 })),
    pnl: undefined
  }
  return [{ ...total, name: rows[0].name }, ...rows.slice(1)]
}
