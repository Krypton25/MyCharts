import { app } from 'electron'
import { existsSync, readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { gunzipSync } from 'zlib'
import type { IexHistory, IexStatus } from '../../shared/iex'
import type { Candle, SymbolMatch, Timeframe } from '../../shared/types'
import { periodStart } from '../../shared/timeframes'
import { errorText } from '../../shared/values'
import { getAppSettings, setAppSettings } from '../appSettings'
import { DAILY_BASED, fromDaily } from './aggregate'
import { DATA_BASE as BASE, HISTORY_BASE as HISTORY, keepFile, robotText } from './dataRepo'
import { MINUTE_BASED, minutesIn, minutesOf } from './iexMinutes'
import { listSearch } from './listSearch'
import type { CandleBatch, DataProvider, GetCandlesOptions } from './types'
import { getBytes, getJson, rankByQuery, UnknownSymbolError } from './util'

// US stocks and funds without a key: candles of the trades made on the IEX exchange, a few percent of the market. The
// exchange publishes gigabytes a day; a robot (tools/iex-robot) keeps two small files a day, downloaded here once: the
// daily candle of every stock, and the 5-minute bars of the most traded ones (iexMinutes.ts), which start later.
// A chart brings the last months, then the older ones when it is moved back; the user may also ask for every day at
// once (Settings > Market data). The prices before a split are brought to
// those after it, with the list each repository keeps.

const LIST_MS = 3600_000
const PARALLEL = 6
const IN_MEMORY = 100 // days kept open, about 1 MB each; the others are read again from the disk
const PAGE_SEC = 120 * 86_400 // about 80 sessions, 10 MB
const MINUTE_PAGE = 20 // sessions of an intraday page, 0.45 MB each: 9 MB

type Bar = [open: number, high: number, low: number, close: number, volume: number]
interface Day {
  time: number // seconds, midnight UTC of the session
  bars: Record<string, Bar>
}
type Listed = [date: string, bytes: number]
type Split = [time: number, ratio: number] // 2: one share became two
type Company = [symbol: string, name: string, exchange: string] // largest first

const loaded = new Map<string, Day>()
interface Index {
  days: Listed[]
  minutes: Listed[]
  robot: Set<string>
  splits: Map<string, Split[]>
  at: number
}
let index: Index | null = null
let asking: Promise<Listed[]> | null = null
let job: Promise<void> | null = null // every day at once
let jobError: string | undefined

const timeOf = (date: string): number => Date.parse(date) / 1000
const folder = (): string => join(app.getPath('userData'), 'iex')
const fileOf = (date: string): string => join(folder(), `${date}.json.gz`)
const parseDay = (date: string, zipped: Buffer): Day => {
  const day = JSON.parse(gunzipSync(zipped).toString('utf8')) as { bars?: Record<string, Bar> }
  if (!day.bars) throw new Error(`The file of ${date} is not readable`)
  return { time: timeOf(date), bars: day.bars }
}

async function fetchDay(date: string): Promise<Buffer> {
  const zipped = await getBytes(
    `${index?.robot.has(date) === false ? HISTORY : BASE}/days/${date}.json.gz`
  )
  parseDay(date, zipped)
  return keepFile(fileOf(date), zipped)
}
const readMinutes = async (date: string, ticker: string): Promise<Candle[]> =>
  minutesOf(await robotText(`minutes/${date}.json.gz`), ticker, timeOf(date))
async function readDay(date: string): Promise<Day> {
  const known = loaded.get(date)
  if (known) return known
  const path = fileOf(date)
  const day = parseDay(date, existsSync(path) ? readFileSync(path) : await fetchDay(date))
  loaded.set(date, day)
  if (loaded.size > IN_MEMORY) loaded.delete([...loaded.keys()][0])
  return day
}
async function inGroups<T>(dates: string[], one: (date: string) => Promise<T>): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < dates.length; i += PARALLEL)
    out.push(...(await Promise.all(dates.slice(i, i + PARALLEL).map(one))))
  return out
}

const listDays = async (base: string): Promise<Pick<Index, 'days' | 'minutes'>> => {
  const raw = (await getJson(`${base}/index.json`)) as Partial<Index> | null
  const clean = (list: Listed[] = []): Listed[] =>
    list.filter(([date, bytes]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(bytes))
  return { days: clean(raw?.days), minutes: clean(raw?.minutes) }
}
// A list that is missing leaves the prices as they were traded
const listSplits = async (base: string): Promise<[string, [string, number][]][]> => {
  const raw = (await getJson(`${base}/splits.json`).catch(() => null)) as {
    splits?: Record<string, [string, number][]>
  } | null
  return Object.entries(raw?.splits ?? {})
}
// Both repositories may hold the same split: the days they share
const mergeSplits = (lists: [string, [string, number][]][][]): Map<string, Split[]> => {
  const bySymbol = new Map<string, Map<number, number>>()
  for (const [symbol, splits] of lists.flat()) {
    const known = bySymbol.get(symbol) ?? new Map<number, number>()
    for (const [date, ratio] of splits) if (ratio > 0) known.set(timeOf(date), ratio)
    bySymbol.set(symbol, known)
  }
  return new Map([...bySymbol].map(([symbol, splits]) => [symbol, [...splits]]))
}
// For the figures per share of the filings (main/market)
export const splitsOf = async (symbol: string): Promise<{ time: number; ratio: number }[]> => {
  await published()
  const splits = index?.splits.get(symbol.toUpperCase()) ?? []
  return splits.map(([time, ratio]) => ({ time, ratio }))
}
const adjusted = (c: Candle, splits: Split[]): Candle => {
  const ratio = splits.reduce((r, [time, x]) => (c.time < time ? r * x : r), 1)
  return ratio === 1
    ? c
    : {
        time: c.time,
        open: c.open / ratio,
        high: c.high / ratio,
        low: c.low / ratio,
        close: c.close / ratio,
        volume: c.volume * ratio
      }
}
// The days published, oldest first
async function readIndex(): Promise<Listed[]> {
  const [robot, past, ...splits] = await Promise.all([
    listDays(BASE),
    HISTORY
      ? listDays(HISTORY).then(
          (x) => x.days,
          () => []
        )
      : [],
    HISTORY ? listSplits(HISTORY) : [],
    listSplits(BASE)
  ])
  const byRobot = new Set(robot.days.map(([date]) => date))
  const days = [...past.filter(([date]) => !byRobot.has(date)), ...robot.days].sort(([a], [b]) =>
    a < b ? -1 : 1
  )
  if (days.length === 0) throw new Error('No day of US stocks is published yet')
  index = {
    days,
    minutes: robot.minutes,
    robot: byRobot,
    splits: mergeSplits(splits),
    at: Date.now()
  }
  if (getAppSettings().iexHistory === 'all') startJob(days)
  return days
}
const published = async (): Promise<Listed[]> =>
  index && Date.now() - index.at < LIST_MS
    ? index.days
    : (asking ??= readIndex().finally(() => (asking = null)))

const storedDates = (): Set<string> =>
  new Set(
    existsSync(folder())
      ? readdirSync(folder()).flatMap((f) => /^([\d-]{10})\.json\.gz$/.exec(f)?.[1] ?? [])
      : []
  )

// Every day that is missing, latest first; back to "on demand", it stops
function startJob(days: Listed[]): void {
  if (job) return
  jobError = undefined
  const have = storedDates()
  const missing = days.flatMap(([date]) => (have.has(date) ? [] : [date])).reverse()
  job = inGroups(missing, async (date) => {
    if (getAppSettings().iexHistory === 'all') await fetchDay(date)
  })
    .then(() => undefined)
    .catch((e: unknown) => void (jobError = errorText(e)))
    .finally(() => (job = null))
}

export async function iexStatus(): Promise<IexStatus> {
  let error: string | undefined
  const days = await published().catch((e: unknown) => {
    error = errorText(e)
    return index?.days ?? []
  })
  const have = storedDates()
  const bytes = (kept: boolean): number =>
    days.reduce((sum, [date, size]) => sum + (have.has(date) === kept ? size : 0), 0)
  return {
    history: getAppSettings().iexHistory,
    days: days.length,
    stored: days.filter(([date]) => have.has(date)).length,
    storedBytes: bytes(true),
    leftBytes: bytes(false),
    running: job !== null,
    error: error ?? jobError
  }
}
export async function setIexHistory(history: IexHistory): Promise<IexStatus> {
  setAppSettings({ iexHistory: history })
  if (history === 'all') startJob(await published().catch(() => []))
  return iexStatus()
}

// The last sessions, oldest first: the bar of any ticker in each (the heatmap reads hundreds of them at once)
export async function lastSessions(count: number): Promise<((symbol: string) => Candle | null)[]> {
  const dates = (await published()).slice(-count).map(([date]) => date)
  return (await inGroups(dates, readDay)).map(({ time, bars }) => (symbol) => {
    if (!Object.hasOwn(bars, symbol)) return null
    const [open, high, low, close, volume] = bars[symbol]
    return adjusted({ time, open, high, low, close, volume }, index?.splits.get(symbol) ?? [])
  })
}

// Every ticker of the last session, the companies first
export async function iexCompanies(): Promise<SymbolMatch[]> {
  const [last] = (await published()).slice(-1)
  const [day, companies] = await Promise.all([
    readDay(last[0]),
    getJson(`${BASE}/companies.json`).catch(() => []) as Promise<Company[]>
  ])
  const traded = new Set(Object.keys(day.bars))
  const named = companies.filter(([symbol]) => traded.delete(symbol))
  return [
    ...named.map(([symbol, name, exchange]) => ({ symbol, name, exchange, type: 'Equity' })),
    ...[...traded].map((symbol) => ({ symbol, exchange: 'US' }))
  ]
}

async function intraday(
  ticker: string,
  timeframe: Timeframe,
  { since, before, extendedHours = false }: GetCandlesOptions
): Promise<CandleBatch> {
  await published()
  const dates = (index?.minutes ?? []).map(([date]) => date)
  if (dates.length === 0) throw new Error('No intraday bar of US stocks is published yet: see 1D')
  // a session is inside one UTC day
  const known = dates.filter((d) => before === undefined || timeOf(d) < before)
  const page =
    since === undefined
      ? known.slice(-MINUTE_PAGE)
      : known.filter((d) => timeOf(d) + 86_400 > since)
  const splits = index?.splits.get(ticker) ?? []
  const candles = (await inGroups(page, (date) => readMinutes(date, ticker)))
    .flatMap((day) => minutesIn(day, timeframe, extendedHours))
    .filter((c) => (since === undefined || c.time >= since) && c.time < (before ?? Infinity))
    .map((c) => adjusted(c, splits))
  if (candles.length === 0 && since === undefined && before === undefined)
    throw new Error(
      `${ticker} is not among the most traded stocks, the only ones with intraday bars: see 1D`
    )
  return { candles, hasMore: since === undefined && page.length < known.length }
}

export const iex: DataProvider = {
  id: 'iex',
  name: 'IEX (US stocks)',
  timeframes: [...MINUTE_BASED, ...DAILY_BASED],
  ...listSearch({
    download: iexCompanies,
    clean: (q) => q.replace('-', '.'),
    // the ticker first, then the companies by name, largest first
    rank: (items, q) => {
      const byTicker = rankByQuery(items, q, (m) => m.symbol)
      const seen = new Set(byTicker)
      const text = q.toLowerCase()
      return [
        ...byTicker,
        ...items.filter((m) => !seen.has(m) && m.name?.toLowerCase().includes(text))
      ]
    }
  }),

  async getCandles(symbol: string, timeframe: Timeframe, options = {}) {
    const ticker = symbol.toUpperCase()
    if (MINUTE_BASED.includes(timeframe)) return intraday(ticker, timeframe, options)
    const { since, before } = options
    const days = (await published()).filter(([d]) => before === undefined || timeOf(d) < before)
    // whole weeks and months: a page never cuts one in two
    const edge = (before ?? Date.now() / 1000) - PAGE_SEC
    const from = Math.min(
      since ?? Infinity,
      timeframe === '1w'
        ? periodStart(edge, 'week')
        : timeframe === '1M'
          ? periodStart(edge, 'month')
          : edge
    )
    const page = days.flatMap(([date]) => (timeOf(date) >= from ? [date] : []))
    const splits = index?.splits.get(ticker) ?? []
    const candles = (await inGroups(page, readDay)).flatMap(({ time, bars }): Candle[] => {
      const b = Object.hasOwn(bars, ticker) ? bars[ticker] : undefined
      if (!b) return []
      const [open, high, low, close, volume] = b
      return [adjusted({ time, open, high, low, close, volume }, splits)]
    })
    if (candles.length === 0 && before === undefined)
      throw new UnknownSymbolError(`IEX has no recent trade of ${ticker}`)
    return {
      candles: fromDaily(candles, timeframe).filter((c) => since === undefined || c.time >= since),
      hasMore: since === undefined && candles.length > 0 && page.length < days.length
    }
  }
}
