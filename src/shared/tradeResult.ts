// Result of the trades closed in the Journal, and of a day of them (colours of its calendar). Pure.

export interface TradeLeg {
  side?: 'long' | 'short'
  price?: number // entry price (opening) or exit price (closing)
  size?: number
  stop?: number
  outcome?: number // result typed by hand, in money
}

export interface TradeResult {
  money: number | null
  pct: number | null // move in favour of the trade, % of the entry price
  r: number | null // the same in risks: the entry to stop distance of the opening entry
}

// Profit or loss from the two entries (null when a price is missing)
const cents = (v: number): number => Math.round(v * 1e6) / 1e6
const moveOf = (open: TradeLeg, close: TradeLeg): number | null =>
  open.price === undefined || close.price === undefined
    ? null
    : (close.price - open.price) * (open.side === 'short' ? -1 : 1)
export function tradePnl(open: TradeLeg, close: TradeLeg): number | null {
  const move = moveOf(open, close)
  return move === null ? null : cents(move * (close.size ?? open.size ?? 1))
}

// A result typed by hand comes first; it needs the size to be told in % or in R
export function tradeResult(open: TradeLeg | undefined, close: TradeLeg): TradeResult {
  const money = close.outcome ?? (open ? tradePnl(open, close) : null)
  const entry = open?.price
  if (!open || money === null || entry === undefined || !(entry > 0))
    return { money, pct: null, r: null }
  // from the prices, never from the rounded money: a coin at 0.0000039 has no cents
  const size = close.size ?? open.size ?? 0 // a part of the trade may be closed
  const move = close.outcome === undefined ? moveOf(open, close) : size > 0 ? money / size : null
  if (move === null) return { money, pct: null, r: null }
  const risk = open.stop === undefined ? 0 : (entry - open.stop) * (open.side === 'short' ? -1 : 1)
  return { money, pct: (move / entry) * 100, r: risk > 0 ? move / risk : null }
}

// A trade closed in several parts: the money added up, the moves averaged on the sizes
export function closedResult(open: TradeLeg | undefined, closes: TradeLeg[]): TradeResult {
  const parts = closes.map((c) => ({
    ...tradeResult(open, c),
    size: c.size ?? open?.size ?? 1
  }))
  const total = (values: (number | null)[]): number | null =>
    values.reduce<number | null>((s, v) => (s === null || v === null ? null : s + v), 0)
  const size = total(parts.map((x) => x.size)) || 1
  const mean = (unit: 'pct' | 'r'): number | null =>
    total(parts.map((x) => (x[unit] === null ? null : (x[unit] * x.size) / size)))
  const money = total(parts.map((x) => x.money))
  return parts.length === 0
    ? { money: null, pct: null, r: null }
    : { money: money === null ? null : cents(money), pct: mean('pct'), r: mean('r') }
}

// Units of a trade still open after these closes. null: its size was not written. A close without a size takes all.
export function leftToClose(open: TradeLeg, closes: TradeLeg[]): number | null {
  if (open.size === undefined) return null
  if (closes.some((c) => c.size === undefined)) return 0
  // decimals added up: 0.1 + 0.2 closes 0.3
  const left = Number(closes.reduce((s, c) => s - (c.size ?? 0), open.size).toPrecision(12))
  return left > open.size * 1e-9 ? left : 0
}
// Without a size, the first close ends the trade
export const isClosed = (open: TradeLeg, closes: TradeLeg[]): boolean =>
  closes.length > 0 && !leftToClose(open, closes)

export type ResultUnit = 'r' | 'pct' | 'money'
export interface DayResult {
  unit: ResultUnit
  mean: number
  counted: number // trades in the mean
  closed: number // trades closed that day
  tone: 'win' | 'flat' | 'loss'
}

const FLAT: Record<ResultUnit, number> = { r: 0.1, pct: 0.1, money: 0 }

// Average result of the trades closed in a day, in one unit: R when every trade that can be compared has it, else %,
// else the money typed by hand. null when no trade has a result.
export function dayResult(trades: TradeResult[]): DayResult | null {
  const comparable = trades.filter((x) => x.pct !== null)
  const unit: ResultUnit =
    comparable.length === 0 ? 'money' : comparable.every((x) => x.r !== null) ? 'r' : 'pct'
  const values = trades.flatMap((x) => (x[unit] === null ? [] : [x[unit]]))
  if (values.length === 0) return null
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return {
    unit,
    mean,
    counted: values.length,
    closed: trades.length,
    tone: Math.abs(mean) <= FLAT[unit] ? 'flat' : mean > 0 ? 'win' : 'loss'
  }
}
