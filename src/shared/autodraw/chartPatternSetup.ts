import { priceText } from '../smallPrice'
import type { Candle } from '../types'
import type { IndicatorAlertEvent } from '../indicators'
import {
  CHART_DEFAULTS,
  scanChartPatterns,
  type ChartFamily,
  type ChartKind,
  type ChartOptions
} from './chartPatterns'
import { bool, num, str, type Values } from './harmonicSetup'

// The settings of the five chart pattern drawings (MC Head & Shoulders, Tops & Bottoms, Triangles & Wedges, Flags &
// Pennants, Cup & Handle) read from their input values (by title), and their alert events. Shared by the chart
// (renderer/lib/autoChartRun.ts) and the alert engine (main). Pure functions.

export type ChartNative = 'chartHs' | 'chartTops' | 'chartTriangles' | 'chartFlags' | 'chartCup'

export const CHART_NATIVES: readonly ChartNative[] = [
  'chartHs',
  'chartTops',
  'chartTriangles',
  'chartFlags',
  'chartCup'
]
export const isChartNative = (x: unknown): x is ChartNative =>
  CHART_NATIVES.includes(x as ChartNative)

export const FAMILY: Record<ChartNative, ChartFamily> = {
  chartHs: 'hs',
  chartTops: 'tops',
  chartTriangles: 'triangles',
  chartFlags: 'flags',
  chartCup: 'cup'
}

// The Detection checkboxes of each drawing: input title -> kinds it switches
const KIND_INPUTS: Record<ChartFamily, [string, ChartKind[]][]> = {
  hs: [
    ['Head and shoulders (bearish)', ['hs']],
    ['Inverse head and shoulders (bullish)', ['invHs']]
  ],
  tops: [
    ['Double tops and bottoms', ['double']],
    ['Triple tops and bottoms', ['triple']]
  ],
  triangles: [
    ['Triangles (ascending, descending, symmetrical)', ['triangle']],
    ['Wedges (rising, falling)', ['wedge']],
    ['Rectangles', ['rect']],
    ['Broadening formations', ['broad']]
  ],
  flags: [
    ['Bull flags and pennants', ['bull']],
    ['Bear flags and pennants', ['bear']]
  ],
  cup: [
    ['Cup and handle (bullish)', ['cup']],
    ['Inverse cup and handle (bearish)', ['invCup']]
  ]
}
const FAMILY_KINDS: Record<ChartFamily, ChartKind[]> = Object.fromEntries(
  Object.entries(KIND_INPUTS).map(([f, list]) => [f, list.flatMap(([, k]) => k)])
) as Record<ChartFamily, ChartKind[]>

export interface ChartSetup {
  family: ChartFamily
  o: ChartOptions
  log: boolean
}

// axisLog: the chart's price axis is logarithmic (Target scale Auto follows it); null without a chart (Auto = Log)
export function chartSetup(v: Values, family: ChartFamily, axisLog: boolean | null): ChartSetup {
  const d = CHART_DEFAULTS
  const pos = (k: string, def: number): number => Math.max(0, num(v, k, def))
  const kinds = Object.fromEntries(
    (Object.keys(d.kinds) as ChartKind[]).map((k) => [k, FAMILY_KINDS[family].includes(k)])
  ) as Record<ChartKind, boolean>
  for (const [title, list] of KIND_INPUTS[family])
    if (!bool(v, title, true)) for (const k of list) kinds[k] = false
  const scale = str(v, 'Target scale', 'Auto')
  return {
    family,
    log: scale === 'Auto' ? (axisLog ?? true) : scale === 'Log',
    o: {
      ...d,
      len: Math.max(2, Math.round(num(v, 'Pivot length', d.len))),
      maxWait: Math.max(1, Math.round(num(v, 'Maximum wait (bars)', d.maxWait))),
      hsTol: pos('Shoulder tolerance (ATR)', d.hsTol),
      topTol: pos('Peak tolerance (ATR)', d.topTol),
      topDepth: pos('Minimum depth (ATR)', d.topDepth),
      flatPct: pos('Flat side tolerance %', d.flatPct),
      poleLen: Math.max(2, Math.round(num(v, 'Pole: bars looked back from its top', d.poleLen))),
      poleAtr: pos('Minimum pole height (ATR)', d.poleAtr),
      minFlag: Math.max(3, Math.round(num(v, 'Flag: minimum bars', d.minFlag))),
      maxFlag: Math.max(4, Math.round(num(v, 'Flag: maximum bars', d.maxFlag))),
      maxRetrace: pos('Maximum retracement of the pole %', d.maxRetrace),
      rimTol: pos('Rim tolerance (ATR)', d.rimTol),
      minCup: Math.max(6, Math.round(num(v, 'Cup: minimum bars', d.minCup))),
      maxCup: Math.max(20, Math.round(num(v, 'Cup: maximum bars', d.maxCup))),
      cupDepth: pos('Minimum cup depth (ATR)', d.cupDepth),
      cupDepthPct: pos('Maximum cup depth % of the rim', d.cupDepthPct),
      roundPct: pos('Roundness %', d.roundPct),
      maxHandle: pos('Handle: maximum retracement %', d.maxHandle),
      kinds,
      volume: bool(v, 'Breakout volume above its 20-bar average', false),
      targets: ['T1', 'T2', 'T3'].map((k, i) => pos(k, d.targets[i])),
      stopAtr: pos('Stop buffer (ATR)', 0),
      entry: str(v, 'Entry', 'Confirmed pattern') === 'Early entry' ? 'early' : 'confirmed',
      early: bool(v, 'Forming pattern', true)
        ? Math.max(1, Math.round(num(v, 'Early pivot bars', 2)))
        : 0
    }
  }
}

// The events of a drawing over the bars, for an alert of type Signal: a pattern found (its last pivot confirmed),
// its breakout, its targets and stop reached. Each kind can be turned off in the Alerts group. The engine keeps the
// ones after its last check.
export function chartPatternAlerts(
  candles: Candle[],
  v: Values,
  native: ChartNative
): IndicatorAlertEvent[] {
  if (candles.length < 30) return []
  const s = chartSetup(v, FAMILY[native], null)
  const { patterns } = scanChartPatterns(candles, s.log, { ...s.o, early: 0 })
  const last = candles.length - 1
  const at = (i: number): number => candles[Math.min(i, last)].time
  const onNew = bool(v, 'New pattern', true)
  const onBreak = bool(v, 'Breakout', true)
  const onTrade = bool(v, 'Targets and stop', true)
  const out: IndicatorAlertEvent[] = []
  for (const p of patterns) {
    const level = p.edges[0]?.at(p.known)
    if (onNew && p.family !== 'flags')
      out.push({
        time: at(p.known),
        title: 'Chart pattern',
        message: `${p.name} found${level !== undefined && p.family !== 'triangles' ? ` · breakout level ${priceText(level)}` : ''}`
      })
    if (p.state !== 'broken' || p.until === null) continue
    const t = p.trade
    if (onBreak)
      out.push({
        time: at(p.until),
        title: 'Chart pattern breakout',
        message: `${p.name} breakout ${p.up ? 'up' : 'down'}${t ? ` · entry ${priceText(t.entry)} · stop ${priceText(t.stop)} · T1 ${priceText(t.targets[0])}` : ''}`
      })
    if (!onTrade || !t) continue
    t.hits.forEach((h, k) => {
      if (h !== null)
        out.push({
          time: at(h),
          title: 'Chart pattern target',
          message: `${p.name} (entry ${priceText(t.entry)}): T${k + 1} ${priceText(t.targets[k])} reached`
        })
    })
    if (t.stopped !== null)
      out.push({
        time: at(t.stopped),
        title: 'Chart pattern stop',
        message: `${p.name} (entry ${priceText(t.entry)}): stop ${priceText(t.stop)} reached`
      })
  }
  return out.sort((a, b) => a.time - b.time)
}
