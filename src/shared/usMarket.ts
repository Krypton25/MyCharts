// Stock market clocks worked out from the date alone: US (NYSE / Nasdaq) and Toronto (TSX / TSXV).
//
// US, New York time:
//   pre        04:00 – 09:30
//   regular    09:30 – 16:00 (13:00 on an early-close day)
//   post       16:00 – 20:00 (13:00 – 17:00 on an early-close day)
//   overnight  20:00 – 04:00, Sunday evening to Friday morning (24/5 venues such as Blue Ocean; no free source
//              publishes these prices yet, so the app only knows the clock)
//   closed     weekends and holidays
// Holidays follow the NYSE rules (a Saturday holiday is taken the Friday before, a Sunday one the Monday after;
// New Year's Day falling on a Saturday is not moved). One-off closures (a national day of mourning) are not known.
//
// TSX, Toronto time: regular 09:30 – 16:00 (13:00 on Christmas Eve), closed otherwise (the free sources have no
// extended session for Canadian stocks). Holidays follow the TMX calendar: a weekend holiday is taken the next
// working day (Christmas and Boxing Day on a weekend move to the Monday and Tuesday after).

import { coinBaseOf } from './cryptoSymbol'

export type UsSession = 'pre' | 'regular' | 'post' | 'overnight' | 'closed'
export type Market = 'us' | 'tsx'

export interface UsDayInfo {
  kind: 'holiday' | 'early'
  name: string
}

const formatter = (timeZone: string): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23'
  })
const FMT: Record<Market, Intl.DateTimeFormat> = {
  us: formatter('America/New_York'),
  tsx: formatter('America/Toronto')
}

interface LocalParts {
  y: number
  m: number // 1-12
  d: number
  minutes: number // since midnight, exchange time
  wd: number // 0 = Sunday
}
const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

function localParts(market: Market, tSec: number): LocalParts {
  const p: Record<string, string> = {}
  for (const x of FMT[market].formatToParts(new Date(tSec * 1000))) p[x.type] = x.value
  return {
    y: Number(p.year),
    m: Number(p.month),
    d: Number(p.day),
    minutes: Number(p.hour) * 60 + Number(p.minute),
    wd: WD[p.weekday] ?? 0
  }
}

const key = (y: number, m: number, d: number): string =>
  `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const weekday = (y: number, m: number, d: number): number =>
  new Date(Date.UTC(y, m - 1, d)).getUTCDay()
const shifted = (y: number, m: number, d: number, by: number): string => {
  const t = new Date(Date.UTC(y, m - 1, d + by))
  return key(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

// n-th weekday (0 = Sunday) of a month; n = -1 for the last one
function nthWeekday(y: number, m: number, wd: number, n: number): number {
  if (n > 0) {
    const first = weekday(y, m, 1)
    return 1 + ((wd - first + 7) % 7) + (n - 1) * 7
  }
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const last = weekday(y, m, days)
  return days - ((last - wd + 7) % 7)
}

// Gregorian Easter (anonymous algorithm)
function easter(y: number): { m: number; d: number } {
  const a = y % 19
  const b = Math.floor(y / 100)
  const c = y % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return { m: month, d: day }
}

function goodFriday(y: number): string {
  const e = easter(y)
  return shifted(y, e.m, e.d, -2)
}

function usDays(y: number): Map<string, UsDayInfo> {
  const out = new Map<string, UsDayInfo>()
  const holiday = (k: string, name: string): void => void out.set(k, { kind: 'holiday', name })
  const fixed = (m: number, d: number, name: string, moveSaturday = true): void => {
    const wd = weekday(y, m, d)
    if (wd === 6) {
      if (moveSaturday) holiday(shifted(y, m, d, -1), name)
    } else holiday(wd === 0 ? shifted(y, m, d, 1) : key(y, m, d), name)
  }
  fixed(1, 1, "New Year's Day", false)
  holiday(key(y, 1, nthWeekday(y, 1, 1, 3)), 'Martin Luther King Jr. Day')
  holiday(key(y, 2, nthWeekday(y, 2, 1, 3)), "Washington's Birthday")
  holiday(goodFriday(y), 'Good Friday')
  holiday(key(y, 5, nthWeekday(y, 5, 1, -1)), 'Memorial Day')
  if (y >= 2022) fixed(6, 19, 'Juneteenth')
  fixed(7, 4, 'Independence Day')
  holiday(key(y, 9, nthWeekday(y, 9, 1, 1)), 'Labor Day')
  const thanks = nthWeekday(y, 11, 4, 4)
  holiday(key(y, 11, thanks), 'Thanksgiving Day')
  fixed(12, 25, 'Christmas Day')
  // Early closes (13:00): the day before Independence Day, the day after Thanksgiving, Christmas Eve
  const early = (m: number, d: number, name: string): void => {
    const k = key(y, m, d)
    const wd = weekday(y, m, d)
    if (wd !== 0 && wd !== 6 && !out.has(k)) out.set(k, { kind: 'early', name })
  }
  if (weekday(y, 7, 4) !== 1 && weekday(y, 7, 4) !== 0)
    early(7, 3, 'Early close (Independence Day eve)')
  early(11, thanks + 1, 'Early close (day after Thanksgiving)')
  early(12, 24, 'Early close (Christmas Eve)')
  return out
}

function tsxDays(y: number): Map<string, UsDayInfo> {
  const out = new Map<string, UsDayInfo>()
  const holiday = (k: string, name: string): void => void out.set(k, { kind: 'holiday', name })
  // a weekend holiday moves to the next working day not already taken
  const fixed = (m: number, d: number, name: string): void => {
    let by = 0
    while (weekday(y, m, d + by) % 6 === 0 || out.has(shifted(y, m, d, by))) by++
    holiday(shifted(y, m, d, by), name)
  }
  fixed(1, 1, "New Year's Day")
  if (y >= 2008) holiday(key(y, 2, nthWeekday(y, 2, 1, 3)), 'Family Day')
  holiday(goodFriday(y), 'Good Friday')
  holiday(key(y, 5, nthWeekday(y, 5, 1, -1) - 7), 'Victoria Day') // the Monday before May 25
  fixed(7, 1, 'Canada Day')
  holiday(key(y, 8, nthWeekday(y, 8, 1, 1)), 'Civic Holiday')
  holiday(key(y, 9, nthWeekday(y, 9, 1, 1)), 'Labour Day')
  holiday(key(y, 10, nthWeekday(y, 10, 1, 2)), 'Thanksgiving Day')
  fixed(12, 25, 'Christmas Day')
  fixed(12, 26, 'Boxing Day')
  const eve = key(y, 12, 24)
  if (weekday(y, 12, 24) % 6 !== 0 && !out.has(eve))
    out.set(eve, { kind: 'early', name: 'Early close (Christmas Eve)' })
  return out
}

const yearCache = new Map<string, Map<string, UsDayInfo>>()
function daysOf(market: Market, y: number): Map<string, UsDayInfo> {
  const k = `${market}${y}`
  const hit = yearCache.get(k)
  if (hit) return hit
  const out = market === 'us' ? usDays(y) : tsxDays(y)
  yearCache.set(k, out)
  return out
}

// Holiday or early close on the exchange date of `tSec` (null: an ordinary day, weekends included)
export function dayInfo(market: Market, tSec: number): UsDayInfo | null {
  const p = localParts(market, tSec)
  return daysOf(market, p.y).get(key(p.y, p.m, p.d)) ?? null
}

export function sessionAt(market: Market, tSec: number): UsSession {
  const p = localParts(market, tSec)
  const info = daysOf(market, p.y).get(key(p.y, p.m, p.d))
  const min = p.minutes
  const weekend = p.wd === 0 || p.wd === 6
  const close = info?.kind === 'early' ? 13 * 60 : 16 * 60
  if (market === 'tsx')
    return weekend || info?.kind === 'holiday' || min < 9 * 60 + 30 || min >= close
      ? 'closed'
      : 'regular'
  // overnight: from 20:00 the evening before a trading day to 04:00 of that day
  if (min < 4 * 60) return weekend || info?.kind === 'holiday' ? 'closed' : 'overnight'
  if (min >= 20 * 60) {
    const next = localParts(market, tSec + 6 * 3600) // after midnight
    const nextInfo = daysOf(market, next.y).get(key(next.y, next.m, next.d))
    return next.wd === 0 || next.wd === 6 || nextInfo?.kind === 'holiday' ? 'closed' : 'overnight'
  }
  if (weekend || info?.kind === 'holiday') return 'closed'
  if (min < 9 * 60 + 30) return 'pre'
  if (min < close) return 'regular'
  if (min < close + 4 * 60) return 'post'
  return 'closed'
}

// Time (s) of the regular close on the exchange date of `tSec`
export function regularClose(market: Market, tSec: number): number {
  const p = localParts(market, tSec)
  const close = dayInfo(market, tSec)?.kind === 'early' ? 13 * 60 : 16 * 60
  return Math.floor(tSec / 60) * 60 + (close - p.minutes) * 60
}

// Trading day of a bar, exchange time ("2026-12-21"): from 20:00 the overnight session belongs to the next day
export function tradingDay(market: Market, tSec: number): string {
  const p = localParts(market, tSec)
  return p.minutes >= 20 * 60 ? shifted(p.y, p.m, p.d, 1) : key(p.y, p.m, p.d)
}

export const usDayInfo = (tSec: number): UsDayInfo | null => dayInfo('us', tSec)
export const usSessionAt = (tSec: number): UsSession => sessionAt('us', tSec)

// A symbol traded on a US stock exchange: plain Equities tickers (AAPL, BRK-B) and Alpaca. Suffixes (SHOP.TO),
// indices (^GSPC), currencies (EURUSD=X) and coins (BTC-USD) are left out.
export function isUsEquity(providerId: string, symbol: string): boolean {
  if (providerId === 'alpaca' || providerId === 'iex') return true
  if (providerId !== 'equities') return false
  return /^[A-Z][A-Z0-9]{0,5}(-[A-Z])?$/.test(symbol) && !/-USD$/.test(symbol)
}

// Sources that give the bars before the open and after the close, when asked to
export const hasExtendedBars = (providerId: string): boolean =>
  providerId === 'equities' || providerId === 'iex'

// The exchange clock a symbol follows (null: none known, e.g. coins, currencies, other countries)
export function marketOf(providerId: string, symbol: string): Market | null {
  if (isUsEquity(providerId, symbol)) return 'us'
  if (providerId === 'equities' && /\.(TO|V|NE|CN)$/.test(symbol)) return 'tsx'
  return null
}

export type WeekendRest = 'exchange' | 'sunday' // off until Monday; or back on Sunday evening (futures, currencies)

const FIAT =
  'USD|EUR|GBP|JPY|CHF|CAD|AUD|NZD|CNY|CNH|HKD|SGD|SEK|NOK|DKK|MXN|BRL|INR|KRW|ZAR|TRY|PLN|XAU|XAG|XPT|XPD'
const FIAT_PAIR = new RegExp(`^(${FIAT})/(${FIAT})$`)

// How a symbol rests at the weekend. null: it trades every day (coins, contracts of the crypto exchanges), or its market
// is not known, or it works on Sundays (Riyadh, Doha, Kuwait, Cairo)
export function weekendRest(providerId: string, symbol: string): WeekendRest | null {
  if (marketOf(providerId, symbol)) return 'exchange'
  if (providerId === 'twelvedata')
    return !symbol.includes('/') ? 'exchange' : FIAT_PAIR.test(symbol) ? 'sunday' : null
  if (providerId !== 'equities' || coinBaseOf(providerId, symbol) !== null) return null
  if (/=[FX]$/.test(symbol)) return 'sunday'
  return /\.(SR|QA|KW|CA)$/.test(symbol) ? null : 'exchange'
}

// Weekend, New York time. Sunday from 17:00 the currencies and futures are back, and Monday has begun in Asia.
export function weekendNow(tSec: number): Record<WeekendRest, boolean> {
  const { wd, minutes } = localParts('us', tSec)
  const sunday = wd === 6 || (wd === 0 && minutes < 17 * 60)
  return { exchange: wd === 6 || wd === 0, sunday }
}
