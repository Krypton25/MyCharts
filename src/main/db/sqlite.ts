// Thin wrapper around Node's built-in SQLite (node:sqlite).
// The rest of the app only knows the `Db` interface, so the SQLite module can be swapped later.
import { copyFileSync, existsSync, renameSync } from 'node:fs'

export type SqlValue = string | number | null

interface StatementLike {
  run(...params: SqlValue[]): unknown
  all(...params: SqlValue[]): unknown[]
  get(...params: SqlValue[]): unknown
}

interface DatabaseLike {
  exec(sql: string): void
  prepare(sql: string): StatementLike
  close(): void
}

interface SqliteModule {
  DatabaseSync: new (path: string, options?: { readOnly?: boolean }) => DatabaseLike
}

export interface Db {
  exec(sql: string): void
  run(sql: string, ...params: SqlValue[]): void
  all<T>(sql: string, ...params: SqlValue[]): T[]
  get<T>(sql: string, ...params: SqlValue[]): T | undefined
  transaction(fn: () => void): void
  close(): void
}

function sqliteModule(): SqliteModule {
  // getBuiltinModule works where a normal import of node:sqlite would not be bundled correctly
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlite = (process as any).getBuiltinModule?.('node:sqlite') as SqliteModule | undefined
  if (!sqlite) throw new Error('node:sqlite is not available in this Electron version')
  return sqlite
}

// Is this file a readable database with that table? Opened read-only: the file is left as it is.
export function hasTable(path: string, table: string): boolean {
  try {
    const raw = new (sqliteModule().DatabaseSync)(path, { readOnly: true })
    try {
      const found = raw.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
      return found.get(table) !== undefined
    } finally {
      raw.close()
    }
  } catch {
    return false
  }
}

export function openDatabase(path: string): Db {
  const sqlite = sqliteModule()
  const raw = new sqlite.DatabaseSync(path)
  try {
    // busy_timeout: a backup tool or an antivirus may hold the file for a moment
    raw.exec(
      'PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; SELECT COUNT(*) FROM sqlite_master;'
    )
  } catch (e) {
    raw.close() // a damaged file could not be renamed while it is held open (Windows)
    throw e
  }

  // Prepared statements are reused: much faster when inserting thousands of rows
  const statements = new Map<string, StatementLike>()
  const stmt = (sql: string): StatementLike => {
    let s = statements.get(sql)
    if (!s) {
      s = raw.prepare(sql)
      statements.set(sql, s)
    }
    return s
  }

  return {
    exec(sql) {
      raw.exec(sql)
    },
    run(sql, ...params) {
      stmt(sql).run(...params)
    },
    all<T>(sql: string, ...params: SqlValue[]): T[] {
      return stmt(sql).all(...params) as T[]
    },
    get<T>(sql: string, ...params: SqlValue[]): T | undefined {
      return stmt(sql).get(...params) as T | undefined
    },
    transaction(fn) {
      raw.exec('BEGIN')
      try {
        fn()
        raw.exec('COMMIT')
      } catch (e) {
        try {
          raw.exec('ROLLBACK')
        } catch {
          // SQLite already gave the transaction up (disk full): the first error is the one to tell
        }
        throw e
      }
    },
    close() {
      raw.close()
    }
  }
}

// Is the error about the database itself (damaged, disk full, locked), not about what was asked of it?
export const isDbError = (e: unknown): boolean =>
  e instanceof Error && (e as { code?: unknown }).code === 'ERR_SQLITE_ERROR'
const isDamaged = (e: unknown): boolean =>
  e instanceof Error && /malformed|not a database/i.test(e.message)

// A damaged file (power cut, failing disk) would fail in the same way at every start: it is set aside under another
// name and a new one is opened, from `backup` when there is one. Any other error (locked) is thrown.
export function openOrReplace(
  path: string,
  backup: () => string | undefined = () => undefined
): { db: Db; damaged: string | null } {
  try {
    return { db: openDatabase(path), damaged: null }
  } catch (e) {
    if (!isDamaged(e)) throw e
    const damaged = path.replace(/(\.sqlite)?$/, `.damaged-${Date.now()}.sqlite`)
    for (const suffix of ['', '-wal', '-shm'])
      if (existsSync(path + suffix)) renameSync(path + suffix, damaged + suffix)
    const from = backup()
    // with its journal: a copy made after a crash holds its last changes there
    if (from)
      for (const suffix of ['', '-wal'])
        if (existsSync(from + suffix)) copyFileSync(from + suffix, path + suffix)
    console.error(`[db] ${path} is damaged, set aside as ${damaged}:`, e)
    return { db: openDatabase(path), damaged }
  }
}
