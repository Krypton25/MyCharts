import { net } from 'electron'
import { constants, inflateRawSync } from 'zlib'
import { getJson } from '../providers/util'
import { asArray, asRecord } from '../../shared/values'
import { capCandles } from './cryptocap'
import { NODE_API } from './onchainServices'
import { balancedPrice, vddMultiple, type Row } from './onchainModels'
import {
  DAY,
  EXCHANGE_METRICS,
  alternative,
  binanceFutures,
  binanceSpot,
  bitstamp,
  bitviewSeries,
  byDay,
  dayOf,
  exchangeFlows,
  funding,
  num
} from './onchainCommon'

// Raw series of the ₿ panel, downloaded by family: one family = one source = the requests that bring all its series at
// once. The on-chain ones all come from Bitview. Their ids are those of the models (onchainModels.ts): cm. = price,
// supply and network, mp. = mining and fees, bd. = holders.

export type Family =
  | 'volatility'
  | 'options'
  | 'mempool'
  | 'cg'
  | 'exchanges'
  | 'ether'
  | 'caps'
  | 'bnfut'
  | 'funding'
  | 'bitstamp'
  | 'bnspot'
  | 'alternative'
  | 'bitview'
  | 'bd'

const PREFIX: Record<string, Family> = {
  cm: 'bitview',
  mp: 'bitview',
  bd: 'bitview',
  dr: 'options',
  cg: 'cg',
  cme: 'ether',
  cc: 'caps',
  ll: 'caps',
  bt: 'bitstamp',
  bk: 'bnspot',
  fg: 'alternative'
}
export function familyOf(rawId: string): Family {
  const p = rawId.slice(0, rawId.indexOf('.'))
  if (p === 'bn') return rawId === 'bn.funding' ? 'funding' : 'bnfut'
  if (EXCHANGE_METRICS.some((m) => rawId === `cm.${m}`)) return 'exchanges'
  if (rawId === 'dr.dvol') return 'volatility'
  if (rawId.startsWith('mp.mempool')) return 'mempool'
  const f = PREFIX[p]
  if (!f) throw new Error(`Unknown raw series: ${rawId}`)
  return f
}

const HOUR = 3600_000
// How long a download stays fresh
export const FAMILY_TTL: Record<Family, number> = {
  volatility: 6 * HOUR,
  options: 6 * HOUR,
  mempool: 2 * HOUR,
  cg: 24 * HOUR,
  exchanges: 12 * HOUR,
  ether: 12 * HOUR,
  caps: HOUR, // worked out by the app (cryptocap.ts)
  bnfut: HOUR,
  funding: 4 * HOUR,
  bitstamp: HOUR, // with bnspot: their difference is the premium
  bnspot: HOUR,
  alternative: 6 * HOUR,
  bitview: 12 * HOUR, // one value a day
  bd: 20 * HOUR
}

const same = (v: number): number => v
// raw id: the series of Bitview, its unit there to the unit of the models
const SERIES: Record<string, [series: string, unit: (v: number) => number]> = {
  'cm.PriceUSD': ['price', same],
  'cm.CapMrktCurUSD': ['market_cap', same],
  'cm.CapMVRVCur': ['mvrv', same],
  'cm.SplyCur': ['circulating_supply', same],
  'cm.IssTotNtv': ['subsidy', same],
  'cm.FeeTotNtv': ['fees', same],
  'cm.TxCnt': ['tx_count', same],
  'cm.AdrActCnt': ['active_address_count', same],
  'cm.HashRate': ['hashrate', (v) => v / 1e12], // H/s to TH/s
  'mp.difficulty': ['difficulty', same],
  'mp.blocktime': ['block_interval_avg_1w', (v) => v / 60], // seconds to minutes
  'mp.fee50': ['tx_effective_fee_rate_median', same],
  'mp.fee90': ['tx_effective_fee_rate_p90', same],
  'mp.feesBlockBtc': ['fees_avg_24h', same],
  'mp.feesBlockUsd': ['fees_avg_24h_usd', same],
  'bd.supply-profit': ['supply_in_profit', same],
  'bd.lth': ['age_over_6m_supply', same],
  'bd.sth': ['age_under_6m_supply', same],
  'bd.sth-realized-price': ['sth_realized_price', same],
  'bd.lth-realized-price': ['lth_realized_price', same],
  'bd.nupl-sth': ['sth_nupl', same],
  'bd.nupl-lth': ['lth_nupl', same],
  'bd.sopr': ['sopr_24h', same],
  'bd.cvdd': ['transferred_price', same],
  'bd.nrpl-usd': ['net_realized_pnl', same],
  'bd.rhodl-ratio': ['rhodl_ratio', same]
}
// Only read to work out the balanced price and the VDD multiple, not stored
const REALIZED = 'realized_price'
const VOCDD = 'vocdd'
// Zeros before the first market price (or the first block): not values
const POSITIVE = new Set([
  'cm.PriceUSD',
  'cm.CapMrktCurUSD',
  'cm.CapMVRVCur',
  'cm.HashRate',
  'mp.blocktime',
  'bd.sth-realized-price',
  'bd.lth-realized-price',
  'bd.cvdd',
  'bd.rhodl-ratio'
])

const AT_ONCE = 6
async function bitview(): Promise<Record<string, Row[]>> {
  const wanted = [...new Set([...Object.values(SERIES).map(([s]) => s), REALIZED, VOCDD])]
  const got = new Map<string, Row[]>()
  const left = [...wanted]
  const worker = async (): Promise<void> => {
    for (let x = left.shift(); x !== undefined; x = left.shift()) got.set(x, await bitviewSeries(x))
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
  const rows = (series: string): Row[] => got.get(series) ?? []
  return {
    ...Object.fromEntries(
      Object.entries(SERIES).map(([id, [series, unit]]) => [
        id,
        rows(series)
          .filter((r) => !POSITIVE.has(id) || r.v > 0)
          .map((r) => ({ t: r.t, v: unit(r.v) }))
      ])
    ),
    'bd.balanced-price': balancedPrice(rows(REALIZED), rows(VOCDD)),
    'bd.vdd-multiple': vddMultiple(rows(VOCDD), rows('circulating_supply'))
  }
}

// ---------- Implied volatility: the BVOL index of Binance, one file of 86 400 lines a day ----------
// The first value of a file (midnight UTC) closes the day before: the first two kilobytes are enough.
const BVOL_FROM = Date.UTC(2023, 5, 20) / 1000
const BVOL_AT_ONCE = 10
async function bvolAt(day: number): Promise<number | undefined> {
  const date = new Date(day * 1000).toISOString().slice(0, 10)
  const res = await net.fetch(
    `https://data.binance.vision/data/option/daily/BVOLIndex/BTCBVOLUSDT/BTCBVOLUSDT-BVOLIndex-${date}.zip`,
    { headers: { Range: 'bytes=0-2047' }, signal: AbortSignal.timeout(20_000) }
  )
  if (res.status === 404) return undefined // not published yet, or a day without a file
  if (!res.ok) throw new Error(`Binance: HTTP ${res.status}`)
  const zip = Buffer.from(await res.arrayBuffer())
  const start = 30 + zip.readUInt16LE(26) + zip.readUInt16LE(28)
  const [, first] = inflateRawSync(zip.subarray(start), { finishFlush: constants.Z_SYNC_FLUSH })
    .toString('utf8')
    .split('\n')
  return num(first?.split(',')[4])
}
async function volatility(last: number | undefined): Promise<Record<string, Row[]>> {
  const today = dayOf(Date.now() / 1000)
  const days: number[] = []
  for (let d = (last ?? BVOL_FROM - DAY) + 2 * DAY; d <= today; d += DAY) days.push(d)
  const rows: Row[] = []
  // cut off on the way: what comes before the first missing day is kept, the next refresh goes on from there
  let failed: { day: number; error: unknown } | null = null
  const worker = async (): Promise<void> => {
    for (let d = days.shift(); d !== undefined && !failed; d = days.shift()) {
      try {
        const v = await bvolAt(d)
        if (v !== undefined && v > 0) rows.push({ t: d - DAY, v })
      } catch (error) {
        failed = { day: d - DAY, error }
      }
    }
  }
  await Promise.all(Array.from({ length: BVOL_AT_ONCE }, worker))
  const missing = failed as { day: number; error: unknown } | null
  const kept = rows.filter((r) => !missing || r.t < missing.day).sort((a, b) => a.t - b.t)
  if (missing && kept.length === 0) throw missing.error
  return { 'dr.dvol': kept }
}

// ---------- Open interest of the bitcoin options of Binance, today ----------
const OPTIONS = 'https://eapi.binance.com/eapi/v1'
async function putCall(): Promise<Record<string, Row[]>> {
  const info = asRecord(await getJson(`${OPTIONS}/exchangeInfo`))
  const expiries = new Set(
    asArray(info.optionSymbols)
      .map((x) => String(asRecord(x).symbol).split('-'))
      .filter(([coin]) => coin === 'BTC')
      .map(([, expiry]) => expiry)
  )
  const lists = await Promise.all(
    [...expiries].map((x) => getJson(`${OPTIONS}/openInterest?underlyingAsset=BTC&expiration=${x}`))
  )
  const all = lists.flatMap(asArray).map(asRecord)
  const side = (letter: string): number =>
    all
      .filter((x) => String(x.symbol).endsWith(`-${letter}`))
      .reduce((sum, x) => sum + (num(x.sumOpenInterest) ?? 0), 0)
  const calls = side('C')
  if (calls <= 0) throw new Error('Binance: no open interest of the options')
  return { 'dr.pcr': [{ t: dayOf(Date.now() / 1000), v: side('P') / calls }] }
}

// ---------- Transactions waiting, now ----------
async function mempool(): Promise<Record<string, Row[]>> {
  const now = asRecord(await getJson(`${NODE_API}/mempool`))
  const t = dayOf(Date.now() / 1000)
  const [count, size] = [num(now.count), num(now.vsize)]
  if (count === undefined || size === undefined) throw new Error('Bitview: no mempool')
  return { 'mp.mempoolCount': [{ t, v: count }], 'mp.mempoolMB': [{ t, v: size / 1e6 }] }
}

// ---------- Average cost of the bitcoins of Strategy, from its quarterly reports (SEC) ----------
const STRATEGY = 'https://data.sec.gov/api/xbrl/companyconcept/CIK0001050446/us-gaap'
async function strategyCost(): Promise<Record<string, Row[]>> {
  const read = async (concept: string): Promise<Map<number, number>> => {
    const raw = asRecord(
      await getJson(`${STRATEGY}/${concept}.json`, {
        headers: { 'User-Agent': 'MyCharts personal-app' }
      })
    )
    return new Map(
      Object.values(asRecord(raw.units))
        .flatMap(asArray)
        .map(asRecord)
        .map((x) => [Date.parse(String(x.end)) / 1000, num(x.val) ?? 0])
    )
  }
  const cost = await read('CryptoAssetCost')
  const coins = await read('CryptoAssetNumberOfUnits')
  const quarters = [...cost]
    .flatMap(([t, usd]) => {
      const n = coins.get(t)
      return n ? [{ t, v: usd / n }] : []
    })
    .sort((a, b) => a.t - b.t)
  if (quarters.length === 0) throw new Error('SEC EDGAR: no cost for Strategy')
  // each report holds until the next one, five months at most: the year gives its own only in February
  const today = dayOf(Date.now() / 1000)
  const rows: Row[] = []
  let q = 0
  for (let t = quarters[0].t; t <= today; t += DAY) {
    while (quarters[q + 1] && quarters[q + 1].t <= t) q++
    if (t - quarters[q].t <= 150 * DAY) rows.push({ t, v: quarters[q].v })
  }
  return { 'cg.mstrCost': rows }
}

// Dominances and stablecoins, from the market cap indices
async function caps(): Promise<Record<string, Row[]>> {
  const closes = async (symbol: string): Promise<Row[]> =>
    byDay((await capCandles(symbol)).map((c) => ({ t: c.time, v: c.close })))
  const [btcd, stabled, stables] = await Promise.all(
    ['BTC.D', 'STABLE.C.D', 'STABLE.C'].map(closes)
  )
  return { 'cc.btcd': btcd, 'cc.stabled': stabled, 'll.stables': stables }
}

export async function fetchFamily(
  f: Exclude<Family, 'bd'>,
  lastT: (id: string) => number | undefined
): Promise<Record<string, Row[]>> {
  switch (f) {
    case 'volatility':
      return volatility(lastT('dr.dvol'))
    case 'options':
      return putCall()
    case 'mempool':
      return mempool()
    case 'cg':
      return strategyCost()
    case 'exchanges':
      return exchangeFlows('btc', 'cm')
    case 'ether':
      return exchangeFlows('eth', 'cme')
    case 'caps':
      return caps()
    case 'bnfut':
      return binanceFutures()
    case 'funding':
      return funding(lastT)
    case 'bitstamp':
      return bitstamp(lastT)
    case 'bnspot':
      return binanceSpot(lastT)
    case 'alternative':
      return alternative()
    case 'bitview':
      return bitview()
  }
}

// What only another source gives: nothing is completed, queued or listed in this edition
export const BACKFILL: Record<string, string> = {}
export const QUEUED_TEXT = 'Waiting for its turn'
export const BD_ENDPOINTS: { path: string }[] = []
export const fetchBitcoinData = async (path: string): Promise<Record<string, Row[]>> => {
  throw new Error(`Unknown series: ${path}`)
}
export const lastTreasuries = (): {
  total: number
  companies: { name: string; symbol: string; btc: number }[]
} | null => null
