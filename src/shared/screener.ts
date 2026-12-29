import type { IndicatorShape, InputValue } from './indicators'
import type { MtfPrefs } from './mtf'
import type { Timeframe } from './types'
import { EDITION, kept } from './edition'
import { callArgs, callsOf, literal } from './scriptCalls'
// Hot tickers and screener: the rows the main process sends back, and what the panels ask for.
// A row is a quote already computed by the source (one request for hundreds of symbols), not our daily-candle quote.

export type AssetClass = 'crypto' | 'futures' | 'stocks' | 'intlStocks' | 'forex' | 'index'
const ALL_CLASSES: AssetClass[] = ['stocks', 'intlStocks', 'crypto', 'futures', 'forex', 'index']
export const ASSET_CLASSES = ALL_CLASSES.filter((c) => kept(EDITION.assetClasses, c))

// How the list is ranked
export type MoverList = 'gainers' | 'losers' | 'actives' | 'volumeChange'
export const MOVER_LISTS: MoverList[] = ['gainers', 'losers', 'actives', 'volumeChange']

export interface MoverRow {
  metrics?: (number | null)[] // value of each computed filter, in filter order: one column each
  trendScore?: number | null // overall score of the multi-timeframe analysis, when the scan was asked for it
  metricLabels?: (string | undefined)[] // header of each of those columns
  pattern?: PatternKind // chart pattern found by a pattern filter (the first computed filter), shown in the value column
  providerId: string
  symbol: string
  name?: string
  exchange?: string
  currency?: string
  last: number | null
  change: number | null
  changePct: number | null
  volume: number | null // of the last 24 h (crypto) or of the session (stocks), in the quote currency when known
  volumePct30: number | null // volume against its 30-day average: only for the series already in the cache
  marketCap?: number | null // stocks from Equities's lists, in the quote currency
  avgVolume?: number | null // stocks: 3-month average daily volume, in shares
}

// Markets of the "Intl stocks" class (Equities region codes); 'all' puts every one of them together
export const INTL_REGIONS = [
  'all',
  'gb',
  'fr',
  'de',
  'nl',
  'ch',
  'it',
  'es',
  'se',
  'dk',
  'no',
  'ca',
  'jp',
  'hk',
  'kr',
  'tw',
  'in',
  'au',
  'br'
] as const
export type IntlRegion = (typeof INTL_REGIONS)[number]
export const isIntlRegion = (v: unknown): v is IntlRegion =>
  (INTL_REGIONS as readonly unknown[]).includes(v)

export interface MoversRequest {
  assetClass: AssetClass
  list: MoverList
  region?: IntlRegion // only for intlStocks (default all)
  limit?: number // rows wanted (default 50, max 200)
}

// day: the source gives one set of figures a day, and these are of that day (s, midnight UTC)
export type MoversResponse =
  | { ok: true; rows: MoverRow[]; asOf: number; universe: number; note?: string; day?: number }
  | { ok: false; error: string }

export const MAX_MOVER_ROWS = 500

export interface EnrichRequest {
  items: { providerId: string; symbol: string }[]
}
export type EnrichResponse =
  { ok: true; ratios: Record<string, number | null> } | { ok: false; error: string }

// ---------- Screener ----------

export type FilterField =
  'last' | 'changePct' | 'volume' | 'volumePct30' | 'marketCap' | 'avgVolume'
export const FILTER_FIELDS: FilterField[] = [
  'last',
  'changePct',
  'volume',
  'volumePct30',
  'marketCap',
  'avgVolume'
]

// What a filter looks at: a figure of the quote (free, it is already there), a measure computed from the
// candles (one request per symbol the cache does not have), or a divergence between price and indicator.
export type MeasureId =
  | 'rsi'
  | 'pctFromSma'
  | 'pctFromEma'
  | 'macd'
  | 'macdSignal'
  | 'macdHist'
  | 'stoch'
  | 'atrPct'
  | 'volRatio'
  | 'chg'
export const MEASURES: MeasureId[] = [
  'rsi',
  'pctFromSma',
  'pctFromEma',
  'macd',
  'macdSignal',
  'macdHist',
  'stoch',
  'atrPct',
  'volRatio',
  'chg'
]
// Names shown in the filters and in the headers of the results
export const MEASURE_LABEL: Record<MeasureId, string> = {
  rsi: 'RSI',
  pctFromSma: '% vs SMA',
  pctFromEma: '% vs EMA',
  macd: 'MACD',
  macdSignal: 'MACD signal',
  macdHist: 'MACD hist',
  stoch: 'Stoch %K',
  atrPct: 'ATR %',
  volRatio: 'Volume vs avg %',
  chg: 'Change % over n bars'
}
// Indicators a divergence can be looked for on
// The MACD is always 12 / 26 / 9: a length has nothing to change
export const measureHasLength = (m: MeasureId): boolean => !m.startsWith('macd')
export const DIVERGENCE_MEASURES: MeasureId[] = ['rsi', 'macd', 'macdSignal', 'macdHist', 'stoch']
export const MEASURE_DEFAULT_LENGTH: Record<MeasureId, number> = {
  rsi: 14,
  pctFromSma: 50,
  pctFromEma: 21,
  macd: 12,
  macdSignal: 9,
  macdHist: 12,
  stoch: 14,
  atrPct: 14,
  volRatio: 30,
  chg: 5
}

// Chart patterns the screener finds on the last bars (main/indicators/patterns.ts), and what a filter asks for
export type PatternKind =
  | 'hs'
  | 'invHs'
  | 'doubleTop'
  | 'tripleTop'
  | 'doubleBottom'
  | 'tripleBottom'
  | 'ascTriangle'
  | 'descTriangle'
  | 'symTriangle'
export type ScreenerPattern = 'any' | 'hs' | 'invHs' | 'doubleTop' | 'doubleBottom' | 'triangle'
export const SCREENER_PATTERNS: ScreenerPattern[] = [
  'any',
  'hs',
  'invHs',
  'doubleTop',
  'doubleBottom',
  'triangle'
]
export const PATTERN_DEFAULT_LOOKBACK = 20

export type FilterOp = '>' | '<' | 'crossUp' | 'crossDown'
export const FILTER_OPS: FilterOp[] = ['>', '<', 'crossUp', 'crossDown']

// Signal of any indicator script (included or personal), read from what the script itself outputs:
// - a line (plot) that has a value, or none (a plot drawn only while something is true: the active gap of
//   NS ADX Breakout Gaps, a supertrend side, a squeeze...);
// - a line above / below / crossing a level, the close, or another line of the script;
// - an alertcondition() / alert() of the script that fired;
// - the background the script paints (bgcolor): coloured, turning to a colour, or that colour ending — what the
//   eye sees on the chart, whatever the calculation behind it (NS Volatility Background: red / green zones);
// - a label (label.new) that appeared, or that disappeared (deleted by the script), by text, style and colour;
// - a plotshape() / plotchar() marker, by title, shape and colour.
// Matched when the signal is true on one of the last `lookback` bars (1 = the last bar only).
export type ScriptSignalOp =
  | 'value'
  | 'noValue'
  | '>'
  | '<'
  | 'crossUp'
  | 'crossDown'
  | 'alert'
  | 'bgOn'
  | 'bgEnter'
  | 'bgExit'
  | 'labelNew'
  | 'labelGone'
  | 'shape'
export const SCRIPT_SIGNAL_OPS: ScriptSignalOp[] = [
  'value',
  'noValue',
  '>',
  '<',
  'crossUp',
  'crossDown',
  'bgOn',
  'bgEnter',
  'bgExit',
  'labelNew',
  'labelGone',
  'shape',
  'alert'
]
export const isBackgroundOp = (op: ScriptSignalOp): boolean =>
  op === 'bgOn' || op === 'bgEnter' || op === 'bgExit'
export const isLabelOp = (op: ScriptSignalOp): boolean => op === 'labelNew' || op === 'labelGone'
// Signals read from what the script draws (no line to pick)
export const isDrawnOp = (op: ScriptSignalOp): boolean =>
  isBackgroundOp(op) || isLabelOp(op) || op === 'shape'

// Styles of label.new (without "style_") and shapes of plotshape() (without "shape."), as the worker gives them
export const LABEL_STYLES = [
  'label_down',
  'label_up',
  'label_left',
  'label_right',
  'label_lower_left',
  'label_lower_right',
  'label_upper_left',
  'label_upper_right',
  'label_center',
  'circle',
  'square',
  'diamond',
  'triangleup',
  'triangledown',
  'arrowup',
  'arrowdown',
  'cross',
  'xcross',
  'flag',
  'none',
  'text_outline'
]
export const PLOT_SHAPES = [
  'circle',
  'square',
  'diamond',
  'triangleup',
  'triangledown',
  'arrowup',
  'arrowdown',
  'cross',
  'xcross',
  'flag',
  'labelup',
  'labeldown',
  'char'
]

// Colours by family, so that "red" covers every shade of red a script paints. A colour key is a family ("red"),
// or a family and an opacity for one exact shade ("red@0.45"); '' = any colour.
export type ColorFamily =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'teal'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'gray'
  | 'white'
  | 'black'
export function colorOf(css: string): { family: ColorFamily; alpha: number } | null {
  let r: number, g: number, b: number
  let a = 1
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(
    css.trim()
  )
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(css.trim())
  if (rgb) {
    ;[r, g, b] = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
    if (rgb[4] !== undefined) a = Number(rgb[4])
  } else if (hex) {
    const n = parseInt(hex[1], 16)
    ;[r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    if (hex[2]) a = parseInt(hex[2], 16) / 255
  } else return null
  if (!(a > 0.01)) return null // transparent: no colour on this bar
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  const alpha = Math.round(a * 100) / 100
  if (s < 0.15 || d < 0.08) {
    const family: ColorFamily = l > 0.85 ? 'white' : l < 0.15 ? 'black' : 'gray'
    return { family, alpha }
  }
  const [rn, gn, bn] = [r / 255, g / 255, b / 255]
  let h = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4
  h = (h * 60 + 360) % 360
  const family: ColorFamily =
    h < 15 || h >= 345
      ? 'red'
      : h < 40
        ? 'orange'
        : h < 65
          ? 'yellow'
          : h < 160
            ? 'green'
            : h < 195
              ? 'teal'
              : h < 250
                ? 'blue'
                : h < 305
                  ? 'purple'
                  : 'pink'
  return { family, alpha }
}
// plotshape() / plotchar() markers that look like labels (shape.labelup / labeldown, or a text): the label signals
// count them as labels (the divergence labels of the NS scripts are markers, not label.new). Only the bars where
// the marker shows; style written like a label.new style ("label_up").
export function markerLabels(
  shapes: IndicatorShape[]
): { time: number; price: number | null; text: string; style: string; color: string }[] {
  return shapes
    .filter((s) => s.shape.startsWith('label') || s.text.trim() !== '')
    .flatMap((s) =>
      s.points
        .filter((p) => (s.location !== 'absolute' || p.price !== null) && colorOf(p.color) !== null)
        .map((p) => ({
          time: p.time,
          price: p.price,
          text: s.text.trim() || s.title,
          style: s.shape.startsWith('label') ? `label_${s.shape.slice(5)}` : s.shape,
          color: p.color
        }))
    )
}

export function colorMatches(css: string, key: string): boolean {
  const c = colorOf(css)
  if (!c) return false
  if (key === '') return true
  const [family, alpha] = key.split('@')
  return c.family === family && (alpha === undefined || Math.abs(c.alpha - Number(alpha)) < 0.005)
}
// Same, for a colour that may be missing ('' = any colour, coloured or not)
// The text of a label on one line (a label can span several: "⛔️\n13\n▼"), as the filter lists and compares it
export const oneLineText = (s: string): string => s.replace(/\s+/g, ' ').trim()
// Does the text of a label contain what was typed? Not an exact match: every word, number and icon typed must
// appear in it, in any order, whatever the case and the line breaks ("13" finds "⛔️ 13 ▼", "13 ✅" only the
// counts with a check, "bear" finds " H Bear "). Numbers match whole: "3" does not find "13".
export function labelTextMatches(text: string, query: string | undefined): boolean {
  const bare = (x: string): string =>
    oneLineText(x)
      .replace(/\uFE0F/g, '')
      .toLowerCase() // emoji variants
  const q = bare(query ?? '')
  if (!q) return true
  const t = bare(text)
  const words = q.match(/[\p{L}\p{N}]+/gu) ?? []
  const icons = [...q.replace(/[\p{L}\p{N}\s]+/gu, '')]
  // a number is a whole number of the text ("3" does not find "13"); a word or an icon may be part of one
  const numbers: string[] = t.match(/\p{N}+/gu) ?? []
  return [...words, ...icons].every((w) =>
    /^\p{N}+$/u.test(w) ? numbers.includes(w) : t.includes(w)
  )
}

export const colorKeyMatches = (css: string | null | undefined, key: string | undefined): boolean =>
  !key || (typeof css === 'string' && colorMatches(css, key))
export type ScriptVs = 'level' | 'close' | 'plot'
export const SCRIPT_LOOKBACK_MAX = 200
export interface ScriptFilter {
  kind: 'script'
  scriptId: string // "builtin:…" or "custom:…": the code is read at scan time (ScanRequest.scripts)
  name: string // shown when the script is gone
  op: ScriptSignalOp
  plot: string // the line (plot title); 'alert': the alertcondition title, '' = any; background: a colour key;
  // 'shape': the plotshape title, '' = any
  vs: ScriptVs // what a comparison or a crossing is against
  value: number // the level (vs 'level')
  plot2: string // the other line (vs 'plot')
  lookback: number
  inputs?: Record<string, InputValue> // settings changed from the script's defaults, by input title
  text?: string // labels: words the text contains (case ignored), '' = any
  shape?: string // labels: a LABEL_STYLES entry; 'shape': a PLOT_SHAPES entry; '' = any
  color?: string // labels and 'shape': a colour key, '' = any
}

// Settings of a script filter, as saved: plain values only
function sanitizeInputs(raw: unknown): Record<string, InputValue> | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined
  const out: Record<string, InputValue> = {}
  for (const [k, v] of Object.entries(raw).slice(0, 300)) {
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)))
      out[k.slice(0, 200)] = v
    else if (typeof v === 'string') out[k.slice(0, 200)] = v.slice(0, 500)
  }
  return Object.keys(out).length > 0 ? out : undefined
}

// Titles of the alertcondition() calls of a script, read from its source (alert() calls have none: '' = any)
export function alertTitlesOf(code: string): string[] {
  const titles = callsOf(code, /(?<![\w.])alertcondition\s*\(/g).map(({ args }) => {
    const { named, positional } = callArgs(args)
    return literal(named.title ?? positional[1])
  })
  return [...new Set(titles.filter((t): t is string => typeof t === 'string' && t !== ''))]
}

// A filter that reads candles may have its own timeframe (absent = the timeframe of the scan): trend on D, signal on 4h
interface OwnTimeframe {
  timeframe?: Timeframe
}
export type ScreenerFilter =
  | { kind: 'quote'; field: FilterField; op: '>' | '<'; value: number }
  | ({
      kind: 'measure'
      measure: MeasureId
      length: number
      op: FilterOp
      value: number
    } & OwnTimeframe)
  | ({
      kind: 'divergence'
      measure: MeasureId
      length: number
      dir: 'bull' | 'bear'
      lookback: number
    } & OwnTimeframe)
  | ({ kind: 'pattern'; pattern: ScreenerPattern; lookback: number } & OwnTimeframe)
  | (ScriptFilter & OwnTimeframe)
  // overall score of the multi-timeframe analysis (shared/mtf.ts), on the timeframes of its panel
  | { kind: 'trend'; op: '>' | '<'; value: number }
// Filters read on one timeframe: their own, or the scan's
export type TimedFilter = Exclude<ScreenerFilter, { kind: 'quote' | 'trend' }>
export type TrendFilter = Extract<ScreenerFilter, { kind: 'trend' }>

export interface ScreenerState {
  assetClass: AssetClass
  filters: ScreenerFilter[]
}

export const DEFAULT_SCREENER: ScreenerState = {
  assetClass: EDITION.keyed.stockMovers ? 'crypto' : 'stocks', // crypto first in the public edition
  filters: [{ kind: 'quote', field: 'changePct', op: '>', value: 5 }]
}

// Does this filter need the candles of each symbol?
export const needsCandles = (f: ScreenerFilter): boolean => f.kind !== 'quote'
export const isTimed = (f: ScreenerFilter): f is TimedFilter =>
  f.kind !== 'quote' && f.kind !== 'trend'
export const isTrend = (f: ScreenerFilter): f is TrendFilter => f.kind === 'trend'
// How many symbols an indicator / divergence scan examines at most (each one can cost a request the first time, one per
// timeframe when the filters use several: a part of a scan also stops after SCAN_MAX_SYMBOLS requests)
export const SCAN_DEPTHS = [60, 150, 300, 500] as const
export const SCAN_DEFAULT_DEPTH = 150
export const SCAN_MAX_SYMBOLS = 500
// Rows a scan without candle filters may return: the whole stock universe, so the quote filters see all of it
export const SCAN_MAX_ROWS = 6000
export interface ScanProgress {
  done: number
  total: number
  kept: number
  found?: MoverRow[] // symbols kept since the last report: the table fills while the scan runs
}

// Every native timeframe of the sources (a source without it leaves its symbols out of the scan)
export const SCAN_TIMEFRAMES = [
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
  '1w',
  '1M'
] as const
export const isScanTimeframe = (v: unknown): v is Timeframe =>
  (SCAN_TIMEFRAMES as readonly unknown[]).includes(v)
// Timeframes the filters on one timeframe read, in filter order, each once
export const scanTimeframes = (filters: ScreenerFilter[], scanTf: Timeframe): Timeframe[] => [
  ...new Set(filters.filter(isTimed).map((f) => f.timeframe ?? scanTf))
]
const ownTimeframe = (f: Record<string, unknown>): { timeframe?: Timeframe } =>
  isScanTimeframe(f.timeframe) ? { timeframe: f.timeframe } : {}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function sanitizeScreener(raw: unknown): ScreenerState {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const assetClass = ASSET_CLASSES.includes(x.assetClass as AssetClass)
    ? (x.assetClass as AssetClass)
    : DEFAULT_SCREENER.assetClass
  const filters: ScreenerFilter[] = []
  if (Array.isArray(x.filters)) {
    for (const r of x.filters.slice(0, 8)) {
      const f = (typeof r === 'object' && r !== null ? r : {}) as Record<string, unknown>
      const len = num(f.length) ? Math.max(2, Math.min(400, Math.round(f.length))) : 14
      if (f.kind === 'measure' && MEASURES.includes(f.measure as MeasureId) && num(f.value)) {
        filters.push({
          kind: 'measure',
          measure: f.measure as MeasureId,
          length: len,
          op: FILTER_OPS.includes(f.op as FilterOp) ? (f.op as FilterOp) : '>',
          value: f.value,
          ...ownTimeframe(f)
        })
      } else if (f.kind === 'divergence' && DIVERGENCE_MEASURES.includes(f.measure as MeasureId)) {
        filters.push({
          kind: 'divergence',
          measure: f.measure as MeasureId,
          length: len,
          dir: f.dir === 'bear' ? 'bear' : 'bull',
          lookback: num(f.lookback) ? Math.max(10, Math.min(200, Math.round(f.lookback))) : 40,
          ...ownTimeframe(f)
        })
      } else if (f.kind === 'trend' && num(f.value)) {
        filters.push({ kind: 'trend', op: f.op === '<' ? '<' : '>', value: f.value })
      } else if (f.kind === 'pattern') {
        filters.push({
          kind: 'pattern',
          pattern: SCREENER_PATTERNS.includes(f.pattern as ScreenerPattern)
            ? (f.pattern as ScreenerPattern)
            : 'any',
          lookback: num(f.lookback)
            ? Math.max(5, Math.min(200, Math.round(f.lookback)))
            : PATTERN_DEFAULT_LOOKBACK,
          ...ownTimeframe(f)
        })
      } else if (f.kind === 'script' && typeof f.scriptId === 'string') {
        const str = (v: unknown, max: number): string =>
          typeof v === 'string' ? v.slice(0, max) : ''
        filters.push({
          kind: 'script',
          scriptId: f.scriptId.slice(0, 80),
          name: str(f.name, 80),
          op: SCRIPT_SIGNAL_OPS.includes(f.op as ScriptSignalOp)
            ? (f.op as ScriptSignalOp)
            : 'value',
          plot: str(f.plot, 120),
          vs: f.vs === 'close' || f.vs === 'plot' ? f.vs : 'level',
          value: num(f.value) ? f.value : 0,
          plot2: str(f.plot2, 120),
          lookback: num(f.lookback)
            ? Math.max(1, Math.min(SCRIPT_LOOKBACK_MAX, Math.round(f.lookback)))
            : 1,
          inputs: sanitizeInputs(f.inputs),
          ...(str(f.text, 120) ? { text: str(f.text, 120) } : {}),
          ...(str(f.shape, 40) ? { shape: str(f.shape, 40) } : {}),
          ...(str(f.color, 40) ? { color: str(f.color, 40) } : {}),
          ...ownTimeframe(f)
        })
      } else if (FILTER_FIELDS.includes(f.field as FilterField) && num(f.value)) {
        // written before the other kinds existed: a figure of the quote
        filters.push({
          kind: 'quote',
          field: f.field as FilterField,
          op: f.op === '<' ? '<' : '>',
          value: f.value
        })
      }
    }
  }
  return { assetClass, filters }
}

// Does a row pass every filter of the quote? (the others need the candles, see main/market/screenerScan.ts)
// Every filter must match: they are ANDed. A row without the value is left out, never guessed.
export function passes(row: MoverRow, filters: ScreenerFilter[]): boolean {
  for (const f of filters) {
    if (f.kind !== 'quote') continue
    const v = row[f.field]
    if (v === null || v === undefined) return false
    if (f.op === '>' ? !(v > f.value) : !(v < f.value)) return false
  }
  return true
}

export interface ScanRequest {
  assetClass: AssetClass
  filters: ScreenerFilter[]
  limit?: number
  // Where to look: the most active names of the market (the default), or a list of symbols — a watchlist
  symbols?: { providerId: string; symbol: string }[]
  wide?: boolean // stocks: every listed US stock above a liquidity floor instead of the most actives (default true)
  timeframe?: string // candles used by the indicator filters (default 1d)
  trendScore?: boolean // fill `trendScore` on the rows found (one series per timeframe of the analysis)
  mtf?: Pick<MtfPrefs, 'timeframes' | 'trend'> // settings of the multi-timeframe panel, so both give the same score
  maxSymbols?: number // symbols examined at most by the indicator filters (SCAN_DEPTHS, default SCAN_DEFAULT_DEPTH)
  scripts?: Record<string, string> // code of the scripts the 'script' filters name, by script id
  offset?: number // symbols of the list already examined by the previous part of the scan ("Scan the next…")
  slow?: boolean // slow mode: the indicator filters examine every symbol left by the quote filters, not SCAN_MAX_SYMBOLS
  estimate?: boolean // only count what a slow scan would examine (answer: `estimate`, no candles read or downloaded)
}

// Columns of the result table the user can pick, and the timeframes a scan can run on
export const SCREENER_COLUMNS = [
  'last',
  'change',
  'changePct',
  'volume',
  'volumePct30',
  'exchange',
  'trendScore',
  'metric'
] as const
export type ScreenerColumn = (typeof SCREENER_COLUMNS)[number]
export const DEFAULT_SCREENER_COLUMNS: ScreenerColumn[] = [
  'last',
  'changePct',
  'volume',
  'volumePct30',
  'metric'
]
export const MAX_SAVED_SCREENS = 200

// A screen the user saved: the filters and where they are applied
export interface SavedScreen {
  id: string
  name: string
  assetClass: AssetClass
  filters: ScreenerFilter[]
  source: string // 'market' or the name of a watchlist
  columns?: ScreenerColumn[]
  timeframe?: string
  usedAt?: number // last time it was opened or saved (ms): the list of saved screens puts the recent ones first
}

export function sanitizeScreenerColumns(raw: unknown): ScreenerColumn[] {
  if (!Array.isArray(raw)) return DEFAULT_SCREENER_COLUMNS
  const keys = raw.filter(
    (k, i, all): k is ScreenerColumn =>
      (SCREENER_COLUMNS as readonly unknown[]).includes(k) && all.indexOf(k) === i
  )
  return keys.length > 0 ? keys : DEFAULT_SCREENER_COLUMNS
}

export function sanitizeScreens(raw: unknown): SavedScreen[] {
  if (!Array.isArray(raw)) return []
  const out: SavedScreen[] = []
  for (const item of raw.slice(0, MAX_SAVED_SCREENS)) {
    const x = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>
    if (typeof x.id !== 'string' || typeof x.name !== 'string' || !Array.isArray(x.filters))
      continue
    out.push({
      id: x.id,
      name: x.name.slice(0, 60),
      assetClass: (typeof x.assetClass === 'string' ? x.assetClass : 'crypto') as AssetClass,
      filters: sanitizeScreener(x).filters,
      source: typeof x.source === 'string' ? x.source : 'market',
      columns: Array.isArray(x.columns) ? sanitizeScreenerColumns(x.columns) : undefined,
      timeframe:
        typeof x.timeframe === 'string' &&
        (SCAN_TIMEFRAMES as readonly string[]).includes(x.timeframe)
          ? x.timeframe
          : undefined,
      usedAt: typeof x.usedAt === 'number' && Number.isFinite(x.usedAt) ? x.usedAt : undefined
    })
  }
  return out
}
export type ScanResponse =
  | {
      ok: true
      rows: MoverRow[]
      scanned: number
      universe: number
      asOf: number
      truncated: boolean
      nextOffset?: number // where the next part starts, when symbols were left out (truncated)
      remaining?: number // how many are left
      // `estimate` request: symbols to examine, series they need (one per timeframe), and how many are in the cache
      estimate?: { candidates: number; series: number; stored: number }
      stopped?: boolean // cancelled by the user (Stop) or by a newer scan
      failed?: number // series or scripts that could not be read (no match) or brought up to date (old bars used)
      firstError?: string
    }
  | { ok: false; error: string }
