import type { Candle } from '../types'
import { atr, ema, sma } from '../ta'
import { num, RR_LOGIC, rrTargets, widen, type TabValues } from '../backtestSettings'
import { exitRules, followTrades, type FollowedTrade, type SimpleTrade } from './tradeStats'

// Candlestick patterns for the Patterns backtest panel: a port of the detection of the Pine script MC Candles
// (tools/patterns/candles.pine) with its default settings (trend from the SMA 50), the indecision family left out
// (no direction to trade). Keep the conditions in step with that script.
//
// Trade: a candle pattern is confirmed by a close beyond its range in its direction (above the highest high of its
// candles for a bullish one) within `confirm` bars; a close beyond the other side first cancels it. Early entry: no confirmation, entry at the close of the pattern. Entry at that
// close, stop at the other side of the pattern (its lowest low for a bullish one) pushed stopAtr × ATR 14 further,
// targets at reward-to-risk ratios t1..t3 (settings: backtestSettings.ts). Targets and stop from the next bar, the
// stop first when one bar touches both.

interface CandleSpec {
  id: string
  name: string
  up: boolean
  bars: number // candles making the pattern (its range)
}

// In the order of the results table
export const CANDLE_PATTERNS: readonly CandleSpec[] = [
  { id: 'hammer', name: 'Hammer', up: true, bars: 1 },
  { id: 'invHammer', name: 'Inverted hammer', up: true, bars: 1 },
  { id: 'bullEngulf', name: 'Bullish engulfing', up: true, bars: 2 },
  { id: 'piercing', name: 'Piercing line', up: true, bars: 2 },
  { id: 'morningStar', name: 'Morning star', up: true, bars: 3 },
  { id: 'morningDoji', name: 'Morning doji star', up: true, bars: 3 },
  { id: 'bullHarami', name: 'Bullish harami', up: true, bars: 2 },
  { id: 'bullHaramiX', name: 'Bullish harami cross', up: true, bars: 2 },
  { id: 'soldiers', name: 'Three white soldiers', up: true, bars: 3 },
  { id: 'tweezerBottom', name: 'Tweezer bottom', up: true, bars: 2 },
  { id: 'dragonfly', name: 'Dragonfly doji', up: true, bars: 1 },
  { id: 'bullKicker', name: 'Bullish kicker', up: true, bars: 2 },
  { id: 'bullBaby', name: 'Bullish abandoned baby', up: true, bars: 3 },
  { id: 'hangingMan', name: 'Hanging man', up: false, bars: 1 },
  { id: 'shootingStar', name: 'Shooting star', up: false, bars: 1 },
  { id: 'bearEngulf', name: 'Bearish engulfing', up: false, bars: 2 },
  { id: 'darkCloud', name: 'Dark cloud cover', up: false, bars: 2 },
  { id: 'eveningStar', name: 'Evening star', up: false, bars: 3 },
  { id: 'eveningDoji', name: 'Evening doji star', up: false, bars: 3 },
  { id: 'bearHarami', name: 'Bearish harami', up: false, bars: 2 },
  { id: 'bearHaramiX', name: 'Bearish harami cross', up: false, bars: 2 },
  { id: 'crows', name: 'Three black crows', up: false, bars: 3 },
  { id: 'tweezerTop', name: 'Tweezer top', up: false, bars: 2 },
  { id: 'gravestone', name: 'Gravestone doji', up: false, bars: 1 },
  { id: 'bearKicker', name: 'Bearish kicker', up: false, bars: 2 },
  { id: 'bearBaby', name: 'Bearish abandoned baby', up: false, bars: 3 },
  { id: 'risingThree', name: 'Rising three methods', up: true, bars: 5 },
  { id: 'risingWindow', name: 'Rising window', up: true, bars: 2 },
  { id: 'upTasuki', name: 'Upside tasuki gap', up: true, bars: 3 },
  { id: 'whiteMarubozu', name: 'White marubozu', up: true, bars: 1 },
  { id: 'fallingThree', name: 'Falling three methods', up: false, bars: 5 },
  { id: 'fallingWindow', name: 'Falling window', up: false, bars: 2 },
  { id: 'downTasuki', name: 'Downside tasuki gap', up: false, bars: 3 },
  { id: 'blackMarubozu', name: 'Black marubozu', up: false, bars: 1 }
]

// The ids of the patterns found on bar i (its last candle), as the script would label them
function patternsAt(
  candles: Candle[],
  i: number,
  bodyAvg: (number | null)[],
  sma50: (number | null)[]
): string[] {
  if (i < 5) return []
  const at = (k: number): Candle => candles[i - k]
  const o = (k: number): number => at(k).open
  const c = (k: number): number => at(k).close
  const h = (k: number): number => at(k).high
  const l = (k: number): number => at(k).low
  // The prices sit on ticks: exact ties are common (a wick of twice the body), and 0.4 >= 2 × 0.2 must hold
  const exact = (v: number): number => Math.round(v * 1e10) / 1e10
  const body = (k: number): number => exact(Math.abs(c(k) - o(k)))
  const rng = (k: number): number => exact(h(k) - l(k))
  const upper = (k: number): number => exact(h(k) - Math.max(o(k), c(k)))
  const lower = (k: number): number => exact(Math.min(o(k), c(k)) - l(k))
  const avg = (k: number): number => bodyAvg[i - k] ?? NaN
  const green = (k: number): boolean => c(k) > o(k)
  const red = (k: number): boolean => c(k) < o(k)
  const longBody = (k: number): boolean => body(k) > avg(k)
  const smallBody = (k: number): boolean => body(k) < avg(k)
  const doji = (k: number): boolean => rng(k) > 0 && body(k) <= rng(k) * 0.05
  const mid1 = exact((o(1) + c(1)) / 2)
  const mid2 = exact((o(2) + c(2)) / 2)
  const tol = avg(0) * 0.05
  const s = sma50[i - 1]
  const upTrend = s != null && c(1) > s
  const downTrend = s != null && c(1) < s
  const [b, u, lw, r] = [body(0), upper(0), lower(0), rng(0)]
  const dragonfly = downTrend && doji(0) && u <= r * 0.1 && lw >= r * 0.6
  const found: Record<string, boolean> = {
    hammer: downTrend && smallBody(0) && b > 0 && lw >= 2 * b && u <= b * 0.5,
    invHammer: downTrend && smallBody(0) && b > 0 && u >= 2 * b && lw <= b * 0.5,
    bullEngulf:
      downTrend &&
      red(1) &&
      smallBody(1) &&
      green(0) &&
      longBody(0) &&
      c(0) >= o(1) &&
      o(0) <= c(1) &&
      b > body(1),
    piercing:
      downTrend && red(1) && longBody(1) && green(0) && o(0) <= c(1) && c(0) > mid1 && c(0) < o(1),
    morningStar:
      downTrend &&
      red(2) &&
      longBody(2) &&
      smallBody(1) &&
      !doji(1) &&
      Math.max(o(1), c(1)) <= c(2) + tol &&
      green(0) &&
      c(0) > mid2,
    morningDoji:
      downTrend &&
      red(2) &&
      longBody(2) &&
      doji(1) &&
      Math.max(o(1), c(1)) <= c(2) + tol &&
      green(0) &&
      c(0) > mid2,
    bullHarami:
      downTrend &&
      red(1) &&
      longBody(1) &&
      green(0) &&
      smallBody(0) &&
      !doji(0) &&
      c(0) <= o(1) &&
      o(0) >= c(1),
    bullHaramiX: downTrend && red(1) && longBody(1) && doji(0) && h(0) <= o(1) && l(0) >= c(1),
    soldiers:
      green(0) &&
      green(1) &&
      green(2) &&
      longBody(0) &&
      longBody(1) &&
      longBody(2) &&
      c(0) > c(1) &&
      c(1) > c(2) &&
      o(0) > o(1) &&
      o(0) < c(1) &&
      o(1) > o(2) &&
      o(1) < c(2) &&
      u < b * 0.3 &&
      upper(1) < body(1) * 0.3,
    tweezerBottom: downTrend && red(1) && green(0) && Math.abs(l(0) - l(1)) <= tol && longBody(1),
    dragonfly,
    bullKicker: red(1) && longBody(1) && green(0) && longBody(0) && o(0) > o(1),
    bullBaby: downTrend && red(2) && doji(1) && h(1) < l(2) && green(0) && l(0) > h(1),
    hangingMan: upTrend && smallBody(0) && b > 0 && lw >= 2 * b && u <= b * 0.5,
    shootingStar: upTrend && smallBody(0) && b > 0 && u >= 2 * b && lw <= b * 0.5,
    bearEngulf:
      upTrend &&
      green(1) &&
      smallBody(1) &&
      red(0) &&
      longBody(0) &&
      c(0) <= o(1) &&
      o(0) >= c(1) &&
      b > body(1),
    darkCloud:
      upTrend && green(1) && longBody(1) && red(0) && o(0) >= c(1) && c(0) < mid1 && c(0) > o(1),
    eveningStar:
      upTrend &&
      green(2) &&
      longBody(2) &&
      smallBody(1) &&
      !doji(1) &&
      Math.min(o(1), c(1)) >= c(2) - tol &&
      red(0) &&
      c(0) < mid2,
    eveningDoji:
      upTrend &&
      green(2) &&
      longBody(2) &&
      doji(1) &&
      Math.min(o(1), c(1)) >= c(2) - tol &&
      red(0) &&
      c(0) < mid2,
    bearHarami:
      upTrend &&
      green(1) &&
      longBody(1) &&
      red(0) &&
      smallBody(0) &&
      !doji(0) &&
      c(0) >= o(1) &&
      o(0) <= c(1),
    bearHaramiX: upTrend && green(1) && longBody(1) && doji(0) && h(0) <= c(1) && l(0) >= o(1),
    crows:
      red(0) &&
      red(1) &&
      red(2) &&
      longBody(0) &&
      longBody(1) &&
      longBody(2) &&
      c(0) < c(1) &&
      c(1) < c(2) &&
      o(0) < o(1) &&
      o(0) > c(1) &&
      o(1) < o(2) &&
      o(1) > c(2) &&
      lw < b * 0.3 &&
      lower(1) < body(1) * 0.3,
    tweezerTop: upTrend && green(1) && red(0) && Math.abs(h(0) - h(1)) <= tol && longBody(1),
    gravestone: upTrend && doji(0) && lw <= r * 0.1 && u >= r * 0.6,
    bearKicker: green(1) && longBody(1) && red(0) && longBody(0) && o(0) < o(1),
    bearBaby: upTrend && green(2) && doji(1) && l(1) > h(2) && red(0) && h(0) < l(1),
    risingThree:
      upTrend &&
      green(4) &&
      longBody(4) &&
      smallBody(3) &&
      smallBody(2) &&
      smallBody(1) &&
      Math.max(h(3), h(2), h(1)) <= h(4) &&
      Math.min(l(3), l(2), l(1)) >= l(4) &&
      green(0) &&
      longBody(0) &&
      c(0) > c(4),
    risingWindow: upTrend && l(0) > h(1),
    upTasuki:
      upTrend &&
      green(2) &&
      green(1) &&
      l(1) > h(2) &&
      red(0) &&
      o(0) < c(1) &&
      o(0) > o(1) &&
      c(0) < l(1) &&
      c(0) > h(2),
    whiteMarubozu: green(0) && longBody(0) && b >= r * 0.95,
    fallingThree:
      downTrend &&
      red(4) &&
      longBody(4) &&
      smallBody(3) &&
      smallBody(2) &&
      smallBody(1) &&
      Math.max(h(3), h(2), h(1)) <= h(4) &&
      Math.min(l(3), l(2), l(1)) >= l(4) &&
      red(0) &&
      longBody(0) &&
      c(0) < c(4),
    fallingWindow: downTrend && h(0) < l(1),
    downTasuki:
      downTrend &&
      red(2) &&
      red(1) &&
      h(1) < l(2) &&
      green(0) &&
      o(0) > c(1) &&
      o(0) < o(1) &&
      c(0) > h(1) &&
      c(0) < l(2),
    blackMarubozu: red(0) && longBody(0) && b >= r * 0.95
  }
  return CANDLE_PATTERNS.filter((p) => found[p.id]).map((p) => p.id)
}

const SPEC = new Map(CANDLE_PATTERNS.map((p) => [p.id, p]))

export function candleTrades(candles: Candle[], v: TabValues): SimpleTrade[] {
  const range = atr(candles, 14)
  const ratios = [num(v, 't1'), num(v, 't2'), num(v, 't3')]
  const confirm = num(v, 'confirm')
  const bodyAvg = ema(
    candles.map((c) => Math.abs(c.close - c.open)),
    14
  )
  const sma50 = sma(
    candles.map((c) => c.close),
    50
  )
  const out: SimpleTrade[] = []
  for (let i = 0; i < candles.length; i++) {
    for (const id of patternsAt(candles, i, bodyAvg, sma50)) {
      const spec = SPEC.get(id)
      if (!spec) continue
      const part = candles.slice(i - spec.bars + 1, i + 1)
      const hi = Math.max(...part.map((c) => c.high))
      const lo = Math.min(...part.map((c) => c.low))
      const stop = widen(spec.up, spec.up ? lo : hi, num(v, 'stopAtr') * (range[i] ?? 0))
      const enter = (bar: number): void => {
        const entry = candles[bar].close
        out.push({
          id,
          up: spec.up,
          entryBar: bar,
          entry,
          stop,
          targets: rrTargets(spec.up, entry, stop, ratios)
        })
      }
      if (v.entry === 'early') {
        enter(i)
        continue
      }
      // confirmation: a close beyond the pattern in its direction before one beyond the other side
      for (let j = i + 1; j <= i + confirm && j < candles.length; j++) {
        const c = candles[j].close
        const yes = spec.up ? c > hi : c < lo
        const no = spec.up ? c < lo : c > hi
        if (no) break
        if (!yes) continue
        enter(j)
        break
      }
    }
  }
  return out
}

export const followedCandles = (candles: Candle[], v: TabValues): FollowedTrade[] =>
  followTrades(candles, candleTrades(candles, v), exitRules(v))

export const candleLogic: string[] = [
  'Backtest logic',
  'Detection: the candlestick script with its default settings (trend from the SMA 50). Indecision candles (doji, spinning top) are left out: no direction to trade.',
  'Entry: the first close beyond the pattern in its direction (above the highest high of its candles for a bullish one) within Confirm bars; a close beyond the other side first cancels it.',
  'Early entry: the close of the last candle of the pattern, without waiting for that confirmation. The patterns that fail right away are counted.',
  'Stop: the other side of the pattern (its lowest low for a bullish one), pushed Stop × ATR 14 further away. Stop 0 = exactly at the pattern extreme.',
  ...RR_LOGIC
]
