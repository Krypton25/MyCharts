import { t } from '../i18n'
// Market overview data: tiles read from the local copy first, then refreshed a few at a time; kept for the session
import { useCallback, useEffect, useReducer, useRef } from 'react'
import type { Candle } from '../../../shared/types'
import { coinBaseOf, STABLES } from '../../../shared/cryptoSymbol'
import { tradingDayOf } from '../../../shared/zones'
import { OVERVIEW_TABS, type OverviewTile } from '../../../shared/marketOverview'
import { isOnline, useOnline } from './online'
import { useVisibleInterval } from './visibility'

const REFRESH_MS = 120_000
const CACHE_ONLY = 1e9 // a max age no copy reaches: the local copy as it is (the source only when there is none)
const PARALLEL = 4
const INTRADAY_DAYS = 4 // a weekend and a holiday still leave the last session
const INTRADAY_LIMIT = 1500
const DAILY_ONLY = new Set(['iex', 'ecb']) // no bar shorter than a day: three months take the place of the session

export interface TileData {
  day: Candle[] // the last session (or the last 24 h for markets that never close)
  month: Candle[] // daily bars of the last 30 days
  quarter?: Candle[] // of the last three months, when the source has no session to draw
  last: number
  change: number | null
  changePct: number | null
  at: number | null // when the source gave the last session; null = the local copy
}

// Last session: walk back from the latest bar while bars follow each other (a gap of 3 h ends a session), 24 h at most
function lastSession(c: Candle[]): Candle[] {
  if (c.length === 0) return []
  const end = c[c.length - 1].time
  let i = c.length - 1
  while (i > 0 && c[i].time - c[i - 1].time < 3 * 3600 && end - c[i - 1].time < 24 * 3600) i--
  return c.slice(i)
}

async function loadTile(tile: OverviewTile, fresh: boolean): Promise<TileData | null> {
  const providerId = tile.providerId ?? 'equities'
  const dailyOnly = DAILY_ONLY.has(providerId)
  const [daily, intra] = await Promise.all([
    window.api.getCandles({
      providerId,
      symbol: tile.symbol,
      timeframe: '1d',
      maxAgeSec: fresh ? 600 : CACHE_ONLY
    }),
    // the last session only: a few days of 5-minute bars straight from the source (60 days of them, 14,000 bars per
    // tile, made the last tiles of a tab time out while the database was being built)
    fresh && !dailyOnly
      ? window.api.getLiveCandles({
          providerId,
          symbol: tile.symbol,
          timeframe: '5m',
          since: Math.floor(Date.now() / 1000) - INTRADAY_DAYS * 86400,
          limit: INTRADAY_LIMIT
        })
      : null
  ])
  const d = daily.ok ? daily.candles : []
  const day = intra?.ok ? lastSession(intra.candles) : []
  if (d.length === 0 && day.length === 0) return null
  const last = day.length > 0 ? day[day.length - 1].close : d[d.length - 1].close
  // A coin, which never closes, compares with 24 h ago; the others, futures and currencies included, with the daily bar
  // of the day before (daily bars are stamped at midnight UTC of their date)
  const roundTheClock = coinBaseOf(providerId, tile.symbol) !== null && day.length > 1
  const dayOf = tradingDayOf(providerId, tile.symbol)
  const today = day.length > 0 ? dayOf(day[day.length - 1].time) : d[d.length - 1].time / 86_400
  const before = d.filter((c) => Math.floor(c.time / 86_400) < today)
  const prev = roundTheClock
    ? day[0].open
    : before.length > 0
      ? before[before.length - 1].close
      : null
  const change = prev !== null ? last - prev : null
  return {
    day,
    month: d.slice(-30),
    ...(dailyOnly ? { quarter: d.slice(-63) } : {}),
    last,
    change,
    changePct: prev ? (change! / prev) * 100 : null,
    at:
      day.length > 0 || (fresh && dailyOnly && daily.ok && daily.oldAt === undefined)
        ? Date.now()
        : null
  }
}

// Kept for the whole session: the pane opens again at once with what it showed, then brings it up to date
// (null: no source answers for it)
const memo = new Map<string, TileData | null>()
export const tileKey = (x: OverviewTile): string => `${x.providerId ?? 'equities'}|${x.symbol}`

// Runs the jobs a few at a time; stops when asked
async function pool<T>(
  items: T[],
  job: (item: T) => Promise<void>,
  stopped: () => boolean
): Promise<void> {
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length && !stopped()) await job(items[next++])
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker))
}

async function refreshTiles(
  tiles: OverviewTile[],
  fresh: boolean,
  stopped: () => boolean,
  onTile: (key: string, settled: boolean) => void // settled: not tried again
): Promise<void> {
  const failed: OverviewTile[] = []
  const job =
    (retry: boolean) =>
    async (tile: OverviewTile): Promise<void> => {
      if (fresh && !isOnline()) return
      const res = await loadTile(tile, fresh).catch(() => null)
      const key = tileKey(tile)
      const missed = fresh && !res?.at
      if (missed && !retry) failed.push(tile) // tried once more after the others (a busy source)
      // a failed refresh keeps what was shown
      if (!((missed || res === null) && memo.get(key)) && (res !== null || fresh))
        memo.set(key, res)
      onTile(key, !missed || retry)
    }
  await pool(tiles, job(false), stopped)
  if (failed.length > 0 && !stopped()) await pool(failed, job(true), stopped)
}

// The tiles on screen: what is known at once, the local copy for the others, then the sources; again every 2 minutes
export function useTiles(tiles: OverviewTile[]): ReadonlyMap<string, TileData | null> {
  const online = useOnline()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const tilesRef = useRef(tiles)
  tilesRef.current = tiles
  const turn = useRef(0) // a newer run stops the one before
  const listKey = tiles.map(tileKey).join(',')
  const refresh = useCallback(async (): Promise<void> => {
    const mine = ++turn.current
    const stopped = (): boolean => mine !== turn.current
    const list = tilesRef.current
    await refreshTiles(
      list.filter((x) => !memo.has(tileKey(x))),
      false,
      stopped,
      redraw
    )
    const due = list.filter((x) => Date.now() - (memo.get(tileKey(x))?.at ?? 0) > REFRESH_MS / 2)
    if (online && !stopped()) await refreshTiles(due, true, stopped, redraw)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- other tiles: run again
  }, [listKey, online])
  useVisibleInterval(refresh, REFRESH_MS)
  useEffect(
    () => () => {
      turn.current++
    },
    []
  )
  return memo
}

// Launch build (PrebuildBanner): every tab of the pane, so it opens full
export async function prefetchOverview(
  opts: {
    onProgress?: (p: { n: number; total: number; source: string }) => void
    stopped?: () => boolean
  } = {}
): Promise<void> {
  const stopped = opts.stopped ?? ((): boolean => false)
  const crypto = await cryptoTiles()
  const tiles = OVERVIEW_TABS.flatMap((x) =>
    x.id === 'crypto' && crypto.ok ? crypto.value : x.tiles
  )
  let n = 0
  await refreshTiles(tiles, true, stopped, (key, settled) => {
    if (settled) n++ // a tile that is tried again counts once
    opts.onProgress?.({ n, total: tiles.length, source: key.slice(key.indexOf('|') + 1) })
  })
}

// The crypto tab: top 8 by market cap without stablecoins (through the market snapshot), else Bitcoin only
export async function cryptoTiles(): Promise<
  { ok: true; value: OverviewTile[] } | { ok: false; error: string }
> {
  const snap = await window.api.onchain.market(false).catch(() => null)
  const top = (snap?.top ?? []).filter((c) => !STABLES.has(c.symbol.toUpperCase())).slice(0, 8)
  if (top.length === 0) return { ok: false, error: snap?.errors.join(', ') ?? '' }
  const value = top.map((c) => ({
    symbol: `${c.symbol.toUpperCase()}USDT`,
    providerId: 'binance',
    name: c.name,
    about: t('ocCoinRank').replace('{name}', c.name).replace('{symbol}', c.symbol.toUpperCase())
  }))
  return { ok: true, value }
}
