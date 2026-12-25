import {
  FRESH_AGE_SEC,
  buildUniverse,
  capHistory,
  capReference,
  completeUniverse,
  countedCoins,
  fillProgress,
  forgetCaps,
  pairCandles,
  type Member,
  type Universe
} from './capUniverse'
import { NOT_COINS, STABLES } from '../../shared/cryptoSymbol'
import type { Candle } from '../../shared/types'
import type { CapsCheck, CapsStatus } from '../../shared/caps'
import type { AltSeason } from '../../shared/onchain'
import { errorText } from '../../shared/values'

// Told when the universe has been rebuilt with fresh prices (the cards and charts read again)
const updatedListeners = new Set<() => void>()
export function onCapsUpdated(cb: () => void): () => void {
  updatedListeners.add(cb)
  return () => updatedListeners.delete(cb)
}
const QUICK_AGE_SEC = 30 * 86400 // first build of a session: whatever the cache holds, no network for a pair it has

// Market capitalisation series, the way TradingView's CRYPTOCAP symbols work.
//
// Where the daily capitalisation of each coin comes from, and how approximate it is: capUniverse.ts, one version per
// edition. An aggregate (TOTAL and friends) is the sum of its members, bar by bar, open with open and close with close.
// Two coins rarely make their high at the same minute, so the wicks of an aggregate are indicative.
//
// Symbols, as on TradingView:
//   BTC, ETH, SOL…   capitalisation of that coin
//   TOTAL            every coin of the universe
//   TOTAL2           TOTAL without bitcoin
//   TOTAL3           TOTAL2 without ether
//   OTHERS           TOTAL without the ten biggest
//   TOTALE50 / E100  TOTAL without the fifty / the hundred biggest
//   STABLE.C         the stablecoins alone
//   …ES              the same, without the stablecoins (TOTALES, TOTAL2ES, TOTAL3ES, OTHERSES…)
//   ….D              share of TOTAL, in percent (BTC.D, TOTAL3ES.D, STABLE.C.D…)
//   …BTC             the same measured in bitcoin capitalisations (TOTAL3ESBTC, OTHERSBTC)

const SERIES_TTL_MS = 3600_000
const MIN_CAP_RANK = 1

export interface CapSymbolDef {
  symbol: string
  label: string
  about: string
}

// The ones offered as cards; any other coin symbol works too (BTC, SOL, LINK…), as does any of these with
// .D or BTC added to it.
export const CAP_SYMBOLS: CapSymbolDef[] = [
  {
    symbol: 'TOTAL',
    label: 'TOTAL',
    about: 'Capitalization of the whole market (the universe below).'
  },
  { symbol: 'TOTAL2', label: 'TOTAL2', about: 'The market without bitcoin.' },
  { symbol: 'TOTAL3', label: 'TOTAL3', about: 'The market without bitcoin and without ether.' },
  { symbol: 'OTHERS', label: 'OTHERS', about: 'Everything outside the ten biggest coins.' },
  { symbol: 'TOTALES', label: 'TOTALES', about: 'The whole market without the stablecoins.' },
  { symbol: 'TOTAL2ES', label: 'TOTAL2ES', about: 'Without bitcoin and without the stablecoins.' },
  { symbol: 'TOTAL3ES', label: 'TOTAL3ES', about: 'Without bitcoin, ether and the stablecoins.' },
  { symbol: 'TOTALE50', label: 'TOTALE50', about: 'Everything outside the fifty biggest coins.' },
  {
    symbol: 'TOTALE100',
    label: 'TOTALE100',
    about: 'Everything outside the hundred biggest coins.'
  },
  { symbol: 'STABLE.C', label: 'STABLE.C', about: 'The stablecoins alone.' },
  { symbol: 'BTC.D', label: 'BTC.D', about: 'Share of bitcoin in TOTAL, in percent.' },
  { symbol: 'ETH.D', label: 'ETH.D', about: 'Share of ether in TOTAL, in percent.' },
  { symbol: 'SOL.D', label: 'SOL.D', about: 'Share of solana in TOTAL, in percent.' },
  {
    symbol: 'STABLE.C.D',
    label: 'STABLE.C.D',
    about: 'Share of the stablecoins in TOTAL, in percent.'
  },
  { symbol: 'OTHERS.D', label: 'OTHERS.D', about: 'Share of the small caps in TOTAL, in percent.' },
  { symbol: 'TOTAL3ES.D', label: 'TOTAL3ES.D', about: 'Share of TOTAL3ES in TOTAL, in percent.' },
  {
    symbol: 'TOTAL3ESBTC',
    label: 'TOTAL3ESBTC',
    about: 'TOTAL3ES measured in bitcoin capitalizations.'
  },
  { symbol: 'OTHERSBTC', label: 'OTHERSBTC', about: 'OTHERS measured in bitcoin capitalizations.' },
  {
    symbol: 'ETHBTC',
    label: 'ETHBTC',
    about: 'Price of ether in bitcoin (Binance daily closes, worked out here).'
  },
  {
    symbol: 'BTCUSD',
    label: 'BTCUSD',
    about: 'Price of bitcoin in dollars, full history (Coin Metrics before 2017, then Binance).'
  },
  {
    symbol: 'ETHUSD',
    label: 'ETHUSD',
    about: 'Price of ether in dollars, full history (Coin Metrics before 2017, then Binance).'
  }
]

// Coins with years before the universe starts
const EARLY = new Set(['BTC', 'ETH'])
const seriesCache = new Map<string, { at: number; candles: Candle[] }>()

let universeCache: { at: number; members: Member[] } | null = null
let universeInflight: Promise<Member[]> | null = null
let refreshing = false

async function build(maxAgeSec: number): Promise<Universe> {
  const built = await buildUniverse(maxAgeSec)
  built.members.sort((a, b) => a.coin.rank - b.coin.rank)
  carryForward(built.members)
  return built
}

// A source that publishes a day late (Coin Metrics: yesterday's close, Tether included) left that coin out of the
// last bar, which then jumped: BTC.D read 65 % instead of 58 % (v3.14). A series that stops less than LAG_DAYS
// before the others is carried at its last close up to the last day. A longer stop is a real end (a delisting).
const LAG_DAYS = 5
function carryForward(members: Member[]): void {
  const last = Math.max(0, ...members.map((m) => m.candles[m.candles.length - 1]?.time ?? 0))
  for (const m of members) {
    const end = m.candles[m.candles.length - 1]
    if (!end || end.time >= last || last - end.time > LAG_DAYS * 86400) continue
    for (let t = end.time + 86400; t <= last; t += 86400) {
      m.candles.push({
        time: t,
        open: end.close,
        high: end.close,
        low: end.close,
        close: end.close,
        volume: 0
      })
    }
  }
}

// Fresh prices for every member, in the background; the series are then rebuilt and the listeners told
function refreshUniverse(): void {
  if (refreshing) return
  refreshing = true
  void build(FRESH_AGE_SEC)
    .then((built) => {
      if (built.members.length === 0) return
      universeCache = { at: Date.now(), members: built.members }
      seriesCache.clear()
      updatedListeners.forEach((l) => l())
      void completeUniverse(built, () => {
        universeCache = null
        seriesCache.clear()
      }).then((changed) => {
        if (!changed) return
        universeCache = universeCache ? { ...universeCache, at: 0 } : null // due: the next read rebuilds
        refreshAfterFill()
      })
    })
    .catch(() => undefined) // offline: the cached build stays
    .finally(() => {
      refreshing = false
    })
}

function refreshAfterFill(): void {
  setTimeout(() => refreshUniverse(), 1000) // after the current refresh has let go of its flag
}

// The first call of a session builds from what the cache holds (seconds instead of hundreds of requests) and
// refreshes in the background; after an hour the same happens again.
async function loadUniverse(): Promise<Member[]> {
  if (universeCache) {
    if (Date.now() - universeCache.at >= SERIES_TTL_MS) refreshUniverse()
    return universeCache.members
  }
  if (universeInflight) return universeInflight
  universeInflight = (async () => {
    const { members } = await build(QUICK_AGE_SEC)
    // marked old so the next hour of calls does not wait for the refresh below
    universeCache = { at: Date.now() - SERIES_TTL_MS, members }
    universeInflight = null
    refreshUniverse()
    return members
  })().catch((e) => {
    universeInflight = null
    throw e
  })
  return universeInflight
}

// Adds the series of several coins, day by day
function sum(members: Member[]): Candle[] {
  const acc = new Map<number, Candle>()
  for (const m of members) {
    for (const c of m.candles) {
      const at = acc.get(c.time)
      if (at === undefined) acc.set(c.time, { ...c })
      else {
        at.open += c.open
        at.high += c.high
        at.low += c.low
        at.close += c.close
      }
    }
  }
  return [...acc.values()].sort((a, b) => a.time - b.time)
}

// a / b, bar by bar, on the days both have (for .D and the BTC ratios)
function ratio(a: Candle[], b: Candle[], factor: number): Candle[] {
  const byTime = new Map(b.map((c) => [c.time, c]))
  const out: Candle[] = []
  for (const c of a) {
    const d = byTime.get(c.time)
    if (!d || d.close === 0 || d.open === 0 || d.high === 0 || d.low === 0) continue
    const [open, high, low, close] = [
      c.open / d.open,
      c.high / d.high,
      c.low / d.low,
      c.close / d.close
    ].map((v) => v * factor)
    // high / high and low / low are only an estimate of the wicks: the bar must still hold its open and its close
    out.push({
      time: c.time,
      open,
      high: Math.max(open, high, low, close),
      low: Math.min(open, high, low, close),
      close,
      volume: 0
    })
  }
  return out
}

const isStable = (m: Member): boolean => STABLES.has(m.coin.symbol)

// The members that make up a base symbol (no .D and no BTC suffix)
function select(members: Member[], base: string): Member[] | null {
  const noStable = (list: Member[]): Member[] => list.filter((m) => !isStable(m))
  const ranked = (from: number): Member[] => members.filter((m) => m.coin.rank > from)
  const without = (list: Member[], symbols: string[]): Member[] =>
    list.filter((m) => !symbols.includes(m.coin.symbol))
  switch (base) {
    case 'TOTAL':
      return members
    case 'TOTAL2':
      return without(members, ['BTC'])
    case 'TOTAL3':
      return without(members, ['BTC', 'ETH'])
    case 'OTHERS':
      return ranked(10)
    case 'TOTALE50':
      return ranked(50)
    case 'TOTALE100':
      return ranked(100)
    case 'STABLE.C':
      return members.filter(isStable)
    case 'TOTALES':
      return noStable(members)
    case 'TOTAL2ES':
      return noStable(without(members, ['BTC']))
    case 'TOTAL3ES':
      return noStable(without(members, ['BTC', 'ETH']))
    case 'OTHERSES':
      return noStable(ranked(10))
    case 'TOTALE50ES':
      return noStable(ranked(50))
    case 'TOTALE100ES':
      return noStable(ranked(100))
    default: {
      const coin = members.find((m) => m.coin.symbol === base && m.coin.rank >= MIN_CAP_RANK)
      return coin ? [coin] : null
    }
  }
}

// Reads a symbol: a base, possibly followed by BTC (measured in bitcoin) and/or .D (share of TOTAL). A coin whose own
// ticker ends in BTC (WBTC, CBBTC) is that coin.
function parse(
  symbol: string,
  isCoin: (ticker: string) => boolean
): { base: string; dominance: boolean; inBtc: boolean } {
  let s = symbol.trim().toUpperCase()
  let dominance = false
  let inBtc = false
  if (s.endsWith('.D')) {
    dominance = true
    s = s.slice(0, -2)
  }
  if (s !== 'BTC' && s.endsWith('BTC') && !isCoin(s)) {
    inBtc = true
    s = s.slice(0, -3)
  }
  return { base: s, dominance, inBtc }
}

// ---------- State, rebuild and check (Caps tab) ----------
export function capsStatus(): CapsStatus {
  return {
    building: universeInflight !== null,
    refreshing,
    filling: fillProgress(),
    members: universeCache?.members.length ?? 0,
    builtAt: universeCache && universeCache.at > 0 ? universeCache.at : null
  }
}

// Everything computed again from the start: universe, series, and the coins Coin Metrics did not know are asked
// again. The daily bars of the pairs stay in the candle cache (they do not depend on the method).
// full: every stored market cap history is forgotten and downloaded again (series that look corrupted)
export function rebuildCaps(full = false): void {
  universeCache = null
  seriesCache.clear()
  forgetCaps(full)
  void loadUniverse().catch(() => undefined)
}

// Altcoin Season Index (see shared/onchain.ts AltSeason): from the same daily bars as the indices
export async function altSeason(): Promise<AltSeason> {
  try {
    const members = await loadUniverse()
    const btc = members.find((m) => m.coin.symbol === 'BTC')
    if (!btc) return { ok: false, error: 'Bitcoin is missing from the universe' }
    const alts = members
      .filter((m) => m.coin.symbol !== 'BTC' && !isStable(m) && !NOT_COINS.has(m.coin.symbol))
      .slice(0, 50)
    // close of a coin at a given time (the last bar at or before it)
    const closeAt = (m: Member, t: number): number | null => {
      const c = m.candles
      let lo = 0
      let hi = c.length - 1
      let found = -1
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (c[mid].time <= t) {
          found = mid
          lo = mid + 1
        } else hi = mid - 1
      }
      return found >= 0 ? c[found].close : null
    }
    const end = btc.candles[btc.candles.length - 1]?.time ?? 0
    const at = (
      offsetDays: number
    ): {
      index: number
      beat: number
      count: number
      rows: { symbol: string; vsBtc: number }[]
    } | null => {
      const t1 = end - offsetDays * 86400
      const t0 = t1 - 90 * 86400
      const b0 = closeAt(btc, t0)
      const b1 = closeAt(btc, t1)
      if (!b0 || !b1) return null
      const btcRet = b1 / b0
      const rows: { symbol: string; vsBtc: number }[] = []
      for (const m of alts) {
        const a0 = closeAt(m, t0)
        const a1 = closeAt(m, t1)
        if (!a0 || !a1 || m.candles[0].time > t0) continue // too young to be compared over 90 days
        rows.push({ symbol: m.coin.symbol, vsBtc: (a1 / a0 / btcRet - 1) * 100 })
      }
      if (rows.length === 0) return null
      const beat = rows.filter((r) => r.vsBtc > 0).length
      return { index: Math.round((beat / rows.length) * 100), beat, count: rows.length, rows }
    }
    const now = at(0)
    if (!now) return { ok: false, error: 'Not enough history yet' }
    return {
      ok: true,
      index: now.index,
      beat: now.beat,
      count: now.count,
      history: { yesterday: at(1)?.index, week: at(7)?.index, month: at(30)?.index },
      best: [...now.rows].sort((a, b) => b.vsBtc - a.vsBtc).slice(0, 5)
    }
  } catch (e) {
    return { ok: false, error: errorText(e) }
  }
}

// Our TOTAL and dominances against the figures of the whole market when a source gives them, with the biggest coins that
// the sum lacks. TradingView sums the 125 biggest coins only, so it sits between the two.
export async function capsCheck(): Promise<CapsCheck> {
  try {
    const members = await loadUniverse()
    const lastOf = (list: Member[]): number =>
      list.reduce((a, m) => a + (m.candles[m.candles.length - 1]?.close ?? 0), 0)
    // only the members with a bar on the latest day count (a coin whose series stopped would lower the sum)
    const day = Math.max(...members.map((m) => m.candles[m.candles.length - 1]?.time ?? 0))
    const live = members.filter((m) => (m.candles[m.candles.length - 1]?.time ?? 0) === day)
    const total = lastOf(live)
    const share = (pred: (m: Member) => boolean): number =>
      total > 0 ? (lastOf(live.filter(pred)) / total) * 100 : 0
    const ours = {
      total,
      btcD: share((m) => m.coin.symbol === 'BTC'),
      ethD: share((m) => m.coin.symbol === 'ETH'),
      stableD: share(isStable),
      members: live.length
    }
    const inSum = new Set(live.map((m) => m.coin.id))
    const missing = (await countedCoins())
      .filter((c) => !inSum.has(c.id) && (c.marketCap ?? 0) > 0)
      .sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0))
      .slice(0, 12)
      .map((c) => ({ symbol: c.symbol, name: c.name, marketCap: c.marketCap ?? 0 }))
    // refused: our side and the missing coins are still shown
    const reference = await capReference().catch(() => undefined)
    return { ok: true, ours, reference, missing }
  } catch (e) {
    return { ok: false, error: errorText(e), missing: [] }
  }
}

// Daily series of a CRYPTOCAP symbol
export async function capCandles(symbol: string): Promise<Candle[]> {
  const key = symbol.trim().toUpperCase()
  const hit = seriesCache.get(key)
  if (hit && Date.now() - hit.at < SERIES_TTL_MS) return hit.candles
  if (key === 'ETHBTC') {
    // the price ratio, from the two USDT pairs (a ratio of the capitalisations would carry the supplies)
    const [eth, btc] = await Promise.all([pairCandles('ETHUSDT'), pairCandles('BTCUSDT')])
    const candles = ratio(eth, btc, 1)
    if (candles.length === 0) throw new Error('No data for ETHBTC')
    seriesCache.set(key, { at: Date.now(), candles })
    return candles
  }
  const usd = /^(BTC|ETH)USD$/.exec(key)
  if (usd) {
    // the price with its whole history: Binance daily candles, Coin Metrics prices for the years before
    const [pair, members] = await Promise.all([pairCandles(`${usd[1]}USDT`), loadUniverse()])
    const coin = members.find((m) => m.coin.symbol === usd[1])?.coin
    const first = pair[0]?.time ?? Infinity
    const early = coin ? (capHistory(coin, 'price') ?? []).filter((c) => c.time < first) : []
    const candles = [...early, ...pair]
    if (candles.length === 0) throw new Error(`No data for ${symbol}`)
    seriesCache.set(key, { at: Date.now(), candles })
    return candles
  }
  const members = await loadUniverse()
  const { base, dominance, inBtc } = parse(key, (x) => members.some((m) => m.coin.symbol === x))
  const picked = select(members, base)
  if (picked === null || picked.length === 0)
    throw new Error(`Unknown market cap symbol: ${symbol}`)
  let candles = sum(picked)
  // The coin alone (CRYPTOCAP:BTC, ETH): its years before the Binance pair, from Coin Metrics. Not in the totals
  // and dominances: the other coins have no history that old, BTC.D would read 99 % in 2016.
  const only = picked.length === 1 && !dominance && !inBtc ? picked[0].coin : null
  if (only && EARLY.has(only.symbol) && candles.length > 0) {
    const first = candles[0].time
    candles = [...(capHistory(only) ?? []).filter((c) => c.time < first), ...candles]
  }
  if (inBtc) {
    const btc = select(members, 'BTC')
    if (btc === null) throw new Error('No bitcoin series')
    candles = ratio(candles, sum(btc), 1)
  }
  if (dominance) candles = ratio(candles, sum(members), 100)
  if (candles.length === 0) throw new Error(`No data for ${symbol}`)
  seriesCache.set(key, { at: Date.now(), candles })
  return candles
}

// Every symbol the search can list: the ready-made ones, then the coins of the universe
export async function capSymbols(): Promise<{ symbol: string; name: string }[]> {
  const out = CAP_SYMBOLS.map((d) => ({ symbol: d.symbol, name: d.about }))
  const seen = new Set(out.map((o) => o.symbol))
  const add = (symbol: string, name: string): void => {
    if (seen.has(symbol)) return // BTC.D, ETH.D… are already ready-made indices
    seen.add(symbol)
    out.push({ symbol, name })
  }
  try {
    const coins = await countedCoins()
    for (const c of coins) {
      add(c.symbol, `${c.name} — market cap`)
      add(`${c.symbol}.D`, `${c.name} — share of TOTAL (%)`)
    }
  } catch {
    // the coin table is unreachable: the fixed list is still searchable
  }
  return out
}
