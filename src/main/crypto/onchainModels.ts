import { HALVINGS } from '../../shared/onchain'

// The series of the ₿ panel worked out from the raw series (main/crypto/onchainSources.ts). Pure functions: the same raw
// rows always give the same values. Raw ids carry their family as a prefix
// (onchainSources.ts, onchainCommon.ts).

export interface Row {
  t: number // seconds, UTC midnight of the day (or the time of the observation)
  v: number
}
type Inputs = Record<string, Row[]>

const DAY = 86400
const GENESIS = Date.UTC(2009, 0, 3) / 1000

// ---------- helpers ----------
const finite = (rows: Row[]): Row[] => rows.filter((r) => Number.isFinite(r.v))
const map = (rows: Row[], f: (v: number, t: number) => number): Row[] =>
  finite(rows.map((r) => ({ t: r.t, v: f(r.v, r.t) })))

// Values of several series on the days they all have
function zip(series: Row[][], f: (...v: number[]) => number): Row[] {
  if (series.length === 0) return []
  const maps = series.slice(1).map((s) => new Map(s.map((r) => [r.t, r.v])))
  const out: Row[] = []
  for (const r of series[0]) {
    const vs = [r.v]
    let ok = true
    for (const m of maps) {
      const v = m.get(r.t)
      if (v === undefined) {
        ok = false
        break
      }
      vs.push(v)
    }
    if (ok) out.push({ t: r.t, v: f(...vs) })
  }
  return finite(out)
}

// `a` on its own days, with the last value of `b` known then (at most `maxGapDays` old)
function asOf(a: Row[], b: Row[], f: (x: number, y: number) => number, maxGapDays: number): Row[] {
  const out: Row[] = []
  let j = -1
  for (const r of a) {
    while (j + 1 < b.length && b[j + 1].t <= r.t) j++
    if (j >= 0 && r.t - b[j].t <= maxGapDays * DAY) out.push({ t: r.t, v: f(r.v, b[j].v) })
  }
  return finite(out)
}

// Simple moving average over `n` points (the first value once `n` points are known)
function sma(rows: Row[], n: number): Row[] {
  const out: Row[] = []
  let sum = 0
  for (let i = 0; i < rows.length; i++) {
    sum += rows[i].v
    if (i >= n) sum -= rows[i - n].v
    if (i >= n - 1) out.push({ t: rows[i].t, v: sum / n })
  }
  return out
}

// Exponential average (seed: the simple average of the first `n`); alpha = 1/n gives the smoothing of the RSI
function ema(rows: Row[], n: number, alpha = 2 / (n + 1)): Row[] {
  if (rows.length < n) return []
  let e = rows.slice(0, n).reduce((s, r) => s + r.v, 0) / n
  return rows.slice(n - 1).map((r, i) => ({ t: r.t, v: i === 0 ? e : (e = e + alpha * (r.v - e)) }))
}

function rsi(rows: Row[], n: number): Row[] {
  const moves = rows.slice(1).map((r, i) => ({ t: r.t, v: r.v - rows[i].v }))
  const side = (s: 1 | -1): Row[] =>
    ema(
      moves.map((m) => ({ t: m.t, v: Math.max(0, s * m.v) })),
      n,
      1 / n
    )
  return zip([side(1), side(-1)], (up, down) => (up + down > 0 ? (100 * up) / (up + down) : 50))
}

function cumsum(rows: Row[]): Row[] {
  let s = 0
  return rows.map((r) => ({ t: r.t, v: (s += r.v) }))
}

// Change over `days` days (the value then is looked up by date)
function change(rows: Row[], days: number): Row[] {
  const at = new Map(rows.map((r) => [r.t, r.v]))
  return finite(
    rows.flatMap((r) =>
      at.has(r.t - days * DAY) ? [{ t: r.t, v: r.v - (at.get(r.t - days * DAY) as number) }] : []
    )
  )
}

// One value a day, carried forward between observations (the difficulty changes every two weeks)
function daily(rows: Row[]): Row[] {
  if (rows.length === 0) return []
  const out: Row[] = []
  const end = Math.floor(Date.now() / 1000 / DAY) * DAY
  let j = 0
  for (let t = Math.floor(rows[0].t / DAY) * DAY; t <= end; t += DAY) {
    while (j + 1 < rows.length && rows[j + 1].t <= t + DAY - 1) j++
    out.push({ t, v: rows[j].v })
  }
  return out
}

// Least squares of log10(price) on log10(days since the genesis block): [intercept, slope, sd of the residuals]
function logFit(price: Row[]): [number, number, number] | null {
  const pts = price
    .filter((r) => r.v > 0 && r.t > GENESIS)
    .map((r) => [Math.log10((r.t - GENESIS) / DAY), Math.log10(r.v)])
  if (pts.length < 100) return null
  const n = pts.length
  const mx = pts.reduce((s, p) => s + p[0], 0) / n
  const my = pts.reduce((s, p) => s + p[1], 0) / n
  const sxy = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0)
  const sxx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0)
  const b = sxy / sxx
  const a = my - b * mx
  const sd = Math.sqrt(pts.reduce((s, p) => s + (p[1] - (a + b * p[0])) ** 2, 0) / n)
  return [a, b, sd]
}
function fitLine(price: Row[], offsetSd: number): Row[] {
  const fit = logFit(price)
  if (!fit) return []
  const [a, b, sd] = fit
  return price
    .filter((r) => r.t > GENESIS)
    .map((r) => ({ t: r.t, v: 10 ** (a + b * Math.log10((r.t - GENESIS) / DAY) + offsetSd * sd) }))
}

// ---------- production cost (electricity only) ----------
// Average efficiency of the machines in service, J per TH, by year: a fleet average lags the best machine of the
// day by a couple of years. Interpolated in log between the anchors.
const EFFICIENCY: [number, number][] = [
  [2014, 1000],
  [2015, 500],
  [2016, 250],
  [2017, 160],
  [2018, 100],
  [2019, 80],
  [2020, 60],
  [2021, 48],
  [2022, 38],
  [2023, 30],
  [2024, 25],
  [2025, 21],
  [2026, 18],
  [2027, 16],
  [2028, 14]
]
const ELECTRICITY_USD_KWH = 0.05 // Cambridge (CCAF) uses this global average
const PRODCOST_FROM = Date.UTC(2014, 0, 1) / 1000 // before, CPUs / GPUs / first ASICs: no sensible average
function efficiencyAt(t: number): number {
  const year = 1970 + t / (365.25 * DAY)
  if (year <= EFFICIENCY[0][0]) return EFFICIENCY[0][1]
  for (let i = 1; i < EFFICIENCY.length; i++) {
    const [y1, e1] = EFFICIENCY[i]
    const [y0, e0] = EFFICIENCY[i - 1]
    if (year <= y1)
      return Math.exp(Math.log(e0) + ((year - y0) / (y1 - y0)) * (Math.log(e1) - Math.log(e0)))
  }
  return EFFICIENCY[EFFICIENCY.length - 1][1]
}
export function productionCost(t: number, hashTh: number): number | null {
  if (!(hashTh > 0)) return null
  const halvings = HALVINGS.filter((h) => t >= h).length
  const btcPerDay = 144 * (50 / 2 ** halvings)
  const kwhPerDay = (hashTh * efficiencyAt(t) * 24) / 1000 // TH/s × J/TH = W
  return (kwhPerDay * ELECTRICITY_USD_KWH) / btcPerDay
}
function prodCost(hash: Row[]): Row[] {
  const avg = sma(hash, 7) // the hashrate is noisy day to day
  return avg.flatMap((r) => {
    if (r.t < PRODCOST_FROM) return []
    const c = productionCost(r.t, r.v)
    return c === null ? [] : [{ t: r.t, v: c }]
  })
}

// ---------- derived building blocks ----------
const realizedCap = (x: Inputs): Row[] =>
  zip([x['cm.CapMrktCurUSD'], x['cm.CapMVRVCur']], (mc, m) => mc / m)
const minerUsd = (x: Inputs): Row[] =>
  zip([x['cm.IssTotNtv'], x['cm.FeeTotNtv'], x['cm.PriceUSD']], (iss, fee, p) => (iss + fee) * p)
// Holder supply in BTC: the source gives either a share (%) or coins
const holders = (raw: Row[], supply: Row[], wantPct: boolean): Row[] =>
  asOf(
    raw,
    supply,
    (v, s) => (v <= 100 ? (wantPct ? v : (v / 100) * s) : wantPct ? (v / s) * 100 : v),
    3
  )
// Share of the supply in profit, %: the source gives either a share or coins
const profitShare = (raw: Row[], supply: Row[]): Row[] =>
  asOf(raw, supply, (v, s) => (v <= 1 ? v * 100 : v <= 100 ? v : (v / s) * 100), 3)
const ribbon = (diff: Row[]): Row[] => {
  const d = daily(diff)
  const mas = [9, 14, 25, 40, 60, 90, 128, 200].map(
    (n) => new Map(sma(d, n).map((r) => [r.t, r.v]))
  )
  return d.flatMap((r) => {
    const vs = mas.map((m) => m.get(r.t)).filter((v): v is number => v !== undefined)
    if (vs.length < mas.length) return []
    const mean = vs.reduce((s, v) => s + v, 0) / vs.length
    return [{ t: r.t, v: ((Math.max(...vs) - Math.min(...vs)) / mean) * 100 }]
  })
}

// Distance of the log price from its average over `n` days, in standard deviations
function priceZscore(price: Row[], n: number): Row[] {
  const p = map(
    price.filter((r) => r.v > 0),
    Math.log
  )
  const squares = map(p, (v) => v * v)
  return zip([p, sma(p, n), sma(squares, n)], (v, m, sq) => (v - m) / Math.sqrt(sq - m * m))
}

// Rank of each value among those of the last RANK_DAYS points (0-100, itself included), once RANK_MIN are known: only
// the past is read, so a past score never changes when new days come
const RANK_DAYS = 1460
const RANK_MIN = 730
function ranks(rows: Row[]): Row[] {
  const sorted: number[] = []
  const bound = (v: number, after: boolean): number => {
    let [lo, hi] = [0, sorted.length]
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (sorted[mid] < v || (after && sorted[mid] === v)) lo = mid + 1
      else hi = mid
    }
    return lo
  }
  return rows.flatMap((r, i) => {
    sorted.splice(bound(r.v, false), 0, r.v)
    if (i >= RANK_DAYS) sorted.splice(bound(rows[i - RANK_DAYS].v, false), 1)
    if (sorted.length < RANK_MIN) return []
    return [{ t: r.t, v: (50 * (bound(r.v, false) + bound(r.v, true))) / sorted.length }]
  })
}

// Risk score: mean rank of its gauges, on the days of the price. A late gauge counts with its last rank for a few days,
// and one that starts later (Fear & Greed) joins once it has its ranks.
const GAUGES = [
  'mvrv-zscore',
  'mayer-multiple',
  'puell-multiple',
  'supply-profit',
  'nupl-sth',
  'nupl-lth',
  'vdd-multiple',
  'rsi-22',
  'fear-greed'
]
const GAUGES_MIN = 6
const GAUGE_LATE_DAYS = 10
function riskScore(x: Inputs): Row[] {
  const known = GAUGES.map((id) => {
    const rank = ranks(CALCS[id].fn(x))
    return new Map(asOf(x[P], rank, (_, v) => v, GAUGE_LATE_DAYS).map((r) => [r.t, r.v]))
  })
  return x[P].flatMap(({ t }) => {
    const vs = known.map((m) => m.get(t)).filter((v): v is number => v !== undefined)
    return vs.length < GAUGES_MIN ? [] : [{ t, v: vs.reduce((s, v) => s + v, 0) / vs.length }]
  })
}

// Ahr999: price over its 200-day geometric mean, times price over the growth model of its author
function ahr999(price: Row[]): Row[] {
  const p = price.filter((r) => r.v > 0)
  const mean = sma(
    p.map((r) => ({ t: r.t, v: Math.log(r.v) })),
    200
  )
  return zip([p, mean], (v, m) => v / Math.exp(m)).map((r, i) => {
    const v = p[i + 199].v
    return { t: r.t, v: (r.v * v) / 10 ** (5.84 * Math.log10((r.t - GENESIS) / DAY) - 17.01) }
  })
}

// Phase of the market, 0 bull, 1 distribution, 2 bear, 3 accumulation. Trend: the price against its 200-day average.
// Then above it, near the record or not; below it, near the realised price or not. A phase changes once the new one
// has lasted a week.
const PHASE_DAYS = 7
function marketPhase(price: Row[], mvrv: Row[]): Row[] {
  const ma = new Map(sma(price, 200).map((r) => [r.t, r.v]))
  const ratio = new Map(mvrv.map((r) => [r.t, r.v]))
  const out: Row[] = []
  let high = 0
  let run = { v: -1, n: 0 }
  for (const r of price) {
    high = Math.max(high, r.v)
    const [m, k] = [ma.get(r.t), ratio.get(r.t)]
    if (m === undefined || k === undefined) continue
    const v = r.v >= m ? (r.v >= high * 0.8 || r.v >= m * 1.4 ? 0 : 3) : k < 1.2 ? 2 : 1
    run = v === run.v ? { v, n: run.n + 1 } : { v, n: 1 }
    out.push({ t: r.t, v: run.n >= PHASE_DAYS ? v : (out.at(-1)?.v ?? v) })
  }
  return out
}

// Completed before their first day only: on the latest days the gap would show as a step
const PAST_ONLY = new Set(['bd.cvdd', 'bd.vdd-multiple'])
export function withBackfill(id: string, rows: Row[], older: Row[]): Row[] {
  const own = new Set(rows.map((r) => r.t))
  const end = PAST_ONLY.has(id) ? (rows[0]?.t ?? Infinity) : Infinity
  return [...older.filter((r) => r.t < end && !own.has(r.t)), ...rows].sort((a, b) => a.t - b.t)
}

// Two models of bitcoin-data.com that Bitview does not publish in the same form, worked out from its raw series.
// `vocdd`: the coin-days destroyed each day × the price ÷ the supply.
// Balanced price: realised price minus the average of the value-days destroyed since the genesis block
export function balancedPrice(realized: Row[], vocdd: Row[]): Row[] {
  const transferred = cumsum(vocdd).map((r) => ({ t: r.t, v: (r.v * DAY) / (r.t - GENESIS) }))
  return zip([realized, transferred], (r, x) => r - x).filter((r) => r.v > 0)
}
// VDD multiple: 30-day average of the value-days destroyed over their 365-day average, × the share of the 21M coins issued
export function vddMultiple(vocdd: Row[], supply: Row[]): Row[] {
  const priced = vocdd.slice(
    Math.max(
      0,
      vocdd.findIndex((r) => r.v > 0)
    )
  ) // no price at all before
  const vdd = zip([priced, supply], (v, s) => v * s)
  return zip([sma(vdd, 30), sma(vdd, 365), supply], (a, b, s) => ((a / b) * s) / 21e6)
}

type Calc = { inputs: string[]; fn: (x: Inputs) => Row[] }
const P = 'cm.PriceUSD'
const MC = 'cm.CapMrktCurUSD'
const raw = (id: string, f: (v: number) => number = (v) => v): Calc => ({
  inputs: [id],
  fn: (x) => map(x[id], f)
})
const priceMa = (n: number, k = 1): Calc => ({
  inputs: [P],
  fn: (x) => map(sma(x[P], n), (v) => v * k)
})

// Realised volatility: deviation of the daily log returns over `n` days, in % a year
function realizedVol(price: Row[], n: number): Row[] {
  const p = price.filter((r) => r.v > 0)
  const moves = p.slice(1).map((r, i) => ({ t: r.t, v: Math.log(r.v / p[i].v) }))
  const squares = moves.map((r) => ({ t: r.t, v: r.v ** 2 }))
  return zip(
    [sma(squares, n), sma(moves, n)],
    (sq, m) => 100 * Math.sqrt(Math.max(0, sq - m * m) * (n / (n - 1)) * 365)
  )
}
// Return in % from each day to `days` later (negative: from `days` earlier to that day)
const returnOver = (days: number): Calc => ({
  inputs: [P],
  fn: (x) => {
    const at = new Map(x[P].filter((r) => r.v > 0).map((r) => [r.t, r.v]))
    return x[P].flatMap((r) => {
      const other = at.get(r.t + days * DAY)
      const own = at.get(r.t)
      if (other === undefined || own === undefined) return []
      return [{ t: r.t, v: (days > 0 ? other / own - 1 : own / other - 1) * 100 }]
    })
  }
})

// Price over one of its averages
const priceOverMa = (n: number, k = 1): Calc => ({
  inputs: [P],
  fn: (x) => zip([x[P], sma(x[P], n)], (p, m) => p / (m * k))
})

export const CALCS: Record<string, Calc> = {
  // Valuation
  'btc-price': raw(P),
  'btc-return': {
    inputs: [P],
    fn: (x) => {
      const base = x[P].find((r) => r.v > 0)?.v
      return base === undefined
        ? []
        : map(
            x[P].filter((r) => r.v > 0),
            (v) => (v / base - 1) * 100
          )
    }
  },
  'btc-ath-return': {
    inputs: [P],
    fn: (x) => {
      let high = 0
      return x[P].map(
        (r) => ((high = Math.max(high, r.v)), { t: r.t, v: high > 0 ? (r.v / high - 1) * 100 : 0 })
      )
    }
  },
  'realized-price': {
    inputs: [MC, 'cm.CapMVRVCur', 'cm.SplyCur'],
    fn: (x) => zip([realizedCap(x), x['cm.SplyCur']], (rc, s) => rc / s)
  },
  mvrv: raw('cm.CapMVRVCur'),
  'mvrv-zscore': {
    inputs: [MC, 'cm.CapMVRVCur'],
    fn: (x) => {
      // the standard deviation of the market cap up to each day, like the published charts: with the one of the
      // whole history the old cycles would be flattened by today's market cap
      let n = 0
      let mean = 0
      let sq = 0
      const sd = x[MC].map((r) => {
        n++
        const d = r.v - mean
        mean += d / n
        sq += d * (r.v - mean)
        return { t: r.t, v: Math.sqrt(sq / n) }
      })
      return zip([x[MC], x['cm.CapMVRVCur'], sd], (mc, m, s) =>
        s > 0 ? (mc - mc / m) / s : NaN
      ).filter((r) => r.t >= Date.UTC(2011, 0, 1) / 1000)
    }
  },
  nupl: raw('cm.CapMVRVCur', (m) => 1 - 1 / m),
  'production-cost': { inputs: ['cm.HashRate'], fn: (x) => prodCost(x['cm.HashRate']) },
  'risk-score': {
    inputs: [
      P,
      MC,
      'cm.CapMVRVCur',
      'cm.IssTotNtv',
      'cm.SplyCur',
      'bd.supply-profit',
      'bd.nupl-sth',
      'bd.nupl-lth',
      'bd.vdd-multiple',
      'fg.value'
    ],
    fn: riskScore
  },
  'price-zscore': { inputs: [P], fn: (x) => priceZscore(x[P], 120) },
  'price-vs-cost': {
    inputs: [P, 'cm.HashRate'],
    fn: (x) => zip([x[P], prodCost(x['cm.HashRate'])], (p, c) => p / c)
  },
  'thermocap-multiple': {
    inputs: [MC, 'cm.IssTotNtv', 'cm.FeeTotNtv', P],
    fn: (x) =>
      zip([x[MC], cumsum(minerUsd(x))], (mc, th) => mc / th).filter(
        (r) => r.t >= Date.UTC(2011, 0, 1) / 1000
      )
  },
  'ma-200w': priceMa(1400),
  'ma-200d': priceMa(200),
  'market-phase': {
    inputs: [P, 'cm.CapMVRVCur'],
    fn: (x) => marketPhase(x[P], x['cm.CapMVRVCur'])
  },
  'mayer-multiple': { inputs: [P], fn: (x) => zip([x[P], sma(x[P], 200)], (p, m) => p / m) },
  'ma-4y-multiple': priceOverMa(1460),
  'ma-2y-multiple': priceOverMa(730),
  'ma-200w-multiple': priceOverMa(1400),
  'golden-multiple': priceOverMa(350),
  ahr999: { inputs: [P], fn: (x) => ahr999(x[P]) },
  'rsi-22': { inputs: [P], fn: (x) => rsi(x[P], 22) },
  'pi-top-ratio': {
    inputs: [P],
    fn: (x) => zip([sma(x[P], 111), sma(x[P], 350)], (a, b) => a / (2 * b))
  },
  'pi-bottom-ratio': {
    inputs: [P],
    fn: (x) => zip([ema(x[P], 150), sma(x[P], 471)], (a, b) => a / (0.745 * b))
  },
  'rainbow-band': {
    inputs: [P],
    fn: (x) => {
      const bands = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => fitLine(x[P], -2 + (k - 1) * 0.5))
      return zip([x[P], ...bands], (p, ...b) => b.filter((v) => p >= v).length)
    }
  },
  cbbi: raw('ci.confidence', (v) => v * 100),
  'mstr-cost-ratio': {
    inputs: [P, 'cg.mstrCost'],
    fn: (x) => asOf(x['cg.mstrCost'], x[P], (c, p) => p / c, 4)
  },
  'usdt-yield': raw('ok.usdtRate', (v) => v * 100),
  'pi-111': priceMa(111),
  'pi-350x2': priceMa(350, 2),
  'ma-2y': priceMa(730),
  'ma-2y-x5': priceMa(730, 5),
  'power-law': { inputs: [P], fn: (x) => fitLine(x[P], 0) },
  'power-law-low': { inputs: [P], fn: (x) => fitLine(x[P], -1.5) },
  'power-law-high': { inputs: [P], fn: (x) => fitLine(x[P], 1.5) },
  ...Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => [
      `rainbow-${k}`,
      { inputs: [P], fn: (x: Inputs) => fitLine(x[P], -2 + (k - 1) * 0.5) }
    ])
  ),
  's2f-model': {
    inputs: ['cm.SplyCur', 'cm.IssTotNtv'],
    fn: (x) => {
      const flow = map(sma(x['cm.IssTotNtv'], 365), (v) => v * 365)
      return zip([x['cm.SplyCur'], flow], (s, f) => Math.exp(-1.84) * (s / f) ** 3.36).filter(
        (r) => r.t >= Date.UTC(2011, 6, 1) / 1000
      )
    }
  },
  'grm-350': priceMa(350),
  ...Object.fromEntries(
    ['1.6', '2', '3', '5', '8', '13', '21'].map((m) => [`grm-${m}`, priceMa(350, Number(m))])
  ),
  'delta-price': {
    inputs: [MC, 'cm.CapMVRVCur', 'cm.SplyCur'],
    fn: (x) => {
      let n = 0
      const avgCap = cumsum(x[MC]).map((r) => ({ t: r.t, v: r.v / ++n }))
      return zip([realizedCap(x), avgCap, x['cm.SplyCur']], (rc, ac, s) => (rc - ac) / s).filter(
        (r) => r.v > 0
      )
    }
  },
  cvdd: raw('bd.cvdd'),
  'balanced-price': raw('bd.balanced-price'),
  'sth-realized-price': raw('bd.sth-realized-price'),
  'lth-realized-price': raw('bd.lth-realized-price'),
  'lth-mvrv': {
    inputs: ['bd.lth-realized-price', P],
    fn: (x) => zip([x[P], x['bd.lth-realized-price']], (p, r) => p / r)
  },
  rhodl: raw('bd.rhodl-ratio'),
  // On-chain
  'lth-supply': {
    inputs: ['bd.lth', 'cm.SplyCur'],
    fn: (x) => holders(x['bd.lth'], x['cm.SplyCur'], false)
  },
  'sth-supply': {
    inputs: ['bd.sth', 'cm.SplyCur'],
    fn: (x) => holders(x['bd.sth'], x['cm.SplyCur'], false)
  },
  'lth-pct': {
    inputs: ['bd.lth', 'cm.SplyCur'],
    fn: (x) => holders(x['bd.lth'], x['cm.SplyCur'], true)
  },
  'sth-pct': {
    inputs: ['bd.sth', 'cm.SplyCur'],
    fn: (x) => holders(x['bd.sth'], x['cm.SplyCur'], true)
  },
  'lth-change-30d': {
    inputs: ['bd.lth', 'cm.SplyCur'],
    fn: (x) => change(holders(x['bd.lth'], x['cm.SplyCur'], false), 30)
  },
  'sth-change-30d': {
    inputs: ['bd.sth', 'cm.SplyCur'],
    fn: (x) => change(holders(x['bd.sth'], x['cm.SplyCur'], false), 30)
  },
  'supply-profit': {
    inputs: ['bd.supply-profit', 'cm.SplyCur'],
    fn: (x) => profitShare(x['bd.supply-profit'], x['cm.SplyCur'])
  },
  'supply-loss': {
    inputs: ['bd.supply-profit', 'cm.SplyCur'],
    fn: (x) => map(profitShare(x['bd.supply-profit'], x['cm.SplyCur']), (v) => 100 - v)
  },
  'exchange-reserve': raw('cm.SplyExNtv'),
  'exchange-netflow': {
    inputs: ['cm.FlowInExNtv', 'cm.FlowOutExNtv'],
    fn: (x) => zip([x['cm.FlowInExNtv'], x['cm.FlowOutExNtv']], (i, o) => i - o)
  },
  'exchange-inflow': raw('cm.FlowInExNtv'),
  'exchange-outflow': raw('cm.FlowOutExNtv'),
  'eth-exchange-reserve': raw('cme.SplyExNtv'),
  'eth-exchange-netflow': {
    inputs: ['cme.FlowInExNtv', 'cme.FlowOutExNtv'],
    fn: (x) => zip([x['cme.FlowInExNtv'], x['cme.FlowOutExNtv']], (i, o) => i - o)
  },
  sopr: raw('bd.sopr'),
  nrpl: raw('bd.nrpl-usd'),
  'vdd-multiple': raw('bd.vdd-multiple'),
  'nupl-sth': raw('bd.nupl-sth'),
  'nupl-lth': raw('bd.nupl-lth'),
  'lth-profit-momentum': {
    inputs: ['bd.nupl-lth'],
    fn: (x) =>
      zip([ema(x['bd.nupl-lth'], 45), ema(x['bd.nupl-lth'], 10)], (slow, fast) => fast - slow)
  },
  hashprice: {
    inputs: ['cm.IssTotNtv', 'cm.FeeTotNtv', P, 'cm.HashRate'],
    fn: (x) =>
      zip([minerUsd(x), x['cm.HashRate']], (usd, th) => usd / (th / 1000)).filter(
        (r) => r.t >= Date.UTC(2012, 0, 1) / 1000
      )
  },
  // Network
  hashrate: raw('cm.HashRate', (v) => v / 1e6), // TH/s -> EH/s
  difficulty: raw('mp.difficulty', (v) => v / 1e12),
  'block-time': raw('mp.blocktime'),
  'tx-count': raw('cm.TxCnt'),
  'active-addresses': raw('cm.AdrActCnt'),
  'mempool-size': raw('mp.mempoolMB'),
  'mempool-count': raw('mp.mempoolCount'),
  'fee-median': raw('mp.fee50'),
  'fee-p90': raw('mp.fee90'),
  'fees-block-btc': raw('mp.feesBlockBtc'),
  'fees-block-usd': raw('mp.feesBlockUsd'),
  'fees-day-btc': raw('cm.FeeTotNtv'),
  'fees-day-usd': {
    inputs: ['cm.FeeTotNtv', P],
    fn: (x) => zip([x['cm.FeeTotNtv'], x[P]], (f, p) => f * p)
  },
  'puell-multiple': {
    inputs: ['cm.IssTotNtv', P],
    fn: (x) => {
      const rev = zip([x['cm.IssTotNtv'], x[P]], (i, p) => i * p)
      return zip([rev, sma(rev, 365)], (r, m) => r / m)
    }
  },
  'hash-ma-30': {
    inputs: ['cm.HashRate'],
    fn: (x) => map(sma(x['cm.HashRate'], 30), (v) => v / 1e6)
  },
  'hash-ma-60': {
    inputs: ['cm.HashRate'],
    fn: (x) => map(sma(x['cm.HashRate'], 60), (v) => v / 1e6)
  },
  'hash-ribbon': {
    inputs: ['cm.HashRate'],
    fn: (x) => zip([sma(x['cm.HashRate'], 30), sma(x['cm.HashRate'], 60)], (a, b) => a / b)
  },
  'difficulty-ribbon': { inputs: ['mp.difficulty'], fn: (x) => ribbon(x['mp.difficulty']) },
  // Derivatives
  'oi-usd': raw('bn.oiUsd'),
  'oi-btc': raw('bn.oiBtc'),
  'funding-rate': raw('bn.funding'),
  'long-short': raw('bn.lsr'),
  'taker-ratio': raw('bn.taker'),
  'basis-quarterly': raw('bn.basisQ'),
  'basis-perp': raw('bn.basisP'),
  'oi-mcap': {
    inputs: ['bn.oiUsd', MC],
    fn: (x) => asOf(x['bn.oiUsd'], x[MC], (oi, mc) => (oi / mc) * 100, 4)
  },
  'put-call': raw('dr.pcr'),
  dvol: raw('dr.dvol'),
  'realized-vol': { inputs: [P], fn: (x) => realizedVol(x[P], 30) },
  'btc-past-30': returnOver(-30),
  'btc-fwd-30': returnOver(30),
  'btc-fwd-90': returnOver(90),
  'btc-fwd-180': returnOver(180),
  'spot-cvd': { inputs: ['bk.delta'], fn: (x) => cumsum(x['bk.delta']) },
  // Flows
  'stablecoin-cap': raw('ll.stables'),
  'stablecoin-issuance': { inputs: ['ll.stables'], fn: (x) => change(x['ll.stables'], 30) },
  ssr: {
    inputs: [MC, 'll.stables'],
    fn: (x) => asOf(x[MC], x['ll.stables'], (mc, st) => (st >= 1e9 ? mc / st : NaN), 3)
  },
  'dollar-premium': {
    inputs: ['bt.close', 'bk.close'],
    // without the day under way: its two prices were read minutes apart, and a move of bitcoin in between is ten times
    // the premium
    fn: (x) =>
      zip([x['bt.close'], x['bk.close']], (c, b) => ((c - b) / b) * 100).filter(
        (p) => p.t < Math.floor(Date.now() / 86_400_000) * DAY
      )
  },
  'treasury-holdings': raw('cg.treasury'),
  // Market
  'fear-greed': raw('fg.value'),
  'btc-dominance': raw('cc.btcd'),
  'stable-dominance': raw('cc.stabled'),
  'eth-btc': raw('bk.ethbtc')
}
