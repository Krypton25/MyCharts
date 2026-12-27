import type { Candle } from './types'
import type { ChartNative } from './autodraw/chartPatternSetup'
import type { ScriptSeries } from './scriptSeries'

export type InputValue = number | string | boolean

// request.security() and friends: PineTS's live mode cannot move those scripts forward bar by bar, so they always
// run on the whole history (main/indicators/sessions.ts), and Live spaces their runs by their cost (useIndicators)
export const REQUEST_CALL = /\brequest\.\w+\s*\(/

// A script whose first run waits for a yes in the desktop window (main/indicators/scriptHolds.ts)
export interface HeldScript {
  id: string
  code: string
}

export interface IndicatorRunRequest {
  code: string // Pine source (native Pine v5/v6)
  inputs?: Record<string, InputValue> // overrides, keyed by the input() title
  timeframe?: string // Pine timeframe of the candles ("1", "60", "D", "W", "M"...): timeframe.* and request.security need it
  candles: Candle[]
  // Desktop window: the candles packed (shared/candlePack.ts), `candles` then empty. Unpacked in the worker; the web
  // client sends `candles` (shared/api.ts unpacks before HTTP)
  packed?: Float64Array
  wantAlerts?: boolean // also turn alertcondition() calls into alert events (alerts of the app)
  wantLabelEvents?: boolean // also tell when each label.new() was drawn and deleted (rule strategies)
  // Live session of one indicator of one chart: the next runs only compute the bars that changed (main/indicators/sessions)
  session?: string
  // Version of this session's last answer the caller holds: the next answer may then carry only the changes
  // (shared/indicatorDelta.ts)
  known?: number
  // The person waits for this one (settings changed, shown again), unlike a Live refresh: when the process of its
  // session is busy, it goes to one that has nothing to do
  waited?: boolean
  // Calculated in advance for a hidden indicator: only when a script process has nothing to do, otherwise refused
  // (`later` in the answer). Never asks the person to confirm a script.
  background?: boolean
  // What a plain script (shared/scriptLanguage.ts) is told of the chart: its timeframe as the app writes it ("4h") and
  // whether its price axis is logarithmic. Absent (alert, screener): from `timeframe`, linear.
  chart?: { timeframe: string; log: boolean }
  // Symbol of the chart: request.security() on another timeframe than the chart's gets that timeframe's real
  // candles (main process, from the cache) instead of the chart's bars or candles built from them
  feed?: { providerId: string; symbol: string }
  freshLower?: boolean // a bar of a lower timeframe just closed: load those candles again, not from a cache entry
  extra?: Record<string, Candle[]> // filled by the main process: candles by Pine timeframe ("D", "60"...)
  series?: Record<string, ScriptSeries> // filled by the main process: on-chain series the script names, by id
  // Main process: say which other timeframes the script reads (`needs` in the answer) before running it on the whole
  // history without them. Runs as usual when it reads none.
  askFirst?: boolean
  // Web client only (lib/webApi.ts, main/server/keptCandles.ts), removed before the handler sees the request: the first `length`
  // candles are the ones the server keeps under `key` (shared/candleBlocks.ts), `candles` holds only the rest
  candlesBase?: { key: string; length: number }
  codeKey?: string // the same for the code: its short name (shared/codeKey.ts), `code` is empty
}

// An alert() call (or an alertcondition() whose condition is true) of a script, on one bar
export interface IndicatorAlertEvent {
  time: number // candle time, seconds
  title: string // alertcondition() title (empty for alert())
  message: string
}

// A label.new() of a script over the whole run: the bar that drew it, and the bar where the script deleted it.
// Labels pushed out by max_labels_count, or still there at the end, have no `gone`.
export interface IndicatorLabelEvent {
  created: number // candle time, seconds
  gone: number | null
  text: string
  style: string // without "style_"
  color: string | null
}

// One bar of a plot. `color` (CSS) is only present when the plot changes color from bar to bar;
// 'rgba(0,0,0,0)' = no color on this bar (na in Pine).
export interface PlotPoint {
  time: number
  value: number | null // null = gap (no value on this bar)
  color?: string
}

// One plotted line / histogram, aligned on candle times (seconds)
export interface IndicatorPlot {
  title: string
  color: string // #rrggbb (legend, Style tab)
  cssColor?: string // the color with its transparency, when the plot keeps one color on every bar
  lineWidth: number
  // points = dots (Parabolic SAR), level = horizontal reference line (hline), area = line filled down to `histBase` (0)
  style: 'line' | 'histogram' | 'points' | 'level' | 'area'
  hidden?: boolean // display.none: not drawn (still usable by fill())
  breaks?: boolean // plot.style_linebr / style_areabr: the line stops at the bars without value instead of joining both sides
  step?: boolean // step line
  lineStyle?: 'solid' | 'dashed' | 'dotted' // reference lines (hline)
  histBase?: number // histogram / area: value where the columns / the filled area start
  offset?: number // plot(offset = n): the points are drawn n bars away from the bar that computed them
  points: PlotPoint[]
}

// fill(plot1, plot2, color): the area between two plots, with the color of each bar (null = none).
// A gradient fill (fill(p1, p2, top_value, bottom_value, top_color, bottom_color)) also gives, on each bar, the prices
// where the gradient starts and ends: `color` at `top`, `color2` at `bottom`.
export interface IndicatorFillPoint {
  time: number
  v1: number | null
  v2: number | null
  color: string | null
  color2?: string
  top?: number
  bottom?: number
}
export interface IndicatorFill {
  title: string
  points: IndicatorFillPoint[]
}

// plotcandle() / plotbar(): candles or OHLC bars of the script, with the colors of each bar when they change
export interface IndicatorCandlePoint {
  time: number
  open: number | null // null on every field: no candle on this bar
  high: number | null
  low: number | null
  close: number | null
  color?: string
  wickColor?: string
  borderColor?: string
}
export interface IndicatorCandles {
  title: string
  kind: 'candle' | 'bar'
  color: string // default color of the bodies (CSS)
  wickColor: string | null
  borderColor: string | null
  points: IndicatorCandlePoint[]
}

// barcolor(): color of the chart's own candles, bar by bar (bars without one keep the chart's colors)
export interface IndicatorBarColors {
  title: string
  points: { time: number; color: string }[]
}

// bgcolor(): background of the pane, bar by bar
export interface IndicatorBackground {
  title: string
  offset?: number // bgcolor(offset = n), see IndicatorPlot.offset
  points: { time: number; color: string }[]
}

// plotshape() / plotchar(): markers
export interface IndicatorShape {
  title: string
  shape: string // circle, square, diamond, triangleup, triangledown, arrowup, arrowdown, cross, xcross, flag, labelup, labeldown, char
  location: 'top' | 'bottom' | 'abovebar' | 'belowbar' | 'absolute'
  size: string // tiny, small, normal, large, huge
  text: string
  textColor: string
  offset?: number // plotshape(offset = n), see IndicatorPlot.offset
  points: { time: number; price: number | null; color: string }[] // price: where the marker sits when location is absolute
}

// label.new / line.new / box.new: x are fractional bar positions (0 = first candle), prices in the pane's scale
export interface IndicatorLabel {
  id?: number // creation order within one run (older = smaller)
  x: number
  y: number
  text: string
  yloc: 'price' | 'abovebar' | 'belowbar'
  style: string
  color: string | null
  textColor: string | null
  size: string // a name, or a number of px
  note?: string // app's own drawings: grey text after the last line, in the same box (harmonics: price scales)
  sub?: { text: string; color: string } // app's own drawings: one more line under the text, in its own colour
  tooltip?: string // shown while the mouse is over the label (label.new tooltip=, harmonics' details); \n = new line
  gap?: number // app's own drawings: px between an abovebar / belowbar text box and its bar
  nudge?: boolean // app's own drawings: moved off the nudged labels drawn before it (right for label_left, else up / down)
}
export interface IndicatorLine {
  x1: number
  y1: number
  x2: number
  y2: number
  extend: 'none' | 'left' | 'right' | 'both'
  color: string | null
  style: 'solid' | 'dashed' | 'dotted'
  width: number
  arrow?: 'left' | 'right' | 'both' // line.style_arrow_*: arrowhead at that end
}
export interface IndicatorBox {
  left: number | null // null = no limit on that side
  top: number
  right: number | null
  bottom: number
  extend: 'none' | 'left' | 'right' | 'both'
  borderColor: string | null
  borderStyle: 'solid' | 'dashed' | 'dotted'
  borderWidth: number
  bgColor: string | null
  text: string
  textColor: string | null
  textDx?: number // app's own drawings: px the text is moved right of the centre
}

// A filled polygon, corners as bar index / price (app's own drawings: harmonic triangles)
export interface IndicatorPolygon {
  points: { x: number; y: number }[]
  color: string
}

// polyline.new(): a path through points (bar positions / prices), filled when it has a fill color
export interface IndicatorPolyline {
  points: { x: number; y: number }[]
  closed: boolean
  curved: boolean
  lineColor: string | null
  fillColor: string | null
  style: 'solid' | 'dashed' | 'dotted'
  width: number
  arrow?: 'left' | 'right' | 'both'
}

// linefill.new(): the area between two lines of the script
export interface IndicatorLinefill {
  line1: IndicatorLine
  line2: IndicatorLine
  color: string
}

// A table of the script (table.new), drawn over its pane at one of nine places ('top_right', 'middle_center'...)
export interface IndicatorTableCell {
  text: string
  textColor: string | null
  bgColor: string | null
  halign: 'left' | 'center' | 'right'
  size: string // tiny / small / normal / large / huge / auto, or a size in pixels
  colSpan: number // 1, or more for the first cell of merged cells (the others are null)
  tooltip?: string // shown on mouse-over (the app's own tables)
}
export interface IndicatorTable {
  position: string
  bgColor: string | null
  frameColor: string | null
  frameWidth: number
  borderColor: string | null
  borderWidth: number
  rows: (IndicatorTableCell | null)[][]
}

export interface IndicatorExtras {
  fills: IndicatorFill[]
  backgrounds: IndicatorBackground[]
  shapes: IndicatorShape[]
  labels: IndicatorLabel[]
  lines: IndicatorLine[]
  boxes: IndicatorBox[]
  polygons?: IndicatorPolygon[]
  tables?: IndicatorTable[]
  polylines?: IndicatorPolyline[]
  linefills?: IndicatorLinefill[]
  candles?: IndicatorCandles[]
  barColors?: IndicatorBarColors[]
  // Drawings made with force_overlay = true by a script drawn in its own pane: they go on the price chart
  forced?: IndicatorForced
}

export type IndicatorForced = Pick<IndicatorExtras, 'labels' | 'lines' | 'boxes'> &
  Pick<IndicatorExtras, 'polylines' | 'linefills'>

// An answer that only carries changes: for each plot / fill / background / shape, in order, the index of its first
// point sent (the points before it are those of version `base`)
export interface IndicatorDelta {
  base: number
  plots: number[]
  fills: number[]
  backgrounds: number[]
  shapes: number[]
  candles?: number[]
  barColors?: number[]
}

export type IndicatorRunResponse =
  | ({
      ok: true
      overlay: boolean
      plots: IndicatorPlot[]
      warnings: string[]
      alerts?: IndicatorAlertEvent[]
      labelEvents?: IndicatorLabelEvent[]
      version?: number // answers of a session: give it back as `known` to receive changes only
      delta?: IndicatorDelta
      // Pine timeframes other than the chart's that request.security() asked for and did not get: the main process
      // loads them and runs the script again (main/ipc/scripts.ts)
      lowerAsked?: string[]
      // Live runs of this script compute the whole history (another timeframe or symbol read through request.*):
      // ActiveIndicator.barClose is on by default for it
      wholeLive?: boolean
      // seconds of the shortest timeframe below the chart's that the script read: a script on bar close also runs
      // when a bar of that timeframe closes
      lowerSec?: number
      // ms the worker spent on this answer when it computed the whole history (not a Live step on the last bars):
      // Live spaces those runs by their cost (useIndicators)
      cost?: number
    } & IndicatorExtras)
  // later: refused for now (`background` request). needs: not run, these timeframes are missing (`askFirst`)
  | { ok: false; error: string; later?: boolean; needs?: string[] }

// A script of the library (included with the app, or written by the user)
// An earlier saved state of a personal script (history)
export interface ScriptVersion {
  name: string
  code: string
  savedAt: number
}

export interface ScriptDef {
  id: string // "builtin:rsi" or "custom:xxxx"
  name: string
  description: string // one line, shown in the library
  doc?: string // detailed description, with the marks of renderer/src/lib/scriptDoc.ts
  code: string
  builtin: boolean
  category?: string // included scripts: group in the library (Wilder, Momentum...)
  // computed by the app itself instead of the Pine engine (the code only declares the inputs): the volume profile,
  // and the auto drawings of src/shared/autodraw (renderer/src/lib/autoDrawRun.ts, autoChartRun.ts for the chart
  // patterns)
  native?:
    | 'vrvp'
    | 'autoFib'
    | 'autoHarmonics'
    | 'autoGaps'
    | 'autoDivergences'
    | 'quoteVolume'
    | ChartNative
  // included drawing of the app edited in place: the code is now a script like the others (`native` is then absent)
  editedNative?: ScriptDef['native']
  superseded?: boolean // included script replaced by others: still runs where it is used, no longer listed in the library
  versions?: ScriptVersion[] // earlier saved states, newest first
  original?: string // included script edited in place: its original code (Reset brings it back)
}

// A script written by the user (saved in the profile)
export interface CustomScript {
  id: string
  name: string
  code: string
  doc?: string // description, with the marks of renderer/src/lib/scriptDoc.ts
  updatedAt: number
  versions?: ScriptVersion[]
}

// Look of one plot of an indicator, set by the user in the Style tab (everything optional: the script's own look is the default)
export interface PlotStyle {
  visible?: boolean // false = this plot is not drawn
  color?: string // #rrggbb
  colors?: Record<string, string> // colours of the script -> the user's (renderer/lib/scriptStyle.ts)
  lineWidth?: number // 1..5
  lineStyle?: 'solid' | 'dashed' | 'dotted'
}

// Timeframe families of the Visibility tab: minutes, hours, days, weeks, months and above
export const VISIBILITY_UNITS = ['m', 'h', 'd', 'w', 'M'] as const
export type VisibilityUnit = (typeof VISIBILITY_UNITS)[number]

// An indicator placed on the chart
export interface ActiveIndicator {
  uid: string
  scriptId: string
  inputs: Record<string, InputValue> // values changed by the user (the others keep the script's default)
  visible: boolean
  style?: Record<string, PlotStyle> // by plot title, or by element key ('fill:Cloud', 'draw:labels': scriptStyle.ts)
  hiddenOn?: VisibilityUnit[] // timeframe families where the indicator is not drawn
  axis?: { log?: boolean; labels?: boolean } // price axis of its own pane (right-click on it): log scale, value labels (default on)
  // Height of its own pane (separator dragged), as a stretch factor beside the price pane's 1. Saved with the list,
  // so templates of indicators and of layouts bring the same pane heights back.
  pane?: number
  // Manual scale of its own pane (axis dragged or zoomed): the price range shown. Absent = Auto.
  range?: { from: number; to: number }
  // Live: run again only when a new bar starts (the bar just closed gets its final values, the new one keeps those of
  // its first tick until it closes). Absent = automatic: on for the scripts whose Live runs are whole-history runs
  // (IndicatorRunResponse.wholeLive), off for the others.
  barClose?: boolean
}

// Auto drawings (top bar button): one switch for the whole profile that puts the chosen pattern detectors on every
// chart. They are not saved in a chart's list: each chart adds them to its own as entries of uid autoUid(scriptId),
// and their settings (inputs, style, eye) are kept here, one entry per script.
export const AUTO_DRAWINGS_KEY = 'autoDrawings'
export interface AutoDrawingsPref {
  on: boolean
  ids: string[] // script ids switched on in the menu, in menu order
  items: ActiveIndicator[] // settings of each script (uid = autoUid(scriptId))
}
export const autoUid = (scriptId: string): string => `auto:${scriptId}`
export const isAutoUid = (uid: string): boolean => uid.startsWith('auto:')

// Bounds of ActiveIndicator.pane, and the height an indicator pane starts with
export const PANE_STRETCH_MIN = 0.01
export const PANE_STRETCH_MAX = 100
export const PANE_STRETCH_DEFAULT = 0.35 // an indicator pane is smaller than the price pane

export interface IndicatorStatus {
  busy: boolean
  error: string | null
  warnings: string[]
}
