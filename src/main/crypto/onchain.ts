import { createHash } from 'crypto'
import { getJson } from '../providers/util'
import type { Db } from '../db/sqlite'
import {
  ONCHAIN_METRICS,
  onchainMetric,
  type MarketSnapshot,
  type OnchainSeries,
  type OnchainSeriesResponse,
  type OnchainSnapshot,
  type Treasuries
} from '../../shared/onchain'
import { CALCS, productionCost, withBackfill, type Row } from './onchainModels'
import { MARKET_STEPS, NETWORK_STEPS, NODE_API } from './onchainServices'
import {
  BACKFILL,
  BD_ENDPOINTS,
  FAMILY_TTL,
  QUEUED_TEXT,
  familyOf,
  fetchBitcoinData,
  fetchFamily,
  lastTreasuries,
  type Family
} from './onchainSources'
import { OfflineError, UnreachableError, isOnline } from '../netGate'
import { onCapsUpdated } from './cryptocap'
import { asNumber, asRecord, errorText } from '../../shared/values'

// The ₿ panel. Network state (snapshot) and crypto market (market) are read live; the daily series are raw series
// downloaded by family (main/crypto/onchainSources.ts) and kept in the `onchain` table, then worked out into the panel's
// series (main/crypto/onchainModels.ts). A source with a daily quota (15 requests a day, 10 an hour) goes through a queue:
// its endpoints, the oldest first, at most 12 a day, one every 6.5 minutes.

const SNAPSHOT_TTL_MS = 5 * 60_000 - 10_000 // a little less than the refresh of the panel
const RETRY_MS = 60_000 // some sources did not answer, or the network was cut
const HALVING_INTERVAL = 210_000
const BD_DAILY_CAP = 12 // the free plan allows 15 a day: some margin for retries
const BD_SPACING_MS = 6.5 * 60_000 // and 10 an hour
const FAMILY_RETRY_MS = 10 * 60_000 // a family that failed is asked again after this

// The answer for a caller that may already hold the points (shared/onchain.ts). Nothing is remembered about the callers:
// any number of them can ask at once, each with its own tag.
export function withTag(res: OnchainSeries, have: unknown): OnchainSeriesResponse {
  if (!res.ok) return res
  const { points, fetchedAt, stale, due } = res
  const numbers = Float64Array.from(points.flatMap((p) => [p.t, p.v]))
  const tag = createHash('sha256').update(numbers).digest('base64url').slice(0, 22)
  return have === tag ? { ok: true, same: true, fetchedAt, stale, due } : { ...res, tag }
}

let snapshotCache: { until: number; value: OnchainSnapshot } | null = null
let marketCache: { until: number; value: MarketSnapshot } | null = null
const num = (v: unknown): number | undefined => asNumber(v) ?? undefined

export class OnchainStore {
  constructor(private readonly db: Db) {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS onchain (
        metric TEXT NOT NULL,
        t      INTEGER NOT NULL,
        v      REAL NOT NULL,
        PRIMARY KEY (metric, t)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS onchain_meta (
        metric    TEXT PRIMARY KEY,
        fetchedAt INTEGER NOT NULL,
        error     TEXT
      );
    `)
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS onchain_quota (day TEXT PRIMARY KEY, n INTEGER NOT NULL)'
    )
    setTimeout(() => void this.bdTick(), 20_000)
    setInterval(() => void this.bdTick(), 60_000)
    // the dominances are copied from the CryptoCap indices: a rebuild of those makes the copy due
    onCapsUpdated(() => this.setMeta('fam:caps', 0))
  }

  private bdBusy = false
  private readonly inflight = new Map<Family, Promise<void>>()
  private readonly memo = new Map<string, { key: string; rows: Row[] }>()

  private rows(metric: string): Row[] {
    return this.db.all<Row>('SELECT t, v FROM onchain WHERE metric = ? ORDER BY t', metric)
  }

  private meta(key: string): { fetchedAt: number; error: string | null } {
    return (
      this.db.get<{ fetchedAt: number; error: string | null }>(
        'SELECT fetchedAt, error FROM onchain_meta WHERE metric = ?',
        key
      ) ?? { fetchedAt: 0, error: null }
    )
  }

  private setMeta(key: string, fetchedAt: number, error: string | null = null): void {
    this.db.run(
      'INSERT OR REPLACE INTO onchain_meta (metric, fetchedAt, error) VALUES (?, ?, ?)',
      key,
      fetchedAt,
      error
    )
  }

  private lastT(metric: string): number | undefined {
    return (
      this.db.get<{ t: number | null }>('SELECT MAX(t) AS t FROM onchain WHERE metric = ?', metric)
        ?.t ?? undefined
    )
  }

  // Rows are replaced day by day and never removed: series with a short history (futures statistics) grow
  private writeMany(data: Record<string, Row[]>): void {
    const now = Date.now()
    this.db.transaction(() => {
      for (const [metric, points] of Object.entries(data)) {
        if (points.length === 0) continue
        for (const p of points)
          this.db.run(
            'INSERT OR REPLACE INTO onchain (metric, t, v) VALUES (?, ?, ?)',
            metric,
            p.t,
            p.v
          )
        this.setMeta(metric, now)
      }
    })
  }

  // One download of a family at a time; a fresh family is not asked again
  // `force`: a series it should hold is missing (one added to the family by a new version), fresh or not
  private async refreshFamily(f: Family, force = false): Promise<void> {
    if (f === 'bd') return
    const meta = this.meta(`fam:${f}`)
    // a failed download waits for its retry delay even when forced
    if ((!force || meta.error) && Date.now() - meta.fetchedAt < FAMILY_TTL[f]) return
    let job = this.inflight.get(f)
    if (!job) {
      job = (async () => {
        try {
          this.writeMany(await fetchFamily(f, (id) => this.lastT(id)))
          this.setMeta(`fam:${f}`, Date.now())
        } catch (e) {
          if (e instanceof OfflineError) return
          // asked again in a few minutes, not at every card; sooner when it was only the network
          const wait = e instanceof UnreachableError ? RETRY_MS : FAMILY_RETRY_MS
          this.setMeta(`fam:${f}`, Date.now() - FAMILY_TTL[f] + wait, errorText(e))
        }
      })().finally(() => this.inflight.delete(f))
      this.inflight.set(f, job)
    }
    await job
  }

  // Settings > Database > Recompute: the computed series are worked out again from the stored raw series
  forgetComputed(): void {
    this.memo.clear()
  }

  // The raw series behind a series of the panel, those that complete another included
  private sources(id: string): string[] {
    return CALCS[id].inputs.flatMap((i) => (BACKFILL[i] ? [i, BACKFILL[i]] : [i]))
  }

  private input(raw: string): Row[] {
    return BACKFILL[raw]
      ? withBackfill(raw, this.rows(raw), this.rows(BACKFILL[raw]))
      : this.rows(raw)
  }

  private has(raw: string): boolean {
    return [raw, BACKFILL[raw]].some((i) => i !== undefined && this.lastT(i) !== undefined)
  }

  // A series of the panel, worked out from its raw series (kept in memory until one of them changes)
  private compute(id: string): Row[] {
    const calc = CALCS[id]
    const key = this.sources(id)
      .map((i) => this.meta(i).fetchedAt)
      .join('|')
    const hit = this.memo.get(id)
    if (hit && hit.key === key) return hit.rows
    const inputs = Object.fromEntries(calc.inputs.map((i) => [i, this.input(i)]))
    const rows = calc.inputs.some((i) => inputs[i].length === 0) ? [] : calc.fn(inputs)
    this.memo.set(id, { key, rows })
    return rows
  }

  // The answer is always what the tables hold: a source that fails leaves the old values in place and the panel
  // says how old they are. cachedOnly: no download, `due` tells whether one would happen.
  async series(metricId: string, days: number, cachedOnly = false): Promise<OnchainSeries> {
    const def = onchainMetric(metricId)
    const calc = def && CALCS[def.id]
    if (!def || !calc) return { ok: false, error: `Unknown metric: ${metricId}` }
    const sources = this.sources(def.id)
    const older = new Map(calc.inputs.filter((i) => BACKFILL[i]).map((i) => [BACKFILL[i], i]))
    const fams = [...new Set(sources.map(familyOf))]
    const empty = new Set(
      sources.filter((i) => familyOf(i) !== 'bd' && this.lastT(i) === undefined).map(familyOf)
    )
    if (!cachedOnly) await Promise.all(fams.map((f) => this.refreshFamily(f, empty.has(f))))
    // the source that only completes another one can fail without making the series out of date
    const own = (f: Family): boolean =>
      sources.some(
        (i) => familyOf(i) === f && (!older.has(i) || this.lastT(older.get(i) ?? '') === undefined)
      )
    const famMeta = fams.filter((f) => f !== 'bd' && own(f)).map((f) => this.meta(`fam:${f}`))
    const due = fams.some(
      (f) => f !== 'bd' && Date.now() - this.meta(`fam:${f}`).fetchedAt >= FAMILY_TTL[f]
    )
    const error = famMeta.find((m) => m.error)?.error ?? undefined
    const queued = calc.inputs.some((i) => familyOf(i) === 'bd' && !this.has(i))
    const from = Math.floor(Date.now() / 1000) - Math.max(30, Math.min(9000, days)) * 86400
    const points = this.compute(def.id).filter((r) => r.t >= from)
    if (points.length === 0)
      return {
        ok: false,
        error: queued ? QUEUED_TEXT : (error ?? 'No data yet for this indicator'),
        queued
      }
    const fetchedAt = Math.max(0, ...sources.map((i) => this.meta(i).fetchedAt))
    return {
      ok: true,
      metric: def.id,
      points,
      fetchedAt,
      stale: error !== undefined,
      due: cachedOnly && due,
      queued
    }
  }

  // bitcoin-data.com queue: called every minute; one request when the spacing and the day's quota allow it
  private async bdTick(): Promise<void> {
    if (this.bdBusy || !isOnline()) return
    if (Date.now() - this.meta('bdq:last').fetchedAt < BD_SPACING_MS) return
    const day = new Date().toISOString().slice(0, 10)
    const used =
      this.db.get<{ n: number }>('SELECT n FROM onchain_quota WHERE day = ?', day)?.n ?? 0
    if (used >= BD_DAILY_CAP) return
    const next = BD_ENDPOINTS.map((e) => ({ e, m: this.meta(`bdq:${e.path}`) }))
      .filter((x) => Date.now() - x.m.fetchedAt >= FAMILY_TTL.bd)
      .sort((a, b) => a.m.fetchedAt - b.m.fetchedAt)[0]
    if (!next) return
    this.bdBusy = true
    const spend = (): void => {
      this.setMeta('bdq:last', Date.now())
      this.db.run(
        'INSERT INTO onchain_quota (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1',
        day
      )
    }
    const { e } = next
    try {
      spend()
      this.writeMany(await fetchBitcoinData(e.path))
      this.setMeta(`bdq:${e.path}`, Date.now())
    } catch (err) {
      // tried again in two hours (the quota is not wasted on a broken endpoint)
      if (!(err instanceof OfflineError))
        this.setMeta(
          `bdq:${e.path}`,
          Date.now() - FAMILY_TTL.bd + 2 * 3600_000,
          String(err instanceof Error ? err.message : err)
        )
    } finally {
      this.bdBusy = false
    }
  }

  // Where the bitcoin-data queue stands (shown under the On-chain tab)
  bdStatus(): { used: number; cap: number; waiting: number } {
    const day = new Date().toISOString().slice(0, 10)
    const used =
      this.db.get<{ n: number }>('SELECT n FROM onchain_quota WHERE day = ?', day)?.n ?? 0
    const waiting = BD_ENDPOINTS.filter(
      (e) => Date.now() - this.meta(`bdq:${e.path}`).fetchedAt >= FAMILY_TTL.bd
    ).length
    return { used, cap: BD_DAILY_CAP, waiting }
  }

  // Bitcoin held by listed companies: the five biggest (the total also becomes a daily series)
  async treasuries(force = false): Promise<Treasuries> {
    if (force) this.setMeta('fam:cg', 0)
    await this.refreshFamily('cg')
    const list = lastTreasuries()
    if (list) return { ok: true, total: list.total, companies: list.companies }
    const last = this.rows('cg.treasury').at(-1)
    return last
      ? { ok: true, total: last.v, companies: [] }
      : { ok: false, error: this.meta('fam:cg').error ?? 'Not loaded yet', companies: [] }
  }

  // State of the network: several small calls, each one optional
  async snapshot(force = false): Promise<OnchainSnapshot> {
    if (!force && snapshotCache && Date.now() < snapshotCache.until) return snapshotCache.value
    // a source that does not answer this time leaves its last figures
    const out: OnchainSnapshot = { ...snapshotCache?.value, asOf: Date.now(), errors: [] }
    let answered = 0
    const step = async (name: string, fn: () => Promise<void>): Promise<void> => {
      try {
        await fn()
        answered++
      } catch {
        out.errors.push(name)
      }
    }
    await Promise.all([
      step('hashrate', async () => {
        const raw = asRecord(await getJson(`${NODE_API}/v1/mining/hashrate/3d`))
        out.hashrate = (num(raw.currentHashrate) ?? 0) / 1e18
        out.difficulty = num(raw.currentDifficulty)
      }),
      step('difficulty', async () => {
        const raw = asRecord(await getJson(`${NODE_API}/v1/difficulty-adjustment`))
        out.difficultyChangePct = num(raw.difficultyChange)
        const avg = num(raw.timeAvg)
        if (avg !== undefined) out.avgBlockMinutes = avg / 60000
        out.retargetInBlocks = num(raw.remainingBlocks)
        const ms = num(raw.estimatedRetargetDate)
        if (ms !== undefined) out.retargetInDays = (ms - Date.now()) / 86_400_000
      }),
      step('blocks', async () => {
        const raw = await getJson(`${NODE_API}/v1/blocks`)
        const list = Array.isArray(raw) ? raw.slice(0, 15) : []
        const sizes = list
          .map((b) => num(asRecord(b).size))
          .filter((n): n is number => n !== undefined)
        if (sizes.length > 0)
          out.avgBlockSize = sizes.reduce((s, n) => s + n, 0) / sizes.length / 1e6
        const height = num(asRecord(list[0]).height)
        if (height !== undefined) {
          out.blockHeight = height
          const next = (Math.floor(height / HALVING_INTERVAL) + 1) * HALVING_INTERVAL
          out.halvingInBlocks = next - height
          out.halvingInDays = ((next - height) * 10) / 1440
        }
      }),
      step('rewards', async () => {
        const raw = asRecord(await getJson(`${NODE_API}/v1/mining/reward-stats/144`))
        const blocks = num(raw.blockCount) ?? 144
        const fees = num(raw.totalFee)
        const reward = num(raw.totalReward)
        if (fees !== undefined) out.feePerBlock = fees / blocks / 1e8
        if (reward !== undefined && fees !== undefined) out.subsidy = (reward - fees) / blocks / 1e8
      }),
      step('fees', async () => {
        const raw = asRecord(await getJson(`${NODE_API}/v1/fees/recommended`))
        out.feeFastest = num(raw.fastestFee)
        out.feeHour = num(raw.hourFee)
        out.feeEconomy = num(raw.economyFee)
      }),
      step('mempool', async () => {
        const raw = asRecord(await getJson(`${NODE_API}/mempool`))
        out.mempoolCount = num(raw.count)
        out.mempoolVsize = (num(raw.vsize) ?? 0) / 1e6
      }),
      step('price', async () => {
        const raw = asRecord(await getJson(`${NODE_API}/v1/prices`))
        out.priceUsd = num(raw.USD)
      }),
      ...NETWORK_STEPS.map(([name, run]) => step(name, () => run(out))),
      step('pools', async () => {
        const raw = asRecord(await getJson(`${NODE_API}/v1/mining/pools/1w`))
        const total = num(raw.blockCount) ?? 0
        const pools = Array.isArray(raw.pools) ? raw.pools : []
        if (total > 0) {
          out.topPools = pools
            .map((p) => ({
              name: String(asRecord(p).name ?? '?'),
              share: ((num(asRecord(p).blockCount) ?? 0) / total) * 100
            }))
            .sort((a, b) => b.share - a.share)
            .slice(0, 4)
        }
      }),
      step('fear & greed', async () => {
        const raw = asRecord(await getJson('https://api.alternative.me/fng/?limit=1&format=json'))
        const first = asRecord(Array.isArray(raw.data) ? raw.data[0] : {})
        out.fearGreed = num(first.value)
        out.fearGreedLabel =
          typeof first.value_classification === 'string' ? first.value_classification : undefined
      })
    ])
    // Worked out from the figures above
    if (out.subsidy !== undefined && out.feePerBlock !== undefined && out.priceUsd !== undefined) {
      const perDayBtc = (out.subsidy + out.feePerBlock) * 144
      out.minerRevenueUsd = perDayBtc * out.priceUsd
      out.feeSharePct = (out.feePerBlock / (out.subsidy + out.feePerBlock)) * 100
      if (out.hashrate) out.hashpriceUsd = out.minerRevenueUsd / (out.hashrate * 1000) // EH/s -> PH/s
    }
    if (out.hashrate)
      out.productionCost = productionCost(Date.now() / 1000, out.hashrate * 1e6) ?? undefined
    if (out.blockHeight !== undefined) {
      let mined = 0
      let reward = 50
      let left = out.blockHeight + 1
      while (left > 0 && reward > 1e-8) {
        const n = Math.min(left, HALVING_INTERVAL)
        mined += n * reward
        left -= n
        reward /= 2
      }
      out.supplyMined = mined
    }
    if (out.halvingInBlocks !== undefined)
      out.halvingDate = Date.now() + out.halvingInBlocks * (out.avgBlockMinutes ?? 10) * 60000
    if (answered === 0 && snapshotCache) out.asOf = snapshotCache.value.asOf
    snapshotCache = {
      until: Date.now() + (out.errors.length > 0 ? RETRY_MS : SNAPSHOT_TTL_MS),
      value: out
    }
    return out
  }

  // The crypto market as a whole (its sources: onchainServices.ts)
  async market(force = false): Promise<MarketSnapshot> {
    if (!force && marketCache && Date.now() < marketCache.until) return marketCache.value
    // a source that does not answer this time leaves its last figures
    const out: MarketSnapshot = { ...marketCache?.value, asOf: Date.now(), errors: [] }
    let answered = 0
    const step = async (name: string, fn: () => Promise<void>): Promise<void> => {
      try {
        await fn()
        answered++
      } catch {
        out.errors.push(name)
      }
    }
    await Promise.all([
      ...MARKET_STEPS.map(([name, run]) => step(name, () => run(out))),
      step('fear & greed', async () => {
        const raw = asRecord(await getJson('https://api.alternative.me/fng/?limit=31&format=json'))
        const list = Array.isArray(raw.data) ? raw.data.map(asRecord) : []
        const first = list[0] ?? {}
        out.fearGreed = num(first.value)
        out.fearGreedLabel =
          typeof first.value_classification === 'string' ? first.value_classification : undefined
        out.fearGreedHistory = {
          yesterday: num(list[1]?.value),
          week: num(list[7]?.value),
          month: num(list[30]?.value)
        }
      })
    ])
    if (answered === 0 && marketCache) out.asOf = marketCache.value.asOf
    marketCache = {
      until: Date.now() + (out.errors.length > 0 ? RETRY_MS : SNAPSHOT_TTL_MS),
      value: out
    }
    return out
  }

  // Series that can be shown from what is stored (the panel shows the others as "not loaded yet")
  known(): string[] {
    return ONCHAIN_METRICS.filter((m) => CALCS[m.id]?.inputs.every((i) => this.has(i))).map(
      (m) => m.id
    )
  }
}
