import { getKeys } from '../providers/keys'
import { COINALYZE_SERVICE, SERVICE_KEY_FIELDS } from '../providers/services'
import { getJson } from '../providers/util'
import type { BookSnapshot, LiqDaily, LiqHeatmap } from '../../shared/onchain'
import { VENUES, type VenueBook } from './orderBooks'
import { asRecord, errorText } from '../../shared/values'

// Bitcoin derivatives and order book data of the ₿ panel. Everything is cached (the sources are free and limited).

const num = (v: unknown): number => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : NaN
}

// ---------------------------------------------------------------------------------------------------------------
// Daily liquidations: Coinalyze (free account, API key). All the BTC perpetual markets are added up, in USD.
// 40 calls a minute per key: 1 call for the list of markets, then at most 2 for the history.
// ---------------------------------------------------------------------------------------------------------------
const COINALYZE = 'https://api.coinalyze.net/v1'
const COINALYZE_FIELDS = SERVICE_KEY_FIELDS
const LIQ_ATTRIBUTION = 'Liquidations: Coinalyze, coinalyze.net (all BTC perpetual markets, USD)'
let liqCache: { at: number; value: LiqDaily } | null = null

export async function liqDaily(force = false): Promise<LiqDaily> {
  if (!force && liqCache && Date.now() - liqCache.at < 3600_000) return liqCache.value
  const key = getKeys(COINALYZE_SERVICE, COINALYZE_FIELDS)
  if (!key)
    return {
      ok: false,
      needsKey: true,
      days: [],
      attribution: LIQ_ATTRIBUTION,
      error: 'No Coinalyze API key (free): Settings > Market data > Data sources'
    }
  const headers = { api_key: key.apiKey }
  try {
    const markets = (await getJson(`${COINALYZE}/future-markets`, { headers })) as unknown[]
    const symbols = markets
      .map(asRecord)
      .filter(
        (m) =>
          String(m.base_asset).toUpperCase() === 'BTC' &&
          m.is_perpetual === true &&
          typeof m.symbol === 'string'
      )
      .map((m) => String(m.symbol))
      .slice(0, 40)
    if (symbols.length === 0) throw new Error('No BTC perpetual market in the list of Coinalyze')
    const to = Math.floor(Date.now() / 1000)
    const from = to - 90 * 86400
    const perDay = new Map<number, { l: number; s: number }>()
    for (let i = 0; i < symbols.length; i += 20) {
      const params = new URLSearchParams({
        symbols: symbols.slice(i, i + 20).join(','),
        interval: 'daily',
        from: String(from),
        to: String(to),
        convert_to_usd: 'true'
      })
      const res = (await getJson(`${COINALYZE}/liquidation-history?${params}`, {
        headers
      })) as unknown[]
      for (const entry of res) {
        const history = asRecord(entry).history
        if (!Array.isArray(history)) continue
        for (const h of history) {
          const r = asRecord(h)
          const t = num(r.t)
          if (!Number.isFinite(t)) continue
          const day = Math.floor(t / 86400) * 86400
          const cur = perDay.get(day) ?? { l: 0, s: 0 }
          cur.l += Number.isFinite(num(r.l)) ? num(r.l) : 0
          cur.s += Number.isFinite(num(r.s)) ? num(r.s) : 0
          perDay.set(day, cur)
        }
      }
    }
    const days = [...perDay.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([t, v]) => ({
        date: new Date(t * 1000).toISOString().slice(0, 10),
        long: v.l,
        short: v.s
      }))
    if (days.length === 0) throw new Error('No liquidation data returned')
    const value: LiqDaily = {
      ok: true,
      days,
      markets: symbols.length,
      attribution: LIQ_ATTRIBUTION
    }
    liqCache = { at: Date.now(), value }
    return value
  } catch (e) {
    const msg = errorText(e)
    if (liqCache) return { ...liqCache.value, error: msg } // what we had
    return {
      ok: false,
      error: /401/.test(msg) ? 'Coinalyze refused the API key (401)' : msg,
      days: [],
      attribution: LIQ_ATTRIBUTION
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Liquidation heatmap, estimated (no free source publishes the real one).
// For each hour: the growth of the open interest is a pile of new positions opened around the typical price of the
// hour. They are split between longs and shorts with the long/short account ratio, and spread over leverages. A long
// opened at p with leverage L is wiped out near p·(1 − 1/L + maintenance margin) (a short: p·(1 + 1/L − margin)).
// A level stays until the price trades through it; when the open interest falls, the levels still standing shrink in
// the same proportion (positions closed).
// ---------------------------------------------------------------------------------------------------------------
const FAPI = 'https://fapi.binance.com'
const LEVERAGES: [number, number][] = [
  [5, 0.2],
  [10, 0.3],
  [25, 0.25],
  [50, 0.15],
  [100, 0.1]
]
const MAINT = 0.005
const HEAT_BARS = 480 // 20 days of hourly bars
let heatCache: { at: number; value: LiqHeatmap } | null = null

export async function liqHeatmap(force = false): Promise<LiqHeatmap> {
  if (!force && heatCache && Date.now() - heatCache.at < 890_000) return heatCache.value
  try {
    const q = (path: string, extra: Record<string, string>): Promise<unknown> =>
      getJson(
        `${FAPI}${path}?${new URLSearchParams({ symbol: 'BTCUSDT', limit: String(HEAT_BARS), ...extra })}`
      )
    const [klines, oiRaw, lsRaw] = await Promise.all([
      q('/fapi/v1/klines', { interval: '1h' }),
      q('/futures/data/openInterestHist', { period: '1h' }),
      q('/futures/data/globalLongShortAccountRatio', { period: '1h' }).catch(() => [])
    ])
    const bars = (klines as unknown[][]).map((k) => ({
      t: Math.floor(num(k[0]) / 1000),
      o: num(k[1]),
      h: num(k[2]),
      l: num(k[3]),
      c: num(k[4])
    }))
    if (bars.length < 10) throw new Error('Not enough hourly bars')
    // open interest (USD) and long share of the accounts, by hour (the hour the bar opens)
    const oiBy = new Map<number, number>()
    for (const r of oiRaw as unknown[]) {
      const x = asRecord(r)
      const t = Math.floor(num(x.timestamp) / 3600_000) * 3600
      if (Number.isFinite(t) && Number.isFinite(num(x.sumOpenInterestValue)))
        oiBy.set(t, num(x.sumOpenInterestValue))
    }
    const lsBy = new Map<number, number>()
    for (const r of lsRaw as unknown[]) {
      const x = asRecord(r)
      const t = Math.floor(num(x.timestamp) / 3600_000) * 3600
      if (Number.isFinite(t) && Number.isFinite(num(x.longAccount))) lsBy.set(t, num(x.longAccount))
    }
    if (oiBy.size < 10) throw new Error('No open interest history')
    const mid = bars[bars.length - 1].c
    const step = Math.max(10, Math.round((mid * 0.0015) / 10) * 10) // a level is 0.15 % of the price high
    type Live = { price: number; usd: number; side: 'long' | 'short'; x0: number }
    const live = new Map<string, Live>()
    const segs: LiqHeatmap['segs'] = []
    let prevOi: number | null = null
    const flush = (lv: Live, x1: number): void => {
      if (lv.usd >= 1e5) segs.push({ x0: lv.x0, x1, price: lv.price, usd: lv.usd, side: lv.side })
    }
    bars.forEach((b, i) => {
      // oi at the close of this bar is stamped with the next hour in some answers: take the nearest one
      const oi = oiBy.get(b.t) ?? oiBy.get(b.t + 3600)
      if (oi !== undefined && prevOi !== null) {
        const delta = oi - prevOi
        if (delta > 0) {
          const typical = (b.h + b.l + b.c) / 3
          const longShare = lsBy.get(b.t) ?? lsBy.get(b.t + 3600) ?? 0.5
          for (const [lev, w] of LEVERAGES) {
            for (const side of ['long', 'short'] as const) {
              const share = side === 'long' ? longShare : 1 - longShare
              const usd = delta * w * share
              const liq =
                side === 'long' ? typical * (1 - 1 / lev + MAINT) : typical * (1 + 1 / lev - MAINT)
              const price = Math.round(liq / step) * step
              const k = `${side}:${price}:${i}`
              const cur = live.get(k)
              if (cur) cur.usd += usd
              else live.set(k, { price, usd, side, x0: i })
            }
          }
        } else if (delta < 0 && prevOi > 0) {
          const f = Math.max(0, oi / prevOi)
          for (const lv of live.values()) lv.usd *= f
        }
      }
      if (oi !== undefined) prevOi = oi
      // levels the price traded through are consumed at this bar
      for (const [k, lv] of live) {
        const hit = lv.side === 'long' ? b.l <= lv.price : b.h >= lv.price
        if (hit && lv.x0 < i) {
          flush(lv, i)
          live.delete(k)
        }
      }
    })
    for (const lv of live.values()) flush(lv, bars.length - 1)
    const value: LiqHeatmap = {
      ok: true,
      bars,
      segs,
      step,
      asOf: Date.now(),
      note: 'Estimate from the open interest and long/short ratio of Binance futures (BTCUSDT, 1 h, 20 days). Like every liquidation heatmap, it is a model, not exchange data: no exchange publishes where positions would be liquidated, so leverages are assumed (5x to 100x).'
    }
    heatCache = { at: Date.now(), value }
    return value
  } catch (e) {
    const msg = errorText(e)
    if (heatCache) return { ...heatCache.value, error: msg }
    return { ok: false, error: msg, bars: [], segs: [], step: 0, asOf: Date.now(), note: '' }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Order book: the exchanges of orderBooks.ts, added up.
// ---------------------------------------------------------------------------------------------------------------
const BOOK_RANGE_PCT = 0.5
const BOOK_BUCKETS = 50
let bookCache: { at: number; value: BookSnapshot } | null = null

export async function orderBook(force = false): Promise<BookSnapshot> {
  if (!force && bookCache && Date.now() - bookCache.at < 15_000) return bookCache.value
  const results = await Promise.all(
    VENUES.map(async (v) => ({
      name: v.name,
      res: await v.load().then(
        (b) => ({ ok: true as const, b }),
        (e: unknown) => ({ ok: false as const, error: errorText(e) })
      )
    }))
  )
  const good = results.filter(
    (r): r is { name: string; res: { ok: true; b: VenueBook } } =>
      r.res.ok && r.res.b.bids.length > 0 && r.res.b.asks.length > 0
  )
  const venues: BookSnapshot['venues'] = results.map((r) => {
    if (!r.res.ok) return { name: r.name, ok: false, error: r.res.error }
    const { bids, asks } = r.res.b
    if (bids.length === 0 || asks.length === 0)
      return { name: r.name, ok: false, error: 'Empty book' }
    return {
      name: r.name,
      ok: true,
      bestBid: Math.max(...bids.map((l) => l[0])),
      bestAsk: Math.min(...asks.map((l) => l[0]))
    }
  })
  if (good.length === 0) {
    if (bookCache) return { ...bookCache.value, error: 'No exchange answered', venues }
    return {
      ok: false,
      error: 'No exchange answered',
      asOf: Date.now(),
      rangePct: BOOK_RANGE_PCT,
      bids: [],
      asks: [],
      venues
    }
  }
  const mids = good
    .map(
      (g) =>
        (Math.max(...g.res.b.bids.map((l) => l[0])) + Math.min(...g.res.b.asks.map((l) => l[0]))) /
        2
    )
    .sort((a, b) => a - b)
  const mid = mids[Math.floor(mids.length / 2)]
  const bucket = (mid * (BOOK_RANGE_PCT / 100)) / BOOK_BUCKETS
  const bidBins = new Array<number>(BOOK_BUCKETS).fill(0)
  const askBins = new Array<number>(BOOK_BUCKETS).fill(0)
  for (const g of good) {
    const venue = venues.find((v) => v.name === g.name)
    let bidBtc = 0
    let askBtc = 0
    for (const [p, q] of g.res.b.bids) {
      const k = Math.floor((mid - p) / bucket)
      if (k >= 0 && k < BOOK_BUCKETS) {
        bidBins[k] += q
        bidBtc += q
      }
    }
    for (const [p, q] of g.res.b.asks) {
      const k = Math.floor((p - mid) / bucket)
      if (k >= 0 && k < BOOK_BUCKETS) {
        askBins[k] += q
        askBtc += q
      }
    }
    if (venue) {
      venue.bidBtc = bidBtc
      venue.askBtc = askBtc
    }
  }
  const cum = (bins: number[], dir: 1 | -1): { price: number; cum: number }[] => {
    let c = 0
    return bins.map((q, k) => {
      c += q
      return { price: mid + dir * (k + 1) * bucket, cum: c }
    })
  }
  const value: BookSnapshot = {
    ok: true,
    asOf: Date.now(),
    mid,
    rangePct: BOOK_RANGE_PCT,
    bids: cum(bidBins, -1),
    asks: cum(askBins, 1),
    venues
  }
  bookCache = { at: Date.now(), value }
  return value
}
