import type { Candle, SymbolInfo, SymbolMatch, Timeframe } from '../../shared/types'
import type { Db } from '../db/sqlite'

export interface CacheKey {
  providerId: string
  symbol: string
  timeframe: Timeframe
}

// The cached candles of a series are ALWAYS contiguous between `oldest` and `newest`.
export interface Coverage {
  oldest: number // time of the oldest cached candle (seconds)
  newest: number // time of the newest cached candle (seconds)
  complete: boolean // true if `oldest` is the very first candle that exists at the source
  updatedAt: number // when the newest end was last refreshed (seconds)
}

interface CandleRow {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  quote_volume: number | null
}

interface CoverageRow {
  oldest: number
  newest: number
  complete: number
  updated_at: number
}

const SCHEMA_VERSION = 9

// Readable label of a Equities-style instrument kind (offline results have no display name)
function kindLabel(code: string): string {
  if (code === 'MUTUALFUND') return 'Mutual Fund'
  if (code === 'CRYPTOCURRENCY') return 'Cryptocurrency'
  return code.charAt(0) + code.slice(1).toLowerCase()
}

function toCandle(r: CandleRow): Candle {
  const { time, open, high, low, close, volume, quote_volume: quoteVolume } = r
  const c: Candle = { time, open, high, low, close, volume }
  return quoteVolume === null ? c : { ...c, quoteVolume }
}

const nowSec = (): number => Math.floor(Date.now() / 1000)

// A series the automatic cleanup must leave alone (true = keep). `oldest` = time of its first bar (seconds).
export type SeriesGuard = (key: CacheKey, oldest: number) => boolean

export class CandleCache {
  private db: Db

  constructor(db: Db) {
    this.db = db
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS candles (
        provider  TEXT NOT NULL,
        symbol    TEXT NOT NULL,
        timeframe TEXT NOT NULL,
        time      INTEGER NOT NULL,
        open      REAL NOT NULL,
        high      REAL NOT NULL,
        low       REAL NOT NULL,
        close     REAL NOT NULL,
        volume    REAL NOT NULL,
        PRIMARY KEY (provider, symbol, timeframe, time)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS coverage (
        provider   TEXT NOT NULL,
        symbol     TEXT NOT NULL,
        timeframe  TEXT NOT NULL,
        oldest     INTEGER NOT NULL,
        newest     INTEGER NOT NULL,
        complete   INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (provider, symbol, timeframe)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS symbols (
        provider   TEXT NOT NULL,
        symbol     TEXT NOT NULL,
        name       TEXT,
        exchange   TEXT,
        currency   TEXT,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (provider, symbol)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS stale_series (
        provider  TEXT NOT NULL,
        symbol    TEXT NOT NULL,
        timeframe TEXT NOT NULL,
        PRIMARY KEY (provider, symbol, timeframe)
      ) WITHOUT ROWID;
    `)
    this.migrate()
  }

  // Schema migrations, driven by PRAGMA user_version: all the steps and the new number together, or nothing
  private migrate(): void {
    const version = this.db.get<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0
    if (version >= SCHEMA_VERSION) return
    const addColumn = (table: string, column: string, type: string): void => {
      const columns = this.db.all<{ name: string }>(`PRAGMA table_info(${table})`)
      if (!columns.some((c) => c.name === column))
        this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
    }
    const markStale = (where: string): void =>
      this.db.exec(`
        INSERT OR IGNORE INTO stale_series (provider, symbol, timeframe)
        SELECT provider, symbol, timeframe FROM coverage WHERE ${where}`)
    // Downloaded again as they are asked for, except those the person keeps
    const dropSeries = (where: string): void =>
      this.db.exec(`
        DELETE FROM candles WHERE ${where} AND EXISTS (SELECT 1 FROM coverage v WHERE v.kept = 0
          AND v.provider = candles.provider AND v.symbol = candles.symbol AND v.timeframe = candles.timeframe);
        DELETE FROM coverage WHERE ${where} AND kept = 0;`)
    this.db.transaction(() => {
      if (version < 2) {
        // v2: kind and exchange code of each symbol, so that the offline search can apply the filters
        addColumn('symbols', 'quote_type', 'TEXT')
        addColumn('symbols', 'exchange_code', 'TEXT')
      }
      // v3: a series can be kept: no automatic cleanup ever deletes it (history no longer served by the source)
      if (version < 3) addColumn('coverage', 'kept', 'INTEGER NOT NULL DEFAULT 0')
      // v4: Equities's latest-quote row (stamped to the second) was stored as a bar of its own before v3.139.1; every
      // real Equities bar starts on a whole minute
      if (version < 4)
        this.db.exec("DELETE FROM candles WHERE provider = 'equities' AND time % 60 != 0")
      if (version < 6) {
        // v6: volume in the quote currency (null: not given by the source, or a bar stored before)
        addColumn('candles', 'quote_volume', 'REAL')
        // v6: the Equities bars stamped at local midnight had their summer ones dated a day (a week, a month) early: weekly
        // and monthly bars of every symbol, daily ones of the currencies, futures and ICE indices (DX-Y.NYB). Nothing
        // is deleted here: the series are marked, and replaced once their full history has been downloaded again
        markStale(
          `provider = 'equities' AND (timeframe IN ('1w', '1M') OR (timeframe = '1d'
            AND (symbol LIKE '%=X' OR symbol LIKE '%=F' OR symbol LIKE '%.NYB')))`
        )
      }
      // v7: the monthly bars of the Equities futures had months missing (built from the daily bars since then)
      if (version < 7) markStale(`provider = 'equities' AND timeframe = '1M' AND symbol LIKE '%=F'`)
      if (version < 8) {
        // v8: these sources answered their latest bars only to a chart opened after a while: the bars in between were
        // missing for good. Their whole history can be downloaded again.
        dropSeries("provider IN ('okx', 'bybit', 'bybitperp', 'btse', 'dexpools')")
      }
      // v9: Alpaca gave the IEX exchange only (from 2020, a small part of the volume), the whole market since then
      if (version < 9) dropSeries("provider = 'alpaca'")
      this.db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`)
    })
  }

  getCoverage(key: CacheKey): Coverage | null {
    const r = this.db.get<CoverageRow>(
      'SELECT oldest, newest, complete, updated_at FROM coverage WHERE provider = ? AND symbol = ? AND timeframe = ?',
      key.providerId,
      key.symbol,
      key.timeframe
    )
    if (!r) return null
    return {
      oldest: r.oldest,
      newest: r.newest,
      complete: r.complete === 1,
      updatedAt: r.updated_at
    }
  }

  // Is the series marked by a migration as wrong, to be downloaded again in full?
  isStale(key: CacheKey): boolean {
    return (
      this.db.get(
        'SELECT 1 AS n FROM stale_series WHERE provider = ? AND symbol = ? AND timeframe = ?',
        key.providerId,
        key.symbol,
        key.timeframe
      ) !== undefined
    )
  }

  private insertCandle(key: CacheKey, c: Candle): void {
    this.db.run(
      'INSERT OR REPLACE INTO candles (provider, symbol, timeframe, time, open, high, low, close, volume, quote_volume) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      key.providerId,
      key.symbol,
      key.timeframe,
      c.time,
      c.open,
      c.high,
      c.low,
      c.close,
      c.volume,
      c.quoteVolume ?? null
    )
  }

  // Inserts or replaces candles (replacing matters for the candle that was still in progress)
  storeCandles(key: CacheKey, candles: Candle[]): void {
    if (candles.length === 0) return
    this.db.transaction(() => {
      for (const c of candles) this.insertCandle(key, c)
    })
  }

  // The whole series is replaced: the old bars go only with the new ones already here. The "kept" mark stays.
  replace(key: CacheKey, candles: Candle[], complete: boolean): void {
    if (candles.length === 0) return
    const where = 'WHERE provider = ? AND symbol = ? AND timeframe = ?'
    const id = [key.providerId, key.symbol, key.timeframe] as const
    const kept = this.db.get<{ kept: number }>(`SELECT kept FROM coverage ${where}`, ...id)?.kept
    this.db.transaction(() => {
      this.db.run(`DELETE FROM candles ${where}`, ...id)
      for (const c of candles) this.insertCandle(key, c)
      this.setCoverage(key, {
        oldest: candles[0].time,
        newest: candles[candles.length - 1].time,
        complete
      })
      this.db.run(`DELETE FROM stale_series ${where}`, ...id)
    })
    if (kept === 1) this.setKept(key, true)
  }

  // After a stock split the source divides its whole past: the bars stored before follow
  rescale(key: CacheKey, ratio: number): void {
    this.db.run(
      `UPDATE candles SET open = open * ?1, high = high * ?1, low = low * ?1, close = close * ?1, volume = volume / ?1
       WHERE provider = ?2 AND symbol = ?3 AND timeframe = ?4`,
      ratio,
      key.providerId,
      key.symbol,
      key.timeframe
    )
  }

  setCoverage(key: CacheKey, c: { oldest: number; newest: number; complete: boolean }): void {
    this.db.run(
      'INSERT OR REPLACE INTO coverage (provider, symbol, timeframe, oldest, newest, complete, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      key.providerId,
      key.symbol,
      key.timeframe,
      c.oldest,
      c.newest,
      c.complete ? 1 : 0,
      nowSec()
    )
  }

  // The newest end of the series was refreshed
  touchNewest(key: CacheKey, newest: number): void {
    this.db.run(
      'UPDATE coverage SET newest = MAX(newest, ?), updated_at = ? WHERE provider = ? AND symbol = ? AND timeframe = ?',
      newest,
      nowSec(),
      key.providerId,
      key.symbol,
      key.timeframe
    )
  }

  // Older candles were added at the old end of the series
  extendOlder(key: CacheKey, oldest: number, complete: boolean): void {
    this.db.run(
      'UPDATE coverage SET oldest = MIN(oldest, ?), complete = ? WHERE provider = ? AND symbol = ? AND timeframe = ?',
      oldest,
      complete ? 1 : 0,
      key.providerId,
      key.symbol,
      key.timeframe
    )
  }

  // The `limit` most recent candles, oldest first
  readLatest(key: CacheKey, limit: number): Candle[] {
    const rows = this.db.all<CandleRow>(
      'SELECT time, open, high, low, close, volume, quote_volume FROM candles WHERE provider = ? AND symbol = ? AND timeframe = ? ORDER BY time DESC LIMIT ?',
      key.providerId,
      key.symbol,
      key.timeframe,
      limit
    )
    return rows.map(toCandle).reverse()
  }

  // The `limit` most recent candles strictly older than `before`, oldest first
  readBefore(key: CacheKey, before: number, limit: number): Candle[] {
    const rows = this.db.all<CandleRow>(
      'SELECT time, open, high, low, close, volume, quote_volume FROM candles WHERE provider = ? AND symbol = ? AND timeframe = ? AND time < ? ORDER BY time DESC LIMIT ?',
      key.providerId,
      key.symbol,
      key.timeframe,
      before,
      limit
    )
    return rows.map(toCandle).reverse()
  }

  getSymbolInfo(key: Pick<CacheKey, 'providerId' | 'symbol'>): SymbolInfo | undefined {
    const r = this.db.get<{
      name: string | null
      exchange: string | null
      currency: string | null
      quote_type: string | null
      exchange_code: string | null
    }>(
      'SELECT name, exchange, currency, quote_type, exchange_code FROM symbols WHERE provider = ? AND symbol = ?',
      key.providerId,
      key.symbol
    )
    if (!r) return undefined
    return {
      name: r.name ?? undefined,
      exchange: r.exchange ?? undefined,
      currency: r.currency ?? undefined,
      quoteType: r.quote_type || undefined,
      exchangeCode: r.exchange_code || undefined
    }
  }

  // Is the symbol stored with its kind and exchange code? (false for rows saved before schema v2)
  hasFullSymbolInfo(key: Pick<CacheKey, 'providerId' | 'symbol'>): boolean {
    const r = this.db.get<{ quote_type: string | null }>(
      'SELECT quote_type FROM symbols WHERE provider = ? AND symbol = ?',
      key.providerId,
      key.symbol
    )
    return !!r && r.quote_type !== null
  }

  setSymbolInfo(key: Pick<CacheKey, 'providerId' | 'symbol'>, info: SymbolInfo): void {
    // '' = "checked, the source gave nothing": distinguishes it from rows saved before schema v2 (NULL)
    this.db.run(
      'INSERT OR REPLACE INTO symbols (provider, symbol, name, exchange, currency, quote_type, exchange_code, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      key.providerId,
      key.symbol,
      info.name ?? null,
      info.exchange ?? null,
      info.currency ?? null,
      info.quoteType ?? '',
      info.exchangeCode ?? '',
      nowSec()
    )
  }

  // Symbols already opened on this source (used when the source's own search is unavailable)
  searchSymbols(providerId: string, query: string, limit: number): SymbolMatch[] {
    const escaped = query.replace(/[\\%_]/g, '\\$&')
    const rows = this.db.all<{
      symbol: string
      name: string | null
      exchange: string | null
      quote_type: string | null
      exchange_code: string | null
    }>(
      `SELECT symbol, name, exchange, quote_type, exchange_code FROM symbols
       WHERE provider = ? AND (symbol LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')
       ORDER BY CASE WHEN symbol LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END, symbol
       LIMIT ?`,
      providerId,
      `%${escaped}%`,
      `%${escaped}%`,
      `${escaped}%`,
      limit
    )
    return rows.map((r) => ({
      symbol: r.symbol,
      name: r.name ?? undefined,
      exchange: r.exchange ?? undefined,
      type: r.quote_type ? kindLabel(r.quote_type) : undefined,
      quoteType: r.quote_type || undefined,
      exchangeCode: r.exchange_code || undefined
    }))
  }

  // ---------- Maintenance ----------

  // Size of the database file (pages in use + free pages, until the next VACUUM)
  sizeBytes(): number {
    const pages = this.db.get<{ page_count: number }>('PRAGMA page_count')?.page_count ?? 0
    const size = this.db.get<{ page_size: number }>('PRAGMA page_size')?.page_size ?? 4096
    return pages * size
  }

  private usedBytes(): number {
    const free =
      this.db.get<{ freelist_count: number }>('PRAGMA freelist_count')?.freelist_count ?? 0
    const size = this.db.get<{ page_size: number }>('PRAGMA page_size')?.page_size ?? 4096
    return Math.max(0, this.sizeBytes() - free * size)
  }

  stats(): { candles: number; series: number; symbols: number; oldestUseSec: number | null } {
    const count = (sql: string): number => this.db.get<{ n: number }>(sql)?.n ?? 0
    return {
      candles: count('SELECT COUNT(*) AS n FROM candles'),
      series: count('SELECT COUNT(*) AS n FROM coverage'),
      symbols: count('SELECT COUNT(*) AS n FROM symbols'),
      oldestUseSec:
        this.db.get<{ t: number | null }>('SELECT MIN(updated_at) AS t FROM coverage')?.t ?? null
    }
  }

  // Frees the pages of what was deleted (the file shrinks), when they are at least that share of the file: the whole
  // file is written again, and the app answers nothing meanwhile (5 s for 550 MB)
  compact(minFreeShare = 0): void {
    const size = this.sizeBytes()
    if (size - this.usedBytes() >= size * minFreeShare) this.db.exec('VACUUM')
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  }

  // Deletes the series that have not been refreshed for `days` days (they are downloaded again if opened), except
  // those `guard` protects (bars the source no longer serves, symbols of a protected watchlist). Returns how many.
  purgeOlderThan(days: number, guard?: SeriesGuard): number {
    const limit = nowSec() - days * 86400
    const rows = this.db.all<{
      provider: string
      symbol: string
      timeframe: string
      oldest: number
    }>(
      'SELECT provider, symbol, timeframe, oldest FROM coverage WHERE updated_at < ? AND kept = 0',
      limit
    )
    let n = 0
    for (const r of rows) {
      const key = { providerId: r.provider, symbol: r.symbol, timeframe: r.timeframe as Timeframe }
      if (guard?.(key, r.oldest)) continue
      this.clear(key)
      n++
    }
    return n
  }

  // ---------- Series kept out of the automatic cleanup ----------

  // Bars that the source no longer serves are only here: the user marks the series and no cleanup touches it again
  setKept(key: CacheKey, kept: boolean): void {
    this.db.run(
      'UPDATE coverage SET kept = ? WHERE provider = ? AND symbol = ? AND timeframe = ?',
      kept ? 1 : 0,
      key.providerId,
      key.symbol,
      key.timeframe
    )
  }

  // Every stored series (or those of one symbol), newest use first: what Settings shows to pick the ones to keep
  listSeries(symbol?: string): {
    providerId: string
    symbol: string
    timeframe: string
    bars: number
    oldest: number
    newest: number
    updatedAt: number
    kept: boolean
  }[] {
    const rows = this.db.all<{
      provider: string
      symbol: string
      timeframe: string
      oldest: number
      newest: number
      updated_at: number
      kept: number
      n: number
    }>(
      `SELECT v.provider, v.symbol, v.timeframe, v.oldest, v.newest, v.updated_at, v.kept,
              (SELECT COUNT(*) FROM candles c WHERE c.provider = v.provider AND c.symbol = v.symbol AND c.timeframe = v.timeframe) AS n
       FROM coverage v ${symbol === undefined ? '' : 'WHERE v.symbol = ?'}
       ORDER BY v.kept DESC, v.updated_at DESC`,
      ...(symbol === undefined ? [] : [symbol])
    )
    return rows.map((r) => ({
      providerId: r.provider,
      symbol: r.symbol,
      timeframe: r.timeframe,
      bars: r.n,
      oldest: r.oldest,
      newest: r.newest,
      updatedAt: r.updated_at,
      kept: r.kept === 1
    }))
  }

  // The symbols with stored candles, one row per source
  listSymbols(): { providerId: string; symbol: string; name: string | null; series: number }[] {
    return this.db
      .all<{ provider: string; symbol: string; name: string | null; n: number }>(
        `SELECT v.provider, v.symbol, s.name, COUNT(*) AS n
         FROM coverage v LEFT JOIN symbols s ON s.provider = v.provider AND s.symbol = v.symbol
         GROUP BY v.provider, v.symbol ORDER BY v.symbol`
      )
      .map((r) => ({ providerId: r.provider, symbol: r.symbol, name: r.name, series: r.n }))
  }

  // A copy of the whole database, written by SQLite itself: safe while the app is running, and compact
  backupTo(path: string): void {
    this.db.run('VACUUM INTO ?', path)
  }

  // Deletes the least recently refreshed series until the database fits `maxBytes`. Returns how many.
  trimToBytes(maxBytes: number, guard?: SeriesGuard): number {
    const used = this.usedBytes()
    if (used <= maxBytes) return 0
    const total = this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM candles')?.n ?? 0
    if (total === 0) return 0
    const perRow = used / total
    const rowsToDrop = Math.ceil(((used - maxBytes) / perRow) * 1.1)
    const series = this.db.all<{
      provider: string
      symbol: string
      timeframe: string
      oldest: number
    }>(
      'SELECT provider, symbol, timeframe, oldest FROM coverage WHERE kept = 0 ORDER BY updated_at ASC'
    )
    let dropped = 0
    let removed = 0
    for (const s of series) {
      if (dropped >= rowsToDrop) break
      const key = { providerId: s.provider, symbol: s.symbol, timeframe: s.timeframe as Timeframe }
      if (guard?.(key, s.oldest)) continue
      dropped +=
        this.db.get<{ n: number }>(
          'SELECT COUNT(*) AS n FROM candles WHERE provider = ? AND symbol = ? AND timeframe = ?',
          key.providerId,
          key.symbol,
          key.timeframe
        )?.n ?? 0
      this.clear(key)
      removed++
    }
    return removed
  }

  // Empties the market data cache (candles, coverage, known symbols)
  reset(): void {
    this.db.transaction(() => {
      this.db.run('DELETE FROM candles')
      this.db.run('DELETE FROM coverage')
      this.db.run('DELETE FROM symbols')
      this.db.run('DELETE FROM stale_series')
    })
    this.compact()
  }

  // Every series of one source (v3.15: the market cap indices are no longer cached)
  clearProvider(providerId: string): void {
    this.db.transaction(() => {
      this.db.run('DELETE FROM candles WHERE provider = ?', providerId)
      this.db.run('DELETE FROM coverage WHERE provider = ?', providerId)
    })
  }

  clear(key: CacheKey): void {
    this.db.transaction(() => {
      this.db.run(
        'DELETE FROM candles WHERE provider = ? AND symbol = ? AND timeframe = ?',
        key.providerId,
        key.symbol,
        key.timeframe
      )
      this.db.run(
        'DELETE FROM coverage WHERE provider = ? AND symbol = ? AND timeframe = ?',
        key.providerId,
        key.symbol,
        key.timeframe
      )
      this.db.run(
        'DELETE FROM stale_series WHERE provider = ? AND symbol = ? AND timeframe = ?',
        key.providerId,
        key.symbol,
        key.timeframe
      )
    })
  }
}
