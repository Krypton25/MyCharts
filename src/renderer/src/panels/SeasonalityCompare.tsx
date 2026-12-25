import { useCallback, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import SymbolSearch from '../components/SymbolSearch'
import { t } from '../i18n'
import {
  dailyOf,
  FEW,
  MONTHS,
  MONTHS_LONG,
  pct,
  sameTicker,
  todayOf,
  toneOf,
  useHistory,
  type Ticker
} from '../lib/seasonality'
import { symbolLabel } from '../lib/symbolLabel'
import { useDismiss } from '../lib/useDismiss'
import { useKeepInView } from '../lib/useKeepInView'
import { viewHeight } from '../lib/viewport'
import {
  centerOf,
  periodsOf,
  statsOf,
  yearFilter,
  yearOfDay,
  type Center,
  type Period,
  type YearPreset
} from '../../../shared/seasonality'
import type { ProviderInfo } from '../../../shared/types'
import { CenterChoice, Count } from './SeasonalityParts'

// Comparison: what one month (the current one by default) and its quarter usually do on several tickers. Tickers in
// rows, the symbol of the chart first; the list is kept in the preferences.

function CompareRow({
  ticker,
  onChart,
  month,
  years,
  custom,
  center,
  onOpen,
  onRemove
}: {
  ticker: Ticker
  onChart: boolean
  month: number
  years: YearPreset
  custom: string
  center: Center
  onOpen: () => void
  onRemove?: () => void
}): React.JSX.Element {
  const { history, error, retry } = useHistory(ticker, '1d')
  const figures = useMemo(() => {
    if (!history) return null
    const data = dailyOf(ticker, history)
    if (!data.usable) return { usable: false as const }
    const today = todayOf(ticker, history.at)
    const keep = yearFilter(years, custom, yearOfDay(today))
    const past = (kind: 'month' | 'quarter', index: number): Period[] =>
      periodsOf(data.bars, kind, today).filter(
        (p) => p.partial === null && p.index === index && keep(p.year)
      )
    const months = past('month', month)
    return {
      usable: true as const,
      close: statsOf(months.map((p) => p.ret)),
      volatility: statsOf(months.flatMap((p) => (p.vol === null ? [] : [p.vol]))),
      quarter: statsOf(past('quarter', Math.floor(month / 3)).map((p) => p.ret))
    }
  }, [history, ticker, month, years, custom])
  const cell = (s: ReturnType<typeof statsOf>, plain = false): React.JSX.Element => {
    const v = s && centerOf(s, center)
    return (
      <td className={plain ? '' : toneOf(v)} title={s ? `n ${s.n}` : undefined}>
        {pct(v, !plain)}
      </td>
    )
  }
  return (
    <tr>
      <td className="hb-left">
        <button
          className={'sea-value sea-ticker' + (onChart ? ' chart' : '')}
          title={onChart ? t('seaCompareChart') : `${ticker.symbol} · ${t('seaCompareOpen')}`}
          onClick={onOpen}
        >
          {symbolLabel(ticker.providerId, ticker.symbol)}
        </button>
      </td>
      {figures?.usable ? (
        <>
          {cell(figures.close)}
          {cell(figures.volatility, true)}
          {cell(figures.quarter)}
          <td>
            <Count
              n={figures.close?.n ?? 0}
              title={(figures.close?.n ?? 0) < FEW ? t('seaFew') : t('seaNTipYears')}
            />
          </td>
        </>
      ) : (
        <td colSpan={4} className="hb-msg">
          {error ? (
            <button className="sea-value sea-down" title={error} onClick={retry}>
              ⚠ {t('seaRetry')}
            </button>
          ) : (
            t(figures ? 'seaNoReturn' : 'seaLoading')
          )}
        </td>
      )}
      <td>
        {onRemove && (
          <button className="sea-value sea-x" title={t('seaCompareRemove')} onClick={onRemove}>
            ×
          </button>
        )}
      </td>
    </tr>
  )
}

const RESULTS_ROOM = 440 // px, field and results of the search

// "+ Add": the symbol search, drawn at the end of the page (inside the pane, its wide list would be cut)
function AddTicker({
  providers,
  onPick
}: {
  providers: ProviderInfo[]
  onPick: (x: Ticker) => void
}): React.JSX.Element {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const refs = useMemo(() => [btnRef, popRef], [])
  const close = useCallback(() => setAt(null), [])
  useKeepInView(popRef, at !== null)
  useDismiss(refs, at !== null, close)
  const toggle = (): void => {
    const r = btnRef.current?.getBoundingClientRect()
    // high enough for the results to open under the field, not over it
    const top = r ? Math.max(8, Math.min(r.bottom + 4, viewHeight() - RESULTS_ROOM)) : 0
    setAt(at || !r ? null : { left: r.right - 300, top })
  }
  return (
    <>
      <button
        ref={btnRef}
        className={'pill' + (at ? ' on' : '')}
        title={t('seaCompareAddTip')}
        onClick={toggle}
      >
        {t('seaCompareAdd')}
      </button>
      {at &&
        createPortal(
          <div ref={popRef} className="cmp-pop sea-search" style={at}>
            <SymbolSearch
              providers={providers}
              providerId=""
              symbol=""
              onSelect={(providerId, symbol) => {
                onPick({ providerId, symbol })
                close()
              }}
            />
          </div>,
          document.body
        )}
    </>
  )
}

function Compare({
  chart,
  list,
  providers,
  thisMonth,
  years,
  custom,
  center,
  onCenter,
  onList,
  openSymbol
}: {
  chart: Ticker
  list: Ticker[]
  providers: ProviderInfo[]
  thisMonth: number
  years: YearPreset
  custom: string
  center: Center
  onCenter: (c: Center) => void
  onList: (l: Ticker[]) => void
  openSymbol: (providerId: string, symbol: string) => void
}): React.JSX.Element {
  const [picked, setPicked] = useState<number | null>(null) // null: the current month
  const month = picked ?? thisMonth
  const listed = list.some((x) => sameTicker(x, chart))
  const rows = listed ? [chart, ...list.filter((x) => !sameTicker(x, chart))] : [chart, ...list]
  return (
    <section className="sea-sec">
      <div className="sea-title">
        <h4>{t('seaCompare')}</h4>
        <select
          value={month}
          title={t('seaCompareMonth')}
          onChange={(e) => {
            const m = Number(e.target.value)
            setPicked(m === thisMonth ? null : m)
          }}
        >
          {MONTHS_LONG.map((m, i) => (
            <option key={m} value={i}>
              {m}
            </option>
          ))}
        </select>
        <CenterChoice value={center} onChange={onCenter} />
        <AddTicker
          providers={providers}
          onPick={(x) => {
            if (!list.some((y) => sameTicker(x, y))) onList([...list, x])
          }}
        />
      </div>
      <table className="hb-table sea-table">
        <thead>
          <tr>
            <th className="hb-left">{t('seaTicker')}</th>
            <th>
              {MONTHS[month]} {t('seaClose')}
            </th>
            <th>
              {MONTHS[month]} {t('seaVolatility').toLowerCase()}
            </th>
            <th>
              Q{Math.floor(month / 3) + 1} {t('seaClose')}
            </th>
            <th title={t('seaNTipYears')}>n</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => {
            const onChart = sameTicker(x, chart)
            return (
              <CompareRow
                key={`${x.providerId}|${x.symbol}`}
                ticker={x}
                onChart={onChart}
                month={month}
                years={years}
                custom={custom}
                center={center}
                onOpen={() => openSymbol(x.providerId, x.symbol)}
                onRemove={
                  onChart && !listed
                    ? undefined
                    : () => onList(list.filter((y) => !sameTicker(x, y)))
                }
              />
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

export default Compare
