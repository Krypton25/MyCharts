import { mean, median, stdDev } from './stats'
import type { Candle } from './types'

// Seasonality: past returns of a symbol grouped by calendar period. Pure functions, no I/O.
//
// Definitions (also written in the panel's ⓘ):
// - return of a period = its last close / the last close of the period before - 1 (price only, no dividends);
// - a daily bar carries its exchange date (midnight UTC of that date); intraday bars are moved to the exchange's clock;
// - a period cut short is shown but left out of every statistic: the first one of the history (no close before it, its
//   return starts at its first open), the current one, one that follows a hole in the data, one the history stops in;
// - volatility of a period = standard deviation of its daily returns × √(number of days): the size of a typical move
//   over the period, comparable with its return.

export const DAY = 86400
const HOUR = 3600

// --- Statistics ---

export interface Stats {
  n: number
  mean: number
  median: number
  sd: number | null // sample standard deviation; null under two values
  up: number // values above 0
  min: number
  max: number
  avgUp: number | null // mean of the values above 0
  avgDown: number | null // mean of the values below 0
}

export function statsOf(v: readonly number[]): Stats | null {
  if (v.length === 0) return null
  const ups = v.filter((x) => x > 0)
  const downs = v.filter((x) => x < 0)
  return {
    n: v.length,
    mean: mean(v),
    median: median(v),
    sd: stdDev(v),
    up: ups.length,
    min: v.reduce((a, x) => Math.min(a, x), Infinity),
    max: v.reduce((a, x) => Math.max(a, x), -Infinity),
    avgUp: ups.length > 0 ? mean(ups) : null,
    avgDown: downs.length > 0 ? mean(downs) : null
  }
}

export type Center = 'average' | 'median'
export const centerOf = (s: Stats, c: Center): number => (c === 'median' ? s.median : s.mean)

// --- Calendar ---

const dayOf = (timeSec: number): number => Math.floor(timeSec / DAY)
const dateOf = (day: number): Date => new Date(day * DAY * 1000)
const dayNumber = (y: number, m: number, d: number): number => Date.UTC(y, m, d) / 1000 / DAY
export const yearOfDay = (day: number): number => dateOf(day).getUTCFullYear()
// Monday = 0 … Sunday = 6
export const weekdayOf = (day: number): number => (((day + 3) % 7) + 7) % 7

export type PeriodKind = 'week' | 'month' | 'quarter' | 'year'
interface Slot {
  serial: number // consecutive periods have consecutive serials
  year: number
  index: number // week 1-53 (ISO), month 0-11, quarter 0-3, year 0
  end: number // first day after the period
}

function slotOf(day: number, kind: PeriodKind): Slot {
  if (kind === 'week') {
    // ISO week: Monday to Sunday, it belongs to the year of its Thursday
    const serial = Math.floor((day + 3) / 7)
    const thursday = serial * 7
    const year = yearOfDay(thursday)
    const index = Math.floor((thursday - dayNumber(year, 0, 1)) / 7) + 1
    return { serial, year, index, end: serial * 7 + 4 }
  }
  const d = dateOf(day)
  const year = d.getUTCFullYear()
  const months = kind === 'month' ? 1 : kind === 'quarter' ? 3 : 12
  const index = Math.floor(d.getUTCMonth() / months)
  return {
    serial: year * (12 / months) + index,
    year,
    index,
    end: dayNumber(year, (index + 1) * months, 1)
  }
}

// --- Daily history ---

export interface DailyData {
  bars: Candle[] // closes above 0 only
  weekends: boolean // trades on Saturdays and Sundays (coins)
  usable: boolean // false: a series that goes to 0 or below (spreads, rates): a percent return means nothing
}

// A currency or a future trades Monday to Friday, but one source dates its daily bars at midnight of the exchange and
// the summer ones land a day early (Sunday to Thursday). Such a week, a Sunday and no Friday, is moved one day later.
function realDays(bars: readonly Candle[]): Candle[] {
  const weekOf = (c: Candle): number => Math.floor((dayOf(c.time) + 4) / 7) // Sunday to Saturday
  const seen = new Map<number, Set<number>>()
  for (const c of bars) {
    const days = seen.get(weekOf(c)) ?? new Set<number>()
    seen.set(weekOf(c), days.add(weekdayOf(dayOf(c.time))))
  }
  return bars.map((c) => {
    const days = seen.get(weekOf(c))
    return days?.has(6) && !days.has(4) ? { ...c, time: c.time + DAY } : c
  })
}

// mondayToFriday: a market whose bars must be put back on their real days (realDays)
export function dailyData(candles: readonly Candle[], mondayToFriday = false): DailyData {
  const positive = candles.filter((c) => c.close > 0)
  const bars = mondayToFriday ? realDays(positive) : positive
  const saturdays = bars.filter((c) => weekdayOf(dayOf(c.time)) === 5).length
  return {
    bars,
    weekends: saturdays > bars.length * 0.05,
    usable: bars.length > 0 && bars.length >= candles.length * 0.99
  }
}

// Why a period is left out of the statistics
export type PartialReason = 'start' | 'current' | 'gap' | 'end'

export interface Period {
  year: number
  index: number
  from: number // time of its first and last bars (s)
  to: number
  base: number // price the return is measured from
  close: number
  high: number
  low: number
  ret: number
  vol: number | null // null under MIN_VOL_DAYS daily returns
  days: number // bars
  best: number | null // best and worst daily returns
  worst: number | null
  partial: PartialReason | null
}

const MIN_VOL_DAYS = 3
// The last period of a history that stopped (delisted, renamed): its last bar is further than this from its end
const END_SLACK: Record<PeriodKind, number> = { week: 5, month: 10, quarter: 10, year: 10 }

// The calendar periods of a daily history, oldest first. today: the exchange's current day number
export function periodsOf(bars: readonly Candle[], kind: PeriodKind, today: number): Period[] {
  const groups: { slot: Slot; first: number; last: number }[] = []
  bars.forEach((c, i) => {
    const slot = slotOf(dayOf(c.time), kind)
    const g = groups[groups.length - 1]
    if (g && g.slot.serial === slot.serial) g.last = i
    else groups.push({ slot, first: i, last: i })
  })
  return groups.map(({ slot, first, last }, k) => {
    const own = bars.slice(first, last + 1)
    const before = first > 0 ? bars[first - 1].close : null
    const base = before ?? (own[0].open > 0 ? own[0].open : own[0].close)
    const close = own[own.length - 1].close
    const daily = own.flatMap((c, i) => {
      const prev = i > 0 ? own[i - 1].close : before
      return prev === null ? [] : [c.close / prev - 1]
    })
    const sd = daily.length >= MIN_VOL_DAYS ? stdDev(daily) : null
    const lastDay = dayOf(own[own.length - 1].time)
    const partial: PartialReason | null =
      today < slot.end
        ? 'current'
        : k === 0
          ? 'start'
          : groups[k - 1].slot.serial !== slot.serial - 1
            ? 'gap'
            : k === groups.length - 1 && lastDay < slot.end - END_SLACK[kind]
              ? 'end'
              : null
    return {
      year: slot.year,
      index: slot.index,
      from: own[0].time,
      to: own[own.length - 1].time,
      base,
      close,
      high: own.reduce((a, c) => Math.max(a, c.high), -Infinity),
      low: own.reduce((a, c) => Math.min(a, c.low), Infinity),
      ret: close / base - 1,
      vol: sd === null ? null : sd * Math.sqrt(daily.length),
      days: own.length,
      best: daily.length > 0 ? Math.max(...daily) : null,
      worst: daily.length > 0 ? Math.min(...daily) : null,
      partial
    }
  })
}

// --- Year filter ---

export const YEAR_PRESETS = [
  'all',
  'last5',
  'last10',
  'last20',
  'election',
  'postElection',
  'midterm',
  'preElection',
  'custom'
] as const
export type YearPreset = (typeof YEAR_PRESETS)[number]

// US presidential cycle: 0 election year, 1 the year after, 2 midterm elections, 3 the year before the next election
export const usCycleOf = (year: number): number => ((year % 4) + 4) % 4
const LAST: { [k in YearPreset]?: number } = { last5: 5, last10: 10, last20: 20 }
const CYCLE: { [k in YearPreset]?: number } = {
  election: 0,
  postElection: 1,
  midterm: 2,
  preElection: 3
}

const YEARS_WORD = /^(\d{4})(?:[-–](\d{4}))?$/
const wordsOf = (text: string): string[] => text.split(/[\s,;]+/).filter((x) => x !== '')

// What is typed there and is not a year nor a range
export const unreadYears = (text: string): string[] =>
  wordsOf(text).filter((x) => !YEARS_WORD.test(x))

// "2014, 2018-2020" -> the years; null when nothing valid is typed
export function parseYears(text: string): Set<number> | null {
  const years = wordsOf(text).flatMap((x) => {
    const m = YEARS_WORD.exec(x)
    if (!m) return []
    const a = Number(m[1])
    const b = m[2] === undefined ? a : Number(m[2])
    return Array.from({ length: Math.min(200, Math.abs(b - a) + 1) }, (_, i) => Math.min(a, b) + i)
  })
  return years.length > 0 ? new Set(years) : null
}

// Which years count. The last N years include the current one. Custom with nothing valid typed: every year.
export function yearFilter(
  preset: YearPreset,
  custom: string,
  thisYear: number
): (year: number) => boolean {
  const last = LAST[preset]
  if (last !== undefined) return (y) => y > thisYear - last
  const cycle = CYCLE[preset]
  if (cycle !== undefined) return (y) => usCycleOf(y) === cycle
  const set = preset === 'custom' ? parseYears(custom) : null
  return set ? (y) => set.has(y) : () => true
}

// --- Groupings ---

export const GROUPINGS = [
  'hour',
  'daypart',
  'session',
  'weekday',
  'weekend',
  'monthday',
  'week',
  'month',
  'quarter',
  'uscycle'
] as const
export type Grouping = (typeof GROUPINGS)[number]
export const isIntradayGrouping = (g: Grouping): boolean => g === 'hour' || g === 'daypart'

// One past return: the bucket it falls in, its year (for the filter) and its date
export interface Obs {
  bucket: number
  year: number
  time: number
  ret: number
}

const MAX_DAY_GAP = 7 // a daily return across a longer hole is not a daily return
const obsAt = (bucket: number, day: number, ret: number): Obs => ({
  bucket,
  year: yearOfDay(day),
  time: day * DAY,
  ret
})

// Consecutive completed bars, close enough to each other
function dayPairs(
  bars: readonly Candle[],
  today: number
): { prev: Candle; c: Candle; day: number }[] {
  return bars.slice(1).flatMap((c, i) => {
    const prev = bars[i]
    const day = dayOf(c.time)
    return day < today && day - dayOf(prev.time) <= MAX_DAY_GAP ? [{ prev, c, day }] : []
  })
}

// Old daily bars often have no real open (0, or a copy of the close before): the first years where most opens are like
// that are skipped wherever an open is needed
function withRealOpens(bars: readonly Candle[]): readonly Candle[] {
  const fake = new Map<number, { n: number; bad: number }>()
  bars.forEach((c, i) => {
    const y = yearOfDay(dayOf(c.time))
    const f = fake.get(y) ?? { n: 0, bad: 0 }
    const bad = !(c.open > 0) || (i > 0 && c.open === bars[i - 1].close) || c.high === c.low
    fake.set(y, { n: f.n + 1, bad: f.bad + (bad ? 1 : 0) })
  })
  const firstGood = [...fake].find(([, f]) => f.bad < f.n / 2)?.[0]
  if (firstGood === undefined) return []
  return bars.filter((c) => yearOfDay(dayOf(c.time)) >= firstGood)
}

export const SESSION = { overnight: 0, regular: 1 } as const
// Night (close to next open) against the session (open to close), from the daily bars
function sessionObs(bars: readonly Candle[], today: number): Obs[] {
  return dayPairs(withRealOpens(bars), today)
    .filter(({ c }) => c.open > 0)
    .flatMap(({ prev, c, day }) => [
      obsAt(SESSION.overnight, day, c.open / prev.close - 1),
      obsAt(SESSION.regular, day, c.close / c.open - 1)
    ])
}

export const WEEKEND = { week: 0, weekend: 1 } as const
// Coins: Friday close -> Sunday close, against Sunday close -> Friday close.
// Others: Friday close -> next open (the weekend gap), against the first open of the week -> its last close.
function weekendObs({ bars, weekends }: DailyData, today: number): Obs[] {
  if (weekends) {
    const closes = new Map(bars.map((c) => [dayOf(c.time), c.close]))
    const move = (bucket: number, from: number, to: number): Obs[] => {
      const a = closes.get(from)
      const b = closes.get(to)
      return a !== undefined && b !== undefined && to < today ? [obsAt(bucket, to, b / a - 1)] : []
    }
    return bars.flatMap((c) => {
      const day = dayOf(c.time)
      const wd = weekdayOf(day)
      return wd === 4
        ? move(WEEKEND.week, day - 5, day)
        : wd === 6
          ? move(WEEKEND.weekend, day - 2, day)
          : []
    })
  }
  const real = withRealOpens(bars).filter((c) => c.open > 0)
  const weekOf = (c: Candle): number => Math.floor((dayOf(c.time) + 3) / 7)
  const starts = real.flatMap((c, i) => (i > 0 && weekOf(c) !== weekOf(real[i - 1]) ? [i] : []))
  return starts.flatMap((i, k) => {
    const c = real[i]
    const prev = real[i - 1]
    const day = dayOf(c.time)
    const endIndex = (starts[k + 1] ?? real.length) - 1
    const end = real[endIndex]
    const over = today >= weekOf(c) * 7 + 4
    return [
      ...(day - dayOf(prev.time) <= MAX_DAY_GAP
        ? [obsAt(WEEKEND.weekend, day, c.open / prev.close - 1)]
        : []),
      ...(over ? [obsAt(WEEKEND.week, dayOf(end.time), end.close / c.open - 1)] : [])
    ]
  })
}

const periodObs = (
  bars: readonly Candle[],
  kind: PeriodKind,
  today: number,
  bucket: (p: Period) => number
): Obs[] =>
  periodsOf(bars, kind, today)
    .filter((p) => p.partial === null)
    .map((p) => ({ bucket: bucket(p), year: p.year, time: p.from, ret: p.ret }))

// Every completed return of a daily history, for the groupings that need daily bars
export function dailyObs(data: DailyData, grouping: Grouping, today: number): Obs[] {
  const { bars } = data
  switch (grouping) {
    case 'session':
      return sessionObs(bars, today)
    case 'weekday':
      return dayPairs(bars, today).map(({ prev, c, day }) =>
        obsAt(weekdayOf(day), day, c.close / prev.close - 1)
      )
    case 'monthday':
      return dayPairs(bars, today).map(({ prev, c, day }) =>
        obsAt(dateOf(day).getUTCDate(), day, c.close / prev.close - 1)
      )
    case 'weekend':
      return weekendObs(data, today)
    case 'week':
    case 'month':
    case 'quarter':
      return periodObs(bars, grouping, today, (p) => p.index)
    case 'uscycle':
      return periodObs(bars, 'year', today, (p) => usCycleOf(p.year))
    default:
      return []
  }
}

// --- Intraday ---

// Parts of the day. A market with a session (stocks): overnight, morning (bars that start before noon), afternoon.
// A market open around the clock: night 0-6, morning 6-12, afternoon 12-18, evening 18-24, exchange time.
export const DAYPART = { overnight: 0, night: 1, morning: 2, afternoon: 3, evening: 4 } as const
const MAX_BAR_GAP = 3 * HOUR // past this, a bar starts from its own open (a closed market, not a missing bar)
const SESSION_HOURS = 14 // at most this many different hours of the day: a market with a session

export interface IntradayData {
  bars: Candle[]
  offsetOf: (timeSec: number) => number // exchange clock - UTC (s)
  session: boolean
}

export function intradayData(
  candles: readonly Candle[],
  offsetOf: (timeSec: number) => number
): IntradayData {
  const bars = candles.filter((c) => c.close > 0 && c.open > 0)
  const hours = new Map<number, number>()
  for (const c of bars) {
    const h = Math.floor((c.time + offsetOf(c.time)) / HOUR) % 24
    hours.set(h, (hours.get(h) ?? 0) + 1)
  }
  const top = Math.max(0, ...hours.values())
  const usual = [...hours.values()].filter((n) => n > top * 0.2).length
  return { bars, offsetOf, session: usual <= SESSION_HOURS }
}

// The returns of 1h bars by hour (bucket = minutes since midnight, by half-hours: 9:30 -> 570) or part of the day
export function intradayObs(
  { bars, offsetOf, session }: IntradayData,
  grouping: 'hour' | 'daypart',
  now: number
): Obs[] {
  const local = (t: number): number => t + offsetOf(t)
  const baseOf = (i: number): number =>
    i > 0 && bars[i].time - bars[i - 1].time <= MAX_BAR_GAP ? bars[i - 1].close : bars[i].open
  if (grouping === 'hour')
    return bars.flatMap((c, i) => {
      const at = local(c.time)
      if (c.time + HOUR > now) return []
      const bucket = Math.floor((((at % DAY) + DAY) % DAY) / 1800) * 30
      return [{ ...obsAt(bucket, dayOf(at), c.close / baseOf(i) - 1), time: c.time }]
    })
  const partOf = (at: number): number => {
    const h = Math.floor((((at % DAY) + DAY) % DAY) / HOUR)
    if (session) return h < 12 ? DAYPART.morning : DAYPART.afternoon
    return h < 6
      ? DAYPART.night
      : h < 12
        ? DAYPART.morning
        : h < 18
          ? DAYPART.afternoon
          : DAYPART.evening
  }
  const blocks: { day: number; part: number; first: number; last: number }[] = []
  bars.forEach((c, i) => {
    const at = local(c.time)
    const day = dayOf(at)
    const part = partOf(at)
    const b = blocks[blocks.length - 1]
    if (b && b.day === day && b.part === part) b.last = i
    else blocks.push({ day, part, first: i, last: i })
  })
  const nowAt = local(now)
  const running = (b: { day: number; part: number }): boolean =>
    b.day === dayOf(nowAt) && b.part === partOf(nowAt)
  // the first block may miss its beginning
  return blocks.slice(1).flatMap((b, k) => {
    const prev = blocks[k]
    const c = bars[b.first]
    const night =
      session && prev.day !== b.day && b.day - prev.day <= MAX_DAY_GAP
        ? [obsAt(DAYPART.overnight, b.day, c.open / bars[prev.last].close - 1)]
        : []
    return running(b)
      ? night
      : [...night, obsAt(b.part, b.day, bars[b.last].close / baseOf(b.first) - 1)]
  })
}

// --- Grouping the returns ---

export interface Bucket {
  bucket: number
  stats: Stats
}

// The statistics of each bucket over the years kept, in bucket order
export function bucketsOf(obs: readonly Obs[], keep: (year: number) => boolean): Bucket[] {
  const by = new Map<number, number[]>()
  for (const o of obs) {
    if (!keep(o.year)) continue
    const list = by.get(o.bucket)
    if (list) list.push(o.ret)
    else by.set(o.bucket, [o.ret])
  }
  return [...by]
    .sort((a, b) => a[0] - b[0])
    .flatMap(([bucket, v]) => {
      const stats = statsOf(v)
      return stats ? [{ bucket, stats }] : []
    })
}

// --- Tables ---

export interface YearRow {
  year: number
  cells: (Period | null)[]
}

// One row per year kept, one cell per period of the year
export function yearTable(
  periods: readonly Period[],
  columns: number,
  keep: (year: number) => boolean
): YearRow[] {
  const by = new Map<number, (Period | null)[]>()
  for (const p of periods) {
    if (!keep(p.year)) continue
    const cells = by.get(p.year) ?? Array<Period | null>(columns).fill(null)
    cells[p.index] = p
    by.set(p.year, cells)
  }
  return [...by].map(([year, cells]) => ({ year, cells }))
}

export type Measure = 'returns' | 'volatility'
export const measureOf = (p: Period, m: Measure): number | null =>
  m === 'volatility' ? p.vol : p.ret

// Statistics of one column of a table: complete periods only
export const columnStats = (
  rows: readonly YearRow[],
  column: number,
  measure: Measure
): Stats | null =>
  statsOf(
    rows.flatMap((r) => {
      const p = r.cells[column]
      const v = p && p.partial === null ? measureOf(p, measure) : null
      return v === null ? [] : [v]
    })
  )
