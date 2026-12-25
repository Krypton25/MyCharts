// Net gamma exposure (GEX) of the options open on a symbol, by strike. Computed from Equities's chains (open interest
// and implied volatility per contract): Equities gives no greeks, so the gamma is Black-Scholes from that IV.
// Convention of the public GEX charts: dealers are long the calls and short the puts the public bought, so call
// gamma counts positive and put gamma negative. Positive net GEX: dealers hedge against the move (calmer
// market); negative: they hedge with it (moves get amplified). An estimate: the real dealer positioning is unknown.

import type { OptionChain } from './marketExtras'
import { normPdf, RATE, secondsToExpiry, usableIv, YEAR_SEC } from './optionStats'

export interface GexLevel {
  strike: number
  call: number // dollar gamma of the calls for a 1 % move of the underlying, ≥ 0
  put: number // same for the puts, ≤ 0
  net: number // call + put
}

export interface GexProfile {
  symbol: string // the symbol whose options were read (can differ from the chart's: NQ=F → ^NDX)
  spot: number
  levels: GexLevel[] // sorted by strike, only strikes with open interest
  total: number // net GEX of all strikes
  callWall?: number // strike with the most call gamma
  putWall?: number // strike with the most put gamma
  flip?: number // price where the total net GEX changes sign (zero gamma), nearest to spot
  expirations: number[] // seconds, the expiries added up
  fetchedAt: number // ms
}

export type GexResponse = { ok: true; profile: GexProfile } | { ok: false; error: string }

// The expiries added up: the ones within two months carry nearly all the gamma
export const GEX_DAYS = 60
export const GEX_MAX_CHAINS = 10
const STRIKE_RANGE = 0.25 // strikes kept: ±25 % around spot

interface Contract {
  strike: number
  oi: number
  iv: number
  years: number
  sign: 1 | -1 // call +, put −
}

// Black-Scholes gamma (same for a call and a put)
export function bsGamma(spot: number, strike: number, iv: number, years: number): number {
  const vt = iv * Math.sqrt(years)
  if (vt <= 0 || spot <= 0 || strike <= 0) return 0
  const d1 = (Math.log(spot / strike) + (RATE + (iv * iv) / 2) * years) / vt
  return normPdf(d1) / (spot * vt)
}

// Dollar gamma of one contract (100 shares) for a 1 % move
const dollarGamma = (c: Contract, spot: number): number =>
  c.sign * bsGamma(spot, c.strike, c.iv, c.years) * c.oi * 100 * spot * spot * 0.01

function contractsOf(chains: OptionChain[], spot: number, nowSec: number): Contract[] {
  const out: Contract[] = []
  for (const ch of chains) {
    const years = Math.max(3600, secondsToExpiry(ch.expiration, nowSec)) / YEAR_SEC
    for (const [rows, sign] of [
      [ch.calls, 1],
      [ch.puts, -1]
    ] as const) {
      for (const r of rows) {
        const oi = r.openInterest ?? 0
        const iv = r.impliedVolatility
        if (oi <= 0 || !usableIv(iv)) continue
        if (Math.abs(r.strike - spot) / spot > STRIKE_RANGE) continue
        out.push({ strike: r.strike, oi, iv, years, sign })
      }
    }
  }
  return out
}

const totalAt = (contracts: Contract[], spot: number): number =>
  contracts.reduce((a, c) => a + dollarGamma(c, spot), 0)

// Zero gamma: the total net GEX recomputed for spots ±15 % around the current one; the sign change nearest to it
function zeroGamma(contracts: Contract[], spot: number): number | undefined {
  const STEPS = 120
  const pts = Array.from({ length: STEPS + 1 }, (_, i) => spot * (0.85 + (0.3 * i) / STEPS))
  const vals = pts.map((p) => totalAt(contracts, p))
  const flips = pts
    .slice(1)
    .map((p, i) => ({ i, p }))
    .filter(({ i }) => Math.sign(vals[i]) !== Math.sign(vals[i + 1]) && vals[i] !== 0)
    .map(({ i }) => pts[i] + ((pts[i + 1] - pts[i]) * vals[i]) / (vals[i] - vals[i + 1]))
  return flips.length === 0
    ? undefined
    : flips.reduce((best, f) => (Math.abs(f - spot) < Math.abs(best - spot) ? f : best))
}

export function computeGex(
  symbol: string,
  chains: OptionChain[],
  spot: number,
  nowSec: number
): GexProfile {
  const contracts = contractsOf(chains, spot, nowSec)
  const byStrike = contracts.reduce((m, c) => {
    const at = m.get(c.strike) ?? { strike: c.strike, call: 0, put: 0, net: 0 }
    const g = dollarGamma(c, spot)
    const next =
      c.sign > 0
        ? { ...at, call: at.call + g, net: at.net + g }
        : { ...at, put: at.put + g, net: at.net + g }
    return m.set(c.strike, next)
  }, new Map<number, GexLevel>())
  const levels = [...byStrike.values()].sort((a, b) => a.strike - b.strike)
  // no wall when no contract of that side is open
  const maxBy = (f: (l: GexLevel) => number): number | undefined =>
    levels
      .filter((l) => f(l) > 0)
      .reduce<GexLevel | null>((b, l) => (b && f(b) >= f(l) ? b : l), null)?.strike
  return {
    symbol,
    spot,
    levels,
    total: levels.reduce((a, l) => a + l.net, 0),
    callWall: maxBy((l) => l.call),
    putWall: maxBy((l) => -l.put),
    flip: zeroGamma(contracts, spot),
    expirations: chains.map((c) => c.expiration),
    fetchedAt: nowSec * 1000
  }
}

// Futures have no options on Equities: their index does. The levels are moved by the futures / index basis.
export const GEX_PROXY: Record<string, string> = {
  'ES=F': '^SPX',
  'MES=F': '^SPX',
  'NQ=F': '^NDX',
  'MNQ=F': '^NDX',
  'RTY=F': '^RUT',
  'M2K=F': '^RUT'
}

export const gexSymbolOf = (symbol: string): string => GEX_PROXY[symbol.toUpperCase()] ?? symbol

// Look of the heatmap, set from the ▾ of the GEX button (profile pref `gexStyle`). sensitivity 1-10: how visible the
// small strikes are next to the largest one (5 = square root); opacity 10-200 %: strength of the bands.
export interface GexStyle {
  sensitivity: number
  opacity: number
}

export const DEFAULT_GEX_STYLE: GexStyle = { sensitivity: 5, opacity: 100 }

const clampInt = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : fallback

export function sanitizeGexStyle(raw: unknown): GexStyle {
  const x = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  return {
    sensitivity: clampInt(x.sensitivity, 1, 10, DEFAULT_GEX_STYLE.sensitivity),
    opacity: clampInt(x.opacity, 10, 200, DEFAULT_GEX_STYLE.opacity)
  }
}
