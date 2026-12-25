// Profit / loss of a strategy against the price of the underlying on the day its nearest options expire, and the
// probabilities read from it. Per share, before fees. Options expiring that day are worth their intrinsic value;
// one that expires later (the far leg of a diagonal) is valued by Black-Scholes with its IV unchanged: an estimate.

import { bsPrice, normCdf, RATE, YEAR_SEC } from './optionStats'
import type { StrategyLeg } from './optionStrategies'

export interface Position {
  legs: StrategyLeg[]
  net: number // cash at entry per share: > 0 received, < 0 paid
  horizon: number // seconds: the expiry at which the result is read
}

const legValue = (leg: StrategyLeg, price: number, horizon: number): number => {
  if (leg.kind === 'shares') return price
  const strike = leg.strike as number
  const call = leg.kind === 'call'
  const years = ((leg.expiration ?? horizon) - horizon) / YEAR_SEC
  if (years > 0 && leg.iv !== undefined && price > 0)
    return bsPrice(price, strike, leg.iv, years, call)
  return Math.max(0, call ? price - strike : strike - price)
}

export const pnlAt = ({ legs, net, horizon }: Position, price: number): number =>
  legs.reduce((a, l) => a + (l.action === 'buy' ? 1 : -1) * legValue(l, price, horizon), net)

// Prices to sample: evenly spaced, plus every strike (the only kinks of the curve)
export function samplePrices(pos: Position, lo: number, hi: number, count: number): number[] {
  const strikes = pos.legs.flatMap((l) =>
    l.strike !== undefined && l.strike > lo && l.strike < hi ? [l.strike] : []
  )
  const even = Array.from({ length: count + 1 }, (_, i) => lo + ((hi - lo) * i) / count)
  return [...new Set([...even, ...strikes])].sort((a, b) => a - b)
}

// Prices where the result changes sign, between lo and hi
export function zerosOf(pos: Position, lo: number, hi: number, count = 600): number[] {
  const f = (s: number): number => pnlAt(pos, s)
  const root = (a: number, b: number): number => {
    const up = f(b) > 0
    let [x, y] = [a, b]
    for (let i = 0; i < 60; i++) {
      const m = (x + y) / 2
      if (f(m) > 0 === up) y = m
      else x = m
    }
    return (x + y) / 2
  }
  const xs = samplePrices(pos, lo, hi, count)
  return xs.slice(1).flatMap((b, i) => (f(xs[i]) > 0 !== f(b) > 0 ? [root(xs[i], b)] : []))
}

// Distribution of the price at the expiry: log-normal around the forward price, width from one implied volatility
export interface PriceModel {
  spot: number
  iv: number
  years: number
}

export const probBelow = ({ spot, iv, years }: PriceModel, price: number): number =>
  price <= 0
    ? 0
    : price === Infinity
      ? 1
      : normCdf((Math.log(price / spot) - (RATE - (iv * iv) / 2) * years) / (iv * Math.sqrt(years)))

// Probability that the position ends above zero: the weight of every price range where the result is a profit
export function probabilityOfProfit(pos: Position, model: PriceModel): number | undefined {
  if (!(model.spot > 0 && model.iv > 0 && model.years > 0)) return undefined
  const top =
    Math.max(model.spot, ...pos.legs.map((l) => l.strike ?? 0)) *
    Math.max(3, Math.exp(5 * model.iv * Math.sqrt(model.years)))
  const edges = [0, ...zerosOf(pos, 0, top, 2000), Infinity]
  return edges.slice(1).reduce((sum, b, i) => {
    const a = edges[i]
    const inside = pnlAt(pos, b === Infinity ? Math.max(top, a * 1.01) : (a + b) / 2)
    return inside > 0 ? sum + probBelow(model, b) - probBelow(model, a) : sum
  }, 0)
}
