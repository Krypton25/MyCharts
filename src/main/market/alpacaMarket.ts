import type { MoverList, MoverRow } from '../../shared/screener'
import type { OptionChain, OptionQuote } from '../../shared/marketExtras'
import type { NewsItem } from '../../shared/fundamentals'
import { ALPACA_DATA_URL, ALPACA_TRADING_URL, alpacaJson } from '../providers/alpaca'
import { asArray, asNumber, asRecord } from '../../shared/values'

// What the user's own Alpaca key gives besides the candles: rankings of the US market, option chains, headlines.
// Options come from the free « indicative » feed: late trades, and quotes that are close to the real ones, not the same.

const DAY = 86_400
const secondsOf = (day: unknown): number => Date.parse(`${String(day)}T00:00:00Z`) / 1000
const query = (values: Record<string, string>): string => new URLSearchParams(values).toString()

// Every page of a list, up to a limit
async function pages(url: string, values: Record<string, string>, max: number): Promise<unknown[]> {
  const found: unknown[] = []
  let token: unknown = undefined
  do {
    const page = asRecord(
      await alpacaJson(
        `${url}?${query({ ...values, ...(token ? { page_token: `${token}` } : {}) })}`
      )
    )
    found.push(page)
    token = page.next_page_token
  } while (token && found.length < max)
  return found
}

// Last price, day before, volume of the day (of the IEX exchange only: the free plan gives no other one live)
async function snapshots(symbols: string[]): Promise<Record<string, unknown>> {
  if (symbols.length === 0) return {}
  const answer = await alpacaJson(
    `${ALPACA_DATA_URL}/v2/stocks/snapshots?${query({ symbols: symbols.join(','), feed: 'iex' })}`
  )
  return asRecord(answer)
}

const row = (symbol: string, values: Partial<MoverRow>): MoverRow => ({
  providerId: 'alpaca',
  symbol,
  currency: 'USD',
  last: null,
  change: null,
  changePct: null,
  volume: null,
  volumePct30: null,
  ...values
})

export async function alpacaMovers(list: MoverList): Promise<MoverRow[]> {
  if (list === 'gainers' || list === 'losers') {
    const answer = asRecord(
      await alpacaJson(`${ALPACA_DATA_URL}/v1beta1/screener/stocks/movers?top=50`)
    )
    return asArray(answer[list])
      .map(asRecord)
      .map((x) =>
        row(String(x.symbol), {
          last: asNumber(x.price),
          change: asNumber(x.change),
          changePct: asNumber(x.percent_change)
        })
      )
  }
  const answer = asRecord(
    await alpacaJson(`${ALPACA_DATA_URL}/v1beta1/screener/stocks/most-actives?by=volume&top=100`)
  )
  const actives = asArray(answer.most_actives).map(asRecord)
  const prices = await snapshots(actives.map((x) => String(x.symbol)))
  return actives.map((x) => {
    const now = asRecord(prices[String(x.symbol)])
    const last = asNumber(asRecord(now.latestTrade).p) ?? asNumber(asRecord(now.dailyBar).c)
    const before = asNumber(asRecord(now.prevDailyBar).c)
    const change = last !== null && before ? last - before : null
    return row(String(x.symbol), {
      last,
      change,
      changePct: change !== null && before ? (change / before) * 100 : null,
      volume: asNumber(x.volume)
    })
  })
}

// ---- Options ----

interface Contract {
  symbol: string
  expiration: number
  strike: number
  call: boolean
  openInterest?: number
}
const CONTRACTS_KEPT_MS = 3600_000 // the open interest changes once a day
const YEARS_AHEAD = 3
const contracts = new Map<string, { at: number; value: Promise<Contract[]> }>()

async function readContracts(symbol: string): Promise<Contract[]> {
  const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10)
  const found = await pages(
    `${ALPACA_TRADING_URL}/v2/options/contracts`,
    {
      underlying_symbols: symbol,
      status: 'active',
      expiration_date_gte: day(Date.now()),
      expiration_date_lte: day(Date.now() + YEARS_AHEAD * 366 * DAY * 1000),
      limit: '10000'
    },
    6
  )
  return found
    .flatMap((page) => asArray(asRecord(page).option_contracts))
    .map(asRecord)
    .map((x) => ({
      symbol: String(x.symbol),
      expiration: secondsOf(x.expiration_date),
      strike: Number(x.strike_price),
      call: x.type === 'call',
      openInterest: x.open_interest === undefined ? undefined : Number(x.open_interest)
    }))
    .filter((c) => c.strike > 0 && Number.isFinite(c.expiration))
}

function contractsOf(symbol: string): Promise<Contract[]> {
  const hit = contracts.get(symbol)
  if (hit && Date.now() - hit.at < CONTRACTS_KEPT_MS) return hit.value
  const value = readContracts(symbol)
  contracts.clear() // one underlying at a time: a big one has ten thousand contracts
  contracts.set(symbol, { at: Date.now(), value })
  value.catch(() => contracts.delete(symbol))
  return value
}

export async function alpacaChain(symbol: string, expiration?: number): Promise<OptionChain> {
  const ticker = symbol.trim().toUpperCase()
  const [all, price] = await Promise.all([contractsOf(ticker), snapshots([ticker])])
  const expirations = [...new Set(all.map((c) => c.expiration))].sort((a, b) => a - b)
  if (expirations.length === 0) throw new Error(`No options for ${ticker}`)
  const chosen =
    expiration !== undefined && expirations.includes(expiration) ? expiration : expirations[0]
  const answers = await pages(
    `${ALPACA_DATA_URL}/v1beta1/options/snapshots/${encodeURIComponent(ticker)}`,
    {
      feed: 'indicative',
      expiration_date: new Date(chosen * 1000).toISOString().slice(0, 10),
      limit: '1000'
    },
    3
  )
  const live = new Map(
    answers.flatMap((page) => Object.entries(asRecord(asRecord(page).snapshots)))
  )
  const underlying = asRecord(price[ticker])
  const quoteOf = (c: Contract): OptionQuote => {
    const now = asRecord(live.get(c.symbol))
    const [trade, quote, today, before] = [
      now.latestTrade,
      now.latestQuote,
      now.dailyBar,
      now.prevDailyBar
    ].map(asRecord)
    const last = asNumber(trade.p) ?? undefined
    const close = asNumber(before.c)
    const change = last !== undefined && close ? last - close : undefined
    return {
      strike: c.strike,
      lastPrice: last,
      bid: asNumber(quote.bp) ?? undefined,
      ask: asNumber(quote.ap) ?? undefined,
      change,
      percentChange: change !== undefined && close ? (change / close) * 100 : undefined,
      volume: asNumber(today.v) ?? undefined,
      openInterest: c.openInterest,
      impliedVolatility: asNumber(now.impliedVolatility) ?? undefined,
      contractSymbol: c.symbol
    }
  }
  const side = (call: boolean): OptionQuote[] =>
    all
      .filter((c) => c.expiration === chosen && c.call === call)
      .sort((a, b) => a.strike - b.strike)
      .map(quoteOf)
  return {
    symbol,
    underlyingPrice:
      asNumber(asRecord(underlying.latestTrade).p) ??
      asNumber(asRecord(underlying.dailyBar).c) ??
      undefined,
    currency: 'USD',
    expirations,
    expiration: chosen,
    calls: side(true),
    puts: side(false)
  }
}

// ---- Headlines ----

// `symbol`: a US ticker, or a coin written BTCUSD
export async function alpacaNews(symbol: string, limit: number): Promise<NewsItem[]> {
  const answer = asRecord(
    await alpacaJson(
      `${ALPACA_DATA_URL}/v1beta1/news?${query({ symbols: symbol, limit: String(limit) })}`
    )
  )
  return asArray(answer.news)
    .map(asRecord)
    .filter((x) => /^https?:\/\//.test(String(x.url)))
    .map((x) => ({
      title: String(x.headline),
      url: String(x.url),
      publisher: String(x.source),
      time: Math.floor(Date.parse(String(x.created_at)) / 1000),
      summary: x.summary ? String(x.summary) : undefined
    }))
}
