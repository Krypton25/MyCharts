import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import QuoteTable from '../components/QuoteTable'
import InfoDot from '../components/InfoDot'
import NumberInput from '../components/NumberInput'
import { ChecklistIcon, CopyIcon } from '../components/Icons'
import { askConfirm } from '../components/ConfirmHost'
import { askOverwrite, findByName } from '../lib/askOverwrite'
import { usePopover } from '../lib/usePopover'
import { useDragReorder } from '../lib/useDragReorder'
import { usePref } from '../lib/usePref'
import { t, type TextKey } from '../i18n'
import { formatClock } from '../lib/format'
import { timeframeLabel } from '../lib/timeframes'
import {
  MEASURE_LABEL,
  measureHasLength,
  ASSET_CLASSES,
  DEFAULT_SCREENER,
  FILTER_FIELDS,
  DIVERGENCE_MEASURES,
  MEASURES,
  MEASURE_DEFAULT_LENGTH,
  PATTERN_DEFAULT_LOOKBACK,
  SCREENER_PATTERNS,
  type ScreenerPattern,
  SCAN_DEFAULT_DEPTH,
  SCAN_DEPTHS,
  SCAN_MAX_ROWS,
  type ScanProgress,
  SCAN_TIMEFRAMES,
  SCREENER_COLUMNS,
  DEFAULT_SCREENER_COLUMNS,
  MAX_SAVED_SCREENS,
  sanitizeScreenerColumns,
  type ScreenerColumn,
  isScanTimeframe,
  isTimed,
  isTrend,
  needsCandles,
  scanTimeframes,
  passes,
  sanitizeScreener,
  type AssetClass,
  type FilterField,
  type MeasureId,
  type MoverRow,
  type ScanRequest,
  type ScreenerFilter,
  sanitizeScreens,
  type SavedScreen,
  type ScreenerState
} from '../../../shared/screener'
import { itemsOf } from '../lib/watchlistState'
import { useWatchlists } from '../lib/watchlistStore'
import { sanitizeMtfPrefs } from '../../../shared/mtf'
import { isPlainScript } from '../../../shared/scriptLanguage'
import type { Timeframe } from '../../../shared/types'
import type { PanelProps } from './registry'
import ScreenerScriptFilter from './ScreenerScriptFilter'
import { READY_SCREENS, isReadyId, type ReadyScreen } from '../lib/readyScreens'
import { OP_LABEL } from '../lib/screenerLabels'
import { newId } from '../../../shared/newId'

const CLASS_LABEL: Record<AssetClass, TextKey> = {
  crypto: 'hotCrypto',
  futures: 'hotFutures',
  stocks: 'hotStocks',
  intlStocks: 'hotIntlStocks',
  forex: 'hotForex',
  index: 'hotIndices'
}
const FIELD_LABEL: Record<FilterField, TextKey> = {
  last: 'wlColLast',
  changePct: 'wlColChange',
  volume: 'wlColVolume',
  volumePct30: 'wlColVol30',
  marketCap: 'wlColMarketCap',
  avgVolume: 'scrAvgVolume'
}
// Slow mode (every symbol left by the quote filters goes through the indicator filters): never saved, so it is off
// again at the next start of the app
let slowThisSession = false
// Rough pace of a scan: four symbols at a time, about a second for one that must be downloaded
const SLOW_SEC_PER_DOWNLOAD = 0.25
const SLOW_SEC_PER_STORED = 0.03
const PATTERN_CHOICE_LABEL: Record<ScreenerPattern, TextKey> = {
  any: 'scrPatAny',
  hs: 'scrPatHs',
  invHs: 'scrPatInvHs',
  doubleTop: 'scrPatDoubleTop',
  doubleBottom: 'scrPatDoubleBottom',
  triangle: 'scrPatTriangle'
}
const COLUMN_LABEL: Record<ScreenerColumn, TextKey> = {
  last: 'wlColLast',
  change: 'wlColChg',
  changePct: 'wlColChange',
  volume: 'wlColVolume',
  volumePct30: 'wlColVol30',
  exchange: 'wlColVenue',
  trendScore: 'scrTrendScore',
  metric: 'scrMetric'
}

// What one tab holds: a screen being edited. The tab "NEW" is the scratch one; the others are saved screens.
interface Draft {
  assetClass: AssetClass
  filters: ScreenerFilter[]
  source: string // 'market' or the name of a watchlist
  columns: ScreenerColumn[]
  timeframe: Timeframe
}
const NEW_TAB = 'new'
const MAX_OPEN_TABS = 8 // saved screens open at once; the list menu reaches all the others
const newDraft = (s: ScreenerState): Draft => ({
  assetClass: s.assetClass,
  filters: s.filters,
  source: 'market',
  columns: DEFAULT_SCREENER_COLUMNS,
  timeframe: '1d'
})
const draftOf = (s: SavedScreen): Draft => ({
  assetClass: s.assetClass,
  filters: s.filters,
  source: s.source,
  columns: sanitizeScreenerColumns(s.columns),
  timeframe: isScanTimeframe(s.timeframe) ? s.timeframe : '1d'
})
// stale: the filters changed since this scan (its rows stay until the next one)
type ScanState = {
  rows: MoverRow[]
  scanned: number
  truncated: boolean
  stale?: boolean
  nextOffset?: number // where "Scan the next…" goes on
  remaining?: number
  failed?: { count: number; error: string } // symbols that could not be read
}

type Kind = ScreenerFilter['kind']

// Does this screen read candles? Then its rows come from a scan, not from the market list
const needsScan = (d: Draft): boolean =>
  d.filters.some(needsCandles) || d.columns.includes('trendScore')

function newFilter(kind: Kind): ScreenerFilter {
  if (kind === 'measure') return { kind, measure: 'rsi', length: 14, op: '<', value: 30 }
  if (kind === 'divergence') return { kind, measure: 'rsi', length: 14, dir: 'bull', lookback: 40 }
  if (kind === 'pattern') return { kind, pattern: 'any', lookback: PATTERN_DEFAULT_LOOKBACK }
  if (kind === 'trend') return { kind, op: '>', value: 50 }
  if (kind === 'script')
    return {
      kind,
      scriptId: '',
      name: '',
      op: 'value',
      plot: '',
      vs: 'level',
      value: 0,
      plot2: '',
      lookback: 1
    }
  return { kind: 'quote', field: 'changePct', op: '>', value: 0 }
}

// Filters applied to the symbols of a market, all of them at once (AND).
// The figures of the quote are free: they come with the market list, read in one request. A filter on an
// indicator or a divergence needs the candles of each symbol, so it runs on demand with the Scan button.
function ScreenerPanel({
  openSymbol,
  openInTab,
  profileId,
  indicators,
  providerId,
  symbol
}: PanelProps): React.JSX.Element {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({
    [NEW_TAB]: newDraft(DEFAULT_SCREENER)
  })
  const [openIds, setOpenIds] = useState<string[]>([]) // saved screens open as tabs, after NEW
  const [active, setActive] = useState(NEW_TAB)
  const [scans, setScans] = useState<Record<string, ScanState | null>>({})
  const [watchlists] = useWatchlists()
  const lists = useMemo(
    () =>
      watchlists.lists.map((l) => ({
        id: l.id,
        name: l.name,
        items: itemsOf(l).map((i) => ({ providerId: i.providerId, symbol: i.symbol }))
      })),
    [watchlists]
  )
  const [savedScreens, setSavedScreens] = usePref<unknown>('screens', null)
  const screens = useMemo(() => sanitizeScreens(savedScreens), [savedScreens])
  const [screenName, setScreenName] = useState('')
  const [screenFilter, setScreenFilter] = useState('')
  const [screenSort, setScreenSort] = usePref<'recent' | 'name'>('screenerListSort', 'recent')
  const [rows, setRows] = useState<MoverRow[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [asOf, setAsOf] = useState<number | null>(null)
  const loaded = useRef(false)
  const aliveRef = useRef(true)
  const screenMenu = usePopover()
  const readyMenu = usePopover()
  const colMenu = usePopover()
  const tabsRef = useRef<HTMLDivElement>(null)
  const [mtfPrefs] = usePref<unknown>('mtfPanel', null) // the trend score follows the settings of that panel
  const mtf = useMemo(() => sanitizeMtfPrefs(mtfPrefs), [mtfPrefs])
  const [depth, setDepth] = usePref<number>('screenerDepth', SCAN_DEFAULT_DEPTH) // symbols an indicator scan examines at most
  const [slow, setSlowState] = useState(slowThisSession)
  const setSlow = (on: boolean): void => {
    slowThisSession = on
    setSlowState(on)
  }
  const [progress, setProgress] = useState<ScanProgress | null>(null)
  const [scanning, setScanning] = useState(false)
  const stopScan = (): void => void window.api.screenerCancel()
  const scanTabRef = useRef<string | null>(null) // tab of the scan running: its table fills as symbols are found
  useEffect(
    () =>
      window.api.onScreenerProgress((p) => {
        setProgress(p)
        const tab = scanTabRef.current
        const found = p.found
        if (!tab || !found) return
        setScans((s) => {
          const cur = s[tab]
          return cur ? { ...s, [tab]: { ...cur, rows: [...cur.rows, ...found] } } : s
        })
      }),
    []
  )
  // The saved screens open as tabs are put in order by dragging them
  const tabDnd = useDragReorder(openIds, (id) => id, setOpenIds, 'x')

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  useEffect(() => {
    loaded.current = false
    void window.api.prefs.get().then((res) => {
      if (!aliveRef.current || !res.ok) return
      const { prefs } = res
      const saved = sanitizeScreens(prefs.screens)
      const ids = Array.isArray(prefs.screenTabs)
        ? (prefs.screenTabs as unknown[]).filter(
            (id): id is string => typeof id === 'string' && saved.some((s) => s.id === id)
          )
        : []
      const next: Record<string, Draft> = { [NEW_TAB]: newDraft(sanitizeScreener(prefs.screener)) }
      for (const id of ids) next[id] = draftOf(saved.find((s) => s.id === id) as SavedScreen)
      setDrafts(next)
      setOpenIds(ids)
      setActive(
        typeof prefs.screenActive === 'string' && ids.includes(prefs.screenActive)
          ? prefs.screenActive
          : NEW_TAB
      )
      loaded.current = true
    })
  }, [profileId])

  // Which tabs are open and which one is shown come back at the next start (not the ready-made scans)
  useEffect(() => {
    if (!loaded.current) return
    const saved = openIds.filter((id) => !isReadyId(id))
    void window.api.prefs.set({
      key: 'screenTabs',
      value: saved.length > 0 ? saved : undefined
    })
    void window.api.prefs.set({
      key: 'screenActive',
      value: active === NEW_TAB || isReadyId(active) ? undefined : active
    })
  }, [openIds, active])

  const activeDraft: Draft = drafts[active] ?? drafts[NEW_TAB]
  const cur = activeDraft
  const state: ScreenerState = { assetClass: cur.assetClass, filters: cur.filters }
  // a watchlist, by its id (by its name in the screens saved before): it may have been deleted since
  const listOf = (source: string): (typeof lists)[number] | undefined =>
    lists.find((l) => l.id === source) ?? lists.find((l) => l.name === source)
  const picked = listOf(cur.source)
  const inList = cur.source !== 'market'
  const scanned = scans[active] ?? null
  const activeScreen = screens.find((s) => s.id === active) ?? null
  const activeReady = READY_SCREENS.find((r) => r.id === active) ?? null
  const modified =
    activeScreen !== null && JSON.stringify(cur) !== JSON.stringify(draftOf(activeScreen))

  // The name box follows the tab: empty on NEW, the name of the screen on a saved one (typing there renames it)
  useEffect(() => {
    setScreenName(activeScreen?.name ?? (activeReady ? t(activeReady.name) : ''))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  const update = (patch: Partial<Draft>): void => {
    const tab = active
    setDrafts((d) => {
      const next = { ...(d[tab] ?? d[NEW_TAB]), ...patch }
      // the scratch tab is kept between sessions
      if (tab === NEW_TAB && loaded.current)
        void window.api.prefs.set({
          key: 'screener',
          value: { assetClass: next.assetClass, filters: next.filters }
        })
      return { ...d, [tab]: next }
    })
    // the rows of the last scan stay on screen, marked as coming from other filters (or as without a trend score)
    const scoreAdded =
      patch.columns?.includes('trendScore') && !activeDraft.columns.includes('trendScore')
    if (patch.columns === undefined || scoreAdded)
      setScans((s) => {
        const cur = s[tab]
        return cur ? { ...s, [tab]: { ...cur, stale: true } } : s
      })
  }

  const loadRef = useRef(0)
  const load = useCallback(async (assetClass: AssetClass): Promise<void> => {
    const id = ++loadRef.current
    setBusy(true)
    // US stocks: the whole universe of the screener (a few thousand names), so the quote filters see all of it
    const res =
      assetClass === 'stocks'
        ? await window.api.screenerScan({ assetClass, filters: [], limit: SCAN_MAX_ROWS })
        : await window.api.movers({ assetClass, list: 'actives', limit: 200 })
    if (!aliveRef.current || id !== loadRef.current) return // another market was picked meanwhile
    setBusy(false)
    if (res.ok) {
      setRows(res.rows)
      setAsOf(res.asOf)
      setError(null)
    } else setError(res.error)
  }, [])

  useEffect(() => {
    setRows([]) // those of the previous market
    void load(cur.assetClass)
  }, [load, cur.assetClass])

  // Slow mode asks first, every time: how many symbols, how many downloads, how long, and the risk of a Equities block
  const confirmSlow = async (req: ScanRequest): Promise<boolean> => {
    setBusy(true)
    const est = await window.api.screenerScan({ ...req, estimate: true })
    if (!aliveRef.current) return false
    setBusy(false)
    if (!est.ok || !est.estimate) {
      setError(est.ok ? t('scrSlowNoEstimate') : est.error)
      return false
    }
    const { candidates, series, stored } = est.estimate
    const downloads = series - stored
    const minutes = Math.max(
      1,
      Math.ceil((downloads * SLOW_SEC_PER_DOWNLOAD + stored * SLOW_SEC_PER_STORED) / 60)
    )
    return askConfirm(
      t('scrSlowConfirm')
        .replace('{n}', String(candidates))
        .replace('{downloads}', String(downloads))
        .replace('{stored}', String(stored))
        .replace('{min}', String(minutes)),
      { yes: t('scrSlowYes') }
    )
  }

  // more: the next symbols of the list after a scan that stopped at its depth; what was found stays
  const scan = async (more = false, tab = active, cur = activeDraft): Promise<void> => {
    if (cur.filters.some((f) => f.kind === 'script' && !indicators?.byId.has(f.scriptId)))
      return setError(t('scrPickScript'))
    const before = more ? (scans[tab] ?? null) : null
    const picked = listOf(cur.source)
    if (cur.source !== 'market' && !picked) return setError(t('scrListGone'))
    // the code of the scripts the indicator-signal filters name (the main process does not know the included ones)
    const scripts: Record<string, string> = {}
    for (const f of cur.filters) {
      if (f.kind !== 'script') continue
      const def = indicators?.byId.get(f.scriptId)
      if (def) scripts[f.scriptId] = def.code
    }
    const req = {
      assetClass: cur.assetClass,
      filters: cur.filters,
      scripts,
      timeframe: cur.timeframe,
      ...(cur.columns.includes('trendScore') ? { trendScore: true } : {}),
      mtf: { timeframes: mtf.timeframes, trend: mtf.trend },
      limit: SCAN_MAX_ROWS,
      maxSymbols: depth,
      offset: before?.nextOffset ?? 0,
      ...(slow ? { slow: true } : {}),
      ...(picked ? { symbols: picked.items } : {})
    }
    // only an indicator / divergence pass downloads candles: without one there is nothing slow to confirm
    if (slow && needsScan(cur) && !(await confirmSlow(req))) return
    setBusy(true)
    setScanning(true)
    scanTabRef.current = tab
    setScans((s) => ({
      ...s,
      [tab]: before ? { ...before, stale: false } : { rows: [], scanned: 0, truncated: false }
    }))
    setProgress(null)
    const res = await window.api.screenerScan(req)
    if (!aliveRef.current) return
    scanTabRef.current = null
    setScanning(false)
    setBusy(false)
    setProgress(null)
    if (res.ok) {
      const key = (r: MoverRow): string => `${r.providerId}|${r.symbol}`
      const known = new Set((before?.rows ?? []).map(key))
      setScans((s) => ({
        ...s,
        [tab]: {
          rows: [...(before?.rows ?? []), ...res.rows.filter((r) => !known.has(key(r)))],
          scanned: (before?.scanned ?? 0) + res.scanned,
          truncated: res.truncated,
          nextOffset: res.nextOffset,
          remaining: res.remaining,
          failed: res.failed ? { count: res.failed, error: res.firstError ?? '' } : undefined
        }
      }))
      setAsOf(res.asOf)
      setError(null)
    } else setError(res.error)
  }

  // Saved screens ----------------------------------------------------------------------------------------
  const saveScreens = (next: SavedScreen[]): void => setSavedScreens(next)
  // A new saved screen with this draft, opened next to the tab it comes from (with its results, when it has some)
  const addCopy = (from: string, wanted: string, d: Draft): void => {
    if (screens.length >= MAX_SAVED_SCREENS) {
      setError(t('scrLimit').replace('{n}', String(MAX_SAVED_SCREENS)))
      return
    }
    const names = new Set(screens.map((x) => x.name))
    const base = wanted.slice(0, 60)
    let name = base
    for (let n = 2; names.has(name); n++) name = `${base.slice(0, 55)} ${n}`
    const copy: SavedScreen = {
      id: newId(),
      name,
      assetClass: d.assetClass,
      filters: d.filters,
      source: d.source,
      columns: d.columns,
      timeframe: d.timeframe,
      usedAt: Date.now()
    }
    saveScreens([...screens, copy])
    setDrafts((all) => ({ ...all, [copy.id]: { ...d } }))
    setScans((all) => ({ ...all, [copy.id]: all[from] ?? null }))
    setOpenIds((ids) => {
      const next = [...ids]
      next.splice(ids.includes(from) ? ids.indexOf(from) + 1 : ids.length, 0, copy.id)
      // past the limit the oldest other tab gives its place
      while (next.length > MAX_OPEN_TABS)
        next.splice(
          next.findIndex((x) => x !== from && x !== copy.id),
          1
        )
      return next
    })
    setActive(copy.id)
  }
  // Right-click on a tab: a copy of the screen as it is in its tab (changes not saved yet included), like the chart tabs
  const duplicateTab = (id: string): void => {
    const ready = READY_SCREENS.find((r) => r.id === id)
    if (ready) return addCopy(id, t(ready.name), drafts[id] ?? readyDraft(ready))
    const s = screens.find((x) => x.id === id)
    if (s) addCopy(id, `${s.name} (${t('scrCopy')})`, drafts[id] ?? draftOf(s))
  }
  // Ready-made scans: on the market (or watchlist) shown, in a tab of their own that is not saved
  const readyDraft = (r: ReadyScreen): Draft => ({
    assetClass: cur.assetClass,
    filters: r.filters,
    source: cur.source,
    columns: DEFAULT_SCREENER_COLUMNS,
    timeframe: '1d'
  })
  const runReady = (r: ReadyScreen): void => {
    const draft = readyDraft(r)
    setDrafts((d) => ({ ...d, [r.id]: draft }))
    showTab(r.id)
    readyMenu.setOpen(false)
    void scan(false, r.id, draft)
  }
  const openTab = (id: string): void => {
    const screen = screens.find((s) => s.id === id)
    if (!screen) return
    saveScreens(screens.map((s) => (s.id === id ? { ...s, usedAt: Date.now() } : s)))
    setDrafts((d) => (d[id] ? d : { ...d, [id]: draftOf(screen) }))
    showTab(id)
    screenMenu.setOpen(false)
  }
  const showTab = (id: string): void => {
    setOpenIds((ids) => {
      if (ids.includes(id)) return ids
      const next = [...ids, id]
      // past the limit the oldest tab that is not the one being opened gives its place
      while (next.length > MAX_OPEN_TABS) next.shift()
      return next
    })
    setActive(id)
    window.setTimeout(
      () =>
        tabsRef.current
          ?.querySelector('.wl-tab.active')
          ?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
      30
    )
  }
  const closeTab = (id: string): void => {
    const rest = openIds.filter((x) => x !== id)
    setOpenIds(rest)
    if (active === id) setActive(rest[rest.length - 1] ?? NEW_TAB)
    setDrafts((d) => {
      const next = { ...d }
      delete next[id]
      return next
    })
  }
  const saveScreen = async (): Promise<void> => {
    const name = screenName.trim().slice(0, 60)
    if (name === '') return
    const body = {
      name,
      assetClass: cur.assetClass,
      filters: cur.filters,
      source: cur.source,
      columns: cur.columns,
      timeframe: cur.timeframe
    }
    if (activeScreen) {
      // a saved tab: the same screen, with its changes (and its new name if it was typed)
      saveScreens(screens.map((s) => (s.id === activeScreen.id ? { ...s, ...body } : s)))
      setDrafts((d) => ({ ...d, [activeScreen.id]: { ...cur } }))
      return
    }
    const replaced = findByName(screens, name)
    if (screens.length >= MAX_SAVED_SCREENS && !replaced) {
      setError(t('scrLimit').replace('{n}', String(MAX_SAVED_SCREENS)))
      return
    }
    const screen: SavedScreen = {
      id: newId(),
      ...body,
      usedAt: Date.now()
    }
    // same name: asks first (askOverwrite), then the new screen takes its place
    if (replaced && !(await askOverwrite(replaced.name))) return
    if (replaced) closeTab(replaced.id)
    const next = [...screens.filter((s) => s.id !== replaced?.id), screen]
    saveScreens(next)
    setScans((s) => ({ ...s, [active]: null, [screen.id]: s[active] ?? null }))
    if (activeReady) closeTab(active) // the saved copy takes the place of the ready-made one
    // NEW starts blank again: what was typed there now lives in its own tab
    const blank = activeReady ? drafts[NEW_TAB] : newDraft(DEFAULT_SCREENER)
    setDrafts((d) => ({ ...d, [screen.id]: { ...cur }, [NEW_TAB]: blank }))
    if (loaded.current && !activeReady)
      void window.api.prefs.set({
        key: 'screener',
        value: { assetClass: blank.assetClass, filters: blank.filters }
      })
    setOpenIds((ids) => [...ids.filter((x) => x !== replaced?.id), screen.id].slice(-MAX_OPEN_TABS))
    setActive(screen.id)
    setError(null)
  }
  const deleteScreen = (): void => {
    if (!activeScreen) return
    const { id, name } = activeScreen
    void askConfirm(t('scrDeleteConfirm').replace('{name}', name)).then((ok) => {
      if (!ok) return
      closeTab(id)
      saveScreens(screens.filter((s) => s.id !== id))
    })
  }
  const toggleColumn = (k: ScreenerColumn): void => {
    const has = cur.columns.includes(k)
    const next = has
      ? cur.columns.filter((c) => c !== k)
      : SCREENER_COLUMNS.filter((c) => c === k || cur.columns.includes(c))
    if (next.length > 0) update({ columns: next })
  }

  // Scripts an indicator-signal filter can use: every Pine / JavaScript script but the app's own (volume profile)
  // and those that only draw (no line to compare)
  const scriptChoices = (indicators?.scripts ?? []).filter(
    (s) => !s.native && !isPlainScript(s.code)
  )
  const setFilter = (i: number, next: ScreenerFilter): void =>
    update({ filters: state.filters.map((f, k) => (k === i ? next : f)) })
  const heavy = needsScan(cur) || inList // the symbols of a list are not in the market list
  // a trend filter shows its column, picked or not
  const columns = useMemo(
    () =>
      cur.filters.some(isTrend) && !cur.columns.includes('trendScore')
        ? [...cur.columns, 'trendScore' as const]
        : cur.columns,
    [cur.filters, cur.columns]
  )
  const result = useMemo(
    () =>
      heavy && scanned ? scanned.rows : inList ? [] : rows.filter((r) => passes(r, cur.filters)),
    [heavy, scanned, inList, rows, cur.filters]
  )

  const numberInput = (
    value: number,
    onChange: (v: number) => void,
    width = 70
  ): React.JSX.Element => <NumberInput value={value} onChange={onChange} width={width} />

  const trendTip = t('scrTrendTip').replace('{tfs}', mtf.timeframes.map(timeframeLabel).join(', '))
  const filterRow = (f: ScreenerFilter, i: number): React.JSX.Element => (
    <div className="scr-filter" key={i}>
      <select
        className="tf-select"
        value={f.kind}
        onChange={(e) => setFilter(i, newFilter(e.target.value as Kind))}
      >
        <option value="quote">{t('scrKindQuote')}</option>
        <option value="measure">{t('scrKindMeasure')}</option>
        <option value="divergence">{t('scrKindDivergence')}</option>
        <option value="pattern">{t('scrKindPattern')}</option>
        <option value="script">{t('scrKindScript')}</option>
        <option value="trend">{t('scrTrendScore')}</option>
      </select>
      {f.kind === 'script' && (
        <ScreenerScriptFilter
          f={f}
          scripts={scriptChoices}
          providerId={providerId}
          symbol={symbol}
          chartInputs={indicators?.active.find((a) => a.scriptId === f.scriptId)?.inputs}
          onChange={(next) => setFilter(i, next)}
          numberInput={numberInput}
        />
      )}
      {f.kind === 'quote' && (
        <>
          <select
            className="tf-select"
            value={f.field}
            onChange={(e) => setFilter(i, { ...f, field: e.target.value as FilterField })}
          >
            {FILTER_FIELDS.map((k) => (
              <option key={k} value={k}>
                {t(FIELD_LABEL[k])}
              </option>
            ))}
          </select>
          <select
            className="tf-select"
            value={f.op}
            onChange={(e) => setFilter(i, { ...f, op: e.target.value === '<' ? '<' : '>' })}
          >
            <option value=">">&gt;</option>
            <option value="<">&lt;</option>
          </select>
          {numberInput(f.value, (v) => setFilter(i, { ...f, value: v }))}
        </>
      )}
      {f.kind === 'measure' && (
        <>
          <select
            className="tf-select"
            value={f.measure}
            onChange={(e) => {
              const m = e.target.value as MeasureId
              setFilter(i, { ...f, measure: m, length: MEASURE_DEFAULT_LENGTH[m] })
            }}
          >
            {MEASURES.map((m) => (
              <option key={m} value={m}>
                {MEASURE_LABEL[m]}
              </option>
            ))}
          </select>
          {measureHasLength(f.measure) &&
            numberInput(
              f.length,
              (v) => setFilter(i, { ...f, length: Math.max(2, Math.round(v)) }),
              50
            )}
          <select
            className="tf-select"
            value={f.op}
            onChange={(e) => setFilter(i, { ...f, op: e.target.value as typeof f.op })}
          >
            {Object.entries(OP_LABEL).map(([op, label]) => (
              <option key={op} value={op}>
                {label}
              </option>
            ))}
          </select>
          {numberInput(f.value, (v) => setFilter(i, { ...f, value: v }))}
        </>
      )}
      {f.kind === 'divergence' && (
        <>
          <select
            className="tf-select"
            value={f.measure}
            onChange={(e) => setFilter(i, { ...f, measure: e.target.value as MeasureId })}
          >
            {DIVERGENCE_MEASURES.map((m) => (
              <option key={m} value={m}>
                {MEASURE_LABEL[m]}
              </option>
            ))}
          </select>
          <select
            className="tf-select"
            value={f.dir}
            onChange={(e) =>
              setFilter(i, { ...f, dir: e.target.value === 'bear' ? 'bear' : 'bull' })
            }
          >
            <option value="bull">{t('scrBull')}</option>
            <option value="bear">{t('scrBear')}</option>
          </select>
          {numberInput(
            f.lookback,
            (v) => setFilter(i, { ...f, lookback: Math.max(10, Math.round(v)) }),
            56
          )}
          <span className="oc-label">{t('scrBars')}</span>
        </>
      )}
      {f.kind === 'pattern' && (
        <>
          <select
            className="tf-select"
            value={f.pattern}
            title={t('scrPatternTip')}
            onChange={(e) => setFilter(i, { ...f, pattern: e.target.value as ScreenerPattern })}
          >
            {SCREENER_PATTERNS.map((p) => (
              <option key={p} value={p}>
                {t(PATTERN_CHOICE_LABEL[p])}
              </option>
            ))}
          </select>
          {numberInput(
            f.lookback,
            (v) => setFilter(i, { ...f, lookback: Math.max(5, Math.min(200, Math.round(v))) }),
            56
          )}
          <span className="oc-label">{t('scrLastBars')}</span>
        </>
      )}
      {f.kind === 'trend' && (
        <>
          <select
            className="tf-select"
            value={f.op}
            title={trendTip}
            onChange={(e) => setFilter(i, { ...f, op: e.target.value === '<' ? '<' : '>' })}
          >
            <option value=">">&gt;</option>
            <option value="<">&lt;</option>
          </select>
          {numberInput(f.value, (v) => setFilter(i, { ...f, value: v }))}
        </>
      )}
      {isTimed(f) && (
        <select
          className={'tf-select scr-tf' + (f.timeframe ? ' on' : '')}
          value={f.timeframe ?? ''}
          title={t('scrFilterTfTip')}
          onChange={(e) =>
            setFilter(i, {
              ...f,
              timeframe: isScanTimeframe(e.target.value) ? e.target.value : undefined
            })
          }
        >
          <option value="">= {timeframeLabel(cur.timeframe)}</option>
          {SCAN_TIMEFRAMES.map((tf) => (
            <option key={tf} value={tf}>
              {timeframeLabel(tf)}
            </option>
          ))}
        </select>
      )}
      <button
        className="lm-x"
        title={t('scrRemove')}
        onClick={() => update({ filters: state.filters.filter((_, k) => k !== i) })}
      >
        ×
      </button>
    </div>
  )

  // The candles of an indicator filter: any of these timeframes (a source that does not have it leaves the symbol out)
  const heavyTimeframe = state.filters.some(isTimed) ? (
    <label className="al-field">
      <span>{t('scrTimeframe')}</span>
      <select
        className="tf-select"
        value={cur.timeframe}
        onChange={(e) => update({ timeframe: e.target.value as Timeframe })}
        title={t('scrTimeframeTip')}
      >
        {SCAN_TIMEFRAMES.map((tf) => (
          <option key={tf} value={tf}>
            {timeframeLabel(tf)}
          </option>
        ))}
      </select>
    </label>
  ) : null

  const filteredScreens = screens
    .filter((s) => s.name.toLowerCase().includes(screenFilter.trim().toLowerCase()))
    .sort((x, y) =>
      screenSort === 'recent'
        ? (y.usedAt ?? 0) - (x.usedAt ?? 0) || x.name.localeCompare(y.name)
        : x.name.localeCompare(y.name)
    )
  // One line under each saved screen: market, timeframes, number of filters
  const screenSummary = (s: SavedScreen): string =>
    [
      t(CLASS_LABEL[s.assetClass] ?? 'hotStocks'),
      s.source === 'market' ? null : (listOf(s.source)?.name ?? t('scrListGoneShort')),
      scanTimeframes(s.filters, draftOf(s).timeframe).map(timeframeLabel).join(' + '),
      t('scrFilterCount').replace('{n}', String(s.filters.length))
    ]
      .filter(Boolean)
      .join(' · ')

  return (
    <div className="screener">
      <div className="wl-tabbar scr-tabbar">
        {/* NEW stays on the left: a blank screen is always one click away */}
        <div
          className={'wl-tab scr-new' + (active === NEW_TAB ? ' active' : '')}
          onClick={() => setActive(NEW_TAB)}
          title={t('scrNewTip')}
        >
          <span>+</span>
          <span className="wl-tab-name">{t('scrNewTab')}</span>
        </div>
        <div
          className="wl-tabs"
          ref={tabsRef}
          onWheel={(e) => {
            if (tabsRef.current && e.deltaY !== 0) tabsRef.current.scrollLeft += e.deltaY
          }}
        >
          {openIds.map((id) => {
            const ready = READY_SCREENS.find((r) => r.id === id)
            const s = screens.find((x) => x.id === id)
            const name = ready ? t(ready.name) : s?.name
            if (name === undefined) return null
            const dirty =
              s !== undefined &&
              drafts[id] !== undefined &&
              JSON.stringify(drafts[id]) !== JSON.stringify(draftOf(s))
            return (
              <div
                key={id}
                className={
                  'wl-tab scr-tab' + (id === active ? ' active' : '') + tabDnd.dropClass(id)
                }
                title={`${name}\n${t(ready ? 'scrReadyTabTip' : 'scrTabTip')}`}
                onClick={() => setActive(id)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  duplicateTab(id)
                }}
                {...tabDnd.rowProps(id)}
                {...tabDnd.handleProps(id)}
              >
                <span className="wl-tab-name">{name}</span>
                {dirty && (
                  <span className="scr-dirty" title={t('scrModified')}>
                    ●
                  </span>
                )}
                <button
                  className="scr-tab-x"
                  title={t(ready ? 'scrCloseReady' : 'scrCloseTab')}
                  onClick={(e) => {
                    e.stopPropagation()
                    closeTab(id)
                  }}
                >
                  ×
                </button>
              </div>
            )
          })}
        </div>
        <div className="wl-colwrap" ref={readyMenu.ref} style={{ marginLeft: 0 }}>
          <button
            className="pill scr-list-btn"
            title={t('scrReadyTitle')}
            onClick={() => readyMenu.setOpen(!readyMenu.open)}
          >
            <ChecklistIcon />
          </button>
          {readyMenu.open && (
            <div className="wl-menu wl-menu-list scr-list-menu" ref={readyMenu.popRef}>
              <div className="wl-menu-title">{t('scrReadyTitle')}</div>
              {READY_SCREENS.map((r) => (
                <div key={r.id} className="scr-ready">
                  <button
                    className="wl-menu-item scr-list-item"
                    disabled={scanning}
                    onClick={() => runReady(r)}
                  >
                    <span className="scr-list-name">{t(r.name)}</span>
                    <small>{t(r.about)}</small>
                  </button>
                  <button
                    className="icon-btn"
                    title={t('scrReadyCopyTip')}
                    onClick={() => {
                      addCopy(r.id, t(r.name), readyDraft(r))
                      readyMenu.setOpen(false)
                    }}
                  >
                    <CopyIcon />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="wl-colwrap" ref={screenMenu.ref} style={{ marginLeft: 0 }}>
          <button
            className="pill scr-list-btn"
            title={t('scrOpenList').replace('{n}', String(screens.length))}
            onClick={() => screenMenu.setOpen(!screenMenu.open)}
          >
            ☰ {screens.length}
          </button>
          {screenMenu.open && (
            <div className="wl-menu wl-menu-list scr-list-menu" ref={screenMenu.popRef}>
              <div className="wl-menu-title">
                {t('scrSavedTitle')} ({screens.length}/{MAX_SAVED_SCREENS})
              </div>
              {screens.length > 0 && (
                <div className="scr-list-tools">
                  <input
                    className="wl-input"
                    autoFocus
                    placeholder={t('scrFilterScreens')}
                    value={screenFilter}
                    onChange={(e) => setScreenFilter(e.target.value)}
                    onKeyDown={(e) => {
                      // Enter opens the first screen of the list
                      if (e.key === 'Enter' && filteredScreens[0]) openTab(filteredScreens[0].id)
                    }}
                  />
                  <button
                    className="pill"
                    title={t('scrSortTip')}
                    onClick={() => setScreenSort(screenSort === 'recent' ? 'name' : 'recent')}
                  >
                    {t(screenSort === 'recent' ? 'scrSortRecent' : 'scrSortName')}
                  </button>
                </div>
              )}
              <div className="scr-list-scroll">
                {screens.length === 0 && <div className="wl-menu-hint">{t('scrNoSaved')}</div>}
                {filteredScreens.map((s) => (
                  <button
                    key={s.id}
                    className="wl-menu-item scr-list-item"
                    onClick={() => openTab(s.id)}
                  >
                    <span className="scr-list-name">
                      {openIds.includes(s.id) ? '✓ ' : ''}
                      {s.name}
                    </span>
                    <small>{screenSummary(s)}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="hot-classes">
        {ASSET_CLASSES.map((c) => (
          <button
            key={c}
            className={'pill' + (c === state.assetClass ? ' on' : '')}
            onClick={() => update({ assetClass: c })}
          >
            {t(CLASS_LABEL[c])}
          </button>
        ))}
      </div>
      <div className="wl-toolbar">
        <label className="al-field">
          <span>{t('scrSource')}</span>
          <select
            className="tf-select"
            value={picked?.id ?? cur.source}
            onChange={(e) => update({ source: e.target.value })}
          >
            <option value="market">{t('scrSourceMarket')}</option>
            {inList && !picked && <option value={cur.source}>{t('scrListGoneShort')}</option>}
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.items.length})
              </option>
            ))}
          </select>
        </label>
        <InfoDot text={t('scrSourceTip')} align="right" />
      </div>
      <div className="wl-toolbar">
        <input
          className="wl-input"
          style={{ flex: 1, minWidth: 80 }}
          placeholder={t('scrSaveName')}
          value={screenName}
          maxLength={60}
          onChange={(e) => setScreenName(e.target.value)}
        />
        <button
          className="pill"
          disabled={
            screenName.trim() === '' ||
            (activeScreen !== null && !modified && screenName.trim() === activeScreen.name)
          }
          onClick={() => void saveScreen()}
        >
          {activeScreen ? t('scrSaveChanges') : t('scrSaveScreen')}
        </button>
        {activeScreen && (
          <button className="pill" onClick={deleteScreen}>
            {t('scrDeleteScreen')}
          </button>
        )}
      </div>
      <div className="wl-toolbar">
        {heavyTimeframe}
        <span className="wl-colwrap" ref={colMenu.ref}>
          <button className="pill" onClick={() => colMenu.setOpen(!colMenu.open)}>
            ▦ {t('wlColumns')}
          </button>
          {colMenu.open && (
            <div className="wl-menu wl-menu-cols" ref={colMenu.popRef}>
              {SCREENER_COLUMNS.map((k) => (
                <label
                  key={k}
                  className="wl-col-item"
                  title={k === 'trendScore' ? trendTip : undefined}
                >
                  <input
                    type="checkbox"
                    checked={cur.columns.includes(k)}
                    onChange={() => toggleColumn(k)}
                  />
                  {t(COLUMN_LABEL[k])}
                </label>
              ))}
              <button
                className="wl-menu-item"
                onClick={() => update({ columns: DEFAULT_SCREENER_COLUMNS })}
              >
                {t('wlColsReset')}
              </button>
            </div>
          )}
        </span>
      </div>
      <div className="scr-filters">
        {state.filters.length > 1 && <div className="oc-label">{t('scrAnd')}</div>}
        {state.filters.map(filterRow)}
        <div className="wl-toolbar">
          <button
            className="pill"
            disabled={state.filters.length >= 8}
            onClick={() => update({ filters: [...state.filters, newFilter('quote')] })}
          >
            + {t('scrAddFilter')}
          </button>
          {scanning ? (
            // the scan stops at its next symbol and keeps what it found
            <button className="pill scr-stop" title={t('scrStopTip')} onClick={stopScan}>
              {t('scrStop')}
            </button>
          ) : (
            <button
              className="pill on"
              disabled={busy}
              onClick={() => void (heavy ? scan() : load(state.assetClass))}
            >
              {heavy ? t('scrScan') : t('wlRefresh')}
            </button>
          )}
          {heavy && (
            <select
              className="tf-select"
              value={slow ? 'all' : String(depth)}
              title={t('scrDepthTip')}
              onChange={(e) => {
                const v = e.target.value
                setSlow(v === 'all')
                if (v !== 'all') setDepth(Number(v))
              }}
            >
              {SCAN_DEPTHS.map((n) => (
                <option key={n} value={n}>
                  {t('scrDepth').replace('{n}', String(n))}
                </option>
              ))}
              <option value="all">{t('scrDepthAll')}</option>
            </select>
          )}
          <InfoDot text={[t('scrTip'), t('scrScanTip').replace('{n}', String(depth))]} />
          <span className="wl-status">
            {busy || scanning
              ? progress && progress.total > 0
                ? t('scrProgress')
                    .replace('{done}', String(progress.done))
                    .replace('{total}', String(progress.total))
                    .replace('{kept}', String(progress.kept))
                : t('scrScanning')
              : `${result.length}${scanned ? ` / ${scanned.scanned}` : ` / ${rows.length}`}${asOf ? ` · ${formatClock(asOf)}` : ''}`}
          </span>
        </div>
      </div>
      {error && <div className="ds-warn">{error}</div>}
      {heavy && !scanned && !busy && (
        <div className="wl-hint small">{t(needsScan(cur) ? 'scrNeedScan' : 'scrNeedScanList')}</div>
      )}
      {heavy && scanned?.stale && !busy && <div className="wl-hint small">{t('scrStale')}</div>}
      {heavy && scanned?.failed && !scanned.stale && !busy && (
        <div className="ds-warn">
          {t('scrFailed')
            .replace('{n}', String(scanned.failed.count))
            .replace('{e}', scanned.failed.error)}
        </div>
      )}
      {heavy && scanned?.truncated && !scanned.stale && !busy && (
        <div className="wl-hint small scr-more">
          <span>
            {t('scrTruncated')
              .replace('{done}', String(scanned.nextOffset ?? depth))
              .replace('{left}', String(scanned.remaining ?? ''))}
          </span>
          <button className="pill" onClick={() => void scan(true)}>
            {t('scrScanMore').replace('{n}', String(Math.min(depth, scanned.remaining ?? depth)))}
          </button>
        </div>
      )}
      <QuoteTable
        rows={result}
        columns={columns}
        sortKey="changePct"
        onOpen={openSymbol}
        openInTab={openInTab}
        empty={busy ? t('loading') : t('scrEmpty')}
      />
    </div>
  )
}

export default ScreenerPanel
