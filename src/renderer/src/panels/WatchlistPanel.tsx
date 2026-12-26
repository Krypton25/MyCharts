import { isOnline } from '../lib/online'
import RefreshButton from '../components/RefreshButton'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useDraggedPref, usePref } from '../lib/usePref'
import { useWatchlists } from '../lib/watchlistStore'
import { rowKeys } from '../lib/rowKeys'
import { usePanelShown } from '../lib/visibility'
import AutoWatchlists from './AutoWatchlists'
import Flyout from '../components/Flyout'
import { askConfirm } from '../components/ConfirmHost'
import DelayMark from '../components/DelayMark'
import { useKeepInView } from '../lib/useKeepInView'
import { useDismiss } from '../lib/useDismiss'
import { usePopover } from '../lib/usePopover'
import RefreshSelect from '../components/RefreshSelect'
import { symbolLabel } from '../lib/symbolLabel'
import { ListLogo } from '../components/SymbolLogo'
import LogoCredit from '../components/LogoCredit'
import { useLogoPrefs } from '../lib/symbolLogos'
import { useWeekend } from '../lib/useWeekend'
import { useMarketClocks, type MarketClock } from '../lib/useMarketClocks'
import { marketOf, type Market } from '../../../shared/usMarket'
import TickerDetails, { MAX_DETAILS_HEIGHT, MIN_DETAILS_HEIGHT } from '../components/TickerDetails'
import InfoDot from '../components/InfoDot'
import {
  REFRESH_WATCHLIST,
  isRefreshDue,
  isRefreshRate,
  tickMs,
  type RefreshRate
} from '../../../shared/refresh'
import { t } from '../i18n'
import { delayLabel, providerDelayMin } from '../lib/dataDelay'
import { requestCompare } from '../lib/useCompare'
import {
  COLUMNS,
  DEFAULT_COLUMNS,
  EXTRA_COLUMNS,
  compareCells,
  sanitizeColumns,
  type ColKey,
  type SortKey
} from '../lib/quoteColumns'
import { inkOf } from '../lib/readableColor'
import { useDragReorder } from '../lib/useDragReorder'
import { useLongPressReorder } from '../lib/useLongPressReorder'
import {
  LIST_COLORS,
  MAX_ITEMS,
  MAX_NAME,
  addItem as addItemTo,
  addList,
  addSection,
  colorList,
  protectList,
  deleteList as deleteListFrom,
  entryId,
  itemsOf,
  keyOf,
  markById,
  removeItem as removeItemFrom,
  removeSection,
  removeSectionWithItems,
  renameList,
  reorderList,
  reorderLists,
  sectionItems,
  setMark,
  updateSection,
  visibleEntries
} from '../lib/watchlistState'
import type { PanelProps } from './registry'
import WatchlistSearch from './WatchlistSearch'
import { usePerformanceMode } from '../lib/performanceMode'
import { isTouchClient } from '../lib/usePhone'
import { LockIcon, UnlockIcon } from '../components/Icons'
import SettingsItem from '../components/SettingsItem'
import { effectiveRate } from '../lib/liveRates'
import {
  TICKER_MARKS,
  isSection,
  type QuoteResult,
  type WatchlistEntry,
  type WatchlistItem,
  type WatchlistsState
} from '../../../shared/watchlists'

const DEFAULT_RATE: RefreshRate = 'live' // personal lists are Live unless the user picks another rate
const CHUNK = 6 // symbols per request: rows fill in progressively

// Last quotes seen (kept while the app is open, so reopening the panel shows values immediately)
const quoteCache = new Map<string, QuoteResult>()

const SYMBOL_MIN = 64 // px, the Symbol column while it was not resized

type NameMode = { kind: 'new' } | { kind: 'rename' } | { kind: 'section' } | null

function PersonalWatchlist({
  providerId,
  symbol,
  openSymbol,
  openInTab
}: PanelProps): React.JSX.Element {
  const [logoPrefs] = useLogoPrefs() // logo left of the ticker (Settings > Appearance)
  const isWeekend = useWeekend()
  const clocks = useMarketClocks() // pre / after-hours dots and holiday marks of the US and Toronto stocks
  const [data, setData, loaded] = useWatchlists()
  const [quotes, setQuotes] = useState<Record<string, QuoteResult>>(() =>
    Object.fromEntries(quoteCache)
  )
  const [pending, setPending] = useState(0) // quote requests in progress
  const [error, setError] = useState<string | null>(null)
  const [nameMode, setNameMode] = useState<NameMode>(null)
  const [nameText, setNameText] = useState('')
  const [savedRate, setSavedRate] = usePref<unknown>('watchlistRefresh', null)
  const rate: RefreshRate = isRefreshRate(savedRate) ? savedRate : DEFAULT_RATE // refresh rate of the quotes
  const [details, setDetails] = usePref<boolean>('wlDetails', true) // strip of details under the list
  const [savedHeight, setDetailsHeight] = useDraggedPref<number>('wlDetailsHeight', 170)
  const detailsHeight = Math.max(MIN_DETAILS_HEIGHT, Math.min(MAX_DETAILS_HEIGHT, savedHeight))
  const lastFetchRef = useRef<Record<string, number>>({}) // per source: when its quotes were last requested
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null)
  // Touch screen: the order is locked until asked for, a thumb scrolling along the left edge would move the rows
  const touch = isTouchClient()
  const [touchReorder, setTouchReorder] = usePref<boolean>('watchlistTouchReorder', false)
  const canReorder = sort === null && (!touch || touchReorder)
  const [listMenu, setListMenu] = useState(false)
  const [markMenu, setMarkMenu] = useState<{ x: number; y: number; item: WatchlistItem } | null>(
    null
  )
  const [addToList, setAddToList] = useState(false) // the "add to watchlist" part of that menu is unfolded
  const [searchFocus, setSearchFocus] = useState(0) // bumped to send the cursor to the search box
  const [sectionEdit, setSectionEdit] = useState<{ id: string; text: string } | null>(null)
  const [sectionMenu, setSectionMenu] = useState<{ x: number; y: number; id: string } | null>(null)
  const [savedColumns, setSavedColumns] = usePref<unknown>('watchlistColumns', null)
  const columns = useMemo(() => sanitizeColumns(savedColumns), [savedColumns])
  const setColumns = (change: (cur: ColKey[]) => ColKey[]): void => {
    const next = change(columns)
    if (next !== columns) setSavedColumns(next)
  }
  const [colMenu, setColMenu] = useState(false)
  const allLists = usePopover() // every list in one menu, for when the tabs no longer fit
  const [listFilter, setListFilter] = useState('')
  const [colWidths, setColWidths] = useDraggedPref<Record<string, number>>('watchlistColWidths', {}) // pixels, for the columns the user resized
  const [colDrop, setColDrop] = useState<ColKey | null>(null) // header the dragged column is over
  const [sourceNames, setSourceNames] = useState<Record<string, string>>({})
  const colMenuRef = useRef<HTMLDivElement>(null)

  const columnsRef = useRef<ColKey[]>(columns)
  const aliveRef = useRef(true)
  const pendingRef = useRef(0)
  const itemsRef = useRef<WatchlistItem[]>([])
  const tabsRef = useRef<HTMLDivElement>(null)
  const tabs2Ref = useRef<HTMLDivElement>(null)
  const [tabsCanLeft, setTabsCanLeft] = useState(false)
  const [tabsCanRight, setTabsCanRight] = useState(false)
  const measureTabs = useCallback((): void => {
    const el = tabsRef.current
    if (!el) return
    setTabsCanLeft(el.scrollLeft > 1)
    setTabsCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
  }, [])
  const tabbarRef = useRef<HTMLDivElement>(null) // contains the list menu
  const markMenuRef = useRef<HTMLDivElement>(null)
  useKeepInView(markMenuRef, markMenu !== null)
  const sectionMenuRef = useRef<HTMLDivElement>(null)
  useKeepInView(sectionMenuRef, sectionMenu !== null)

  const activeList = data.lists.find((l) => l.id === data.activeId) ?? data.lists[0]
  const items = useMemo(() => itemsOf(activeList), [activeList])
  const marks = data.marks ?? {}

  useEffect(() => {
    itemsRef.current = items
    columnsRef.current = columns
  })

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  // Display names of the sources (for the Source column)
  useEffect(() => {
    window.api
      .listProviders()
      .then((ps) => setSourceNames(Object.fromEntries(ps.map((p) => [p.id, p.name]))))
  }, [])

  // Quotes for a set of items, in small batches so rows appear progressively
  const fetchQuotes = useCallback(
    async (list: WatchlistItem[], maxAgeSec?: number): Promise<void> => {
      if (list.length === 0) return
      const now = Date.now()
      for (const it of list) lastFetchRef.current[it.providerId] = now
      pendingRef.current++
      setPending(pendingRef.current)
      try {
        for (let i = 0; i < list.length; i += CHUNK) {
          const wantExtras = EXTRA_COLUMNS.some((c) => columnsRef.current.includes(c))
          const res = await window.api.getQuotes({
            items: list.slice(i, i + CHUNK),
            maxAgeSec,
            wantExtras
          })
          if (!aliveRef.current) return
          if (!res.ok) {
            setError(res.error)
            return
          }
          setError(null)
          for (const q of res.quotes) quoteCache.set(keyOf(q.providerId, q.symbol), q)
          setQuotes((prev) => {
            const next = { ...prev }
            for (const q of res.quotes) next[keyOf(q.providerId, q.symbol)] = q
            return next
          })
        }
      } catch (e) {
        console.error('Quotes failed:', e)
      } finally {
        pendingRef.current--
        if (aliveRef.current) setPending(pendingRef.current)
      }
    },
    []
  )

  // Refresh when the panel opens, the profile changes or another list is selected; a ticker added from anywhere else
  // (a phone, the Auto lists, a menu) has no figure yet: it is asked for at once
  const openedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!loaded) return
    const opened = openedRef.current === data.activeId
    openedRef.current = data.activeId
    void fetchQuotes(
      opened ? items.filter((it) => !quoteCache.has(keyOf(it.providerId, it.symbol))) : items
    )
  }, [loaded, data.activeId, items, fetchQuotes])

  // Refresh rate (only while this panel is open). Each source follows the rate on its own: "Live" means the fastest
  // free rate of that source. The tick is the shortest one among the sources of the list.
  const sourcesKey = [...new Set(items.map((i) => i.providerId))].sort().join(',')
  // Sources of this list and the delay each one announces: the badge shows the worst of them
  const delayNote = useMemo(() => {
    const worst = [...new Set(items.map((i) => i.providerId))]
      .map((id) => ({ id, min: providerDelayMin(id) }))
      .sort((a, b) => b.min - a.min)[0]
    return worst && worst.min > 0 ? { text: delayLabel(worst.min), id: worst.id } : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourcesKey])
  const onScreen = usePanelShown() // window and panel on screen
  const performanceMode = usePerformanceMode()
  useEffect(() => {
    if (!loaded || !sourcesKey) return
    const sources = sourcesKey.split(',')
    // "Live" in seconds (lib/liveRates.ts: slower in Performance mode; never faster than the source allows)
    const every = effectiveRate(rate, 'watchlist', performanceMode)
    const tick = Math.min(...sources.map((p) => tickMs(every, p)))
    const timer = window.setInterval(() => {
      if (pendingRef.current > 0 || !onScreen() || !isOnline()) return
      const now = Date.now()
      const due = itemsRef.current.filter((it) =>
        isRefreshDue(every, it.providerId, lastFetchRef.current[it.providerId] ?? 0, now)
      )
      if (due.length > 0) void fetchQuotes(due, 0)
    }, tick)
    return () => window.clearInterval(timer)
  }, [loaded, rate, sourcesKey, fetchQuotes, onScreen, performanceMode])

  // The tab strip has no scrollbar: arrows appear on the right when the tabs overflow
  useEffect(() => {
    measureTabs()
    const el = tabsRef.current
    if (!el) return
    const ro = new ResizeObserver(measureTabs)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measureTabs, data.lists.length])

  // The selected tab stays in view
  useEffect(() => {
    tabsRef.current
      ?.querySelector('.wl-tab.active')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    tabs2Ref.current
      ?.querySelector('.wl-tab.active')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [data.activeId, data.lists.length])

  useDismiss(tabbarRef, listMenu, () => setListMenu(false))
  useDismiss(markMenuRef, markMenu !== null, () => setMarkMenu(null))
  useDismiss(sectionMenuRef, sectionMenu !== null, () => setSectionMenu(null))
  useDismiss(colMenuRef, colMenu, () => setColMenu(false))

  // ---------- Lists ----------

  const selectList = (id: string): void => {
    setData((d) => ({ ...d, activeId: id }))
    setNameMode(null)
    setError(null)
    setListMenu(false)
  }

  const startName = (kind: 'new' | 'rename' | 'section'): void => {
    setNameMode({ kind })
    setNameText(kind === 'rename' ? activeList.name : '')
    setError(null)
    setListMenu(false)
  }

  const commitName = (): void => {
    const name = nameText.replace(/\s+/g, ' ').trim()
    if (!name || name.length > MAX_NAME) {
      setError(t('wlNameInvalid'))
      return
    }
    if (nameMode?.kind === 'section') {
      setData((d) => addSection(d, d.activeId, name))
    } else {
      const taken = data.lists.some(
        (l) =>
          l.name.toLowerCase() === name.toLowerCase() &&
          !(nameMode?.kind === 'rename' && l.id === activeList.id)
      )
      if (taken) {
        setError(t('wlNameTaken'))
        return
      }
      setData((d) =>
        nameMode?.kind === 'rename' ? renameList(d, d.activeId, name) : addList(d, name)
      )
    }
    setNameMode(null)
    setError(null)
  }

  const deleteList = (): void => {
    setListMenu(false)
    if (data.lists.length <= 1) return
    const id = data.activeId
    void askConfirm(t('wlDeleteConfirm').replace('{name}', activeList.name)).then((ok) => {
      if (ok) setData((d) => deleteListFrom(d, id))
    })
  }

  // ---------- Items ----------

  const addItem = (pid: string, sym: string): void => {
    const value = sym.trim().toUpperCase()
    if (!value) return
    if (items.length >= MAX_ITEMS) {
      setError(t('wlLimit'))
      return
    }
    if (items.some((i) => i.providerId === pid && i.symbol === value)) return
    const item: WatchlistItem = { providerId: pid, symbol: value }
    setError(null)
    setData((d) => addItemTo(d, d.activeId, item))
  }

  const removeItem = (item: WatchlistItem): void =>
    setData((d) => removeItemFrom(d, d.activeId, item))

  // ---------- Sorting (1st click: natural direction, 2nd: reversed, 3rd: back to list order) ----------

  const toggleSort = (key: SortKey): void => {
    const first: 1 | -1 = key === 'symbol' ? 1 : -1
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, dir: first }
      return prev.dir === first ? { key, dir: first === 1 ? -1 : 1 } : null
    })
  }

  // What the table shows. Sorting keeps the sections where they are and orders the tickers inside each one,
  // so the groups the user made are not lost.
  const rows = useMemo(() => {
    const visible = visibleEntries(activeList.items)
    if (!sort) return visible
    const value = (it: WatchlistItem): number | string | null => {
      if (sort.key === 'symbol') return it.symbol
      const q = quotes[keyOf(it.providerId, it.symbol)]
      const col = COLUMNS.find((c) => c.key === sort.key)
      return q && q.ok && col ? col.value(q, sourceNames[it.providerId] ?? it.providerId) : null
    }
    const compare = (a: WatchlistItem, b: WatchlistItem): number =>
      compareCells(value(a), value(b), sort.dir)
    const out: WatchlistEntry[] = []
    let block: WatchlistItem[] = []
    const flush = (): void => {
      out.push(...block.sort(compare))
      block = []
    }
    for (const e of visible) {
      if (isSection(e)) {
        flush()
        out.push(e)
      } else block.push(e)
    }
    flush()
    return out
  }, [activeList, quotes, sort, sourceNames])

  // ---------- Drag and drop ----------

  const rowDnd = useDragReorder(rows, entryId, (ids) =>
    setData((d) => reorderList(d, d.activeId, ids))
  )
  // Touch (web app on a phone): the grip of a row picks it up at once, sliding the finger moves it
  const tableRef = useRef<HTMLDivElement>(null)
  const rowTouch = useLongPressReorder(
    tableRef,
    (from, to) => {
      const ids = rows.map(entryId)
      const a = ids.indexOf(from)
      const b = ids.indexOf(to)
      if (a < 0 || b < 0 || a === b) return
      ids.splice(a, 1)
      ids.splice(b, 0, from) // down: lands after the target, up: before it
      setData((d) => reorderList(d, d.activeId, ids))
    },
    canReorder,
    true
  )
  // Drop mark of a touch drag: the line on the side where the held row would land
  const touchClass = (id: string): string => {
    if (rowTouch.dragged === null) return ''
    if (rowTouch.dragged === id) return ' dragging'
    if (rowTouch.over !== id) return ''
    const ids = rows.map(entryId)
    return ids.indexOf(rowTouch.dragged) < ids.indexOf(id) ? ' drop-after' : ' drop-before'
  }
  const manualLists = data.lists.filter((l) => !l.mark)
  const markedLists = data.lists.filter((l) => !!l.mark) // temporary lists (one per marker symbol)
  // only the manual lists are reordered by hand; the temporary ones keep their place after them
  const tabDnd = useDragReorder(
    manualLists,
    (l) => l.id,
    (ids) =>
      setData((d) => reorderLists(d, [...ids, ...d.lists.filter((l) => l.mark).map((l) => l.id)])),
    'x'
  )

  // The strip shows what the chart shows: clicking a row opens it, so the two always agree
  const selected = quotes[keyOf(providerId, symbol)]
  const selectedQuote = selected && selected.ok ? selected : null
  // In the order of the user, not of the catalogue
  const shown = columns
    .map((k) => COLUMNS.find((c) => c.key === k))
    .filter((c): c is (typeof COLUMNS)[number] => c !== undefined)
  const widthOf = (c: (typeof COLUMNS)[number]): number | null =>
    typeof colWidths[c.key] === 'number' ? colWidths[c.key] : null
  // Rows locked on a touch screen keep the height the grip gives them: high enough for a finger, and nothing jumps
  const gripRoom = touch ? (
    <span className="wl-grip" style={{ visibility: 'hidden' }} aria-hidden="true">
      ⋮⋮
    </span>
  ) : (
    <span />
  )
  const gripW = touch ? 22 : 8 // room for a finger
  const symbolW = typeof colWidths.symbol === 'number' ? colWidths.symbol : null
  // every column resized by hand: the × takes the room left, so it stays at the right end
  const allFixed = symbolW !== null && shown.every((c) => widthOf(c) !== null)
  const gridTemplate = [
    `${gripW}px 10px`,
    symbolW !== null ? `${symbolW}px` : `minmax(${SYMBOL_MIN}px, 1.4fr)`,
    ...shown.map((c) => (widthOf(c) !== null ? `${widthOf(c)}px` : `minmax(${c.min}px, 1fr)`)),
    allFixed ? 'minmax(18px, 1fr)' : '18px'
  ].join(' ')
  const tableMin =
    gripW +
    10 +
    (symbolW ?? SYMBOL_MIN) +
    shown.reduce((s, c) => s + (widthOf(c) ?? c.min), 0) +
    18 +
    8 * (shown.length + 4) +
    3
  const toggleColumn = (k: ColKey): void =>
    setColumns((cur) => {
      const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] // a new column goes last
      return next.length === 0 ? cur : sanitizeColumns(next) // at least one column
    })

  // Drag a header onto another: the column takes its place
  const moveColumn = (from: ColKey, to: ColKey): void => {
    if (from === to) return
    setColumns((cur) => {
      const a = cur.indexOf(from)
      const b = cur.indexOf(to)
      if (a < 0 || b < 0) return cur
      const next = cur.filter((k) => k !== from)
      next.splice(b, 0, from)
      return next
    })
  }

  // Touch (web app on a phone): a long press on a header picks the column up, lifting the finger drops it
  const headRef = useRef<HTMLDivElement>(null)
  const colTouch = useLongPressReorder(headRef, (from, to) =>
    moveColumn(from as ColKey, to as ColKey)
  )

  // Drag the right edge of a header to resize it; double-click puts the automatic width back
  const startResize = (e: React.MouseEvent, key: SortKey, min: number): void => {
    e.preventDefault()
    e.stopPropagation()
    const cell = (e.currentTarget as HTMLElement).parentElement
    const startW = cell ? cell.getBoundingClientRect().width : min
    const startX = e.clientX
    const start = colWidths
    const move = (ev: MouseEvent): void => {
      const w = Math.max(36, Math.round(startW + ev.clientX - startX))
      setColWidths({ ...start, [key]: w })
    }
    const up = (): void => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }
  const resetWidth = (k: SortKey): void => {
    const next = { ...colWidths }
    delete next[k]
    setColWidths(next)
  }

  const resizeBar = (key: SortKey, min: number): React.JSX.Element => (
    <i
      className="wl-resize"
      onMouseDown={(ev) => startResize(ev, key, min)}
      onDoubleClick={() => resetWidth(key)}
      onClick={(ev) => ev.stopPropagation()}
    />
  )

  const openMarkMenu = (e: React.MouseEvent, item: WatchlistItem): void => {
    e.stopPropagation()
    const r = e.currentTarget.getBoundingClientRect()
    setListMenu(false)
    setAddToList(false)
    setMarkMenu({ x: r.left, y: r.bottom + 2, item })
  }

  // Right-click anywhere on a row opens the same menu, where the pointer is
  const openRowMenu = (e: React.MouseEvent, item: WatchlistItem): void => {
    e.preventDefault()
    e.stopPropagation()
    setListMenu(false)
    setAddToList(false)
    setMarkMenu({ x: e.clientX, y: e.clientY, item })
  }

  // Right-click (or long press on a phone) on a section line: rename or delete it
  const openSectionMenu = (e: React.MouseEvent, id: string): void => {
    e.preventDefault()
    e.stopPropagation()
    setListMenu(false)
    setMarkMenu(null)
    setSectionMenu({ x: e.clientX, y: e.clientY, id })
  }

  const deleteSection = (id: string, withItems: boolean): void => {
    setSectionMenu(null)
    if (!withItems) {
      setData((d) => removeSection(d, d.activeId, id))
      return
    }
    const name = activeList.items.find((e) => isSection(e) && e.id === id)
    const n = sectionItems(activeList, id).length
    void askConfirm(
      t('wlDeleteSectionConfirm')
        .replace('{name}', name && isSection(name) ? name.name : '')
        .replace('{n}', String(n)),
      { yes: t('wlDeleteSectionYes') }
    ).then((ok) => {
      if (ok) setData((d) => removeSectionWithItems(d, d.activeId, id))
    })
  }

  const commitSectionName = (): void => {
    if (!sectionEdit) return
    const name = sectionEdit.text.replace(/\s+/g, ' ').trim()
    if (name && name.length <= MAX_NAME)
      setData((d) => updateSection(d, d.activeId, sectionEdit.id, { name }))
    setSectionEdit(null)
  }

  const renderTab = (
    l: WatchlistsState['lists'][number],
    temporary: boolean
  ): React.JSX.Element => {
    const mark = markById(l.mark)
    return (
      <div
        key={l.id}
        className={
          'wl-tab' +
          (temporary ? ' temp' : '') +
          (l.id === data.activeId ? ' active' : '') +
          (temporary ? '' : tabDnd.dropClass(l.id))
        }
        title={`${l.name} (${itemsOf(l).length})`}
        {...(temporary ? {} : tabDnd.rowProps(l.id))}
        {...(temporary ? {} : tabDnd.handleProps(l.id))}
        onClick={() => selectList(l.id)}
        onDoubleClick={() => {
          selectList(l.id)
          startName('rename')
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          selectList(l.id)
          setMarkMenu(null)
          setListMenu(true)
        }}
      >
        {mark ? (
          <span className="wl-tab-mark" style={{ color: inkOf(mark.color) }}>
            {mark.glyph}
          </span>
        ) : (
          l.color && <span className="wl-dot" style={{ background: l.color }} />
        )}
        {/* temporary lists show only their symbol */}
        {!temporary && <span className="wl-tab-name">{l.name}</span>}
        <span className="wl-tab-count">{itemsOf(l).length}</span>
      </div>
    )
  }

  return (
    <div className="wl wl-split">
      <div className="wl-top">
        <div className="wl-tabbar" ref={tabbarRef}>
          <div
            className="wl-tabs"
            ref={tabsRef}
            onScroll={measureTabs}
            onWheel={(e) => {
              if (tabsRef.current && e.deltaY !== 0) tabsRef.current.scrollLeft += e.deltaY
            }}
          >
            {manualLists.map((l) => renderTab(l, false))}
          </div>
          {(tabsCanLeft || tabsCanRight) && (
            <>
              <button
                type="button"
                className="src-arrow"
                disabled={!tabsCanLeft}
                onClick={() => tabsRef.current?.scrollBy({ left: -120, behavior: 'smooth' })}
                title="◀"
              >
                ◀
              </button>
              <button
                type="button"
                className="src-arrow"
                disabled={!tabsCanRight}
                onClick={() => tabsRef.current?.scrollBy({ left: 120, behavior: 'smooth' })}
                title="▶"
              >
                ▶
              </button>
            </>
          )}
          <div className="wl-colwrap" ref={allLists.ref} style={{ marginLeft: 0 }}>
            <button
              className="icon-btn"
              title={t('wlAllLists').replace('{n}', String(manualLists.length))}
              onClick={() => allLists.setOpen(!allLists.open)}
            >
              ▾
            </button>
            {allLists.open && (
              <div className="wl-menu wl-menu-list scr-list-menu" ref={allLists.popRef}>
                <div className="wl-menu-title">
                  {t('wlAllListsTitle')} ({manualLists.length})
                </div>
                {manualLists.length > 6 && (
                  <input
                    className="wl-input"
                    autoFocus
                    placeholder={t('scrFilterScreens')}
                    value={listFilter}
                    onChange={(e) => setListFilter(e.target.value)}
                  />
                )}
                <div className="scr-list-scroll">
                  {manualLists
                    .filter((l) => l.name.toLowerCase().includes(listFilter.trim().toLowerCase()))
                    .map((l) => (
                      <button
                        key={l.id}
                        className="wl-menu-item"
                        onClick={() => {
                          selectList(l.id)
                          allLists.setOpen(false)
                        }}
                      >
                        {l.id === data.activeId ? '✓ ' : ''}
                        {l.name} <span className="wl-tab-count">{itemsOf(l).length}</span>
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
          <button className="icon-btn" title={t('wlNewList')} onClick={() => startName('new')}>
            +
          </button>
          <button
            className="icon-btn"
            title={t('wlListMenu')}
            onClick={() => {
              setMarkMenu(null)
              setListMenu((v) => !v)
            }}
          >
            ⋯
          </button>
          {listMenu && (
            <Flyout className="wl-menu wl-menu-list">
              <div className="wl-menu-title">{activeList.name}</div>
              <button className="wl-menu-item" onClick={() => startName('rename')}>
                {t('wlRenameList')}
              </button>
              <button className="wl-menu-item" onClick={() => startName('section')}>
                {t('wlAddSection')}
              </button>
              <div className="wl-menu-label">{t('wlTabColor')}</div>
              <div className="wl-swatches">
                {LIST_COLORS.map((c) => (
                  <button
                    key={c}
                    className={'wl-swatch' + (activeList.color === c ? ' on' : '')}
                    style={{ background: c }}
                    onClick={() => setData((d) => colorList(d, d.activeId, c))}
                  />
                ))}
                <button
                  className="wl-swatch none"
                  title={t('wlNoColor')}
                  onClick={() => setData((d) => colorList(d, d.activeId, null))}
                >
                  ∅
                </button>
              </div>
              <label className="wl-menu-item wl-menu-check" title={t('wlProtectTip')}>
                <input
                  type="checkbox"
                  checked={activeList.protect === true}
                  onChange={(e) => setData((d) => protectList(d, d.activeId, e.target.checked))}
                />
                {t('wlProtect')}
              </label>
              <button
                className="wl-menu-item danger"
                disabled={data.lists.length <= 1}
                onClick={deleteList}
              >
                {t('wlDeleteList')}
              </button>
              <SettingsItem block="logos" close={() => setListMenu(false)} />
            </Flyout>
          )}
        </div>

        {markedLists.length > 0 && (
          <div className="wl-tabs wl-tabs-temp" ref={tabs2Ref} title={t('wlTempLists')}>
            {markedLists.map((l) => renderTab(l, true))}
          </div>
        )}
      </div>

      {/* the list scrolls on its own (both ways): the lists above and the details strip below stay put */}
      <div className="wl-scroll">
        {nameMode && (
          <div className="wl-toolbar">
            <input
              className="wl-input name"
              autoFocus
              value={nameText}
              maxLength={MAX_NAME}
              placeholder={
                nameMode.kind === 'section' ? t('wlSectionPlaceholder') : t('wlNamePlaceholder')
              }
              onChange={(e) => setNameText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitName()
                if (e.key === 'Escape') setNameMode(null)
              }}
            />
            <button className="pill" onClick={commitName}>
              {t('wlOk')}
            </button>
            <button className="pill" onClick={() => setNameMode(null)}>
              {t('wlCancel')}
            </button>
          </div>
        )}

        {activeList.mark && <div className="wl-hint small">{t('wlMarkListHint')}</div>}

        <WatchlistSearch
          currentProviderId={providerId}
          currentSymbol={symbol}
          isAdded={(pid, sym) =>
            items.some((i) => i.providerId === pid && i.symbol === sym.toUpperCase())
          }
          onAdd={addItem}
          focusSignal={searchFocus}
        />

        <div className="wl-toolbar">
          <RefreshButton busy={pending > 0} onClick={() => void fetchQuotes(items, 0)} />
          <span className="wl-live">
            <span className="wl-rate-label">{t('wlRefreshRate')}</span>
            <RefreshSelect
              value={rate}
              options={REFRESH_WATCHLIST}
              place="watchlist"
              onChange={(r) => setSavedRate(r ?? 'openclose')}
              title={t('wlRefreshRateTip')}
            />
            <InfoDot text={[t('wlRefreshRateTip'), t('rfTip')]} />
          </span>
          {/* the sources of this list that serve their free data late: one badge, the worst delay */}
          {delayNote && (
            <span className="wl-delay" title={t('delayAnnounced').replace('{n}', delayNote.text)}>
              ⏱ {delayNote.text}
            </span>
          )}
          <span className="wl-colwrap" ref={colMenuRef}>
            <button
              className="pill"
              title={t('wlColumnsTip')}
              onClick={() => setColMenu((v) => !v)}
            >
              ▦ {t('wlColumns')}
            </button>
            {colMenu && (
              <Flyout className="wl-menu wl-menu-cols">
                {COLUMNS.map((c) => (
                  <label key={c.key} className="wl-col-item">
                    <input
                      type="checkbox"
                      checked={columns.includes(c.key)}
                      onChange={() => toggleColumn(c.key)}
                    />
                    {t(c.label)}
                  </label>
                ))}
                <button className="wl-menu-item" onClick={() => setColumns(() => DEFAULT_COLUMNS)}>
                  {t('wlColsReset')}
                </button>
              </Flyout>
            )}
          </span>
        </div>

        {error && <div className="wl-error">{error}</div>}

        <div className="wl-table" ref={tableRef} style={{ minWidth: tableMin }}>
          <div
            className="wl-row wl-head"
            ref={headRef}
            style={{ gridTemplateColumns: gridTemplate, minWidth: tableMin }}
          >
            {touch ? (
              <button
                className={'wl-reorder' + (canReorder ? ' on' : '')}
                aria-pressed={canReorder}
                aria-label={t(canReorder ? 'wlLockOrder' : 'wlUnlockOrder')}
                title={t(canReorder ? 'wlLockOrder' : 'wlUnlockOrder')}
                onClick={() => {
                  setTouchReorder(!canReorder)
                  setSort(null) // only the list's own order can be changed by hand
                }}
              >
                {canReorder ? <UnlockIcon size={1.3} /> : <LockIcon size={1.3} />}
              </button>
            ) : (
              <span />
            )}
            <span />
            <span className="wl-sort wl-th-symbol" onClick={() => toggleSort('symbol')}>
              {t('wlColSymbol')}
              {sort?.key === 'symbol' ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
              {resizeBar('symbol', SYMBOL_MIN)}
            </span>
            {shown.map((c) => (
              <span
                key={c.key}
                className={
                  'wl-sort wl-th' +
                  (c.num ? ' wl-num' : '') +
                  (colDrop === c.key || (colTouch.over === c.key && colTouch.dragged !== c.key)
                    ? ' col-drop'
                    : '') +
                  (colTouch.dragged === c.key ? ' col-lifted' : '')
                }
                data-reorder-key={c.key}
                draggable
                title={t('wlColDrag')}
                onClick={() => {
                  if (!colTouch.swallowClick()) toggleSort(c.key)
                }}
                onDragStart={(ev) => {
                  ev.dataTransfer.setData('application/x-wlcol', c.key)
                  ev.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(ev) => {
                  if (!ev.dataTransfer.types.includes('application/x-wlcol')) return
                  ev.preventDefault()
                  setColDrop(c.key)
                }}
                onDragLeave={() => setColDrop((d) => (d === c.key ? null : d))}
                onDrop={(ev) => {
                  const from = ev.dataTransfer.getData('application/x-wlcol') as ColKey
                  setColDrop(null)
                  if (from) moveColumn(from, c.key)
                }}
                onDragEnd={() => setColDrop(null)}
              >
                {t(c.label)}
                {sort?.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
                {resizeBar(c.key, c.min)}
              </span>
            ))}
            <span />
          </div>
          {rows.length === 0 && <div className="wl-hint">{t(loaded ? 'wlEmpty' : 'loading')}</div>}
          {rows.map((e) => {
            if (isSection(e)) {
              const editing = sectionEdit?.id === e.id
              return (
                <div
                  key={entryId(e)}
                  className={'wl-section' + rowDnd.dropClass(entryId(e)) + touchClass(entryId(e))}
                  data-reorder-key={entryId(e)}
                  {...rowDnd.rowProps(entryId(e))}
                  onContextMenu={(ev) => openSectionMenu(ev, e.id)}
                >
                  {!canReorder ? (
                    gripRoom
                  ) : (
                    <span
                      className="wl-grip"
                      title={t('wlDrag')}
                      data-reorder-grip=""
                      {...rowDnd.handleProps(entryId(e))}
                    >
                      ⋮⋮
                    </span>
                  )}
                  <button
                    className="wl-chevron"
                    title={e.collapsed ? t('wlExpand') : t('wlCollapse')}
                    onClick={() =>
                      setData((d) =>
                        updateSection(d, d.activeId, e.id, { collapsed: !e.collapsed })
                      )
                    }
                  >
                    {e.collapsed ? '▸' : '▾'}
                  </button>
                  {editing ? (
                    <input
                      className="wl-input name"
                      autoFocus
                      value={sectionEdit.text}
                      maxLength={MAX_NAME}
                      onChange={(ev) => setSectionEdit({ id: e.id, text: ev.target.value })}
                      onBlur={commitSectionName}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter') commitSectionName()
                        if (ev.key === 'Escape') setSectionEdit(null)
                      }}
                    />
                  ) : (
                    <span
                      className="wl-section-name"
                      title={t('wlSectionTip')}
                      onDoubleClick={() => setSectionEdit({ id: e.id, text: e.name })}
                    >
                      {e.name}
                    </span>
                  )}
                  <span className="wl-section-end">
                    <span className="wl-tab-count">{sectionItems(activeList, e.id).length}</span>
                    <button
                      className="wl-remove"
                      title={t('wlSectionMenu')}
                      onClick={(ev) => {
                        const r = ev.currentTarget.getBoundingClientRect()
                        ev.stopPropagation()
                        setListMenu(false)
                        setMarkMenu(null)
                        setSectionMenu({ x: r.left, y: r.bottom + 2, id: e.id })
                      }}
                    >
                      ⋯
                    </button>
                  </span>
                </div>
              )
            }
            const k = keyOf(e.providerId, e.symbol)
            const q = quotes[k]
            const ok = q && q.ok ? q : null
            const dir = ok && ok.changePct !== null ? (ok.changePct >= 0 ? 'wl-up' : 'wl-down') : ''
            const current = e.providerId === providerId && e.symbol === symbol
            const mark = markById(marks[k])
            return (
              <div
                key={entryId(e)}
                style={{ gridTemplateColumns: gridTemplate, minWidth: tableMin }}
                className={
                  'wl-row' +
                  (current ? ' current' : '') +
                  (sort ? '' : rowDnd.dropClass(entryId(e)) + touchClass(entryId(e)))
                }
                data-reorder-key={entryId(e)}
                title={q && !q.ok ? q.error : `${e.symbol} · ${e.providerId}`}
                {...(sort ? {} : rowDnd.rowProps(entryId(e)))}
                {...rowKeys(() => openSymbol(e.providerId, e.symbol))}
                onClick={() => openSymbol(e.providerId, e.symbol)}
                onContextMenu={(ev) => openRowMenu(ev, e)}
              >
                {!canReorder ? (
                  gripRoom
                ) : (
                  <span
                    className="wl-grip"
                    title={t('wlDrag')}
                    data-reorder-grip=""
                    onClick={(ev) => ev.stopPropagation()}
                    {...rowDnd.handleProps(entryId(e))}
                  >
                    ⋮⋮
                  </span>
                )}
                <button
                  className={'wl-markbtn' + (mark ? ' set' : '')}
                  title={t('wlMarkTip')}
                  style={mark ? { color: inkOf(mark.color) } : undefined}
                  onClick={(ev) => openMarkMenu(ev, e)}
                >
                  {mark ? mark.glyph : '○'}
                </button>
                <span className="wl-symbol">
                  {logoPrefs.watchlist && <ListLogo providerId={e.providerId} symbol={e.symbol} />}
                  {symbolLabel(e.providerId, e.symbol)}
                  {(() => {
                    const market = marketOf(e.providerId, e.symbol)
                    return (
                      market && (
                        <SessionMarks
                          market={market}
                          clock={clocks[market]}
                          overnightData={ok?.extState === 'overnight'}
                        />
                      )
                    )
                  })()}
                  {isWeekend(e.providerId, e.symbol) && (
                    <span className="wl-sess weekend" title={t('weekendTip')}>
                      W
                    </span>
                  )}
                  <DelayMark minutes={ok?.delayMin} />
                </span>
                {shown.map((c) => (
                  <span
                    key={c.key}
                    className={(c.num ? 'wl-num' : 'wl-txt') + (c.tone ? ' ' + dir : '')}
                    title={
                      c.num
                        ? undefined
                        : ok
                          ? c.text(ok, sourceNames[e.providerId] ?? e.providerId)
                          : undefined
                    }
                  >
                    {ok
                      ? c.text(ok, sourceNames[e.providerId] ?? e.providerId)
                      : c.key === 'source'
                        ? (sourceNames[e.providerId] ?? e.providerId)
                        : c.num
                          ? '—'
                          : ''}
                  </span>
                ))}
                <button
                  className="wl-remove"
                  title={t('wlRemove')}
                  onClick={(ev) => {
                    ev.stopPropagation() // do not open the symbol
                    removeItem(e)
                  }}
                >
                  ×
                </button>
              </div>
            )
          })}
          {logoPrefs.watchlist && rows.length > 0 && <LogoCredit />}
        </div>

        {sectionMenu && (
          <div
            className="wl-menu wl-menu-mark"
            style={{ left: sectionMenu.x, top: sectionMenu.y }}
            ref={sectionMenuRef}
          >
            <button
              className="wl-menu-item"
              onClick={() => {
                const s = activeList.items.find((x) => isSection(x) && x.id === sectionMenu.id)
                if (s && isSection(s)) setSectionEdit({ id: s.id, text: s.name })
                setSectionMenu(null)
              }}
            >
              {t('wlRenameSection')}
            </button>
            <button className="wl-menu-item" onClick={() => deleteSection(sectionMenu.id, false)}>
              {t('wlRemoveSection')}
            </button>
            <button
              className="wl-menu-item danger"
              disabled={sectionItems(activeList, sectionMenu.id).length === 0}
              onClick={() => deleteSection(sectionMenu.id, true)}
            >
              {t('wlRemoveSectionItems')}
            </button>
          </div>
        )}
        {markMenu && (
          <div
            className="wl-menu wl-menu-mark"
            style={{ left: markMenu.x, top: markMenu.y }}
            ref={markMenuRef}
          >
            <div className="wl-menu-title">{markMenu.item.symbol}</div>
            <div className="wl-marks">
              {TICKER_MARKS.map((m) => (
                <button
                  key={m.id}
                  className={
                    'wl-markpick' +
                    (marks[keyOf(markMenu.item.providerId, markMenu.item.symbol)] === m.id
                      ? ' on'
                      : '')
                  }
                  style={{ color: inkOf(m.color) }}
                  title={m.label}
                  onClick={() => {
                    setData((d) => setMark(d, markMenu.item, m.id))
                    setMarkMenu(null)
                  }}
                >
                  {m.glyph}
                </button>
              ))}
              <button
                className="wl-markpick none"
                title={t('wlNoMark')}
                onClick={() => {
                  setData((d) => setMark(d, markMenu.item, null))
                  setMarkMenu(null)
                }}
              >
                ∅
              </button>
            </div>
            <div className="wl-menu-hint">{t('wlMarkHint')}</div>
            <div className="wl-menu-label">{t('wlMenuTicker')}</div>
            <button
              className="wl-menu-item"
              onClick={() => {
                openInTab(markMenu.item.providerId, markMenu.item.symbol)
                setMarkMenu(null)
              }}
            >
              {t('wlOpenInTab')}
            </button>
            <button
              className="wl-menu-item"
              onClick={() => {
                requestCompare(markMenu.item.providerId, markMenu.item.symbol)
                setMarkMenu(null)
              }}
            >
              {t('cmpAdd')}
            </button>
            <button className="wl-menu-item" onClick={() => setAddToList((v) => !v)}>
              {t('wlAddToList')} {addToList ? '▾' : '▸'}
            </button>
            {addToList &&
              manualLists.map((l) => (
                <button
                  key={l.id}
                  className="wl-menu-item wl-menu-sub"
                  disabled={l.items.some(
                    (e) =>
                      !isSection(e) &&
                      e.providerId === markMenu.item.providerId &&
                      e.symbol === markMenu.item.symbol
                  )}
                  onClick={() => {
                    setData((d) => addItemTo(d, l.id, markMenu.item))
                    setAddToList(false)
                    setMarkMenu(null)
                  }}
                >
                  {l.name}
                </button>
              ))}
            <button
              className="wl-menu-item"
              onClick={() => {
                removeItem(markMenu.item)
                setMarkMenu(null)
              }}
            >
              {t('wlRemove')}
            </button>
            <div className="wl-menu-label">{t('wlMenuList')}</div>
            <button
              className="wl-menu-item"
              onClick={() => {
                setMarkMenu(null)
                const items = itemsOf(activeList)
                void askConfirm(t('wlUnflagAllConfirm'), { yes: t('wlUnflagAllYes') }).then(
                  (ok) => {
                    if (ok) setData((d) => items.reduce((next, i) => setMark(next, i, null), d))
                  }
                )
              }}
            >
              {t('wlUnflagAll')}
            </button>
            <button
              className="wl-menu-item"
              onClick={() => {
                setMarkMenu(null)
                startName('section')
              }}
            >
              {t('wlAddSection')}
            </button>
            <button
              className="wl-menu-item"
              onClick={() => {
                setMarkMenu(null)
                setSearchFocus((n) => n + 1)
              }}
            >
              {t('wlAddSymbol')}
            </button>
            <SettingsItem block="logos" close={() => setMarkMenu(null)} />
          </div>
        )}
      </div>
      {!details && (
        <button className="td-reopen" title={t('tdReopenTip')} onClick={() => setDetails(true)}>
          <span className="td-reopen-title">{t('tdTitle')}</span>
          <span className="td-reopen-plus">+</span>
        </button>
      )}
      {details && (
        <TickerDetails
          providerId={providerId}
          symbol={symbol}
          quote={selectedQuote}
          height={detailsHeight}
          onHeightChange={setDetailsHeight}
          onCollapse={() => setDetails(false)}
        />
      )}
    </div>
  )
}

// The panel: two tabs on the title line, Personal (the lists of the user) and Auto (ready-made lists)
function WatchlistPanel(props: PanelProps): React.JSX.Element {
  const [tab, setTab] = usePref<'personal' | 'auto'>('watchlistTab', 'personal')
  const tabs = (
    <div className="pane-tabs">
      <button
        className={'pane-tab' + (tab !== 'auto' ? ' on' : '')}
        onClick={() => setTab('personal')}
      >
        {t('wlTabPersonal')}
      </button>
      <button
        className={'pane-tab' + (tab === 'auto' ? ' on' : '')}
        title={t('wlTabAutoTip')}
        onClick={() => setTab('auto')}
      >
        {t('wlTabAuto')}
      </button>
    </div>
  )
  return (
    <>
      {props.headerSlot ? createPortal(tabs, props.headerSlot) : tabs}
      {tab === 'auto' ? <AutoWatchlists {...props} /> : <PersonalWatchlist {...props} />}
    </>
  )
}

export default WatchlistPanel

// After the ticker of a US stock: an orange dot in the pre-market and after-hours, a purple one overnight (only when
// the source has overnight prices, none does yet), * on a holiday and ½ on an early-close day.
function SessionMarks({
  market,
  clock,
  overnightData
}: {
  market: Market
  clock: MarketClock
  overnightData: boolean
}): React.JSX.Element {
  const { session, day } = clock
  return (
    <>
      {(session === 'pre' || session === 'post') && (
        <span className="wl-sess ext" title={t(session === 'pre' ? 'sessPreNow' : 'sessPostNow')}>
          <i />
        </span>
      )}
      {session === 'overnight' && overnightData && (
        <span className="wl-sess overnight" title={t('sessOvernightTip')}>
          <i />
        </span>
      )}
      {day?.kind === 'holiday' && (
        <span
          className="wl-sess holiday"
          title={t(market === 'us' ? 'sessHolidayTip' : 'sessHolidayTipTsx').replace(
            '{name}',
            day.name
          )}
        >
          *
        </span>
      )}
      {day?.kind === 'early' && (
        <span
          className="wl-sess early"
          title={t(market === 'us' ? 'sessEarlyTip' : 'sessEarlyTipTsx').replace(
            '{name}',
            day.name
          )}
        >
          ½
        </span>
      )}
    </>
  )
}
