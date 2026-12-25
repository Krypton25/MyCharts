import type { Candle } from '../types'
import { atr, dmi, ema, macd, rsi, sma, stochastic, type DmiSeries, type Series } from '../ta'
import { num, RR_LOGIC, rrTargets, widen, type TabValues } from '../backtestSettings'
import { confirmedSwings, earlySwings, findSwings, type Swing } from './swings'
import { exitRules, followTrades, type FollowedTrade, type SimpleTrade } from './tradeStats'

// Divergences for the Patterns backtest panel and the MC Divergences drawing (renderer/lib/autoDivergences.ts): two swing lows (highs) in a row, at most MAX_SPAN bars apart, the
// price and an oscillator going opposite ways (regular) or the price holding while the oscillator gives way (hidden).
// Settings (backtestSettings.ts): oscillator and length (RSI 14 by default, as in the multi-timeframe panel), pivot
// length, stop buffer, targets. Entry at the close of the bar that confirms the second pivot, stop at that pivot's
// low (high) pushed stopAtr × ATR 14 further, targets at reward-to-risk ratios t1..t3. Targets and stop from the
// next bar, the stop first when one bar touches both.

const MAX_SPAN = 60

export const DIVERGENCE_ROWS: readonly { id: string; name: string }[] = [
  { id: 'regular:up', name: 'Regular bullish' },
  { id: 'hidden:up', name: 'Hidden bullish' },
  { id: 'regular:down', name: 'Regular bearish' },
  { id: 'hidden:down', name: 'Hidden bearish' }
]

const sub = (a: Series, b: Series): Series =>
  a.map((x, i) => (x === null || b[i] === null ? null : x - (b[i] as number)))

// NS Momentum Wave (renderer/lib/signalSuite.ts) with its default lengths: keep the two in step
function momentumWave(candles: Candle[]): Series {
  const src = candles.map((c) => (c.high + c.low + c.close) / 3)
  const off = sub(src, ema(src, 10))
  const usual = ema(
    off.map((x) => (x === null ? null : Math.abs(x))),
    10
  )
  return ema(
    off.map((x, i) => {
      const u = usual[i]
      return x !== null && u !== null && u > 0 ? (x / u / 1.5) * 100 : 0 // 0 while it warms up, as the script
    }),
    21
  )
}

// One value per bar, null while it warms up. Stochastic: %K smoothed over 3 bars. MACD (12/26/9): its histogram or its signal line.
export function oscillator(candles: Candle[], v: TabValues): Series {
  const closes = candles.map((c) => c.close)
  const n = num(v, 'length')
  switch (v.osc) {
    case 'MACD histogram':
      return macd(closes).hist
    case 'MACD signal line':
      return macd(closes).signal
    case 'Stochastic': {
      const raw = stochastic(candles, n)
      return raw.map((_, i) =>
        i < n + 1
          ? null
          : ((raw[i] as number) + (raw[i - 1] as number) + (raw[i - 2] as number)) / 3
      )
    }
    case 'CCI': {
      const tp = candles.map((c) => (c.high + c.low + c.close) / 3)
      const avg = sma(tp, n)
      return tp.map((x, i) => {
        const m = avg[i]
        if (m === null) return null
        let dev = 0
        for (let j = i - n + 1; j <= i; j++) dev += Math.abs(tp[j] - m)
        dev /= n
        return dev > 0 ? (x - m) / (0.015 * dev) : 0
      })
    }
    case 'MFI': {
      const tp = candles.map((c) => (c.high + c.low + c.close) / 3)
      return tp.map((_, i) => {
        if (i < n) return null
        let pos = 0
        let neg = 0
        for (let j = i - n + 1; j <= i; j++) {
          const flow = tp[j] * candles[j].volume
          if (tp[j] > tp[j - 1]) pos += flow
          else if (tp[j] < tp[j - 1]) neg += flow
        }
        return neg === 0 ? 100 : 100 - 100 / (1 + pos / neg)
      })
    }
    case 'Momentum':
      return sub(
        closes,
        closes.map((_, i) => (i >= n ? closes[i - n] : null))
      )
    case 'OBV': {
      let acc = 0
      return candles.map((c, i) => {
        if (i > 0)
          acc += c.close > closes[i - 1] ? c.volume : c.close < closes[i - 1] ? -c.volume : 0
        return acc
      })
    }
    case 'Momentum wave':
      return momentumWave(candles)
    default:
      return rsi(closes, n)
  }
}

// Two swings of one kind in a row, with the bar whose close is the entry
export interface SwingPair {
  a: Swing
  b: Swing
  known: number
}
const near = (candles: Candle[], pairs: SwingPair[]): SwingPair[] =>
  pairs.filter((p) => p.b.index - p.a.index <= MAX_SPAN && p.known < candles.length)
const pairsAsKnown = (list: { swings: Swing[]; at: number }[]): SwingPair[] =>
  list.flatMap((s) =>
    s.swings.length < 3 ? [] : [{ a: s.swings[0], b: s.swings[2], known: s.at }]
  )

// The pairs a trader would have acted on, bar after bar: the ones that failed since are counted
export const swingPairs = (candles: Candle[], pivot: number, early: boolean): SwingPair[] =>
  near(candles, pairsAsKnown((early ? earlySwings : confirmedSwings)(candles, pivot)))

// The bar that fails a pair of swingPairs: its second swing is not one any more, a further one took its place. Null while
// it still holds (an early one waits for its confirmation as long as no bar goes beyond it).
export function failedPairs(
  candles: Candle[],
  pivot: number
): (pair: SwingPair) => { bar: number } | null {
  const kept = new Set(findSwings(candles, pivot).map((s) => `${s.index}:${s.high}`))
  return ({ b }) => {
    if (kept.has(`${b.index}:${b.high}`)) return null
    for (let i = b.index + 1; i < candles.length; i++)
      if (b.high ? candles[i].high >= b.price : candles[i].low <= b.price) return { bar: i }
    return b.index + pivot < candles.length ? { bar: b.index + pivot } : null
  }
}

// How far apart the oscillator is on the two swings, in standard deviations of its last GAP_BARS values up to the
// second swing (nothing later): one scale for every oscillator. null while it has too few values.
const GAP_BARS = 100
const GAP_MIN_VALUES = 20
export function divergenceGap({ a, b }: SwingPair, osc: Series): number | null {
  const ra = osc[a.index]
  const rb = osc[b.index]
  const past = osc
    .slice(Math.max(0, b.index - GAP_BARS + 1), b.index + 1)
    .filter((x): x is number => x !== null)
  if (ra == null || rb == null || past.length < GAP_MIN_VALUES) return null
  const mean = past.reduce((s, x) => s + x, 0) / past.length
  const dev = Math.sqrt(past.reduce((s, x) => s + (x - mean) ** 2, 0) / past.length)
  return dev > 0 ? Math.abs(rb - ra) / dev : null
}

// The divergence of an oscillator on a pair of swings, if any (bullish on swing lows, bearish on swing highs).
// minGap: the smallest divergenceGap kept, 0 = all of them.
export function divergenceOf(
  pair: SwingPair,
  osc: Series,
  minGap = 0
): 'regular' | 'hidden' | null {
  const { a, b } = pair
  const ra = osc[a.index]
  const rb = osc[b.index]
  if (ra == null || rb == null) return null
  const further = b.high ? b.price > a.price : b.price < a.price
  const short = b.high ? b.price < a.price : b.price > a.price
  const oscFurther = b.high ? rb > ra : rb < ra
  const oscShort = b.high ? rb < ra : rb > ra
  const kind = further && oscShort ? 'regular' : short && oscFurther ? 'hidden' : null
  return kind && minGap > 0 && (divergenceGap(pair, osc) ?? 0) < minGap ? null : kind
}

// The divergence goes against a strong trend: ADX 14 at minAdx or more and the directional lines the other way, read
// at the close where the divergence becomes known. Used by the drawing (faded) and the backtest (left out).
export function againstTrend({ b, known }: SwingPair, trend: DmiSeries, minAdx: number): boolean {
  const adx = trend.adx[known]
  const plus = trend.plusDi[known]
  const minus = trend.minusDi[known]
  if (adx == null || plus == null || minus == null || adx < minAdx) return false
  return b.high ? plus > minus : minus > plus
}

export function divergenceTrades(candles: Candle[], v: TabValues): SimpleTrade[] {
  const r = oscillator(candles, v)
  const range = atr(candles, 14)
  const minAdx = num(v, 'trendAdx')
  const trend = minAdx > 0 ? dmi(candles) : null
  const ratios = [num(v, 't1'), num(v, 't2'), num(v, 't3')]
  const out: SimpleTrade[] = []
  for (const pair of swingPairs(candles, num(v, 'pivot'), v.entry === 'early')) {
    const kind = divergenceOf(pair, r, num(v, 'minGap'))
    if (!kind || (trend && againstTrend(pair, trend, minAdx))) continue
    const { b, known } = pair
    const up = !b.high
    const entry = candles[known].close
    const stop = widen(up, b.price, num(v, 'stopAtr') * (range[b.index] ?? 0))
    out.push({
      id: `${kind}:${up ? 'up' : 'down'}`,
      up,
      entryBar: known,
      entry,
      stop,
      targets: rrTargets(up, entry, stop, ratios)
    })
  }
  return out
}

export const followedDivergences = (candles: Candle[], v: TabValues): FollowedTrade[] =>
  followTrades(candles, divergenceTrades(candles, v), exitRules(v))

export const divergenceLogic: string[] = [
  'Backtest logic',
  'Divergence: two swing lows (bullish) or highs (bearish) in a row, at most 60 bars apart; swings = pivots with Pivot bars each side. Regular: the price makes a lower low (higher high) while the oscillator makes a higher low (lower high). Hidden: the price makes a higher low (lower high) while the oscillator makes a lower low (higher high).',
  'MACD (12/26/9): its histogram or its signal line. Stochastic: %K smoothed over 3 bars. OBV: no length. Momentum wave: NS Momentum Wave with its default lengths (10 / 21).',
  'Min gap: the oscillator must differ by at least that many of its own standard deviations (last 100 bars) between the two swings. 0 = every divergence.',
  'Skip vs ADX: leaves out the divergences against a strong trend (ADX 14 at that value or more, DI lines the other way) at the entry bar: the ones the drawing fades. 0 = off.',
  'Entry: the close of the bar that confirms the second pivot (Pivot bars after it). A pivot that a further one replaces later is counted: its trade was taken.',
  'Early entry: the close 2 bars after the second pivot, not confirmed yet. The ones that fail before their confirmation are counted.',
  'Stop: the low of that pivot (bullish) or its high (bearish), pushed Stop × ATR 14 further away. Stop 0 = exactly at the pivot.',
  ...RR_LOGIC
]
