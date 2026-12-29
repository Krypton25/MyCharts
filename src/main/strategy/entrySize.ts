// The size of an entry in percent of the equity, worked out where it fills: at the next open, on the account as it is
// there (after the position it reverses is closed), so 100 % buys all the cash can pay and nothing is skipped for a
// higher open. One formula for the native broker (ruleBroker.ts) and for PineTS's (sizeEntriesAtOpen in worker.ts).

import type { VolatilitySize } from '../../shared/ruleStrategy'
import { stdev } from '../../shared/ta'
import type { Candle } from '../../shared/types'

const YEAR = 365.25 * 86400

// Share of the order size an entry buys, by the last bar closed before its fill (size by volatility, RiskPlan): target /
// volatility, at most 1. The bars of a year are counted on the candles themselves (365 for crypto, about 252 for a stock).
export function volatilityShares(candles: Candle[], { target, length }: VolatilitySize): number[] {
  const n = candles.length
  if (n < 2) return candles.map(() => 1)
  const perYear = ((n - 1) * YEAR) / (candles[n - 1].time - candles[0].time)
  // the first candle has no change: the deviations start at the second one
  const changes = candles
    .slice(1)
    .map((k, i) => (candles[i].close ? k.close / candles[i].close - 1 : 0))
  const dev = stdev(changes, length)
  return candles.map((_, i) => {
    const d = i > 0 ? dev[i - 1] : null
    return d ? Math.min(1, target / (d * Math.sqrt(perYear) * 100)) : 1
  })
}

export interface EntryAccount {
  equity: number // at the open, what is closed there included
  held: number // margin of the lots it keeps, at the open
  price: number // of one unit at the fill, slippage included
  pct: number // order size, % of the equity
  commissionPct: number
  marginPct: number // % of its value a position blocks (0 = the cash is not checked)
}

// A hair of the cash is left: a size equal to it to the last decimal would read as short of cash (margin call)
const HAIR = 1 - 1e-9
// Cash left for less than this share of the size asked is a rounding leftover, not an entry
const LEFTOVER = 1e-4

// Units before rounding to the quantity step: the size asked, cut to the cash left when other lots hold the rest
export function entryUnits(a: EntryAccount): number {
  const commission = a.commissionPct / 100
  // without a margin check the size stays under the whole equity
  const pct = a.marginPct > 0 ? a.pct : Math.min(a.pct, 100)
  const asked = (a.equity * pct) / 100 / (a.price * (1 + commission))
  const room =
    a.marginPct > 0 ? (a.equity - a.held) / (a.price * (a.marginPct / 100 + commission)) : Infinity
  return room < asked * LEFTOVER ? 0 : Math.max(0, Math.min(asked, room * HAIR))
}
