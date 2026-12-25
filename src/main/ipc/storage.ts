import { app, BrowserWindow, dialog } from 'electron'
import { copyFileSync, existsSync, renameSync, rmSync, statSync } from 'node:fs'
import { join, resolve } from 'path'
import { handle } from '../rpc'
import { broadcast } from '../sync'
import { hasTable, openOrReplace } from '../db/sqlite'
import { setKvDb } from '../cache/kvCache'
import { CandleCache } from '../cache/candleCache'
import { getCandlesWithCache } from '../cache/cachedCandles'
import {
  cachedTickers,
  lastCleanup,
  runCleanup,
  scheduleCleanup,
  setRetainedSymbols,
  tickerSeries
} from '../cache/maintenance'
import { capsStatus, rebuildCaps } from '../crypto/cryptocap'
import { setCapDailyReader } from '../crypto/capUniverse'
import { FundamentalsStore } from '../market/fundamentals'
import { forgetComposites } from '../macro/macro'
import { OnchainStore } from '../crypto/onchain'
import { binance } from '../providers/binance'
import { setOnchainSource } from '../providers/onchainProvider'
import { scheduleIndexBuild, setSymbolIndexDb } from '../market/symbolIndex'
import type { ProfileStore } from '../profiles/profileStore'
import { forgetLowerFrames } from './scripts'
import { CALC_PROVIDER } from '../../shared/expr'
import { asArray, asRecord, attempt } from '../../shared/values'
import type {
  BackupResponse,
  ClearSeriesResponse,
  CleanupResponse,
  RestoreResponse,
  SeriesKey,
  SeriesListResponse,
  StorageResponse,
  TickerSeriesResponse,
  TickersResponse
} from '../../shared/storage'
import type { Timeframe } from '../../shared/types'

// Market data cache, shared by all profiles. If it cannot be opened, the app still works (no cache).
// The same database also holds the on-chain indicators (they are market data too, and are cleaned up with it).

export interface Stores {
  cache: CandleCache
  onchain: OnchainStore
  fundamentals: FundamentalsStore
}

const dbPath = (): string => join(app.getPath('userData'), 'marketdata.sqlite')
const FILTERS = [{ name: 'MyCharts market data', extensions: ['sqlite'] }]
const CANCELLED = { ok: false as const, error: 'cancelled', cancelled: true }

export function openStores(): Stores | null {
  try {
    const path = dbPath()
    // A backup chosen in Settings is put in place here, while nothing holds the database open yet
    const waiting = path + '.restore'
    if (existsSync(waiting)) {
      try {
        for (const suffix of ['-wal', '-shm']) rmSync(path + suffix, { force: true })
        renameSync(waiting, path)
        console.info('[cache] market data restored from a backup')
      } catch (e) {
        console.error('[cache] restore failed:', e)
      }
    }
    // damaged: set aside, and started again (all of it can be downloaded again)
    const { db } = openOrReplace(path)
    app.on('will-quit', () => db.close()) // not before: the windows are still there and downloads still write
    setKvDb(db) // small JSON caches (coin table, calendar, macro series…) live in the same file
    setSymbolIndexDb(db)
    scheduleIndexBuild()
    const onchain = new OnchainStore(db)
    setOnchainSource(onchain) // the `onchain` source reads the same tables
    const cache = new CandleCache(db)
    // The market cap indices add up a hundred and fifty daily series: they are read through the cache
    setCapDailyReader(async (symbol, maxAgeSec) => {
      // no network request for a pair read less than maxAgeSec ago (cryptocap.ts: the cache first, then an hour)
      const res = await getCandlesWithCache(binance, cache, {
        providerId: binance.id,
        symbol,
        timeframe: '1d',
        maxAgeSec
      })
      return res.ok ? res.candles : []
    })
    return { cache, onchain, fundamentals: new FundamentalsStore(db) }
  } catch (e) {
    console.error('[cache] disabled:', e)
    return null
  }
}

export function registerStorage(stores: Stores | null, profiles: ProfileStore | null): void {
  const cache = stores?.cache ?? null
  // Runs with the cache, or says that there is none
  const withCache = <T extends object>(
    fn: (c: CandleCache) => T | Promise<T>
  ): ReturnType<typeof attempt<T>> =>
    attempt(() => {
      if (!cache) throw new Error('The cache is not available')
      return fn(cache)
    })

  if (cache) scheduleCleanup(cache)
  // Watchlists marked "Protect data" (active profile): their symbols are read at each cleanup
  setRetainedSymbols(
    () =>
      new Set(
        asArray(asRecord(profiles?.getPref('watchlists')).lists)
          .map(asRecord)
          .filter((l) => l.protect === true)
          .flatMap((l) => asArray(l.items).map(asRecord))
          .filter((i) => typeof i.providerId === 'string' && typeof i.symbol === 'string')
          .map((i) => `${i.providerId}|${i.symbol}`)
      )
  )
  handle('cache:stats', (): Promise<StorageResponse> =>
    withCache((c) => ({ sizeBytes: c.sizeBytes(), ...c.stats(), lastCleanup: lastCleanup() }))
  )
  handle('cache:cleanup', (): Promise<CleanupResponse> =>
    withCache((c) => ({ info: runCleanup(c) }))
  )
  // The series stored, and the mark that keeps one out of every automatic cleanup
  handle('cache:series', (): Promise<SeriesListResponse> =>
    withCache((c) => ({ series: c.listSeries() }))
  )
  handle('cache:keep', (_event, req: SeriesKey & { kept: boolean }) =>
    withCache((c) => {
      c.setKept(
        {
          providerId: String(req?.providerId ?? ''),
          symbol: String(req?.symbol ?? ''),
          timeframe: String(req?.timeframe ?? '') as Timeframe
        },
        req?.kept === true
      )
      return {}
    })
  )
  // Reset of one ticker (corrupted bars): its stored candles only, downloaded again by the next chart that asks
  handle('cache:tickers', (): Promise<TickersResponse> =>
    withCache((c) => ({ tickers: cachedTickers(c) }))
  )
  handle('cache:tickerSeries', (_event, symbol: string): Promise<TickerSeriesResponse> =>
    withCache((c) => ({ series: tickerSeries(c, String(symbol)) }))
  )
  handle('cache:clearSeries', (_event, keys: SeriesKey[]): Promise<ClearSeriesResponse> =>
    withCache((c) => {
      const asked = asArray(keys).map(asRecord)
      const wanted = new Set(asked.map((k) => `${k.providerId}|${k.symbol}|${k.timeframe}`))
      const rows = [...new Set(asked.map((k) => String(k.symbol)))]
        .flatMap((s) => c.listSeries(s))
        .filter((r) => wanted.has(`${r.providerId}|${r.symbol}|${r.timeframe}`))
      for (const r of rows) c.clear({ ...r, timeframe: r.timeframe as Timeframe })
      forgetLowerFrames()
      broadcast(
        'cache:cleared',
        rows.map(({ providerId, symbol, timeframe }): SeriesKey => ({
          providerId,
          symbol,
          timeframe
        }))
      )
      return { series: rows.length, bars: rows.reduce((n, r) => n + r.bars, 0) }
    })
  )
  // A copy of the market database, written by SQLite itself (safe with the app running)
  handle('cache:backup', async (event): Promise<BackupResponse> => {
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
    const options: Electron.SaveDialogOptions = {
      title: 'Back up the market data',
      defaultPath: `mycharts-marketdata-${stamp}.sqlite`,
      filters: FILTERS
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePath } = await (win
      ? dialog.showSaveDialog(win, options)
      : dialog.showSaveDialog(options))
    if (canceled || !filePath) return CANCELLED
    return withCache((c) => {
      // on macOS and Linux nothing would stop the database in use from being deleted
      if (resolve(filePath) === resolve(dbPath()))
        throw new Error('This is the database in use: choose another name')
      rmSync(filePath, { force: true }) // VACUUM INTO refuses to write over a file
      c.backupTo(filePath)
      return { path: filePath, bytes: statSync(filePath).size }
    })
  })
  // Puts a backup back in place. The file is only copied here: the app must be restarted to read it.
  handle('cache:restore', async (event): Promise<RestoreResponse> => {
    const options: Electron.OpenDialogOptions = {
      title: 'Restore the market data',
      properties: ['openFile'],
      filters: FILTERS
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePaths } = await (win
      ? dialog.showOpenDialog(win, options)
      : dialog.showOpenDialog(options))
    const from = filePaths[0]
    if (canceled || !from) return CANCELLED
    return attempt(() => {
      if (!existsSync(from)) throw new Error('The file no longer exists')
      // any other file would take the place of the market data at the next start
      if (!hasTable(from, 'candles'))
        throw new Error('This file is not a backup of the market data')
      // taken into use at the next start, before the database is opened; the final name only once it is whole
      const target = dbPath()
      copyFileSync(from, target + '.restore.part')
      renameSync(target + '.restore.part', target + '.restore')
      return { path: target }
    })
  })
  handle('cache:reset', (): Promise<CleanupResponse> =>
    withCache((c) => {
      c.reset()
      return { info: { at: Date.now(), removedSeries: 0, sizeBytes: c.sizeBytes() } }
    })
  )
  // Every series computed here: market cap indices (their caps downloaded again), macro composites, on-chain
  // models and calculated symbols. Their cached bars are dropped; the raw data they come from stays.
  handle('caps:recompute', async () => {
    try {
      for (const p of ['cryptocap', 'macro', 'onchain', CALC_PROVIDER]) cache?.clearProvider(p)
    } catch (e) {
      console.error('[cache] computed series not cleared:', e)
    }
    stores?.onchain.forgetComputed()
    await forgetComposites()
    rebuildCaps(true)
    return capsStatus()
  })
}
