// Summary figures of an options chain for the Options panel: expected move, 25-delta risk reversal, put/call
// ratio, net GEX split around spot. Exact from Equities's quotes (Black-Scholes from each contract's own IV, the
// same model as the GEX of gex.ts): no estimate.

import type { OptionChain, OptionQuote } from './marketExtras'
import type { GexLevel, GexProfile } from './gex'
import { regularClose } from './usMarket'

export const RATE = 0.04 // risk-free rate, close enough
export const YEAR_SEC = 365 * 86400

// Normal cumulative distribution (Abramowitz-Stegun 7.1.26, error < 1.5e-7)
export function normCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * z)
  const poly =
    t *
    (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))))
  const erf = 1 - poly * Math.exp(-z * z)
  return x >= 0 ? (1 + erf) / 2 : (1 - erf) / 2
}

export const normPdf = (x: number): number => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI)

// Black-Scholes delta: N(d1) for a call, N(d1) − 1 for a put
export function bsDelta(
  spot: number,
  strike: number,
  iv: number,
  years: number,
  call: boolean
): number {
  const vt = iv * Math.sqrt(years)
  if (vt <= 0 || spot <= 0 || strike <= 0) return 0
  const d1 = (Math.log(spot / strike) + (RATE + (iv * iv) / 2) * years) / vt
  return call ? normCdf(d1) : normCdf(d1) - 1
}

// Black-Scholes price of a European option, no dividend
export function bsPrice(
  spot: number,
  strike: number,
  iv: number,
  years: number,
  call: boolean
): number {
  const vt = iv * Math.sqrt(years)
  const later = strike * Math.exp(-RATE * years) // the strike, discounted to today
  if (vt <= 0 || spot <= 0) return Math.max(0, call ? spot - later : later - spot)
  const d1 = (Math.log(spot / strike) + (RATE + (iv * iv) / 2) * years) / vt
  const d2 = d1 - vt
  return call
    ? spot * normCdf(d1) - later * normCdf(d2)
    : later * normCdf(-d2) - spot * normCdf(-d1)
}

// Implied volatility of a price (1 % to 500 %), undefined when no volatility gives it (below the intrinsic value)
export function impliedVol(
  price: number,
  spot: number,
  strike: number,
  years: number,
  call: boolean
): number | undefined {
  const at = (iv: number): number => bsPrice(spot, strike, iv, years, call)
  if (!(price > at(0.01) && price < at(5))) return undefined
  let [lo, hi] = [0.01, 5]
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (at(mid) < price) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

// Seconds left until the options of an expiry stop trading
// (16:00 New York, 13:00 the day before a holiday; `expiration` is midnight UTC of the day)
export const secondsToExpiry = (expiration: number, nowSec: number): number =>
  Math.max(0, regularClose('us', expiration + 43_200) - nowSec)

// Equities puts placeholder volatilities (0.00001, or several hundred %) on contracts that do not trade
export const usableIv = (iv: number | undefined): iv is number =>
  iv !== undefined && iv >= 0.01 && iv <= 5

// Middle of the quote, or the last trade when the market is closed (bid / ask at 0)
const priceOf = (q: OptionQuote): number | undefined =>
  q.bid !== undefined && q.ask !== undefined && q.bid > 0 && q.ask > 0
    ? (q.bid + q.ask) / 2
    : q.lastPrice

export interface ExpectedMove {
  expiration: number
  strike: number // at-the-money strike of the straddle
  move: number // price of the straddle: ± move the options price in until the expiry
  pct: number // move / spot
  atmIv?: number // mean IV of the call and the put of that strike
  seconds: number // left until the expiry
}

// At-the-money straddle of one expiry: call + put of the strike nearest to spot
export function expectedMove(
  chain: OptionChain,
  spot: number,
  nowSec: number
): ExpectedMove | undefined {
  const puts = new Map(chain.puts.map((p) => [p.strike, p]))
  const pairs = chain.calls.flatMap((c) => {
    const p = puts.get(c.strike)
    const cp = priceOf(c)
    const pp = p ? priceOf(p) : undefined
    return p && cp !== undefined && pp !== undefined ? [{ c, p, move: cp + pp }] : []
  })
  if (pairs.length === 0 || spot <= 0) return undefined
  const atm = pairs.reduce((b, x) =>
    Math.abs(x.c.strike - spot) < Math.abs(b.c.strike - spot) ? x : b
  )
  const ivs = [atm.c.impliedVolatility, atm.p.impliedVolatility].filter(usableIv)
  return {
    expiration: chain.expiration,
    strike: atm.c.strike,
    move: atm.move,
    pct: atm.move / spot,
    atmIv: ivs.length === 0 ? undefined : ivs.reduce((a, v) => a + v, 0) / ivs.length,
    seconds: secondsToExpiry(chain.expiration, nowSec)
  }
}

export interface RiskReversal {
  expiration: number
  call: { strike: number; iv: number; delta: number }
  put: { strike: number; iv: number; delta: number }
  value: number // IV of the 25Δ call − IV of the 25Δ put, in volatility points (negative: puts richer)
}

// 25-delta risk reversal of one expiry: the call and the put whose delta (from their own IV) is nearest to ±0.25
export function riskReversal25(
  chain: OptionChain,
  spot: number,
  nowSec: number
): RiskReversal | undefined {
  const years = Math.max(3600, secondsToExpiry(chain.expiration, nowSec)) / YEAR_SEC
  const nearest = (
    rows: OptionQuote[],
    call: boolean
  ): { strike: number; iv: number; delta: number } | undefined =>
    rows
      .filter((r) => usableIv(r.impliedVolatility) && (r.bid ?? 0) + (r.lastPrice ?? 0) > 0)
      .map((r) => {
        const iv = r.impliedVolatility as number
        return { strike: r.strike, iv, delta: bsDelta(spot, r.strike, iv, years, call) }
      })
      .reduce<{ strike: number; iv: number; delta: number } | undefined>(
        (b, x) =>
          b === undefined || Math.abs(Math.abs(x.delta) - 0.25) < Math.abs(Math.abs(b.delta) - 0.25)
            ? x
            : b,
        undefined
      )
  const call = nearest(chain.calls, true)
  const put = nearest(chain.puts, false)
  // no contract near 25 delta (an expiry a few hours away): no figure rather than a wrong one
  const near25 = (d: number): boolean => Math.abs(Math.abs(d) - 0.25) <= 0.1
  return call && put && near25(call.delta) && near25(put.delta)
    ? { expiration: chain.expiration, call, put, value: (call.iv - put.iv) * 100 }
    : undefined
}

export interface PutCallRatio {
  oi?: number // Σ open interest of the puts / of the calls
  volume?: number // same with the day's volume
  expirations: number
}

export function putCallRatio(chains: OptionChain[]): PutCallRatio {
  const sum = (rows: OptionQuote[], f: (q: OptionQuote) => number | undefined): number =>
    rows.reduce((a, q) => a + (f(q) ?? 0), 0)
  const ratio = (f: (q: OptionQuote) => number | undefined): number | undefined => {
    const calls = chains.reduce((a, c) => a + sum(c.calls, f), 0)
    const puts = chains.reduce((a, c) => a + sum(c.puts, f), 0)
    return calls > 0 ? puts / calls : undefined
  }
  return {
    oi: ratio((q) => q.openInterest),
    volume: ratio((q) => q.volume),
    expirations: chains.length
  }
}

export interface GexSplit {
  top?: GexLevel // strike with the largest net GEX, either sign
  above: number // net GEX of the strikes above spot
  below: number // net GEX of the strikes below spot
}

export function gexSplit(profile: GexProfile): GexSplit {
  const top =
    profile.levels.length === 0
      ? undefined
      : profile.levels.reduce((b, l) => (Math.abs(l.net) > Math.abs(b.net) ? l : b))
  const side = (f: (l: GexLevel) => boolean): number =>
    profile.levels.filter(f).reduce((a, l) => a + l.net, 0)
  return {
    top,
    above: side((l) => l.strike > profile.spot),
    below: side((l) => l.strike < profile.spot)
  }
}
