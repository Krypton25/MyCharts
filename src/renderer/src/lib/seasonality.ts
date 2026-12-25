import { EDITION } from '../../../shared/edition'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePref } from './usePref'
import { useVisibleInterval } from './visibility'
import {
  DAY,
  dailyData,
  GROUPINGS,
  YEAR_PRESETS,
  type Center,
  type DailyData,
  type Grouping,
  type Measure,
  type YearPreset
} from '../../../shared/seasonality'
import { exchangeZone, zoneOffset } from '../../../shared/zones'
import type { Candle, Timeframe } from '../../../shared/types'
import { errorText } from '../../../shared/values'

// Seasonality tab: its preferences, the history it reads, the way it writes figures

export interface Ticker {
  providerId: string
  symbol: string
}
export interface SeasonPrefs {
  years: YearPreset
  custom: string // years typed for the 'custom' preset
  center: Center
  measure: Measure // what the monthly table shows
  grouping: Grouping
  compare: Ticker[] // the comparison, without the symbol of the chart
}

const DEFAULT_COMPARE: Ticker[] = EDITION.seasonCompare.map(({ providerId, symbol }) => ({
  providerId,
  symbol
}))
const MAX_COMPARE = 30

const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
  list.find((x) => x === v) ?? fallback

export const sameTicker = (a: Ticker, b: Ticker): boolean =>
  a.providerId === b.providerId && a.symbol.toUpperCase() === b.symbol.toUpperCase()

function sanitize(raw: unknown): SeasonPrefs {
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const compare = Array.isArray(o.compare)
    ? o.compare
        .filter(
          (x): x is Ticker =>
            typeof x === 'object' &&
            x !== null &&
            typeof (x as Ticker).providerId === 'string' &&
            typeof (x as Ticker).symbol === 'string'
        )
        .map(({ providerId, symbol }) => ({ providerId, symbol }))
        .filter((x, i, all) => all.findIndex((y) => sameTicker(x, y)) === i)
        .slice(0, MAX_COMPARE)
    : DEFAULT_COMPARE
  return {
    years: oneOf(YEAR_PRESETS, o.years, 'all'),
    custom: typeof o.custom === 'string' ? o.custom.slice(0, 200) : '',
    center: oneOf(['average', 'median'] as const, o.center, 'average'),
    measure: oneOf(['returns', 'volatility'] as const, o.measure, 'returns'),
    grouping: oneOf(GROUPINGS, o.grouping, 'weekday'),
    compare
  }
}

export function useSeasonPrefs(): [SeasonPrefs, (patch: Partial<SeasonPrefs>) => void] {
  const [raw, setRaw] = usePref<unknown>('seasonality', null)
  const prefs = useMemo(() => sanitize(raw), [raw])
  const update = useCallback(
    (patch: Partial<SeasonPrefs>) => setRaw({ ...prefs, ...patch }),
    [prefs, setRaw]
  )
  return [prefs, update]
}

// --- History ---

export interface History {
  candles: Candle[]
  at: number // when it was read (s): what tells a finished period from the current one
}

const FRESH_MS = 10 * 60_000
const PAGE_LIMIT = 200
// Daily: everything the source has. 1h: about three years of a market open around the clock (stocks: 2 years, the
// source's own limit)
const MAX_BARS: { [k in Timeframe]?: number } = { '1d': 50_000, '1h': 26_000 }
const kept = new Map<string, { started: number; history: Promise<History> }>()

async function readHistory({ providerId, symbol }: Ticker, timeframe: Timeframe): Promise<History> {
  const max = MAX_BARS[timeframe] ?? 5000
  const res = await window.api.getCandles({ providerId, symbol, timeframe })
  if (!res.ok) throw new Error(res.error)
  let candles = res.candles
  let more = res.hasMore
  for (let i = 0; i < PAGE_LIMIT && more && candles.length > 0 && candles.length < max; i++) {
    const before = candles[0].time
    const older = await window.api.getCandles({ providerId, symbol, timeframe, before })
    // half a history would give wrong figures without saying so
    if (!older.ok) throw new Error(older.error)
    const head = older.candles.filter((c) => c.time < before)
    if (head.length === 0) break
    candles = [...head, ...candles]
    more = older.hasMore
  }
  return { candles: candles.slice(-max), at: Math.floor(Date.now() / 1000) }
}

function historyOf(ticker: Ticker, timeframe: Timeframe, key: string): Promise<History> {
  const hit = kept.get(key)
  if (hit && Date.now() - hit.started < FRESH_MS) return hit.history
  const history = readHistory(ticker, timeframe)
  for (const [k, h] of kept) if (Date.now() - h.started > FRESH_MS) kept.delete(k) // megabytes each
  kept.set(key, { started: Date.now(), history })
  history.catch(() => kept.delete(key)) // asked again next time
  return history
}

// The whole history of a ticker, shared by the sections of the tab and read again every ten minutes while it shows
export function useHistory(
  { providerId, symbol }: Ticker,
  timeframe: Timeframe,
  on = true
): { history: History | null; error: string | null; retry: () => void } {
  const key = `${providerId}|${symbol}|${timeframe}`
  const [state, setState] = useState<{
    key: string
    history: History | null
    error: string | null
  }>({ key: '', history: null, error: null })
  const [turn, setTurn] = useState(0)
  const retry = useCallback(() => setTurn((n) => n + 1), [])
  useVisibleInterval(retry, FRESH_MS)
  useEffect(() => {
    if (!on) return
    let gone = false
    historyOf({ providerId, symbol }, timeframe, key).then(
      (history) => {
        if (!gone) setState({ key, history, error: null })
      },
      (e: unknown) => {
        if (gone) return
        const error = errorText(e)
        setState((s) => ({ key, history: s.key === key ? s.history : null, error }))
      }
    )
    return () => {
      gone = true
    }
  }, [key, providerId, symbol, timeframe, on, turn])
  const mine = on && state.key === key
  return { history: mine ? state.history : null, error: mine ? state.error : null, retry }
}

// Currencies and futures of Equities: open around the clock, Monday to Friday
export const isFxOrFuture = ({ providerId, symbol }: Ticker): boolean =>
  providerId === 'equities' && /=[XF]$/i.test(symbol)

export const dailyOf = (ticker: Ticker, history: History): DailyData =>
  dailyData(history.candles, isFxOrFuture(ticker))

// The day number at the exchange when the history was read
export function todayOf({ providerId, symbol }: Ticker, at: number): number {
  return Math.floor((at + zoneOffset(exchangeZone(providerId, symbol), 0)(at)) / DAY)
}

// --- Writing ---

export const FEW = 10 // under this many past periods the count is shown in orange

const names = (
  n: number,
  options: Intl.DateTimeFormatOptions,
  date: (i: number) => Date
): string[] => {
  const f = new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' })
  return Array.from({ length: n }, (_, i) => f.format(date(i)))
}
const monthDate = (i: number): Date => new Date(Date.UTC(2024, i, 1))
export const MONTHS = names(12, { month: 'short' }, monthDate)
export const MONTHS_LONG = names(12, { month: 'long' }, monthDate)
export const WEEKDAYS = names(7, { weekday: 'short' }, (i) => new Date(Date.UTC(2024, 0, 1 + i))) // from Monday

// A fraction in percent, without the unit: 0.0934 -> "+9.3", 3.51 -> "+351", 0.0004 -> "+0.04"
// short: one decimal at most (narrow cells)
export function pctText(x: number, sign = true, short = false): string {
  const v = x * 100
  const a = Math.abs(v)
  const text =
    a >= 10_000
      ? `${(v / 1000).toFixed(0)}k`
      : v.toFixed(a >= 9.95 ? 0 : short || a >= 0.995 ? 1 : 2)
  if (Number(text) === 0) return '0'
  return (sign && v > 0 ? '+' : '') + text
}
export const pct = (x: number | null, sign = true): string =>
  x === null ? '-' : `${pctText(x, sign)}%`
export const toneOf = (x: number | null): string =>
  x === null || x === 0 ? '' : x > 0 ? 'sea-up' : 'sea-down'
