import { EDITION } from '../../../shared/edition'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePanelShown } from '../lib/visibility'
import RefreshButton from '../components/RefreshButton'
import { formatClock } from '../lib/format'
import { useMissingKeys } from '../lib/keyFeatures'
import QuoteTable, { type MoverColKey } from '../components/QuoteTable'
import RefreshSelect from '../components/RefreshSelect'
import { usePerformanceMode } from '../lib/performanceMode'
import { effectiveRate } from '../lib/liveRates'
import InfoDot from '../components/InfoDot'
import Segmented from '../components/Segmented'
import { usePref } from '../lib/usePref'
import { asRecord } from '../../../shared/values'
import { t, type TextKey } from '../i18n'
import {
  REFRESH_WATCHLIST,
  isIntradayRate,
  isRefreshDue,
  isRefreshRate,
  tickMs,
  type RefreshRate
} from '../../../shared/refresh'
import {
  ASSET_CLASSES,
  INTL_REGIONS,
  isIntlRegion,
  type IntlRegion,
  MOVER_LISTS,
  type AssetClass,
  type MoverList,
  type MoverRow
} from '../../../shared/screener'
import type { PanelProps } from './registry'

const CLASS_LABEL: Record<AssetClass, TextKey> = {
  crypto: 'hotCrypto',
  futures: 'hotFutures',
  stocks: 'hotStocks',
  intlStocks: 'hotIntlStocks',
  forex: 'hotForex',
  index: 'hotIndices'
}
const LIST_LABEL: Record<MoverList, TextKey> = {
  gainers: 'hotGainers',
  losers: 'hotLosers',
  actives: 'hotActives',
  volumeChange: 'hotVolumeChange'
}
// Which source answers for a market: its own shortest free refresh decides the pace
const SOURCE: Record<AssetClass, string> = {
  crypto: 'binance',
  futures: 'binancefutures',
  stocks: EDITION.companySources[0],
  intlStocks: 'equities',
  forex: EDITION.currencyRates,
  index: 'equities'
}
const COLUMNS: Record<AssetClass, MoverColKey[]> = {
  crypto: ['last', 'changePct', 'volume', 'volumePct30'],
  futures: ['last', 'changePct', 'volume', 'volumePct30'],
  stocks: ['last', 'changePct', 'volume', 'volumePct30'],
  intlStocks: ['last', 'changePct', 'volume', 'volumePct30', 'exchange'],
  forex: ['last', 'change', 'changePct'], // no volume on Equities's FX quotes
  index: ['last', 'change', 'changePct']
}

const REGION_NAMES = new Intl.DisplayNames(['en'], { type: 'region' })
const regionName = (r: IntlRegion): string =>
  r === 'all' ? t('hotAllRegions') : (REGION_NAMES.of(r.toUpperCase()) ?? r)

interface Filters {
  assetClass: AssetClass
  list: MoverList
  region: IntlRegion
  rate: RefreshRate
}
const cleanFilters = (raw: unknown): Filters => {
  const p = asRecord(raw)
  return {
    assetClass: ASSET_CLASSES.find((c) => c === p.assetClass) ?? 'crypto',
    list: MOVER_LISTS.find((l) => l === p.list) ?? 'gainers',
    region: isIntlRegion(p.region) ? p.region : 'all',
    rate: isRefreshRate(p.rate) ? p.rate : 60
  }
}

const dayName = (sec: number, options: Intl.DateTimeFormatOptions): string =>
  new Date(sec * 1000).toLocaleDateString('en-US', { timeZone: 'UTC', day: 'numeric', ...options })
// What a list says of itself, and of which day its figures are
const noteText = (note: string | undefined, day: string, keyMissing: boolean): string | null => {
  if (note === 'noVolume') return t('hotNoVolume')
  if (note === 'ecbRates') return t('hotEcbRates').replace('{day}', day)
  if (note !== 'lastSession') return null
  return t('hotLastSession').replace('{day}', day) + (keyMissing ? ' ' + t('hotKeyForToday') : '')
}

// The symbols that move the most right now, market by market
function HotPanel({ openSymbol, openInTab }: PanelProps): React.JSX.Element {
  // the first request waits for the saved filters (`ready`): asked with the default ones, crypto would show first
  const [saved, setSaved, ready] = usePref<unknown>('hotPanel', null)
  const { assetClass, list, region, rate } = useMemo(() => cleanFilters(saved), [saved])
  const save = (patch: Partial<Filters>): void =>
    setSaved({ assetClass, list, rate, region, ...patch })
  const [rows, setRows] = useState<MoverRow[]>([])
  const [asOf, setAsOf] = useState<number | null>(null)
  const [universe, setUniverse] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | undefined>()
  const [day, setDay] = useState<number | undefined>() // the figures of one day: nothing to refresh within it
  const keyMissing = useMissingKeys('stockMovers') !== null
  const usedRate = day !== undefined && isIntradayRate(rate) ? 'openclose' : rate // the chosen one comes back with a key
  const [filling, setFilling] = useState(false)
  const [filled, setFilled] = useState(0)
  const aliveRef = useRef(true)
  const busyRef = useRef(false)
  const requestRef = useRef(0) // number of the latest request: an older answer is dropped
  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  // A change of market or list always asks again; only the answer of the latest request is shown
  const load = useCallback(async (): Promise<void> => {
    const id = ++requestRef.current
    busyRef.current = true
    setBusy(true)
    const res = await window.api.movers({ assetClass, list, region, limit: 50 })
    if (!aliveRef.current || id !== requestRef.current) return
    busyRef.current = false
    setBusy(false)
    if (res.ok) {
      setRows(res.rows)
      setAsOf(res.asOf)
      setUniverse(res.universe)
      setNote(res.note)
      setDay(res.day)
      setError(null)
    } else {
      setError(res.error)
      setNote(undefined)
      setDay(undefined)
    }
  }, [assetClass, list, region])

  useEffect(() => {
    if (!ready) return
    setRows([])
    void load()
  }, [load, ready, keyMissing]) // a key added or removed changes the source of the stocks

  // Auto refresh while the panel is on screen
  const shown = usePanelShown()
  const performanceMode = usePerformanceMode()
  useEffect(() => {
    if (!ready) return
    const source = SOURCE[assetClass]
    const every = effectiveRate(usedRate, 'hot', performanceMode) // "Live" in seconds (lib/liveRates.ts)
    let last = Date.now()
    const timer = window.setInterval(
      () => {
        if (!shown() || busyRef.current) return
        if (!isRefreshDue(every, source, last, Date.now())) return
        last = Date.now()
        void load()
      },
      tickMs(every, source)
    )
    return () => window.clearInterval(timer)
  }, [usedRate, assetClass, load, ready, shown, performanceMode])

  // Downloaded in small batches: the column fills in as the answers arrive instead of after the whole list
  const fillVolumes = async (): Promise<void> => {
    const todo = rows.map((r) => ({ providerId: r.providerId, symbol: r.symbol }))
    setFilling(true)
    setFilled(0)
    for (let i = 0; i < todo.length; i += 8) {
      const res = await window.api.enrichVolume({ items: todo.slice(i, i + 8) })
      if (!aliveRef.current) return
      if (res.ok) {
        setRows((old) =>
          old.map((r) => ({
            ...r,
            volumePct30: res.ratios[`${r.providerId}|${r.symbol}`] ?? r.volumePct30
          }))
        )
      }
      setFilled(Math.min(todo.length, i + 8))
    }
    if (aliveRef.current) setFilling(false)
  }

  const noteLine = noteText(
    note,
    day === undefined ? '' : dayName(day, { weekday: 'long', month: 'long' }),
    keyMissing
  )

  return (
    <div className="hot-panel">
      <div className="hot-classes">
        {ASSET_CLASSES.map((c) => (
          <button
            key={c}
            className={'pill' + (c === assetClass ? ' on' : '')}
            onClick={() => save({ assetClass: c })}
          >
            {t(CLASS_LABEL[c])}
          </button>
        ))}
      </div>
      <Segmented
        className="hot-lists"
        value={list}
        options={MOVER_LISTS.map((l) => ({ value: l, label: t(LIST_LABEL[l]) }))}
        onChange={(l) => save({ list: l })}
      />
      <div className="wl-toolbar">
        {assetClass === 'intlStocks' && (
          <select
            className="wl-input"
            value={region}
            title={t('hotRegionTip')}
            onChange={(e) => save({ region: e.target.value as IntlRegion })}
          >
            {INTL_REGIONS.map((r) => (
              <option key={r} value={r}>
                {regionName(r)}
              </option>
            ))}
          </select>
        )}
        <RefreshButton busy={busy} onClick={() => !busyRef.current && void load()} />
        <span className="wl-rate-label">{t('wlRefreshRate')}</span>
        <RefreshSelect
          value={usedRate}
          daily={
            day === undefined
              ? undefined
              : t('rfDailyOnly') +
                (assetClass === 'stocks' && keyMissing ? ' ' + t('hotKeyForToday') : '')
          }
          options={REFRESH_WATCHLIST}
          place="hot"
          onChange={(r) => save({ rate: r ?? 60 })}
        />
        <button
          className="pill"
          disabled={
            filling || rows.length === 0 || assetClass === 'forex' || assetClass === 'index'
          }
          title={t('hotFillTip')}
          onClick={() => void fillVolumes()}
        >
          {filling ? `${t('hotFilling')} ${filled}/${rows.length}` : t('hotFill')}
        </button>
        <InfoDot text={[t('hotTip'), t('hotFillTip'), t('rfTip')]} />
        <span className="wl-status">
          {asOf
            ? `${day === undefined ? formatClock(asOf) : dayName(day, { month: 'short' })} · ${universe}`
            : ''}
        </span>
      </div>
      {error && <div className="ds-warn">{error}</div>}
      {noteLine && <div className="wl-hint small">{noteLine}</div>}
      {list === 'volumeChange' && <div className="wl-hint small">{t('hotVolumeChangeHint')}</div>}
      <QuoteTable
        rows={rows}
        columns={COLUMNS[assetClass]}
        onOpen={openSymbol}
        openInTab={openInTab}
        empty={busy ? t('loading') : t('hotEmpty')}
      />
    </div>
  )
}

export default HotPanel
