import { getJson } from '../providers/util'
import { binanceJson } from '../providers/binance'
import { robotSeries } from '../providers/dataRepo'
import type { Row } from './onchainModels'
import { asArray, asNumber, asRecord } from '../../shared/values'

// Raw series of the ₿ panel that every edition reads (the others: onchainSources.ts, one version per edition)

export const DAY = 86400
export const num = (v: unknown): number | undefined => asNumber(v) ?? undefined
export const dayOf = (sec: number): number => Math.floor(sec / DAY) * DAY
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

// Several observations a day: the last one of each day is kept
export function byDay(points: { t: number; v: number | undefined }[]): Row[] {
  const m = new Map<number, number>()
  for (const p of [...points].sort((a, b) => a.t - b.t))
    if (p.v !== undefined && Number.isFinite(p.v)) m.set(dayOf(p.t), p.v)
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ t, v }))
}

// ---------- Coin Metrics community API (data under CC BY-NC 4.0): about ten requests every six seconds ----------
const CM_GAP_MS = 700
let cmQueue: Promise<unknown> = Promise.resolve()
// One request at a time. `path`: from the version, or the address of the next page the API gives
export function coinMetricsJson(path: string): Promise<Record<string, unknown>> {
  const url = path.startsWith('https:') ? path : `https://community-api.coinmetrics.io/v4${path}`
  const asked = cmQueue.then(() => getJson(url, {}, 60_000)).then(asRecord)
  cmQueue = asked.catch(() => undefined).then(() => sleep(CM_GAP_MS))
  return asked
}

// Coins held on the exchanges, sent there and withdrawn, one value a day (published for bitcoin and ether only)
export const EXCHANGE_METRICS = ['SplyExNtv', 'FlowInExNtv', 'FlowOutExNtv']
export async function exchangeFlows(asset: string, prefix: string): Promise<Record<string, Row[]>> {
  const raw = await coinMetricsJson(
    `/timeseries/asset-metrics?assets=${asset}&metrics=${EXCHANGE_METRICS.join(',')}&frequency=1d&page_size=10000&start_time=2010-07-18`
  )
  const list = asArray(raw.data).map(asRecord)
  if (list.length === 0) throw new Error('Coin Metrics: no exchange flow')
  return Object.fromEntries(
    EXCHANGE_METRICS.map((m) => [
      `${prefix}.${m}`,
      byDay(list.map((x) => ({ t: Date.parse(String(x.time)) / 1000, v: num(x[m]) })))
    ])
  )
}

// ---------- Binance futures statistics (30 days served; the stored days add up over time) ----------
// The years before: the robot keeps the first value of each day of the archives of Binance (tools/iex-robot)
// Once a day: the rest of the time, the last thirty days are enough.
let pastRead = 0
const pastIsKept = (): boolean => Date.now() - pastRead < DAY * 1000
async function pastFutures(): Promise<Record<string, Row[]>> {
  if (pastIsKept()) return {}
  const days = await robotSeries('btc-futures')
  pastRead = Date.now()
  const column = (i: number): Row[] => byDay(days.map(({ t, values }) => ({ t, v: values[i] })))
  return { 'bn.oiBtc': column(0), 'bn.oiUsd': column(1), 'bn.lsr': column(2) }
}
// Bought by market orders over sold: in the daily candles, since 2019
const TAKER_PAGES = 2 // of 1500 days
async function takerRatio(): Promise<Row[]> {
  const url = 'https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=1d'
  const today = dayOf(Date.now() / 1000)
  const [pages, limit] = pastIsKept() ? [1, 30] : [TAKER_PAGES, 1500]
  const answers = await Promise.all(
    Array.from({ length: pages }, (_, i) =>
      getJson(`${url}&limit=${limit}&endTime=${(today - i * limit * DAY) * 1000 - 1}`)
    )
  )
  return byDay(
    answers
      .flatMap(asArray)
      .map(asArray)
      .map((k) => {
        const [volume, bought] = [num(k[5]) ?? 0, num(k[9]) ?? 0]
        const ratio = volume > bought ? bought / (volume - bought) : undefined
        return { t: Number(k[0]) / 1000, v: ratio }
      })
  )
}
export async function binanceFutures(): Promise<Record<string, Row[]>> {
  const F = 'https://fapi.binance.com/futures/data'
  const q = 'symbol=BTCUSDT&period=1d&limit=30'
  const [taker, past, oi, lsr, bq, bp] = await Promise.allSettled([
    takerRatio(), // before the past is marked as read
    pastFutures(),
    getJson(`${F}/openInterestHist?${q}`),
    getJson(`${F}/globalLongShortAccountRatio?${q}`),
    getJson(`${F}/basis?pair=BTCUSDT&contractType=CURRENT_QUARTER&period=1d&limit=30`),
    getJson(`${F}/basis?pair=BTCUSDT&contractType=PERPETUAL&period=1d&limit=30`)
  ])
  const rows = (
    r: PromiseSettledResult<unknown>,
    f: (x: Record<string, unknown>) => number | undefined
  ): Row[] =>
    r.status === 'fulfilled'
      ? byDay(
          asArray(r.value)
            .map(asRecord)
            .map((x) => ({ t: (num(x.timestamp) ?? 0) / 1000, v: f(x) }))
        )
      : []
  const since = (id: string, recent: Row[]): Row[] => [
    ...((past.status === 'fulfilled' && past.value[id]) || []),
    ...recent // the last word on the days both have
  ]
  const out: Record<string, Row[]> = {
    'bn.oiBtc': since(
      'bn.oiBtc',
      rows(oi, (x) => num(x.sumOpenInterest))
    ),
    'bn.oiUsd': since(
      'bn.oiUsd',
      rows(oi, (x) => num(x.sumOpenInterestValue))
    ),
    'bn.lsr': since(
      'bn.lsr',
      rows(lsr, (x) => num(x.longShortRatio))
    ),
    'bn.taker': taker.status === 'fulfilled' ? taker.value : [],
    'bn.basisQ': rows(bq, (x) => {
      const v = num(x.annualizedBasisRate)
      return v === undefined ? undefined : v * 100
    }),
    'bn.basisP': rows(bp, (x) => {
      const v = num(x.basisRate)
      return v === undefined ? undefined : v * 100
    })
  }
  if (Object.values(out).every((r) => r.length === 0))
    throw new Error('Binance futures statistics did not answer')
  return out
}

// ---------- Binance funding history, since September 2019 (sum of the day, in %) ----------
export async function funding(
  lastT: (id: string) => number | undefined
): Promise<Record<string, Row[]>> {
  const last = lastT('bn.funding')
  let start = (last !== undefined ? dayOf(last - 2 * DAY) : Date.UTC(2019, 8, 10) / 1000) * 1000
  const sums = new Map<number, number>()
  for (let page = 0; page < 12; page++) {
    const list = asArray(
      await getJson(
        `https://fapi.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=1000&startTime=${start}`
      )
    ).map(asRecord)
    for (const x of list) {
      const t = num(x.fundingTime)
      const v = num(x.fundingRate)
      if (t === undefined || v === undefined) continue
      const d = dayOf(t / 1000)
      sums.set(d, (sums.get(d) ?? 0) + v * 100)
    }
    if (list.length < 1000) break
    start = (num(list[list.length - 1].fundingTime) ?? Date.now()) + 1
  }
  return {
    'bn.funding': [...sums.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ t, v }))
  }
}

// ---------- Bitstamp BTC/USD daily closes (1,000 days a request), from the first day of BTCUSDT on Binance ----------
export async function bitstamp(
  lastT: (id: string) => number | undefined
): Promise<Record<string, Row[]>> {
  const last = lastT('bt.close')
  let from = last !== undefined ? dayOf(last - 3 * DAY) : Date.UTC(2017, 7, 17) / 1000
  const now = Date.now() / 1000
  const pts: { t: number; v: number | undefined }[] = []
  for (let i = 0; i < 16 && from < now; i++) {
    const url = `https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=86400&limit=1000&start=${from}`
    const page = asArray(asRecord(asRecord(await getJson(url)).data).ohlc).map(asRecord)
    for (const c of page) pts.push({ t: num(c.timestamp) ?? 0, v: num(c.close) })
    from += 1000 * DAY
    await sleep(250)
  }
  return { 'bt.close': byDay(pts) }
}

// ---------- Binance spot daily candles: BTCUSDT close and taker volume delta, ETHBTC close (since 2017) ----------
type Kline = unknown[]
async function dailyKlines(
  symbol: string,
  last: number | undefined,
  first: number
): Promise<Kline[]> {
  let start = (last !== undefined ? dayOf(last - 3 * DAY) : first) * 1000
  const out: Kline[] = []
  for (let page = 0; page < 6; page++) {
    const list = asArray(
      await binanceJson(`/api/v3/klines?symbol=${symbol}&interval=1d&limit=1000&startTime=${start}`)
    ).map(asArray)
    out.push(...list)
    if (list.length < 1000) break
    start = (num(list[list.length - 1][0]) ?? Date.now()) + DAY * 1000
  }
  return out
}
const klineDay = (k: Kline): number => dayOf((num(k[0]) ?? 0) / 1000)

export async function binanceSpot(
  lastT: (id: string) => number | undefined
): Promise<Record<string, Row[]>> {
  const btc = await dailyKlines('BTCUSDT', lastT('bk.close'), Date.UTC(2017, 7, 17) / 1000)
  const eth = await dailyKlines('ETHBTC', lastT('bk.ethbtc'), Date.UTC(2017, 6, 14) / 1000)
  const close = (list: Kline[]): Row[] =>
    list.flatMap((k) => {
      const c = num(k[4])
      return c === undefined ? [] : [{ t: klineDay(k), v: c }]
    })
  const delta = btc.flatMap((k) => {
    const vol = num(k[5])
    const buy = num(k[9])
    return vol === undefined || buy === undefined ? [] : [{ t: klineDay(k), v: 2 * buy - vol }]
  })
  return { 'bk.close': close(btc), 'bk.delta': delta, 'bk.ethbtc': close(eth) }
}

// ---------- alternative.me Fear & Greed (since 2018) ----------
export async function alternative(): Promise<Record<string, Row[]>> {
  const list = asArray(
    asRecord(await getJson('https://api.alternative.me/fng/?limit=0&format=json')).data
  ).map(asRecord)
  return { 'fg.value': byDay(list.map((x) => ({ t: num(x.timestamp) ?? 0, v: num(x.value) }))) }
}

// ---------- Bitview (its own node, whole history, no key, no rate limit; data under CC BY 4.0) ----------
// One value a day since 2009-01-01, by position. The day under way is left out: its value still moves.
export async function bitviewSeries(series: string): Promise<Row[]> {
  const today = dayOf(Date.now() / 1000)
  const raw = asRecord(await getJson(`https://bitview.space/api/series/${series}/day1`, {}, 60_000))
  const start = num(raw.start)
  if (raw.index !== 'day1' || start === undefined)
    throw new Error(`Bitview: unexpected answer for ${series}`)
  const day0 = Date.UTC(2009, 0, 1) / 1000 + start * DAY
  const rows = byDay(asArray(raw.data).map((v, i) => ({ t: day0 + i * DAY, v: num(v) })))
  if (rows.length === 0) throw new Error(`Bitview: no value for ${series}`)
  return rows.filter((r) => r.t < today)
}
