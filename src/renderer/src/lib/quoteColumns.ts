// Columns of a quote table: what they hold, how they sort and how they are written.
// Shared by the watchlist, the screener and the hot tickers.
import { compactValue, formatPercent, formatPrice, formatPriceChange, formatVolume } from './format'
import type { TextKey } from '../i18n'
import type { QuoteResult } from '../../../shared/watchlists'

export type QuoteOk = Extract<QuoteResult, { ok: true }>
export type ColKey =
  | 'name'
  | 'venue'
  | 'source'
  | 'currency'
  | 'last'
  | 'change'
  | 'changePct'
  | 'pct1h'
  | 'pct7d'
  | 'pct30d'
  | 'extPct'
  | 'open'
  | 'high'
  | 'low'
  | 'prevClose'
  | 'volume'
  | 'volumePct30'
  | 'marketCap'
  | 'fdv'
export type SortKey = 'symbol' | ColKey

const price = (v: number | null): string => (v === null ? '—' : formatPrice(v))
// The change of a price, with its sign and the decimals of the price
export const changeText = (change: number | null, last: number | null): string =>
  change === null ? '—' : `${change >= 0 ? '+' : ''}${formatPriceChange(change, last ?? change)}`

// Order of two values of a column; the unknown ones stay at the bottom whatever the direction
export function compareCells(
  a: number | string | null,
  b: number | string | null,
  dir: 1 | -1
): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1
  const order =
    typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))
  return order * dir
}

// Columns that can be shown (the symbol is always there). Order here = order on screen.
export const COLUMNS: {
  key: ColKey
  label: TextKey
  num: boolean
  min: number // px
  tone?: boolean // colored up / down
  value: (q: QuoteOk, source: string) => number | string | null // used to sort
  text: (q: QuoteOk, source: string) => string
}[] = [
  {
    key: 'name',
    label: 'wlColName',
    num: false,
    min: 110,
    value: (q) => q.name ?? '',
    text: (q) => q.name ?? '—'
  },
  {
    key: 'venue',
    label: 'wlColVenue',
    num: false,
    min: 70,
    value: (q) => q.exchange ?? '',
    text: (q) => q.exchange ?? '—'
  },
  {
    key: 'source',
    label: 'wlColSource',
    num: false,
    min: 70,
    value: (_q, s) => s,
    text: (_q, s) => s
  },
  {
    key: 'currency',
    label: 'wlColCurrency',
    num: false,
    min: 44,
    value: (q) => q.currency ?? '',
    text: (q) => q.currency ?? '—'
  },
  {
    key: 'last',
    label: 'wlColLast',
    num: true,
    min: 62,
    value: (q) => q.last,
    text: (q) => price(q.last)
  },
  {
    key: 'change',
    label: 'wlColChg',
    num: true,
    min: 62,
    tone: true,
    value: (q) => q.change,
    text: (q) => changeText(q.change, q.last)
  },
  {
    key: 'changePct',
    label: 'wlColChange',
    num: true,
    min: 58,
    tone: true,
    value: (q) => q.changePct,
    text: (q) => formatPercent(q.changePct)
  },
  // 1 h comes from the coin table (crypto); 7 and 30 days are worked out from the daily candles already loaded
  {
    key: 'pct1h',
    label: 'wlCol1h',
    num: true,
    min: 56,
    tone: true,
    value: (q) => q.pct1h ?? null,
    text: (q) => formatPercent(q.pct1h)
  },
  {
    key: 'pct7d',
    label: 'wlCol7d',
    num: true,
    min: 58,
    tone: true,
    value: (q) => q.pct7d ?? null,
    text: (q) => formatPercent(q.pct7d)
  },
  {
    key: 'pct30d',
    label: 'wlCol30d',
    num: true,
    min: 58,
    tone: true,
    value: (q) => q.pct30d ?? null,
    text: (q) => formatPercent(q.pct30d)
  },
  // Pre-market before the open, after-hours after the close (Equities)
  {
    key: 'extPct',
    label: 'wlColExt',
    num: true,
    min: 62,
    tone: true,
    value: (q) => q.extPct ?? null,
    text: (q) =>
      q.extPct === null || q.extPct === undefined
        ? '—'
        : `${formatPercent(q.extPct)} ${q.extState === 'pre' ? '◴' : '◵'}`
  },
  {
    key: 'open',
    label: 'wlColOpen',
    num: true,
    min: 62,
    value: (q) => q.open,
    text: (q) => price(q.open)
  },
  {
    key: 'high',
    label: 'wlColHigh',
    num: true,
    min: 62,
    value: (q) => q.high,
    text: (q) => price(q.high)
  },
  {
    key: 'low',
    label: 'wlColLow',
    num: true,
    min: 62,
    value: (q) => q.low,
    text: (q) => price(q.low)
  },
  {
    key: 'prevClose',
    label: 'wlColPrev',
    num: true,
    min: 62,
    value: (q) => q.prevClose,
    text: (q) => price(q.prevClose)
  },
  {
    key: 'volume',
    label: 'wlColVolume',
    num: true,
    min: 62,
    value: (q) => q.volume,
    text: (q) => (q.volume > 0 ? formatVolume(q.volume) : '—')
  },
  {
    key: 'volumePct30',
    label: 'wlColVol30',
    num: true,
    min: 56,
    value: (q) => q.volumePct30,
    text: (q) => (q.volumePct30 === null ? '—' : `${Math.round(q.volumePct30)}%`)
  },
  // Only the sources that publish it (Equities today), and only when the column is shown: it costs one request for the whole list
  {
    key: 'marketCap',
    label: 'wlColMarketCap',
    num: true,
    min: 68,
    value: (q) => q.marketCap ?? null,
    text: (q) => compactValue(q.marketCap)
  },
  // Fully diluted: price times the total supply. Crypto only, from the coin table.
  {
    key: 'fdv',
    label: 'wlColFdv',
    num: true,
    min: 68,
    value: (q) => q.fdv ?? null,
    text: (q) => compactValue(q.fdv)
  }
]

// Color of a watchlist cell: the sign of its own value, not the direction of the day
export function toneClass(c: (typeof COLUMNS)[number], q: QuoteOk): string {
  const v = c.tone ? c.value(q, '') : null
  return typeof v === 'number' ? (v >= 0 ? ' wl-up' : ' wl-down') : ''
}

// Columns that need the batch request of their source (coin table, Equities quote)
export const EXTRA_COLUMNS: ColKey[] = ['marketCap', 'fdv', 'pct1h', 'extPct']
export const DEFAULT_COLUMNS: ColKey[] = ['last', 'changePct', 'volume', 'volumePct30']

export function sanitizeColumns(raw: unknown): ColKey[] {
  if (!Array.isArray(raw)) return DEFAULT_COLUMNS
  // The order is the user's (columns are dragged by their header); unknown or repeated keys are dropped
  const known = new Set<string>(COLUMNS.map((c) => c.key))
  const keys = (raw as unknown[]).filter(
    (k, i, all): k is ColKey => typeof k === 'string' && known.has(k) && all.indexOf(k) === i
  )
  return keys.length > 0 ? keys : DEFAULT_COLUMNS
}
