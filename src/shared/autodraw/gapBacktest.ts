import type { Candle } from '../types'
import { findGaps, type PriceGap } from './gaps'
import { atr } from '../ta'
import { FOLLOW_LOGIC, num, rrTargets, widen, type TabValues } from '../backtestSettings'
import { exitRules, followTrades, type FollowedTrade, type SimpleTrade } from './tradeStats'

// Gaps and fair value gaps for the Patterns backtest panel, found by the Auto Gaps detector with the
// settings of the panel (its defaults at first). Two trades per gap, counted apart:
// - Fill: a bet that the gap closes. Entry at the close of the bar that completes it (the third candle of a fair
//   value gap), against the gap. Targets f1..f3 = how much of the gap is filled, in % of its height from the edge the
//   price left (50 = the middle, 100 = the far edge, 200 = one height beyond). Stop at the distance from the entry to
//   the far edge, on the other side (a full fill = 1:1), pushed stopAtr × ATR 14 further.
// - Retest: the gap as support (up gap) or resistance (down gap). A limit order at its near edge, filled the first
//   time the price comes back (at the open when it gaps past); stop at the far edge pushed stopAtr × ATR 14 further,
//   targets at reward-to-risk ratios t1..t3. The stop also counts on the fill bar.

export const GAP_ROWS: readonly { id: string; name: string }[] = [
  { id: 'fill:fvg:up', name: 'FVG up' },
  { id: 'fill:fvg:down', name: 'FVG down' },
  { id: 'fill:gap:up', name: 'Gap up' },
  { id: 'fill:gap:down', name: 'Gap down' },
  { id: 'retest:fvg:up', name: 'FVG up' },
  { id: 'retest:fvg:down', name: 'FVG down' },
  { id: 'retest:gap:up', name: 'Gap up' },
  { id: 'retest:gap:down', name: 'Gap down' }
]

const key = (g: PriceGap, style: 'fill' | 'retest'): string =>
  `${style}:${g.kind}:${g.bullish ? 'up' : 'down'}`

function gapTrades(
  candles: Candle[],
  v: TabValues
): { fill: SimpleTrade[]; retest: SimpleTrade[] } {
  const range = atr(candles, 14)
  const fills = [num(v, 'f1'), num(v, 'f2'), num(v, 'f3')].map((f) => f / 100)
  const ratios = [num(v, 't1'), num(v, 't2'), num(v, 't3')]
  const gaps = findGaps(candles, {
    fvg: true,
    gaps: true,
    realGap: v.gapFrom === 'Previous close' ? 'open' : 'wick',
    minPct: num(v, 'minPct'),
    fill: 'full',
    fvgMinAtr: num(v, 'minAtr'),
    displacement: num(v, 'displacement')
  })
  const fill: SimpleTrade[] = []
  const retest: SimpleTrade[] = []
  const wait = num(v, 'retestWait')
  for (const g of gaps) {
    const known = g.kind === 'fvg' ? g.start + 1 : g.start // bar that completes the gap
    if (known >= candles.length) continue
    const height = g.top - g.bottom
    const buffer = num(v, 'stopAtr') * (range[known] ?? 0)
    // Fill: against the gap, from the close that completes it
    const entry = candles[known].close
    const far = g.bullish ? g.bottom : g.top // edge reached when the gap is filled
    const r = Math.abs(entry - far)
    if (r > 0 && (g.bullish ? entry > far : entry < far))
      fill.push({
        id: key(g, 'fill'),
        up: !g.bullish,
        entryBar: known,
        entry,
        stop: widen(!g.bullish, g.bullish ? entry + r : entry - r, buffer),
        targets: fills.map((f) =>
          g.bullish ? Math.min(g.top - f * height, entry) : Math.max(g.bottom + f * height, entry)
        )
      })
    // Retest: a limit at the near edge (or the middle), the first time the price comes back to it
    const near = g.bullish ? g.top : g.bottom
    const edge = v.retestAt === 'middle' ? (g.top + g.bottom) / 2 : near
    const until = Math.min(candles.length - 1, wait > 0 ? known + wait : Infinity)
    const stop = widen(g.bullish, g.bullish ? g.bottom : g.top, buffer)
    for (let j = known + 1; j <= until; j++) {
      const c = candles[j]
      if (g.bullish ? c.low > edge : c.high < edge) continue
      const price = g.bullish ? Math.min(edge, c.open) : Math.max(edge, c.open)
      retest.push({
        id: key(g, 'retest'),
        up: g.bullish,
        entryBar: j,
        entry: price,
        stop,
        targets: rrTargets(g.bullish, price, stop, ratios),
        stopOnEntryBar: true
      })
      break
    }
  }
  return { fill, retest }
}

// Fill trades as the first section, retests as the second
export function followedGaps(
  candles: Candle[],
  v: TabValues
): { fill: FollowedTrade[]; retest: FollowedTrade[] } {
  const t = gapTrades(candles, v)
  const rules = exitRules(v)
  return {
    fill: followTrades(candles, t.fill, rules),
    retest: followTrades(candles, t.retest, rules)
  }
}

export const gapLogic: string[] = [
  'Backtest logic',
  'Detection: the gap detector with the Detection settings of this panel (by default as the drawing: fair value gaps of at least 0.3 ATR with a 0.8 ATR middle candle, gaps from wick to wick, 0.1% at least).',
  'Fill: a bet that the gap closes. Entry at the close that completes the gap, against it. Targets: how much of the gap is filled, in % of its height from the edge the price left: 50 = the middle, 100 = the far edge, 200 = one gap height beyond. Stop: as far from the entry as the far edge, on the other side (a full fill = 1:1 reward to risk), pushed Stop × ATR 14 further away.',
  'Retest: the gap as support (up) or resistance (down). A limit order at its near edge (or its middle: Retest at) the first time the price comes back, within Retest wait bars when set; stop at the far edge, pushed Stop × ATR 14 further; targets as reward-to-risk ratios (risk R = entry to stop; 2 = 2 × R away). The retest stop counts on the fill bar.',
  ...FOLLOW_LOGIC
]
