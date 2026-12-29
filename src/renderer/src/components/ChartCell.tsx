import { useOnline } from '../lib/online'
import { useWeekend } from '../lib/useWeekend'
import { useMarketClocks } from '../lib/useMarketClocks'
import { keepHeadRoom } from '../lib/headRoom'
import { useSymbolLogo } from '../lib/symbolLogos'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Chart from './Chart'
import LiqHeatmapCell, { isLiqHeat } from './LiqHeatmapCell'
import { hasExtendedBars, isUsEquity, marketOf } from '../../../shared/usMarket'
import LiveControl from './LiveControl'
import DrawingToolbar, { DisabledToolbar } from './DrawingToolbar'
import IndicatorsButton from './IndicatorsButton'
import ReplayBar, { type ReplayState } from './ReplayBar'
import { withKeys } from '../lib/shortcutHints'
import { keyOf } from '../lib/keymap'
import { t } from '../i18n'
import ReplayIcon from './ReplayIcon'
import StrategyMarksButton from './StrategyMarksButton'
import { isTimeBased } from '../lib/chartTypes'
import { CALC_PROVIDER } from '../../../shared/expr'
import { DRAG_SYMBOL, readDraggedSymbol } from '../lib/dragSymbol'
import { onAction, type ActionId } from '../lib/actions'
import CompareButton from './CompareButton'
import { EnlargeHeightIcon } from './Icons'
import { symbolLabel } from '../lib/symbolLabel'
import { isIntraday, timeframeLabel, timeframeSeconds } from '../lib/timeframes'
import { indexAtOrBefore } from '../../../shared/barAxis'
import { isServed } from '../../../shared/timeframes'
import { changePaper } from '../lib/paperOrder'
import { useCandles } from '../lib/useCandles'
import { useCompareBars } from '../lib/useCompareBars'
import ChartEmpty from './ChartEmpty'
import KeyBanner from './KeyBanner'
import { publishChartRate } from '../lib/activeChartRate'
import { useGex } from '../lib/useGex'
import { EDITION } from '../../../shared/edition'
import GexButton from './GexButton'
import StatusNotice from './StatusNotice'
import { DEFAULT_GEX_STYLE, sanitizeGexStyle, type GexStyle } from '../../../shared/gex'
import { useDrawings } from '../lib/useDrawings'
import { useIndicatorManager } from '../lib/useIndicatorManager'
import { useQuoteVolume } from '../lib/useQuoteVolume'
import { useVolumeSettings } from '../lib/useVolumeSettings'
import { publishIndicators } from '../lib/indicatorsStore'
import { registerAgentChart } from '../lib/agentBridge'
import { cellKey, type CellConfig, type SyncFlags } from '../lib/layoutState'
import CurrencyPicker from './CurrencyPicker'
import { CURRENCIES, guessCurrency, useCurrency } from '../lib/useCurrency'
import { useAlertLevels } from '../lib/useAlertLines'
import { tradingDayOf } from '../../../shared/zones'
import { capModePrefKey, useMarketCap } from '../lib/useMarketCap'
import { usePref } from '../lib/usePref'
import { useAppearance } from '../lib/appearance'
import { useExtendedHours } from '../lib/extendedHours'
import { onChartFocus, type ChartFocus } from '../lib/chartFocus'
import { NO_TRADES, usePatternTrades } from '../lib/patternTrades'
import { marksKey, shownMarks, useBacktest, type TradeMark } from '../lib/strategyMarks'
import {
  sanitizePaper,
  PAPER_MARKS_HIDDEN_PREF,
  PAPER_MARKS_REMOVED_PREF
} from '../../../shared/paper'
import { askConfirm, showNotice } from './ConfirmHost'
import { onCompareRequest, useCompare } from '../lib/useCompare'
import type { ChartEvent } from '../../../shared/marketExtras'
import type { EconomicEvent } from '../../../shared/calendar'
import { CALENDAR_REFRESH_MS } from '../lib/calendarData'
import { useVisibleInterval } from '../lib/visibility'
import { CALENDAR_MAX_BAR_SEC, calendarCurrencies, filterCalendar } from '../lib/calendarMarks'
import type { ThemeName } from '../lib/chartTheme'
import { isPriceScaleKind, onScaleRequest, scaleFor, type PriceScaleKind } from '../lib/priceScale'
import { onchainMetric } from '../../../shared/onchain'
import type { Candle, ProviderInfo, Timeframe, Warning } from '../../../shared/types'
import { isShown } from '../lib/visibility'
import { useKeptView } from '../lib/keptView'
import { isRefreshRate } from '../../../shared/refresh'
import { asRecord } from '../../../shared/values'
import { RATE_LIMITED } from '../../../shared/live'
import { MAX_BACKTEST_BARS } from '../../../shared/strategy'

// Where the active chart shows its controls in the top bar and the drawing toolbar
export interface CellSlots {
  replay: HTMLElement | null // Replay button (right of the top bar)
  gex: HTMLElement | null // GEX heatmap button (next to Replay)
  live: HTMLElement | null // refresh rate of the chart
  indicators: HTMLElement | null // Indicators button
  status: HTMLElement | null // loading / error text
  tools: HTMLElement | null // drawing toolbar
}

interface ChartCellProps {
  index: number
  config: CellConfig
  active: boolean
  multi: boolean // several charts on screen
  providers: ProviderInfo[]
  theme: ThemeName
  scaleMode: PriceScaleKind
  invertScale: boolean
  onScaleModeChange: (v: PriceScaleKind) => void
  onInvertChange: (v: boolean) => void
  ready: boolean
  profileId: string | null
  reloadKey: number // changes when the saved settings of the charts were replaced (a layout template was applied)
  sync: SyncFlags
  slots: CellSlots
  onFocus: (index: number) => void
  onChange: (index: number, patch: Partial<CellConfig>) => void
  maximized: boolean // this cell fills the whole grid
  hidden: boolean // another cell is enlarged: this one stays mounted but paused (no Live)
  onToggleMaximize: (index: number) => void
}

const NO_CANDLES: Candle[] = []

function warningText(w: Warning): string {
  return w.code === 'offline'
    ? t('offlineCache')
    : t('warnLimitedHistory').replace('{days}', String(w.days))
}

// One chart of the grid: its data, live refresh, replay, drawings, indicators and volume.
function ChartCellInner({
  index,
  config,
  active,
  multi,
  providers,
  theme,
  scaleMode,
  invertScale,
  onScaleModeChange,
  onInvertChange,
  ready,
  profileId,
  reloadKey,
  sync,
  slots,
  onFocus,
  maximized,
  hidden,
  onToggleMaximize,
  onChange
}: ChartCellProps): React.JSX.Element {
  const online = useOnline()
  const isWeekend = useWeekend()
  const { providerId, symbol, timeframe, chartType } = config
  const clocks = useMarketClocks()
  const market = marketOf(providerId, symbol)
  const clock = market && clocks[market]
  const appearance = useAppearance()
  const extendedHours = useExtendedHours()
  const cell = cellKey(config)
  const series = useCandles({
    cellId: cell,
    ready,
    active,
    shown: !hidden,
    providerId,
    symbol,
    timeframe
  })
  const { key: seriesKey, candles, info, live, loadMore, hasMore, loadingMore, catchUp } = series
  // The prices of the tabs follow the rate of the active chart
  useEffect(() => {
    if (active) publishChartRate(live.rate)
  }, [active, live.rate])
  const logo = useSymbolLogo(providerId, symbol, appearance.stLogo) // start of the status line
  const indicators = useIndicatorManager(profileId, ready, cell, reloadKey)
  const volume = useVolumeSettings(profileId, ready, cell, reloadKey)
  const provider = providers.find((p) => p.id === providerId) ?? null

  // Currency of the chart. As on TradingView, a new symbol goes back to the currency it is quoted in.
  const [currency, setCurrency] = useState<string | null>(null)
  useEffect(() => setCurrency(null), [providerId, symbol])
  const baseCurrency = useMemo(
    () => guessCurrency(symbol, info?.currency),
    [symbol, info?.currency]
  )
  const wantQuote = indicators.active.some(
    (a) => a.visible && indicators.byId.get(a.scriptId)?.native === 'quoteVolume'
  )
  const valued = useQuoteVolume(candles, providerId, symbol, timeframe, wantQuote)
  const money = useCurrency(valued, baseCurrency, currency)
  // No rate: said once, and the chart goes back to its own currency
  useEffect(() => {
    if (money.failed === null) return
    showNotice(t('curNoRate').replace('{c}', money.failed))
    setCurrency(null)
  }, [money.failed])
  // Market cap instead of price (the setting stays with the chart; a source without a cap draws the price)
  const [capOn, setCapOn] = usePref<boolean>(capModePrefKey(config.id), false)
  const cap = useMarketCap(
    money.candles,
    providerId,
    symbol,
    capOn &&
      providerId !== 'cryptocap' &&
      providerId !== 'onchain' &&
      providerId !== 'macro' &&
      providerId !== CALC_PROVIDER
  )
  const candlesShown = cap.candles
  // The bars change as a whole: those received Live since the load come along (each of these used to leave a hole)
  useEffect(catchUp, [catchUp, money.convert, cap.convert, wantQuote])
  const unit = [money.convert && currency, cap.convert && 'cap'].filter(Boolean).join('+')
  const drawings = useDrawings(providerId, symbol, profileId, ready, active, unit)

  // The side panels (Pine editor...) read the indicators of the active chart from the store
  useEffect(() => {
    if (active) publishIndicators(indicators)
  })
  // AI agents reach this chart's indicators and drawings (lib/agentBridge.ts), always the current ones
  const agentRef = useRef({ indicators, drawings })
  useEffect(() => {
    agentRef.current = { indicators, drawings }
  })
  useEffect(() => registerAgentChart(cell, () => agentRef.current), [cell])
  // Another chart became the active one: no drawing tool stays armed here, and Delete is for its selection
  const { setTool, select } = drawings
  useEffect(() => {
    if (active) return
    setTool('cursor')
    select([])
  }, [active, setTool, select])

  // If the timeframe is not supported by the source, fall back to a supported one
  useEffect(() => {
    if (provider && !isServed(timeframe, provider.timeframes)) {
      onChange(index, {
        timeframe: provider.timeframes.includes('1d') ? '1d' : provider.timeframes[0]
      })
    }
  }, [provider, timeframe, index, onChange])

  const needMore = useCallback((until?: number): void => void loadMore(until), [loadMore])

  // Chart types that are not based on time (Renko, Kagi...): no indicators, no drawings, no volume
  const timeBased = isTimeBased(chartType)
  const chartIndicators = useMemo(
    () => (timeBased ? indicators : { ...indicators, active: [], hiddenAll: true }),
    [timeBased, indicators]
  )
  const chartVolume = useMemo(
    () => (timeBased ? volume : { ...volume, settings: { ...volume.settings, visible: false } }),
    [timeBased, volume]
  )
  const chartDrawings = useMemo(
    () =>
      timeBased
        ? drawings
        : {
            ...drawings,
            list: [],
            tool: 'cursor' as const,
            selectedIds: [],
            hidden: true,
            add: () => undefined, // nothing is drawn where it could not be seen
            addMany: () => undefined
          },
    [timeBased, drawings]
  )

  // ---------- Bar replay ----------
  const [dropping, setDropping] = useState(false) // a symbol is being dragged over this chart
  const [replay, setReplay] = useState<ReplayState | null>(null)

  // Keyboard shortcuts routed here (lib/actions.ts): only the active chart answers
  const actionRef = useRef<(id: ActionId) => void>(() => undefined)
  useEffect(() => onAction((id) => actionRef.current(id)), [])
  const replayOn = replay?.phase === 'on'

  // ---------- Net GEX heatmap (button GEX of the top bar) ----------
  const [gexOn, setGexOn] = useState(false)
  const [keyHintClosed, setKeyHintClosed] = usePref<boolean>('keyHintClosed', false)
  const [gexStyleRaw, setGexStyle] = usePref<GexStyle>('gexStyle', DEFAULT_GEX_STYLE)
  const gexStyle = useMemo(() => sanitizeGexStyle(gexStyleRaw), [gexStyleRaw])
  useEffect(() => setGexOn(false), [cell])
  const gex = useGex(providerId, symbol, gexOn, candles, gexStyle)
  const gexTitle = !gex.supported
    ? t('gexUnsupported')
    : gex.error !== null
      ? `${t('gexTip')}\n${gex.error}`
      : gex.profile
        ? t('gexSummary')
            .replace('{sym}', gex.profile.symbol)
            .replace('{n}', String(gex.profile.expirations.length))
            .replace(
              '{total}',
              (gex.profile.total / 1e9).toLocaleString('en-US', { maximumFractionDigits: 2 })
            )
        : t('gexTip')
  const barsUpTo = useCallback(
    (time: number): number => indexAtOrBefore(candles, time) + 1,
    [candles]
  )
  const dayOf = useMemo(() => tradingDayOf(providerId, symbol), [providerId, symbol])
  const alertLevels = useAlertLevels(profileId, providerId, symbol, timeframe)

  // Pre-market / after-hours price of a US stock, shown as an extra axis label when the bars do not include it
  // (extended session off, or a daily chart). Asked every minute; null outside those sessions.
  const [extQuote, setExtQuote] = useState<{ price: number; state: 'pre' | 'post' } | null>(null)
  const wantExt =
    providerId === 'equities' &&
    isUsEquity(providerId, symbol) &&
    !replay &&
    currency === null &&
    (!extendedHours || !isIntraday(timeframe))
  useEffect(() => {
    setExtQuote(null)
    if (!wantExt) return
    let alive = true
    const ask = (): void => {
      if (document.hidden) return
      void window.api
        .getQuotes({ items: [{ providerId, symbol }], wantExtras: true, maxAgeSec: 60 })
        .then((res) => {
          if (!alive) return
          const q = res.ok ? res.quotes[0] : undefined
          const next =
            q &&
            q.ok &&
            typeof q.extPrice === 'number' &&
            (q.extState === 'pre' || q.extState === 'post')
              ? { price: q.extPrice, state: q.extState }
              : null
          setExtQuote((cur) =>
            cur?.price === next?.price && cur?.state === next?.state ? cur : next
          )
        })
        .catch(() => undefined)
    }
    ask()
    const timer = window.setInterval(() => isShown() && ask(), 60_000) // not while the window is hidden
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [wantExt, providerId, symbol])

  // A live bar arrives as a price of the source: converted like the others, or the last bar alone would show another
  // figure and every indicator would read a huge move on it
  const liveUpdate = useMemo(() => {
    const steps = [money.convert, cap.convert].filter((c) => c !== null)
    if (!live.update || steps.length === 0) return live.update
    return {
      seq: live.update.seq,
      candles: live.update.candles.map((c) => steps.reduce((bar, step) => step(bar), c))
    }
  }, [live.update, money.convert, cap.convert])

  // Dividends, splits and reported results drawn under the bars (Equities only)
  const [events, setEvents] = useState<ChartEvent[]>([])
  const eventsOn = appearance.evDividends || appearance.evSplits || appearance.evEarnings
  useEffect(() => {
    setEvents([])
    if (!eventsOn || !EDITION.companySources.includes(providerId) || symbol === '') return
    let cancelled = false
    void window.api.chartEvents(symbol).then((res) => {
      if (!cancelled && res.ok) setEvents(res.events)
    })
    return () => {
      cancelled = true
    }
  }, [providerId, symbol, eventsOn])

  // Economic calendar (C marks): daily and shorter timeframes, the impacts and currencies chosen in Appearance
  const calOn =
    appearance.calendar &&
    timeframeSeconds(timeframe as Timeframe) <= CALENDAR_MAX_BAR_SEC &&
    symbol !== ''
  const [econ, setEcon] = useState<EconomicEvent[]>([])
  const econAt = useRef(0)
  // Asked again every minute: the main process answers from its copy, and reads the values just released
  useVisibleInterval(
    useCallback(async () => {
      if (!calOn) return
      const res = await window.api.calendar.economic().catch(() => null)
      if (!res?.ok || res.fetchedAt === econAt.current) return
      econAt.current = res.fetchedAt
      setEcon(res.events)
    }, [calOn]),
    CALENDAR_REFRESH_MS
  )
  const calendar = useMemo(
    () =>
      calOn
        ? filterCalendar(
            econ,
            calendarCurrencies(providerId, symbol, info, appearance.calScope),
            appearance
          )
        : undefined,
    [calOn, econ, providerId, symbol, info, appearance]
  )

  const backtest = useBacktest(marksKey(profileId, providerId, symbol, timeframe))
  const backtestMarks = shownMarks(backtest)
  const patternTrades = usePatternTrades(providerId, symbol, timeframe) // Patterns backtest, "Show on chart"
  // Orders of the active paper trading portfolio on this symbol, drawn with the backtest marks
  const [paperRaw] = usePref<unknown>('paper', null)
  const [paperHidden, setPaperHidden] = usePref<boolean>(PAPER_MARKS_HIDDEN_PREF, false)
  const [paperRemoved, setPaperRemoved] = usePref<boolean>(PAPER_MARKS_REMOVED_PREF, false) // trash of the legend / "Show on chart" of the panel
  const paperState = useMemo(() => sanitizePaper(paperRaw), [paperRaw])
  const tradeMarks = useMemo(() => {
    if (paperRemoved) return backtestMarks
    const pf = paperState.portfolios.find((p) => p.id === paperState.active)
    const fmt = (v: number, max: number): string =>
      v.toLocaleString('en-US', { maximumFractionDigits: max })
    const paper: TradeMark[] = (pf?.trades ?? [])
      .filter((tr) => tr.providerId === providerId && tr.symbol === symbol)
      .map((tr) => ({
        time: Math.floor(tr.t / 1000),
        kind: 'entry' as const,
        dir: tr.side === 'buy' ? ('long' as const) : ('short' as const),
        paper: tr.side,
        text: `${tr.side === 'buy' ? 'B' : 'S'} ${fmt(tr.qty * tr.price, 0)}$\n@${tr.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: tr.price < 1 ? 6 : 2 })}`
      }))
    return paper.length === 0
      ? backtestMarks
      : [...backtestMarks, ...paper].sort((a, b) => a.time - b.time)
  }, [backtestMarks, paperState, paperRemoved, providerId, symbol])

  // Symbols stacked on this chart. Their bars are loaded apart, on the same timeframe.
  const compare = useCompare(profileId, ready, cell, reloadKey)
  const compareBars = useCompareBars(compare.list, timeframe)

  // The watchlist (or anywhere else) asking the active chart to compare a symbol
  useEffect(() => {
    if (!active) return
    return onCompareRequest((pid, sym) => compare.add(pid, sym))
  }, [active, compare])

  const compareLines = useMemo(
    () =>
      // a compared symbol is a line in time: none on bricks (its own bars would stand between them)
      (timeBased ? compare.list : []).map((c) => ({
        id: c.id,
        symbol: c.symbol,
        color: c.color,
        width: c.width,
        visible: c.visible,
        candles: compareBars[c.id] ?? NO_CANDLES
      })),
    [compare.list, compareBars, timeBased]
  )
  // Comparing only makes sense in percent: the scale is forced while at least one symbol is stacked
  const comparing = timeBased && compare.list.some((c) => c.visible)
  // An on-chain oscillator does not take the log scale of the candles. The scale picked on such a chart is its own,
  // forgotten with the symbol: the shared one is never written, so the next ticker finds it as it was.
  const linear = providerId === 'onchain' && onchainMetric(symbol.toLowerCase())?.linear === true
  const [ownScale, setOwnScale] = useState<{ symbol: string; kind: PriceScaleKind } | null>(null)
  if (ownScale && (!linear || ownScale.symbol !== symbol)) setOwnScale(null)
  // A browser that loads the page again (lib/keptView.ts)
  useKeptView(
    `cell:${cell}`,
    ready,
    () => ({
      currency,
      gexOn,
      ownScale,
      rate: live.rate,
      indicatorsHidden: indicators.hiddenAll,
      drawingsHidden: drawings.hidden,
      hideLocked: drawings.hideLocked
    }),
    (kept) => {
      const own = asRecord(kept.ownScale)
      if (CURRENCIES.some((c) => c.code === kept.currency)) setCurrency(kept.currency as string)
      if (own.symbol === symbol && isPriceScaleKind(own.kind))
        setOwnScale({ symbol, kind: own.kind })
      if (kept.rate === null || isRefreshRate(kept.rate)) live.setRate(kept.rate)
      setGexOn(kept.gexOn === true)
      indicators.setHiddenAll(kept.indicatorsHidden === true)
      drawings.setHideLocked(kept.hideLocked === true)
      drawings.setHidden(kept.drawingsHidden === true)
    }
  )
  const changeScale = useCallback(
    (kind: PriceScaleKind): void =>
      linear ? setOwnScale({ symbol, kind }) : onScaleModeChange(kind),
    [linear, symbol, onScaleModeChange]
  )
  const effectiveScale = comparing ? 'percent' : (ownScale?.kind ?? scaleFor(scaleMode, linear))
  useEffect(() => {
    if (!active || !linear) return
    return onScaleRequest((change) => changeScale(change(effectiveScale)))
  }, [active, linear, changeScale, effectiveScale])

  // number of bars shown while replaying (the bars up to the replay time)
  const replayCount = replay && replay.phase === 'on' ? barsUpTo(replay.time) : candles.length
  const chartCandles = useMemo(
    () => (replayOn ? candlesShown.slice(0, replayCount) : candlesShown),
    [candlesShown, replayOn, replayCount]
  )
  // During a replay the trades after the last played bar are still to come
  const replayEnd = replayOn ? chartCandles[chartCandles.length - 1]?.time : undefined
  const playedMarks = useMemo(
    () => (replayEnd === undefined ? tradeMarks : tradeMarks.filter((tr) => tr.time <= replayEnd)),
    [tradeMarks, replayEnd]
  )
  // A panel asks for a date (lib/chartFocus.ts): older pages are loaded until it is there, then the chart centers it
  const [focus, setFocus] = useState<ChartFocus | null>(null)
  // one asked for another view is dropped (before the next effect, which may take the one waiting for this symbol)
  useEffect(() => setFocus(null), [providerId, symbol, timeframe]) // one asked for another view is dropped
  useEffect(
    () => (hidden ? undefined : onChartFocus(providerId, symbol, setFocus)),
    [hidden, providerId, symbol]
  )
  const focusTime = focus && chartCandles[0]?.time <= focus.time ? focus.time : null
  useEffect(() => {
    if (!focus || candles.length === 0 || loadingMore) return
    if (candles[0].time > focus.time && hasMore() && candles.length < MAX_BACKTEST_BARS)
      void loadMore(focus.time)
    // the chart has just centered it (its effects run before this one), or the source does not go back that far
    else if (focusTime !== null || candles[0].time > focus.time) setFocus(null)
  }, [focus, focusTime, candles, loadingMore, loadMore, hasMore])
  const replayStep = useCallback(
    (delta: 1 | -1): void => {
      setReplay((r) => {
        if (!r || r.phase !== 'on' || candles.length === 0) return r
        const idx = Math.min(candles.length - 1, Math.max(0, barsUpTo(r.time) - 1 + delta)) // index of the new last bar
        const atEnd = idx >= candles.length - 1
        return { ...r, time: candles[idx].time, playing: r.playing && !atEnd }
      })
    },
    [candles, barsUpTo]
  )
  // Playing: one bar every 1 / speed seconds
  useEffect(() => {
    if (!replay || replay.phase !== 'on' || !replay.playing) return
    const id = window.setInterval(() => replayStep(1), 1000 / replay.speed)
    return () => window.clearInterval(id)
  }, [replay?.phase, replay?.playing, replay?.speed, replayStep]) // eslint-disable-line react-hooks/exhaustive-deps
  // Another symbol, timeframe or tab: back to realtime
  useEffect(() => {
    setReplay(null)
  }, [providerId, symbol, timeframe, cell])
  // The view starts over (last bars, Auto scale) when the replay starts and when it ends
  const [viewToken, setViewToken] = useState(0)
  const [enlargeToken, setEnlargeToken] = useState(0) // "enlarge the chart" button
  const [canEnlarge, setCanEnlarge] = useState(false)
  const [recenterToken, setRecenterToken] = useState(0) // "jump to the latest bar" button
  const startReplay = useCallback((time: number): void => {
    setReplay({ phase: 'on', time, playing: false, speed: 2 })
    setViewToken((v) => v + 1)
  }, [])
  const exitReplay = useCallback((): void => {
    catchUp() // with the bars that came meanwhile
    setReplay(null)
    setViewToken((v) => v + 1)
  }, [catchUp])
  const askReplay = useCallback((): void => {
    catchUp()
    setReplay({ phase: 'pick', time: 0, playing: false, speed: 2 })
  }, [catchUp])

  useEffect(() => {
    actionRef.current = (id) => {
      if (!active) return
      if (id === 'replay') {
        if (replay) exitReplay()
        else if (candles.length >= 2) askReplay()
      } else if (id === 'escape' && replay?.phase === 'pick') {
        setReplay(null)
      } else if (id.startsWith('tool:')) {
        drawings.setTool(id.slice(5) as Parameters<typeof drawings.setTool>[0])
      } else if (id === 'undo') {
        drawings.undo()
      } else if (id === 'redo') {
        drawings.redo()
      }
    }
  })

  const { loading, error, warnings } = series
  const showWarnings = !loading && !loadingMore && !error && warnings.length > 0
  // tab bar notice: a short loading text, or the error and warnings behind a ⚠
  const statusBusy = loading ? t('loading') : loadingMore ? t('loadingHistory') : null
  const statusError =
    capOn && cap.error !== null ? t('capNone') : error ? `${t('loadError')}: ${error}` : null
  const statusWarnings = useMemo(
    () => (showWarnings ? warnings.map(warningText) : []),
    [showWarnings, warnings]
  )

  // Legend title: SYMBOL · Full name · timeframe  (change the ' · ' here to use another separator)
  // A calculated symbol is a whole expression: it is shown without the source in front of every leg
  const shown = useMemo(() => symbolLabel(providerId, symbol), [providerId, symbol])
  const title = [shown, info?.name, timeframeLabel(timeframe as Timeframe)]
    .filter(Boolean)
    .join(' · ')

  return (
    <div
      className={
        'chart-cell' +
        (multi ? ' multi' : '') +
        (multi && active ? ' active' : '') +
        (dropping ? ' dropping' : '') +
        (maximized ? ' maximized' : '')
      }
      onPointerDownCapture={() => {
        if (!active) onFocus(index)
      }}
      // double-click on the legend (the strip at the top left, where the title and the values are) enlarges or restores the chart
      onDoubleClick={(e) => {
        if (!multi) return
        const r = e.currentTarget.getBoundingClientRect()
        if (e.clientY - r.top < 28 && e.clientX - r.left < r.width - 110) onToggleMaximize(index)
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_SYMBOL)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        if (!dropping) setDropping(true)
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => {
        setDropping(false)
        const dropped = readDraggedSymbol(e.dataTransfer)
        if (!dropped) return
        e.preventDefault()
        onFocus(index)
        // a type that comes with the symbol (a line for an on-chain series) lasts only while that symbol is shown
        const forced =
          dropped.chartType && dropped.chartType !== chartType
            ? { chartType: dropped.chartType, typeBefore: config.typeBefore ?? chartType }
            : {}
        onChange(index, { providerId: dropped.providerId, symbol: dropped.symbol, ...forced })
      }}
    >
      {!online && <div className="offline-bubble">⚠ {t('offlineNote')}</div>}
      {online && live.error?.includes(RATE_LIMITED) && (
        <div className="offline-bubble">⚠ {live.error}</div>
      )}
      {gexOn && active && gex.supported && (
        <KeyBanner feature="options" onClose={() => setGexOn(false)} />
      )}
      {/* one at a time: both sit in the same corner */}
      {providerId === 'iex' && active && !keyHintClosed && !gexOn && (
        <KeyBanner feature="stocksLive" onClose={() => setKeyHintClosed(true)} />
      )}
      {candles.length === 0 && (loading || error) && (
        <ChartEmpty error={error} loading={loading} onRetry={series.reload} />
      )}
      <Chart
        cellId={cell}
        candles={chartCandles}
        dayOf={dayOf}
        alertLevels={alertLevels}
        rawPrices={unit === ''}
        followLast={replayOn}
        viewToken={viewToken}
        recenterToken={recenterToken}
        enlargeToken={enlargeToken}
        onCanEnlarge={setCanEnlarge}
        focusTime={focusTime}
        onPickTime={replay?.phase === 'pick' ? startReplay : undefined}
        chartType={chartType}
        theme={theme}
        scaleMode={effectiveScale}
        invertScale={invertScale}
        onScaleModeChange={changeScale}
        onInvertChange={onInvertChange}
        events={events}
        calendar={calendar}
        compares={compareLines}
        onCompareChange={(id, patch) => compare.update(id, patch)}
        onCompareRemove={(id) => compare.remove(id)}
        trades={playedMarks}
        backtest={backtest}
        patternTrades={timeBased ? patternTrades : NO_TRADES}
        paperHidden={paperHidden}
        onPaperToggle={() => setPaperHidden(!paperHidden)}
        paperPortfolios={paperState.portfolios.map((p) => ({ id: p.id, name: p.name }))}
        paperActive={paperState.active}
        onPaperActive={(id) => void changePaper((cur) => ({ ...cur, active: id }))}
        onPaperRemove={() => {
          // the legend trash: the marks leave every chart; the message says where to bring them back
          void askConfirm(t('paperMarksRemoveConfirm'), {
            yes: t('paperMarksRemoveYes'),
            danger: false
          }).then((ok) => {
            if (ok) setPaperRemoved(true)
          })
        }}
        orderTarget={providerId === CALC_PROVIDER ? undefined : { providerId, symbol }}
        capMode={{ on: capOn, onChange: setCapOn }}
        currency={
          <CurrencyPicker
            base={baseCurrency}
            value={currency}
            onChange={setCurrency}
            busy={money.busy}
          />
        }
        indicators={chartIndicators}
        volume={chartVolume}
        timeframe={timeframe}
        resetKey={seriesKey}
        title={title}
        logo={logo}
        watermark={`${providerId}:${shown}`}
        sourceId={providerId}
        announcedDelay={info?.delayMin}
        source={providerId === CALC_PROVIDER ? t('calcSource') : provider?.name}
        onNeedMoreHistory={needMore}
        ready={ready}
        liveUpdate={replay ? null : liveUpdate}
        drawings={chartDrawings}
        syncId={multi ? `cell${index}` : ''}
        shortTitle={multi ? `${shown} · ${timeframeLabel(timeframe as Timeframe)}` : undefined}
        syncCrosshair={sync.crosshair}
        syncTime={sync.time}
        syncRange={sync.range}
        actionsActive={active}
        weekend={!replay && isWeekend(providerId, symbol)}
        holiday={!replay && clock?.day?.kind === 'holiday' ? clock.day.name : undefined}
        marketOpen={!clock || clock.session === 'regular'}
        sessionClock={isIntraday(timeframe) ? market : null}
        extQuote={extQuote}
        // the button stays in place on a daily chart (greyed): it used to vanish, which looked like a bug
        sessionSwitch={hasExtendedBars(providerId) && isUsEquity(providerId, symbol)}
        sessionSwitchOff={!isIntraday(timeframe)}
        // the levels are in the symbol's own currency
        gex={currency === null ? gex.draw : null}
      />
      {replay && (
        <ReplayBar
          replay={replay}
          atStart={replayCount <= 1}
          atEnd={replayCount >= candles.length}
          hidden={candles.length - replayCount}
          onTogglePlay={() => setReplay((r) => (r ? { ...r, playing: !r.playing } : r))}
          onStep={replayStep}
          onSpeed={(speed) => setReplay((r) => (r ? { ...r, speed } : r))}
          onExit={exitReplay}
        />
      )}
      <div className="cell-tools" ref={keepHeadRoom}>
        {multi && (
          <div className="cell-badge" title={`${provider?.name ?? providerId} · ${symbol}`}>
            {shown} · {timeframeLabel(timeframe as Timeframe)}
          </div>
        )}
        {timeBased && (
          <CompareButton providers={providers} onPick={(pid, sym) => compare.add(pid, sym)} />
        )}
        {canEnlarge && (
          <button
            className="cell-max"
            title={t('enlargeChartTip')}
            aria-label={t('enlargeChartTip')}
            onClick={() => setEnlargeToken((n) => n + 1)}
          >
            <EnlargeHeightIcon />
          </button>
        )}
        <button
          className="cell-max"
          title={t('recenterTip')}
          onClick={() => setRecenterToken((n) => n + 1)}
        >
          ⇥
        </button>
        {multi && (
          <button
            className={'cell-max' + (maximized ? ' on' : '')}
            title={maximized ? t('restoreCell') : t('maximizeCell')}
            onClick={() => onToggleMaximize(index)}
          >
            {maximized ? '⤡' : '⤢'}
          </button>
        )}
      </div>
      {active &&
        slots.replay &&
        createPortal(
          <button
            type="button"
            className={'icon-btn bar-icon' + (replay ? ' on' : '')}
            title={withKeys(t('replayTip'), keyOf('replay'))}
            aria-label={t('cpReplay')}
            aria-pressed={replay !== null}
            disabled={candles.length < 2}
            onClick={() => (replay ? exitReplay() : askReplay())}
          >
            <ReplayIcon />
          </button>,
          slots.replay
        )}
      {active &&
        backtest &&
        slots.replay &&
        createPortal(<StrategyMarksButton backtest={backtest} />, slots.replay)}
      {active &&
        slots.gex &&
        createPortal(
          <GexButton
            on={gexOn}
            onToggle={() => setGexOn((v) => !v)}
            supported={gex.supported}
            busy={gex.busy}
            error={gex.error !== null}
            title={gexTitle}
            style={gexStyle}
            onStyle={setGexStyle}
          />,
          slots.gex
        )}
      {active &&
        slots.live &&
        createPortal(
          <LiveControl providerId={providerId} rate={live.rate} onChange={live.setRate} />,
          slots.live
        )}
      {active &&
        slots.indicators &&
        createPortal(
          <IndicatorsButton indicators={indicators} volume={volume} />,
          slots.indicators
        )}
      {active &&
        slots.status &&
        createPortal(
          <StatusNotice
            busy={statusError === null ? statusBusy : null}
            error={statusError}
            warnings={statusWarnings}
          />,
          slots.status
        )}
      {active &&
        slots.tools &&
        createPortal(
          <DrawingToolbar
            drawings={drawings}
            indicators={indicators}
            intraday={isIntraday(timeframe)}
            lastPrice={candlesShown[candlesShown.length - 1]?.close}
            disabled={!timeBased}
          />,
          slots.tools
        )}
    </div>
  )
}

// memo: the active chart publishes its indicators to the app (which re-renders), this must not make every chart render again
// The liquidation heatmap has no bars, drawings or indicators: its cell is apart, so that no data is requested for it
function ChartCell(props: ChartCellProps): React.JSX.Element {
  if (isLiqHeat(props.config.providerId, props.config.symbol)) {
    return (
      <>
        <LiqHeatmapCell
          index={props.index}
          multi={props.multi}
          onFocus={props.onFocus}
          onChange={props.onChange}
          onToggleMaximize={props.onToggleMaximize}
        />
        {props.active && props.slots.tools && createPortal(<DisabledToolbar />, props.slots.tools)}
      </>
    )
  }
  return <ChartCellInner {...props} />
}

export default memo(ChartCell)
