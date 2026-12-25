import { formatter } from './localeSettings'
import { smallDecimals, smallPrice } from '../../../shared/smallPrice'

// n.toLocaleString('en-US', options) builds a new number formatter at every call, and the axes, legends and tables
// format values at every paint: one formatter per set of decimals, made once
const numberFormats = new Map<string, Intl.NumberFormat>()
export function enNumber(minDecimals: number, maxDecimals: number): Intl.NumberFormat {
  const key = `${minDecimals}|${maxDecimals}`
  let f = numberFormats.get(key)
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: minDecimals,
      maximumFractionDigits: maxDecimals
    })
    numberFormats.set(key, f)
  }
  return f
}

// What is typed in a number box, in either way of writing decimals: "0,1" is 0.1, "65,000" is 65000, "1,234.56" and
// "1.234,56" are 1234.56. With both signs the last one is the decimal mark; a comma followed by three digits is a
// thousands mark, as the app writes its own prices (not after a zero: "0,125" is 0.125). null: not a number.
export function parseNumber(text: string): number | null {
  const s = text
    .trim()
    .replace(/[\s\u00a0\u202f'_]/g, '')
    .replace(/\u2212/g, '-')
  const comma = s.lastIndexOf(',')
  const plain =
    comma < 0
      ? s
      : s.includes('.')
        ? comma > s.lastIndexOf('.')
          ? s.replace(/\./g, '').replace(',', '.')
          : s.replace(/,/g, '')
        : /^[-+]?[1-9]\d{0,2}(,\d{3})+$/.test(s)
          ? s.replace(/,/g, '')
          : s.replace(',', '.')
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(plain)) return null
  const n = Number(plain)
  return Number.isFinite(n) ? n : null
}

// A very large value (a market capitalisation in dollars) is written with its unit: 2.35T, 840.10B, 12.50M
export function abbreviateBig(n: number): string {
  const a = Math.abs(n)
  const [suffix, unit] = a >= 1e12 ? ['T', 1e12] : a >= 1e9 ? ['B', 1e9] : ['M', 1e6]
  const v = n / unit
  // always two decimals, so the labels of an axis line up: 2.30T, 2.35T, 2.40T
  return `${enNumber(2, 2).format(v)}${suffix}`
}
export const BIG_FROM = 1e6

// Axis labels (price axis, indicator panes, indicator values) of large numbers, so the width stays steady across
// the million, with thousands separators: 99,999.99 keeps its decimals (the caller's), 100,000 to 999,999 are whole numbers, then M / B / T
// with four digits: 1.000M, 12.35M, 123.4M, 1.000B. Below WHOLE_FROM: null (the caller writes the value).
export const WHOLE_FROM = 1e5
const UNITS: [number, string][] = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M']
]
function inUnit(v: number, [unit, suffix]: [number, string]): string {
  const x = v / unit
  const ax = Math.abs(x)
  return x.toFixed(ax >= 100 ? 1 : ax >= 10 ? 2 : 3) + suffix
}
export function axisBig(v: number): string | null {
  const a = Math.abs(v)
  if (!(a >= WHOLE_FROM)) return null
  if (Math.round(a) < 1e6) return enNumber(0, 3).format(Math.round(v))
  const i = a >= 1e12 ? 0 : a >= 1e9 ? 1 : 2
  const text = inUnit(v, UNITS[i])
  // 999.96M rounds to 1000.0M: written 1.000B instead
  return Math.abs(parseFloat(text)) >= 1000 && i > 0 ? inUnit(v, UNITS[i - 1]) : text
}

// Number of decimals depends on the magnitude of the price
const priceDigits = (a: number): number =>
  a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : (smallDecimals(a) ?? 8)

export function formatPrice(n: number): string {
  const a = Math.abs(n)
  if (a >= BIG_FROM) return abbreviateBig(n)
  return smallPrice(n) ?? enNumber(2, priceDigits(a)).format(n)
}

// A move of a price, with the decimals of that price: -0.47 on a stock at 341.54, not -0.470001
export function formatPriceChange(change: number, price: number): string {
  if (Math.abs(change) >= BIG_FROM) return abbreviateBig(change)
  const digits = priceDigits(Math.abs(price))
  return smallPrice(change, digits) ?? enNumber(2, digits).format(change)
}

const volumeFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 2
})

export function formatVolume(n: number): string {
  return volumeFormatter.format(n)
}

// 1234567 -> "1.23M" (T, B, M, k), negatives kept; "—" when unknown
export function compactValue(v: number | null | undefined): string {
  if (v === undefined || v === null || !Number.isFinite(v)) return '—'
  const a = Math.abs(v)
  const [suffix, unit]: [string, number] =
    a >= 1e12
      ? ['T', 1e12]
      : a >= 1e9
        ? ['B', 1e9]
        : a >= 1e6
          ? ['M', 1e6]
          : a >= 1e3
            ? ['k', 1e3]
            : ['', 1]
  return `${enNumber(0, 2).format(v / unit)}${suffix}`
}
// The same, in dollars: $2.35T, -$1.2M
export const usdShort = (v: number | null | undefined): string =>
  v === undefined || v === null || !Number.isFinite(v)
    ? '—'
    : `${v < 0 ? '-' : ''}$${compactValue(Math.abs(v))}`

// An amount of money: 1,234.5 (minDecimals 2: 1,234.50)
export const money = (v: number, minDecimals = 0): string => enNumber(minDecimals, 2).format(v)

// A change in percent, with its sign: +1.25%
export function formatPercent(n: number | null | undefined, digits = 2): string {
  if (n === undefined || n === null || !Number.isFinite(n)) return '—'
  return `${n >= 0 ? '+' : ''}${enNumber(digits, digits).format(n)}%`
}

// Times follow the zone chosen in the settings (Windows' own by default), like the chart axis.
// A candle of a day or more carries the date of its session, not an instant: it is written as it is stored (UTC),
// otherwise a daily bar would slide to the day before on a western zone.
export function formatTime(timeSec: number, withHours: boolean): string {
  const d = new Date(timeSec * 1000)
  if (!withHours)
    return formatter({ year: 'numeric', month: '2-digit', day: '2-digit' }, true).format(d)
  const date = formatter({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  // the zone itself is written once, under the price axis (see Chart.tsx)
  return `${date} ${formatter({ hour: '2-digit', minute: '2-digit', hour12: false }).format(d)}`
}

// Labels of the chart's time axis. `type` is Lightweight Charts' TickMarkType:
// 0 year, 1 month, 2 day of month, 3 time, 4 time with seconds.
export function formatTickMark(timeSec: number, type: number): string {
  const d = new Date(timeSec * 1000)
  if (type === 0) return formatter({ year: 'numeric' }, true).format(d)
  if (type === 1) return formatter({ month: 'short' }, true).format(d)
  if (type === 2) return formatter({ day: 'numeric', month: 'short' }, true).format(d)
  return formatter({ hour: '2-digit', minute: '2-digit', hour12: false }).format(d)
}

// A figure in a table: at most `maxDecimals`, thousands separated
export const num = (v: number, maxDecimals = 2): string => enNumber(0, maxDecimals).format(v)
// Time left, short: 33h under three days, 12d beyond
export const timeLeft = (sec: number): string =>
  sec < 72 * 3600 ? `${Math.round(sec / 3600)}h` : `${Math.round(sec / 86400)}d`

// Date and time of an event (alert log, panels)
export function formatDateTime(ms: number): string {
  return formatter({ dateStyle: 'short', timeStyle: 'medium' }).format(new Date(ms))
}

// Day and time of an entry of the person (journal, paper trade, saved version): Dec 21, 2026, 05:15 PM
export function formatEntryTime(ms: number): string {
  return formatter({ dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms))
}
// Title of a month of a calendar: December 2026
export function formatMonth(ms: number, style: 'long' | 'short' = 'long'): string {
  return formatter({ month: style, year: 'numeric' }).format(new Date(ms))
}

// Compact date and time of a headline: "Dec 21, 05:15 PM"; the year only when it is not this one
export function formatNewsTime(ms: number): string {
  const d = new Date(ms)
  const year = { year: 'numeric' } as const
  const past = formatter(year).format(d) !== formatter(year).format(new Date())
  return formatter({
    ...(past ? year : {}),
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d)
}

// Dates of a backtest: with the hours when its bars are shorter than a day
export const reportDay = (r: {
  from: number
  to: number
  bars: number
}): ((ms: number) => string) =>
  (r.to - r.from) / Math.max(1, r.bars) < 86400 / 2 ? formatDateTime : formatDay

export function formatClock(ms: number): string {
  return formatter({ timeStyle: 'medium' }).format(new Date(ms))
}

// A day. A time at exactly midnight UTC is a date (daily bar, macro or on-chain point), not an instant: it is read
// in UTC, otherwise a western zone would write the day before. The headings of the calendar (weekday) are local days.
export function formatDay(ms: number, weekday = false): string {
  return weekday
    ? formatter({ weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(ms))
    : formatter({ dateStyle: 'medium' }, ms % 86_400_000 === 0).format(new Date(ms))
}

// Option expiry (seconds, midnight UTC of its day): read in UTC, a time zone west of it would show the day before
export function formatExpiry(sec: number): string {
  return formatter({ dateStyle: 'medium' }, true).format(new Date(sec * 1000))
}

export function formatHour(ms: number): string {
  return formatter({ hour: '2-digit', minute: '2-digit' }).format(new Date(ms))
}
// Axis labels: three significant digits and a unit letter, so the curve keeps the width (59.6k, 1.23M, 0.0042)
export function compactAxis(v: number): string {
  const a = Math.abs(v)
  if (a >= 1e12) return `${+(v / 1e12).toPrecision(3)}T`
  if (a >= 1e9) return `${+(v / 1e9).toPrecision(3)}B`
  if (a >= 1e6) return `${+(v / 1e6).toPrecision(3)}M`
  if (a >= 1e4) return `${+(v / 1e3).toPrecision(3)}k`
  if (a === 0) return '0'
  return `${+v.toPrecision(3)}`
}
