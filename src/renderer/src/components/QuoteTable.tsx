import { memo, useCallback, useMemo, useState } from 'react'
import SymbolMenu, { type SymbolMenuTarget } from './SymbolMenu'
import { t, type TextKey } from '../i18n'
import { formatPercent, formatPrice, formatVolume } from '../lib/format'
import { changeText, compareCells } from '../lib/quoteColumns'
import { rowKeys } from '../lib/rowKeys'
import type { MoverRow, PatternKind } from '../../../shared/screener'

const FIRST_ROWS = 300 // a scan of the market gives up to 6,000 rows

export type MoverColKey =
  'last' | 'change' | 'changePct' | 'volume' | 'volumePct30' | 'exchange' | 'trendScore' | 'metric'

const price = (v: number | null | undefined): string =>
  v === null || v === undefined ? '—' : formatPrice(v)

const PATTERN_LABEL: Record<PatternKind, TextKey> = {
  hs: 'scrPatHs',
  invHs: 'scrPatInvHs',
  doubleTop: 'scrPatDoubleTopName',
  tripleTop: 'scrPatTripleTop',
  doubleBottom: 'scrPatDoubleBottomName',
  tripleBottom: 'scrPatTripleBottom',
  ascTriangle: 'scrPatAscTriangle',
  descTriangle: 'scrPatDescTriangle',
  symTriangle: 'scrPatSymTriangle'
}

interface Col {
  key: string // a MoverColKey, or `metric:<n>` for the value of the n-th computed filter
  label: string
  num: boolean
  tone?: boolean
  value: (r: MoverRow) => number | string | null
  text: (r: MoverRow) => string
}

const FIXED_COLS: (Omit<Col, 'label'> & { key: MoverColKey; label: TextKey })[] = [
  { key: 'last', label: 'wlColLast', num: true, value: (r) => r.last, text: (r) => price(r.last) },
  {
    key: 'change',
    label: 'wlColChg',
    num: true,
    tone: true,
    value: (r) => r.change,
    text: (r) => changeText(r.change, r.last)
  },
  {
    key: 'changePct',
    label: 'wlColChange',
    num: true,
    tone: true,
    value: (r) => r.changePct,
    text: (r) => formatPercent(r.changePct)
  },
  {
    key: 'volume',
    label: 'wlColVolume',
    num: true,
    value: (r) => r.volume,
    text: (r) => (r.volume === null || r.volume <= 0 ? '—' : formatVolume(r.volume))
  },
  {
    key: 'volumePct30',
    label: 'wlColVol30',
    num: true,
    value: (r) => r.volumePct30,
    text: (r) => (r.volumePct30 === null ? '—' : `${Math.round(r.volumePct30)}%`)
  },
  {
    key: 'exchange',
    label: 'wlColVenue',
    num: false,
    value: (r) => r.exchange ?? '',
    text: (r) => r.exchange ?? '—'
  },
  {
    key: 'trendScore',
    label: 'scrTrendScore',
    num: true,
    tone: true,
    value: (r) => r.trendScore ?? null,
    text: (r) => (r.trendScore == null ? '—' : `${r.trendScore > 0 ? '+' : ''}${r.trendScore}`)
  }
]

// Under 1, two decimals would show the MACD of a coin at 0.10 as "0"
const metricText = (v: number): string =>
  v.toLocaleString(
    'en-US',
    Math.abs(v) < 1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 2 }
  )

// What the screener measured on this symbol (RSI, divergence...): one column per computed filter, named in the
// rows themselves. A pattern filter (always the first one) puts the name of the pattern found instead of a number.
const metricCol = (i: number, rows: MoverRow[]): Col => {
  const pattern = (r: MoverRow): string | null =>
    i === 0 && r.pattern ? t(PATTERN_LABEL[r.pattern]) : null
  const num = (r: MoverRow): number | null => r.metrics?.[i] ?? null
  return {
    key: `metric:${i}`,
    label:
      i === 0 && rows.some((r) => r.pattern)
        ? t('scrPatternCol')
        : (rows.find((r) => r.metricLabels?.[i])?.metricLabels?.[i] ?? t('scrMetric')),
    num: true,
    value: (r) => pattern(r) ?? num(r),
    text: (r) => {
      const v = num(r)
      return pattern(r) ?? (v === null ? '—' : metricText(v))
    }
  }
}

const columnsOf = (keys: MoverColKey[], rows: MoverRow[]): Col[] => {
  const n = Math.max(
    rows.some((r) => r.pattern) ? 1 : 0,
    ...rows.map((r) => r.metrics?.length ?? 0)
  )
  const metrics = Array.from({ length: n }, (_, i) => metricCol(i, rows))
  return [
    ...FIXED_COLS.filter((c) => keys.includes(c.key)).map((c) => ({ ...c, label: t(c.label) })),
    ...(keys.includes('metric') ? metrics : [])
  ]
}

interface QuoteTableProps {
  rows: MoverRow[]
  columns: MoverColKey[]
  sortKey?: MoverColKey | 'symbol' // the list arrives ranked: sorting here is the user's own
  onOpen: (providerId: string, symbol: string) => void
  openInTab: (providerId: string, symbol: string) => void // right-click menu
  empty: string
}

// Table of quotes that did not come from the watchlist: hot tickers, screener results
function QuoteTable({
  rows,
  columns,
  sortKey,
  onOpen,
  openInTab,
  empty
}: QuoteTableProps): React.JSX.Element {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(
    sortKey ? { key: sortKey, dir: -1 } : null
  )
  const shown = useMemo(() => columnsOf(columns, rows), [columns, rows])
  const [menu, setMenu] = useState<SymbolMenuTarget | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const [all, setAll] = useState(false)

  const sorted = useMemo(() => {
    if (!sort) return rows
    const col = shown.find((c) => c.key === sort.key)
    const value = (r: MoverRow): number | string | null =>
      sort.key === 'symbol' ? r.symbol : (col?.value(r) ?? null)
    return [...rows].sort((a, b) => compareCells(value(a), value(b), sort.dir))
  }, [rows, sort, shown])

  // The natural direction first (A to Z for a ticker, the largest first for a figure), then the other, then as listed
  const toggle = (key: string): void =>
    setSort((s) => {
      const first = key === 'symbol' ? 1 : -1
      return s?.key !== key
        ? { key, dir: first }
        : s.dir === first
          ? { key, dir: -first as 1 | -1 }
          : null
    })
  const arrow = (key: string): string => (sort?.key === key ? (sort.dir === -1 ? ' ▼' : ' ▲') : '')

  if (rows.length === 0) return <div className="wl-hint">{empty}</div>

  return (
    <>
      <div className="h-scroll">
        <table className="wl-table qt-table">
          <thead>
            <tr>
              <th {...rowKeys(() => toggle('symbol'))} onClick={() => toggle('symbol')}>
                {t('wlColSymbol')}
                {arrow('symbol')}
              </th>
              {shown.map((c) => (
                <th
                  key={c.key}
                  className={c.num ? 'num' : ''}
                  {...rowKeys(() => toggle(c.key))}
                  onClick={() => toggle(c.key)}
                >
                  {c.label}
                  {arrow(c.key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(all ? sorted : sorted.slice(0, FIRST_ROWS)).map((r) => (
              <tr
                key={`${r.providerId}|${r.symbol}`}
                {...rowKeys(() => onOpen(r.providerId, r.symbol))}
                onClick={() => onOpen(r.providerId, r.symbol)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  setMenu({
                    x: e.clientX,
                    y: e.clientY,
                    providerId: r.providerId,
                    symbol: r.symbol
                  })
                }}
                title={[r.name, t('qtMenuTip')].filter(Boolean).join('\n')}
              >
                <td className="qt-sym">
                  <span className="wl-symbol">{r.symbol}</span>
                  {r.name && <span className="qt-name">{r.name}</span>}
                </td>
                {shown.map((c) => {
                  const v = c.value(r)
                  const tone = c.tone && typeof v === 'number' ? (v >= 0 ? ' up' : ' down') : ''
                  return (
                    <td key={c.key} className={(c.num ? 'num' : '') + tone}>
                      {c.text(r)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!all && sorted.length > FIRST_ROWS && (
        <button className="pill" onClick={() => setAll(true)}>
          {t('qtShowAll').replace('{n}', String(sorted.length))}
        </button>
      )}
      {menu && (
        <SymbolMenu target={menu} onClose={closeMenu} openInTab={openInTab} openSymbol={onOpen} />
      )}
    </>
  )
}

export default memo(QuoteTable)
