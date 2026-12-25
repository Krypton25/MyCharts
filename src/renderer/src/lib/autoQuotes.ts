import { isOnline } from './online'
import type { QuoteResult } from '../../../shared/watchlists'
import { ONCHAIN_METRICS } from '../../../shared/onchain'
import { AUTO_LISTS, isSectionShown, type AutoEntry } from './autoWatchlists'
import { keyOf } from './watchlistState'

// Quotes of the Auto watchlists, kept while the app is open and shared by the lists, the "build the local database"
// banner and the background refresh. A quote read here costs no request: the lists open with their numbers.

interface Cached {
  q: Extract<QuoteResult, { ok: true }>
  at: number // ms
}

const cache = new Map<string, Cached>()
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())

export const getCachedQuote = (providerId: string, symbol: string): Cached | undefined =>
  cache.get(keyOf(providerId, symbol))

export function allCachedQuotes(): Record<string, QuoteResult> {
  const out: Record<string, QuoteResult> = {}
  for (const [k, c] of cache) out[k] = c.q
  return out
}

export function storeQuotes(quotes: QuoteResult[]): void {
  const now = Date.now()
  let any = false
  for (const q of quotes) {
    if (!q.ok) continue
    cache.set(keyOf(q.providerId, q.symbol), { q, at: now })
    any = true
  }
  if (any) emit()
}

export function subscribeQuotes(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

// Every ticker of the Auto lists that is shown (the categories ticked in each list), once each
export function autoEntries(sectionPrefs: Record<string, boolean>): AutoEntry[] {
  const seen = new Set<string>()
  const out: AutoEntry[] = []
  for (const l of AUTO_LISTS) {
    for (const s of l.sections) {
      if (!isSectionShown(l, s, sectionPrefs)) continue
      for (const e of s.items) {
        const k = keyOf(e.providerId, e.symbol)
        if (seen.has(k)) continue
        seen.add(k)
        out.push(e)
      }
    }
  }
  return out
}

const CHUNK = 8
const CHUNK_TIMEOUT_MS = 30_000

export interface Progress {
  n: number
  total: number
  source: string // what is being queried right now
}

// Fetches the quotes by small groups (the main process keeps the candles in its own cache, we keep the quotes)
export async function prefetchQuotes(
  entries: { providerId: string; symbol: string }[],
  opts: {
    maxAgeSec?: number
    onProgress?: (p: Progress) => void
    stopped?: () => boolean
    batch?: string
  } = {}
): Promise<void> {
  for (let i = 0; i < entries.length && !opts.stopped?.() && isOnline(); i += CHUNK) {
    const chunk = entries.slice(i, i + CHUNK)
    opts.onProgress?.({
      n: i,
      total: entries.length,
      source: [...new Set(chunk.map((c) => c.providerId))].join(', ')
    })
    const timeout = new Promise<null>((resolve) =>
      window.setTimeout(() => resolve(null), CHUNK_TIMEOUT_MS)
    )
    const res = await Promise.race([
      window.api.getQuotes({ items: chunk, maxAgeSec: opts.maxAgeSec, batch: opts.batch }),
      timeout
    ]).catch(() => null)
    if (res && res.ok) storeQuotes(res.quotes)
  }
  opts.onProgress?.({ n: entries.length, total: entries.length, source: '' })
}

// Bitcoin, market figures and the on-chain / macro series: what the ₿ panel reads. Each one goes into the cache of
// the main process, so the panel shows it without waiting.
export async function prefetchOnchain(
  opts: { onProgress?: (p: Progress) => void; stopped?: () => boolean } = {}
): Promise<void> {
  const api = window.api.onchain
  const quick: [string, () => Promise<unknown>][] = [
    ['Bitcoin', () => api.snapshot(true)],
    ['market', () => api.market(true)],
    ['ETF flows', () => api.etf(true)],
    ['liquidations', () => api.liqDaily(true)],
    ['liquidation heatmap', () => api.liqHeat(true)],
    ['altcoin season', () => api.altSeason()]
  ]
  const metrics = ONCHAIN_METRICS.filter((m) => !m.hidden)
  const total = quick.length + metrics.length
  let n = 0
  for (const [label, run] of quick) {
    if (opts.stopped?.() || !isOnline()) return
    opts.onProgress?.({ n, total, source: label })
    await run().catch(() => undefined)
    n++
  }
  for (const m of metrics) {
    if (opts.stopped?.() || !isOnline()) return
    opts.onProgress?.({ n, total, source: m.label })
    await api.series(m.id, 30).catch(() => undefined) // the whole series is stored, a month is enough here
    n++
  }
  opts.onProgress?.({ n: total, total, source: '' })
}
