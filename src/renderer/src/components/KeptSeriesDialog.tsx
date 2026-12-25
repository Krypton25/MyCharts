import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDay } from '../lib/format'
import { t } from '../i18n'
import { itemsOf, keyOf, protectList, sanitize } from '../lib/watchlistState'
import { useDismiss } from '../lib/useDismiss'
import { onPrefShared, setPrefShared } from '../lib/prefsBus'
import type { SeriesRow } from '../../../shared/storage'
import type { WatchlistsState } from '../../../shared/watchlists'

// The stored series, with the tick that keeps one out of every automatic cleanup. Opened from Settings > Storage.
// Bars that the source no longer serves (an intraday history of several months, a delisted ticker) exist only in
// this database: a kept series is never deleted by the age limit nor by the size limit.
// Two ways to keep a series, shown together: its own tick (stored in the cache), and "Protect data" on a watchlist
// (the list's flag, the very one of the watchlist menu: every series of its tickers, following the list).
function KeptSeriesDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [rows, setRows] = useState<SeriesRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [onlyKept, setOnlyKept] = useState(false)
  const [wl, setWl] = useState<WatchlistsState | null>(null)
  const originRef = useRef({}).current // identifies this dialog's writes among the shared ones

  const load = async (): Promise<void> => {
    const res = await window.api.cache.series()
    if (res.ok) {
      setRows(res.series)
      setError(null)
    } else setError(res.error)
  }
  useEffect(() => {
    void load()
    void window.api.prefs.get().then((res) => {
      setWl(sanitize(res.ok ? res.prefs.watchlists : undefined))
    })
  }, [])

  // The watchlist panel (or another window) changes a list: follow it
  useEffect(
    () =>
      onPrefShared((key, value, origin) => {
        if (key === 'watchlists' && origin !== originRef) setWl(sanitize(value))
      }),
    [originRef]
  )

  const lists = useMemo(
    () => (wl?.lists ?? []).filter((l) => itemsOf(l).length > 0 || l.protect),
    [wl]
  )

  // "provider|symbol" -> names of the protected watchlists holding it
  const protectedBy = useMemo(() => {
    const out = new Map<string, string[]>()
    for (const l of wl?.lists ?? []) {
      if (!l.protect) continue
      for (const i of itemsOf(l)) {
        const k = keyOf(i.providerId, i.symbol)
        out.set(k, [...(out.get(k) ?? []), l.name])
      }
    }
    return out
  }, [wl])
  const byList = (r: SeriesRow): string[] | undefined =>
    protectedBy.get(keyOf(r.providerId, r.symbol))
  const isKept = (r: SeriesRow): boolean => r.kept || byList(r) !== undefined

  const setProtect = (id: string, on: boolean): void => {
    if (!wl) return
    const next = protectList(wl, id, on)
    setWl(next)
    setPrefShared('watchlists', next, originRef)
  }

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows ?? []).filter(
      (r) =>
        (!onlyKept || r.kept || protectedBy.has(keyOf(r.providerId, r.symbol))) &&
        (q === '' || r.symbol.toLowerCase().includes(q) || r.providerId.toLowerCase().includes(q))
    )
  }, [rows, query, onlyKept, protectedBy])

  const toggle = async (r: SeriesRow): Promise<void> => {
    setRows((list) => (list ?? []).map((x) => (x === r ? { ...x, kept: !r.kept } : x)))
    const res = await window.api.cache.keep({
      providerId: r.providerId,
      symbol: r.symbol,
      timeframe: r.timeframe,
      kept: !r.kept
    })
    if (!res.ok) {
      setError(res.error ?? 'failed')
      void load()
    }
  }

  const box = useRef<HTMLDivElement>(null)
  useDismiss(box, true, onClose)

  const keptCount = (rows ?? []).filter(isKept).length

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal kept-box" ref={box}>
        <div className="modal-head">
          <b>{t('keptTitle')}</b>
          <button className="icon-btn" onClick={onClose} title={t('close')}>
            ×
          </button>
        </div>
        <div className="wl-hint small">{t('keptAbout')}</div>
        {error && <div className="ds-warn">{error}</div>}
        <div className="wl-toolbar">
          <input
            className="st-input"
            placeholder={t('keptFilter')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <label className="al-check">
            <input
              type="checkbox"
              checked={onlyKept}
              onChange={(e) => setOnlyKept(e.target.checked)}
            />{' '}
            {t('keptOnly').replace('{n}', String(keptCount))}
          </label>
        </div>
        {lists.length > 0 && (
          <div className="kept-lists" title={t('wlProtectTip')}>
            <span className="kept-lists-label">{t('keptLists')}</span>
            {lists.map((l) => (
              <label key={l.id} className="al-check">
                <input
                  type="checkbox"
                  checked={l.protect === true}
                  onChange={(e) => setProtect(l.id, e.target.checked)}
                />{' '}
                {l.name} ({itemsOf(l).length})
              </label>
            ))}
          </div>
        )}
        {rows === null ? (
          <div className="wl-hint small">{t('loading')}</div>
        ) : (
          <div className="kept-list">
            <table className="kept-table">
              <thead>
                <tr>
                  <th>{t('keptKeep')}</th>
                  <th>{t('keptSymbol')}</th>
                  <th>{t('keptTf')}</th>
                  <th>{t('keptBars')}</th>
                  <th>{t('keptFrom')}</th>
                  <th>{t('keptTo')}</th>
                  <th>{t('keptUsed')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, 500).map((r) => {
                  const via = byList(r)
                  return (
                    <tr
                      key={`${r.providerId}|${r.symbol}|${r.timeframe}`}
                      className={r.kept || via ? 'kept' : ''}
                    >
                      <td
                        title={via ? t('keptByList').replace('{list}', via.join(', ')) : undefined}
                      >
                        <input
                          type="checkbox"
                          checked={r.kept || via !== undefined}
                          disabled={via !== undefined}
                          onChange={() => void toggle(r)}
                        />
                        {via && <span className="kept-by-list">✓</span>}
                      </td>
                      <td title={r.providerId}>{r.symbol}</td>
                      <td>{r.timeframe}</td>
                      <td>{r.bars.toLocaleString('en-US')}</td>
                      <td>{formatDay(r.oldest * 1000)}</td>
                      <td>{formatDay(r.newest * 1000)}</td>
                      <td>{formatDay(r.updatedAt * 1000)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {shown.length > 500 && (
              <div className="wl-hint small">
                {t('keptMore').replace('{n}', String(shown.length - 500))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default KeptSeriesDialog
