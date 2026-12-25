import type { Candle } from '../types'

// Price gaps of a series: fair value gaps (three-candle imbalance) and real gaps between two candles, with the bar
// where each one was filled. Pure functions, for the Auto Gaps drawing.

export type GapKind = 'fvg' | 'gap'

export interface PriceGap {
  kind: GapKind
  bullish: boolean // an up gap (support below the price) or a down gap (resistance above)
  start: number // bar where the zone begins (the middle candle of a fair value gap, the second candle of a gap)
  top: number
  bottom: number
  filledAt: number | null // bar that traded through the whole zone, null while it is open
  reached: number // deepest price traded into the zone before its fill (top of an up gap, bottom of a down one if untouched)
}

export interface GapOptions {
  fvg: boolean
  gaps: boolean
  realGap: 'wick' | 'open' // a gap: low above the previous high (wick), or open away from the previous close
  minPct: number // smallest height kept, in % of the price
  fill: 'full' | 'touch' // filled once the price crossed the whole zone, or as soon as it entered it
  fvgMinAtr?: number // fair value gaps: smallest height in ATR(14) multiples (0 or missing: off)
  displacement?: number // fair value gaps: the middle candle's body must reach this many ATR(14) (0 or missing: off)
}

const ATR_LENGTH = 14

// Wilder's average true range, one value per bar (a plain average of the true ranges while it warms up)
export function atrSeries(candles: Candle[], length = ATR_LENGTH): number[] {
  const tr = candles.map((c, i) =>
    i === 0
      ? c.high - c.low
      : Math.max(
          c.high - c.low,
          Math.abs(c.high - candles[i - 1].close),
          Math.abs(c.low - candles[i - 1].close)
        )
  )
  return tr.reduce<number[]>((out, t, i) => {
    const prev = out[i - 1]
    out.push(
      i === 0 ? t : i < length ? (prev * i + t) / (i + 1) : (prev * (length - 1) + t) / length
    )
    return out
  }, [])
}

// Every gap of the series, oldest first, with its fill
export function findGaps(candles: Candle[], o: GapOptions): PriceGap[] {
  const out: PriceGap[] = []
  const atr = (o.fvgMinAtr ?? 0) > 0 || (o.displacement ?? 0) > 0 ? atrSeries(candles) : []
  // the FVG filters of the options, measured on the ATR of the middle candle
  const fvgPasses = (mid: number, height: number): boolean => {
    const a = atr[mid]
    if (a === undefined) return true
    const body = Math.abs(candles[mid].close - candles[mid].open)
    return height >= (o.fvgMinAtr ?? 0) * a && body >= (o.displacement ?? 0) * a
  }
  const add = (
    kind: GapKind,
    bullish: boolean,
    start: number,
    top: number,
    bottom: number
  ): void => {
    if (!(top > bottom) || bottom <= 0) return
    if (((top - bottom) / bottom) * 100 < o.minPct) return
    out.push({ kind, bullish, start, top, bottom, filledAt: null, reached: bullish ? top : bottom })
  }
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i]
    const p = candles[i - 1]
    if (o.fvg && i >= 2) {
      const pp = candles[i - 2]
      if (pp.high < c.low && fvgPasses(i - 1, c.low - pp.high))
        add('fvg', true, i - 1, c.low, pp.high)
      else if (pp.low > c.high && fvgPasses(i - 1, pp.low - c.high))
        add('fvg', false, i - 1, pp.low, c.high)
    }
    if (o.gaps) {
      if (o.realGap === 'wick') {
        if (c.low > p.high) add('gap', true, i, c.low, p.high)
        else if (c.high < p.low) add('gap', false, i, p.low, c.high)
      } else if (c.open > p.close) add('gap', true, i, c.open, p.close)
      else if (c.open < p.close) add('gap', false, i, p.close, c.open)
    }
  }
  // Fill: the first bar after the zone formed that crossed it (an up gap is filled from above, a down gap from below).
  // Meanwhile, the deepest price traded into the zone: what is left open of a partly filled gap
  for (const g of out) {
    const from = g.kind === 'fvg' ? g.start + 2 : g.start + 1
    for (let j = from; j < candles.length; j++) {
      const k = candles[j]
      const hit = g.bullish
        ? o.fill === 'full'
          ? k.low <= g.bottom
          : k.low <= g.top
        : o.fill === 'full'
          ? k.high >= g.top
          : k.high >= g.bottom
      if (hit) {
        g.filledAt = j
        break
      }
      g.reached = g.bullish
        ? Math.max(g.bottom, Math.min(g.reached, k.low))
        : Math.min(g.top, Math.max(g.reached, k.high))
    }
  }
  return out
}
