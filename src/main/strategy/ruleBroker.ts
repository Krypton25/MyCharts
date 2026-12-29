import { SWING_STRENGTH, type RiskPlan, type RuleGroupId } from '../../shared/ruleStrategy'
import type {
  ExitKind,
  StrategyReport,
  StrategySettings,
  StrategyTrade
} from '../../shared/strategy'
import { barPath, equityAfter } from '../../shared/strategyStats'
import type { Candle } from '../../shared/types'
import { decimalsAt, tickDecimals } from '../../shared/mintick'
import { atr, highest, lowest, type Series } from '../../shared/ta'
import { entryUnits, volatilityShares } from './entrySize'

// Native broker for strategies built from rules (shared/ruleStrategy.ts). It plays the signals exactly as the generated
// Pine strategy (ruleSignals.ts ruleStrategyCode) does through PineTS's broker emulator, without the interpreter:
// tens of times faster, which is what an optimization grid needs. Same rules as the emulator for this case:
// - a signal on bar i places a market order at its close; it fills at the open of bar i + 1 (slippage against the
//   order, in ticks of the symbol's mintick, shared/mintick.ts, as the worker gives the engine; below 1 the step
//   follows the price, where the engine keeps today's); orders of the last bar never fill;
// - an entry is sized at that open (slippage included) on percent of equity, so that the position and its entry
//   commission fit (entrySize.ts, floored to 0.000001): at 100 % it takes all the cash, whatever the gap. PineTS sizes
//   at the signal's close and drops an entry the open makes too dear; the worker replaces that by the same formula;
// - margin 100 %: an entry is cut to the cash the lots held leave, and dropped when there is none;
// - margin calls: when the equity falls below the position's value, at the open (after the fills), at both
//   extremes of the bar in the order of its path, and at the close (after the signals), 4 × the deficit is
//   liquidated at that price (one unit, or the whole position, when the deficit is below one step);
// - an entry against a position closes it, then opens its own size on what the account is worth after that;
// - pyramiding: an entry of the side held adds a lot while fewer than `pyramiding` are open; an exit closes them all, oldest first; a margin
//   call takes the oldest lots first, and when it took the whole oldest one, a second call may follow at the close
//   (booked at the next bar's start, cancelling an add of that side placed meanwhile);
// - net profit takes the entry commission at the fill and the exit one at the close;
// - drawdown follows the equity at every vertex of each bar (open, nearer extreme, farther extreme, close) and
//   right after each fill; Sharpe / Sortino from the equity at each month's last bar (risk-free 2 %, monthly);
//   buy & hold from the first fill price to the last close.
// Checked against PineTS on real series (tools/check-rule-broker.mjs).
// The trade plan (RiskPlan: stop, targets in steps, scale-in in steps, v3.114, size by volatility, v0.179.21) has no Pine counterpart and is played
// here only; without it, nothing above changes. Its levels act inside the bar, along the bar's path (open, nearer
// extreme, farther extreme, close): a level the price gapped through fills at the open; a stop fills with the
// slippage against it, a target or a scale-in level against the trade as a limit order (at its price), a scale-in
// level in the trade's favour as a stop order (with the slippage). A scale-in step on conditions
// is a market order at the next open, like an entry. The ATR, swing and chandelier stops read only the bars closed
// before the fill (no look-ahead); while the ATR warms up the trade has no stop. The chandelier is recomputed at
// each bar's open, before the gap check, and only moves in the trade's favour. The targets are resolved when the
// trade opens (an ATR or R distance is frozen there, a swing is a fixed price); one that cannot be known is skipped.

const QTY_STEP = 1e-6
const RISK_FREE = 2

interface Lot {
  dir: 1 | -1
  qty: number
  entry: number // fill price
  comm: number // entry commission (what is left of it after a partial close)
  time: number // fill bar time, seconds
  id: string // entry name of its trade rows
  share?: number // of the order size (size by volatility)
}
type Order =
  | { kind: 'close'; dir: 1 | -1 } // the side of the position it closes
  | { kind: 'entry'; dir: 1 | -1; reverses: boolean } // sized at the fill
  | { kind: 'step'; dir: 1 | -1; step: number } // a scale-in step on conditions

// The trade plan and the signals of its scale-in steps on conditions (null for the other steps), by step
export interface BrokerPlan {
  risk: RiskPlan
  stepSignals: (boolean[] | null)[]
}
// The plan of the position held
interface Live {
  dir: 1 | -1
  ref: number // first fill price: the stop's and the steps' distances count from it
  full: number // the full size the entry rules gave
  next: number // the next scale-in step (steps.length = none left)
  cost: number // bought by the entry and the steps: average entry = cost / qty
  qty: number
  target: number // the next target
  snap: number // the position when the first target was hit (the targets' shares are of it)
  sold: number // % sold by the targets so far
  stop: number | null // the stop's price
  tgt: (TargetAt | null)[] // each target as resolved when the trade opened (null: skipped)
  steps: StepAt[] // each scale-in step as resolved when the trade opened
  armed: boolean // the next step's level was reached; it waits for its conditions
}
// a scale-in step's level: a price, against or in favour of the trade; 'rules': conditions only; null: skipped
type StepAt = { lv: number; favour: boolean } | 'rules' | null
// a target's level: a % or a distance from the average entry, or a fixed price
type TargetAt = { kind: 'pct' | 'dist' | 'price'; v: number }
// why a trade closed, written on its rows
type Exit = Pick<StrategyTrade, 'exitId'> & { exitKind?: ExitKind }
interface LateCall {
  qty: number
  price: number
  time: number
  dir: 1 | -1
}

const stepAt = (price: number, decimals: number): number =>
  Number(`1e-${decimalsAt(price, decimals)}`)
// a bar price as the broker trades it: on the tick grid (adjusted equity feeds carry prices between ticks)
const priceGrid =
  (decimals: number): ((price: number) => number) =>
  (price) => {
    const tick = stepAt(price, decimals)
    return Number((Math.round(price / tick) * tick).toFixed(decimalsAt(price, decimals)))
  }
const gridOf = (decimals: number): ((k: Candle) => Candle) => {
  const onGrid = priceGrid(decimals)
  return (k) => ({
    ...k,
    open: onGrid(k.open),
    high: onGrid(k.high),
    low: onGrid(k.low),
    close: onGrid(k.close)
  })
}

const floorQty = (q: number): number => {
  if (!Number.isFinite(q) || q <= 0) return 0
  return Number((Math.floor((q / QTY_STEP) * (1 + 1e-10)) * QTY_STEP).toFixed(6))
}
export function nativeRuleBacktest(
  signals: Record<RuleGroupId, boolean[]>,
  candles: Candle[],
  settings: StrategySettings,
  pyramiding = 1,
  plan?: BrokerPlan
): StrategyReport {
  const capital = settings.initialCapital
  const commPct = settings.commissionPct
  const decimals = tickDecimals(candles)
  const gridBar = gridOf(decimals)
  const slipAt = (price: number): number =>
    Math.round(settings.slippageTicks) * stepAt(price, decimals)
  const slipped = (price: number, side: number): number => price + side * slipAt(price)
  const commOf = (qty: number, price: number): number => qty * price * (commPct / 100)
  const maxLots = Math.max(1, Math.round(pyramiding))
  const risk = plan?.risk
  const planOn = !!risk && (risk.stop.on || risk.targets.on || risk.scaleIn.on)
  const steps = risk?.scaleIn.on ? risk.scaleIn.steps : []
  // the parts are % of the full size; more than 100 % in all is scaled down to 100 %
  const weights = Math.max(
    100,
    (risk?.scaleIn.first ?? 100) + steps.reduce((s, st) => s + st.weight, 0)
  )
  const levels = risk?.targets.on ? risk.targets.levels : []
  // size by volatility: the share of each entry, by the bar closed before its fill
  const shares = risk?.volatility.on ? volatilityShares(candles, risk.volatility) : null
  const used: number[] = []
  const onGrid = priceGrid(decimals)
  const stopMode = risk?.stop.on ? risk.stop.mode : null
  const stopLen = risk?.stop.length ?? 14
  const atrS = stopMode === 'atr' || stopMode === 'chandelier' ? atr(candles, stopLen) : []
  const highs = candles.map((c) => c.high)
  const lows = candles.map((c) => c.low)
  // ATR series of the targets, by length
  const atrBy = new Map<number, Series>()
  const atrOf = (length: number, j: number): number | null => {
    if (j < 0) return null
    const known = atrBy.get(length)
    const series = known ?? atr(candles, length)
    if (!known) atrBy.set(length, series)
    return series[j]
  }
  // The rank-th confirmed swing high (dir 1) / low (dir -1) beyond `price` among the `lookback` bars closed before
  // bar i, nearest first. A swing high is a high above the SWING_STRENGTH bars before it and not below those after.
  const swingBeyond = (
    dir: 1 | -1,
    price: number,
    i: number,
    rank: number,
    lookback: number
  ): number | null => {
    const S = SWING_STRENGTH
    const end = i - 1
    const found: number[] = []
    for (let j = end - S; j >= Math.max(S, end - lookback + 1); j--) {
      const v = dir === 1 ? highs[j] : lows[j]
      let pivot = true
      for (let q = j - S; q <= j + S && pivot; q++) {
        if (q === j) continue
        const w = dir === 1 ? highs[q] : lows[q]
        pivot = q < j ? dir * v > dir * w : dir * v >= dir * w
      }
      if (pivot && dir * v > dir * price) found.push(v)
    }
    const sorted = [...new Set(found)].sort((a, b) => dir * (a - b))
    return sorted[Math.max(1, Math.round(rank)) - 1] ?? null
  }
  // The stop's price for a position of `dir` filled at `price`, from the bars closed before bar i (null: not yet known)
  const stopLevel = (dir: 1 | -1, price: number, i: number): number | null => {
    if (!risk || !stopMode) return null
    const v = risk.stop.value
    const j = i - 1
    const a = j >= 0 ? atrS[j] : null
    const level = (() => {
      switch (stopMode) {
        case 'price':
          return v
        case 'pct':
          return price * (1 - (dir * v) / 100)
        case 'atr':
          return a == null ? null : price - dir * v * a
        case 'swing': {
          if (j < 0) return null
          const extreme = dir === 1 ? lowest(lows, j, stopLen) : highest(highs, j, stopLen)
          return extreme * (1 - (dir * v) / 100)
        }
        case 'chandelier': {
          if (a == null) return null
          const extreme = dir === 1 ? highest(highs, j, stopLen) : lowest(lows, j, stopLen)
          return extreme - dir * v * a
        }
      }
    })()
    return level === null || !Number.isFinite(level) ? null : onGrid(level)
  }
  let live: Live | null = null
  const hits = { stops: 0, targets: levels.map(() => 0), steps: steps.map(() => 0) }

  let netprofit = 0 // closed trades, minus the entry commission of the open lots
  let lots: Lot[] = [] // oldest first, all of one side
  let pending: Order | null = null
  let lateCall: LateCall | null = null
  let firstFill: number | null = null
  const trades: StrategyTrade[] = []
  let grossProfit = 0
  let grossLoss = 0
  let wins = 0
  let losses = 0
  const skippedAt: number[] = [] // bars where an entry was dropped at the fill for lack of cash
  // drawdown along the path
  let peak = capital
  let maxDd = 0
  let maxDdPct = 0
  const monthly: number[] = []
  let lastMonth = -1

  const side = (): number => (lots.length > 0 ? lots[0].dir : 0)
  const held = (): number => lots.reduce((s, l) => s + l.qty, 0)
  const fees = (): number => lots.reduce((s, l) => s + l.comm, 0)
  const unrealized = (price: number): number =>
    lots.reduce((s, l) => s + (price - l.entry) * l.dir * l.qty, 0)
  const equityAt = (price: number): number => capital + netprofit + unrealized(price)
  const tick = (price: number): void => {
    const f = fees()
    const equity = equityAt(price)
    peak = Math.max(peak, Math.min(capital + netprofit + f, equity + f))
    const dd = peak - equity
    if (dd > maxDd) maxDd = dd
    if (peak > 0) maxDdPct = Math.max(maxDdPct, (100 * dd) / peak)
  }

  // closes `qty` of the position, oldest lots first (a row per lot); a part of a lot takes its share of its commission.
  // The drawdown sees the account after each row (the emulator's replay does), not only after the whole fill.
  const closeQty = (price: number, time: number, qty: number, exit: Exit): void => {
    let need = qty
    while (need > 1e-12 && lots.length > 0) {
      const lot = lots[0]
      const q = Math.min(lot.qty, need)
      need -= q
      const entryComm = q >= lot.qty ? lot.comm : (lot.comm * q) / lot.qty
      const exitComm = commOf(q, price)
      const gross = (price - lot.entry) * lot.dir * q
      netprofit += gross - exitComm
      const profit = gross - entryComm - exitComm
      if (profit > 0) {
        wins++
        grossProfit += profit
      } else if (profit < 0) {
        losses++
        grossLoss -= profit
      }
      trades.push({
        dir: lot.dir === 1 ? 'long' : 'short',
        entryTime: lot.time,
        entryPrice: lot.entry,
        exitTime: time,
        exitPrice: price,
        size: q,
        profit,
        fees: entryComm + exitComm,
        entryId: lot.id,
        ...(lot.share === undefined ? {} : { sizeShare: lot.share }),
        ...exit
      })
      const left = Number((lot.qty - q).toFixed(10))
      lots =
        left > 0
          ? [{ ...lot, qty: left, comm: lot.comm - entryComm }, ...lots.slice(1)]
          : lots.slice(1)
      tick(price)
    }
  }
  const closeAll = (price: number, time: number, exit: Exit): void =>
    closeQty(price, time, held(), exit)
  const openLot = (
    dir: 1 | -1,
    qty: number,
    price: number,
    time: number,
    id?: string,
    share?: number
  ): void => {
    const comm = commOf(qty, price)
    netprofit -= comm
    lots.push({
      dir,
      qty,
      entry: price,
      comm,
      time,
      id: id ?? (dir === 1 ? 'Long' : 'Short'),
      share
    })
    if (firstFill === null) firstFill = price
    tick(price)
  }

  // ---- the trade plan ----
  const sync = (): void => {
    if (lots.length === 0) live = null
  }
  const startPlan = (dir: 1 | -1, price: number, full: number, i: number): void => {
    if (!risk || !planOn) return
    const qty = held()
    const stop = stopLevel(dir, price, i)
    const tgt = levels.map((lv): TargetAt | null => {
      switch (lv.mode) {
        case 'pct':
          return { kind: 'pct', v: lv.pct }
        case 'atr': {
          const a = atrOf(lv.length, i - 1)
          return a == null ? null : { kind: 'dist', v: lv.pct * a }
        }
        case 'r':
          return stop === null || stop === price
            ? null
            : { kind: 'dist', v: lv.pct * Math.abs(price - stop) }
        case 'swing': {
          const v = swingBeyond(dir, price, i, lv.pct, lv.length)
          return v === null ? null : { kind: 'price', v }
        }
      }
    })
    const stepsAt = steps.map((st): StepAt => {
      const sgn = st.favour ? -1 : 1 // against the trade: the price moves by -dir
      const at = (lv: number | null, favour: boolean): StepAt =>
        lv === null || !Number.isFinite(lv) ? null : { lv: onGrid(lv), favour }
      switch (st.trigger) {
        case 'rules':
          return 'rules'
        case 'price':
          // a price beyond the first fill in the trade's favour is a step in its favour
          return at(st.value, dir * st.value > dir * price)
        case 'move':
          return at(price * (1 - (sgn * dir * st.value) / 100), st.favour)
        case 'atr': {
          const a = atrOf(st.length, i - 1)
          return at(a == null ? null : price - sgn * dir * st.value * a, st.favour)
        }
        case 'r':
          return at(
            stop === null || stop === price
              ? null
              : price - sgn * dir * st.value * Math.abs(price - stop),
            st.favour
          )
      }
    })
    live = {
      dir,
      ref: price,
      full,
      next: 0,
      cost: qty * price,
      qty,
      target: 0,
      snap: 0,
      sold: 0,
      stop,
      tgt,
      steps: stepsAt,
      armed: false
    }
  }
  // buys scale-in step k at `price`: its part of the full size, what the equity allows at most
  const buyStep = (p: Live, k: number, price: number, time: number): void => {
    p.next = k + 1
    p.armed = false
    const want = floorQty((p.full * steps[k].weight) / weights)
    // the cash left, counted like that of an entry: used to the last decimal, it would read as short (margin call)
    const room = entryUnits({
      equity: equityAt(price),
      held: held() * price,
      price,
      pct: 100,
      commissionPct: commPct,
      marginPct: 100
    })
    const qty = Math.min(want, floorQty(room))
    if (qty <= 0) return
    openLot(p.dir, qty, price, time, `${p.dir === 1 ? 'Long' : 'Short'} #${k + 2}`)
    p.cost += qty * price
    p.qty += qty
    hits.steps[k]++
  }
  // the next scale-in step this trade can buy (a step it could not resolve is passed over)
  const nextStep = (p: Live): StepAt | undefined => {
    while (p.next < steps.length && p.steps[p.next] === null) p.next++
    return p.steps[p.next]
  }
  // the next step's level, while it is not armed yet
  const stepLevel = (p: Live): { lv: number; favour: boolean } | null => {
    const at = nextStep(p)
    return at && at !== 'rules' && !p.armed ? at : null
  }
  // a step's level reached: bought there, or armed when it also waits for its conditions
  const reachStep = (p: Live, price: number, time: number): void => {
    if (steps[p.next].withRules) p.armed = true
    else buyStep(p, p.next, price, time)
  }
  // the next target's price; a target this trade could not resolve is passed over
  const targetLevel = (p: Live): number | null => {
    while (p.target < levels.length && p.tgt[p.target] === null) p.target++
    const at = p.tgt[p.target]
    if (!at || p.qty <= 0) return null
    const avg = p.cost / p.qty
    return onGrid(
      at.kind === 'price'
        ? at.v
        : at.kind === 'dist'
          ? avg + p.dir * at.v
          : avg * (1 + (p.dir * at.v) / 100)
    )
  }
  // The price goes from a to b (gap: a jump to the open, every level crossed fills at b): the levels it reaches, in
  // the order it reaches them. Against the trade: the stop and the next scale-in step; in its favour: the next target.
  const planAt = (from: number, b: number, time: number, gap: boolean): void => {
    let a = from
    for (let guard = 0; guard < 20; guard++) {
      sync()
      const p = live as Live | null
      if (!p) return
      const d = p.dir
      const stop = p.stop
      const st = stepLevel(p)
      const step = st && !st.favour ? st.lv : null // against the trade
      const stepUp = st && st.favour ? st.lv : null // in its favour
      const target = targetLevel(p)
      const against = (lv: number | null): boolean => lv !== null && d * b <= d * lv
      const favour = (lv: number | null): boolean => lv !== null && d * b >= d * lv
      const fillAgainst = (lv: number): number => (gap ? b : d * a <= d * lv ? a : lv)
      const fillFavour = (lv: number): number => (gap ? b : d * a >= d * lv ? a : lv)
      // against the trade, the level nearer the price comes first (the stop when both are at one price)
      const stopFirst =
        against(stop) && (!against(step) || d * (stop as number) >= d * (step as number))
      const adverseMove = d * b < d * a
      const adverse = against(stop) || against(step)
      const ahead = favour(target) || favour(stepUp)
      // a stop the price is already beyond (set there at the fill: a gap, a fixed price) is filled where the price is
      const behind = stop !== null && !gap && d * a <= d * stop
      if (!adverse && !ahead && !behind) return
      if (behind || (adverse && (adverseMove || !ahead))) {
        if (behind || stopFirst) {
          const price = slipped(behind ? a : fillAgainst(stop as number), -d)
          closeAll(price, time, { exitId: 'Stop' })
          tick(price)
          hits.stops++
          live = null
          return
        }
        const price = fillAgainst(step as number)
        reachStep(p, price, time)
        a = price
        continue
      }
      // in the trade's favour, the nearer level first (the step when both are at one price): a step there is a
      // buy stop, filled with the slippage against it
      if (favour(stepUp) && (!favour(target) || d * (stepUp as number) <= d * (target as number))) {
        const price = fillFavour(stepUp as number)
        reachStep(p, slipped(price, d), time)
        a = price
        continue
      }
      // a target: the first one freezes the position its shares count on, drops the steps left, moves the stop
      const price = fillFavour(target as number)
      const k = p.target
      if (p.snap === 0) {
        p.snap = held()
        p.next = steps.length
        // breakeven never moves a stop already beyond it (a trailing one) back against the trade
        const even = onGrid(p.cost / p.qty)
        if (risk?.stop.on && risk.stop.breakeven && (p.stop === null || d * even > d * p.stop))
          p.stop = even
      }
      p.target = k + 1
      p.sold += levels[k].sell
      const exit = { exitId: `TP ${k + 1}` }
      if (p.sold >= 100 - 1e-9) closeAll(price, time, exit)
      else closeQty(price, time, Math.min(held(), floorQty((p.snap * levels[k].sell) / 100)), exit)
      tick(price)
      hits.targets[k]++
      a = price
    }
  }

  // Margin call at `price` (the emulator's rule): the equity below the position's value liquidates 4 × the deficit.
  // At a bar's extreme, when it took the whole oldest lot and more remain, a second one may be due at the close.
  const marginCall = (price: number, time: number, close: number, extreme = false): void => {
    if (lots.length === 0) return
    const dir = lots[0].dir
    const total = held()
    const equity = equityAt(price)
    const required = total * price
    if (equity >= required) return
    const deficit = required - equity
    const cover = floorQty(deficit / price)
    const qty = cover > 0 ? Math.min(total, Number((4 * cover).toFixed(10))) : Math.min(total, 1)
    const front = lots[0]
    const fillPrice = slipped(price, -dir)
    closeQty(fillPrice, time, qty, { exitKind: 'margin' })
    tick(fillPrice)
    if (extreme && qty >= front.qty - 1e-9 && held() > 1e-9) {
      const d2 = deficit - front.qty * price + front.qty * (price - front.entry) * dir
      if (d2 > 0) {
        const q2 = Math.min(held(), 4 * (Math.trunc((d2 / price) * 1e6) / 1e6))
        if (q2 > 1e-9) lateCall = { qty: q2, price: close, time, dir }
      }
    }
  }

  // the units an entry opens at `price`, next to the lots held: the size the rules give, and the part of it bought now
  // (a scale-in plan buys the rest by its own steps)
  const sizeAt = (price: number, mark: number, share = 1): { full: number; base: number } => {
    const full = floorQty(
      entryUnits({
        equity: equityAt(mark),
        held: held() * mark,
        price,
        pct: settings.qtyPercent * share,
        commissionPct: commPct,
        marginPct: 100
      })
    )
    const base = steps.length > 0 ? floorQty((full * (risk?.scaleIn.first ?? 100)) / weights) : full
    return { full, base }
  }

  // the order placed on the previous bar, at this bar's open
  const fill = (o: Order, k: Candle, i: number): void => {
    const now = side()
    if (o.kind === 'step') {
      const p = live as Live | null
      if (p && now === o.dir && p.next === o.step)
        buyStep(p, o.step, slipped(k.open, o.dir), k.time)
      return
    }
    if (o.kind === 'close') {
      if (now === o.dir) {
        const price = slipped(k.open, -o.dir)
        closeAll(price, k.time, { exitKind: 'signal' })
        tick(price)
      }
      return
    }
    const price = slipped(k.open, o.dir)
    const adding = now === o.dir
    if (adding && lots.length >= maxLots) return
    if (now === -o.dir) closeAll(price, k.time, { exitKind: 'reverse' })
    const share = shares?.[i - 1]
    const { full, base } = sizeAt(price, k.open, share)
    if (base <= 0) {
      skippedAt.push(k.time)
      tick(price)
      return
    }
    openLot(o.dir, base, price, k.time, undefined, share)
    if (share !== undefined) used.push(share)
    tick(price)
    // a new position starts its plan; an add of the pyramiding counts in the average entry
    const p = live as Live | null
    if (adding && p) {
      p.cost += base * price
      p.qty += base
    } else if (!adding && side() === o.dir) startPlan(o.dir, price, full, i)
  }

  const n = candles.length
  for (let i = 0; i < n; i++) {
    const k = gridBar(candles[i]) // the broker's prices; the signals come from the raw ones
    // a second margin call of the previous bar, at its close, before this bar's orders
    if (lateCall) {
      const call = lateCall as LateCall
      lateCall = null
      if (side() === call.dir) {
        const price = slipped(call.price, -call.dir)
        closeQty(price, call.time, Math.min(call.qty, held()), { exitKind: 'margin' })
        tick(price)
        if (
          held() > 1e-9 &&
          pending?.kind === 'entry' &&
          pending.dir === call.dir &&
          !pending.reverses
        )
          pending = null
      }
    }
    const planBefore = live
    if (pending && i > 0) fill(pending, k, i)
    pending = null
    sync()
    // the chandelier follows the bars closed: moved at the open, only in the trade's favour
    if (live && live === planBefore && stopMode === 'chandelier') {
      const p = live as Live
      const next = stopLevel(p.dir, k.open, i)
      if (next !== null && (p.stop === null || p.dir * next > p.dir * p.stop)) p.stop = next
    }
    // the plan's levels the open gapped through (a plan started at this open has none behind it)
    if (live && live === planBefore && i > 0)
      planAt(gridBar(candles[i - 1]).close, k.open, k.time, true)
    // Margin checkpoints and the drawdown along the bar's path, in its order: the fills and the margin call at the
    // open, then the open itself; each extreme's margin call (the adverse one may schedule a second at the close),
    // then the extreme; the close. The plan's levels are met on the way to each point.
    const path = barPath(k)
    marginCall(k.open, k.time, k.close)
    sync()
    tick(k.open)
    let from = k.open
    for (const price of [path[1], path[2]]) {
      if (live) planAt(from, price, k.time, false)
      if (lots.length > 0) {
        const adverse = lots[0].dir === 1 ? k.low : k.high
        marginCall(price, k.time, k.close, price === adverse)
      }
      sync()
      tick(price)
      from = price
    }
    if (live) planAt(from, path[3], k.time, false)
    tick(path[3])
    // the month's last equity (mark to market at the close)
    const d = new Date(k.time * 1000)
    const month = d.getUTCFullYear() * 12 + d.getUTCMonth()
    const eq = equityAt(k.close)
    if (month === lastMonth && monthly.length > 0) monthly[monthly.length - 1] = eq
    else {
      monthly.push(eq)
      lastMonth = month
    }
    // the script at this bar's close (ruleStrategyCode), then the margin checkpoint at the close
    if (i < n - 1) {
      const enterLong = signals.enterLong[i] === true
      const enterShort = signals.enterShort[i] === true
      const exitLong = signals.exitLong[i] === true
      const exitShort = signals.exitShort[i] === true
      const goLong = enterLong && !enterShort
      const goShort = enterShort && !enterLong
      const pos = side()
      // a scale-in plan adds by its own steps, not by entry signals
      const room = steps.length === 0 && lots.length < maxLots
      // an account with nothing left places no entry, unless it reverses a position
      const place = (dir: 1 | -1): Order | null => {
        const reverses = pos === -dir
        return eq > 0 || reverses ? { kind: 'entry', dir, reverses } : pending
      }
      if (exitLong && !goShort && pos > 0) pending = { kind: 'close', dir: 1 }
      else if (exitShort && !goLong && pos < 0) pending = { kind: 'close', dir: -1 }
      if (goLong && !(exitLong && pos > 0) && (pos <= 0 || room)) pending = place(1)
      else if (goShort && !(exitShort && pos < 0) && (pos >= 0 || room)) pending = place(-1)
      // the next scale-in step on conditions, when nothing else was placed
      const p = live as Live | null
      // (a level step that waits for its conditions, once its level armed it)
      const at = p ? nextStep(p) : undefined
      const ready = at === 'rules' || (!!at && !!p?.armed)
      if (
        p &&
        ready &&
        pending === null &&
        pos === p.dir &&
        plan?.stepSignals[p.next]?.[i] === true
      )
        pending = { kind: 'step', dir: p.dir, step: p.next }
    }
    if (!lateCall) marginCall(k.close, k.time, k.close)
    sync()
  }

  const last = gridBar(candles[n - 1])
  const openProfit = unrealized(last.close)
  const openTrades: StrategyTrade[] = lots.map((l) => ({
    dir: l.dir === 1 ? 'long' : 'short',
    entryTime: l.time,
    entryPrice: l.entry,
    exitTime: null,
    exitPrice: null,
    size: l.qty,
    profit: null,
    fees: l.comm,
    entryId: l.id,
    ...(l.share === undefined ? {} : { sizeShare: l.share })
  }))
  const openFees = fees()

  // Sharpe / Sortino: monthly returns from the initial capital (population deviation, no annualization)
  const equities = [capital, ...monthly]
  const returns = equities
    .slice(1)
    .map((e, j) => (equities[j] !== 0 ? e / equities[j] - 1 : NaN))
    .filter(Number.isFinite)
  const rfr = RISK_FREE / 100 / 12
  let sharpe: number | null = null // cannot be worked out: no month to compare, no loss
  let sortino: number | null = null
  if (returns.length >= 2) {
    const mean = returns.reduce((s, r) => s + r, 0) / returns.length
    const sd = Math.sqrt(returns.reduce((s, r) => s + (r - mean) ** 2, 0) / returns.length)
    const down = Math.sqrt(
      returns.reduce((s, r) => s + Math.min(0, r - rfr) ** 2, 0) / returns.length
    )
    sharpe = sd > 0 ? (mean - rfr) / sd : null
    sortino = down > 0 ? (mean - rfr) / down : null
  }
  // undefined figures are 0, as the worker reports PineTS's NaN
  const finite = (v: number): number => (Number.isFinite(v) ? v : 0)
  const days = (last.time - candles[0].time) / 86400
  const cagr =
    days >= 1 && capital > 0
      ? finite(100 * (Math.pow((capital + netprofit) / capital, 365 / days) - 1))
      : 0
  // from the first fill to the last raw close
  const endClose = candles[n - 1].close
  const buyHold = firstFill ? finite(((endClose - firstFill) / firstFill) * 100) : 0

  return {
    initialCapital: capital,
    equityFinal: capital + netprofit + openProfit,
    netProfit: netprofit,
    netProfitPct: capital > 0 ? (netprofit / capital) * 100 : 0,
    grossProfit,
    grossLoss: grossLoss + openFees,
    maxDrawdown: maxDd,
    maxDrawdownPct: maxDdPct,
    winTrades: wins,
    lossTrades: losses,
    winRate: wins + losses > 0 ? (wins / (wins + losses)) * 100 : null,
    profitFactor: grossLoss + openFees > 0 ? grossProfit / (grossLoss + openFees) : null,
    sharpe,
    sortino,
    cagr,
    buyHoldPct: buyHold,
    openProfit,
    positionSize: side() * held(),
    skippedEntries: skippedAt.length,
    skippedAt,
    trades: [...trades, ...openTrades],
    equity: equityAfter(trades, capital),
    bars: n,
    from: candles[0].time,
    to: last.time,
    warnings: [
      ...(planOn ? [planSummary(hits)] : []),
      ...(used.length > 0 ? [sizeSummary(used)] : [])
    ]
  }
}

const sizeSummary = (used: number[]): string => {
  const pct = (v: number): string => `${Math.round(v * 100)}%`
  const mean = used.reduce((s, v) => s + v, 0) / used.length
  return `Size by volatility — ${pct(Math.min(...used))} to ${pct(Math.max(...used))} of the order size, ${pct(mean)} on average`
}

// What the plan did over the backtest, for the report's notes
function planSummary(hits: { stops: number; targets: number[]; steps: number[] }): string {
  const parts = [
    `stop hit ${hits.stops}×`,
    ...hits.targets.map((n, k) => `TP ${k + 1} hit ${n}×`),
    ...hits.steps.map((n, k) => `step ${k + 2} bought ${n}×`)
  ]
  return `Trade plan — ${parts.join(' · ')}`
}
