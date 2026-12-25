// Classic option strategies built from one expiry of a chain (Options panel, Strategies tab): which strikes to buy
// and sell, what they cost, maximum profit / loss and breakevens at expiry. Study only, no order is ever sent.
// Strikes are picked by Black-Scholes delta (each contract's own IV), the usual way traders size them; buys are
// priced at the ask, sells at the bid, the last trade when the market is closed (Equities's IV is then meaningless: it
// is worked out from that last trade). Figures are per share: one lot is
// one contract (100 shares) per option leg, and 100 shares for a stock leg.

import { bsDelta, bsPrice, impliedVol, secondsToExpiry, usableIv, YEAR_SEC } from './optionStats'
import { pnlAt, samplePrices, zerosOf, type PriceModel } from './optionPayoff'
import type { OptionChain, OptionQuote } from './marketExtras'

export const CONTRACT_SIZE = 100

export type StrategyGroup = 'income' | 'directional' | 'volatility' | 'unusual'
export type StrategyId =
  | 'coveredCall'
  | 'diagonalCall'
  | 'cashSecuredPut'
  | 'marriedPut'
  | 'collar'
  | 'callDebitSpread'
  | 'putCreditSpread'
  | 'ironCondor'
  | 'shortStraddle'
  | 'longStraddle'
  | 'farStrangle'
  | 'steppedSpread'

export interface StrategyLeg {
  action: 'buy' | 'sell'
  kind: 'shares' | 'call' | 'put'
  strike?: number // options only
  price: number // per share: the stock price for shares, the premium for an option
  delta?: number // options only, sign of the contract (call > 0, put < 0)
  iv?: number // options only
  expiration?: number // seconds, only when it is not the expiry of the chain (far leg of a diagonal)
}

export interface Strategy {
  id: StrategyId
  group: StrategyGroup
  legs: StrategyLeg[]
  net: number // cash at entry per share: > 0 received (credit), < 0 paid (debit)
  maxProfit: number // per share, Infinity when unlimited
  maxLoss: number // per share, positive; Infinity when unlimited
  breakevens: number[] // prices of the underlying at expiry
  capital?: number // per share: cash tied up (cash-secured put)
  estimated?: boolean // maximum profit and breakevens rest on a modelled value (diagonal)
  costAboveWidth?: boolean // diagonal paid more than the distance between its strikes
  // Second step of the spread entered in two steps: the leg to sell later for what the first one cost, and the price
  // of the underlying at which the model values it at that amount today
  later?: { leg: StrategyLeg; trigger: number }
}

// The groups in display order, with their strategies
export const STRATEGY_GROUPS: { group: StrategyGroup; ids: StrategyId[] }[] = [
  {
    group: 'income',
    ids: ['coveredCall', 'diagonalCall', 'cashSecuredPut', 'marriedPut', 'collar']
  },
  { group: 'directional', ids: ['callDebitSpread', 'putCreditSpread'] },
  { group: 'volatility', ids: ['ironCondor', 'shortStraddle', 'longStraddle'] },
  { group: 'unusual', ids: ['farStrangle', 'steppedSpread'] }
]

const positive = (v: number | undefined): v is number => v !== undefined && v > 0

// A side quoted at 0 while the other one is live has no counterparty: no price, rather than an old trade
const quoted = (q: OptionQuote): boolean => positive(q.bid) || positive(q.ask)
const sidePrice = (q: OptionQuote, side: number | undefined): number | undefined =>
  positive(side) ? side : !quoted(q) && positive(q.lastPrice) ? q.lastPrice : undefined
const buyPrice = (q: OptionQuote): number | undefined => sidePrice(q, q.ask)
const sellPrice = (q: OptionQuote): number | undefined => sidePrice(q, q.bid)

// IV of a contract: Equities's while it is quoted, else worked out from the last trade
const ivOf = (q: OptionQuote, spot: number, years: number, call: boolean): number | undefined =>
  positive(q.bid) && positive(q.ask)
    ? usableIv(q.impliedVolatility)
      ? q.impliedVolatility
      : impliedVol((q.bid + q.ask) / 2, spot, q.strike, years, call)
    : !quoted(q) && positive(q.lastPrice)
      ? impliedVol(q.lastPrice, spot, q.strike, years, call)
      : usableIv(q.impliedVolatility)
        ? q.impliedVolatility
        : undefined

interface Priced {
  quote: OptionQuote
  delta: number
  iv: number
}

// Contracts with a usable IV and a price, each with its delta
function priced(rows: OptionQuote[], spot: number, years: number, call: boolean): Priced[] {
  return rows.flatMap((q) => {
    const iv = ivOf(q, spot, years, call)
    return iv === undefined
      ? []
      : [{ quote: q, iv, delta: bsDelta(spot, q.strike, iv, years, call) }]
  })
}

// Contract whose |delta| is nearest to the target, among those passing the filter
const byDelta = (
  rows: Priced[],
  target: number,
  keep: (p: Priced) => boolean = () => true
): Priced | undefined =>
  rows
    .filter(keep)
    .reduce<Priced | undefined>(
      (best, p) =>
        best === undefined ||
        Math.abs(Math.abs(p.delta) - target) < Math.abs(Math.abs(best.delta) - target)
          ? p
          : best,
      undefined
    )

const atStrike = (rows: Priced[], strike: number): Priced | undefined =>
  rows.find((p) => p.quote.strike === strike)

const leg = (action: 'buy' | 'sell', kind: 'call' | 'put', p: Priced): StrategyLeg | undefined => {
  const price = action === 'buy' ? buyPrice(p.quote) : sellPrice(p.quote)
  return price === undefined
    ? undefined
    : { action, kind, strike: p.quote.strike, price, delta: p.delta, iv: p.iv }
}

const shares = (spot: number): StrategyLeg => ({ action: 'buy', kind: 'shares', price: spot })

// Cash at entry of option legs: sells bring premium in, buys pay it
const netOf = (legs: StrategyLeg[]): number =>
  legs
    .filter((l) => l.kind !== 'shares')
    .reduce((a, l) => a + (l.action === 'sell' ? l.price : -l.price), 0)

const all = <T>(xs: (T | undefined)[]): T[] | undefined =>
  xs.every((x) => x !== undefined) ? (xs as T[]) : undefined

interface Context {
  spot: number
  years: number
  horizon: number // expiry of the chain
  calls: Priced[]
  puts: Priced[]
  far?: { expiration: number; calls: Priced[] } // later expiry, for the diagonal
}

type Builder = (ctx: Context) => Strategy | undefined

// Target deltas: ≈30Δ short options for income (about a 70 % chance of expiring worthless), 25Δ for the collar's
// wings, an at-the-money long leg for the debit spread, 20Δ / 10Δ for the iron condor's short / long strikes.
const BUILDERS: Record<StrategyId, Builder> = {
  coveredCall: ({ spot, calls }) => {
    const c = byDelta(calls, 0.3, (p) => p.quote.strike > spot)
    const legs = all([shares(spot), c && leg('sell', 'call', c)])
    if (!legs) return undefined
    const premium = legs[1].price
    const entry = spot - premium
    return {
      id: 'coveredCall',
      group: 'income',
      legs,
      net: premium - spot,
      maxProfit: (legs[1].strike as number) - entry,
      maxLoss: entry,
      breakevens: [entry]
    }
  },
  // Long call ≈80Δ far away in time, short call ≈30Δ at the expiry of the chain
  diagonalCall: ({ spot, calls, far, horizon }) => {
    if (!far) return undefined
    const l = byDelta(
      far.calls,
      0.8,
      (p) => p.quote.strike < spot && p.delta >= 0.65 && p.delta <= 0.95
    )
    const s = l && byDelta(calls, 0.3, (p) => p.quote.strike > spot)
    const legs = all([l && leg('buy', 'call', l), s && leg('sell', 'call', s)])
    if (!legs) return undefined
    legs[0].expiration = far.expiration
    const debit = -netOf(legs)
    if (debit <= 0) return undefined
    const pos = { legs, net: -debit, horizon }
    const [low, high] = legs.map((x) => x.strike as number)
    return {
      id: 'diagonalCall',
      group: 'income',
      legs,
      net: -debit,
      maxProfit: Math.max(...samplePrices(pos, 0, spot * 3, 600).map((x) => pnlAt(pos, x))),
      maxLoss: debit,
      breakevens: zerosOf(pos, 0, spot * 3),
      estimated: true,
      costAboveWidth: debit >= high - low
    }
  },
  cashSecuredPut: ({ spot, puts }) => {
    const p = byDelta(puts, 0.3, (x) => x.quote.strike < spot)
    const legs = all([p && leg('sell', 'put', p)])
    if (!legs) return undefined
    const k = legs[0].strike as number
    const premium = legs[0].price
    return {
      id: 'cashSecuredPut',
      group: 'income',
      legs,
      net: premium,
      maxProfit: premium,
      maxLoss: k - premium,
      breakevens: [k - premium],
      capital: k
    }
  },
  marriedPut: ({ spot, puts }) => {
    const p = byDelta(puts, 0.3, (x) => x.quote.strike <= spot)
    const legs = all([shares(spot), p && leg('buy', 'put', p)])
    if (!legs) return undefined
    const k = legs[1].strike as number
    const premium = legs[1].price
    return {
      id: 'marriedPut',
      group: 'income',
      legs,
      net: -spot - premium,
      maxProfit: Infinity,
      maxLoss: spot - k + premium,
      breakevens: [spot + premium]
    }
  },
  collar: ({ spot, calls, puts }) => {
    const p = byDelta(puts, 0.25, (x) => x.quote.strike < spot)
    const c = byDelta(calls, 0.25, (x) => x.quote.strike > spot)
    const legs = all([shares(spot), p && leg('buy', 'put', p), c && leg('sell', 'call', c)])
    if (!legs) return undefined
    const cost = legs[1].price - legs[2].price // > 0 a debit, < 0 a credit
    return {
      id: 'collar',
      group: 'income',
      legs,
      net: -spot - cost,
      maxProfit: (legs[2].strike as number) - spot - cost,
      maxLoss: spot - (legs[1].strike as number) + cost,
      breakevens: [spot + cost]
    }
  },
  callDebitSpread: ({ calls }) => {
    const long = byDelta(calls, 0.5)
    const short = long && byDelta(calls, 0.25, (x) => x.quote.strike > long.quote.strike)
    const legs = all([long && leg('buy', 'call', long), short && leg('sell', 'call', short)])
    if (!legs) return undefined
    const debit = -netOf(legs)
    const width = (legs[1].strike as number) - (legs[0].strike as number)
    if (debit <= 0 || debit >= width) return undefined // stale quotes: no real spread
    return {
      id: 'callDebitSpread',
      group: 'directional',
      legs,
      net: -debit,
      maxProfit: width - debit,
      maxLoss: debit,
      breakevens: [(legs[0].strike as number) + debit]
    }
  },
  putCreditSpread: ({ spot, puts }) => {
    const short = byDelta(puts, 0.3, (x) => x.quote.strike < spot)
    const long = short && byDelta(puts, 0.15, (x) => x.quote.strike < short.quote.strike)
    const legs = all([short && leg('sell', 'put', short), long && leg('buy', 'put', long)])
    if (!legs) return undefined
    const credit = netOf(legs)
    const width = (legs[0].strike as number) - (legs[1].strike as number)
    if (credit <= 0 || credit >= width) return undefined
    return {
      id: 'putCreditSpread',
      group: 'directional',
      legs,
      net: credit,
      maxProfit: credit,
      maxLoss: width - credit,
      breakevens: [(legs[0].strike as number) - credit]
    }
  },
  ironCondor: ({ spot, calls, puts }) => {
    const sp = byDelta(puts, 0.2, (x) => x.quote.strike < spot)
    const lp = sp && byDelta(puts, 0.1, (x) => x.quote.strike < sp.quote.strike)
    const sc = byDelta(calls, 0.2, (x) => x.quote.strike > spot)
    const lc = sc && byDelta(calls, 0.1, (x) => x.quote.strike > sc.quote.strike)
    const legs = all([
      lp && leg('buy', 'put', lp),
      sp && leg('sell', 'put', sp),
      sc && leg('sell', 'call', sc),
      lc && leg('buy', 'call', lc)
    ])
    if (!legs) return undefined
    const credit = netOf(legs)
    const [kLp, kSp, kSc, kLc] = legs.map((l) => l.strike as number)
    const width = Math.max(kSp - kLp, kLc - kSc)
    if (credit <= 0 || credit >= width) return undefined
    return {
      id: 'ironCondor',
      group: 'volatility',
      legs,
      net: credit,
      maxProfit: credit,
      maxLoss: width - credit,
      breakevens: [kSp - credit, kSc + credit]
    }
  },
  shortStraddle: (ctx) => straddle(ctx, 'sell'),
  longStraddle: (ctx) => straddle(ctx, 'buy'),
  // Call and put ≈10Δ, both far from the price
  farStrangle: ({ spot, calls, puts }) => {
    const c = byDelta(calls, 0.1, (p) => p.quote.strike > spot && p.delta <= 0.2)
    const p = byDelta(puts, 0.1, (x) => x.quote.strike < spot && x.delta >= -0.2)
    const legs = all([c && leg('buy', 'call', c), p && leg('buy', 'put', p)])
    if (!legs) return undefined
    const cost = -netOf(legs)
    return {
      id: 'farStrangle',
      group: 'unusual',
      legs,
      net: -cost,
      maxProfit: Infinity,
      maxLoss: cost,
      breakevens: [(legs[1].strike as number) - cost, (legs[0].strike as number) + cost]
    }
  },
  // Call ≈40Δ bought now, the ≈20Δ one above sold later, once it is worth what the first one cost
  steppedSpread: ({ spot, years, calls }) => {
    const l = byDelta(calls, 0.4, (p) => p.quote.strike > spot)
    const s = l && byDelta(calls, 0.2, (p) => p.quote.strike > l.quote.strike)
    const legs = all([l && leg('buy', 'call', l)])
    if (!legs || !s) return undefined
    const cost = legs[0].price
    const trigger = spotFor(cost, s.quote.strike, s.iv, years, spot)
    if (trigger === undefined) return undefined
    const strike = legs[0].strike as number
    return {
      id: 'steppedSpread',
      group: 'unusual',
      legs,
      net: -cost,
      maxProfit: Infinity,
      maxLoss: cost,
      breakevens: [strike + cost],
      later: {
        leg: { action: 'sell', kind: 'call', strike: s.quote.strike, price: cost, iv: s.iv },
        trigger
      }
    }
  }
}

// Price of the underlying, above the current one, at which a call is worth `value` (same IV, same time left)
function spotFor(
  value: number,
  strike: number,
  iv: number,
  years: number,
  spot: number
): number | undefined {
  const at = (s: number): number => bsPrice(s, strike, iv, years, true)
  if (at(spot) >= value) return undefined // already worth it: stale quotes
  let [lo, hi] = [spot, strike + value * 2 + spot]
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2
    if (at(mid) < value) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

// Call and put of the strike nearest to spot that has both
const atTheMoney = ({
  spot,
  calls,
  puts
}: Pick<Context, 'spot' | 'calls' | 'puts'>): Priced | undefined =>
  calls
    .filter((c) => atStrike(puts, c.quote.strike))
    .reduce<Priced | undefined>(
      (best, c) =>
        best === undefined || Math.abs(c.quote.strike - spot) < Math.abs(best.quote.strike - spot)
          ? c
          : best,
      undefined
    )

// IV of the expiry: mean of the call and the put at the money. The two should agree; when they are far apart one of
// them is an old trade, and there is no figure.
function atmIvOf(ctx: Context): number | undefined {
  const call = atTheMoney(ctx)
  const put = call && atStrike(ctx.puts, call.quote.strike)
  if (!call || !put || Math.abs(call.quote.strike / ctx.spot - 1) > 0.1) return undefined
  const [lo, hi] = [call.iv, put.iv].sort((a, b) => a - b)
  return hi / lo > 1.6 ? undefined : (lo + hi) / 2
}

function straddle(ctx: Context, action: 'buy' | 'sell'): Strategy | undefined {
  const both = atTheMoney(ctx)
  if (!both) return undefined
  const put = atStrike(ctx.puts, both.quote.strike) as Priced
  const legs = all([leg(action, 'call', both), leg(action, 'put', put)])
  if (!legs) return undefined
  const k = both.quote.strike
  const premium = legs[0].price + legs[1].price
  return action === 'sell'
    ? {
        id: 'shortStraddle',
        group: 'volatility',
        legs,
        net: premium,
        maxProfit: premium,
        maxLoss: Infinity,
        breakevens: [k - premium, k + premium]
      }
    : {
        id: 'longStraddle',
        group: 'volatility',
        legs,
        net: -premium,
        maxProfit: Infinity,
        maxLoss: premium,
        breakevens: [k - premium, k + premium]
      }
}

export interface StrategySet {
  strategies: Strategy[]
  model?: PriceModel // price distribution at the expiry; undefined when its volatility is not known
  lastTrades: boolean // no live quote in the chain: prices and IV come from the last trades
}

// Every strategy that the chain of this expiry can build (a strategy is left out when a leg has no usable quote).
// `far`: chain of a later expiry, for the diagonal.
export function buildStrategies(
  chain: OptionChain,
  nowSec: number,
  far?: OptionChain
): StrategySet {
  const spot = chain.underlyingPrice
  const yearsTo = (expiration: number): number => secondsToExpiry(expiration, nowSec) / YEAR_SEC
  const years = yearsTo(chain.expiration)
  const lastTrades = ![...chain.calls, ...chain.puts].some(quoted)
  if (spot === undefined || spot <= 0 || years <= 0) return { strategies: [], lastTrades }
  const ctx: Context = {
    spot,
    years,
    horizon: chain.expiration,
    calls: priced(chain.calls, spot, years, true),
    puts: priced(chain.puts, spot, years, false),
    far: far && {
      expiration: far.expiration,
      calls: priced(far.calls, spot, yearsTo(far.expiration), true)
    }
  }
  const iv = atmIvOf(ctx)
  return {
    strategies: STRATEGY_GROUPS.flatMap((g) => g.ids)
      .map((id) => BUILDERS[id](ctx))
      .filter((s): s is Strategy => s !== undefined),
    model: iv === undefined ? undefined : { spot, iv, years },
    lastTrades
  }
}
