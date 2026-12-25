import type { Candle } from '../../shared/types'
import type { PatternKind, ScreenerPattern } from '../../shared/screener'
import { CHART_DEFAULTS, scanChartPatterns } from '../../shared/autodraw/chartPatterns'

// Chart patterns for the screener: those the drawings find (shared/autodraw/chartPatterns.ts) with their default
// settings, known on their last confirmed pivot, without waiting for a breakout.

// The other families do not share their pivots with these: not looked for
const OPTIONS = {
  ...CHART_DEFAULTS,
  kinds: { ...CHART_DEFAULTS.kinds, bull: false, bear: false, cup: false, invCup: false }
}
const KINDS: Record<string, PatternKind> = {
  'Head & shoulders': 'hs',
  'Inverse H&S': 'invHs',
  'Double top': 'doubleTop',
  'Double bottom': 'doubleBottom',
  'Triple top': 'tripleTop',
  'Triple bottom': 'tripleBottom',
  'Ascending triangle': 'ascTriangle',
  'Descending triangle': 'descTriangle',
  'Symmetrical triangle': 'symTriangle'
}

// The kinds a screener choice accepts: a double top filter also takes a triple top
const ACCEPTS: Record<Exclude<ScreenerPattern, 'any'>, PatternKind[]> = {
  hs: ['hs'],
  invHs: ['invHs'],
  doubleTop: ['doubleTop', 'tripleTop'],
  doubleBottom: ['doubleBottom', 'tripleBottom'],
  triangle: ['ascTriangle', 'descTriangle', 'symTriangle']
}

// The latest pattern of that choice found on the last `lookback` bars, or null
export function recentPattern(
  candles: Candle[],
  pattern: ScreenerPattern,
  lookback: number
): PatternKind | null {
  const from = candles.length - lookback
  const found = scanChartPatterns(candles, true, OPTIONS)
    .patterns.filter((p) => p.state !== 'forming' && p.known >= from)
    .map((p) => ({ kind: KINDS[p.name], known: p.known }))
    .filter(({ kind }) => kind && (pattern === 'any' || ACCEPTS[pattern].includes(kind)))
  return (
    found.reduce<(typeof found)[number] | null>(
      (best, p) => (best && best.known > p.known ? best : p),
      null
    )?.kind ?? null
  )
}
