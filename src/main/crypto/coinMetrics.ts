import { kvGet, kvSet } from '../cache/kvCache'
import { asArray, asNumber, asRecord } from '../../shared/values'
import { DAY, coinMetricsJson, dayOf } from './onchainCommon'

// Market cap of the coins, one value a day, from the community API of Coin Metrics (no key, data under CC BY-NC 4.0).
// One request gives the last days of every asset; the history of the biggest ones is read once, then completed.

export const HISTORY_FROM = Date.UTC(2019, 5, 22) / 1000 // first day most coins have
const METRICS = 'CapMrktEstUSD,PriceUSD'

export interface AssetCap {
  asset: string // id of Coin Metrics (tao_bittensor)
  symbol: string // TAO
  name: string
  day: number // the day of the figures, seconds
  cap: number
  price: number | null
}

const symbolOf = (asset: string): string => asset.split('_')[0].toUpperCase()

const NAMES_MS = 30 * 86400_000
async function names(): Promise<Record<string, string>> {
  const kept = kvGet<{ at: number; names: Record<string, string> }>('cm-names')
  if (kept && Date.now() - kept.at < NAMES_MS) return kept.names
  try {
    const list = asArray((await coinMetricsJson('/reference-data/assets?page_size=10000')).data)
    const found = Object.fromEntries(
      list.map(asRecord).map((x) => [String(x.asset), String(x.full_name ?? x.asset)])
    )
    kvSet('cm-names', { at: Date.now(), names: found })
    return found
  } catch {
    return kept?.names ?? {} // the ticker is shown instead
  }
}

// Asset, day and figures of each line of an answer, page after page
async function read(
  query: string,
  onPage: (rows: { asset: string; t: number; cap: number | null; price: number | null }[]) => void
): Promise<void> {
  let next: string | undefined = `/timeseries/asset-metrics?frequency=1d&page_size=10000&${query}`
  while (next !== undefined) {
    const raw = await coinMetricsJson(next)
    onPage(
      asArray(raw.data)
        .map(asRecord)
        .map((x) => ({
          asset: String(x.asset),
          t: dayOf(Date.parse(String(x.time)) / 1000),
          cap: asNumber(x.CapMrktEstUSD) ?? asNumber(x.CapMrktCurUSD),
          price: asNumber(x.PriceUSD)
        }))
    )
    next = typeof raw.next_page_url === 'string' ? raw.next_page_url : undefined
  }
}

const dayText = (sec: number): string => new Date(sec * 1000).toISOString().slice(0, 10)

// ---------- Last figures of every asset, the biggest first ----------
const TABLE_MS = 2 * 3600_000 // published once a day: looked at more often to have it soon after
const RETRY_MS = 5 * 60_000
const LAST_DAYS = 4
let table: { at: number; rows: AssetCap[] } | null = null
let tableJob: Promise<AssetCap[]> | null = null
let failedAt = 0

async function fetchTable(): Promise<AssetCap[]> {
  const last = new Map<string, AssetCap>()
  const known = await names()
  await read(
    `assets=*&metrics=${METRICS}&start_time=${dayText(Date.now() / 1000 - LAST_DAYS * DAY)}`,
    (rows) => {
      for (const { asset, t, cap, price } of rows)
        if (cap !== null && cap > 0 && t >= (last.get(asset)?.day ?? 0))
          last.set(asset, {
            asset,
            symbol: symbolOf(asset),
            name: known[asset] ?? symbolOf(asset),
            day: t,
            cap,
            price
          })
    }
  )
  // two assets of one ticker: the bigger one
  const seen = new Set<string>()
  const rows = [...last.values()]
    .sort((a, b) => b.cap - a.cap)
    .filter((x) => !seen.has(x.symbol) && seen.add(x.symbol))
  if (rows.length === 0) throw new Error('Coin Metrics: no market cap')
  return rows
}

export async function assetCaps(): Promise<AssetCap[]> {
  table ??= kvGet<{ at: number; rows: AssetCap[] }>('cm-table') ?? null
  if (table && Date.now() - table.at < TABLE_MS) return table.rows
  if (table && Date.now() - failedAt < RETRY_MS) return table.rows
  tableJob ??= fetchTable()
    .then((rows) => {
      table = { at: Date.now(), rows }
      kvSet('cm-table', table)
      return rows
    })
    .catch((e) => {
      failedAt = Date.now()
      if (table) return table.rows // the last known figures
      throw e
    })
    .finally(() => (tableJob = null))
  return tableJob
}

// ---------- History of the biggest assets ----------
// One number a day from the first one, in millions of dollars (0: no figure that day)
interface History {
  [asset: string]: { from: number; caps: number[] }
}
const HISTORY_KEY = 'cm-history'
const AT_ONCE = 25 // assets a request; about 40 000 lines, four or five pages
const lastDay = (h: History[string]): number => h.from + (h.caps.length - 1) * DAY

let progress: { done: number; total: number } | null = null
export const historyProgress = (): typeof progress => progress && { ...progress }

let historyJob: Promise<History> | null = null
async function complete(assets: AssetCap[]): Promise<History> {
  const kept = kvGet<History>(HISTORY_KEY) ?? {}
  const put = (asset: string, t: number, cap: number): void => {
    const h = (kept[asset] ??= { from: t, caps: [] })
    const i = Math.round((t - h.from) / DAY)
    if (i < 0) return
    while (h.caps.length < i) h.caps.push(0)
    h.caps[i] = Number((cap / 1e6).toPrecision(6))
  }
  const late = assets.filter((a) => !kept[a.asset] || lastDay(kept[a.asset]) < a.day)
  const fresh = late.filter((a) => !kept[a.asset])
  const behind = late.filter((a) => kept[a.asset])
  const jobs = [
    ...(behind.length > 0
      ? [{ list: behind, from: Math.min(...behind.map((a) => lastDay(kept[a.asset]))) }]
      : []),
    ...Array.from({ length: Math.ceil(fresh.length / AT_ONCE) }, (_, i) => ({
      list: fresh.slice(i * AT_ONCE, (i + 1) * AT_ONCE),
      from: HISTORY_FROM
    }))
  ]
  if (jobs.length === 0) return kept
  progress = { done: 0, total: late.length }
  try {
    for (const { list, from } of jobs) {
      // a group is kept whole or not at all: an interrupted one would look complete
      const got: [asset: string, t: number, cap: number][] = []
      await read(
        `assets=${list.map((a) => a.asset).join(',')}&metrics=CapMrktEstUSD&start_time=${dayText(from)}`,
        (rows) => {
          for (const { asset, t, cap } of rows)
            if (cap !== null && cap > 0) got.push([asset, t, cap])
        }
      )
      got.sort((a, b) => a[1] - b[1]).forEach((x) => put(...x))
      progress.done += list.length
    }
  } finally {
    progress = null
    kvSet(HISTORY_KEY, kept)
  }
  return kept
}

// Daily caps of these assets, in dollars, oldest first. A source that does not answer leaves what is kept.
export async function capHistories(assets: AssetCap[]): Promise<Map<string, [number, number][]>> {
  historyJob ??= complete(assets)
    .catch((e) => {
      const kept = kvGet<History>(HISTORY_KEY)
      if (kept && Object.keys(kept).length > 0) return kept
      throw e
    })
    .finally(() => (historyJob = null))
  const all = await historyJob
  return new Map(
    assets.flatMap(({ asset }): [string, [number, number][]][] => {
      const h = all[asset]
      if (!h) return []
      return [
        [
          asset,
          h.caps.flatMap((v, i): [number, number][] => (v > 0 ? [[h.from + i * DAY, v * 1e6]] : []))
        ]
      ]
    })
  )
}

export const forgetHistory = (): void => kvSet(HISTORY_KEY, {})

// ---------- Bitcoin and ether before that: price and market cap since their first day ----------
export interface EarlyDays {
  [symbol: string]: { price: [number, number][]; points: [number, number][] }
}
export async function earlyDays(): Promise<EarlyDays> {
  const kept = kvGet<EarlyDays>('cm-early')
  if (kept) return kept
  const out: EarlyDays = {}
  await read(
    `assets=btc,eth&metrics=CapMrktCurUSD,PriceUSD&start_time=2010-07-18&end_time=${dayText(HISTORY_FROM)}`,
    (rows) => {
      for (const { asset, t, cap, price } of rows) {
        const x = (out[symbolOf(asset)] ??= { price: [], points: [] })
        if (cap !== null && cap > 0) x.points.push([t, cap])
        if (price !== null && price > 0) x.price.push([t, price])
      }
    }
  )
  kvSet('cm-early', out)
  return out
}
