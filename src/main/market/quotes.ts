import { getProvider } from '../providers'
import type { CandleCache } from '../cache/candleCache'
import { getCandlesWithCache } from '../cache/cachedCandles'
import type { QuoteResult, QuotesRequest, QuotesResponse } from '../../shared/watchlists'
import { coinsBySymbol } from '../crypto/cryptoMarket'
import { EDITION } from '../../shared/edition'
import { sharesOf } from './shares'
import { coinBaseOf } from '../../shared/cryptoSymbol'
import type { Candle } from '../../shared/types'
import type { BatchPrice, QuoteExtra } from './quoteExtra'
import { isCancelled } from '../netGate'
import { errorText } from '../../shared/values'

const MAX_ITEMS = 500
const CONCURRENCY = 3 // symbols processed at the same time (the sources also queue their own requests)
const VOLUME_AVG_DAYS = 30
const MIN_AVG_DAYS = 5 // below this many previous days, the volume ratio is not meaningful

const BARS = 40 // daily candles a quote reads: a month and its average volume
const pct = (now: number, then: number | undefined): number | null =>
  then !== undefined && then !== 0 ? (now / then - 1) * 100 : null

// Close of the last candle at least `days` before the latest one (days of the calendar: a stock has five a week)
const closeBefore = (c: Candle[], days: number): number | undefined => {
  const at = c[c.length - 1].time - days * 86400
  return c.findLast((x) => x.time <= at)?.close
}

type Quote = Extract<QuoteResult, { ok: true }>

const averageVolume = (days: Candle[]): number => {
  const month = days.slice(-VOLUME_AVG_DAYS)
  return month.length >= MIN_AVG_DAYS ? month.reduce((s, x) => s + x.volume, 0) / month.length : 0
}

// Equities gives the prices of 50 symbols in one request, where the daily candles are one request each (two a second). The
// averages and the 7 and 30 days come from the candles already in the cache; without them, or once they are a few days
// old, the symbol goes through its candles. Stocks, funds and indices only: the session of a future or a currency is
// not dated in the same way in the two answers.
const BATCH_KINDS = new Set(['EQUITY', 'ETF', 'INDEX', 'MUTUALFUND'])
const HISTORY_MAX_AGE_SEC = 6 * 86400
function fromBatch(cache: CandleCache, symbol: string, p: BatchPrice | undefined): Quote | null {
  if (!p || !BATCH_KINDS.has(p.kind)) return null
  const key = { providerId: 'equities', symbol: symbol.toUpperCase(), timeframe: '1d' as const }
  const days = cache.readLatest(key, BARS).filter((c) => c.time < p.day)
  const newest = days[days.length - 1]
  if (!newest || p.day - newest.time > HISTORY_MAX_AGE_SEC) return null
  const all = [...days, { time: p.day, close: p.last } as Candle]
  const avg = averageVolume(days)
  return {
    ok: true,
    providerId: 'equities',
    symbol,
    last: p.last,
    changePct: pct(p.last, p.prevClose),
    volume: p.volume,
    volumePct30: avg > 0 ? (p.volume / avg) * 100 : null,
    time: p.day,
    change: p.last - p.prevClose,
    open: p.open,
    high: p.high,
    low: p.low,
    prevClose: p.prevClose,
    pct7d: pct(p.last, closeBefore(all, 7)),
    pct30d: pct(p.last, closeBefore(all, 30)),
    name: p.name,
    exchange: p.exchange,
    currency: p.currency,
    delayMin: getProvider('equities')?.delayMin?.(symbol, p.exchangeCode)
  }
}

// A quote is computed from the daily candles (cache first): no extra source request type needed.
async function quoteOne(
  cache: CandleCache | null,
  providerId: string,
  symbol: string,
  maxAgeSec?: number
): Promise<QuoteResult> {
  const fail = (error: string): QuoteResult => ({ ok: false, providerId, symbol, error })
  const provider = getProvider(providerId)
  if (!provider) return fail(`Unknown provider: ${providerId}`)
  if (!provider.timeframes.includes('1d')) return fail(`${provider.name} has no daily data`)
  try {
    const res = await getCandlesWithCache(provider, cache, {
      providerId,
      symbol,
      timeframe: '1d',
      maxAgeSec,
      bars: BARS,
      background: true
    })
    if (!res.ok) return fail(res.error)
    const c = res.candles
    const last = c[c.length - 1]
    if (!last) return fail('No data')
    const prev = c[c.length - 2]
    const avg = averageVolume(c.slice(0, -1))
    return {
      ok: true,
      providerId,
      symbol,
      last: last.close,
      changePct: pct(last.close, prev?.close),
      volume: last.volume,
      volumePct30: avg > 0 ? (last.volume / avg) * 100 : null,
      time: last.time,
      change: prev ? last.close - prev.close : null,
      open: last.open,
      high: last.high,
      low: last.low,
      prevClose: prev ? prev.close : null,
      // from the candles already in hand: no request, and it works for every source
      pct7d: pct(last.close, closeBefore(c, 7)),
      pct30d: pct(last.close, closeBefore(c, 30)),
      name: res.info?.name,
      exchange: res.info?.exchange,
      currency: res.info?.currency,
      delayMin: provider.delayMin?.(symbol, res.info?.exchangeCode),
      stale: res.warnings?.some((w) => w.code === 'offline') || undefined
    }
  } catch (e) {
    return fail(errorText(e))
  }
}

export async function getQuotes(
  cache: CandleCache | null,
  req: QuotesRequest,
  quoteExtras?: (symbols: string[], maxAgeMs?: number) => Promise<Record<string, QuoteExtra>>
): Promise<QuotesResponse> {
  const items = Array.isArray(req?.items) ? req.items.slice(0, MAX_ITEMS) : []
  const maxAge =
    typeof req?.maxAgeSec === 'number' && req.maxAgeSec >= 0 ? req.maxAgeSec : undefined
  const out: QuoteResult[] = new Array(items.length)
  const startedAt = Date.now()
  const batch = typeof req?.batch === 'string' ? req.batch : undefined
  const isEquities = (it: { providerId: string }): boolean => it.providerId === 'equities'
  const equitiesSymbols = [...new Set(items.filter(isEquities).map((it) => String(it.symbol)))]
  const extras =
    equitiesSymbols.length > 0 && quoteExtras
      ? await quoteExtras(
          equitiesSymbols,
          maxAge === undefined ? undefined : Math.max(5, maxAge) * 1000
        ).catch(() => ({}) as Record<string, QuoteExtra>)
      : {}
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      if (isCancelled(batch, startedAt)) break // Stop: nothing more is asked
      const i = next++
      const { providerId, symbol } = items[i]
      const quick =
        cache && isEquities(items[i]) ? fromBatch(cache, symbol, extras[symbol]?.price) : null
      out[i] = quick ?? (await quoteOne(cache, String(providerId), String(symbol), maxAge))
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, () => worker()))
  if (isCancelled(batch, startedAt)) return { ok: false, error: 'Cancelled' }
  // Market cap, fully diluted valuation, the hourly move and the extended session are not in the candles.
  // One batch per source covers the whole list, and only when one of those columns is shown.
  if (req?.wantMarketCap === true || req?.wantExtras === true) {
    const good = out.filter((q): q is Quote => q.ok)
    for (const q of good.filter(isEquities)) {
      const x = extras[q.symbol]
      if (!x) continue
      q.marketCap = x.marketCap
      q.extPct = x.extPct
      q.extPrice = x.extPrice ?? null
      q.extState = x.extState
    }
    // Stocks of the other sources: shares outstanding (SEC) times the price
    const stocks = good.filter(
      (q) => !isEquities(q) && [...EDITION.companySources, 'alpaca'].includes(q.providerId)
    )
    const shares =
      stocks.length > 0
        ? await sharesOf(stocks.map((q) => q.symbol)).catch(() => new Map<string, number>())
        : new Map<string, number>()
    for (const q of stocks) {
      const held = shares.get(q.symbol)
      if (held !== undefined) q.marketCap = held * q.last
    }
    const coinOf = (q: Quote): string | null =>
      isEquities(q) ? null : coinBaseOf(q.providerId, q.symbol) // null: a stock of Alpaca, not the coin of that name
    const others = good.filter((q) => coinOf(q) !== null)
    const coins = others.length > 0 ? await coinsBySymbol().catch(() => null) : null
    for (const q of others) {
      const coin = coins?.get(coinOf(q) as string)
      if (!coin) continue
      q.marketCap = coin.marketCap
      q.fdv = coin.fdv
      q.pct1h = coin.pct1h
      // the coin table knows the real 7 and 30 day moves: better than the candles of one exchange
      if (coin.pct7d !== null) q.pct7d = coin.pct7d
      if (coin.pct30d !== null) q.pct30d = coin.pct30d
    }
  }
  return { ok: true, quotes: out }
}
