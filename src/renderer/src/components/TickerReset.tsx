import { useEffect, useMemo, useState } from 'react'
import { t, type TextKey } from '../i18n'
import { formatDay } from '../lib/format'
import { useOnline } from '../lib/online'
import SettingHeader from './SettingHeader'
import type { CachedTicker, ResetRisk, TickerSeries } from '../../../shared/storage'

const SHOWN = 8 // tickers listed under the search field

const RISK_TEXT: Record<ResetRisk, TextKey> = {
  kept: 'trRiskKept',
  watchlist: 'trRiskWatchlist',
  limited: 'trRiskLimited',
  unavailable: 'trRiskUnavailable'
}

const keyOf = (r: TickerSeries): string => `${r.providerId}|${r.timeframe}`
const barsOf = (rows: TickerSeries[]): string =>
  rows.reduce((n, r) => n + r.bars, 0).toLocaleString('en-US')

// Best matches first: the exact ticker, those that start with the text, then those that hold it
const rank = (x: CachedTicker, q: string): number =>
  x.symbol === q ? 0 : x.symbol.startsWith(q) ? 1 : x.symbol.includes(q) ? 2 : 3

function search(tickers: CachedTicker[], query: string): CachedTicker[] {
  const q = query.trim().toUpperCase()
  if (q === '') return []
  return tickers
    .filter((x) => x.symbol.includes(q) || (x.name ?? '').toUpperCase().includes(q))
    .sort((a, b) => rank(a, q) - rank(b, q))
}

// Settings > Database: deletes the stored candles of one ticker, so that wrong bars are downloaded again.
// Three steps: find it among the stored ones, see its series (tick those to delete), confirm.
function TickerReset({ onDone }: { onDone: () => void }): React.JSX.Element {
  const [tickers, setTickers] = useState<CachedTicker[]>([])
  const [query, setQuery] = useState('')
  const [symbol, setSymbol] = useState<string | null>(null)
  const [rows, setRows] = useState<TickerSeries[]>([])
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const online = useOnline()

  const loadTickers = async (): Promise<void> => {
    const res = await window.api.cache.tickers()
    if (res.ok) setTickers(res.tickers)
    else setError(res.error)
  }
  useEffect(() => {
    void loadTickers()
  }, [])

  const found = useMemo(() => search(tickers, query), [tickers, query])
  const chosen = rows.filter((r) => picked.has(keyOf(r)))
  const atRisk = chosen.filter((r) => r.risks.length > 0)

  const open = async (sym: string): Promise<void> => {
    setNote(null)
    setError(null)
    const res = await window.api.cache.tickerSeries(sym)
    if (!res.ok) return setError(res.error)
    setSymbol(sym)
    setRows(res.series)
    setPicked(new Set(res.series.filter((r) => r.risks.length === 0).map(keyOf)))
  }

  const close = (): void => {
    setSymbol(null)
    setRows([])
    setConfirming(false)
    setQuery('')
  }

  const toggle = (r: TickerSeries): void => {
    setConfirming(false)
    setPicked((cur) => {
      const key = keyOf(r)
      return new Set(cur.has(key) ? [...cur].filter((k) => k !== key) : [...cur, key])
    })
  }

  const remove = async (): Promise<void> => {
    setBusy(true)
    const res = await window.api.cache.clearSeries(
      chosen.map(({ providerId, symbol: s, timeframe }) => ({ providerId, symbol: s, timeframe }))
    )
    setBusy(false)
    if (!res.ok) return setError(res.error)
    setNote(
      t('trDone')
        .replace('{s}', symbol ?? '')
        .replace('{n}', String(res.series))
        .replace('{b}', res.bars.toLocaleString('en-US'))
    )
    close()
    void loadTickers()
    onDone()
  }

  return (
    <div className="setting">
      <SettingHeader title={t('trTitle')} info={[t('trInfo'), t('trInfoCalc')]} />
      {error && <div className="ds-warn">{error}</div>}
      {symbol === null ? (
        <>
          <input
            className="st-input tr-search"
            placeholder={t('trSearch')}
            value={query}
            spellCheck={false}
            onChange={(e) => {
              setQuery(e.target.value)
              setNote(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && found.length > 0) void open(found[0].symbol)
            }}
          />
          {query.trim() !== '' && (
            <div className="tr-results">
              {found.slice(0, SHOWN).map((x) => (
                <button key={x.symbol} type="button" onClick={() => void open(x.symbol)}>
                  <b>{x.symbol}</b>
                  <span>{x.name}</span>
                  <span>{x.sources.join(', ')}</span>
                  <span>{t('trSeries').replace('{n}', String(x.series))}</span>
                </button>
              ))}
              {found.length === 0 && (
                <div className="wl-hint small">
                  {tickers.length === 0 ? t('trEmpty') : t('trNone').replace('{q}', query.trim())}
                </div>
              )}
              {found.length > SHOWN && (
                <div className="wl-hint small">
                  {t('trMore').replace('{n}', String(found.length - SHOWN))}
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <b>{symbol}</b>
          <table className="kept-table tr-table">
            <thead>
              <tr>
                <th />
                <th>{t('trSource')}</th>
                <th>{t('keptTf')}</th>
                <th>{t('keptBars')}</th>
                <th>{t('keptFrom')}</th>
                <th>{t('keptTo')}</th>
                <th>{t('trNote')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={keyOf(r)}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`${r.source} ${r.timeframe}`}
                      checked={picked.has(keyOf(r))}
                      disabled={busy}
                      onChange={() => toggle(r)}
                    />
                  </td>
                  <td>{r.source}</td>
                  <td>{r.timeframe}</td>
                  <td>{r.bars.toLocaleString('en-US')}</td>
                  <td>{formatDay(r.oldest * 1000)}</td>
                  <td>{formatDay(r.newest * 1000)}</td>
                  <td className={r.risks.length > 0 ? 'ds-warn' : undefined}>
                    {r.risks.length === 0
                      ? t('trFull')
                      : r.risks
                          .map((k) => t(RISK_TEXT[k]).replace('{d}', String(r.days)))
                          .join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.some((r) => r.risks.length > 0) && (
            <div className="wl-hint small">{t('trLeftOut')}</div>
          )}
          <div className="wl-toolbar">
            <button
              className="pill danger"
              disabled={busy || confirming || chosen.length === 0}
              onClick={() => setConfirming(true)}
            >
              {t('trDelete').replace('{n}', String(chosen.length))}
            </button>
            <button className="pill" disabled={busy} onClick={close}>
              {t('trCancel')}
            </button>
          </div>
          {confirming && (
            <div className="st-confirm">
              <div>
                {t('trConfirm')
                  .replace('{b}', barsOf(chosen))
                  .replace('{s}', symbol)
                  .replace('{n}', String(chosen.length))}
              </div>
              {atRisk.length > 0 && (
                <div className="ds-warn">
                  ⚠ {t('trConfirmRisk').replace('{n}', String(atRisk.length))}
                </div>
              )}
              {!online && <div className="ds-warn">⚠ {t('trOffline')}</div>}
              <div className="wl-toolbar">
                <button className="pill danger" disabled={busy} onClick={() => void remove()}>
                  {t('trYes')}
                </button>
                <button className="pill" disabled={busy} onClick={() => setConfirming(false)}>
                  {t('wlCancel')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {note && <div className="ds-hint">{note}</div>}
    </div>
  )
}

export default TickerReset
