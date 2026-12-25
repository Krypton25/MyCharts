// Formulas of the calculators of the Trading Education panel (pure, no interface)

import { normCdf, normPdf } from '../../../shared/optionStats'

export interface SizeResult {
  risked: number // money lost if the stop is hit (costs left out)
  distance: number // price between the entry and the stop
  units: number
  value: number // units × entry
  leverage: number // value / capital
}

export function positionSize(
  capital: number,
  riskPct: number,
  entry: number,
  stop: number
): SizeResult | null {
  const distance = Math.abs(entry - stop)
  if (!(capital > 0 && riskPct > 0 && entry > 0 && stop > 0 && distance > 0)) return null
  const risked = (capital * riskPct) / 100
  const units = risked / distance
  const value = units * entry
  return { risked, distance, units, value, leverage: value / capital }
}

// Reward / risk of a trade; null when the stop and the target are on the same side of the entry
export function rewardRisk(entry: number, stop: number, target: number): number | null {
  const risk = entry - stop
  const reward = target - entry
  return risk !== 0 && reward / risk > 0 ? reward / risk : null
}

// Win rate at which a trade with this reward / risk neither gains nor loses
export const breakevenRate = (ratio: number): number => 1 / (1 + ratio)

// Gain needed to come back from a loss, both as fractions
export const recovery = (loss: number): number => loss / (1 - loss)

// Capital left after n losses in a row, each a fraction r of the capital at that time
export const afterLosses = (r: number, n: number): number => (1 - r) ** n

export const expectancy = (winRate: number, avgWin: number, avgLoss: number): number =>
  winRate * avgWin - (1 - winRate) * avgLoss

export function profitFactor(winRate: number, avgWin: number, avgLoss: number): number | null {
  const lost = (1 - winRate) * avgLoss
  return lost > 0 ? (winRate * avgWin) / lost : null
}

// Price where the margin left equals the maintenance margin (isolated margin, linear contract, fees left out):
// long: entry × (1 − 1/L) ÷ (1 − m) · short: entry × (1 + 1/L) ÷ (1 + m)
export function liquidationPrice(
  entry: number,
  leverage: number,
  maintenance: number,
  long: boolean
): number | null {
  if (!(entry > 0 && leverage >= 1 && maintenance >= 0 && maintenance < 1 / leverage)) return null
  return long
    ? (entry * (1 - 1 / leverage)) / (1 - maintenance)
    : (entry * (1 + 1 / leverage)) / (1 + maintenance)
}

// Probability of at least one run of `run` losses or more in `trades` independent trades
export function streakChance(lossRate: number, run: number, trades: number): number {
  // state[i] = probability that the current run is i losses long and the target run was never reached
  let state: number[] = Array.from({ length: run }, (_, i) => (i === 0 ? 1 : 0))
  for (let n = 0; n < trades; n++) {
    const alive = state.reduce((s, p) => s + p, 0)
    state = state.map((_, i) => (i === 0 ? alive * (1 - lossRate) : state[i - 1] * lossRate))
  }
  return 1 - state.reduce((s, p) => s + p, 0)
}

// Chance of losing `units` equal bets before growing without limit (even payoff, win rate p): (q / p)^units
export const ruinChance = (winRate: number, units: number): number =>
  winRate <= 0.5 ? 1 : ((1 - winRate) / winRate) ** units

// ---------- Options (Black-Scholes, European, no dividend: the model of shared/optionStats.ts with the rate left open) ----------

export interface OptionInputs {
  spot: number
  strike: number
  years: number
  iv: number // yearly volatility as a fraction
  rate: number // yearly, as a fraction
  call: boolean
}

export interface Greeks {
  price: number
  delta: number
  gamma: number // change of the delta for a move of 1
  theta: number // one calendar day
  vega: number // one point of implied volatility
  rho: number // one point of interest rate
  vanna: number // change of the delta for one point of implied volatility
  charm: number // change of the delta in one calendar day
}

export function greeks({ spot, strike, years, iv, rate, call }: OptionInputs): Greeks | null {
  if (!(spot > 0 && strike > 0 && years > 0 && iv > 0 && Number.isFinite(rate))) return null
  const root = Math.sqrt(years)
  const width = iv * root
  const d1 = (Math.log(spot / strike) + (rate + (iv * iv) / 2) * years) / width
  const d2 = d1 - width
  const side = call ? 1 : -1
  const later = strike * Math.exp(-rate * years) // the strike, discounted to today
  const density = normPdf(d1)
  return {
    price: side * (spot * normCdf(side * d1) - later * normCdf(side * d2)),
    delta: side * normCdf(side * d1),
    gamma: density / (spot * width),
    theta: ((-spot * density * iv) / (2 * root) - side * rate * later * normCdf(side * d2)) / 365,
    vega: (spot * density * root) / 100,
    rho: (side * years * later * normCdf(side * d2)) / 100,
    vanna: (-density * d2) / iv / 100,
    charm: (-density * (2 * rate * years - d2 * width)) / (2 * years * width) / 365
  }
}

// Value of an option on its last day
export const intrinsic = (price: number, strike: number, call: boolean): number =>
  Math.max(0, call ? price - strike : strike - price)

// One line of a strategy: `count` options bought (> 0) or sold (< 0), or shares without a strike. `paid` = per unit.
export interface PayoffLeg {
  count: number
  paid: number
  strike?: number
  call?: boolean
}

// Profit or loss per share at expiry
export const payoff = (legs: readonly PayoffLeg[], price: number): number =>
  legs.reduce(
    (sum, l) =>
      sum +
      l.count *
        ((l.strike === undefined ? price : intrinsic(price, l.strike, l.call === true)) - l.paid),
    0
  )

// Whole contracts whose planned loss stays within the money at risk
export function contractsFor(
  capital: number,
  riskPct: number,
  lossPerShare: number,
  size: number
): { risked: number; perContract: number; contracts: number } | null {
  if (!(capital > 0 && riskPct > 0 && riskPct <= 100 && lossPerShare > 0 && size > 0)) return null
  const risked = (capital * riskPct) / 100
  const perContract = lossPerShare * size
  return { risked, perContract, contracts: Math.floor(risked / perContract + 1e-9) }
}
