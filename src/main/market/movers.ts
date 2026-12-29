import { getJson } from '../providers/util'
import { getProvider } from '../providers'
import { keyChanges } from '../providers/keys'
import { getCandlesWithCache } from '../cache/cachedCandles'
import { stockMovers } from './stockMovers'
import type { CandleCache } from '../cache/candleCache'
import {
  MAX_MOVER_ROWS,
  type MoverList,
  type MoverRow,
  type MoversRequest,
  type MoversResponse
} from '../../shared/screener'
import { isCryptoSource } from '../../shared/logos'
import { binanceJson } from '../providers/binance'
import { asNumber, asRecord, errorText } from '../../shared/values'

// Lists of the most active symbols of a market, in one request per market:
//   crypto / futures : Binance returns every pair at once
//   the others       : stockMovers.ts
// Nothing here goes through the candle cache except the 30-day volume, which is only filled for the series
// already stored (no extra request, and "–" when we do not know).

const TTL_MS = 20_000 // the same list asked again within that time is served from memory
const DEFAULT_LIMIT = 50
const ENRICH_MAX = 400 // rows whose 30-day volume we look up in the cache

const cacheMem = new Map<
  string,
  { at: number; rows: MoverRow[]; universe: number; note?: string; day?: number }
>()

const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)

// Leveraged tokens move 3x and would fill every list
const LEVERAGED = /(UP|DOWN|BULL|BEAR)USDT$/

// Binance keeps answering for the pairs it stopped (status BREAK in exchangeInfo), with the figures of their last day.
// The same answer tells them apart, without the 2 MB exchangeInfo request: an empty order book (bid and ask at 0, spot
// only) or a last trade hours before the latest one of the market (a quiet live pair: under half an hour).
const STOPPED_MS = 3 * 3_600_000
const isStopped = (x: Record<string, unknown>, latest: number): boolean =>
  (asNumber(x.bidPrice) === 0 && asNumber(x.askPrice) === 0) ||
  latest - (asNumber(x.closeTime) ?? 0) > STOPPED_MS

function binanceRows(raw: unknown, providerId: string): MoverRow[] {
  const rows: MoverRow[] = []
  const pairs = (Array.isArray(raw) ? raw : []).map(asRecord)
  const latest = pairs.reduce((m, x) => Math.max(m, asNumber(x.closeTime) ?? 0), 0)
  for (const x of pairs) {
    if (isStopped(x, latest)) continue
    const symbol = str(x.symbol)
    if (!symbol || !symbol.endsWith('USDT') || LEVERAGED.test(symbol)) continue
    const last = asNumber(x.lastPrice)
    const volume = asNumber(x.quoteVolume)
    if (last === null || last <= 0 || volume === null || volume <= 0) continue // dead pair
    rows.push({
      providerId,
      symbol,
      currency: 'USDT',
      last,
      change: asNumber(x.priceChange),
      changePct: asNumber(x.priceChangePercent),
      volume,
      volumePct30: null
    })
  }
  return rows
}

// Volume of the last day against the average of the 30 before it, from the cache only
function volumeRatio(cache: CandleCache, row: MoverRow): number | null {
  const candles = cache.readLatest(
    { providerId: row.providerId, symbol: row.symbol, timeframe: '1d' },
    31
  )
  if (candles.length < 10) return null
  const last = candles[candles.length - 1]
  // stored a while ago: the ratio of that day is not today's (a stock has none on a long weekend)
  const maxAge = (isCryptoSource(row.providerId) ? 2 : 5) * 86400
  if (Date.now() / 1000 - last.time > maxAge) return null
  const before = candles.slice(0, -1)
  const avg = before.reduce((s, c) => s + c.volume, 0) / before.length
  return avg > 0 ? (last.volume / avg) * 100 : null
}

function rank(rows: MoverRow[], list: MoverList): MoverRow[] {
  const by = (f: (r: MoverRow) => number | null, dir: 1 | -1): MoverRow[] =>
    rows.filter((r) => f(r) !== null).sort((a, b) => ((f(b) as number) - (f(a) as number)) * dir)
  // A market where nothing rises has no gainers: a loss has no place in that list
  if (list === 'gainers') return by((r) => r.changePct, 1).filter((r) => (r.changePct ?? 0) > 0)
  if (list === 'losers') return by((r) => r.changePct, -1).filter((r) => (r.changePct ?? 0) < 0)
  if (list === 'volumeChange') return by((r) => r.volumePct30, 1)
  return by((r) => r.volume, 1)
}

async function fetchUniverse(
  req: MoversRequest
): Promise<{ rows: MoverRow[]; note?: string; day?: number }> {
  switch (req.assetClass) {
    case 'crypto':
      return {
        rows: binanceRows(await binanceJson('/api/v3/ticker/24hr'), 'binance')
      }
    case 'futures':
      return {
        rows: binanceRows(
          await getJson('https://fapi.binance.com/fapi/v1/ticker/24hr'),
          'binancefutures'
        )
      }
    default:
      return stockMovers(req)
  }
}

// The 30-day ratio for symbols the cache does not have yet: their daily candles are downloaded (and kept, so
// it is free afterwards). One request per symbol, four at a time, asked for explicitly by the user.
export async function enrichVolume(
  cache: CandleCache | null,
  items: { providerId: string; symbol: string }[]
): Promise<{ ok: true; ratios: Record<string, number | null> } | { ok: false; error: string }> {
  if (!cache) return { ok: false, error: 'The cache is not available' }
  const list = items.slice(0, 80)
  const ratios: Record<string, number | null> = {}
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < list.length) {
      const it = list[next++]
      const key = `${it.providerId}|${it.symbol}`
      const known = volumeRatio(cache, it as MoverRow)
      if (known !== null) {
        ratios[key] = known
        continue
      }
      try {
        const provider = getProvider(it.providerId)
        if (!provider || !provider.timeframes.includes('1d')) {
          ratios[key] = null
          continue
        }
        await getCandlesWithCache(provider, cache, {
          providerId: it.providerId,
          symbol: it.symbol,
          timeframe: '1d',
          bars: 31,
          background: true
        })
        ratios[key] = volumeRatio(cache, it as MoverRow)
      } catch {
        ratios[key] = null // the source refused: shown as unknown, never guessed
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, () => worker()))
  return { ok: true, ratios }
}

export async function getMovers(
  cache: CandleCache | null,
  req: MoversRequest
): Promise<MoversResponse> {
  const limit = Math.max(1, Math.min(MAX_MOVER_ROWS, Math.round(req.limit ?? DEFAULT_LIMIT)))
  const key = `${req.assetClass}|${req.list}|${req.region ?? ''}|${keyChanges()}`
  try {
    let hit = cacheMem.get(key)
    if (!hit || Date.now() - hit.at > TTL_MS) {
      const { rows, note, day } = await fetchUniverse(req)
      hit = { at: Date.now(), rows, universe: rows.length, note, day }
      cacheMem.set(key, hit)
    }
    let rows = hit.rows
    // The 30-day ratio comes from the cache: for that list every row needs it, elsewhere only the rows shown
    if (cache) {
      if (req.list === 'volumeChange') {
        rows = (rows.some((r) => r.volumePct30 !== null) ? rows : rows.slice(0, ENRICH_MAX)).map(
          (r) => ({ ...r, volumePct30: r.volumePct30 ?? volumeRatio(cache, r) })
        )
      } else {
        const ranked = rank(rows, req.list).slice(0, limit)
        return {
          ok: true,
          asOf: hit.at,
          universe: hit.universe,
          note: hit.note,
          day: hit.day,
          rows: ranked.map((r) => ({ ...r, volumePct30: r.volumePct30 ?? volumeRatio(cache, r) }))
        }
      }
    }
    return {
      ok: true,
      asOf: hit.at,
      universe: hit.universe,
      note: hit.note,
      day: hit.day,
      rows: rank(rows, req.list).slice(0, limit)
    }
  } catch (e) {
    return { ok: false, error: errorText(e) }
  }
}
