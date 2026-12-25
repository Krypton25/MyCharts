import { HYPERLIQUID, tradfiBase, tradfiSymbol, TRADFI_NAMES } from '../../shared/hyperliquid'
import { barSeconds } from '../../shared/timeframes'
import type { Candle, SymbolMatch, Timeframe } from '../../shared/types'
import { fromDaily } from './aggregate'
import { listSearch } from './listSearch'
import type { CandleBatch, DataProvider, GetCandlesOptions } from './types'
import { getJson, HttpError, TokenBucket, UnknownSymbolError } from './util'

// Hyperliquid: perpetual contracts traded on a blockchain, coins and also US stocks, indices, metals and currencies, at
// any hour. Public endpoint, no key. It serves the latest 5000 candles of each timeframe.
// Its other markets list the same names with little trading: left out.

const API = 'https://api.hyperliquid.xyz/info'
const KEPT = 5000
// 1200 points a minute: 20 for a request, 1 more for each 60 candles received. A token is worth 20 points.
const budget = new TokenBucket(18, 30_000)

async function info(body: object): Promise<unknown> {
  await budget.take()
  return getJson(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
}

type Row = { t: number; o: string; h: string; l: string; c: string; v: string }
const toCandle = (r: Row): Candle => ({
  time: Math.floor(r.t / 1000),
  open: Number(r.o),
  high: Number(r.h),
  low: Number(r.l),
  close: Number(r.c),
  volume: Number(r.v)
})

// The name used there: "xyz:NVDA", or the coin; thousands of a coin have a small k (kPEPE)
const nameThere = (symbol: string): string => {
  const base = tradfiBase(symbol)
  return base ? `xyz:${base}` : symbol.replace(/^K(?=PEPE|SHIB|BONK|LUNC|FLOKI|DOGS|NEIRO)/, 'k')
}

const NATIVE: Timeframe[] = ['1m', '5m', '15m', '30m', '1h', '2h', '4h', '12h', '1d']

const lists = listSearch({
  download,
  matches: (m, { market }) => !market || (market === 'tradfi') === (tradfiBase(m.symbol) !== null),
  rank: (items, query) => {
    const q = query.trim().toUpperCase()
    const tier = (m: SymbolMatch): number =>
      m.symbol.startsWith(q) ? 0 : m.symbol.includes(q) ? 1 : 2
    return items
      .filter((m) => m.symbol.includes(q) || m.name?.toUpperCase().includes(q))
      .sort((a, b) => tier(a) - tier(b) || a.symbol.length - b.symbol.length)
  }
})

// One request holds all that is kept
async function candlesOf(
  symbol: string,
  interval: Timeframe,
  { before, since, maxCandles = KEPT }: GetCandlesOptions
): Promise<CandleBatch> {
  const now = Math.floor(Date.now() / 1000)
  const bar = barSeconds(interval) ?? 60
  const end = before === undefined ? now : before - 1
  const oldest = now - KEPT * bar
  const start = Math.max(oldest, since ?? end - Math.min(maxCandles, KEPT) * bar)
  if (start > end) return { candles: [], hasMore: false }
  const req = {
    coin: nameThere(symbol),
    interval,
    startTime: start * 1000,
    endTime: end * 1000 + 999
  }
  let rows: Row[]
  try {
    rows = ((await info({ type: 'candleSnapshot', req })) ?? []) as Row[]
  } catch (e) {
    // an unknown name is answered by a server error, without a word
    if (e instanceof HttpError && e.status === 500 && !(await isListed(symbol)))
      throw new UnknownSymbolError(`Unknown symbol: ${symbol}`)
    throw e
  }
  for (let i = 60; i < rows.length; i += 1200) void budget.take() // paid by the next requests
  return {
    candles: rows.map(toCandle),
    hasMore: since === undefined && rows.length > 0 && start > oldest,
    gap: since !== undefined && since < start
  }
}

interface Listed {
  name: string
  isDelisted?: boolean
}
// The contracts of a market that trade; a listed one may never have
async function contracts(dex: string): Promise<string[]> {
  const [meta, state] = (await info({ type: 'metaAndAssetCtxs', dex })) as [
    { universe: Listed[] },
    { openInterest: string }[]
  ]
  return meta.universe
    .filter((c, i) => !c.isDelisted && Number(state[i]?.openInterest) > 0)
    .map((c) => c.name)
}
async function download(): Promise<SymbolMatch[]> {
  const [coins, tradfi] = await Promise.all([contracts(''), contracts('xyz')])
  const match = (symbol: string, name: string): SymbolMatch => ({
    symbol,
    name,
    exchange: 'Hyperliquid',
    type: 'Perpetual',
    quoteType: 'USD'
  })
  return [
    ...coins.map((c) => match(c.toUpperCase(), `${c} / USD Perpetual`)),
    ...tradfi.map((c) => {
      const base = c.slice(c.indexOf(':') + 1).toUpperCase()
      return match(tradfiSymbol(base), `${TRADFI_NAMES[base] ?? base} Perpetual`)
    })
  ]
}
const isListed = async (symbol: string): Promise<boolean> =>
  (await lists.symbolList.load().catch(() => [])).some((m) => m.symbol === symbol)

// Its weeks start on Thursday and its months last 30 days: both are made here from the days
export const hyperliquid: DataProvider = {
  id: HYPERLIQUID,
  name: 'Hyperliquid',
  timeframes: [...NATIVE, '1w', '1M'],
  historyLimitDays: (tf) => (KEPT * (barSeconds(NATIVE.includes(tf) ? tf : '1d') ?? 60)) / 86_400,
  searchFilters: [
    {
      id: 'market',
      label: 'Market',
      options: [
        { value: '', label: 'All' },
        { value: 'crypto', label: 'Crypto' },
        { value: 'tradfi', label: 'Stocks, indices, metals' }
      ]
    }
  ],
  ...lists,
  async getCandles(symbol, timeframe, options = {}) {
    const name = symbol.toUpperCase()
    if (NATIVE.includes(timeframe)) return candlesOf(name, timeframe, options)
    const { before, since } = options
    const { candles } = await candlesOf(name, '1d', { before })
    return {
      candles: fromDaily(candles, timeframe).filter((c) => since === undefined || c.time >= since),
      hasMore: false
    }
  }
}
