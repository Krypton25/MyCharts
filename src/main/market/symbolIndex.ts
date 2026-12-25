import { net } from 'electron'
import type { Db } from '../db/sqlite'
import { getAppSettings, setAppSettings } from '../appSettings'
import { isOnline } from '../netGate'
import { getProvider, listProviders } from '../providers'
import { pickByMatch, type RankedSymbol } from '../providers/rankedSymbols'
import type { DataProvider } from '../providers/types'
import type { SymbolMatch } from '../../shared/types'
import type {
  LocalSearchRequest,
  LocalSearchResponse,
  SymbolIndexSource,
  SymbolIndexStatus
} from '../../shared/symbolSearch'
import { errorText } from '../../shared/values'

// Local symbol index (app setting `symbolIndex`, on by default): the search answers from it at once, before any
// request.
//   - sources that publish their list (`symbolList`): the whole list is stored;
//   - the others: the results already met in a search are remembered.
// The lists never downloaded are fetched in the background after the start (`scheduleIndexBuild`).
// A search refreshes in the background the lists older than REFRESH_MS: a list already there is not read again while
// nobody searches. A ticker is only removed on evidence that it is gone (see `applyList` and `checkOld`): a source
// that is offline, refuses, or sends a shortened list never removes anything.

const REFRESH_MS = 12 * 3600_000
const RETRY_MS = 30 * 60_000 // after an attempt, failed or not, a source is left alone this long
const EMPTY_REFRESH_MS = 3600_000 // a text without any result: the list is read again if it is older than this
const DAY_MS = 86_400_000
const GONE_AFTER = 3 // times a ticker must be missing, on different days, before it is removed
const MISS_GAP_MS = 20 * 3600_000
const MIN_SHARE = 0.7 // a list with fewer known tickers than this is taken for a partial answer
const OLD_MS = 90 * DAY_MS // a remembered result not seen for this long is checked with its source
const CHECKS_PER_DAY = 3
const MAX_REMEMBERED = 5000 // per source, the oldest go first (DEX pools: thousands of look-alikes)
const PARALLEL = 3
const FIRST_BUILD_MS = 20_000 // after the start: the charts and the launch build go first
const BUILD_CHECK_MS = 60_000 // offline, or a source that failed: looked at again this often

interface Row extends RankedSymbol {
  listed: boolean // in the source's list (otherwise: met in a search)
  seenAt: number // last time a search of the source returned it (ms), 0 = never
  misses: number
  missedAt: number
}
interface ListInfo {
  at: number // last complete list (ms)
  checkedAt: number // last check of the old remembered results (ms)
}

let db: Db | null = null
let rows: Map<string, Map<string, Row>> | null = null // provider -> upper-case symbol -> row
let lists = new Map<string, ListInfo>()
const arrays = new Map<string, Row[]>() // the rows of a source as a list, until one changes
const attempts = new Map<string, number>()
const errors = new Map<string, string>()
const running = new Map<string, Promise<void>>()
let building: SymbolIndexStatus['building'] = null

export function setSymbolIndexDb(d: Db): void {
  d.exec(`
    CREATE TABLE IF NOT EXISTS symbol_index (
      provider      TEXT NOT NULL,
      symbol        TEXT NOT NULL,
      name          TEXT,
      exchange      TEXT,
      type          TEXT,
      quote_type    TEXT,
      exchange_code TEXT,
      rank          INTEGER NOT NULL,
      listed        INTEGER NOT NULL,
      seen_at       INTEGER NOT NULL,
      misses        INTEGER NOT NULL,
      missed_at     INTEGER NOT NULL,
      PRIMARY KEY (provider, symbol)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS symbol_lists (
      provider   TEXT PRIMARY KEY,
      at         INTEGER NOT NULL,
      checked_at INTEGER NOT NULL
    ) WITHOUT ROWID;
  `)
  db = d
  for (const { id, remember } of listProviders().flatMap((p) => getProvider(p.id) ?? []))
    remember?.(
      d
        .all<{ symbol: string }>('SELECT symbol FROM symbol_index WHERE provider = ?', id)
        .map((r) => r.symbol)
    )
}

export const symbolIndexOn = (): boolean => db !== null && getAppSettings().symbolIndex === 'on'

function allRows(): Map<string, Map<string, Row>> {
  if (rows) return rows
  const out = new Map<string, Map<string, Row>>()
  const stored =
    db?.all<{
      provider: string
      symbol: string
      name: string | null
      exchange: string | null
      type: string | null
      quote_type: string | null
      exchange_code: string | null
      rank: number
      listed: number
      seen_at: number
      misses: number
      missed_at: number
    }>('SELECT * FROM symbol_index') ?? []
  for (const r of stored) {
    let map = out.get(r.provider)
    if (!map) out.set(r.provider, (map = new Map()))
    map.set(r.symbol.toUpperCase(), {
      symbol: r.symbol,
      name: r.name ?? undefined,
      exchange: r.exchange ?? undefined,
      type: r.type ?? undefined,
      quoteType: r.quote_type ?? undefined,
      exchangeCode: r.exchange_code ?? undefined,
      rank: r.rank,
      listed: r.listed === 1,
      seenAt: r.seen_at,
      misses: r.misses,
      missedAt: r.missed_at
    })
  }
  lists = new Map(
    (
      db?.all<{ provider: string; at: number; checked_at: number }>('SELECT * FROM symbol_lists') ??
      []
    ).map((l) => [l.provider, { at: l.at, checkedAt: l.checked_at }])
  )
  rows = out
  return out
}

const rowsOf = (pid: string): Map<string, Row> => {
  const all = allRows()
  let map = all.get(pid)
  if (!map) all.set(pid, (map = new Map()))
  return map
}
const listInfo = (pid: string): ListInfo => {
  allRows()
  return lists.get(pid) ?? { at: 0, checkedAt: 0 }
}

// Writes the changes of one source: memory and disk together
function save(pid: string, changed: Row[], removed: Row[], info?: Partial<ListInfo>): void {
  if (!db) return
  const d = db
  const map = rowsOf(pid)
  const nextInfo = info ? { ...listInfo(pid), ...info } : null
  d.transaction(() => {
    for (const r of changed)
      d.run(
        'INSERT OR REPLACE INTO symbol_index VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        pid,
        r.symbol,
        r.name ?? null,
        r.exchange ?? null,
        r.type ?? null,
        r.quoteType ?? null,
        r.exchangeCode ?? null,
        r.rank ?? 0,
        r.listed ? 1 : 0,
        r.seenAt,
        r.misses,
        r.missedAt
      )
    for (const r of removed)
      d.run('DELETE FROM symbol_index WHERE provider = ? AND symbol = ?', pid, r.symbol)
    if (nextInfo)
      d.run(
        'INSERT OR REPLACE INTO symbol_lists VALUES (?, ?, ?)',
        pid,
        nextInfo.at,
        nextInfo.checkedAt
      )
  })
  for (const r of changed) map.set(r.symbol.toUpperCase(), r)
  for (const r of removed) map.delete(r.symbol.toUpperCase())
  if (nextInfo) lists.set(pid, nextInfo)
  if (changed.length > 0 || removed.length > 0) arrays.delete(pid)
}

const sameMatch = (a: SymbolMatch, b: SymbolMatch): boolean =>
  a.symbol === b.symbol &&
  a.name === b.name &&
  a.exchange === b.exchange &&
  a.type === b.type &&
  a.quoteType === b.quoteType &&
  a.exchangeCode === b.exchangeCode

// One more day without this ticker (at most once a day)
const missed = (r: Row, now: number): Row =>
  now - r.missedAt < MISS_GAP_MS ? r : { ...r, misses: r.misses + 1, missedAt: now }

// A list just downloaded. A ticker absent from it is removed after GONE_AFTER lists on different days; one that a
// search of the source also returned only stops being "listed" (the exchange dropped it, the source may still have it).
export function applyList(pid: string, list: RankedSymbol[], now = Date.now()): void {
  if (list.length === 0) throw new Error('The source sent an empty list')
  const map = rowsOf(pid)
  const fresh = new Map(list.map((m) => [m.symbol.toUpperCase(), m]))
  const listed = [...map.values()].filter((r) => r.listed)
  const still = listed.filter((r) => fresh.has(r.symbol.toUpperCase())).length
  const partial = still < listed.length * MIN_SHARE
  const changed: Row[] = []
  const removed: Row[] = []
  for (const [key, m] of fresh) {
    const old = map.get(key)
    // what the source's own search said of a symbol is better than what a directory says of it
    const base: SymbolMatch = old && old.seenAt > 0 ? old : m
    const next: Row = {
      symbol: base.symbol,
      name: base.name,
      exchange: base.exchange,
      type: base.type,
      quoteType: base.quoteType,
      exchangeCode: base.exchangeCode,
      rank: m.rank ?? 0,
      listed: true,
      seenAt: old?.seenAt ?? 0,
      misses: 0,
      missedAt: 0
    }
    if (
      !old ||
      !old.listed ||
      old.misses > 0 ||
      (old.rank ?? 0) !== next.rank ||
      !sameMatch(old, next)
    )
      changed.push(next)
  }
  if (!partial)
    for (const r of listed) {
      if (fresh.has(r.symbol.toUpperCase())) continue
      const next = missed(r, now)
      if (next.misses < GONE_AFTER) {
        if (next !== r) changed.push(next)
      } else if (r.seenAt > 0) changed.push({ ...r, listed: false, misses: 0, missedAt: 0 })
      else removed.push(r)
    }
  else
    console.warn(`[symbols] ${pid}: partial list (${still} of ${listed.length}), nothing removed`)
  save(pid, changed, removed, { at: now })
}

// The results of a source's own search are kept for the next time
export function rememberResults(pid: string, results: SymbolMatch[], now = Date.now()): void {
  if (!symbolIndexOn() || results.length === 0) return
  const map = rowsOf(pid)
  const changed = results.flatMap((m): Row[] => {
    const old = map.get(m.symbol.toUpperCase())
    if (old && old.misses === 0 && now - old.seenAt < DAY_MS && sameMatch(old, m)) return []
    return [
      {
        symbol: m.symbol,
        name: m.name,
        exchange: m.exchange,
        type: m.type,
        quoteType: m.quoteType,
        exchangeCode: m.exchangeCode,
        rank: old?.rank ?? 0,
        listed: old?.listed ?? false,
        seenAt: now,
        misses: 0,
        missedAt: 0
      }
    ]
  })
  if (changed.length === 0) return
  save(pid, changed, [])
  const remembered = [...map.values()].filter((r) => !r.listed)
  if (remembered.length > MAX_REMEMBERED)
    save(
      pid,
      [],
      remembered.sort((a, b) => a.seenAt - b.seenAt).slice(0, remembered.length - MAX_REMEMBERED)
    )
}

// Once a day per source, after a search that worked: a few of the remembered results not seen for months are looked
// up again by their own symbol. Only an answer without them counts against them, never an error.
export async function checkOld(provider: DataProvider, now = Date.now()): Promise<void> {
  const search = provider.searchSymbols
  if (!search || !symbolIndexOn() || now - listInfo(provider.id).checkedAt < DAY_MS) return
  save(provider.id, [], [], { checkedAt: now })
  const old = [...rowsOf(provider.id).values()]
    .filter((r) => !r.listed && now - r.seenAt > OLD_MS && now - r.missedAt > MISS_GAP_MS)
    .sort((a, b) => a.missedAt - b.missedAt || a.seenAt - b.seenAt)
    .slice(0, CHECKS_PER_DAY)
  for (const r of old) {
    try {
      const found = await search(r.symbol.slice(r.symbol.indexOf(':') + 1), 30) // network:address -> address
      if (found.some((m) => m.symbol.toUpperCase() === r.symbol.toUpperCase())) {
        rememberResults(provider.id, found, now)
        continue
      }
      const next = missed(r, now)
      if (next.misses >= GONE_AFTER) save(provider.id, [], [r])
      else save(provider.id, [next], [])
    } catch {
      return // the source does not answer: nothing learnt
    }
  }
}

const available = (p: DataProvider): boolean => p.isConfigured?.() ?? true
const publishing = (): DataProvider[] =>
  listProviders()
    .map((i) => getProvider(i.id))
    .filter((p): p is DataProvider => p?.symbolList !== undefined && available(p))

// Downloads the list of one source again; two callers share the same download
function refresh(p: DataProvider): Promise<void> {
  const list = p.symbolList
  if (!list) return Promise.resolve()
  const current = running.get(p.id)
  if (current) return current
  attempts.set(p.id, Date.now())
  const job = list
    .load(true)
    .then((items) => {
      if (!symbolIndexOn()) return // turned off or deleted meanwhile
      applyList(p.id, items)
      errors.delete(p.id)
    })
    .catch((e: unknown) => {
      errors.set(p.id, errorText(e))
    })
    .finally(() => {
      running.delete(p.id)
    })
  running.set(p.id, job)
  return job
}

const mayRefresh = (p: DataProvider, olderThan: number): boolean =>
  isOnline() &&
  available(p) &&
  p.symbolList !== undefined &&
  Date.now() - listInfo(p.id).at > olderThan &&
  Date.now() - (attempts.get(p.id) ?? 0) > RETRY_MS

const strip = (m: SymbolMatch): SymbolMatch => ({
  symbol: m.symbol,
  name: m.name,
  exchange: m.exchange,
  type: m.type,
  quoteType: m.quoteType,
  exchangeCode: m.exchangeCode
})

// What the index holds for this text on one source. null = this source is not in the index.
export function searchIndex(
  p: DataProvider,
  query: string,
  limit: number,
  filters: Record<string, string> = {}
): SymbolMatch[] | null {
  if (!symbolIndexOn()) return null
  let items = arrays.get(p.id)
  if (!items) arrays.set(p.id, (items = [...rowsOf(p.id).values()]))
  if (items.length === 0) return null
  if (p.symbolList?.complete) return p.symbolList.pick(items, query, limit, filters).map(strip)
  const kept = p.matchesFilters
    ? items.filter((m) => p.matchesFilters?.(m, filters) ?? true)
    : items
  return pickByMatch(kept, query, limit).map(strip)
}

// Search of a source whose whole list is stored: no request, unless nothing matches and the list is not recent (a pair
// listed today). null = the source has to be asked.
export async function searchComplete(
  p: DataProvider,
  query: string,
  limit: number,
  filters: Record<string, string>
): Promise<SymbolMatch[] | null> {
  if (!symbolIndexOn() || !p.symbolList?.complete) return null
  if (listInfo(p.id).at === 0) {
    if (mayRefresh(p, 0)) await refresh(p)
    if (listInfo(p.id).at === 0) return null
  }
  const found = searchIndex(p, query, limit, filters) ?? []
  if (found.length > 0 || !mayRefresh(p, EMPTY_REFRESH_MS)) {
    if (mayRefresh(p, REFRESH_MS)) void refresh(p)
    return found
  }
  await refresh(p)
  return searchIndex(p, query, limit, filters) ?? []
}

// Sources computed in the app: they answer without any request
const INSTANT = new Set(['macro', 'onchain'])

// First step of a search: every source at once, from the index only
export async function searchLocal(
  req: LocalSearchRequest,
  limits: { search: number; list: number }
): Promise<LocalSearchResponse> {
  if (!symbolIndexOn()) return { enabled: false, sources: [] }
  const query = String(req?.query ?? '').trim()
  const filters = req?.filters ?? {}
  const limit = query ? limits.search : limits.list
  const ids = Array.isArray(req?.providerIds) ? req.providerIds.slice(0, 40) : []
  const sources = await Promise.all(
    ids.map(async (id) => {
      const p = getProvider(String(id))
      if (!p) return { providerId: String(id), results: [], done: true }
      if (INSTANT.has(p.id))
        return {
          providerId: p.id,
          results: (await p.searchSymbols?.(query, limit)) ?? [],
          done: true
        }
      const results = searchIndex(p, query, limit, filters) ?? []
      if (mayRefresh(p, REFRESH_MS) && listInfo(p.id).at > 0) void refresh(p)
      const done =
        p.symbolList?.complete === true &&
        listInfo(p.id).at > 0 &&
        (results.length > 0 || !mayRefresh(p, EMPTY_REFRESH_MS))
      return { providerId: p.id, results, done }
    })
  )
  return { enabled: true, sources }
}

// Downloads the lists of these sources, a few at a time; stops when the index is turned off
async function download(queue: DataProvider[], parallel: number): Promise<void> {
  const total = queue.length
  let done = 0
  building = { done, total, source: '' }
  const worker = async (): Promise<void> => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      if (!symbolIndexOn()) return
      building = { done, total, source: p.name }
      await refresh(p)
      building = { done: ++done, total, source: p.name }
    }
  }
  try {
    await Promise.all(Array.from({ length: parallel }, worker))
  } finally {
    building = null
  }
}

// Turns the index on and downloads every published list ("Build", "Rebuild")
export async function buildIndex(): Promise<SymbolIndexStatus> {
  if (!db || building) return indexStatus()
  setAppSettings({ symbolIndex: 'on' })
  await download(publishing(), PARALLEL)
  return indexStatus()
}

// First build, without a question nor a banner: the lists never downloaded are fetched one by one once the app has
// started. Offline (the app's switch or the network) it waits; a source that fails is asked again after RETRY_MS.
export function scheduleIndexBuild(): void {
  const check = async (): Promise<void> => {
    if (symbolIndexOn() && !building && isOnline() && net.isOnline()) {
      const missing = publishing().filter((p) => listInfo(p.id).at === 0)
      if (missing.length === 0) return // a source added later is read by its first search
      const due = missing.filter((p) => mayRefresh(p, 0))
      if (due.length > 0) await download(due, 1)
    }
    setTimeout(() => void check(), BUILD_CHECK_MS).unref()
  }
  setTimeout(() => void check(), FIRST_BUILD_MS).unref()
}

// Empties the index and stops using it
export function deleteIndex(): SymbolIndexStatus {
  setAppSettings({ symbolIndex: 'off' })
  db?.transaction(() => {
    db?.run('DELETE FROM symbol_index')
    db?.run('DELETE FROM symbol_lists')
  })
  rows = null
  lists = new Map()
  arrays.clear()
  attempts.clear()
  errors.clear()
  return indexStatus()
}

const ROW_OVERHEAD = 30 // bytes of the numbers, headers and pages of a row, roughly
const sizeOf = (pid: string, r: Row): number =>
  [pid, r.symbol, r.name, r.exchange, r.type, r.quoteType, r.exchangeCode].reduce(
    (n, s) => n + (s?.length ?? 0),
    ROW_OVERHEAD
  )

export function indexStatus(): SymbolIndexStatus {
  const all = allRows()
  const sources = listProviders().flatMap((i): SymbolIndexSource[] => {
    const p = getProvider(i.id)
    const count = all.get(i.id)?.size ?? 0
    if (!p || INSTANT.has(p.id) || (count === 0 && !(p.symbolList && available(p)))) return []
    return [
      {
        id: p.id,
        name: p.name,
        count,
        at: listInfo(p.id).at || null,
        publishes: p.symbolList !== undefined,
        error: errors.get(p.id) ?? null
      }
    ]
  })
  return {
    mode: getAppSettings().symbolIndex,
    building,
    count: sources.reduce((n, s) => n + s.count, 0),
    bytes: [...all].reduce(
      (n, [pid, map]) => [...map.values()].reduce((m, r) => m + sizeOf(pid, r), n),
      0
    ),
    at: Math.max(0, ...sources.map((s) => s.at ?? 0)) || null,
    sources
  }
}
