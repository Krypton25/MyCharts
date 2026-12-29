import { newId } from './newId'
import { movesSince, type BarSeen, type PriceMove } from './priceMoves'
import type { StrategyTrade } from './strategy'
import type { Candle } from './types'

// Paper trading: fictional portfolios, with orders typed by hand or played by a strategy ("live" scripts that are
// refreshed on demand). Pure functions only: the panel (panels/PaperPanel.tsx) keeps the state in the profile.

export type PaperKind = 'spot' | 'perp'

export interface PaperTrade {
  id: string // unique: a script trade has a stable id so a second refresh does not add it twice
  t: number // ms
  providerId: string
  symbol: string
  kind: PaperKind
  side: 'buy' | 'sell'
  qty: number
  price: number
  fee: number // in the currency of the portfolio
  leverage?: number // perpetual only: leverage chosen for this order (older trades: the leverage of the portfolio)
  fundingPct?: number // perpetual only: periodic maintenance (funding) fee, % of the position value per period; > 0 = longs pay, shorts receive
  fundingHours?: number // perpetual only: length of that period in hours (8 on most exchanges)
  src: string // 'manual', 'limit', 'stop', 'liquidation', or the id of the live run that placed it
}

// Placed by a strategy followed live (src is then the id of the run)
export const isScriptTrade = (t: Pick<PaperTrade, 'src'>): boolean =>
  !['manual', 'limit', 'stop', 'liquidation'].includes(t.src)

export const DEFAULT_FUNDING_HOURS = 8
export const DEFAULT_FUNDING_PCT = 0.01
export const fundingPerMs = (pct: number | undefined, hours: number | undefined): number =>
  pct !== undefined && Number.isFinite(pct)
    ? pct / 100 / (Math.max(0.01, hours ?? DEFAULT_FUNDING_HOURS) * 3_600_000)
    : 0

// A strategy followed "live": only the signals after `startedAt` count, the history before is ignored
export interface PaperLiveRun {
  id: string
  strategyId: string
  name: string
  providerId: string
  symbol: string
  timeframe: string
  kind: PaperKind
  sizeUsd: number // value of each entry
  leverage?: number // perpetual only: leverage of each entry
  fundingPct?: number // perpetual only: funding fee of each entry (see PaperTrade)
  fundingHours?: number
  startedAt: number // ms
  lastRefresh: number | null
  error?: string
  skippedAt?: number[] // time (seconds) of the entries skipped for lack of cash since the start
}

const MAX_SKIPPED = 500

// The entries skipped since a run started: those of the bars just replayed, and the older ones already noted
export const skippedSince = (
  run: PaperLiveRun,
  report: { from: number; skippedAt: number[] }
): number[] =>
  [
    ...(run.skippedAt ?? []).filter((time) => time < report.from),
    ...report.skippedAt.filter((time) => time * 1000 >= run.startedAt)
  ].slice(-MAX_SKIPPED)

// A pending order waiting for the price: a limit (buy lower / sell higher) or a stop (buy higher / sell lower).
// It is checked against the live quote; when the price is reached it becomes a trade (src 'limit' or 'stop').
export type PaperOrderType = 'limit' | 'stop'

export interface PaperOrder {
  id: string
  createdAt: number // ms
  providerId: string
  symbol: string
  kind: PaperKind
  side: 'buy' | 'sell'
  type: PaperOrderType
  trigger: number // price that fills (limit) or triggers (stop) the order
  sizeUsd: number // value of the order, in the currency of the portfolio
  leverage?: number // perpetual only: leverage of this order
  fundingPct?: number // perpetual only: funding fee of this order (see PaperTrade)
  fundingHours?: number
}

export interface PaperPortfolio {
  id: string
  name: string
  capital: number // initial capital
  leverage: number // legacy default leverage (the leverage is now chosen for each perpetual order)
  feeSpotPct: number // % of the value of each spot order
  feePerpPct: number // % of the value of each perpetual order
  createdAt: number
  trades: PaperTrade[]
  live: PaperLiveRun[]
  orders: PaperOrder[] // limit and stop orders not filled yet
}

export interface PaperState {
  portfolios: PaperPortfolio[]
  active: string
}

export const PAPER_MARKS_HIDDEN_PREF = 'paperMarksHidden' // pref: the buy / sell marks are hidden on the charts (eye of the legend)
export const PAPER_MARKS_REMOVED_PREF = 'paperMarksRemoved' // pref: not shown on the charts at all (trash of the legend, "Show on chart" of the panel)
export const MAX_PORTFOLIOS = 12
export const MAX_TRADES = 5000
export const MAX_ORDERS = 50
export const DEFAULT_FEE_SPOT = 0.1
export const DEFAULT_FEE_PERP = 0.05

const num = (v: unknown, fallback: number, min: number, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback

export function newPortfolio(name: string): PaperPortfolio {
  return {
    id: newId(),
    name,
    capital: 10000,
    leverage: 1,
    feeSpotPct: DEFAULT_FEE_SPOT,
    feePerpPct: DEFAULT_FEE_PERP,
    createdAt: Date.now(),
    trades: [],
    live: [],
    orders: []
  }
}

export function sanitizePaper(raw: unknown): PaperState {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const list = Array.isArray(x.portfolios) ? x.portfolios : []
  const portfolios: PaperPortfolio[] = []
  for (const p of list.slice(0, MAX_PORTFOLIOS)) {
    const r = (typeof p === 'object' && p !== null ? p : {}) as Record<string, unknown>
    if (typeof r.id !== 'string' || typeof r.name !== 'string') continue
    const trades = (Array.isArray(r.trades) ? r.trades : [])
      .filter(
        (t): t is PaperTrade =>
          typeof t === 'object' &&
          t !== null &&
          typeof (t as PaperTrade).id === 'string' &&
          typeof (t as PaperTrade).symbol === 'string' &&
          typeof (t as PaperTrade).providerId === 'string' &&
          ((t as PaperTrade).side === 'buy' || (t as PaperTrade).side === 'sell') &&
          // one missing figure and every total of the portfolio would be lost
          [
            (t as PaperTrade).t,
            (t as PaperTrade).qty,
            (t as PaperTrade).price,
            (t as PaperTrade).fee
          ].every(Number.isFinite)
      )
      .slice(-MAX_TRADES)
    const live = (Array.isArray(r.live) ? r.live : []).filter(
      (l): l is PaperLiveRun =>
        typeof l === 'object' &&
        l !== null &&
        typeof (l as PaperLiveRun).id === 'string' &&
        Number.isFinite((l as PaperLiveRun).startedAt) &&
        ((l as PaperLiveRun).skippedAt === undefined ||
          Array.isArray((l as PaperLiveRun).skippedAt))
    )
    const orders = (Array.isArray(r.orders) ? r.orders : [])
      .filter((o): o is PaperOrder => {
        const x = o as PaperOrder
        return (
          typeof o === 'object' &&
          o !== null &&
          typeof x.id === 'string' &&
          Number.isFinite(x.trigger) &&
          x.trigger > 0 &&
          Number.isFinite(x.sizeUsd) &&
          x.sizeUsd > 0 &&
          (x.type === 'limit' || x.type === 'stop') &&
          (x.side === 'buy' || x.side === 'sell')
        )
      })
      .slice(-MAX_ORDERS)
    portfolios.push({
      id: r.id,
      name: r.name.slice(0, 40),
      capital: num(r.capital, 10000, 1, 1e12),
      leverage: num(r.leverage, 1, 1, 125),
      feeSpotPct: num(r.feeSpotPct, DEFAULT_FEE_SPOT, 0, 5),
      feePerpPct: num(r.feePerpPct, DEFAULT_FEE_PERP, 0, 5),
      createdAt: num(r.createdAt, Date.now(), 0, Number.MAX_SAFE_INTEGER),
      trades,
      live,
      orders
    })
  }
  if (portfolios.length === 0) portfolios.push(newPortfolio('Portfolio 1'))
  const active =
    typeof x.active === 'string' && portfolios.some((p) => p.id === x.active)
      ? x.active
      : portfolios[0].id
  return { portfolios, active }
}

export const feeOf = (p: PaperPortfolio, kind: PaperKind, qty: number, price: number): number =>
  Math.abs(qty * price) * ((kind === 'perp' ? p.feePerpPct : p.feeSpotPct) / 100)

export interface PaperPosition {
  key: string // provider|symbol|kind
  providerId: string
  symbol: string
  kind: PaperKind
  qty: number // > 0 long, < 0 short (perpetual only)
  avg: number // average entry price
  lev: number // effective leverage of the position (1 for spot)
}

export interface PaperSummary {
  positions: PaperPosition[]
  realized: number
  fees: number
  funding: number // funding fees paid on the perpetual positions (negative: received)
  unrealized: number
  equity: number
  margin: number // locked by the open positions (spot: their whole value; perpetual: value / leverage)
  free: number // equity - margin
}

export const priceKey = (providerId: string, symbol: string): string => `${providerId}|${symbol}`

export const tradeLeverage = (
  p: PaperPortfolio,
  tr: Pick<PaperTrade, 'kind' | 'leverage'>
): number => (tr.kind === 'perp' ? Math.min(125, Math.max(1, tr.leverage ?? p.leverage ?? 1)) : 1)

// Replays the trades in order: a trade first closes the opposite position (realised profit), the rest opens or adds.
// The leverage belongs to each order: the margin of a position is the sum of the margins of the orders that opened it.
export function summarize(
  p: PaperPortfolio,
  prices: Record<string, number>,
  now: number = Date.now()
): PaperSummary {
  const pos = new Map<
    string,
    PaperPosition & { cost: number; mb: number; fr: number; lastT: number }
  >()
  let realized = 0
  let fees = 0
  let funding = 0
  const trades = [...p.trades].sort((a, b) => a.t - b.t)
  for (const tr of trades) {
    fees += tr.fee
    const key = `${tr.providerId}|${tr.symbol}|${tr.kind}`
    const cur = pos.get(key) ?? {
      key,
      providerId: tr.providerId,
      symbol: tr.symbol,
      kind: tr.kind,
      qty: 0,
      avg: 0,
      lev: 1,
      cost: 0,
      mb: 0,
      fr: 0,
      lastT: tr.t
    }
    // Funding accrued on the position since the previous order, on its entry value (a position held for a whole period pays rate × value)
    if (cur.qty !== 0 && cur.fr !== 0 && tr.t > cur.lastT)
      funding += cur.qty * cur.avg * cur.fr * (tr.t - cur.lastT)
    cur.lastT = tr.t
    if (cur.qty === 0) cur.fr = 0
    const signed = tr.side === 'buy' ? tr.qty : -tr.qty
    const lev = tradeLeverage(p, tr)
    if (cur.qty === 0 || Math.sign(cur.qty) === Math.sign(signed)) {
      const total = Math.abs(cur.qty) + Math.abs(signed)
      cur.avg = (cur.avg * Math.abs(cur.qty) + tr.price * Math.abs(signed)) / total
      cur.qty += signed
      cur.cost += Math.abs(signed) * tr.price
      cur.mb += (Math.abs(signed) * tr.price) / lev
    } else {
      const closing = Math.min(Math.abs(cur.qty), Math.abs(signed))
      realized += closing * (tr.price - cur.avg) * Math.sign(cur.qty)
      const left = Math.abs(signed) - closing
      const keep = 1 - closing / Math.abs(cur.qty)
      cur.cost *= keep
      cur.mb *= keep
      cur.qty += signed
      if (Math.abs(cur.qty) < 1e-12) {
        cur.qty = 0
        cur.avg = 0
        cur.cost = 0
        cur.mb = 0
      } else if (left > 0) {
        cur.avg = tr.price // the position flipped
        cur.cost = left * tr.price
        cur.mb = (left * tr.price) / lev
      }
    }
    // the fee of the order that opens or adds to the position becomes the fee of the position
    if (
      tr.kind === 'perp' &&
      tr.fundingPct !== undefined &&
      cur.qty !== 0 &&
      Math.sign(cur.qty) === Math.sign(signed)
    )
      cur.fr = fundingPerMs(tr.fundingPct, tr.fundingHours)
    cur.lev = cur.mb > 0 ? Math.max(1, cur.cost / cur.mb) : 1
    pos.set(key, cur)
  }
  // Still open: funding from the last order up to now
  for (const cur of pos.values()) {
    if (Math.abs(cur.qty) > 1e-12 && cur.fr !== 0 && now > cur.lastT)
      funding +=
        cur.qty *
        (prices[priceKey(cur.providerId, cur.symbol)] ?? cur.avg) *
        cur.fr *
        (now - cur.lastT)
  }
  // the bookkeeping fields stay inside: a position shown is its public part only
  const positions = [...pos.values()]
    .filter((q) => Math.abs(q.qty) > 1e-12)
    .map(({ cost, mb, fr, lastT, ...q }) => q)
  let unrealized = 0
  let margin = 0
  for (const q of positions) {
    const px = prices[priceKey(q.providerId, q.symbol)] ?? q.avg
    unrealized += q.qty * (px - q.avg)
    margin += (Math.abs(q.qty) * px) / q.lev
  }
  const value = p.capital + realized - fees - funding + unrealized
  const equity = Math.abs(value) < p.capital * 1e-9 ? 0 : value // liquidated: 0, not a rounding under it
  return { positions, realized, fees, funding, unrealized, equity, margin, free: equity - margin }
}

type Ticker = Pick<PaperTrade, 'providerId' | 'symbol' | 'kind'>
const heldIn = (positions: PaperPosition[], t: Ticker): number =>
  positions.find((q) => q.providerId === t.providerId && q.symbol === t.symbol && q.kind === t.kind)
    ?.qty ?? 0
const heldOf = (p: PaperPortfolio, t: Ticker): number => heldIn(summarize(p, {}).positions, t)

// The positions are worked out from all the trades: the oldest are never dropped
export const PAPER_FULL = `This portfolio is full (${MAX_TRADES} trades): go on in a new one`

// Can this order be placed? Returns an error text, or null
export function checkOrder(
  p: PaperPortfolio,
  prices: Record<string, number>,
  t: Omit<PaperTrade, 'id' | 't'>
): string | null {
  if (!(t.qty > 0) || !(t.price > 0)) return 'Quantity and price must be above zero'
  if (p.trades.length >= MAX_TRADES) return PAPER_FULL
  const before = summarize(p, prices)
  const held = heldIn(before.positions, t)
  if (t.kind === 'spot' && t.side === 'sell' && t.qty > held + 1e-12)
    return 'A spot position cannot go short: sell at most what you hold'
  const after = summarize(
    { ...p, trades: [...p.trades, { ...t, id: 'check', t: Date.now() }] },
    { ...prices, [priceKey(t.providerId, t.symbol)]: t.price }
  )
  if (after.margin > after.equity + 1e-9 && after.margin > before.margin)
    return 'Not enough free capital for this order'
  return null
}

export interface EquityPoint {
  t: number // ms
  value: number // portfolio value
}

// Portfolio value over time: the start, the value after each order (open positions marked at the price of the
// latest order on their symbol), and now. Long histories are sampled to stay light.
export function equityCurve(p: PaperPortfolio, nowEquity: number, now: number): EquityPoint[] {
  const trades = [...p.trades].sort((a, b) => a.t - b.t)
  const pts: EquityPoint[] = [{ t: p.createdAt, value: p.capital }]
  const step = Math.max(1, Math.ceil(trades.length / 300))
  const marks: Record<string, number> = {}
  const done: PaperTrade[] = []
  trades.forEach((tr, i) => {
    done.push(tr)
    marks[priceKey(tr.providerId, tr.symbol)] = tr.price
    if (i % step === 0 || i === trades.length - 1)
      pts.push({
        t: Math.max(tr.t, p.createdAt),
        value: summarize({ ...p, trades: done }, marks, tr.t).equity
      })
  })
  pts.push({ t: Math.max(now, pts[pts.length - 1].t), value: nowEquity })
  return pts
}

// ---------- Limit and stop orders ----------

// Is the pending order allowed at this price? A limit must wait for a better price than the market, a stop for a
// worse one (otherwise it would be a market order). Returns an error text, or null.
export function checkPendingOrder(
  type: PaperOrderType,
  side: 'buy' | 'sell',
  trigger: number,
  last: number
): string | null {
  if (!(trigger > 0)) return 'Enter the price of the order'
  if (!(last > 0)) return 'No quote available right now'
  if (type === 'limit' && side === 'buy' && trigger >= last)
    return 'A buy limit must be below the current price'
  if (type === 'limit' && side === 'sell' && trigger <= last)
    return 'A sell limit must be above the current price'
  if (type === 'stop' && side === 'buy' && trigger <= last)
    return 'A buy stop must be above the current price'
  if (type === 'stop' && side === 'sell' && trigger >= last)
    return 'A sell stop must be below the current price'
  return null
}

// ---------- Pending orders ----------

// The prices of a check: the latest bars, and where the previous check had left them
export interface LivePrices {
  [priceKey: string]: { last: number; bars: Candle[]; seen?: BarSeen; checkedAt?: number }
}

export interface PaperResult {
  state: PaperState
  filled: PaperTrade[] // the orders that became trades
  rejected: string[] // "SYMBOL: reason" of the orders reached but refused (margin, cash...)
  liquidated: PaperTrade[]
}

// Price at which a waiting order fills, null when the price has not come to it. At its own price, or at the opening of
// a bar that starts beyond it: better for a limit, worse for a stop.
export function pendingFill(o: PaperOrder, moves: PriceMove[]): number | null {
  const falling = (o.type === 'limit') === (o.side === 'buy') // the price comes down to it
  const hit = moves.find((m) => (falling ? m.low <= o.trigger : m.high >= o.trigger))
  if (!hit) return null
  const open = hit.open ?? o.trigger
  return falling ? Math.min(open, o.trigger) : Math.max(open, o.trigger)
}

// What the price did since a moment (an order placed, a position changed) or since the last check, whichever is later:
// the bar that moment falls in counts for where it stands now, its wicks may be older
const movesFor = (sinceMs: number, p: LivePrices[string]): PriceMove[] =>
  movesSince(
    p.bars,
    p.seen && p.checkedAt !== undefined && sinceMs <= p.checkedAt
      ? p.seen
      : {
          time: p.bars.findLast((b) => b.time * 1000 <= sinceMs)?.time ?? 0,
          high: Infinity,
          low: -Infinity
        }
  )

// When the state of a portfolio last changed: what the price did before says nothing about what it holds now
export const lastTradeAt = (p: PaperPortfolio): number =>
  p.trades.reduce((t, x) => Math.max(t, x.t), p.createdAt)

const hasPerp = (positions: PaperPosition[]): boolean => positions.some((q) => q.kind === 'perp')

type Mark = Pick<PriceMove, 'low' | 'high'> & { open: number }

// The perpetuals share the whole account as their margin: the prices, on the way of these bars, at which closing every
// position leaves nothing. null: the account holds. The account stops there, at zero, even when the price jumped
// further, as a real platform takes over what is left.
function liquidationPrices(
  p: PaperPortfolio,
  { positions, realized, fees, funding }: PaperSummary,
  marks: ReadonlyMap<string, Mark>
): Map<string, number> | null {
  if (!hasPerp(positions)) return null
  // value once all is closed, fees paid = fixed + sum of (slope x price), a slope per symbol
  const slopes = new Map<string, number>()
  const average = new Map<string, { value: number; qty: number }>()
  let fixed = p.capital + realized - fees - funding
  for (const q of positions) {
    const k = priceKey(q.providerId, q.symbol)
    slopes.set(k, (slopes.get(k) ?? 0) + q.qty - feeOf(p, q.kind, q.qty, 1))
    fixed -= q.qty * q.avg
    const a = average.get(k) ?? { value: 0, qty: 0 }
    const size = Math.abs(q.qty)
    average.set(k, { value: a.value + size * q.avg, qty: a.qty + size })
  }
  const at = (
    price: (k: string, slope: number, mark: Mark) => number
  ): Map<string, number> | null => {
    const out = new Map<string, number>()
    for (const [k, slope] of slopes) {
      const mark = marks.get(k)
      if (!mark) return null // the price of one position is not known
      out.set(k, price(k, slope, mark))
    }
    return out
  }
  const worth = (prices: Map<string, number>): number =>
    [...slopes].reduce((s, [k, slope]) => s + slope * (prices.get(k) ?? 0), fixed)

  const worst = at((_, slope, m) => (slope > 0 ? m.low : m.high))
  const open = at((_k, _slope, m) => m.open)
  if (!worst || !open || worth(worst) > 0) return null
  // from where the price was to where it went; a bar that opens past the limit is measured from the entries
  const start =
    worth(open) > 0
      ? open
      : new Map([...average].map(([k, a]): [string, number] => [k, a.value / a.qty]))
  const share = worth(start) / (worth(start) - worth(worst))
  const prices = new Map(
    [...start].map(([k, v]): [string, number] => [k, v + share * ((worst.get(k) ?? v) - v)])
  )
  return [...prices.values()].every((v) => Number.isFinite(v) && v > 0) ? prices : worst
}

const liquidationTrades = (
  p: PaperPortfolio,
  positions: PaperPosition[],
  prices: ReadonlyMap<string, number>,
  now: number
): PaperTrade[] =>
  positions.map(({ providerId, symbol, kind, qty, lev }) => {
    const price = prices.get(priceKey(providerId, symbol)) ?? 0
    return {
      id: newId(),
      t: now,
      providerId,
      symbol,
      kind,
      side: qty > 0 ? 'sell' : 'buy',
      qty: Math.abs(qty),
      price,
      fee: feeOf(p, kind, qty, price),
      src: 'liquidation',
      ...(kind === 'perp' ? { leverage: lev } : {})
    }
  })

// The trade of a waiting order that fills at `price`
function orderTrade(p: PaperPortfolio, o: PaperOrder, price: number, now: number): PaperTrade {
  const asked = o.sizeUsd / o.trigger // the quantity chosen, whatever the price it fills at
  const held = heldOf(p, o)
  const qty = o.kind === 'spot' && o.side === 'sell' && held > 0 ? Math.min(asked, held) : asked
  return {
    id: newId(),
    t: now,
    providerId: o.providerId,
    symbol: o.symbol,
    kind: o.kind,
    side: o.side,
    qty,
    price,
    fee: feeOf(p, o.kind, qty, price),
    src: o.type,
    leverage: o.leverage,
    fundingPct: o.fundingPct,
    fundingHours: o.fundingHours
  }
}

// One portfolio, bar after bar: the orders the price reached and the liquidation, in the order they came. In one bar,
// the one nearer its open comes first; after a fill, the rest of that bar counts for its close only.
function followPrices(
  before: PaperPortfolio,
  fresh: LivePrices,
  last: Record<string, number>,
  now: number
): Omit<PaperResult, 'state'> & { portfolio: PaperPortfolio } {
  const filled: PaperTrade[] = []
  const rejected: string[] = []
  const liquidated: PaperTrade[] = []
  const byTime = (moves: PriceMove[]): Map<number, PriceMove> =>
    new Map(moves.map((m) => [m.time, m]))
  const ofOrder = new Map(
    before.orders.map((o) => {
      const prices = fresh[priceKey(o.providerId, o.symbol)]
      return [o.id, byTime(prices ? movesFor(o.createdAt, prices) : [])]
    })
  )
  const since = lastTradeAt(before)
  const ofSymbol = new Map(
    Object.entries(fresh).map(([k, prices]) => [k, byTime(movesFor(since, prices))])
  )
  const orderKeys = before.orders.map((o) => priceKey(o.providerId, o.symbol))
  let p = before
  let held = summarize(p, {}, now)
  const watched = new Set([
    ...orderKeys,
    ...held.positions.map((q) => priceKey(q.providerId, q.symbol))
  ])
  const times = [
    ...ofOrder.values(),
    ...[...ofSymbol].flatMap(([k, m]) => (watched.has(k) ? [m] : []))
  ]
    .flatMap((m) => [...m.keys()])
    .sort((a, b) => a - b)
  const price = new Map(Object.entries(last)) // of each symbol, before the bar looked at
  for (const [k, m] of ofSymbol) {
    const first = m.values().next().value
    if (first) price.set(k, first.open ?? first.close)
  }

  for (const time of new Set(times)) {
    let changed = false // a fill in this bar
    const markOf = (k: string, was: number): Mark => {
      const m = ofSymbol.get(k)?.get(time)
      if (!m) return { open: was, low: was, high: was }
      return changed
        ? { open: m.close, low: m.close, high: m.close }
        : { open: m.open ?? was, low: m.low, high: m.high }
    }
    for (;;) {
      const marks = new Map([...price].map(([k, was]) => [k, markOf(k, was)]))
      const limit = liquidationPrices(p, held, marks)
      const reached = p.orders.flatMap((o) => {
        const m = ofOrder.get(o.id)?.get(time)
        const at = m ? pendingFill(o, [m]) : null
        return at === null ? [] : [{ o, at }]
      })
      const next = reached.find(({ o, at }) => {
        if (!limit) return true
        const k = priceKey(o.providerId, o.symbol)
        const zero = limit.get(k)
        const open = marks.get(k)?.open ?? at
        return zero !== undefined && Math.abs(at - open) < Math.abs(zero - open)
      })
      if (next) {
        const { o, at } = next
        const trade = orderTrade(p, o, at, now)
        const problem = checkOrder(p, last, trade)
        if (problem) rejected.push(`${o.symbol}: ${problem}`)
        else {
          filled.push(trade)
          changed = true
        }
        p = {
          ...p,
          trades: problem ? p.trades : [...p.trades, trade],
          orders: p.orders.filter((x) => x !== o)
        }
      } else if (limit) {
        const trades = liquidationTrades(p, held.positions, limit, now)
        liquidated.push(...trades)
        p = { ...p, trades: [...p.trades, ...trades] }
        changed = true
      } else break
      held = summarize(p, {}, now)
    }
    for (const [k, m] of ofSymbol) {
      const close = m.get(time)?.close
      if (close !== undefined) price.set(k, close)
    }
  }
  return { portfolio: p, filled, rejected, liquidated }
}

// What the prices did since the last check, on every portfolio: the waiting orders they reached become trades (one
// reached but refused leaves the book with its reason), and an account with perpetuals that has nothing left is closed.
// Pure: the caller gets the prices (the main process, window shown or not). last: the latest known price of every
// position, for the margin.
export function applyPrices(
  cur: PaperState,
  fresh: LivePrices,
  last: Record<string, number>,
  now: number = Date.now()
): PaperResult {
  const results = cur.portfolios.map((p) => followPrices(p, fresh, last, now))
  const changed = results.some((r, i) => r.portfolio !== cur.portfolios[i])
  return {
    state: changed ? { ...cur, portfolios: results.map((r) => r.portfolio) } : cur,
    filled: results.flatMap((r) => r.filled),
    rejected: results.flatMap((r) => r.rejected),
    liquidated: results.flatMap((r) => r.liquidated)
  }
}

// ---------- Strategies followed live ----------

// The parts of a scale-in plan after the first one ("Long #2": main/strategy/ruleBroker.ts)
const isLaterPart = (tr: StrategyTrade): boolean => /^(Long|Short) #\d+$/.test(tr.entryId)

// The trades of a replayed strategy that are newer than the start of the run and not in the portfolio yet. An entry
// buys the size of the run whatever the strategy's own; a position closed in several parts gives one row per part, each
// with its share. A position the strategy already held at the start is left out whole.
// firstShare: the share of the whole position the entry of a scale-in plan buys (scaleInFirstShare). The parts then share
// the size of the run, in the proportions of the backtest; without a plan every entry has the whole size.
export function liveTrades(
  p: PaperPortfolio,
  run: PaperLiveRun,
  report: StrategyTrade[],
  firstShare?: number
): PaperTrade[] {
  const known = new Map(p.trades.map((x) => [x.id, x]))
  const groups = [
    ...Map.groupBy(
      report.filter((tr) => tr.entryPrice > 0),
      (tr) => `${run.id}:${tr.entryId}:${tr.entryTime}`
    )
  ].map(([id, parts]) => ({
    id,
    parts,
    first: parts[0],
    whole: parts.reduce((s, x) => s + x.size, 0)
  }))
  type Group = (typeof groups)[number]
  // the entry a later part adds to: the last one of its side before it
  const openerOf = (g: Group): Group =>
    firstShare === undefined || !isLaterPart(g.first)
      ? g
      : (groups.findLast(
          (x) =>
            !isLaterPart(x.first) &&
            x.first.dir === g.first.dir &&
            x.first.entryTime <= g.first.entryTime
        ) ?? g)
  const unitsOf = (g: Group): number => {
    const opener = openerOf(g)
    // a size by volatility: the share of its size the backtest gave that entry
    const units =
      (run.sizeUsd / opener.first.entryPrice) * (firstShare ?? 1) * (opener.first.sizeShare ?? 1)
    return opener === g ? units : (units * g.whole) / (opener.whole || 1)
  }
  const isNew = (g: Group): boolean => openerOf(g).first.entryTime * 1000 >= run.startedAt
  const perp = run.kind === 'perp'
  // an entry already in the portfolio is followed to its end, with the quantity it was bought with
  return groups.flatMap((g) => {
    const { id, parts, whole } = g
    const { dir, entryTime, entryPrice } = g.first
    const entry = known.get(`${id}:in`)
    if (!entry && !isNew(g)) return []
    const full = entry?.qty ?? unitsOf(g)
    const make = (
      tradeId: string,
      time: number,
      opens: boolean,
      price: number,
      qty: number
    ): PaperTrade => ({
      id: tradeId,
      t: time * 1000,
      providerId: run.providerId,
      symbol: run.symbol,
      kind: run.kind,
      side: (dir === 'long') === opens ? 'buy' : 'sell',
      qty,
      price,
      fee: feeOf(p, run.kind, qty, price),
      src: run.id,
      leverage: perp ? (run.leverage ?? 1) : undefined,
      fundingPct: perp ? run.fundingPct : undefined,
      fundingHours: perp ? run.fundingHours : undefined
    })
    const exits = parts
      .filter((x) => x.exitTime !== null && x.exitPrice !== null)
      .map((x, i) =>
        make(
          `${id}:out${i === 0 ? '' : `:${x.exitTime}:${x.exitId ?? i}`}`,
          x.exitTime as number,
          false,
          x.exitPrice as number,
          (full * x.size) / (whole || 1)
        )
      )
    return [make(`${id}:in`, entryTime, true, entryPrice, full), ...exits].filter((x) => {
      if (known.has(x.id)) return false
      known.set(x.id, x)
      return true
    })
  })
}

// ---------- CSV export ----------

const csvCell = (v: string | number): string => {
  const s = String(v)
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// Trades of a portfolio as CSV text (oldest first, dates in ISO UTC)
export function tradesToCsv(p: PaperPortfolio): string {
  const head = [
    'time_utc',
    'portfolio',
    'source',
    'symbol',
    'kind',
    'side',
    'quantity',
    'price',
    'value',
    'fee',
    'leverage',
    'origin'
  ]
  const rows = [...p.trades]
    .sort((a, b) => a.t - b.t)
    .map((tr) =>
      [
        new Date(tr.t).toISOString(),
        p.name,
        tr.providerId,
        tr.symbol,
        tr.kind,
        tr.side,
        tr.qty,
        tr.price,
        tr.qty * tr.price,
        tr.fee,
        tr.kind === 'perp' ? tradeLeverage(p, tr) : '',
        isScriptTrade(tr) ? 'script' : tr.src
      ]
        .map(csvCell)
        .join(',')
    )
  return [head.join(','), ...rows].join('\r\n') + '\r\n'
}
