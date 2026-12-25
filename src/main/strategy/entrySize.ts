// The size of an entry in percent of the equity, worked out where it fills: at the next open, on the account as it is
// there (after the position it reverses is closed), so 100 % buys all the cash can pay and nothing is skipped for a
// higher open. One formula for the native broker (ruleBroker.ts) and for PineTS's (sizeEntriesAtOpen in worker.ts).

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
