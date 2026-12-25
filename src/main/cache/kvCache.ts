import type { Db } from '../db/sqlite'

// Small JSON documents kept in the market data database (table kv), next to the candles: the coin table, supply and
// Coin Metrics histories, the economic calendar, the macro series, the Equities delays. One file to back up and restore
// instead of a dozen JSON files. Without the database (it could not be opened) the values live in memory only.
let db: Db | null = null
const memory = new Map<string, unknown>()
// Pictures: up to 270 KB each, and the window keeps its own copy
const diskOnly = (key: string): boolean => db !== null && key.startsWith('logo:')
// Written once per symbol looked at, never read again for most
const PASSING = ['logo:', 'earnings-releases:']

export function setKvDb(d: Db): void {
  d.exec(
    'CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, at INTEGER NOT NULL, json TEXT NOT NULL)'
  )
  db = d
}

export function kvGet<T>(key: string): T | undefined {
  if (memory.has(key)) return memory.get(key) as T
  if (!db) return undefined
  try {
    const row = db.get<{ json: string }>('SELECT json FROM kv WHERE key = ?', key)
    if (!row) return undefined
    const value = JSON.parse(row.json) as T
    if (!diskOnly(key)) memory.set(key, value)
    return value
  } catch {
    return undefined
  }
}

export function kvSet(key: string, value: unknown): void {
  if (!diskOnly(key)) memory.set(key, value)
  try {
    db?.run(
      'INSERT OR REPLACE INTO kv (key, at, json) VALUES (?, ?, ?)',
      key,
      Date.now(),
      JSON.stringify(value)
    )
  } catch {
    // the memory copy is enough
  }
}

export function kvDelete(key: string): void {
  memory.delete(key)
  try {
    db?.run('DELETE FROM kv WHERE key = ?', key)
  } catch {
    // nothing to do
  }
}

// Part of the cleanup of the market data: what was read for a symbol months ago
export function kvPrune(maxAgeMs: number): void {
  for (const prefix of PASSING)
    db?.run(
      'DELETE FROM kv WHERE key >= ? AND key < ? AND at < ?',
      prefix,
      prefix + '\uffff',
      Date.now() - maxAgeMs
    )
}
