import type { Candle } from '../types'
import { atr } from '../ta'
import { FOLLOW_LOGIC, num, widen, type TabValues } from '../backtestSettings'
import { fibPrice } from './fib'
import { confirmedSwings, earlySwings, type Swing } from './swings'
import { exitRules, followTrades, type FollowedTrade, type SimpleTrade } from './tradeStats'

// Fibonacci retracements for the Patterns backtest panel, on swings of `pivot` bars each side (8 by default, as Auto Fib). For each leg,
// once its end is a confirmed swing, a limit order waits at each retracement level (0.236 to 0.786) in the way of
// the leg (a buy on an up leg), unless the price already reached it while the swing was being confirmed (the order
// would not have existed yet). Filled the first time the price reaches it (at the open when it gaps past), until the
// next swing is confirmed or the price goes beyond the end of the leg first. Stop at the start of the leg (level 1)
// pushed stopAtr × ATR 14 further; targets t1..t3 = extensions of the leg from its start (1 = the end of the leg,
// 1.272, 1.618 by default). Early entry: the end of the leg is taken as soon as it takes shape (earlySwings).
// The stop also counts on the fill bar. Settings: backtestSettings.ts.
export const FIB_ENTRY_LEVELS = [0.236, 0.382, 0.5, 0.618, 0.786] as const

export const FIB_ROWS: readonly { id: string; name: string }[] = [
  ...FIB_ENTRY_LEVELS.map((r) => ({ id: `up:${r}`, name: `${r} on an up leg` })),
  ...FIB_ENTRY_LEVELS.map((r) => ({ id: `down:${r}`, name: `${r} on a down leg` }))
]

// The legs A-B with the bars between which their orders are live: from the one after `known` to `until`
interface Leg {
  A: Swing // start of the leg
  B: Swing // end of the leg
  known: number
  until: number
}
const legsOf = (candles: Candle[], pivot: number, early: boolean): Leg[] =>
  (early ? earlySwings : confirmedSwings)(candles, pivot).flatMap(({ swings, at, until }) =>
    swings.length < 2 ? [] : [{ A: swings.at(-2)!, B: swings.at(-1)!, known: at, until }]
  )

export function fibTrades(candles: Candle[], log: boolean, v: TabValues): SimpleTrade[] {
  const legs = legsOf(candles, num(v, 'pivot'), v.entry === 'early')
  const range = atr(candles, 14)
  const exts = [num(v, 't1'), num(v, 't2'), num(v, 't3')]
  const out: SimpleTrade[] = []
  for (const { A, B, known, until } of legs) {
    const up = B.high // an up leg ends on a swing high
    const stop = widen(up, A.price, num(v, 'stopAtr') * (range[known] ?? 0))
    // an extension e of the leg is the retracement level 1 - e (fibPrice: 1 = the start, 0 = the end)
    const targets = exts.map((e) => fibPrice(A.price, B.price, 1 - e, log))
    // the farthest the price went back while the swing was being confirmed: a level already reached then gets no order
    const seen = candles.slice(B.index + 1, known + 1)
    const reached = up ? Math.min(...seen.map((c) => c.low)) : Math.max(...seen.map((c) => c.high))
    for (const ratio of FIB_ENTRY_LEVELS) {
      const level = fibPrice(A.price, B.price, ratio, log)
      if (seen.length > 0 && (up ? reached <= level : reached >= level)) continue
      for (let j = known + 1; j <= until; j++) {
        const c = candles[j]
        if (up ? c.high > B.price : c.low < B.price) break // the leg goes on: no retracement yet
        if (up ? c.low > level : c.high < level) continue
        const price = up ? Math.min(level, c.open) : Math.max(level, c.open)
        out.push({
          id: `${up ? 'up' : 'down'}:${ratio}`,
          up,
          entryBar: j,
          entry: price,
          stop,
          targets,
          stopOnEntryBar: true
        })
        break
      }
    }
  }
  return out
}

export const followedFibs = (candles: Candle[], log: boolean, v: TabValues): FollowedTrade[] =>
  followTrades(candles, fibTrades(candles, log, v), exitRules(v))

export const fibLogic: string[] = [
  'Backtest logic',
  'Swings: pivots with Pivot bars each side (8 = Auto Fib). For each leg, once its end is a confirmed swing, a limit order at each retracement (0.236 to 0.786) in the way of the leg: a buy on an up leg, a sell on a down leg (none at a level already reached while the swing was being confirmed). Filled the first time the price reaches it, until the next swing is confirmed or the price goes beyond the end of the leg first.',
  'Early entry: the orders are placed as soon as the end of the leg takes shape, 2 bars after it, not confirmed yet. The ends that fail later are counted; more orders are filled, the shallow levels above all.',
  'Stop: the start of the leg (level 1), pushed Stop × ATR 14 further away. The stop counts on the fill bar.',
  'Targets: extensions of the leg measured from its start: 1 = back to the end of the leg (level 0), 1.272 and 1.618 = beyond it.',
  'Levels on log or linear prices: Scale (Auto = as the price axis of the chart).',
  ...FOLLOW_LOGIC
]
