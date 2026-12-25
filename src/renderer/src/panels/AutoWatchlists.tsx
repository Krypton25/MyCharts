import { useCallback, useEffect, useRef, useState } from 'react'
import RefreshButton from '../components/RefreshButton'
import SymbolMenu, { type SymbolMenuTarget } from '../components/SymbolMenu'
import { usePopover } from '../lib/usePopover'
import { rowKeys } from '../lib/rowKeys'
import { usePanelShown } from '../lib/visibility'
import { t } from '../i18n'
import { AUTO_LISTS, isSectionShown, sectionKey, type AutoEntry } from '../lib/autoWatchlists'
import RefreshSelect from '../components/RefreshSelect'
import InfoDot from '../components/InfoDot'
import DelayMark from '../components/DelayMark'
import {
  REFRESH_AUTO,
  isRefreshDue,
  isRefreshRate,
  tickMs,
  type RefreshRate
} from '../../../shared/refresh'
import { COLUMNS } from '../lib/quoteColumns'
import { usePref } from '../lib/usePref'
import { keyOf } from '../lib/watchlistState'
import { allCachedQuotes, getCachedQuote, storeQuotes, subscribeQuotes } from '../lib/autoQuotes'
import { symbolLabel } from '../lib/symbolLabel'
import { onReveal, takeReveal, type RevealTarget } from '../lib/autoReveal'
import { ListLogo } from '../components/SymbolLogo'
import LogoCredit from '../components/LogoCredit'
import { useLogoPrefs } from '../lib/symbolLogos'
import type { QuoteResult } from '../../../shared/watchlists'
import type { PanelProps } from './registry'

const CHUNK = 6
const CHUNK_TIMEOUT_MS = 30_000 // a source that does not answer must not keep the list on "Loading…"
const COL_LAST = COLUMNS.find((c) => c.key === 'last')!
const COL_CHG = COLUMNS.find((c) => c.key === 'changePct')!

const targetOf = (e: AutoEntry): { providerId: string; symbol: string } => ({
  providerId: e.providerId,
  symbol: e.symbol
})

// "Auto" tab of the watchlist: ready-made lists (sectors, ETFs, crypto narratives, indexes, macro...), read-only.
// A ticker can be copied to one of the personal lists with the + at the end of its row.
function AutoWatchlists({
  providerId,
  symbol,
  openSymbol,
  openInTab
}: PanelProps): React.JSX.Element {
  const [listId, setListId] = usePref<string>('autoWatchlist', AUTO_LISTS[0].id)
  const [logoPrefs] = useLogoPrefs() // logo left of the ticker (Settings > Appearance)
  const list = AUTO_LISTS.find((l) => l.id === listId) ?? AUTO_LISTS[0]
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const [sectionPrefs, setSectionPrefs] = usePref<Record<string, boolean>>('autoSections', {})
  const [rateRaw, setRateRaw] = usePref<RefreshRate | 'off'>('autoRefresh', 15)
  const rate: RefreshRate | 'off' = rateRaw === 'off' || isRefreshRate(rateRaw) ? rateRaw : 15
  const categories = usePopover()
  const [showFailed, setShowFailed] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const lastFetchRef = useRef<Record<string, number>>({})
  const [quotes, setQuotes] = useState<Record<string, QuoteResult>>(() => allCachedQuotes())
  const [pending, setPending] = useState(0)
  const [menu, setMenu] = useState<SymbolMenuTarget | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const runRef = useRef(0) // the last load asked for: an older one stops at its next group
  const busyRef = useRef(false)
  const aliveRef = useRef(true)
  const rootRef = useRef<HTMLDivElement>(null)
  const [reveal, setReveal] = useState<RevealTarget | null>(null)

  // A section asked for from elsewhere (rotation tile): unfolded, then scrolled to once it is on screen
  useEffect(() => {
    const take = (): void => {
      const target = takeReveal()
      if (!target) return
      setClosed((c) => ({ ...c, [target.title]: false }))
      setReveal(target)
    }
    take()
    return onReveal(take)
  }, [])

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  const fetchAll = useCallback(async (entries: AutoEntry[], maxAgeSec?: number): Promise<void> => {
    const run = ++runRef.current
    busyRef.current = true
    setPending((n) => n + 1)
    setProgress({ done: 0, total: entries.length })
    const now = Date.now()
    for (const e of entries) lastFetchRef.current[e.providerId] = now
    try {
      for (let i = 0; i < entries.length; i += CHUNK) {
        const chunk = entries.slice(i, i + CHUNK)
        const items = chunk.map((e) => ({ providerId: e.providerId, symbol: e.symbol }))
        const timeout = new Promise<null>((resolve) =>
          window.setTimeout(() => resolve(null), CHUNK_TIMEOUT_MS)
        )
        const res = await Promise.race([window.api.getQuotes({ items, maxAgeSec }), timeout]).catch(
          () => null
        )
        if (!aliveRef.current || run !== runRef.current) return
        const quotes: QuoteResult[] =
          res && res.ok
            ? res.quotes
            : items.map(
                (it) =>
                  ({
                    ok: false as const,
                    providerId: it.providerId,
                    symbol: it.symbol,
                    error: res === null ? 'No answer in time' : 'Quote request failed'
                  }) as QuoteResult
              )
        storeQuotes(quotes)
        setQuotes((prev) => {
          const next = { ...prev }
          for (const q of quotes) next[keyOf(q.providerId, q.symbol)] = q
          return next
        })
        setProgress({ done: Math.min(entries.length, i + CHUNK), total: entries.length })
      }
    } catch (e) {
      console.error('Auto watchlist quotes failed:', e)
    } finally {
      if (run === runRef.current) busyRef.current = false
      if (aliveRef.current) setPending((n) => n - 1)
    }
  }, [])

  const visibleSections = list.sections.filter((s) => isSectionShown(list, s, sectionPrefs))
  const revealShown =
    reveal !== null &&
    list.id === reveal.listId &&
    visibleSections.some((s) => s.title === reveal.title)
  useEffect(() => {
    if (!reveal || !revealShown) return
    const el = rootRef.current?.querySelector(`[data-section="${CSS.escape(reveal.title)}"]`)
    el?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    setReveal(null)
  }, [reveal, revealShown])
  // a folded section asks for nothing until it is opened
  const visibleEntries = visibleSections.flatMap((s) => (closed[s.title] ? [] : s.items))
  const entriesKey = visibleEntries.map((e) => keyOf(e.providerId, e.symbol)).join(',')

  // What the "local database" banner or the background refresh fetched appears at once, even in an open list
  useEffect(
    () => subscribeQuotes(() => setQuotes((prev) => ({ ...prev, ...allCachedQuotes() }))),
    []
  )

  // Opening a list (or ticking a category) loads only what the local copy does not have, or has out of date for the
  // chosen refresh rate: after the banner or the background refresh, the list opens full without a single request
  useEffect(() => {
    const now = Date.now()
    const stale: AutoEntry[] = []
    for (const e of visibleEntries) {
      const c = getCachedQuote(e.providerId, e.symbol)
      if (!c || (rate !== 'off' && isRefreshDue(rate, e.providerId, c.at, now))) stale.push(e)
      else
        lastFetchRef.current[e.providerId] = Math.max(lastFetchRef.current[e.providerId] ?? 0, c.at)
    }
    if (stale.length > 0) void fetchAll(stale)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.id, entriesKey, fetchAll])

  // Refresh rate: each source follows it on its own (no live mode here: long lists, see the note under the list)
  const shown = usePanelShown()
  useEffect(() => {
    if (rate === 'off' || visibleEntries.length === 0) return
    const sources = [...new Set(visibleEntries.map((e) => e.providerId))]
    const tick = Math.min(...sources.map((p) => tickMs(rate, p)))
    const id = window.setInterval(
      () => {
        if (busyRef.current || !shown()) return // window hidden (tray) or another panel shown: the refresh only runs on screen
        const now = Date.now()
        const due = visibleEntries.filter((e) =>
          isRefreshDue(rate, e.providerId, lastFetchRef.current[e.providerId] ?? 0, now)
        )
        if (due.length > 0) void fetchAll(due)
      },
      Math.max(tick, 5000)
    )
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rate, entriesKey, fetchAll])

  return (
    <div className="awl" ref={rootRef}>
      <div className="awl-tabs">
        {AUTO_LISTS.map((l) => (
          <button
            key={l.id}
            className={'pane-tab' + (l.id === list.id ? ' on' : '')}
            title={l.about}
            onClick={() => setListId(l.id)}
          >
            {l.label}
          </button>
        ))}
      </div>
      <div className="awl-bar">
        <RefreshButton busy={pending > 0} onClick={() => void fetchAll(visibleEntries, 0)} />
        <span className="wl-rate-label">{t('wlRefreshRate')}</span>
        <RefreshSelect
          value={rate === 'off' ? null : rate}
          options={REFRESH_AUTO}
          offLabel={t('autoManual')}
          onChange={(r) => setRateRaw(r ?? 'off')}
          title={t('autoRateTip')}
        />
        <InfoDot text={t('autoLiveOff')} />
        {/* the Venues list has its own buttons below: no category filter there */}
        <div className="awl-cat-wrap" ref={categories.ref}>
          {!list.venues && (
            <button
              className={'pill' + (categories.open ? ' on' : '')}
              title={t('autoCategoriesTip')}
              onClick={() => categories.setOpen(!categories.open)}
            >
              {t('autoCategories')}
            </button>
          )}
          {categories.open && !list.venues && (
            <div className="wl-menu awl-cat-menu" ref={categories.popRef}>
              <div className="wl-menu-title">{list.label}</div>
              {list.sections.map((sec) => (
                <label key={sec.title} className="wl-col-item">
                  <input
                    type="checkbox"
                    checked={isSectionShown(list, sec, sectionPrefs)}
                    onChange={(e) =>
                      setSectionPrefs({
                        ...sectionPrefs,
                        [sectionKey(list, sec)]: e.target.checked
                      })
                    }
                  />
                  <span>{sec.title}</span>
                  <span className="wl-tab-count">{sec.items.length}</span>
                </label>
              ))}
            </div>
          )}
        </div>
        <span className="wl-status">
          {pending > 0 && progress.total > 0 ? `${progress.done}/${progress.total}` : ''}
        </span>
      </div>
      <div className="awl-about">{list.about}</div>
      {list.venues && (
        <div className="awl-venues">
          {list.sections.map((sec) => {
            const on = isSectionShown(list, sec, sectionPrefs)
            return (
              <button
                key={sec.title}
                className={'pill' + (on ? ' on' : '')}
                onClick={() => setSectionPrefs({ ...sectionPrefs, [sectionKey(list, sec)]: !on })}
              >
                {sec.title}
              </button>
            )
          })}
        </div>
      )}
      {visibleSections.map((s) => {
        const failed = s.items.filter((e) => quotes[keyOf(e.providerId, e.symbol)]?.ok === false)
        const shownItems = showFailed ? s.items : s.items.filter((e) => !failed.includes(e))
        return (
          <div key={s.title} data-section={s.title}>
            <div
              className="awl-section"
              onClick={() => setClosed((c) => ({ ...c, [s.title]: !c[s.title] }))}
            >
              <span>{closed[s.title] ? '▸' : '▾'}</span>
              <span>{s.title}</span>
              <span className="wl-tab-count">{s.items.length - failed.length}</span>
              {failed.length > 0 && (
                <button
                  className="awl-failed"
                  title={t('autoFailedTip')}
                  onClick={(ev) => {
                    ev.stopPropagation()
                    setShowFailed((v) => !v)
                  }}
                >
                  {t('autoFailed').replace('{n}', String(failed.length))}
                </button>
              )}
              {failed.some((e) => e.providerId === 'macro') && (
                // the header folds the section on click: the ⓘ must not
                <span onClick={(ev) => ev.stopPropagation()}>
                  <InfoDot text={t('autoFailedFredTip')} />
                </span>
              )}
            </div>
            {!closed[s.title] &&
              shownItems.map((e) => {
                const q = quotes[keyOf(e.providerId, e.symbol)]
                const ok = q && q.ok ? q : null
                const dir =
                  ok && ok.changePct !== null ? (ok.changePct >= 0 ? 'wl-up' : 'wl-down') : ''
                const current = e.providerId === providerId && e.symbol === symbol
                return (
                  <div
                    key={keyOf(e.providerId, e.symbol)}
                    className={'awl-row' + (current ? ' current' : '')}
                    title={q && !q.ok ? q.error : `${e.name} · ${e.symbol} · ${e.providerId}`}
                    {...rowKeys(() => openSymbol(e.providerId, e.symbol))}
                    onClick={() => openSymbol(e.providerId, e.symbol)}
                    onContextMenu={(ev) => {
                      ev.preventDefault()
                      setMenu({ x: ev.clientX, y: ev.clientY, ...targetOf(e) })
                    }}
                  >
                    <span className="awl-sym">
                      {logoPrefs.watchlist && (
                        <ListLogo providerId={e.providerId} symbol={e.symbol} />
                      )}
                      {symbolLabel(e.providerId, e.symbol)}
                      <DelayMark minutes={ok?.delayMin} />
                    </span>
                    <span className="awl-name">{e.name}</span>
                    <span className="wl-num">{ok ? COL_LAST.text(ok, '') : '—'}</span>
                    <span className={'wl-num ' + dir}>{ok ? COL_CHG.text(ok, '') : '—'}</span>
                    <button
                      className="awl-add"
                      title={t('autoAddTip')}
                      onClick={(ev) => {
                        ev.stopPropagation()
                        const r = ev.currentTarget.getBoundingClientRect()
                        setMenu({ x: r.left - 120, y: r.bottom + 2, ...targetOf(e) })
                      }}
                    >
                      +
                    </button>
                  </div>
                )
              })}
          </div>
        )
      })}
      {logoPrefs.watchlist && <LogoCredit />}
      {menu && (
        <SymbolMenu
          target={menu}
          onClose={closeMenu}
          openInTab={openInTab}
          openSymbol={openSymbol}
        />
      )}
    </div>
  )
}

export default AutoWatchlists
