import type {
  Candle,
  CandlesRequest,
  CandlesResponse,
  Timeframe,
  Warning
} from '../../shared/types'
import { isDbError } from '../db/sqlite'
import { servedOld } from '../oldCopy'
import type { DataProvider } from '../providers/types'
import type { CacheKey, CandleCache, Coverage } from './candleCache'

const INITIAL_CANDLES = 5000 // returned when a chart is opened
const OLDER_CANDLES = 2000 // returned per "load older history" request
const CATCH_UP_CANDLES = 20_000 // downloaded at most to join a series left for a while
const FRESH_SECONDS = 60 // no network request if the cache was refreshed less than this ago

const nowSec = (): number => Math.floor(Date.now() / 1000)

// Notices shown to the user next to the chart
function buildWarnings(provider: DataProvider, timeframe: Timeframe, offline: boolean): Warning[] {
  const warnings: Warning[] = []
  if (offline) warnings.push({ code: 'offline' })
  const days = provider.historyLimitDays?.(timeframe)
  if (days) warnings.push({ code: 'limitedHistory', days })
  return warnings
}

// No cache involved (cache unavailable, a derived timeframe such as 3M / 6M / Y, or the extended sessions)
export async function passthrough(
  provider: DataProvider,
  req: CandlesRequest,
  extendedHours = false
): Promise<CandlesResponse> {
  const initial = req.before === undefined
  const batch = await provider.getCandles(req.symbol, req.timeframe, {
    maxCandles: initial ? INITIAL_CANDLES : OLDER_CANDLES,
    before: req.before,
    extendedHours,
    background: req.background
  })
  return {
    ok: true,
    candles: batch.candles,
    hasMore: batch.hasMore,
    warnings: initial ? buildWarnings(provider, req.timeframe, false) : undefined,
    info: initial ? batch.info : undefined
  }
}

// A series marked as wrong by a migration: its full history is downloaded, then swapped in. The cached bars stay if the
// source fails (this throws) or answers with a shorter history (false).
const STALE_SLACK = 35 * 86400 // a monthly bar dated a month early
async function reloadStale(
  provider: DataProvider,
  cache: CandleCache,
  key: CacheKey,
  cov: Coverage
): Promise<boolean> {
  const full = await provider.getCandles(key.symbol, key.timeframe, { maxCandles: Infinity })
  if (full.candles.length === 0 || full.candles[0].time > cov.oldest + STALE_SLACK) return false
  if (full.info) cache.setSymbolInfo(key, full.info)
  cache.replace(key, full.candles, true)
  return true
}

// After a stock split the source divides its whole past, and only the latest bars are asked again: the older ones of the
// cache are brought to the same prices. The split shows in the finished bars received twice: all changed by the same
// ratio, which is a simple fraction (10:1, 3:2). A correction of a price or two is not one.
const OVERLAP = 6 // cached bars asked again at each update
const SPLIT_FROM = 0.04
const SAME = 0.005
function splitRatio(cached: Candle[], fresh: Candle[], newest: number): number | null {
  const now = new Map(fresh.map((c) => [c.time, c.close]))
  const ratios = cached
    .filter((c) => c.time < newest && c.close > 0 && now.has(c.time))
    .map((c) => (now.get(c.time) as number) / c.close)
  const r = ratios[0]
  if (ratios.length < 2 || !(r > 0) || Math.abs(r - 1) < SPLIT_FROM) return null
  if (ratios.some((x) => Math.abs(x / r - 1) > SAME)) return null
  for (let q = 1; q <= 20; q++) {
    const p = Math.round(r * q)
    if (p > 0 && Math.abs(p / q / r - 1) < SAME) return p / q
    const inv = Math.round(q / r)
    if (inv > 0 && Math.abs(q / inv / r - 1) < SAME) return q / inv
  }
  return r
}

// Asks the source for what is new since the last cached bar, and writes it once it is here: whatever happens, the bars
// already in the cache are not lost. Bars older than what the source still serves can only be here.
async function update(
  provider: DataProvider,
  cache: CandleCache,
  key: CacheKey,
  cov: Coverage,
  background?: boolean
): Promise<void> {
  const known = cache.readLatest(key, OVERLAP)
  const fresh = await provider.getCandles(key.symbol, key.timeframe, {
    since: known[0]?.time ?? cov.newest,
    maxCandles: CATCH_UP_CANDLES,
    background
  })
  if (fresh.info) cache.setSymbolInfo(key, fresh.info)
  const first = fresh.candles[0]
  const last = fresh.candles[fresh.candles.length - 1]
  // The bars in between can still be downloaded: the series starts again from the ones just received (older history comes
  // back as it is asked for). Otherwise they no longer exist anywhere, and what the cache holds is kept.
  const limited = (provider.historyLimitDays?.(key.timeframe) ?? null) !== null
  if (fresh.gap && first && !limited) return cache.replace(key, fresh.candles, false)
  const ratio = first ? splitRatio(known, fresh.candles, cov.newest) : null
  if (ratio !== null) cache.rescale(key, ratio) // before the fresh ones, which already have the new prices
  cache.storeCandles(key, fresh.candles)
  cache.touchNewest(key, last ? last.time : cov.newest)
}

// The same series asked several times at once (chart, watchlist, tab title, overview at the start) is one download
const running = new Map<string, Promise<unknown>>()
function once<T>(id: string, run: () => Promise<T>): Promise<T> {
  const same = running.get(id)
  if (same) return same as Promise<T>
  const job = run().finally(() => running.delete(id))
  running.set(id, job)
  return job
}
const seriesId = (key: CacheKey): string => `${key.providerId}|${key.symbol}|${key.timeframe}`

async function download(
  provider: DataProvider,
  cache: CandleCache,
  key: CacheKey,
  background?: boolean
): Promise<void> {
  const batch = await provider.getCandles(key.symbol, key.timeframe, {
    maxCandles: INITIAL_CANDLES,
    background
  })
  if (batch.info) cache.setSymbolInfo(key, batch.info)
  cache.replace(key, batch.candles, !batch.hasMore)
}

async function getInitial(
  provider: DataProvider,
  cache: CandleCache,
  key: CacheKey,
  freshSeconds: number,
  bars: number,
  background?: boolean
): Promise<CandlesResponse> {
  const cov = cache.getCoverage(key)
  let offline = false
  if (!cov) await once(seriesId(key), () => download(provider, cache, key, background))
  else {
    // A source that provides names but has none stored yet: ask once, even if the cache is fresh
    const needsInfo = provider.providesInfo === true && !cache.hasFullSymbolInfo(key)
    const stale = cache.isStale(key)
    if (nowSec() - cov.updatedAt > freshSeconds || needsInfo || stale)
      try {
        await once(seriesId(key), async () => {
          if (!(stale && (await reloadStale(provider, cache, key, cov))))
            await update(provider, cache, key, cov, background)
        })
      } catch (e) {
        if (isDbError(e)) throw e
        offline = true // offline or source down: we still show what we have
        console.warn(`[cache] ${seriesId(key)}: not updated,`, e instanceof Error ? e.message : e)
      }
  }

  const rows = cache.readLatest(key, bars)
  const now = cache.getCoverage(key)
  if (offline && now) servedOld(now.updatedAt * 1000)
  return {
    ok: true,
    candles: rows,
    hasMore: rows.length > 0 && now !== null && (rows[0].time > now.oldest || !now.complete),
    warnings: buildWarnings(provider, key.timeframe, offline),
    info: cache.getSymbolInfo(key)
  }
}

async function getOlder(
  provider: DataProvider,
  cache: CandleCache,
  key: CacheKey,
  before: number
): Promise<CandlesResponse> {
  const cov = cache.getCoverage(key)

  if (!cov || before < cov.oldest) {
    // Outside what we know about: plain request, nothing stored (it would leave a gap)
    return passthrough(provider, {
      providerId: key.providerId,
      symbol: key.symbol,
      timeframe: key.timeframe,
      before
    })
  }

  // 1. What the cache already has
  const rows = before > cov.oldest ? cache.readBefore(key, before, OLDER_CANDLES) : []
  if (rows.length >= OLDER_CANDLES) return { ok: true, candles: rows, hasMore: true }
  if (cov.complete) return { ok: true, candles: rows, hasMore: false }

  // 2. Cache exhausted: continue from the source, just before the oldest cached candle
  const batch = await provider.getCandles(key.symbol, key.timeframe, {
    maxCandles: OLDER_CANDLES,
    before: cov.oldest
  })
  cache.storeCandles(key, batch.candles)
  cache.extendOlder(
    key,
    batch.candles.length > 0 ? batch.candles[0].time : cov.oldest,
    !batch.hasMore
  )
  return { ok: true, candles: [...batch.candles, ...rows], hasMore: batch.hasMore }
}

// Bars stored without quote volume (before the cache kept it): the source is asked for the latest ones again, once per
// series and run of the app. Only bars inside the cached range are replaced, so the range stays contiguous.
const refilled = new Set<string>()
async function refillQuote(
  provider: DataProvider,
  cache: CandleCache,
  key: CacheKey,
  res: CandlesResponse
): Promise<CandlesResponse> {
  const id = seriesId(key)
  const cov = cache.getCoverage(key)
  if (!res.ok || !cov || refilled.has(id)) return res
  if (res.candles.every((c) => c.quoteVolume !== undefined)) return res
  refilled.add(id)
  try {
    const batch = await provider.getCandles(key.symbol, key.timeframe, {
      maxCandles: INITIAL_CANDLES
    })
    cache.storeCandles(
      key,
      batch.candles.filter((c) => c.time >= cov.oldest && c.time <= cov.newest)
    )
    return { ...res, candles: cache.readLatest(key, INITIAL_CANDLES) }
  } catch (e) {
    refilled.delete(id)
    console.warn(`[cache] ${id}: quote volume not loaded`, e)
    return res
  }
}

export async function getCandlesWithCache(
  provider: DataProvider,
  cache: CandleCache | null,
  req: CandlesRequest
): Promise<CandlesResponse> {
  if (!cache || provider.uncachedTimeframes?.includes(req.timeframe)) {
    return passthrough(provider, req)
  }
  const { before, quoteVolume, background } = req
  const key: CacheKey = {
    providerId: provider.id,
    symbol: req.symbol.toUpperCase(),
    timeframe: req.timeframe
  }
  try {
    if (before !== undefined)
      return await once(`${seriesId(key)}|${before}`, () => getOlder(provider, cache, key, before))
    const bars = Math.min(INITIAL_CANDLES, Math.max(1, Math.round(req.bars ?? INITIAL_CANDLES)))
    const age = Math.max(0, req.maxAgeSec ?? FRESH_SECONDS)
    const res = await getInitial(provider, cache, key, age, bars, background)
    return quoteVolume && provider.quoteVolume ? await refillQuote(provider, cache, key, res) : res
  } catch (e) {
    if (!isDbError(e)) throw e
    // disk full, damaged page: the candles are still there to download
    console.error('[cache] database error, read from the source:', e)
    return passthrough(provider, req)
  }
}
