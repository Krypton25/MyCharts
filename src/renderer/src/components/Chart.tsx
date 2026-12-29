import { smallPrice } from '../../../shared/smallPrice'
import { onSync, emitSync } from '../lib/syncBus'
import { lwcSafe, volumeDivider } from '../lib/lwcLimits'
import { patchSeries, type Row } from '../lib/indicatorPlan'
import { noteCrosshair } from '../lib/crosshairHold'
import { onAction } from '../lib/actions'
import { axisBars, isTimeBased } from '../lib/chartTypes'
import { useDismiss } from '../lib/useDismiss'
import { useBacktestLines } from '../lib/useBacktestLines'
import { useCompareLines } from '../lib/useCompareLines'
import { usePriceTags } from '../lib/usePriceTags'
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  createChart,
  createSeriesMarkers,
  createTextWatermark,
  CrosshairMode,
  LineSeries,
  LineStyle,
  HistogramSeries,
  ColorType,
  PriceScaleMode,
  TrackingModeExitMode,
  type AutoscaleInfo,
  type IChartApi,
  type IRange,
  type Logical,
  type MouseEventParams,
  type ISeriesApi,
  type SeriesMarker,
  type SeriesType,
  type Time,
  type UTCTimestamp,
  type SeriesOptionsCommon
} from 'lightweight-charts'
import type { Candle, Timeframe } from '../../../shared/types'
import type { ChartEvent } from '../../../shared/marketExtras'
import type { EconomicEvent } from '../../../shared/calendar'
import { useCalendarMarks } from '../lib/calendarMarks'
import type { BacktestMarks, TradeMark } from '../lib/strategyMarks'
import BacktestLegendRow, { BacktestValueRow } from './BacktestLegendRow'
import CompareSettingsForm, { type CompareLine } from './CompareSettingsForm'
import {
  CHART_COLORS,
  textOn,
  MARKET_COLORS,
  type ChartType,
  type ThemeName
} from '../lib/chartTheme'
import {
  CROSSHAIR_COLOR,
  CROSSHAIR_LABEL,
  PREV_CLOSE_COLOR,
  axisDigits,
  getAppearance,
  rightGap,
  useAppearance,
  type Appearance
} from '../lib/appearance'
import { PRICE_SCALE_KINDS, scaleShort, type PriceScaleKind } from '../lib/priceScale'
import { applyExtendedHours, useExtendedHours } from '../lib/extendedHours'
import { usePerformanceMode } from '../lib/performanceMode'
import { requestScriptEdit } from '../lib/scriptEditRequest'
import { clearAutoSettings, onAutoSettingsRequest, peekAutoSettings } from '../lib/autoDrawings'
import { chartDelay, delayLabel } from '../lib/dataDelay'
import {
  drawChartImage,
  registerCapturer,
  settleLayout,
  type CaptureOptions,
  type ChartImage
} from '../lib/chartCapture'
import {
  canColorByPrevClose,
  createMainSeries,
  fillMainSeries,
  restyleCandles,
  fillVolume,
  type BarColors
} from '../lib/chartSeries'
import { indexAtOrBefore, logicalToTime, timeToLogical } from '../../../shared/barAxis'
import { KINDS } from '../lib/drawingKinds'
import { inkOf } from '../lib/readableColor'
import { useSeparatorHighlight } from '../lib/useSeparatorHighlight'
import { useTouchGestures } from '../lib/useTouchGestures'
import { useAlertLines, type AlertLevel } from '../lib/useAlertLines'
import { useLiveUpdate } from '../lib/useLiveUpdate'
import type { LiveUpdate } from '../lib/live'
import { useDrawingTools, type CrosshairMagnet } from '../lib/useDrawingTools'
import { useIndicators } from '../lib/useIndicators'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import type { IndicatorLegendItem, IndicatorPane } from '../lib/useIndicators'
import IndicatorSettings from './IndicatorSettings'
import IndicatorAxisMenu from './IndicatorAxisMenu'
import DrawingContextMenu from './DrawingContextMenu'
import ChartOrderMenu from './ChartOrderMenu'
import { requestPriceAlert } from '../lib/alertDraft'
import type { DrawingsApi } from '../lib/useDrawings'
import { isIntraday, timeframeLabel, timeframeSeconds } from '../lib/timeframes'
import { usePref } from '../lib/usePref'
import {
  BIG_FROM,
  axisBig,
  enNumber,
  formatPercent,
  formatPrice,
  formatPriceChange,
  formatTickMark,
  formatTime,
  formatVolume
} from '../lib/format'
import { dateLocale, useLocaleSettings } from '../lib/localeSettings'
import ZonePicker from './ZonePicker'
import { LogoImage } from './SymbolLogo'
import { t } from '../i18n'
import FloatingWindow from './FloatingWindow'
import VolumeSettingsForm from './VolumeSettingsForm'
import { DaySeparatorsPrimitive } from '../lib/DaySeparatorsPrimitive'
import { previousClose } from '../lib/previousClose'
import { SessionShadePrimitive } from '../lib/SessionShadePrimitive'
import { PaintHookPrimitive } from '../lib/PaintHookPrimitive'
import { attachPatternTrades } from '../lib/PatternTradesPrimitive'
import { NO_TRADES, type ChartTrade } from '../lib/patternTrades'
import { PaperMarksPrimitive, type PaperMarkItem } from '../lib/PaperMarksPrimitive'
import { GexPrimitive, type GexDraw } from '../lib/GexPrimitive'
import { useEventMarks, extendedRanges } from '../lib/chartEvents'
import { usePaneMemory } from '../lib/usePaneMemory'
import { PRICE_PANE, sanitizeKeptChart, useKeptView, type KeptChart } from '../lib/keptView'
import ChartEventMarks from './ChartEventMarks'
import FocusSeparator from './FocusSeparator'
import PriceAxisMenu from './PriceAxisMenu'
import {
  homeRange,
  INITIAL_VISIBLE_BARS,
  PRICE_AXIS_MIN_WIDTH,
  useAxisMouse,
  type PriceRange
} from '../lib/useAxisMouse'
import { type Market } from '../../../shared/usMarket'
import type { VolumeApi } from '../lib/useVolumeSettings'
import { CodeIcon, EyeIcon, EyeOffIcon, GearIcon, TrashIcon } from './Icons'
import { openSettingsMenu, settingsAt, type SettingsBlock } from '../lib/settingsBlocks'
import { autoUid, PANE_STRETCH_MAX, PANE_STRETCH_MIN } from '../../../shared/indicators'

const LOAD_MORE_THRESHOLD = 30 // ask for older data when this close to the left edge (in bars)
// Under this size, the legend of a chart in a grid keeps its symbol and timeframe only
const SMALL_WIDTH = 420
const SMALL_HEIGHT = 240
const KEPT_HOLD_MS = 10_000 // settings that arrive late (Ext...) draw the bars again: the view put back is put again
const MAX_GAP_AFTER_SHRINK = 1 / 3 // share of the width
const UPKEEP_SLOWER = 3 // Performance mode: the polls that keep labels and buttons in step with the chart run 3x less often
const AXIS_STRIP_HEIGHT = 28 // height of the A / L zone (same value in main.css)
const EXT_ROW_HEIGHT = 20 // the Ext button above A / L, when the symbol has extended sessions
const RESTORE_ABOVE_AXIS = 56 // the way out of an enlarged pane: at its bottom, above the event marks
const ZONE_ROW_HEIGHT = 16 // the time zone button in the corner of the axes (.axis-zone): A / L sits above it

// The boxes of the price axis (A / L, Ext, currency) are painted over the axis, one pixel narrower than it: the
// chart's own vertical line stays visible beside them, unbroken and never doubled.
const axisBoxFill = (theme: keyof typeof CHART_COLORS): React.CSSProperties => ({
  background: CHART_COLORS[theme].background
})
const OVERLAY_PADDING = 0.02 // overlay lines may widen the auto price range by this share of the candles' range

// Indicator value in the legend (oscillators are often small numbers)

const NO_EVENTS: ChartEvent[] = []
const EMPTY_ITEM: IndicatorLegendItem = {
  uid: '',
  name: '',
  params: [],
  visible: true,
  error: false,
  waiting: false,
  drawn: false,
  dim: false,
  hasInputs: false,
  wholeLive: false,
  scriptId: '',
  native: true,
  styleRows: [],
  result: null,
  overlay: false,
  paneIndex: null,
  plots: []
}

function formatIndicator(v: number): string {
  const a = Math.abs(v)
  const big = axisBig(v) // same writing as the price axis (123,457, 1.235M)
  if (big !== null) return big
  const digits = a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 4 : 6
  return enNumber(0, digits).format(v)
}

// Right-click on the plot: how close to a candle or a line still counts as on it, px; chart types drawn with candles
const CLICK_SLACK = 4
// The bars that end on a date, `width` of them
const rangeEndingAt = (bars: Candle[], time: number, width: number, shift = 0): IRange<number> => {
  const to = Math.max(0, indexAtOrBefore(bars, time)) + shift
  return { from: to - width, to }
}

const CANDLE_TYPES = new Set<ChartType>(['candles', 'heikin', 'hollow', 'bars', 'volumeCandles'])

const lastPriceLine = (
  a: Appearance
): Pick<SeriesOptionsCommon, 'priceLineVisible' | 'priceLineStyle' | 'priceLineWidth'> => ({
  priceLineVisible: a.priceLine,
  priceLineStyle: a.priceLineStyle,
  priceLineWidth: a.priceLineWidth
})

interface ChartProps {
  cellId: string // the chart of the tab: what was enlarged or open in another one is not kept
  candles: Candle[]
  chartType: ChartType
  theme: ThemeName
  scaleMode: PriceScaleKind
  invertScale: boolean
  onScaleModeChange: (v: PriceScaleKind) => void
  onInvertChange: (v: boolean) => void
  events?: ChartEvent[] // dividends, splits, results: drawn under the bars
  calendar?: EconomicEvent[] // economic events (C marks), already filtered; undefined: none
  compares?: CompareLine[] // other symbols stacked on the chart, drawn as lines in percent
  onCompareChange?: (
    id: string,
    patch: { color?: string; width?: number; visible?: boolean }
  ) => void
  onCompareRemove?: (id: string) => void
  trades?: TradeMark[] // entries and exits of the last backtest run on this symbol, and the paper trading orders
  backtest?: BacktestMarks | null // the backtest those marks come from: its row in the legend
  patternTrades?: ChartTrade[] // trades of the Patterns backtest on this symbol and timeframe
  paperHidden?: boolean // the paper trading marks are hidden
  onPaperToggle?: () => void // legend eye of the paper trading marks
  paperPortfolios?: { id: string; name: string }[] // portfolios offered by the cogwheel of the paper trading legend
  paperActive?: string // portfolio whose orders are drawn
  onPaperActive?: (id: string) => void
  onPaperRemove?: () => void // legend trash of the paper trading marks
  capMode?: { on: boolean; onChange: (on: boolean) => void } // market cap instead of price (menu of the price axis)
  currency?: React.ReactNode // the currency button, placed at the top of the price axis
  timeframe: Timeframe
  resetKey: string // changes when symbol/timeframe changes: the view is then reset
  title: string
  logo?: string | null // logo of the symbol (data URL), at the start of the status line
  watermark?: string // text written large behind the candles: source:ticker
  source?: string // name of the data source, shown just before the date in the legend
  sourceId?: string // id of the source: says how late its free data is (lib/dataDelay.ts)
  onNeedMoreHistory: (until?: number) => void // until: back to that date (seconds)
  ready: boolean // the profile is loaded: the props are the real ones
  liveUpdate: LiveUpdate | null // fresh candles from Live mode (applied without rebuilding the chart)
  drawings: DrawingsApi // drawings of the ticker on the chart (tools, selection, saving)
  indicators: IndicatorsApi // indicators on the chart (library, parameters, order)
  volume: VolumeApi // volume display (shown or not, moving average)
  // bar replay: the view keeps the newest bar where it is when bars are played or taken back, and the indicators only
  // know the bars played (`candles`), as in Live
  followLast?: boolean
  viewToken?: number // changes when the view must start over (start / end of a replay): last bars, Auto scale
  recenterToken?: number // each change brings the view back to the latest bar (button at the top right of the cell)
  enlargeToken?: number // each change enlarges the price pane over the indicator panes (button beside the one above)
  onCanEnlarge?: (can: boolean) => void // there are indicator panes to push away, and nothing is enlarged yet
  focusTime?: number | null // a date to center once (lib/chartFocus.ts), given when its bar is loaded
  onPickTime?: (time: number) => void // bar replay: the next click on a bar reports its time
  syncId?: string // identifies this chart in the grid
  shortTitle?: string // in a grid: all the legend shows when the chart is small (symbol and timeframe)
  syncCrosshair?: boolean // the crosshair is shared with the other charts of the grid
  syncTime?: boolean // scrolling keeps the same right edge in every chart
  syncRange?: boolean // same visible date range in every chart
  actionsActive?: boolean // this chart answers the keyboard actions of the bus (the active cell of the grid)
  extQuote?: { price: number; state: 'pre' | 'post' } | null // pre/post price drawn as an extra axis label
  weekend?: boolean // the symbol rests for the weekend: a small word after the date
  holiday?: string // its exchange is closed today: name of the holiday, after the date
  marketOpen?: boolean // false outside the regular session of its exchange: an old last bar is not a delay then
  sessionClock?: Market | null // a US or Toronto stock on an intraday timeframe: the bars outside the regular session are shaded
  announcedDelay?: number // minutes of delay the source announced for this symbol (Equities: per symbol; absent = unknown)
  orderTarget?: { providerId: string; symbol: string } // right-click on the chart: buy / sell this symbol in a paper portfolio
  sessionSwitch?: boolean // the source can add the pre / after-hours bars: Ext button and Session menu
  sessionSwitchOff?: boolean // shown but greyed: a session only means something on an intraday timeframe
  dayOf: (timeSec: number) => number // number of the daily candle a time belongs to (day separators)
  alertLevels: AlertLevel[] // levels of the alerts on this symbol, drawn as dotted lines
  rawPrices: boolean // the prices drawn are the symbol's own (not converted to a currency, not a market cap)
  gex?: GexDraw | null // net GEX heatmap over the price pane (button GEX of the top bar)
}

function Chart({
  cellId,
  dayOf,
  alertLevels,
  rawPrices,
  liveUpdate,
  drawings,
  indicators,
  volume: volumeApi,
  followLast,
  viewToken = 0,
  recenterToken = 0,
  enlargeToken = 0,
  onCanEnlarge,
  focusTime = null,
  onPickTime,
  syncId = '',
  shortTitle,
  syncCrosshair = false,
  syncTime = false,
  syncRange = false,
  actionsActive = false,
  weekend = false,
  holiday,
  marketOpen = true,
  sessionClock = null,
  extQuote = null,
  sessionSwitch = false,
  sessionSwitchOff = false,
  gex = null,
  orderTarget,
  announcedDelay,
  candles,
  chartType,
  theme,
  scaleMode,
  invertScale,
  onScaleModeChange,
  onInvertChange,
  events,
  calendar,
  trades,
  backtest = null,
  patternTrades = NO_TRADES,
  paperHidden = false,
  onPaperToggle,
  paperPortfolios = [],
  paperActive = '',
  onPaperActive,
  onPaperRemove,
  compares,
  onCompareChange,
  onCompareRemove,
  currency,
  capMode,
  timeframe,
  resetKey,
  title,
  logo = null,
  watermark,
  source,
  sourceId = '',
  onNeedMoreHistory,
  ready
}: ChartProps): React.JSX.Element {
  const logScale = scaleMode === 'log' // the drawings only need to know whether the axis is logarithmic
  const extendedHours = useExtendedHours()
  const performanceMode = usePerformanceMode()
  const containerRef = useRef<HTMLDivElement>(null)
  const pickRef = useRef(onPickTime)
  const followRef = useRef(followLast)
  const prevLastRef = useRef<{ time: number; count: number } | null>(null)
  // Bar replay: the view placed by the data effect, put again once the indicator series have caught up (they still
  // held the bars of the previous step, which moved the time scale under the view)
  const replayViewRef = useRef<{ from: number; to: number } | null>(null)
  useEffect(() => {
    pickRef.current = onPickTime
    followRef.current = followLast
  })
  const chartRef = useRef<IChartApi | null>(null)
  const volumeRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const volumeDivRef = useRef(1) // volume bars divided by this (huge volumes, see lwcLimits.ts)
  const mainSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null)
  const shadeRef = useRef<SessionShadePrimitive | null>(null) // bands behind the bars outside the session
  // Manual mode = a fixed price range chosen by the user (null = Auto)
  const manualRangeRef = useRef<PriceRange | null>(null)
  // Last range the chart computed on its own in Auto mode (used to freeze the view)
  const lastAutoRangeRef = useRef<PriceRange | null>(null)
  // The whole axis (indicators included) as it was when it left Auto: the backtest lines follow it from there
  const leftAutoRangeRef = useRef<PriceRange | null>(null)
  const prevResetKeyRef = useRef<string | null>(null)
  const prevViewTokenRef = useRef(viewToken)
  const pendingResetRef = useRef(true)
  // What was on screen just before a timeframe change (times in seconds): the new timeframe keeps the same place
  const viewMemoRef = useRef<{ key: string; from: number; to: number; lastBar: number } | null>(
    null
  )
  const prevExtRef = useRef(extendedHours)
  const extWaitRef = useRef<typeof candles | null>(null) // candles in place when Ext was switched: wait for other ones
  const extHomeRef = useRef<{ old: typeof candles; until: number } | null>(null) // Ext switched: Home on the next candles
  const viewBeforeRef = useRef<{
    range: IRange<Time> | null
    logical: IRange<number> | null
    gap: number
    type: ChartType
  } | null>(null) // the view as the main series was taken off, to put it back with the next one
  // Bricks scrolled back: the date the view was put on. Read again from the view each time, rounded to a brick, it
  // slipped a little further at every redraw
  const heldRef = useRef<{ time: number; view: IRange<number> } | null>(null)
  const holdDate = useCallback(
    (list: Candle[], range: IRange<Time>, view: IRange<number>, width = view.to - view.from) => {
      const held = heldRef.current
      const still =
        held !== null &&
        Math.abs(held.view.from - view.from) < 0.01 &&
        Math.abs(held.view.to - view.to) < 0.01
      const time = still ? held.time : Number(range.to)
      const next = rangeEndingAt(list, time, width)
      heldRef.current = { time, view: next }
      chartRef.current?.timeScale().setVisibleLogicalRange(next)
    },
    []
  )
  // The view the page had before it loaded again (web client, lib/keptView.ts), until the user moves the chart
  const keptRef = useRef<{ view: KeptChart; until: number } | null>(null)
  const keptPanesRef = useRef<Pick<KeptChart, 'maxPane' | 'focusPane'> | null>(null)
  const needMoreRef = useRef(onNeedMoreHistory)
  // What stands on the time axis: the candles, or the bricks of a type built from price moves
  const timeBased = isTimeBased(chartType)
  const bars = useMemo(() => axisBars(chartType, candles), [chartType, candles])
  const chartTypeRef = useRef(chartType)
  useEffect(() => {
    chartTypeRef.current = chartType
  })
  const shownRef = useRef(candles) // candles + live changes
  const axisShownRef = useRef(bars) // the same, as they stand on the time axis: where everything that counts bars reads
  const barColorsRef = useRef<BarColors | null>(null) // barcolor() of the indicators
  const syncRef = useRef({
    id: syncId,
    crosshair: syncCrosshair,
    time: syncTime,
    range: syncRange,
    chartType
  })
  const quietUntilRef = useRef(0) // after applying what another chart said, ignore our own echo
  useEffect(() => {
    syncRef.current = {
      id: syncId,
      crosshair: syncCrosshair,
      time: syncTime,
      range: syncRange,
      chartType
    }
  })
  // True while a mouse button is held over the chart (panning, scaling an axis): live redraws wait for the end
  const draggingRef = useRef(false)
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    let release = 0
    const moved = (): void => {
      if (keptRef.current && keptRef.current.until > 0) keptRef.current = null // not before its bars are there
    }
    const down = (): void => {
      window.clearTimeout(release)
      draggingRef.current = true
      moved()
    }
    const up = (): void => {
      window.clearTimeout(release)
      release = window.setTimeout(() => {
        draggingRef.current = false
      }, 150) // the chart keeps moving a little after the button is released
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('wheel', moved, { passive: true })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.clearTimeout(release)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('wheel', moved)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [])

  const [hoverTime, setHoverTime] = useState<number | null>(null)
  // Right of the last bar the chart has no time to write: the date the cursor would be at is drawn by us
  const [futureTime, setFutureTime] = useState<{ x: number; text: string; height: number } | null>(
    null
  )
  const timeframeRef = useRef(timeframe)
  useEffect(() => {
    timeframeRef.current = timeframe
  }, [timeframe])
  const [autoOn, setAutoOn] = useState(true) // price axis in Auto (true) or Manual (false) mode
  // right-click menu of a price axis; `pane` is set on the axis of an indicator's own pane (the options then apply to that indicator only)
  const [axisMenu, setAxisMenu] = useState<{
    x: number
    y: number
    pane: number | null
    auto: boolean
    top: number // on the screen: the menu of the price axis is not cut by a small chart of a grid
    right: number
  } | null>(null)
  const [paneBottom, setPaneBottom] = useState<number | null>(null) // bottom of the price pane when there are indicator panes (Auto / Log zone)
  const [paneTops, setPaneTops] = useState<number[]>([]) // top of each chart pane, in pixels
  const widthRef = useRef(0) // width of the chart at its last resize
  // The chart became narrow and was put on its Home view: width of the bars there, and of the chart before
  const refitRef = useRef<{ bar: number; until: number } | null>(null)
  const [smallSize, setSmallSize] = useState(false)
  const small = smallSize && shortTitle !== undefined // little chart of a grid: the legend would cover it
  const [paneHeights, setPaneHeights] = useState<number[]>([]) // height of each chart pane, in pixels
  const [paneAuto, setPaneAuto] = useState<boolean[]>([]) // Auto / Manual price scale of each pane
  const [legendCollapsed, setLegendCollapsed] = usePref<boolean>('legendCollapsed', false) // the list of indicators under the legend is hidden
  const [axisWidth, setAxisWidth] = useState(58) // width of the price axis column, as drawn (the Auto / Log strip, Ext, currency and the countdown follow it)
  const followAxis = useCallback(
    (width: number): void => setAxisWidth(Math.max(PRICE_AXIS_MIN_WIDTH, width)),
    []
  )
  // Settings window opened by a legend cogwheel (an indicator, or the volume), with where it was clicked
  // Values of the indicators in the legend: hidden by default; ◂ / ▸ shows or hides them all, ▸ N flips one indicator
  const [valuesAll, setValuesAll] = usePref<boolean>('legendValuesAll', false)
  const [openValues, setOpenValues] = useState<ReadonlySet<string>>(new Set()) // indicators flipped from valuesAll
  const [settingsWin, setSettingsWin] = useState<{ target: string; x: number; y: number } | null>(
    null
  )
  const volumeMaRef = useRef<ISeriesApi<'Line'> | null>(null)
  // Indicator pane enlarged over the whole chart (the other panes shrink to 2 px, out of sight); null = normal layout
  const [maxPane, putMaxPane] = useState<number | null>(null)
  const maxed = maxPane !== null
  const maxInd = maxPane !== null && maxPane > 0 // an indicator pane over the whole chart (the price legend steps aside)
  // Focused indicator pane: it takes the height of all the indicator panes, the price pane keeps its own
  const [focusPane, putFocusPane] = useState<number | null>(null)
  // Chosen by the user: nothing left to put back from before the page loaded again
  const setMaxPane = useCallback((next: React.SetStateAction<number | null>): void => {
    keptPanesRef.current = null
    putMaxPane(next)
  }, [])
  const setFocusPane = useCallback((next: React.SetStateAction<number | null>): void => {
    keptPanesRef.current = null
    putFocusPane(next)
  }, [])
  useEffect(() => {
    putMaxPane(null)
    putFocusPane(null)
    setSettingsWin(null)
  }, [cellId])
  const focused = focusPane !== null && !maxed
  const stretchRef = useRef<Map<number, number>>(new Map())
  const crosshairRef = useRef<CrosshairMagnet | null>(null) // magnet of the crosshair (useDrawingTools)
  const hoverPaneRef = useRef<number | null>(null) // pane under the mouse (Alt+Enter enlarges that one)

  useEffect(() => {
    needMoreRef.current = onNeedMoreHistory
  })

  // The chart asks this function for the price range to display.
  // Manual mode: our fixed range. Auto mode: the chart's own calculation (which we remember).
  const autoscaleProvider = useCallback(
    (base: () => AutoscaleInfo | null): AutoscaleInfo | null => {
      const manual = manualRangeRef.current
      if (manual) return { priceRange: { minValue: manual.min, maxValue: manual.max } }
      const info = base()
      if (info && info.priceRange) {
        lastAutoRangeRef.current = {
          min: info.priceRange.minValue,
          max: info.priceRange.maxValue
        }
      }
      return info
    },
    []
  )

  // Overlay indicators (Bollinger...) share the price scale. Manual mode: they never count (they would stop the zoom).
  // Auto mode: the candles decide; a line only widens the range up to a margin around the candles, so a spike
  // of an indicator (a band going down to 0) cannot flatten the chart.
  const overlayAutoscale = useCallback((base: () => AutoscaleInfo | null): AutoscaleInfo | null => {
    if (manualRangeRef.current) return null
    const info = base()
    const ref = lastAutoRangeRef.current // range of the candles alone (main series)
    if (!info || !info.priceRange || !ref) return info
    const log =
      ref.min > 0 &&
      chartRef.current?.priceScale('right').options().mode === PriceScaleMode.Logarithmic
    let lo: number
    let hi: number
    if (log) {
      const f = Math.pow(ref.max / ref.min, OVERLAY_PADDING)
      lo = ref.min / f
      hi = ref.max * f
    } else {
      const pad = (ref.max - ref.min) * OVERLAY_PADDING
      lo = ref.min - pad
      hi = ref.max + pad
    }
    const min = Math.max(info.priceRange.minValue, lo)
    const max = Math.min(info.priceRange.maxValue, hi)
    if (!(max > min)) return null
    return { ...info, priceRange: { minValue: min, maxValue: max } }
  }, [])

  // Forces the chart to ask again for the price range
  const refreshPriceScale = useCallback((): void => {
    mainSeriesRef.current?.applyOptions({ autoscaleInfoProvider: autoscaleProvider })
    chartRef.current?.priceScale('right').applyOptions({ autoScale: true })
  }, [autoscaleProvider])

  // "Market cap instead of price" multiplies every bar by the number of shares (or coins): the levels jump from
  // hundreds to billions, so the axis is brought back to Auto and refitted when the switch is used.
  const capOnRef = useRef<boolean | null>(null)
  useEffect(() => {
    const on = capMode?.on ?? null
    if (capOnRef.current === on) return
    const first = capOnRef.current === null
    capOnRef.current = on
    if (first) return
    manualRangeRef.current = null
    setAutoOn(true)
    refreshPriceScale()
  }, [capMode?.on, refreshPriceScale])

  const setManualRange = useCallback(
    (range: PriceRange | null): void => {
      if (range && !manualRangeRef.current) {
        // read on screen: in Auto the marks of trades also widen the axis by a few pixels, which no range tells
        const chart = chartRef.current
        const height = chart?.panes()[0]?.getHeight() ?? 0
        const margins = chart?.priceScale('right').options().scaleMargins
        const [a, b] = margins
          ? [height * margins.top, height * (1 - margins.bottom)].map(
              (y) => mainSeriesRef.current?.coordinateToPrice(y) ?? null
            )
          : [null, null]
        leftAutoRangeRef.current =
          a !== null && b !== null && a !== b ? { min: Math.min(a, b), max: Math.max(a, b) } : null
      }
      manualRangeRef.current = range
      setAutoOn(range === null)
      refreshPriceScale()
    },
    [refreshPriceScale]
  )

  // 1. Create the chart once (structure only; colors come from the theme effect)
  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return

    const chart = createChart(el, {
      autoSize: true,
      crosshair: { mode: CrosshairMode.Normal }, // our own magnet moves it (useDrawingTools)
      // Touch: a long press moves the crosshair until the finger is lifted, the next press pans again
      trackingMode: { exitMode: TrackingModeExitMode.OnTouchEnd },
      // minimumWidth keeps room for the A / L buttons under the price axis and the currency button above it
      rightPriceScale: {
        minimumWidth: PRICE_AXIS_MIN_WIDTH,
        scaleMargins: { top: 0.1, bottom: 0.08 }
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        // Price-axis dragging and double-click are handled by our own code (see effect 5)
        axisPressedMouseMove: { time: true, price: false },
        axisDoubleClickReset: { time: true, price: false }
      }
    })

    // Volume lives in the same pane, in the bottom 20%
    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      lastValueVisible: false,
      priceLineVisible: false
    })
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } })

    // Near the left edge: ask for older candles
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (range && range.from < LOAD_MORE_THRESHOLD) needMoreRef.current()
      // Remember the visible time range (not while a reset is waiting for data): a timeframe change starts from it
      if (
        range &&
        !pendingResetRef.current &&
        axisShownRef.current.length > 0 &&
        prevResetKeyRef.current
      ) {
        const vr = chart.timeScale().getVisibleRange()
        if (vr)
          viewMemoRef.current = {
            key: prevResetKeyRef.current,
            from: vr.from as number,
            to: vr.to as number,
            lastBar: axisShownRef.current[axisShownRef.current.length - 1].time
          }
      }
      // Grid: tell the other charts which part of the history is shown
      const s = syncRef.current
      const cs = axisShownRef.current
      if (
        !range ||
        !s.id ||
        (!s.range && !s.time) ||
        cs.length === 0 ||
        performance.now() < quietUntilRef.current
      )
        return
      if (!isTimeBased(s.chartType)) return
      if (s.range) {
        const r = chart.timeScale().getVisibleRange()
        if (r) emitSync({ kind: 'range', source: s.id, from: r.from as number, to: r.to as number })
      } else {
        const last = cs.length - 1
        const idx = Math.max(0, Math.min(last, Math.round(range.to)))
        // The end of that bar, not its start: a weekly chart would send every other one back to Monday
        const next = cs[idx + 1]?.time ?? logicalToTime(cs, idx + 1)
        emitSync({
          kind: 'time',
          source: s.id,
          time: next === null ? cs[idx].time : next - 1,
          extra: Math.max(0, range.to - last)
        })
      }
    })

    // Bar replay: a click on a bar chooses the start
    chart.subscribeClick((param) => {
      if (pickRef.current && typeof param.time === 'number') pickRef.current(param.time)
    })

    // Date right of the last bar: the bar spacing of the last bars, carried on from the last one
    const futureLabel = (
      time: unknown,
      logical: number | undefined,
      point: { x: number } | undefined
    ): { x: number; text: string; height: number } | null => {
      const cs = axisShownRef.current
      if (
        typeof time === 'number' ||
        logical === undefined ||
        !point ||
        cs.length < 3 ||
        !isTimeBased(syncRef.current.chartType)
      )
        return null
      const last = cs.length - 1
      if (Math.round(logical) <= last) return null
      // Counted from the last COMPLETE bar: the live bar may carry the current minute (15:43 on a 15 min chart)
      const at = Math.round(logical)
      const ahead = logicalToTime(cs.slice(0, last), at)
      const x = chart.timeScale().logicalToCoordinate(at as Logical)
      if (x === null || ahead === null) return null
      return {
        x,
        text: formatTime(Math.round(ahead), isIntraday(timeframeRef.current)),
        height: chart.timeScale().height()
      }
    }

    // Legend follows the cursor
    chart.subscribeCrosshairMove((param) => {
      noteCrosshair(chart, param)
      const snapped = crosshairRef.current?.(param) ?? null
      setHoverTime(typeof param.time === 'number' ? param.time : null)
      setFutureTime(futureLabel(param.time, param.logical, param.point))
      if (param.point) hoverPaneRef.current = param.paneIndex ?? null
      const s = syncRef.current
      if (
        !s.id ||
        !s.crosshair ||
        performance.now() < quietUntilRef.current ||
        !isTimeBased(s.chartType)
      )
        return
      const price =
        param.point && mainSeriesRef.current
          ? param.paneIndex === 0 && snapped !== null
            ? snapped
            : mainSeriesRef.current.coordinateToPrice(param.point.y)
          : null
      emitSync({
        kind: 'crosshair',
        source: s.id,
        time: typeof param.time === 'number' ? param.time : null,
        price
      })
    })

    // Grid: follow what the other charts say (when this chart's flags allow it)
    const stopSync = onSync((m) => {
      const s = syncRef.current
      if (!s.id || m.source === s.id || !isTimeBased(s.chartType)) return
      const cs = axisShownRef.current
      if (cs.length === 0) return
      const ts = chart.timeScale()
      try {
        if (m.kind === 'crosshair' && s.crosshair) {
          quietUntilRef.current = performance.now() + 60
          const series = mainSeriesRef.current
          if (m.time === null || !series) {
            chart.clearCrosshairPosition()
            return
          }
          const i = indexAtOrBefore(cs, m.time)
          const shown = ts.getVisibleLogicalRange()
          // a bar out of view: the library would draw the line at the edge, with the date of another bar
          if (i < 0 || (shown && (i < shown.from - 0.5 || i > shown.to + 0.5))) {
            chart.clearCrosshairPosition()
            return
          }
          chart.setCrosshairPosition(m.price ?? cs[i].close, cs[i].time as UTCTimestamp, series)
        } else if (m.kind === 'range' && s.range) {
          quietUntilRef.current = performance.now() + 120
          ts.setVisibleRange({ from: m.from as UTCTimestamp, to: m.to as UTCTimestamp })
        } else if (m.kind === 'time' && s.time && !s.range) {
          const own = ts.getVisibleLogicalRange()
          const i = indexAtOrBefore(cs, m.time)
          if (!own || i < 0) return
          quietUntilRef.current = performance.now() + 120
          const to = i + m.extra
          ts.setVisibleLogicalRange({ from: to - (own.to - own.from), to })
        }
      } catch {
        // the range is outside this chart's data: nothing to follow
      }
    })

    chartRef.current = chart
    volumeRef.current = volume

    return () => {
      stopSync()
      // removed by the last effect of the component: the clean-ups of the others still touch its series
      chartRef.current = null
      volumeRef.current = null
      mainSeriesRef.current = null
      prevResetKeyRef.current = null
    }
  }, [])

  // 2. Theme colors, and what the Appearance settings say about the grid and the pane separators
  const appearance = useAppearance()
  useLayoutEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const c = CHART_COLORS[theme]
    const sep = appearance.separator
    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: c.background },
        textColor: c.text,
        fontSize: appearance.axisFont,
        panes: {
          separatorColor:
            sep === 'none' || maxed ? c.background : sep === 'strong' ? c.text : c.border,
          // the hover / drag band is drawn by the app, over the axis buttons (useSeparatorHighlight)
          separatorHoverColor: 'transparent',
          enableResize: !maxed && !focused // a focus has its own border (FocusSeparator)
        }
      },
      grid: {
        vertLines: {
          color: appearance.gridColor || c.grid,
          style: appearance.gridStyle,
          visible: appearance.grid && appearance.gridLines !== 'horz'
        },
        horzLines: {
          color: appearance.gridColor || c.grid,
          style: appearance.gridStyle,
          visible: appearance.grid && appearance.gridLines !== 'vert'
        }
      },
      rightPriceScale: { borderColor: c.border },
      timeScale: { borderColor: c.border }
    })
  }, [
    theme,
    appearance.grid,
    appearance.gridStyle,
    appearance.gridLines,
    appearance.gridColor,
    appearance.separator,
    appearance.axisFont,
    maxed,
    focused
  ])

  // 2a. Lines of the crosshair (shown or not: lib/chartCursor.ts)
  const { crossStyle, crossWidth, crossColor, crossLabelColor } = appearance
  useEffect(() => {
    const line = {
      color: crossColor || CROSSHAIR_COLOR,
      style: crossStyle,
      width: crossWidth,
      labelBackgroundColor: crossLabelColor || CROSSHAIR_LABEL
    }
    chartRef.current?.applyOptions({ crosshair: { vertLine: line, horzLine: line } })
  }, [crossStyle, crossWidth, crossColor, crossLabelColor])

  const sepBand = useSeparatorHighlight(containerRef, !maxed && !focused)
  const sepBandColor =
    appearance.separator === 'none' ? CHART_COLORS[theme].grid : 'rgba(178, 181, 189, 0.2)'

  // 2b. Ticker and timeframe written large behind the candles
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || !appearance.watermark) return
    const panes = chart.panes()
    if (panes.length === 0) return
    // source:ticker (binance:BTCUSDT, cryptocap:TOTAL), shrunk to fit the width of the chart
    const width = containerRef.current?.clientWidth ?? 600
    const text = watermark ?? title
    const fontSize = Math.max(
      14,
      Math.min(44, Math.floor((width * 0.85) / (Math.max(text.length, 1) * 0.62)))
    )
    const mark = createTextWatermark(panes[0], {
      horzAlign: 'center',
      vertAlign: 'center',
      lines: [
        { text, color: CHART_COLORS[theme].text + '33', fontSize, fontStyle: 'bold' },
        { text: timeframeLabel(timeframe), color: CHART_COLORS[theme].text + '28', fontSize: 22 }
      ]
    })
    // Attaching it asks for no redraw: without this the text waited for the next price or move of the mouse
    mark.applyOptions({})
    return () => {
      try {
        mark.detach()
      } catch {
        /* the chart is already gone */
      }
    }
  }, [appearance.watermark, watermark, title, timeframe, theme])

  // 3. Regular / logarithmic / percent price scale and inverted axis (back to Auto: a fixed range would not
  // make sense after the switch)
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    manualRangeRef.current = null
    setAutoOn(true)
    // Price pane only: indicator panes keep their own linear scale (oscillators cross zero)
    chart.priceScale('right', 0).applyOptions({
      mode:
        scaleMode === 'log'
          ? PriceScaleMode.Logarithmic
          : scaleMode === 'percent'
            ? PriceScaleMode.Percentage
            : PriceScaleMode.Normal,
      invertScale
    })
  }, [scaleMode, invertScale])

  // 3b. Price axis of Settings > Appearance: labels pushed apart or not (every pane), margins above and below the
  // bars (price pane), and the space right of the last bar, applied at once when the last bar is on screen
  const { axisNoOverlap, marginTop, marginBottom, marginRight } = appearance
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    chart.applyOptions({ rightPriceScale: { alignLabels: axisNoOverlap } })
    chart.panes().forEach((_, i) => {
      try {
        chart.priceScale('right', i).applyOptions({ alignLabels: axisNoOverlap })
      } catch {
        /* a pane without a right scale */
      }
    })
  }, [axisNoOverlap, paneHeights.length])
  useEffect(() => {
    chartRef.current
      ?.priceScale('right', 0)
      .applyOptions({ scaleMargins: { top: marginTop / 100, bottom: marginBottom / 100 } })
  }, [marginTop, marginBottom])
  const firstMarginRef = useRef(true)
  useEffect(() => {
    if (firstMarginRef.current) {
      firstMarginRef.current = false
      return
    }
    const ts = chartRef.current?.timeScale()
    const range = ts?.getVisibleLogicalRange()
    const last = axisShownRef.current.length - 1
    if (!ts || !range || last < 0 || range.to < last) return
    const bars = last + 1 - Math.max(0, range.from)
    ts.setVisibleLogicalRange({
      from: range.from,
      to: last + 1 + Math.max(1, Math.round(bars * rightGap(marginRight)))
    })
  }, [marginRight])

  // 4. Hours on the time axis for intraday timeframes, written in the language and the zone of the settings
  const locale = useLocaleSettings()
  useEffect(() => {
    chartRef.current?.applyOptions({
      timeScale: {
        timeVisible: isIntraday(timeframe),
        tickMarkFormatter: (time: unknown, type: number) => formatTickMark(Number(time), type)
      },
      localization: {
        locale: dateLocale(),
        timeFormatter: (time: unknown) => formatTime(Number(time), isIntraday(timeframe))
      }
    })
  }, [timeframe, locale])

  // 5. Price axis: wheel zoom, drag zoom, double-click to return to Auto; plot area: vertical pan (lib/useAxisMouse.ts)
  const touchRef = useTouchGestures(
    containerRef,
    chartRef,
    () => drawings.tool === 'cursor' && !onPickTime
  )
  useAxisMouse(
    {
      containerRef,
      chartRef,
      mainSeriesRef,
      manualRangeRef,
      lastAutoRangeRef,
      candlesRef: axisShownRef
    },
    setManualRange,
    touchRef
  )

  // 5c. Time left before the current bar closes and session of the last bar, beside the last price of the axis
  const priceTags = usePriceTags({
    mainSeriesRef,
    barsRef: axisShownRef,
    empty: candles.length === 0,
    timeframe,
    countdown: appearance.countdown,
    market: sessionClock
  })

  // Changes each time effect 6 makes a new main series: what hangs on it (price lines, marks, bands) is put on again
  const seriesToken = useMemo(
    () => ({}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      candles,
      chartType,
      resetKey,
      viewToken,
      appearance.axisPrice,
      appearance.axisDecimals,
      appearance.upColor,
      appearance.downColor,
      sessionClock,
      extendedHours
    ]
  )
  // 6. Data (volume + main series). Rebuilt when candles, chart type or symbol/timeframe change, from the bars on
  // screen: those that came Live since `candles` stay.
  useEffect(() => {
    const chart = chartRef.current
    const volume = volumeRef.current
    if (!chart || !volume) return
    const all = shownRef.current
    const bars = axisShownRef.current

    if (prevResetKeyRef.current !== resetKey || prevViewTokenRef.current !== viewToken) {
      pendingResetRef.current = true
      prevResetKeyRef.current = resetKey
      prevViewTokenRef.current = viewToken
      manualRangeRef.current = null // new symbol/timeframe: back to Auto
      lastAutoRangeRef.current = null
      setAutoOn(true)
    }

    // Ext switched on or off: the candles are not the same ones any more, go back to the current bar
    if (prevExtRef.current !== extendedHours) {
      prevExtRef.current = extendedHours
      pendingResetRef.current = true
      extWaitRef.current = candles
      extHomeRef.current = { old: candles, until: Date.now() + 4000 }
    }

    // A timeframe change on the same symbol: take the place that was on screen before (see below), then forget it
    const memo = viewMemoRef.current
    const keyBase = (k: string): string => k.slice(0, k.lastIndexOf('|'))
    const sameSymbolOtherTf =
      pendingResetRef.current &&
      candles.length > 0 &&
      memo !== null &&
      memo.key !== resetKey &&
      keyBase(memo.key) === keyBase(resetKey)
    // What the user was looking at (by TIME), read before the last series was taken off (cleanup below)
    const seen = pendingResetRef.current ? null : viewBeforeRef.current
    const savedRange = seen?.range ?? null
    const savedLogical = seen?.logical ?? null
    // Space right of the last bar, in bars (negative: the last bar is out of view)
    const savedGap = seen?.gap ?? 0

    volumeDivRef.current = volumeDivider(all.map((c) => c.volume))
    fillVolume(volume, bars, volumeDivRef.current)
    if (candles.length === 0) {
      // waiting for data (new symbol / timeframe, Ext switched): whatever arrives next starts from the default view, never from a stale range
      pendingResetRef.current = true
      return
    }

    const series = createMainSeries(chart, chartType, autoscaleProvider, all)
    fillMainSeries(series, chartType, all, barColorsRef.current)
    series.applyOptions({
      lastValueVisible: appearance.axisPrice,
      ...lastPriceLine(getAppearance())
    })
    // Market capitalisations run into the trillions: the axis and the price tag carry M / B / T instead of every digit
    if (all.some((c) => c.high >= BIG_FROM)) {
      series.applyOptions({
        priceFormat: {
          type: 'custom',
          formatter: (p: number) => axisBig(p) ?? formatPrice(p),
          minMove: 1
        }
      })
    } else {
      // Decimals of the axis: from the last price, or the fixed number of Settings > Appearance
      const digits = axisDigits(getAppearance(), all[all.length - 1].close)
      // From 100,000 whole numbers, from a million M / B / T (axisBig): the axis keeps its width
      const fixed = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
      })
      series.applyOptions({
        priceFormat: {
          type: 'custom',
          formatter: (p: number) => axisBig(p) ?? smallPrice(p, digits) ?? fixed.format(p),
          minMove: Math.pow(10, -digits)
        }
      })
    }
    mainSeriesRef.current = series
    // DOM overlays that follow the last price (countdown, session tag) move on each redraw of the chart
    series.attachPrimitive(new PaintHookPrimitive(priceTags.onPaint))
    // Pre-market, after-hours and overnight bars: a light blue band behind them (shared/usMarket.ts)
    if (sessionClock && timeBased) {
      const shade = new SessionShadePrimitive()
      series.attachPrimitive(shade)
      shade.setRanges(extendedRanges(all, sessionClock))
      shadeRef.current = shade
    }

    const timeScale = chart.timeScale()
    if (keptRef.current && keptRef.current.view.series !== resetKey) keptRef.current = null
    const kept = keptRef.current
    if (kept) {
      const { width, gap, end, shift, start, price } = kept.view
      const covered = bars[0].time <= start
      if (!covered) needMoreRef.current(start)
      timeScale.setVisibleLogicalRange(
        gap === null
          ? rangeEndingAt(bars, end, width, shift)
          : { from: bars.length - 1 + gap - width, to: bars.length - 1 + gap }
      )
      manualRangeRef.current = price
      setAutoOn(price === null)
      extHomeRef.current = null
      if (kept.until === 0) kept.until = Date.now() + KEPT_HOLD_MS
      else if (covered && Date.now() > kept.until) keptRef.current = null
    } else if (savedRange && savedGap > 0) {
      // Same series, the last bar on screen: the space on its right has no date, a range of dates would lose it
      timeScale.scrollToPosition(savedGap, false)
    } else if (savedRange && savedLogical && seen && !(timeBased && isTimeBased(seen.type))) {
      // Bricks: the same dates can hold two of them or a thousand candles, so only the date on the right is kept, at the
      // same zoom (the default one when the type changed)
      holdDate(
        bars,
        savedRange,
        savedLogical,
        seen.type === chartType ? undefined : INITIAL_VISIBLE_BARS
      )
    } else if (savedRange) {
      // Same symbol/timeframe (older candles added, or chart type changed): keep the view
      try {
        timeScale.setVisibleRange(savedRange)
      } catch {
        timeScale.fitContent()
      }
    } else if (sameSymbolOtherTf && memo) {
      // Same place in time as on the previous timeframe: the current bar if it was on screen (the view then ends
      // on the new current bar), else the date that was at about 3/4 of the width. The number of bars follows the
      // time span that was shown, kept between 60 and 400 so that the bars are neither huge nor tiny.
      const n = bars.length
      const step = timeframeSeconds(timeframe)
      const wide = timeBased
        ? Math.max(60, Math.min(400, Math.round((memo.to - memo.from) / step)))
        : INITIAL_VISIBLE_BARS // bricks have no duration
      const lastWasShown = memo.lastBar >= memo.from && memo.lastBar <= memo.to
      if (lastWasShown) {
        timeScale.setVisibleLogicalRange(homeRange(n, wide))
      } else {
        const anchor = memo.from + 0.75 * (memo.to - memo.from)
        let idx = n - 1
        while (idx > 0 && bars[idx].time > anchor) idx--
        let from = idx - 0.75 * wide
        let to = idx + 0.25 * wide
        const right = homeRange(n, wide).to
        if (to > right) {
          from -= to - right
          to = right
        }
        timeScale.setVisibleLogicalRange({ from, to })
      }
    } else {
      // Another symbol (watchlist, search, tab) or a first load: the Home view, price axis back to Auto
      timeScale.setVisibleLogicalRange(homeRange(bars.length))
      if (manualRangeRef.current) {
        manualRangeRef.current = null
        setAutoOn(true)
      }
    }
    // Bar replay: a bar played or taken back moves the view by as many bars, so the newest bar stays where it was on
    // screen (no snapping to the right edge); with the newest bar out of view the view does not move
    const lastBar = bars.at(-1)?.time ?? 0
    const prevLast = prevLastRef.current
    replayViewRef.current = null
    if (followRef.current && savedLogical && prevLast && lastBar !== prevLast.time) {
      const delta = bars.length - prevLast.count
      const inView =
        prevLast.count - 1 >= savedLogical.from && prevLast.count - 1 <= savedLogical.to
      replayViewRef.current =
        inView && (Math.abs(delta) < 50 || !timeBased) // bricks: their size, so their number, follows the last bars
          ? { from: savedLogical.from + delta, to: savedLogical.to + delta }
          : timeBased
            ? savedLogical
            : null // placed by date above
    } else if (followRef.current && !savedLogical) replayViewRef.current = homeRange(bars.length)
    if (replayViewRef.current) timeScale.setVisibleLogicalRange(replayViewRef.current)
    prevLastRef.current = { time: lastBar, count: bars.length }
    // After an Ext switch the new candles may arrive later: keep the reset pending until they do
    if (extWaitRef.current && extWaitRef.current === candles) pendingResetRef.current = true
    else {
      extWaitRef.current = null
      pendingResetRef.current = false
    }
    // Ext switched: every new set of candles of the next seconds (cache first, then network) ends on the Home view
    const extHome = extHomeRef.current
    if (extHome && extHome.old !== candles) {
      if (Date.now() < extHome.until)
        window.requestAnimationFrame(() => navRef.current('nav:reset'))
      else extHomeRef.current = null
    }

    return () => {
      mainSeriesRef.current = null
      shadeRef.current = null
      if (!chartRef.current) return
      // Read now: without this series, a chart that shows no volume has no bar left, and no visible range
      const ts = chart.timeScale()
      viewBeforeRef.current = {
        range: ts.getVisibleRange(),
        logical: ts.getVisibleLogicalRange(),
        gap: ts.scrollPosition(),
        type: chartType
      }
      chart.removeSeries(series)
    }
    // timeframe is left out on purpose: a new timeframe always brings new candles, and a run with the old candles and the
    // new timeframe would anchor the view on the wrong bar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seriesToken, autoscaleProvider, holdDate])

  // 6b. Borders, wicks and hollow candles (Settings > Appearance), applied to the series in place: a new series reads
  // them when it is created (candleOptions)
  const { candleBorders, borderUpColor, borderDownColor, hollow, hollowDown } = appearance
  const { wicks, wickUpColor, wickDownColor } = appearance
  useEffect(() => {
    const series = mainSeriesRef.current
    if (!series || (chartType !== 'candles' && chartType !== 'heikin')) return
    restyleCandles(series, chartType, shownRef.current, barColorsRef.current)
  }, [
    candleBorders,
    borderUpColor,
    borderDownColor,
    hollow,
    hollowDown,
    wicks,
    wickUpColor,
    wickDownColor,
    chartType
  ])

  // 6c. Line at the last price, in place too (a new series takes it in effect 6)
  const { priceLine, priceLineStyle, priceLineWidth } = appearance
  useEffect(() => {
    mainSeriesRef.current?.applyOptions(lastPriceLine(getAppearance()))
  }, [priceLine, priceLineStyle, priceLineWidth])

  // 6d. Colours of the volume bars, on the bars already there
  const { volUpColor, volDownColor, byPrevClose } = appearance
  useEffect(() => {
    if (volumeRef.current && shownRef.current.length > 0)
      fillVolume(volumeRef.current, axisShownRef.current, volumeDivRef.current)
  }, [volUpColor, volDownColor, byPrevClose])

  // 6e. Bars coloured from the previous close carry their own colours: written again when the look changes
  const prevCloseRef = useRef(byPrevClose)
  useEffect(() => {
    const series = mainSeriesRef.current
    const was = prevCloseRef.current
    prevCloseRef.current = byPrevClose
    if (!series || (!byPrevClose && !was) || !canColorByPrevClose(chartTypeRef.current)) return
    if (shownRef.current.length > 0)
      fillMainSeries(series, chartTypeRef.current, shownRef.current, barColorsRef.current)
  }, [
    byPrevClose,
    candleBorders,
    borderUpColor,
    borderDownColor,
    hollow,
    hollowDown,
    wickUpColor,
    wickDownColor
  ])

  // 7. High and low of the bars on screen (after the series: it is rebuilt on every data change), written on the price axis
  useEffect(() => {
    const chart = chartRef.current
    const series = mainSeriesRef.current
    const bars = axisShownRef.current
    if (!chart || !series || !appearance.axisHighLow || bars.length === 0) return
    const c = CHART_COLORS[theme]
    const common = {
      color: c.border,
      lineWidth: 1 as const,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: true,
      lineVisible: true
    }
    const hiLine = series.createPriceLine({
      ...common,
      price: bars[bars.length - 1].high,
      title: 'H'
    })
    const loLine = series.createPriceLine({
      ...common,
      price: bars[bars.length - 1].low,
      title: 'L'
    })
    // "On screen" means both axes: the bars inside the visible dates, and only the values that fit between the
    // top and the bottom of the price scale — a candle sticking out of a zoomed view would put the label where
    // nobody can see it.
    const update = (): void => {
      const bars = axisShownRef.current // Live included
      const range = chart.timeScale().getVisibleLogicalRange()
      const from = Math.max(0, Math.floor(range?.from ?? 0))
      const to = Math.min(bars.length, Math.ceil(range?.to ?? bars.length) + 1)
      // Read as prices at the two edges: the range of the scale itself is in percent on a Percent scale
      const height = series.getPane().getHeight()
      const a = height > 0 ? series.coordinateToPrice(0) : null
      const b = height > 0 ? series.coordinateToPrice(height) : null
      const top = a !== null && b !== null ? Math.max(a, b) : Infinity
      const bottom = a !== null && b !== null ? Math.min(a, b) : -Infinity
      let hi = -Infinity
      let lo = Infinity
      for (let i = from; i < to; i++) {
        const h = bars[i].high
        const l = bars[i].low
        if (h <= top && h > hi) hi = h
        if (l >= bottom && l < lo) lo = l
      }
      // Nothing fits entirely: fall back to the edges of what is shown, which is still the highest and the
      // lowest price on screen.
      if (hi === -Infinity) hi = Number.isFinite(top) ? top : bars[to - 1].high
      if (lo === Infinity) lo = Number.isFinite(bottom) ? bottom : bars[to - 1].low
      // applyOptions redraws the whole chart: only when a value moved (the timer runs every 700 ms)
      if (hiLine.options().price !== hi) hiLine.applyOptions({ price: hi })
      if (loLine.options().price !== lo) loLine.applyOptions({ price: lo })
    }
    update()
    const scale = chart.timeScale()
    // One frame later: the price scale fits itself to the new dates after this event
    let frame = 0
    const later = (): void => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    scale.subscribeVisibleLogicalRangeChange(later)
    // A vertical zoom does not raise an event: a slow timer keeps the two labels in step with the price scale
    const timer = window.setInterval(update, performanceMode ? 700 * UPKEEP_SLOWER : 700)
    return () => {
      window.clearInterval(timer)
      cancelAnimationFrame(frame)
      scale.unsubscribeVisibleLogicalRangeChange(later)
      try {
        series.removePriceLine(hiLine)
        series.removePriceLine(loLine)
      } catch {
        /* the series is already gone */
      }
    }
  }, [appearance.axisHighLow, performanceMode, theme, seriesToken])

  // 7b. Vertical line where each daily candle of this market starts
  const dayLines = appearance.daySeparators && isIntraday(timeframe)
  useEffect(() => {
    const series = mainSeriesRef.current
    if (!series || !dayLines) return
    const prim = new DaySeparatorsPrimitive(axisShownRef, dayOf, CHART_COLORS[theme].text)
    series.attachPrimitive(prim)
    return () => {
      try {
        series.detachPrimitive(prim)
      } catch {
        /* the series is already gone */
      }
    }
  }, [dayLines, dayOf, theme, seriesToken])

  // 7a. Pre-market / after-hours price as an extra axis label (the bars stop at the regular close when the
  // extended session is not drawn, or on a daily chart): next to the close label, never instead of it
  useEffect(() => {
    const series = mainSeriesRef.current
    if (!series || !extQuote || candles.length === 0) return
    const line = series.createPriceLine({
      price: extQuote.price,
      color: '#6b8cff',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      lineVisible: false,
      axisLabelVisible: true,
      title: extQuote.state === 'pre' ? 'Pre' : 'Post'
    })
    return () => {
      try {
        series.removePriceLine(line)
      } catch {
        /* the series is already gone */
      }
    }
  }, [extQuote, candles.length, seriesToken])

  // 7b. Net GEX heatmap: bands by strike, call / put walls and zero gamma (lib/GexPrimitive.ts)
  const gexPrimRef = useRef<GexPrimitive | null>(null)
  const gexOn = gex !== null
  useEffect(() => {
    const series = mainSeriesRef.current
    if (!series || !gexOn) return
    const prim = new GexPrimitive()
    series.attachPrimitive(prim)
    gexPrimRef.current = prim
    return () => {
      gexPrimRef.current = null
      try {
        series.detachPrimitive(prim)
      } catch {
        /* the series is already gone */
      }
    }
  }, [gexOn, seriesToken])
  useEffect(() => {
    gexPrimRef.current?.setData(gex)
  }, [gex, seriesToken])

  // Live mode: applies fresh candles to the series; `shown` = candles + live changes (for the legend)
  // Bricks are all drawn again at each change, and their number follows their size: scrolled back, the view stays on its
  // date
  const keepPlace = useCallback(
    (redraw: () => Candle[]): void => {
      const ts = chartRef.current?.timeScale()
      const range = ts?.getVisibleRange()
      const logical = ts?.getVisibleLogicalRange()
      const away = ts !== undefined && ts.scrollPosition() < 0
      const drawn = redraw()
      if (range && logical && away) holdDate(drawn, range, logical)
    },
    [holdDate]
  )
  const shown = useLiveUpdate(
    liveUpdate,
    candles,
    chartType,
    mainSeriesRef,
    volumeRef,
    draggingRef,
    volumeDivRef,
    barColorsRef,
    keepPlace
  )
  shownRef.current = shown
  const axisShown = useMemo(
    () => (shown === candles ? bars : axisBars(chartType, shown)),
    [shown, candles, bars, chartType]
  )
  axisShownRef.current = axisShown
  const compareLines = useCompareLines(chartRef, compares, axisShown, seriesToken)
  useBacktestLines(
    chartRef,
    timeBased && backtest?.valueView === 'shown' ? backtest.value : null,
    axisShown,
    logScale,
    seriesToken,
    { manualRangeRef, leftAutoRangeRef }
  )

  // The bands of a new bar outside the session
  const barCount = shown.length
  useEffect(() => {
    if (sessionClock) shadeRef.current?.setRanges(extendedRanges(shownRef.current, sessionClock))
  }, [barCount, sessionClock])

  // 7c. Line at the close of the day before
  const { prevClose, prevCloseStyle, prevCloseWidth, prevCloseColor } = appearance
  const dayBefore = useMemo(
    () => (prevClose ? previousClose(shown, timeframe, sessionClock, dayOf) : null),
    [prevClose, shown, timeframe, sessionClock, dayOf]
  )
  useEffect(() => {
    const series = mainSeriesRef.current
    if (!series || dayBefore === null) return
    const line = series.createPriceLine({
      price: dayBefore,
      color: prevCloseColor || PREV_CLOSE_COLOR,
      lineStyle: prevCloseStyle,
      lineWidth: prevCloseWidth,
      axisLabelVisible: true,
      title: 'Prev'
    })
    return () => {
      try {
        series.removePriceLine(line)
      } catch {
        /* the series is already gone */
      }
    }
  }, [dayBefore, prevCloseStyle, prevCloseWidth, prevCloseColor, seriesToken])

  // Delay badge of the legend, refreshed every half minute (the bar gets older on its own)
  const [delayTick, setDelayTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setDelayTick((n) => n + 1), 30_000)
    return () => window.clearInterval(id)
  }, [])
  const delay = useMemo(
    () =>
      chartDelay(
        sourceId,
        shown[shown.length - 1]?.time,
        timeframe,
        Date.now(),
        announcedDelay,
        marketOpen
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sourceId, shown, timeframe, delayTick, announcedDelay, marketOpen]
  )

  // 8. Entries and exits of a backtest, orders of paper trading, trades of the Patterns backtest. Each mark is snapped to
  // the last bar at or before it: an event between two bars belongs to the bar it happened during, and a backtest exit
  // lands on the bar that closed the trade. Put on again with a new bar, not at each price.
  const lastTime = axisShown.at(-1)?.time
  const axisCount = axisShown.length
  useEffect(() => {
    const chart = chartRef.current
    const series = mainSeriesRef.current
    const bars = axisShownRef.current
    const own = (trades ?? []).filter((tr) => !tr.paper)
    if (!chart || !series || own.length === 0) return
    const markers = own
      .flatMap((tr): SeriesMarker<UTCTimestamp>[] => {
        const bar = bars[indexAtOrBefore(bars, tr.time)]
        if (!bar) return []
        const long = tr.dir === 'long'
        const entry = tr.kind === 'entry'
        return [
          {
            time: bar.time as UTCTimestamp,
            position: long === entry ? 'belowBar' : 'aboveBar',
            shape: entry ? (long ? 'arrowUp' : 'arrowDown') : 'square',
            color: long ? MARKET_COLORS.up : MARKET_COLORS.down,
            text: tr.text
          }
        ]
      })
      .sort((a, b) => a.time - b.time)
    const api = createSeriesMarkers(series, markers)
    // The library keeps the position of a mark, not its time: from candles to bricks the time scale loses the bars of the
    // indicators a moment later, and every mark stayed far to the right of its brick until the next price
    const lastMark = markers.at(-1)?.time
    const place = (): number | null =>
      lastMark === undefined ? null : chart.timeScale().timeToIndex(lastMark, true)
    let placed = place()
    const hook = new PaintHookPrimitive(() => {
      const now = place()
      if (now === placed) return
      placed = now
      api.setMarkers(markers)
    })
    series.attachPrimitive(hook)
    return () => {
      try {
        series.detachPrimitive(hook)
        api.detach()
      } catch {
        /* the series is already gone */
      }
    }
  }, [trades, axisCount, lastTime, seriesToken])

  // 8a. Paper trading orders: arrow + two-line label ("B 1000$" / "@52,561.01"), hidden with the legend eye
  useEffect(() => {
    const series = mainSeriesRef.current
    const bars = axisShownRef.current
    const items = (trades ?? []).flatMap((tr): PaperMarkItem[] => {
      const bar = tr.paper ? bars[indexAtOrBefore(bars, tr.time)] : undefined
      return bar && tr.paper
        ? [
            {
              time: bar.time,
              low: bar.low,
              high: bar.high,
              side: tr.paper,
              lines: tr.text.split('\n')
            }
          ]
        : []
    })
    if (!series || items.length === 0 || paperHidden) return
    const prim = new PaperMarksPrimitive()
    series.attachPrimitive(prim)
    prim.setItems(items, { up: MARKET_COLORS.up, down: MARKET_COLORS.down })
    return () => {
      try {
        series.detachPrimitive(prim)
      } catch {
        /* the series is already gone */
      }
    }
  }, [trades, axisCount, lastTime, paperHidden, seriesToken])

  // 8a'. Trades of the Patterns backtest
  useEffect(
    () =>
      attachPatternTrades(mainSeriesRef.current, shownRef.current, patternTrades, {
        up: MARKET_COLORS.up,
        down: MARKET_COLORS.down
      }),
    [patternTrades, axisCount, lastTime, seriesToken]
  )

  // 8b. Dividends (D), splits (S) and results (E) on one line just above the volume (lib/chartEvents.ts), the
  // kinds ticked in Settings > Appearance > Event labels (the dividend card still counts every payment)
  const { evDividends, evSplits, evEarnings } = appearance
  const shownEvents = useMemo(() => {
    const on = { dividend: evDividends, split: evSplits, earnings: evEarnings }
    return events?.filter((e) => on[e.kind])
  }, [events, evDividends, evSplits, evEarnings])
  const eventMarks = useEventMarks(chartRef, bars, shownEvents, resetKey)

  // 8c. Economic calendar (C): one mark per bar, above the D / S / E line (lib/calendarMarks.ts)
  const calMarks = useCalendarMarks(
    chartRef,
    bars,
    timeBased ? calendar : undefined, // placed by the length of a bar: a brick has none
    timeframeSeconds(timeframe)
  )

  // The Auto / Log buttons follow the bottom of the price pane (indicator panes come, go and can be resized)
  useEffect(() => {
    const chart = chartRef.current
    const el = containerRef.current
    if (!chart || !el) return
    const observed = new Set<Element>()
    // A chart that becomes much narrower (a grid opens around it) keeps its bar width: the space right of the last bar,
    // made for the wide chart, can then fill most of it. Back to the Home view in that case.
    const goHome = (until: number): void => {
      navRef.current('nav:reset')
      if (widthRef.current >= until) return
      // the library sets the width of the bars on its next frame
      window.requestAnimationFrame(() => {
        if (chartRef.current === chart)
          refitRef.current = { bar: chart.timeScale().options().barSpacing, until }
      })
    }
    const refit = (before: number): void => {
      const scale = chart.timeScale()
      const range = scale.getVisibleLogicalRange()
      if (!range || replayViewRef.current) return
      const gap = scale.scrollPosition()
      if (gap <= (range.to - range.from) * MAX_GAP_AFTER_SHRINK) return
      goHome(before)
    }
    // Wide again and the zoom untouched since: Home again, or the thin bars of the narrow chart stay (1500 on screen)
    const widen = (): void => {
      const narrow = refitRef.current
      refitRef.current = null
      if (!narrow || chartRef.current !== chart) return
      if (Math.abs(chart.timeScale().options().barSpacing - narrow.bar) < 0.01) goHome(narrow.until)
    }
    const update = (): void => {
      const width = el.clientWidth
      const before = widthRef.current
      if (width > 0 && width < before * 0.7) window.requestAnimationFrame(() => refit(before))
      else if (width > before && refitRef.current) window.requestAnimationFrame(widen)
      if (width > 0) widthRef.current = width
      const panes = chart.panes()
      const h = panes[0]?.getHeight()
      setSmallSize(el.clientWidth < SMALL_WIDTH || el.clientHeight < SMALL_HEIGHT)
      setPaneBottom(panes.length > 1 && h !== undefined ? h : null) // no indicator pane: the zone stays in the bottom corner
      followAxis(chart.priceScale('right').width())
      // Top of each pane (legend of the indicators that have their own pane); every pane is observed (separators can be dragged)
      const top = el.getBoundingClientRect().top
      const tops = panes.map((p) => {
        const pe = p.getHTMLElement()
        if (pe && !observed.has(pe)) {
          observed.add(pe)
          observer.observe(pe)
        }
        return pe ? Math.round(pe.getBoundingClientRect().top - top) : 0
      })
      // the panes that are gone: kept here, they would stay in memory with their canvases
      for (const pe of observed) {
        if (pe.isConnected) continue
        observed.delete(pe)
        observer.unobserve(pe)
      }
      setPaneTops((prev) => (JSON.stringify(prev) === JSON.stringify(tops) ? prev : tops))
      const heights = panes.map((p) => p.getHeight())
      setPaneHeights((prev) => (JSON.stringify(prev) === JSON.stringify(heights) ? prev : heights))
    }
    // a resize can still be reported after the chart is gone (unmount, grid change): ignore it then
    const safeUpdate = (): void => {
      try {
        update()
      } catch {
        /* the chart is already gone */
      }
    }
    const observer = new ResizeObserver(safeUpdate)
    observer.observe(el)
    safeUpdate()
    return () => observer.disconnect()
  }, [indicators.active.length, followAxis])

  // The axis grows and shrinks with the length of its labels (no resize event for that): the strips and the countdown follow it
  useEffect(() => {
    const id = window.setInterval(
      () => {
        const chart = chartRef.current
        if (!chart) return
        try {
          followAxis(chart.priceScale('right').width())
        } catch {
          /* the chart is already gone */
        }
      },
      performanceMode ? 300 * UPKEEP_SLOWER : 300
    )
    return () => window.clearInterval(id)
  }, [performanceMode, followAxis])

  // Auto / Manual of each indicator pane (dragging or zooming its axis switches to Manual, double-click back to Auto)
  useEffect(() => {
    if (indicators.active.length === 0) return
    const read = (): void => {
      const chart = chartRef.current
      if (!chart) return
      const flags = chart.panes().map((_, i) => {
        try {
          return chart.priceScale('right', i).options().autoScale
        } catch {
          return true
        }
      })
      setPaneAuto((prev) => (JSON.stringify(prev) === JSON.stringify(flags) ? prev : flags))
    }
    read()
    const id = window.setInterval(read, performanceMode ? 250 * UPKEEP_SLOWER : 250)
    return () => window.clearInterval(id)
  }, [indicators.active.length, performanceMode])

  // Auto button: freeze the current view (Manual), or go back to Auto
  const toggleAuto = (): void => {
    if (manualRangeRef.current) {
      setManualRange(null)
      return
    }
    const frozen = lastAutoRangeRef.current
    if (frozen) setManualRange({ ...frozen })
  }

  const orderTargetRef = useRef(orderTarget)
  orderTargetRef.current = orderTarget
  const [orderMenu, setOrderMenu] = useState<{
    x: number
    y: number
    price: number | null
    block: SettingsBlock
  } | null>(null)
  const dayBeforeRef = useRef(dayBefore)
  dayBeforeRef.current = dayBefore

  // Settings of what is under this point of the plot: a candle or a volume bar, a horizontal line, else the background
  const blockAt = useCallback((x: number, y: number): SettingsBlock => {
    const series = mainSeriesRef.current
    const logical = chartRef.current?.timeScale().coordinateToLogical(x)
    const cs = axisShownRef.current
    if (!series || cs.length === 0) return 'background'
    const near = (price: number | null): boolean => {
      const at = price === null ? null : series.priceToCoordinate(price)
      return at !== null && Math.abs(at - y) <= CLICK_SLACK
    }
    const c = logical === null || logical === undefined ? undefined : cs[Math.round(logical)]
    if (c && CANDLE_TYPES.has(chartTypeRef.current)) {
      const ends = [series.priceToCoordinate(c.high), series.priceToCoordinate(c.low)]
      const [a, b] = [Math.min(...ends.map(Number)), Math.max(...ends.map(Number))]
      if (y >= a - CLICK_SLACK && y <= b + CLICK_SLACK) return 'candles'
    }
    const vol = volumeRef.current
    const barTop =
      c && c.volume > 0 && vol?.options().visible
        ? vol.priceToCoordinate(c.volume / volumeDivRef.current)
        : null
    if (barTop !== null && barTop !== undefined && y >= barTop) return 'candles'
    const lines = getAppearance()
    if (lines.priceLine && near(cs[cs.length - 1].close)) return 'lines'
    if (lines.prevClose && near(dayBeforeRef.current)) return 'lines'
    return 'background'
  }, [])

  // Right-click on a price axis (the price pane's or an indicator pane's): menu of the axis settings
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onContext = (e: MouseEvent): void => {
      const chart = chartRef.current
      if (!chart) return
      const rect = el.getBoundingClientRect()
      const axisW = chart.priceScale('right').width()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      // The legend lets the mouse through, so that the chart can be dragged from there: its settings all the same
      const over = e.defaultPrevented
        ? []
        : settingsAt(el.parentElement ?? el, e.clientX, e.clientY)
      const onTimeAxis = y > rect.height - chart.timeScale().height()
      if (over.length > 0 || (onTimeAxis && !e.defaultPrevented)) {
        e.preventDefault()
        openSettingsMenu({
          x: e.clientX,
          y: e.clientY,
          blocks: over.length > 0 ? over : ['axis', 'region']
        })
        return
      }
      if (axisW <= 0 || x < rect.width - axisW || onTimeAxis) {
        // Plot area (not a drawing: that menu already took the event): alert at the price clicked, Home, and buy /
        // sell in a paper portfolio. Below the price pane (indicators) there is no price to give an alert.
        const series = mainSeriesRef.current
        if (e.defaultPrevented || !series || x > rect.width - axisW || onTimeAxis) return
        const inPrice = y < (chart.panes()[0]?.getHeight() ?? 0)
        const raw = inPrice ? series.coordinateToPrice(y) : null
        e.preventDefault()
        setOrderMenu({
          x,
          y,
          price: raw !== null && raw > 0 ? raw : null,
          block: inPrice ? blockAt(x, y) : 'background'
        })
        return
      }
      setOrderMenu(null)
      e.preventDefault()
      // Which pane is under the pointer? 0 = the price pane
      let pane = 0
      const panes = chart.panes()
      for (let i = 1; i < panes.length; i++) {
        const r = panes[i].getHTMLElement()?.getBoundingClientRect()
        if (r && e.clientY >= r.top && e.clientY < r.bottom) pane = i
      }
      const auto = pane > 0 ? chart.priceScale('right', pane).options().autoScale : true
      setAxisMenu({
        x: Math.max(0, x - 190),
        y,
        pane: pane > 0 ? pane : null,
        auto,
        top: e.clientY,
        right: window.innerWidth - rect.right
      })
    }
    const close = (): void => setAxisMenu(null)
    el.addEventListener('contextmenu', onContext)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => {
      el.removeEventListener('contextmenu', onContext)
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
    }
  }, [blockAt])

  // Drawings: drawn by a primitive on the main series; created / moved / deleted with the mouse
  const [drawMenu, setDrawMenu] = useState<{ id: string; x: number; y: number } | null>(null) // right-click on a drawing
  // The indicator panes (given by useIndicators after each rebuild of its series): drawings can be made there too
  const [drawPanes, setDrawPanes] = useState<IndicatorPane[]>([])
  const drawnRef = useRef(drawPanes) // the same, known at once
  const takePanes = useCallback((panes: IndicatorPane[]): void => {
    drawnRef.current = panes
    setDrawPanes(panes)
  }, [])
  useDrawingTools({
    containerRef,
    chartRef,
    mainSeriesRef,
    candles: axisShown,
    drawings,
    axis: { timeframe, log: logScale },
    panes: drawPanes,
    onContext: setDrawMenu,
    crosshairRef,
    picking: onPickTime !== undefined
  })

  // Object tree double-click: center the chart on that drawing (zoom out only if it does not fit)
  const focusRef = useRef({ list: drawings.list, shown: axisShown, logScale })
  useEffect(() => {
    focusRef.current = { list: drawings.list, shown: axisShown, logScale }
  })
  useEffect(() => {
    const req = drawings.focusReq
    const chart = chartRef.current
    const { list, shown: bars, logScale: log } = focusRef.current
    const d = req ? list.find((x) => x.id === req.id) : undefined
    if (!d || !chart || bars.length === 0) return
    const anchor = KINDS[d.kind].anchor // 'x' = only times matter, 'y' = only prices
    const ts = chart.timeScale()
    let from = ts.getVisibleLogicalRange()?.from ?? 0
    let to = ts.getVisibleLogicalRange()?.to ?? bars.length
    if (anchor !== 'y') {
      const ls = d.points
        .map((p) => timeToLogical(bars, p.time))
        .filter((l): l is number => l !== null)
      if (ls.length > 0) {
        const lo = Math.min(...ls)
        const hi = Math.max(...ls)
        const width = Math.max(to - from, (hi - lo) * 1.4 + 4)
        from = (lo + hi) / 2 - width / 2
        to = (lo + hi) / 2 + width / 2
        ts.setVisibleLogicalRange({ from, to })
      }
    }
    if (anchor !== 'x' && !d.pane) {
      const prices = d.points.map((p) => p.price)
      const pmin = Math.min(...prices)
      const pmax = Math.max(...prices)
      let lo = Infinity
      let hi = -Infinity
      for (
        let i = Math.max(0, Math.floor(from));
        i <= Math.min(bars.length - 1, Math.ceil(to));
        i++
      ) {
        lo = Math.min(lo, bars[i].low)
        hi = Math.max(hi, bars[i].high)
      }
      if (!Number.isFinite(lo)) {
        lo = pmin
        hi = pmax
      }
      const span = hi - lo || Math.abs(hi) * 0.01
      const covered = pmin >= lo - span * 0.05 && pmax <= hi + span * 0.05
      if (!covered || manualRangeRef.current) {
        // Fit the candles of the new view and the drawing, with some air
        const a = Math.min(lo, pmin)
        const b = Math.max(hi, pmax)
        const pad = (b - a) * 0.1 || Math.abs(b) * 0.01
        setManualRange({ min: log && a - pad <= 0 ? a * 0.9 : a - pad, max: b + pad })
      }
    }
  }, [drawings.focusReq, setManualRange])

  // A date asked by a panel: its bar at the center, at the same zoom. A price range set by hand that hides it is dropped
  useEffect(() => {
    const ts = chartRef.current?.timeScale()
    const { shown: bars } = focusRef.current
    if (focusTime === null || !ts || bars.length === 0) return
    const i = Math.max(0, indexAtOrBefore(bars, focusTime))
    const range = ts.getVisibleLogicalRange()
    const half = (range ? range.to - range.from : 120) / 2
    ts.setVisibleLogicalRange({ from: i - half, to: i + half })
    const own = manualRangeRef.current
    if (own && (bars[i].low < own.min || bars[i].high > own.max)) setManualRange(null)
  }, [focusTime, setManualRange])

  // Pine indicators: computed in the main process, drawn as extra series / panes
  const {
    legend: indicatorLegend,
    barColors,
    hideOnPrice,
    keepHeights
  } = useIndicators(
    chartRef,
    shown,
    resetKey,
    timeframe,
    indicators,
    overlayAutoscale,
    followLast ? shown.length : null,
    orderTarget,
    logScale,
    CHART_COLORS[theme].background,
    takePanes
  )
  // Alerts with a known level: dotted lines (after the series of this render were built)
  useAlertLines(chartRef, mainSeriesRef, alertLevels, rawPrices, indicatorLegend, indicators)
  // barcolor(): the candles are drawn again with the indicators' colors when those change (the series built or
  // updated later reads them from the ref)
  barColorsRef.current = barColors.colors
  const paintedRef = useRef(0)
  useEffect(() => {
    const series = mainSeriesRef.current
    if (!series || paintedRef.current === barColors.sig) return
    paintedRef.current = barColors.sig
    if (shownRef.current.length > 0)
      fillMainSeries(series, chartType, shownRef.current, barColorsRef.current)
  }, [barColors.sig, chartType])

  // Image of the chart (camera button of the top bar): the active chart draws it (lib/chartCapture.ts)
  const captureRef = useRef<(options: CaptureOptions) => ChartImage | null>(() => null)
  useEffect(() => {
    captureRef.current = (options) => {
      const chart = chartRef.current
      const series = mainSeriesRef.current
      const root = containerRef.current?.parentElement
      if (!chart || !series || !root || shown.length === 0) return null
      const last = shown[shown.length - 1].close
      // with the indicators go the colours they give to the bars
      const hideIndicators = (): (() => void) => {
        const show = hideOnPrice()
        const colors = barColorsRef.current
        if (!colors) return show
        fillMainSeries(series, chartType, shown, null)
        return () => {
          fillMainSeries(series, chartType, shown, colors)
          show()
        }
      }
      return {
        canvas: drawChartImage({
          chart,
          root,
          options,
          theme,
          title,
          titleInLegend: appearance.stTitle,
          enlarged: maxInd,
          hideIndicators,
          priceY: () => series.priceToCoordinate(last)
        }),
        name: `${orderTarget?.symbol ?? title}_${timeframe}`
      }
    }
  })
  useEffect(
    () =>
      actionsActive
        ? registerCapturer(async (o) => {
            if (chartRef.current) await settleLayout(chartRef.current, followAxis)
            return captureRef.current(o)
          })
        : undefined,
    [actionsActive, followAxis]
  )

  // 2c. Maximised indicator pane: it takes the height, the others keep a strip. The stretch factors seen before are
  // put back when it is restored, or when the panes change (an indicator added or removed, another symbol).
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const panes = chart.panes()
    const drawnAt = drawnRef.current
    const restore = (): void => {
      try {
        panes.forEach((p, i) => {
          // The indicators were drawn again since: their panes have their own heights back already, beside a price pane
          // of 1 (useIndicators)
          const redrawn = drawnRef.current !== drawnAt && drawnRef.current.length > 0
          if (i > 0 && redrawn) return
          const was = redrawn ? 1 : stretchRef.current.get(i)
          if (was !== undefined) p.setStretchFactor(was)
        })
      } catch {
        /* the chart is already gone */
      }
      stretchRef.current.clear()
    }
    const focusOk = focusPane !== null && focusPane > 0 && focusPane < panes.length
    if (focusPane !== null && !focusOk) putFocusPane(null)
    if ((maxPane === null || maxPane >= panes.length) && (maxPane !== null || !focusOk)) {
      restore()
      if (maxPane !== null) putMaxPane(null)
      return
    }
    panes.forEach((p, i) => {
      if (!stretchRef.current.has(i)) stretchRef.current.set(i, p.getStretchFactor())
    })
    if (maxPane !== null) {
      panes.forEach((p, i) => p.setStretchFactor(i === maxPane ? 1e6 : 1e-6)) // the library keeps 2 px for each of the others
    } else {
      const saved = (i: number): number => stretchRef.current.get(i) ?? 1
      const total = panes.reduce((sum, _p, i) => (i > 0 ? sum + saved(i) : sum), 0)
      // times 1e6: useIndicators keeps the heights the user gave, and must not take these for one
      panes.forEach((p, i) =>
        p.setStretchFactor(i === 0 ? saved(0) * 1e6 : i === focusPane ? total * 1e6 : 1e-6)
      )
    }
    return restore
  }, [maxPane, focusPane, indicatorLegend.length, resetKey, drawPanes])

  // A double-click anywhere in an indicator pane enlarges it (or puts it back)
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const onDbl = (p: MouseEventParams): void => {
      if (touchRef.current.recent()) return // a double tap opens the right-click menu
      const i = p.paneIndex
      if (i === undefined || i < 1) return
      if (p.sourceEvent?.ctrlKey || p.sourceEvent?.metaKey) {
        setMaxPane(null)
        setFocusPane((f) => (f === i ? null : i))
      } else setMaxPane((m) => (m === i ? null : i))
    }
    chart.subscribeDblClick(onDbl)
    // The price pane: its pointer events belong to the drawing tools, so the library may not see the double-click;
    // the browser's own dblclick still comes. Only with the cursor and nothing selected (a double-click on a drawing
    // edits it), and only when there are indicator panes to push away.
    const el = containerRef.current
    const onNative = (e: MouseEvent): void => {
      if (!el) return
      const panes = chart.panes()
      if (panes.length < 2 || touchRef.current.recent() || !dblGuardRef.current()) return
      const rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      if (x > el.clientWidth - chart.priceScale('right').width() || y > panes[0].getHeight()) return
      setMaxPane((m) => (m === 0 ? null : 0))
    }
    el?.addEventListener('dblclick', onNative)
    return () => {
      el?.removeEventListener('dblclick', onNative)
      try {
        chart.unsubscribeDblClick(onDbl)
      } catch {
        /* the chart is already gone */
      }
    }
  }, [touchRef])
  const dblGuardRef = useRef<() => boolean>(() => true)
  useEffect(() => {
    dblGuardRef.current = () => drawings.tool === 'cursor' && drawings.selectedIds.length === 0
  })
  // Keyboard navigation: arrows move in time, up / down (or + / −) zoom around the right edge, Home goes back to
  // the last bars with the price axis in Auto
  const [paperMenu, setPaperMenu] = useState(false) // portfolio menu of the paper trading legend row
  const paperMenuRef = useRef<HTMLDivElement>(null)
  useDismiss(paperMenuRef, paperMenu, () => setPaperMenu(false))
  const navRef = useRef<(id: string) => void>(() => undefined)
  // "Jump to the latest bar" button: same as the Home key
  const prevRecenterRef = useRef(recenterToken)
  useEffect(() => {
    if (prevRecenterRef.current === recenterToken) return
    prevRecenterRef.current = recenterToken
    navRef.current('nav:reset')
  }, [recenterToken])
  // "Enlarge the chart" button: same as a double-click on the price pane, which a phone does not have
  const prevEnlargeRef = useRef(enlargeToken)
  useEffect(() => {
    if (prevEnlargeRef.current === enlargeToken) return
    prevEnlargeRef.current = enlargeToken
    setMaxPane(0)
  }, [enlargeToken])
  useEffect(() => {
    navRef.current = (id) => {
      const fast = id.endsWith('Fast')
      if (fast) id = id.slice(0, -4)
      keptRef.current = null
      const chart = chartRef.current
      if (!chart) return
      const ts = chart.timeScale()
      const range = ts.getVisibleLogicalRange()
      const n = axisShownRef.current.length
      if (!range || n === 0) return
      const width = range.to - range.from
      if (id === 'nav:left' || id === 'nav:right') {
        const step =
          Math.max(1, Math.round(width * (fast ? 0.5 : 0.1))) * (id === 'nav:left' ? -1 : 1)
        ts.setVisibleLogicalRange({ from: range.from + step, to: range.to + step })
      } else if (id === 'nav:zoomIn' || id === 'nav:zoomOut') {
        const next = Math.max(10, Math.min(n + 50, width * (id === 'nav:zoomIn' ? 0.8 : 1.25)))
        ts.setVisibleLogicalRange({ from: range.to - next, to: range.to })
      } else if (id === 'nav:reset') {
        // Home: the latest bars at the default zoom; the price scale stays as it is (Auto or the user's range)
        ts.setVisibleLogicalRange(homeRange(n))
      }
    }
  })

  // Keyboard (lib/actions.ts): Alt+Enter enlarges the indicator pane under the mouse (or the first one), Esc puts it back.
  // A chart without indicator pane goes full screen instead.
  const actionsRef = useRef(actionsActive)
  useEffect(() => {
    actionsRef.current = actionsActive
  })
  useEffect(
    () =>
      onAction((id) => {
        if (!actionsRef.current) return
        if (id === 'escape') {
          setMaxPane(null)
          setFocusPane(null)
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
        } else if (id.startsWith('nav:')) {
          navRef.current(id)
        } else if (id === 'enlarge') {
          const count = chartRef.current?.panes().length ?? 1
          if (count < 2) {
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
            else void document.documentElement.requestFullscreen().catch(() => undefined)
            return
          }
          const hovered = hoverPaneRef.current
          setMaxPane((m) =>
            m !== null ? null : hovered !== null && hovered > 0 && hovered < count ? hovered : 1
          )
        }
      }),
    []
  )

  // Volume: shown or hidden, with its moving average (SMA 20 by default)
  const volSettings = volumeApi.settings
  const volVisible = volSettings.visible && !volSettings.removed // removed = taken off the chart like any indicator
  useEffect(() => {
    volumeRef.current?.applyOptions({ visible: volVisible })
  }, [volVisible])

  // A series without volume (CRYPTOCAP indices, some calculated symbols): no moving average of nothing
  const hasVolume = useMemo(() => axisShown.some((c) => c.volume > 0), [axisShown])
  const maOn = volSettings.maOn && hasVolume
  const volumeMa = useMemo(() => {
    const out: (number | null)[] = []
    let sum = 0
    for (let i = 0; i < shown.length; i++) {
      sum += shown[i].volume
      if (i >= volSettings.maLength) sum -= shown[i - volSettings.maLength].volume
      out.push(i >= volSettings.maLength - 1 ? sum / volSettings.maLength : null)
    }
    return out
  }, [shown, volSettings.maLength])

  useEffect(() => {
    const chart = chartRef.current
    if (!chart || !maOn) return
    const line = chart.addSeries(LineSeries, {
      priceScaleId: '', // same scale as the volume bars
      color: volSettings.maColor,
      lineWidth: 1,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
      visible: volVisible
    })
    volumeMaRef.current = line
    return () => {
      volumeMaRef.current = null
      try {
        chart.removeSeries(line)
      } catch {
        /* the chart is already gone */
      }
    }
  }, [maOn, volSettings.maColor, volVisible])

  // A Live tick only moves the last point: patched instead of a setData of the whole history every second
  const volumeMaDrawn = useRef<{ series: unknown; rows: Row[] }>({ series: null, rows: [] })
  useEffect(() => {
    const line = volumeMaRef.current
    if (!line) return
    const rows: Row[] = shown.map((c, i) => {
      const v = volumeMa[i]
      return v === null
        ? { time: c.time as UTCTimestamp }
        : { time: c.time as UTCTimestamp, value: lwcSafe(v / volumeDivRef.current) }
    })
    const drawn = volumeMaDrawn.current
    if (drawn.series === line) patchSeries(line, drawn.rows, rows)
    else line.setData(rows)
    volumeMaDrawn.current = { series: line, rows }
  }, [shown, volumeMa, maOn, volSettings.maColor, volVisible])

  // The settings window closes when clicking anywhere else (its colour palette, drawn in a portal, is part of it)
  useEffect(() => {
    if (settingsWin === null) return
    const onDown = (e: PointerEvent): void => {
      if (!(e.target as HTMLElement | null)?.closest?.('.float-win, .legend-eye, [data-subpopup]'))
        setSettingsWin(null)
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [settingsWin])
  // What it was opened for may be gone (trash button of the legend, indicators cleared)
  const settingsWinAlive =
    settingsWin !== null &&
    (settingsWin.target === 'volume' ||
      (compares ?? []).some((c) => `cmp:${c.id}` === settingsWin.target) ||
      indicatorLegend.some((i) => i.uid === settingsWin.target))

  // ⚙ of an auto drawing in the top bar menu: the active chart opens its settings once it is on the legend
  const [autoAsk, setAutoAsk] = useState(0)
  useEffect(() => onAutoSettingsRequest(() => setAutoAsk((n) => n + 1)), [])
  useEffect(() => {
    const ask = peekAutoSettings()
    if (!ask || !actionsActive) return
    // the auto entry, or the same script added by hand (the auto one then stays off this chart)
    const item =
      indicatorLegend.find((i) => i.uid === autoUid(ask.scriptId)) ??
      indicatorLegend.find((i) => i.scriptId === ask.scriptId)
    if (!item) return
    clearAutoSettings()
    setSettingsWin({ target: item.uid, x: ask.x, y: ask.y })
  }, [autoAsk, actionsActive, indicatorLegend])

  const toggleSettings = (target: string, e: React.MouseEvent<HTMLElement>): void => {
    if (settingsWin?.target === target) return setSettingsWin(null)
    const r = e.currentTarget.getBoundingClientRect()
    setSettingsWin({ target, x: r.left, y: r.bottom + 4 })
  }

  // Legend: candle under the cursor, or the last one
  const indexByTime = useMemo(() => {
    const m = new Map<number, number>()
    axisShown.forEach((c, i) => m.set(c.time, i))
    return m
  }, [axisShown])

  const hoveredIndex = hoverTime !== null ? indexByTime.get(hoverTime) : undefined
  const idx = hoveredIndex !== undefined ? hoveredIndex : axisShown.length - 1
  const cur = idx >= 0 ? axisShown[idx] : undefined
  const prev = idx > 0 ? axisShown[idx - 1] : undefined
  const change = cur && prev ? cur.close - prev.close : null
  const changePct = change !== null && prev?.close ? (change / Math.abs(prev.close)) * 100 : null
  // same direction as the colour of the bar
  const from = appearance.byPrevClose && canColorByPrevClose(chartType) ? prev : undefined
  const dir = cur && cur.close >= (from?.close ?? cur.open) ? 'up' : 'down'

  // Indicator lines of the legend: the top legend lists them all (on the chart first, then the ones with their own pane);
  // those with their own pane also have their line at the top of that pane
  // An indicator drawn in its own pane is listed only there; when it is not drawn (hidden...) it stays in the top legend
  const overlayRows = indicatorLegend.filter((it) => it.overlay)
  const paneRows = indicatorLegend.filter((it) => !it.overlay && it.paneIndex !== null)

  usePaneMemory(chartRef, indicators, paneRows, paneHeights, maxPane !== null || focusPane !== null)
  useKeptView(
    `chart:${cellId}`,
    ready,
    () => {
      const uidOf = (pane: number | null): string | null =>
        pane === 0 ? PRICE_PANE : (paneRows.find((it) => it.paneIndex === pane)?.uid ?? null)
      const now = {
        ...(keptPanesRef.current ?? { maxPane: uidOf(maxPane), focusPane: uidOf(focusPane) }),
        openValues: [...openValues]
      }
      if (keptRef.current) return { ...keptRef.current.view, ...now }
      const range = chartRef.current?.timeScale().getVisibleLogicalRange()
      const list = axisShownRef.current
      if (!range || list.length === 0) return undefined
      const last = list.length - 1
      const at = (i: number): number => list[Math.max(0, Math.min(last, Math.round(i)))].time
      return {
        series: resetKey,
        width: range.to - range.from,
        gap: range.to >= last && !followLast ? range.to - last : null, // a replay ends at its own last bar
        end: at(range.to),
        shift: range.to - Math.round(range.to),
        start: at(range.from),
        price: manualRangeRef.current,
        ...now
      }
    },
    (raw) => {
      const view = sanitizeKeptChart(raw)
      if (!view) return
      keptRef.current = { view, until: 0 }
      if (view.maxPane !== null || view.focusPane !== null) keptPanesRef.current = view
      setOpenValues(new Set(view.openValues))
    }
  )
  // The panes come with the answers of the indicators, in any order: put back at each one, until the last
  const paneOrder = paneRows.map((it) => `${it.uid}@${it.paneIndex}`).join('|')
  const allDrawn = indicatorLegend.every((it) => !it.waiting)
  useEffect(() => {
    const kept = keptPanesRef.current
    if (!kept) return
    const { maxPane: max, focusPane: focus } = kept
    const paneOf = (uid: string | null): number | null =>
      uid === PRICE_PANE ? 0 : (paneRows.find((it) => it.uid === uid)?.paneIndex ?? null)
    const [maxAt, focusAt] = [paneOf(max), paneOf(focus)]
    if (maxAt !== null) putMaxPane(maxAt)
    if (focusAt !== null) putFocusPane(focusAt)
    const found = (max === null || maxAt !== null) && (focus === null || focusAt !== null)
    if (allDrawn && found && paneRows.length > 0) keptPanesRef.current = null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paneOrder, allDrawn, ready])
  const canEnlarge = paneRows.length > 0 && !maxed
  useEffect(() => onCanEnlarge?.(canEnlarge), [canEnlarge, onCanEnlarge])
  const offRows = indicatorLegend.filter((it) => !it.overlay && it.paneIndex === null)
  // The volume row folds with the indicators (▴ / ▾ of the legend) and counts among them
  const volumeRow = !volSettings.removed && hasVolume
  const waitingCount = indicatorLegend.filter((it) => it.waiting).length
  const legendCount = overlayRows.length + offRows.length + paneRows.length + (volumeRow ? 1 : 0)
  // Swaps a pane with the one above (-1) or below (+1)
  const movePane = (uid: string, dir: -1 | 1): void => {
    const order = paneRows.map((i) => i.uid)
    const other = order[order.indexOf(uid) + dir]
    if (!other) return
    const uids = indicators.active.map((a) => a.uid)
    const i1 = uids.indexOf(uid)
    const i2 = uids.indexOf(other)
    ;[uids[i1], uids[i2]] = [uids[i2], uids[i1]]
    indicators.reorder(uids)
  }
  const toggleMaxPane = (idx: number | null): void => {
    if (idx !== null) setMaxPane((m) => (m === idx ? null : idx))
  }
  const toggleFocusPane = (idx: number | null): void => {
    if (idx === null || idx < 1) return
    setMaxPane(null)
    setFocusPane((f) => (f === idx ? null : idx))
  }
  // Border of the focused pane dragged: it stands for all the indicator panes, which share the new height in the
  // proportions they had
  const resizeFocus = (ratio: number): void => {
    if (focusPane === null) return
    const panes = chartRef.current?.panes() ?? []
    const base = (stretchRef.current.get(0) ?? 1) * 1e6
    panes[0]?.setStretchFactor(base)
    panes[focusPane]?.setStretchFactor(base * ratio)
  }
  const keepFocusHeight = (ratio: number): void => {
    const was = stretchRef.current
    const base = was.get(0) ?? 1
    const total = [...was].reduce((sum, [i, f]) => (i > 0 ? sum + f : sum), 0)
    if (total <= 0) return
    const scale = (ratio * base) / total
    was.forEach((f, i) => i > 0 && was.set(i, f * scale))
    const heights = paneRows.flatMap((it): [string, number][] => {
      const f = it.paneIndex === null ? undefined : was.get(it.paneIndex)
      return f === undefined
        ? []
        : [[it.uid, Math.min(PANE_STRETCH_MAX, Math.max(PANE_STRETCH_MIN, f / base))]]
    })
    keepHeights(Object.fromEntries(heights))
    heights.forEach(([uid, pane]) => indicators.patch(uid, { pane }))
  }
  const shownValues = (uid: string): boolean => valuesAll !== openValues.has(uid)
  const renderIndicator = (it: IndicatorLegendItem, restore = false): React.JSX.Element => (
    <Fragment key={it.uid}>
      <div
        data-overlay={it.paneIndex === null ? '' : undefined}
        className={
          'legend-row legend-ind' + (it.dim ? ' off' : '') + (restore ? ' legend-maxed' : '')
        }
      >
        <span className="legend-icons">
          <button
            className="legend-eye"
            title={t('indHide')}
            onClick={() => indicators.setVisible(it.uid, !it.visible)}
          >
            {it.visible ? <EyeIcon /> : <EyeOffIcon />}
          </button>
          <button
            className={'legend-eye' + (settingsWin?.target === it.uid ? ' on' : '')}
            title={t('indInputs')}
            onClick={(e) => toggleSettings(it.uid, e)}
          >
            <GearIcon />
          </button>
          <button
            className="legend-eye"
            title={t('indRemove')}
            onClick={() => indicators.removeIndicator(it.uid)}
          >
            <TrashIcon />
          </button>
        </span>
        <span
          className="legend-ind-name"
          title={it.paneIndex !== null ? t('maxPaneTip') : undefined}
          onDoubleClick={(e) =>
            e.ctrlKey || e.metaKey ? toggleFocusPane(it.paneIndex) : toggleMaxPane(it.paneIndex)
          }
        >
          {appearance.lgTitles && it.name}
          {it.editable && (
            <button
              className="legend-code"
              title={t('indEditCode')}
              onClick={() => requestScriptEdit(it.scriptId)}
            >
              <CodeIcon width={9} />
            </button>
          )}
        </span>
        {appearance.lgInputs && shownValues(it.uid) && (
          <span className="legend-ind-params">{it.params.join(' ')}</span>
        )}
        {it.error && <span className="legend-ind-error">!</span>}
        {((appearance.lgValues && it.plots.length > 0) ||
          (appearance.lgInputs && it.params.length > 0)) && (
          <button
            className={'legend-eye legend-toggle' + (shownValues(it.uid) ? ' on' : '')}
            title={t('indValues')}
            onClick={() =>
              setOpenValues((cur) => {
                const next = new Set(cur)
                if (!next.delete(it.uid)) next.add(it.uid)
                return next
              })
            }
          >
            {shownValues(it.uid) ? '▾' : `▸ ${Math.max(it.plots.length, it.params.length)}`}
          </button>
        )}
        {it.drawn &&
          appearance.lgValues &&
          shownValues(it.uid) &&
          it.plots.map((p) => {
            const v = hoverTime !== null && cur ? p.values.get(cur.time) : p.last
            return (
              <span key={p.title} style={{ color: inkOf(p.color) }}>
                {v === undefined ? '–' : formatIndicator(v)}
              </span>
            )
          })}
        {restore && (
          <button
            className="legend-eye on"
            title={t('restorePane')}
            onClick={() => setMaxPane(null)}
          >
            ⤡
          </button>
        )}
      </div>
    </Fragment>
  )
  const maxedRow = maxed ? paneRows.find((it) => it.paneIndex === maxPane) : undefined

  // The legend stays inside the price pane: past its height it scrolls (wheel or bar), and only then takes the mouse
  const legendRef = useRef<HTMLDivElement>(null)
  const [legendScroll, setLegendScroll] = useState(false)
  const hasBar = cur !== undefined
  const legendRows = `${legendCount}|${legendCollapsed}|${maxPane}|${small}|${compares?.length}|${paperMenu}|${backtest?.view}|${backtest?.valueView}|${(trades ?? []).length > 0}`
  useEffect(() => {
    const el = legendRef.current
    if (!el) return
    const measure = (): void => setLegendScroll(el.scrollHeight > el.clientHeight + 1)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    Array.from(el.children).forEach((c) => ro.observe(c))
    return () => ro.disconnect()
  }, [legendRows, hasBar])

  // Bar replay: the other series (indicators, volume average) still held the bars of the previous step
  // when the data effect placed the view: the time scale moved under it. Placed again once they all caught up (the
  // last effect of the chart).
  useEffect(() => {
    const view = replayViewRef.current
    if (!view) return
    replayViewRef.current = null
    chartRef.current?.timeScale().setVisibleLogicalRange(view)
  })

  // The chart goes away once every clean-up above has run (keep this effect the last one): a series or a price line
  // touched after remove() asks for one more frame, which fails on the removed canvases ("Object is disposed")
  useEffect(() => {
    const chart = chartRef.current
    return () => chart?.remove()
  }, [])

  // the second line of the status line: bar values, change and volume, as ticked in Settings > Appearance
  const statusValues =
    appearance.stOhlc || appearance.stChange || (appearance.stVolume && (cur?.volume ?? 0) > 0)
  // backdrop of the legend lines (css: --legend-bg), from Settings > Appearance > Legend
  const legendBg = `${appearance.lgBackground ? appearance.lgOpacity : 0}%`
  return (
    <div
      style={
        {
          position: 'relative',
          width: '100%',
          height: '100%',
          '--legend-bg': legendBg
        } as React.CSSProperties
      }
    >
      <div
        ref={containerRef}
        className={onPickTime ? 'chart-pick' : undefined}
        style={{ width: '100%', height: '100%' }}
      />
      {sepBand && (
        <div
          className="sep-band"
          style={{ top: sepBand.top, height: sepBand.height, background: sepBandColor }}
        />
      )}
      {cur && (
        <div
          className={
            'legend' + (legendScroll ? ' legend-scroll' : '') + (small ? ' legend-small' : '')
          }
          ref={legendRef}
          style={
            paneHeights[0] !== undefined
              ? ({ '--legend-room': `${paneHeights[0]}px` } as React.CSSProperties)
              : undefined
          }
        >
          {/* ticker, source, time and OHLC on a light backdrop, easier to read over the candles */}
          <div className="legend-head" data-settings="status legend">
            <div className="legend-title">
              {logo && <LogoImage src={logo} />}
              {(small || appearance.stTitle) && (
                <span className="legend-name">{small ? shortTitle : title}</span>
              )}
              {performanceMode && (
                <span
                  className="legend-perf"
                  title={t('perfModeLegend')}
                  data-settings="performance"
                >
                  ⚡
                </span>
              )}
              {!small && appearance.stTitle && source && (
                <span className="legend-source">{source}</span>
              )}
              {!small && (
                <span className="legend-time">{formatTime(cur.time, isIntraday(timeframe))}</span>
              )}
              {weekend && !small && (
                <span className="legend-time" title={t('weekendTip')}>
                  · {t('weekend')}
                </span>
              )}
              {holiday && !small && (
                <span className="legend-holiday" title={t('holidayTip')}>
                  {t('holidayToday').replace('{name}', holiday)}
                </span>
              )}
              {/* how late what is on screen is: the delay the source announces, or the age of the last bar */}
              {delay && !small && (
                <span
                  className="legend-delay"
                  title={`${delay.announced > 0 ? t('delayAnnounced').replace('{n}', delayLabel(delay.announced)) : ''}${delay.announced > 0 && delay.late > 0 ? '\n' : ''}${delay.late > 0 ? t('delayLastBar').replace('{n}', delayLabel(delay.late)) : ''}`}
                >
                  ⏱ {delay.text}
                </span>
              )}
            </div>
            {!maxInd && !small && statusValues && (
              <div className={'legend-row ' + dir}>
                {appearance.stOhlc && (
                  <>
                    <span>
                      <i>O</i> {formatPrice(cur.open)}
                    </span>
                    <span>
                      <i>H</i> {formatPrice(cur.high)}
                    </span>
                    <span>
                      <i>L</i> {formatPrice(cur.low)}
                    </span>
                    <span>
                      <i>C</i> {formatPrice(cur.close)}
                    </span>
                  </>
                )}
                {appearance.stVolume && cur.volume > 0 && (
                  <span className="legend-st-vol">
                    <i>V</i> {formatVolume(cur.volume)}
                  </span>
                )}
                {appearance.stChange && change !== null && changePct !== null && (
                  <span>
                    <span className="legend-chg-abs">
                      {change >= 0 ? '+' : ''}
                      {formatPriceChange(change, cur.close)}{' '}
                    </span>
                    ({formatPercent(changePct)})
                  </span>
                )}
              </div>
            )}
          </div>
          {maxedRow && renderIndicator(maxedRow, true)}
          {!maxInd && !small && (
            <>
              {(compares ?? []).map((c) => {
                const pct = compareLines.changeAt(c.id, idx)
                return (
                  <div className={'legend-row legend-ind' + (c.visible ? '' : ' off')} key={c.id}>
                    <span className="legend-icons">
                      <button
                        className="legend-eye"
                        title={t('indHide')}
                        onClick={() => onCompareChange?.(c.id, { visible: !c.visible })}
                      >
                        {c.visible ? <EyeIcon /> : <EyeOffIcon />}
                      </button>
                      <button
                        className={
                          'legend-eye' + (settingsWin?.target === `cmp:${c.id}` ? ' on' : '')
                        }
                        title={t('cmpStyle')}
                        onClick={(e) => toggleSettings(`cmp:${c.id}`, e)}
                      >
                        <GearIcon />
                      </button>
                      <button
                        className="legend-eye"
                        title={t('indRemove')}
                        onClick={() => onCompareRemove?.(c.id)}
                      >
                        <TrashIcon />
                      </button>
                    </span>
                    <span className="legend-ind-name" style={{ color: inkOf(c.color) }}>
                      {c.symbol}
                    </span>
                    <span>{pct === null ? '–' : formatPercent(pct)}</span>
                  </div>
                )
              })}
              {backtest && <BacktestLegendRow backtest={backtest} />}
              {backtest && timeBased && <BacktestValueRow backtest={backtest} />}
              {(trades ?? []).some((tr) => tr.paper) && (
                <div
                  ref={paperMenuRef}
                  className={'legend-row legend-ind' + (paperHidden ? ' off' : '')}
                >
                  <span className="legend-icons">
                    <button
                      className="legend-eye"
                      title={paperHidden ? t('paperMarksShow') : t('paperMarksHide')}
                      onClick={() => onPaperToggle?.()}
                    >
                      {paperHidden ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                    <button
                      className={'legend-eye' + (paperMenu ? ' on' : '')}
                      title={t('paperMarksPortfolio')}
                      onClick={() => setPaperMenu((o) => !o)}
                    >
                      <GearIcon />
                    </button>
                    <button
                      className="legend-eye"
                      title={t('indRemove')}
                      onClick={() => onPaperRemove?.()}
                    >
                      <TrashIcon />
                    </button>
                  </span>
                  <span>
                    <i>{t('paperMarksIn')}</i>{' '}
                    <b>{paperPortfolios.find((p) => p.id === paperActive)?.name ?? ''}</b>{' '}
                    {(trades ?? []).filter((tr) => tr.paper).length}
                  </span>
                  {paperMenu && (
                    <div className="axis-menu legend-menu">
                      <div className="axis-menu-title">{t('paperMarksPortfolio')}</div>
                      {paperPortfolios.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="axis-menu-item"
                          onClick={() => {
                            onPaperActive?.(p.id)
                            setPaperMenu(false)
                          }}
                        >
                          <span className="axis-menu-check">{p.id === paperActive ? '✓' : ''}</span>
                          {p.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {!legendCollapsed && volumeRow && (
                <div className={'legend-row legend-ind' + (volSettings.visible ? '' : ' off')}>
                  <span className="legend-icons">
                    <button
                      className="legend-eye"
                      title={t('indHide')}
                      onClick={() => volumeApi.update({ visible: !volSettings.visible })}
                    >
                      {volSettings.visible ? <EyeIcon /> : <EyeOffIcon />}
                    </button>
                    <button
                      className={'legend-eye' + (settingsWin?.target === 'volume' ? ' on' : '')}
                      title={t('indInputs')}
                      onClick={(e) => toggleSettings('volume', e)}
                    >
                      <GearIcon />
                    </button>
                    <button
                      className="legend-eye"
                      title={t('indRemove')}
                      onClick={() => volumeApi.update({ removed: true })}
                    >
                      <TrashIcon />
                    </button>
                  </span>
                  <span>
                    <i>Vol</i> {formatVolume(cur.volume)}
                  </span>
                  {volSettings.visible && maOn && (
                    <span style={{ color: inkOf(volSettings.maColor) }}>
                      <i>SMA {volSettings.maLength}</i>{' '}
                      {volumeMa[idx] === null || volumeMa[idx] === undefined
                        ? '–'
                        : formatVolume(volumeMa[idx] as number)}
                    </span>
                  )}
                </div>
              )}
              {!legendCollapsed && overlayRows.map((it) => renderIndicator(it))}
              {!legendCollapsed && offRows.map((it) => renderIndicator(it))}
              {legendCount > 0 && (
                <div className="legend-row legend-collapse-row" data-settings="legend">
                  <button
                    className="legend-eye legend-collapse legend-toggle"
                    title={legendCollapsed ? t('legendShowInd') : t('legendHideInd')}
                    onClick={() => setLegendCollapsed(!legendCollapsed)}
                  >
                    {legendCollapsed ? `▾ ${legendCount}` : '▴'}
                  </button>
                  <button
                    className={
                      'legend-eye legend-collapse legend-toggle' + (valuesAll ? ' on' : '')
                    }
                    title={valuesAll ? t('legendHideValues') : t('legendShowValues')}
                    onClick={() => {
                      setValuesAll(!valuesAll)
                      setOpenValues(new Set())
                    }}
                  >
                    {valuesAll ? '◂' : '▸'}
                  </button>
                  {waitingCount > 0 && (
                    <span className="legend-wait">
                      {t('legendWaiting').replace('{n}', String(waitingCount))}
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {/* Enlarged pane: the 2 px strips left of the other panes are covered, so only that pane shows */}
      {maxed &&
        maxPane !== null &&
        paneTops[maxPane] !== undefined &&
        paneHeights[maxPane] !== undefined && (
          <>
            <div
              className="pane-cover"
              style={{
                top: 0,
                height: paneTops[maxPane],
                background: CHART_COLORS[theme].background
              }}
            />
            {paneTops.length - 1 > maxPane && (
              <div
                className="pane-cover"
                style={{
                  top: paneTops[maxPane] + paneHeights[maxPane],
                  height: Math.max(
                    0,
                    (paneTops[paneTops.length - 1] ?? 0) +
                      (paneHeights[paneHeights.length - 1] ?? 0) -
                      paneTops[maxPane] -
                      paneHeights[maxPane]
                  ),
                  background: CHART_COLORS[theme].background
                }}
              />
            )}
          </>
        )}
      {maxed && maxPane !== null && paneTops[maxPane] !== undefined && (
        <div
          className="pane-arrows"
          style={{
            top: paneTops[maxPane] + (paneHeights[maxPane] ?? 0) - RESTORE_ABOVE_AXIS,
            right: axisWidth + 8
          }}
        >
          <button
            className="pane-restore"
            title={t('restorePaneTip')}
            onClick={() => setMaxPane(null)}
          >
            ⤡ {t('restorePane')}
          </button>
        </div>
      )}
      {focused &&
        focusPane !== null &&
        paneTops[focusPane] !== undefined &&
        paneHeights[focusPane] !== undefined && (
          <>
            <FocusSeparator
              top={paneTops[focusPane]}
              color={sepBandColor}
              heights={{ price: paneHeights[0] ?? 0, focus: paneHeights[focusPane] }}
              onResize={resizeFocus}
              onDone={keepFocusHeight}
            />
            <div
              className="pane-focus-frame"
              style={{
                top: paneTops[focusPane],
                height: paneHeights[focusPane],
                right: axisWidth
              }}
            />
            <button
              className="pane-focus-badge"
              style={{ top: paneTops[focusPane] + paneHeights[focusPane] - 22 }}
              title={t('focusPaneOthers')}
              onClick={() => setFocusPane(null)}
            >
              {t('focusPaneBadge')}{' '}
              {paneRows
                .filter((r) => r.paneIndex !== null && r.paneIndex !== focusPane)
                .map((r) => r.name)
                .join(' · ')}{' '}
              ⤡
            </button>
          </>
        )}
      {cur &&
        !maxed &&
        !small &&
        !legendCollapsed &&
        paneRows.map((it) =>
          it.paneIndex !== null &&
          paneTops[it.paneIndex] !== undefined &&
          (!focused || it.paneIndex === focusPane) ? (
            <div
              className="legend legend-pane"
              key={'pane-' + it.uid}
              style={{ '--pane-top': `${paneTops[it.paneIndex] + 4}px` } as React.CSSProperties}
            >
              {renderIndicator(it)}
            </div>
          ) : null
        )}
      {cur &&
        !maxed &&
        paneRows.map((it, k) =>
          it.paneIndex !== null &&
          paneTops[it.paneIndex] !== undefined &&
          (!focused || it.paneIndex === focusPane) ? (
            <div
              className="pane-arrows"
              key={'arrows-' + it.uid}
              style={{ top: paneTops[it.paneIndex] + 4, right: axisWidth + 8 }}
            >
              <button
                className={maxPane === it.paneIndex ? 'on' : ''}
                title={maxPane === it.paneIndex ? t('restorePaneTip') : t('maximizePane')}
                onClick={() => toggleMaxPane(it.paneIndex)}
              >
                {maxPane === it.paneIndex ? '⤡' : '⤢'}
              </button>
              {paneRows.length > 1 && (
                <button
                  className={focusPane === it.paneIndex ? 'on' : ''}
                  title={focusPane === it.paneIndex ? t('focusPaneOff') : t('focusPaneOn')}
                  onClick={() => toggleFocusPane(it.paneIndex)}
                >
                  ◎
                </button>
              )}
              <button
                disabled={k === 0}
                title={t('indMoveUp')}
                onClick={() => movePane(it.uid, -1)}
              >
                ▲
              </button>
              <button
                disabled={k === paneRows.length - 1}
                title={t('indMoveDown')}
                onClick={() => movePane(it.uid, 1)}
              >
                ▼
              </button>
              <button title={t('indRemove')} onClick={() => indicators.removeIndicator(it.uid)}>
                <TrashIcon />
              </button>
            </div>
          ) : null
        )}
      {paneRows.map((it) => {
        const idx = it.paneIndex
        if (idx === null || paneTops[idx] === undefined || paneHeights[idx] === undefined)
          return null
        if (maxed && idx !== maxPane) return null
        if (focused && idx !== focusPane) return null
        const auto = paneAuto[idx] !== false
        const own = indicators.active.find((a) => a.uid === it.uid)
        const log = own?.axis?.log === true
        return (
          <div
            className="axis-controls"
            key={'axc-' + it.uid}
            style={{
              width: Math.max(0, axisWidth - 1),
              ...axisBoxFill(theme),
              top: paneTops[idx] + paneHeights[idx] - AXIS_STRIP_HEIGHT,
              bottom: 'auto'
            }}
          >
            <button
              className={'axis-btn' + (auto ? ' active' : '')}
              title={t('autoScaleTip')}
              onClick={() => chartRef.current?.priceScale('right', idx).setAutoScale(!auto)}
            >
              A
            </button>
            <button
              className={'axis-btn' + (log ? ' active' : '')}
              title={t('axisIndScaleTip')}
              onClick={() =>
                indicators.patch(it.uid, { axis: { ...(own?.axis ?? {}), log: !log } })
              }
            >
              {log ? 'L' : 'R'}
            </button>
          </div>
        )
      })}
      {settingsWin && settingsWinAlive && (
        <FloatingWindow
          title={
            settingsWin.target.startsWith('cmp:')
              ? ((compares ?? []).find((c) => `cmp:${c.id}` === settingsWin.target)?.symbol ??
                t('cmpStyle'))
              : settingsWin.target === 'volume'
                ? t('volumeSettings')
                : (indicatorLegend.find((i) => i.uid === settingsWin.target)?.name ??
                  t('indInputs'))
          }
          anchor={{ x: settingsWin.x, y: settingsWin.y }}
          onClose={() => setSettingsWin(null)}
        >
          {settingsWin.target.startsWith('cmp:') ? (
            <CompareSettingsForm
              line={(compares ?? []).find((c) => `cmp:${c.id}` === settingsWin.target)}
              onChange={(patch) => onCompareChange?.(settingsWin.target.slice(4), patch)}
            />
          ) : settingsWin.target === 'volume' ? (
            <VolumeSettingsForm volume={volumeApi} />
          ) : (
            <IndicatorSettings
              key={settingsWin.target}
              indicators={indicators}
              item={indicatorLegend.find((i) => i.uid === settingsWin.target) ?? EMPTY_ITEM}
            />
          )}
        </FloatingWindow>
      )}
      {orderMenu && shown.length > 0 && (
        <ChartOrderMenu
          x={orderMenu.x}
          y={orderMenu.y}
          anchor={containerRef.current}
          target={orderTarget}
          price={orderMenu.price}
          block={orderMenu.block}
          onAlert={(p) => requestPriceAlert(p)}
          onHome={() => navRef.current('nav:reset')}
          close={() => setOrderMenu(null)}
        />
      )}
      {drawMenu && (
        <DrawingContextMenu
          info={drawMenu}
          drawings={drawings}
          barSeconds={
            shown.length > 1 ? shown[shown.length - 1].time - shown[shown.length - 2].time : 60
          }
          width={containerRef.current?.clientWidth ?? 800}
          close={() => setDrawMenu(null)}
        />
      )}
      {axisMenu && axisMenu.pane !== null && (
        <IndicatorAxisMenu
          menu={axisMenu}
          item={indicatorLegend.find((i) => i.paneIndex === axisMenu.pane)}
          active={indicators.active}
          chartRef={chartRef}
          patch={indicators.patch}
          close={() => setAxisMenu(null)}
        />
      )}
      {axisMenu && axisMenu.pane === null && (
        <PriceAxisMenu
          top={axisMenu.top}
          right={axisMenu.right}
          indicators={indicators}
          scaleMode={scaleMode}
          onScaleModeChange={onScaleModeChange}
          invertScale={invertScale}
          onInvertChange={onInvertChange}
          capMode={capMode}
          sessions={sessionSwitch}
          auto={autoOn}
          onToggleAuto={toggleAuto}
          close={() => setAxisMenu(null)}
        />
      )}
      {!maxInd && sessionSwitch && (
        <div
          className="axis-controls axis-ext"
          data-settings="sessions"
          style={{
            width: axisWidth - 1,
            height: EXT_ROW_HEIGHT,
            ...axisBoxFill(theme),
            ...(paneBottom === null
              ? { bottom: ZONE_ROW_HEIGHT + AXIS_STRIP_HEIGHT }
              : { top: paneBottom - AXIS_STRIP_HEIGHT - EXT_ROW_HEIGHT, bottom: 'auto' })
          }}
        >
          <button
            className={
              'axis-btn' + (extendedHours ? ' active' : '') + (sessionSwitchOff ? ' idle' : '')
            }
            title={sessionSwitchOff ? t('extBtnIntraday') : t('extBtnTip')}
            onClick={() => applyExtendedHours(!extendedHours)}
          >
            Ext
          </button>
        </div>
      )}
      {!maxInd && (
        <div
          className="axis-controls"
          style={{
            width: axisWidth - 1,
            ...axisBoxFill(theme),
            ...(paneBottom === null
              ? { bottom: ZONE_ROW_HEIGHT }
              : { top: paneBottom - AXIS_STRIP_HEIGHT, bottom: 'auto' })
          }}
        >
          <button
            className={'axis-btn' + (autoOn ? ' active' : '')}
            onClick={toggleAuto}
            title={t('autoScaleTip')}
          >
            A
          </button>
          <button
            className={'axis-btn' + (scaleMode === 'regular' ? '' : ' active')}
            onClick={() =>
              onScaleModeChange(
                PRICE_SCALE_KINDS[
                  (PRICE_SCALE_KINDS.indexOf(scaleMode) + 1) % PRICE_SCALE_KINDS.length
                ]
              )
            }
            title={t('scaleCycleTip')}
          >
            {scaleShort(scaleMode)}
          </button>
        </div>
      )}
      {!maxInd && paneHeights[0] !== undefined && (
        <ChartEventMarks
          events={events ?? NO_EVENTS}
          marks={eventMarks}
          calendar={calMarks}
          bottom={(paneTops[0] ?? 0) + paneHeights[0]}
          right={axisWidth}
        />
      )}
      {!maxInd && paneHeights[0] !== undefined && (
        // clipped to the price pane: the tags never show through the indicator panes below
        <div
          className="price-tags-clip"
          style={{ top: paneTops[0] ?? 0, height: paneHeights[0], right: axisWidth }}
        >
          {priceTags.view}
        </div>
      )}
      {futureTime && !maxInd && (
        <div
          className="future-time"
          style={{
            left: futureTime.x,
            height: futureTime.height,
            fontSize: appearance.axisFont,
            ...(crossLabelColor && { background: crossLabelColor, color: textOn(crossLabelColor) })
          }}
        >
          {futureTime.text}
        </div>
      )}
      {/* The zone the times are written in: once, in the corner of the two axes, and changed from there */}
      <ZonePicker width={axisWidth} />
      {/* The currency button has its own strip at the top of the axis */}
      {currency && (
        <div
          className="axis-top"
          style={{ width: Math.max(0, axisWidth - 1), ...axisBoxFill(theme) }}
        >
          {currency}
        </div>
      )}
    </div>
  )
}

export default Chart
