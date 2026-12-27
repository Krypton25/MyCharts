import OnlineSwitch from './components/OnlineSwitch'
import PerformanceSwitch from './components/PerformanceSwitch'
import { setOnlineLocal } from './lib/online'
import { usePref } from './lib/usePref'
import { forgetKeptView, useKeptView } from './lib/keptView'
import { useTopBarView } from './lib/topBarView'
import { onPrefShared, resetSharedPrefs, setPrefShared, tellNotRead } from './lib/prefsBus'
import { DEFAULT_QUICK_KEYS, TF_QUICK_KEYS, cleanQuickKeys, digitAt } from './lib/tfQuickKeys'
import MarketOverview from './components/MarketOverview'
import ErrorBoundary from './components/ErrorBoundary'
import type { OverviewTabId } from '../../shared/marketOverview'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ChartCell, { type CellSlots } from './components/ChartCell'
import GridButton from './components/GridButton'
import ServerButton from './components/ServerButton'
import { onPriceAlertRequest } from './lib/alertDraft'
import { onScriptEditRequest } from './lib/scriptEditRequest'
import { CALC_PROVIDER } from '../../shared/expr'
import { sanitizeLocaleSettings, setLocaleSettings } from './lib/localeSettings'
import { applyAppearance, loadAppearance, setAppearance, useAppearance } from './lib/appearance'
import { isSettingsBlock, type SettingsBlock } from './lib/settingsBlocks'
import SettingsMenuHost from './components/SettingsMenuHost'
import type { StyleLook } from './lib/styleTemplates'
import ProfileMenu from './components/ProfileMenu'
import { useUiScale } from './lib/uiScale'
import { isPriceScaleKind, requestScale, type PriceScaleKind } from './lib/priceScale'
import { setExtendedHoursLocal } from './lib/extendedHours'
import { setPerformanceModeLocal } from './lib/performanceMode'
import TabStrip from './components/TabStrip'
import StatusBar from './components/StatusBar'
import TabBarsMenu from './components/TabBarsMenu'
import {
  addBar,
  removeBar,
  renameBar,
  sanitizeTabBars,
  switchBar,
  type TabBars
} from './lib/tabBars'
import { onAction, runAction } from './lib/actions'
import { useAppShortcuts } from './lib/useAppShortcuts'
import { keysFor } from './lib/platform'
import { keyOf, loadShortcuts } from './lib/keymap'
import { addToActiveWatchlist } from './lib/watchlistStore'
import IndicatorsMenu from './components/IndicatorsMenu'
import ToolsMenu from './components/ToolsMenu'
import TemplatesMenu from './components/TemplatesMenu'
import SettingsDialog from './components/SettingsDialog'
import ScrollStrip from './components/ScrollStrip'
import ScriptReviewHost from './components/ScriptReview'
import ConfirmHost, { showNotice } from './components/ConfirmHost'
import { setProviderList } from './lib/useProviders'
import { TermsNotice } from './components/Terms'
import PrebuildBanner, { useBackgroundPrefetch } from './components/PrebuildBanner'
import CommandPalette, { type Command } from './components/CommandPalette'
import { PANELS } from './panels/registry'
import { KIND_LIST } from './lib/drawingKinds'
import SymbolSearch from './components/SymbolSearch'
import Sidebar from './components/Sidebar'
import PhoneBar from './components/PhoneBar'
import { PenIcon } from './components/Icons'
import { usePhone } from './lib/usePhone'
import ConnectionNotice from './components/ConnectionNotice'
import SidePane from './components/SidePane'
import { useSidePane } from './lib/useSidePane'
import { t } from './i18n'
import type { ChartType, ThemeName } from './lib/chartTheme'
import { CHART_TYPE_DEFS, CHART_TYPE_IDS } from './lib/chartTypes'
import ChartTypeMenu from './components/ChartTypeMenu'
import AutoDrawingsButton from './components/AutoDrawingsButton'
import { TIMEFRAME_GROUPS, timeframeLabel } from './lib/timeframes'
import { isServed, isTimeframeName } from '../../shared/timeframes'
import TimeframeBar from './components/TimeframeBar'
import type { ProviderInfo, Timeframe } from '../../shared/types'
import type { ProfilesResponse, ProfilesState } from '../../shared/profiles'
import { activePrefKey, defaultActiveIndicators, sanitizeActive } from './lib/useIndicatorManager'
import { volumePrefKey } from './lib/useVolumeSettings'
import { comparePrefKey } from './lib/useCompare'
import { capModePrefKey } from './lib/useMarketCap'
import { newId } from '../../shared/newId'
import { useIndicatorsApi } from './lib/indicatorsStore'
import { useTemplates, type SaveResult } from './lib/useTemplates'
import {
  GRID_PRESETS,
  MAX_CELLS,
  MAX_TABS,
  addTab,
  duplicateTab,
  forgottenCellKeys,
  applyChange,
  cellCount,
  cellKey,
  patchActiveLayout,
  patchCell,
  resizeLayout,
  sanitizeWorkspace,
  type CellConfig,
  type LayoutState,
  type LayoutTemplate,
  type SyncFlags,
  type Workspace,
  type WorkspaceTab
} from './lib/layoutState'
import { useAlertEvents } from './lib/useAlertEvents'
import { onAgentPanelRequest, useAgentBridge } from './lib/agentBridge'
import logo from './assets/logo.svg'
import { BUILTIN_SCRIPTS } from './lib/indicatorLibrary'
import { EDITION } from '../../shared/edition'

// Symbol shown when switching to a source (the last symbol used on each source is remembered)
const DEFAULT_SYMBOLS: Record<string, string> = {
  binance: 'BTCUSDT',
  binancefutures: 'BTCUSDT',
  hyperliquid: 'BTC',
  bitstamp: 'BTCUSD',
  ecb: 'EURUSD',
  bybit: 'BTCUSDT',
  okx: 'BTC-USDT',
  equities: 'AAPL',
  twelvedata: 'AAPL',
  alpaca: 'AAPL',
  iex: 'AAPL'
}
const DEFAULT_PROVIDER = EDITION.start.providerId
const DEFAULT_CELL: CellConfig = {
  id: '',
  providerId: DEFAULT_PROVIDER,
  symbol: EDITION.start.symbol,
  timeframe: '1d',
  chartType: 'candles'
}

const THEME_NAMES: ThemeName[] = ['oled', 'dark', 'lightgray', 'light', 'sepia']
const CHART_TYPE_NAMES: ChartType[] = CHART_TYPE_IDS

// Returns `value` if it is one of the allowed strings, otherwise the fallback
function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback
}

// Saves one preference in the active profile (fire and forget)
function savePref(key: string, value: unknown): void {
  void window.api.prefs.set({ key, value })
}

function GearIcon(): React.JSX.Element {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <circle cx="12" cy="12" r="8" strokeWidth="3.3" strokeDasharray="3.14 3.14" />
      <circle cx="12" cy="12" r="6.6" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="2.6" strokeWidth="2" />
    </svg>
  )
}

// Left pane of the market overview (open / closed)
function PanelIcon(): React.JSX.Element {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M9.5 4v16" />
    </svg>
  )
}

const TEMPLATE = {} // origin of what a layout template writes (lib/prefsBus.ts)

function App(): React.JSX.Element {
  const [providers, setOwnProviders] = useState<ProviderInfo[]>([])
  const setProviders = useCallback((list: ProviderInfo[]): void => {
    setOwnProviders(list)
    setProviderList(list) // the searches of the panels
  }, [])
  const [workspace, setWorkspace] = useState<Workspace>(() =>
    sanitizeWorkspace(undefined, DEFAULT_CELL)
  )
  const [tabBars, setTabBars] = useState<TabBars>(() => sanitizeTabBars(undefined)) // sets of tabs (lib/tabBars.ts)
  const [reloadKey, setReloadKey] = useState(0) // changes when the saved settings of the charts were replaced
  const [uiScale, setUiScale] = useUiScale() // sets the zoom variables of the bars, panels and legend
  useBackgroundPrefetch() // keeps the local copy of the Auto lists up to date at the chosen rate
  const [theme, setTheme] = useState<ThemeName>('dark')
  const [scaleMode, setScaleMode] = useState<PriceScaleKind>('log')
  const pickScale = useCallback((change: (m: PriceScaleKind) => PriceScaleKind): void => {
    if (!requestScale(change)) setScaleMode(change)
  }, [])
  const [invertScale, setInvertScale] = useState(false)
  const appearance = useAppearance()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsFocus, setSettingsFocus] = useState<SettingsBlock>() // block the Settings open at
  // Right-click menus (lib/settingsBlocks.ts), chart right-click menu > Style, sound button of the Alerts panel
  useEffect(
    () =>
      onAction((id) => {
        if (!id.startsWith('settings:')) return
        const block = id.slice('settings:'.length)
        setSettingsFocus(isSettingsBlock(block) ? block : undefined)
        setSettingsOpen(true)
      }),
    []
  )
  const [paletteOpen, setPaletteOpen] = useState(false) // Ctrl+K
  const [maximizedCell, setMaximizedCell] = useState<number | null>(null) // a chart enlarged over the whole grid
  const toggleMaximize = useCallback(
    (n: number) => setMaximizedCell((m) => (m === n ? null : n)),
    []
  ) // stable: ChartCell is memoised
  const [ready, setReady] = useState(false) // true once the active profile's preferences are loaded
  const [canSave, setCanSave] = useState(false) // false when they could not be read: the defaults must not replace them
  const [profiles, setProfiles] = useState<ProfilesState | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const lastSymbolsRef = useRef<Record<string, string>>({})

  // Where the active chart puts its controls (top bar, drawing toolbar)
  const [slotReplay, setSlotReplay] = useState<HTMLElement | null>(null)
  const [slotGex, setSlotGex] = useState<HTMLElement | null>(null)
  const [slotLive, setSlotLive] = useState<HTMLElement | null>(null)
  const [slotIndicators, setSlotIndicators] = useState<HTMLElement | null>(null)
  const [slotStatus, setSlotStatus] = useState<HTMLElement | null>(null)
  const [slotTools, setSlotTools] = useState<HTMLElement | null>(null)
  const slots = useMemo<CellSlots>(
    () => ({
      replay: slotReplay,
      gex: slotGex,
      live: slotLive,
      indicators: slotIndicators,
      status: slotStatus,
      tools: slotTools
    }),
    [slotReplay, slotGex, slotLive, slotIndicators, slotStatus, slotTools]
  )

  const profileId = profiles?.activeId ?? null
  useAgentBridge({ workspace, setWorkspace, providers }) // AI agents read and change the charts (lib/agentBridge.ts)
  const templates = useTemplates()
  const activeIndicators = useIndicatorsApi() // indicators of the active chart (published by it)

  // A tab holds a whole grid; everything below works on the grid of the open tab
  const layout = workspace.tabs[workspace.active]?.layout ?? workspace.tabs[0].layout
  const setLayout = useCallback(
    (fn: (l: LayoutState) => LayoutState): void => setWorkspace((w) => patchActiveLayout(w, fn)),
    []
  )
  const count = cellCount(layout)
  useEffect(() => setMaximizedCell(null), [workspace.active]) // another tab shows its whole grid
  const phone = usePhone() // web client on a phone: one chart, panels as full-screen sheets (css/phone.css)
  const [drawOpen, setDrawOpen] = useState(false) // phone: the drawing toolbar shown over the left of the chart
  // the enlarged chart goes back to the grid when the layout loses it (fewer cells, a single one)
  useEffect(() => {
    if (maximizedCell !== null && (count < 2 || maximizedCell >= count)) setMaximizedCell(null)
  }, [count, maximizedCell])
  useKeptView(
    'app',
    ready,
    () => ({ maximizedCell, drawOpen }),
    (kept) => {
      if (typeof kept.maximizedCell === 'number') setMaximizedCell(kept.maximizedCell)
      setDrawOpen(kept.drawOpen === true)
    }
  )
  // The effects of the charts run before this one: each has taken what the last page left
  useEffect(() => {
    if (ready) forgetKeptView()
  }, [ready])
  const activeCell = layout.cells[layout.active]
  const { providerId, symbol, timeframe, chartType } = activeCell
  const provider = providers.find((p) => p.id === providerId) ?? null
  const { activePanel, setActivePanel, paneWidth, setPaneWidth } = useSidePane(ready, profileId)
  // "Add alert" in the chart's right-click menu: the Alerts panel opens and takes the price
  useEffect(() => onPriceAlertRequest(() => setActivePanel('alerts')), [setActivePanel])
  // A section of the Auto watchlists asked for from elsewhere (lib/autoReveal.ts)
  useEffect(
    () =>
      onAction((id) => {
        if (id === 'panel:watchlists') setActivePanel('watchlists')
      }),
    [setActivePanel]
  )
  // The <> of an indicator legend: the Pine editor opens on its script
  useEffect(() => onScriptEditRequest(() => setActivePanel('pine')), [setActivePanel])
  // The AI agent button of the drawing toolbar opens / closes its panel
  useEffect(
    () => onAgentPanelRequest(() => setActivePanel((cur) => (cur === 'agent' ? null : 'agent'))),
    [setActivePanel]
  )

  // Puts a profile's saved preferences into the UI state (missing or invalid values = defaults)
  const applyPrefs = useCallback((prefs: Record<string, unknown>, provs: ProviderInfo[]): void => {
    const rawProvider = prefs.providerId
    // `calc` is a real source of the main process, but it is not in the list (nothing to search there)
    const known = (id: unknown): id is string =>
      typeof id === 'string' &&
      (id === CALC_PROVIDER || provs.length === 0 || provs.some((p) => p.id === id))
    const pid = known(rawProvider) ? rawProvider : DEFAULT_PROVIDER

    const last: Record<string, string> = {}
    const rawLast = prefs.lastSymbols
    if (typeof rawLast === 'object' && rawLast !== null) {
      for (const [k, v] of Object.entries(rawLast)) {
        if (typeof v === 'string' && v) last[k] = v
      }
    }
    lastSymbolsRef.current = last

    setLocaleSettings(sanitizeLocaleSettings(prefs.localeSettings)) // dates and numbers everywhere
    setAppearance(loadAppearance(prefs.appearance)) // grid, candle colours, watermark, axis labels
    void window.api.app.getSettings().then((s) => {
      setExtendedHoursLocal(s.extendedHours) // pre-market / after-hours
      setOnlineLocal(s.online) // Main: Online / Offline
      setPerformanceModeLocal(s.performanceMode) // ⚡
    })
    setTheme(oneOf(prefs.theme, THEME_NAMES, 'dark'))
    // 'logScale' is what profiles written before the three modes existed hold
    setScaleMode(
      isPriceScaleKind(prefs.scaleMode)
        ? prefs.scaleMode
        : prefs.logScale === false
          ? 'regular'
          : 'log'
    )
    setInvertScale(prefs.invertScale === true)
    loadShortcuts(prefs.shortcuts) // keyboard shortcuts changed in Settings
    // A profile saved before the grid existed has one chart made of these preferences
    const legacy: CellConfig = {
      id: '',
      providerId: pid,
      symbol: last[pid] ?? DEFAULT_SYMBOLS[pid] ?? DEFAULT_SYMBOLS[DEFAULT_PROVIDER],
      timeframe: isTimeframeName(prefs.timeframe) ? prefs.timeframe : '1d',
      chartType: oneOf(prefs.chartType, CHART_TYPE_NAMES, 'candles')
    }
    // `workspace` holds the tabs; a profile saved before they existed has a single `layout`
    const loaded = sanitizeWorkspace(prefs.workspace, legacy, prefs.layout)
    setTabBars(sanitizeTabBars(prefs.tabBars))
    // A source that does not exist anymore: back to the default one
    setWorkspace({
      ...loaded,
      tabs: loaded.tabs.map((tb) => ({
        ...tb,
        layout: {
          ...tb.layout,
          cells: tb.layout.cells.map((c) =>
            known(c.providerId)
              ? c
              : { ...c, providerId: DEFAULT_PROVIDER, symbol: DEFAULT_SYMBOLS[DEFAULT_PROVIDER] }
          )
        }
      }))
    })
  }, [])

  // The included scripts may run from a remote client (main/indicators/scriptTrust.ts): only this window can say which they are
  useEffect(() => {
    if (!window.api.remote) window.api.trustScripts(BUILTIN_SCRIPTS.map((s) => s.code))
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    // the buttons of Windows over the tab bar take its colours
    if (window.api.remote) return
    const css = getComputedStyle(document.documentElement)
    window.api.app.titleBar({
      color: css.getPropertyValue('--bg').trim(),
      symbolColor: css.getPropertyValue('--text').trim()
    })
  }, [theme])

  // Startup: sources, profile list and the active profile's preferences, all before the first data load. Each one can
  // fail alone (a browser on a bad line): the others are still used.
  useEffect(() => {
    let cancelled = false
    const start = async (): Promise<void> => {
      const [provs, profRes, prefsRes] = await Promise.all([
        window.api.listProviders().catch((): ProviderInfo[] => []),
        window.api.profiles
          .list()
          .catch((e: unknown): ProfilesResponse => ({ ok: false, error: String(e) })),
        window.api.prefs.get()
      ])
      if (cancelled) return
      setProviders(provs)
      if (profRes.ok) setProfiles(profRes.state)
      if (!profRes.ok) setProfileError(profRes.error)
      if (!prefsRes.ok) {
        setProfileError(prefsRes.error)
        showNotice(t('profileNotRead').replace('{e}', prefsRes.error))
      }
      applyPrefs(prefsRes.ok ? prefsRes.prefs : {}, provs)
      setCanSave(prefsRes.ok)
      setReady(true)
      if (prefsRes.ok && !window.api.remote)
        for (const key of forgottenCellKeys(prefsRes.prefs)) savePref(key, undefined)
      // no source list: the charts have nothing to choose from until it comes
      for (let list = provs; list.length === 0 && !cancelled;) {
        await new Promise((r) => window.setTimeout(r, 3000))
        list = await window.api.listProviders().catch((): ProviderInfo[] => [])
        if (!cancelled) setProviders(list)
      }
    }
    void start()
    return () => {
      cancelled = true
    }
  }, [applyPrefs])
  // A change that the database refused (disk full, value too big) would otherwise only show at the next start
  useEffect(() => {
    let told = 0
    return window.api.prefs.onError((_key, error) => {
      if (Date.now() - told < 10_000) return
      told = Date.now()
      showNotice(t('prefNotSaved').replace('{e}', error))
    })
  }, [])

  // A damaged file of the profiles was replaced
  const notice = window.api.remote ? undefined : profiles?.notice
  useEffect(() => {
    if (notice) showNotice(notice)
  }, [notice])

  // The profile is applied and drawn: the splash screen can give way to the window (main/splash.ts)
  useEffect(() => {
    if (!ready || window.api.remote) return
    const id = requestAnimationFrame(() => requestAnimationFrame(() => window.api.app.ready()))
    return () => cancelAnimationFrame(id)
  }, [ready])

  // Appearance, dates and numbers changed from another screen (docs/sync.md)
  useEffect(
    () =>
      onPrefShared((key, value) => {
        if (key === 'appearance') setAppearance(loadAppearance(value))
        else if (key === 'localeSettings') setLocaleSettings(sanitizeLocaleSettings(value))
      }),
    []
  )

  // Save preferences whenever they change (after the initial load)
  useEffect(() => {
    if (canSave) savePref('theme', theme)
  }, [canSave, theme])
  useEffect(() => {
    if (canSave) savePref('scaleMode', scaleMode)
  }, [canSave, scaleMode])
  useEffect(() => {
    if (canSave) savePref('invertScale', invertScale)
  }, [canSave, invertScale])

  // Keys 1 to 9, then 0: the timeframes numbered in the menu of the timeframe bar
  const [topBarView] = useTopBarView()
  const [savedQuickTf] = usePref<Timeframe[]>(TF_QUICK_KEYS, DEFAULT_QUICK_KEYS)
  const quickTf = useMemo(() => cleanQuickKeys(savedQuickTf), [savedQuickTf])
  // The last tabs closed one by one, to open them again (their indicators stay saved under the ids of their charts)
  const tabsRef = useRef(workspace.tabs)
  const closedTabs = useRef<{ tab: WorkspaceTab; index: number }[]>([])
  useEffect(() => {
    const before = tabsRef.current
    tabsRef.current = workspace.tabs
    if (workspace.tabs.length !== before.length - 1) return
    const index = before.findIndex((x) => !workspace.tabs.some((y) => y.id === x.id))
    if (index >= 0)
      closedTabs.current = [...closedTabs.current, { tab: before[index], index }].slice(-10)
  }, [workspace.tabs])
  const reopenTab = (): void => {
    const last = closedTabs.current.pop()
    if (last && workspace.tabs.length < MAX_TABS)
      setWorkspace((w) => ({
        tabs: [...w.tabs.slice(0, last.index), last.tab, ...w.tabs.slice(last.index)],
        active: Math.min(last.index, w.tabs.length)
      }))
  }
  useEffect(() => {
    if (canSave) savePref('workspace', workspace)
  }, [canSave, workspace])
  useEffect(() => {
    if (canSave) savePref('tabBars', tabBars)
  }, [canSave, tabBars])
  useEffect(() => {
    if (!canSave) return
    lastSymbolsRef.current[providerId] = symbol
    savePref('lastSymbols', { ...lastSymbolsRef.current })
  }, [canSave, providerId, symbol])

  const isSupported = (tf: Timeframe): boolean => !provider || isServed(tf, provider.timeframes)

  // ---------- Changes of the charts ----------
  // A cell asks for a change of its own (e.g. a timeframe its source does not offer)
  const changeCell = useCallback(
    (index: number, patch: Partial<CellConfig>): void => {
      setLayout((l) => patchCell(l, index, patch))
    },
    [setLayout]
  )
  const focusCell = useCallback(
    (index: number): void => {
      setLayout((l) => (l.active === index ? l : { ...l, active: index }))
    },
    [setLayout]
  )

  // Shows a symbol coming from a panel (e.g. a watchlist row) or the search, switching source if needed
  const [overview, setOverview] = usePref<{ open: boolean; tab: OverviewTabId }>('marketOverview', {
    open: false,
    tab: 'us'
  })
  const openSymbol = (pid: string, sym: string): void => {
    const value = sym.trim().toUpperCase()
    if (!value) return
    if (pid !== providerId) lastSymbolsRef.current[providerId] = symbol
    lastSymbolsRef.current[pid] = value
    setLayout((l) => applyChange(l, l.active, { providerId: pid, symbol: value }))
  }
  const setTimeframe = (tf: Timeframe): void =>
    setLayout((l) => applyChange(l, l.active, { timeframe: tf }))
  const setChartType = (type: ChartType): void =>
    setLayout((l) => patchCell(l, l.active, { chartType: type }))
  useAppShortcuts({
    symbol,
    providerId,
    chartCount: count,
    activeChart: layout.active,
    quickTimeframes: quickTf,
    setTimeframe,
    toggleOverview: () => setOverview({ ...overview, open: !overview.open }),
    reopenTab,
    pickScale,
    setWorkspace,
    setActivePanel,
    setPaletteOpen,
    setSettingsOpen,
    setInvertScale,
    setMaximizedCell
  })
  const setSync = (patch: Partial<SyncFlags>): void =>
    setLayout((l) => ({ ...l, sync: { ...l.sync, ...patch } }))

  // Everything the command palette (Ctrl+K) can do, built when it opens
  const paletteCommands = (): Command[] => {
    const out: Command[] = []
    const add = (
      id: string,
      title: string,
      group: string,
      run: () => void,
      keys?: string
    ): void => {
      out.push({ id, title, group, run, keys })
    }
    const gChart = t('cpGroupChart')
    const gNav = t('cpGroupNav')
    add('search', t('cpSearch'), gChart, () => runAction('focusSearch'), keyOf('focusSearch'))
    add(
      'watch',
      t('cpAddWatch'),
      gChart,
      () => void addToActiveWatchlist(providerId, symbol),
      keyOf('watchlist:add')
    )
    add('replay', t('cpReplay'), gChart, () => runAction('replay'), keyOf('replay'))
    add(
      'enlarge',
      t('cpEnlarge'),
      gChart,
      () =>
        count < 2
          ? runAction('enlarge')
          : setMaximizedCell((m) => (m === null ? layout.active : null)),
      keyOf('enlarge')
    )
    if (!phone) {
      // the ⋯ menu of the top bar
      add('calculator', t('toolsCalc'), gChart, () => runAction('calculator'))
      add('capture', t('toolsCapture'), gChart, () => runAction('capture'))
    }
    add('undo', t('toolUndo'), gChart, () => runAction('undo'), 'Ctrl+Z')
    add('redo', t('toolRedo'), gChart, () => runAction('redo'), 'Ctrl+Y')
    add('nav:reset', t('cpReset'), gNav, () => runAction('nav:reset'), 'Home')
    add('nav:zoomIn', t('cpZoomIn'), gNav, () => runAction('nav:zoomIn'), '↑')
    add('nav:zoomOut', t('cpZoomOut'), gNav, () => runAction('nav:zoomOut'), '↓')
    add('scale:regular', t('apScaleRegular'), t('apScale'), () => pickScale(() => 'regular'))
    add(
      'scale:log',
      t('apScaleLog'),
      t('apScale'),
      () => pickScale(() => 'log'),
      keyOf('scale:log')
    )
    add(
      'scale:percent',
      t('apScalePercent'),
      t('apScale'),
      () => pickScale(() => 'percent'),
      keyOf('scale:percent')
    )
    add(
      'scale:invert',
      t('scaleInvert'),
      t('apScale'),
      () => setInvertScale((v) => !v),
      keyOf('scale:invert')
    )
    const quick = quickTf
    for (const g of TIMEFRAME_GROUPS)
      for (const it of g.items)
        if (isSupported(it.value)) {
          const k = quick.indexOf(it.value)
          add(
            `tf:${it.value}`,
            `${t('cpTimeframe')} ${timeframeLabel(it.value)}`,
            t('cpGroupTf'),
            () => setTimeframe(it.value),
            k >= 0 ? digitAt(k) : undefined
          )
        }
    for (const d of CHART_TYPE_DEFS)
      add(`type:${d.id}`, d.label, t('settingsChartType'), () => setChartType(d.id))
    for (const p of PANELS.filter((x) => !(x.desktopOnly && window.api.remote)))
      add(
        `panel:${p.id}`,
        t(p.titleKey),
        t('cpGroupPanel'),
        () => setActivePanel(p.id),
        keyOf(`panel:${p.id}`)
      )
    add(
      'overview',
      t('cpMarketOverview'),
      t('cpGroupPanel'),
      () => setOverview({ ...overview, open: !overview.open }),
      keyOf('overview')
    )
    add(
      'tool:cursor',
      t('toolCursor'),
      t('cpGroupDraw'),
      () => runAction('tool:cursor'),
      keyOf('tool:cursor')
    )
    for (const k of KIND_LIST)
      add(
        `tool:${k.id}`,
        t(k.label),
        t('cpGroupDraw'),
        () => runAction(`tool:${k.id}`),
        keyOf(`tool:${k.id}`)
      )
    for (const g of GRID_PRESETS)
      add(
        `grid:${g.cols}x${g.rows}`,
        `${t('cpGrid')} ${g.cols}×${g.rows}`,
        t('cpGroupLayout'),
        () => setLayout((l) => resizeLayout(l, g.cols, g.rows))
      )
    add('theme', t('themeNext'), t('settingsTheme'), () =>
      setTheme(THEME_NAMES[(THEME_NAMES.indexOf(theme) + 1) % THEME_NAMES.length])
    )
    add('settings', t('settings'), t('cpGroupApp'), () => setSettingsOpen(true), keyOf('settings'))
    return out
  }

  // Opens a symbol in a tab of its own (double-click in a panel), with the chart type that suits it
  const openInTab = (pid: string, sym: string, type?: string): void => {
    const value = sym.trim()
    if (!value) return
    const chart = CHART_TYPE_NAMES.includes(type as ChartType) ? (type as ChartType) : chartType
    setWorkspace((w) => {
      const next = addTab(w, { providerId: pid, symbol: value, timeframe, chartType: chart })
      // the tabs are full: say so instead of doing nothing at all
      if (next === w) showNotice(t('tabsFull').replace('{n}', String(MAX_TABS)))
      return next
    })
  }

  // Another tab bar: the tabs on screen are kept in the bar left, those of the target come back
  const openTabBar = (tb: TabBars, index: number): void => {
    const next = switchBar(tb, workspace, index, activeCell)
    if (!next) return setTabBars(tb)
    setTabBars(next.tabBars)
    setWorkspace(next.workspace)
  }

  // Menu of a tab, or right-click on "+" (the open tab): a copy right after it, with its indicators, volume and
  // compared symbols, to change only the ticker afterwards
  const duplicateTabAt = async (index: number): Promise<void> => {
    const dup = duplicateTab(workspace, index)
    if (!dup) return
    const res = await window.api.prefs.get()
    if (!res.ok) return tellNotRead()
    const { prefs } = res
    const writes: Promise<unknown>[] = []
    for (const { from, to } of dup.pairs) {
      const raw = prefs[activePrefKey(from)]
      if (raw !== undefined) {
        const fresh = sanitizeActive(raw).map((a) => ({ ...a, uid: newId() }))
        writes.push(window.api.prefs.set({ key: activePrefKey(to), value: fresh }))
      }
      for (const keyFor of [volumePrefKey, comparePrefKey, capModePrefKey]) {
        const value = prefs[keyFor(from)]
        if (value !== undefined) writes.push(window.api.prefs.set({ key: keyFor(to), value }))
      }
    }
    await Promise.all(writes)
    setWorkspace(dup.workspace)
  }

  const alertEvents = useAlertEvents(openSymbol) // sound + banner when an alert fires

  // ---------- Layout templates ----------
  // Saves the grid as it is: shape, each chart's symbol / timeframe / type, indicators and volume, sync options.
  // The indicators and volume are read from the saved settings (written at each change).
  const snapshotLayout = async (): Promise<Omit<LayoutTemplate, 'id' | 'name'> | null> => {
    const res = await window.api.prefs.get()
    if (!res.ok) return null
    const { prefs } = res
    const cells: LayoutTemplate['cells'] = layout.cells.slice(0, count).map((cell) => {
      const raw = prefs[activePrefKey(cellKey(cell))]
      return {
        ...cell,
        indicators: raw === undefined ? defaultActiveIndicators() : sanitizeActive(raw),
        volume: prefs[volumePrefKey(cellKey(cell))],
        compare: prefs[comparePrefKey(cellKey(cell))],
        capMode: prefs[capModePrefKey(cellKey(cell))] === true
      }
    })
    return { cols: layout.cols, rows: layout.rows, cells, sync: layout.sync }
  }
  const captureLayout = async (name: string): Promise<SaveResult> => {
    const grid = await snapshotLayout()
    return grid ? templates.layouts.save(name, grid) : 'unread'
  }
  // Overwrite: the template keeps its id and name and takes the grid as it is now
  const overwriteLayout = async (id: string): Promise<boolean> => {
    const grid = await snapshotLayout()
    return grid !== null && templates.layouts.overwrite(id, grid)
  }
  const applyLayoutTemplate = async (tpl: LayoutTemplate): Promise<void> => {
    // The settings of the charts of the open tab are replaced: they are written under the ids of its own cells
    const target = layout.cells
    const writes: Promise<unknown>[] = []
    tpl.cells.forEach((c, i) => {
      if (!target[i]) return
      const fresh = c.indicators.map((a) => ({ ...a, uid: newId() }))
      writes.push(window.api.prefs.set({ key: activePrefKey(cellKey(target[i])), value: fresh }))
      const set = (key: string, value: unknown): void =>
        void writes.push(window.api.prefs.set({ key, value }))
      set(volumePrefKey(cellKey(target[i])), c.volume ?? undefined)
      set(comparePrefKey(cellKey(target[i])), c.compare)
      setPrefShared(capModePrefKey(cellKey(target[i])), c.capMode || undefined, TEMPLATE)
    })
    await Promise.all(writes)
    setLayout((l) => {
      const cells = l.cells.slice()
      tpl.cells.forEach((c, i) => {
        if (!cells[i]) return
        cells[i] = {
          id: cells[i].id,
          providerId: c.providerId,
          symbol: c.symbol,
          timeframe: c.timeframe,
          chartType: c.chartType
        }
      })
      return {
        cols: tpl.cols,
        rows: tpl.rows,
        cells: cells.slice(0, MAX_CELLS),
        active: 0,
        sync: tpl.sync
      }
    })
    setReloadKey((k) => k + 1)
  }

  // ---------- Style templates ----------
  // Everything of Settings > Appearance: what a style template saves, and puts back
  const look: StyleLook = { theme, scale: uiScale, scaleMode, invert: invertScale, appearance }
  const applyLook = (next: StyleLook): void => {
    setTheme(next.theme)
    setUiScale(next.scale)
    setScaleMode(next.scaleMode)
    setInvertScale(next.invert)
    applyAppearance(next.appearance)
  }

  // ---------- Profiles ----------

  // Shows the new profile list, or the error. Returns true on success.
  const handleProfileResponse = (res: ProfilesResponse): boolean => {
    if (!res.ok) {
      setProfileError(res.error)
      return false
    }
    setProfileError(null)
    setProfiles(res.state)
    return true
  }

  // The active profile changed: load its preferences into the UI
  const reloadPrefs = async (): Promise<void> => {
    const res = await window.api.prefs.get()
    const prefs = res.ok ? res.prefs : {}
    if (!res.ok) setProfileError(res.error)
    applyPrefs(prefs, providers)
    resetSharedPrefs(prefs)
    setCanSave(res.ok)
  }

  const switchProfile = async (id: string): Promise<void> => {
    if (!handleProfileResponse(await window.api.profiles.switchTo(id))) return
    await reloadPrefs()
  }

  // A new profile starts with the example view or the default preferences, and becomes the active one
  const createProfile = async (name: string, starter: boolean): Promise<boolean> => {
    const created = await window.api.profiles.create(name, starter)
    if (!handleProfileResponse(created)) return false
    if (created.ok && created.id) await switchProfile(created.id)
    return true
  }

  // Keeps a copy of the current view under a name; the current profile stays the active one
  const saveProfileCopy = async (name: string, overwrite = false): Promise<boolean> =>
    handleProfileResponse(await window.api.profiles.saveCopy(name, overwrite))

  const renameProfile = async (id: string, name: string): Promise<boolean> =>
    handleProfileResponse(await window.api.profiles.rename({ id, name }))

  const exportProfile = async (): Promise<boolean> => {
    const res = await window.api.profiles.exportFile()
    return handleProfileResponse(res) && res.ok && res.id !== undefined
  }
  const importProfile = async (): Promise<void> => {
    const res = await window.api.profiles.importFile()
    if (handleProfileResponse(res) && res.ok && res.id) await switchProfile(res.id)
  }

  const deleteProfile = async (id: string): Promise<void> => {
    const wasActive = profiles?.activeId === id
    if (!handleProfileResponse(await window.api.profiles.remove(id))) return
    if (wasActive) await reloadPrefs()
  }

  // a phone shows only the active chart of the grid (the others stay in the layout, for the next wide screen)
  const cellIndexes = phone ? [layout.active] : Array.from({ length: count }, (_, i) => i)

  return (
    <div className="app">
      {/* the window has no system title bar: this bar is the title bar (drag, double-click to maximize), with the
          buttons of Windows drawn over its right end (titleBarOverlay in main/index.ts) */}
      <div className={'tabbar' + (window.api.remote ? '' : ' titlebar')}>
        <span className="brand">
          <img className="brand-logo" src={logo} alt="" />
          <span className="brand-name">{t('appName')}</span>
        </span>
        <TabBarsMenu
          tabBars={tabBars}
          onSwitch={(i) => openTabBar(tabBars, i)}
          onAdd={(name) => {
            const added = addBar(tabBars, name)
            openTabBar(added, added.bars.length - 1) // a new bar opens at once
          }}
          onRename={(i, name) => setTabBars((tb) => renameBar(tb, i, name))}
          onRemove={(i) => setTabBars((tb) => removeBar(tb, i))}
        />
        <TabStrip
          key={profileId ?? ''} // the title options are those of the profile
          workspace={workspace}
          setWorkspace={setWorkspace}
          activeCell={activeCell}
          onDuplicate={(i) => void duplicateTabAt(i)}
        />
        <div className="tabbar-fill" />
        <div className="tabbar-actions">
          <span className="slot slot-status" ref={setSlotStatus} />
          {!window.api.remote && (
            <ProfileMenu
              state={profiles}
              error={profileError}
              onSwitch={(id) => void switchProfile(id)}
              onSaveCopy={saveProfileCopy}
            />
          )}
          <button
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            title={`${t('settings')} (${keysFor('Ctrl+,')})`}
          >
            <GearIcon />
          </button>
        </div>
      </div>
      <header className={`topbar ${topBarView}`} data-settings="topbar">
        <ScrollStrip
          axis="x"
          bleed="down"
          backTitle={t('scrollLeft')}
          forwardTitle={t('scrollRight')}
        >
          <button
            className={'icon-btn mo-toggle' + (overview.open ? ' active' : '')}
            title={t('moToggle')}
            aria-pressed={overview.open}
            onClick={() => setOverview({ ...overview, open: !overview.open })}
          >
            <PanelIcon />
          </button>
          <SymbolSearch
            providers={providers}
            providerId={providerId}
            symbol={symbol}
            onSelect={openSymbol}
          />
          <TimeframeBar value={timeframe} isSupported={isSupported} onChange={setTimeframe} />
          <ChartTypeMenu value={chartType} onChange={setChartType} />
          {phone && (
            <button
              className={'icon-btn draw-toggle' + (drawOpen ? ' active' : '')}
              title={t('phoneDrawTools')}
              aria-label={t('phoneDrawTools')}
              aria-pressed={drawOpen}
              onClick={() => setDrawOpen((o) => !o)}
            >
              <PenIcon />
            </button>
          )}
          <span className="slot" ref={setSlotLive} />
          <div className="ind-btn-group">
            <span className="slot" ref={setSlotIndicators} />
            <IndicatorsMenu indicators={activeIndicators} />
          </div>
          <AutoDrawingsButton
            profileId={profileId}
            onOpenBacktest={() => setActivePanel('harmonics')}
          />
          <span className="slot" ref={setSlotGex} />
          <div className="layout-group">
            <TemplatesMenu
              indicators={activeIndicators}
              templates={templates}
              onApplyLayout={(tpl) => void applyLayoutTemplate(tpl)}
              onCaptureLayout={captureLayout}
              onOverwriteLayout={overwriteLayout}
              look={look}
              onApplyLook={applyLook}
              ticker={symbol}
            />
            <GridButton
              cols={layout.cols}
              rows={layout.rows}
              onPick={(c, r) => setLayout((l) => resizeLayout(l, c, r))}
              sync={layout.sync}
              onSync={setSync}
            />
          </div>
          <div className="topbar-right">
            <span className="slot" ref={setSlotReplay} />
            <PerformanceSwitch />
            <OnlineSwitch />
            {!window.api.remote && <ServerButton />}
            <ToolsMenu key={profileId} providers={providers} onOpenSymbol={openSymbol} />
          </div>
        </ScrollStrip>
      </header>
      <div className={'workspace' + (phone && drawOpen ? ' draw-open' : '')}>
        {overview.open && (
          <ErrorBoundary
            area={t('moTitle')}
            className="crash-pane"
            onClose={() => setOverview({ ...overview, open: false })}
          >
            <MarketOverview
              tab={overview.tab}
              onTab={(tab) => setOverview({ ...overview, tab })}
              onClose={() => setOverview({ ...overview, open: false })}
              openSymbol={openSymbol}
              openInTab={openInTab}
            />
          </ErrorBoundary>
        )}
        <div className="slot" ref={setSlotTools} />
        <main
          className={'chart-area chart-grid' + (!phone && maximizedCell !== null ? ' has-max' : '')}
          data-keep-within // menus of the charts stay over the charts, never under the side panels (useKeepInView)
          style={{
            gridTemplateColumns: phone ? '1fr' : `repeat(${layout.cols}, minmax(0, 1fr))`,
            // the last row is the status bar
            gridTemplateRows: `repeat(${phone ? 1 : layout.rows}, minmax(0, 1fr)) auto`
          }}
        >
          {cellIndexes.map((i) => (
            <ErrorBoundary
              key={i}
              area={t('crashChart')}
              resetKey={`${layout.cells[i]?.providerId}|${layout.cells[i]?.symbol}|${layout.cells[i]?.timeframe}|${reloadKey}`}
            >
              <ChartCell
                index={i}
                config={layout.cells[i]}
                active={layout.active === i}
                multi={!phone && count > 1}
                providers={providers}
                theme={theme}
                scaleMode={scaleMode}
                invertScale={invertScale}
                onScaleModeChange={setScaleMode}
                onInvertChange={setInvertScale}
                ready={ready}
                profileId={profileId}
                reloadKey={reloadKey}
                sync={layout.sync}
                slots={slots}
                onFocus={focusCell}
                onChange={changeCell}
                maximized={!phone && maximizedCell === i}
                hidden={!phone && maximizedCell !== null && maximizedCell !== i}
                onToggleMaximize={toggleMaximize}
              />
            </ErrorBoundary>
          ))}
          <StatusBar />
        </main>
        <ErrorBoundary
          area={t('crashPanel')}
          className="crash-pane"
          resetKey={activePanel ?? ''}
          onClose={() => setActivePanel(null)}
        >
          <SidePane
            panelId={activePanel}
            width={paneWidth}
            panelProps={{
              providerId,
              symbol,
              timeframe,
              indicators: activeIndicators,
              logScale: scaleMode === 'log',
              profileId,
              openSymbol,
              openInTab
            }}
            onWidthChange={setPaneWidth}
            onClose={() => setActivePanel(null)}
          />
        </ErrorBoundary>
        {!phone && <Sidebar activeId={activePanel} onSelect={setActivePanel} />}
        {/* against the line of the sidebar icons, over the side panel when it is open */}
        {/* a browser uses the cache of the PC, which the window already builds */}
        {!window.api.remote && (
          <div className="launch-banners">
            <TermsNotice />
            <PrebuildBanner />
          </div>
        )}
      </div>
      {phone && (
        <PhoneBar
          activeId={activePanel}
          onSelect={(id) => {
            if (overview.open) setOverview({ ...overview, open: false })
            setActivePanel(id)
          }}
          overviewOpen={overview.open}
          overviewIcon={<PanelIcon />}
          onOverview={() => {
            if (!overview.open) setActivePanel(null) // one sheet at a time
            setOverview({ ...overview, open: !overview.open })
          }}
        />
      )}
      <ConnectionNotice />
      {alertEvents.toasts.length > 0 && (
        <div className="alert-toasts">
          {alertEvents.toasts.map((e) => (
            <div
              key={e.id}
              className="alert-toast"
              onClick={() => {
                if (e.providerId && e.symbol) openSymbol(e.providerId, e.symbol)
                alertEvents.dismiss(e.id)
              }}
            >
              <button
                className="alert-toast-close"
                title={t('close')}
                onClick={(ev) => {
                  ev.stopPropagation() // closes without opening the symbol
                  alertEvents.dismiss(e.id)
                }}
              >
                ×
              </button>
              <div className="alert-toast-title">
                🔔 {e.name} <span>{e.symbol}</span>
              </div>
              <div className="alert-toast-msg">{e.message}</div>
            </div>
          ))}
        </div>
      )}
      {settingsOpen && (
        <SettingsDialog
          theme={theme}
          onThemeChange={setTheme}
          profiles={profiles}
          profileError={profileError}
          onProfileSwitch={(id) => void switchProfile(id)}
          onProfileCreate={createProfile}
          onProfileRename={renameProfile}
          onProfileDelete={(id) => void deleteProfile(id)}
          onProfileExport={exportProfile}
          onProfileImport={() => void importProfile()}
          providers={providers}
          onProvidersChange={setProviders}
          axis={{
            scaleMode,
            onScaleMode: setScaleMode,
            invert: invertScale,
            onInvert: setInvertScale
          }}
          focus={settingsFocus}
          onClose={() => {
            setSettingsOpen(false)
            setSettingsFocus(undefined)
          }}
        />
      )}
      {paletteOpen && (
        <CommandPalette commands={paletteCommands()} onClose={() => setPaletteOpen(false)} />
      )}
      <SettingsMenuHost />
      <ScriptReviewHost />
      <ConfirmHost />
    </div>
  )
}

export default App
