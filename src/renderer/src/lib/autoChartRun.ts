import type { Candle } from '../../../shared/types'
import type {
  IndicatorLabel,
  IndicatorLine,
  IndicatorTable,
  IndicatorTableCell
} from '../../../shared/indicators'
import {
  chartPatternResults,
  targetFractions,
  type ChartPatternId,
  scanChartPatterns,
  type ChartPattern
} from '../../../shared/autodraw/chartPatterns'
import { chartSetup, FAMILY, type ChartNative } from '../../../shared/autodraw/chartPatternSetup'
import { bool, num, str, type Values } from '../../../shared/autodraw/harmonicSetup'
import type { SimpleTrade } from '../../../shared/autodraw/tradeStats'
import { alpha, line, ratioFmt, text, type Drawn } from './autoDrawKit'
import { priceText } from '../../../shared/smallPrice'

// The five chart pattern drawings (ScriptDef.native 'chart*', autoChartScripts.ts): the patterns of
// shared/autodraw/chartPatterns.ts turned into lines, labels and levels. A forming pattern is dashed; a waiting one
// shows the breakout level, stop and targets it announces; a broken one its trade (targets and stop from the
// breakout close, with the steps reached in its label); one given up before a breakout is faded.

// Short name before the level labels: tells the patterns apart when two of them run at once
const TAG: Record<string, string> = {
  'Head & shoulders': 'H&S',
  'Inverse H&S': 'iH&S',
  'Double top': '2T',
  'Double bottom': '2B',
  'Triple top': '3T',
  'Triple bottom': '3B',
  'Ascending triangle': 'Asc △',
  'Descending triangle': 'Desc △',
  'Symmetrical triangle': 'Sym △',
  'Rising wedge': 'R.Wedge',
  'Falling wedge': 'F.Wedge',
  Rectangle: 'Rect',
  Broadening: 'Broad',
  'Bull flag': 'Flag',
  'Bear flag': 'Flag',
  'Bull pennant': 'Pennant',
  'Bear pennant': 'Pennant',
  'Cup & handle': 'C&H',
  'Inverse cup & handle': 'iC&H'
}

function colorOf(p: ChartPattern, v: Values): string {
  const c = (k: string, d: string): string => str(v, k, d)
  const bull = p.up === true
  switch (p.family) {
    case 'hs':
      return p.kind === 'invHs' ? c('Inverse', '#26a69a66') : c('Head and shoulders', '#ef535066')
    case 'tops':
      return bull ? c('Bottoms', '#26a69a66') : c('Tops', '#ef535066')
    case 'flags':
      return p.kind === 'bull' ? c('Bullish', '#26a69a66') : c('Bearish', '#ef535066')
    case 'cup':
      return p.kind === 'cup' ? c('Cup', '#26a69a66') : c('Inverse cup', '#ef535066')
    default:
      return p.kind === 'broad'
        ? c('Broadening', '#ff980066')
        : p.name === 'Rising wedge'
          ? c('Rising wedge', '#ef535066')
          : p.name === 'Falling wedge'
            ? c('Falling wedge', '#26a69a66')
            : c('Triangle and rectangle', '#2962ff66')
  }
}

// Every step the trade reached, in order: the targets, then the stop that closed it (✓ T1 ✓ T2 ✕ SL)
const steps = (p: ChartPattern): string => {
  const t = p.trade
  if (!t) return ''
  return [
    ...t.hits.flatMap((h, k) => (h !== null ? [`✓ T${k + 1}`] : [])),
    ...(t.stopped !== null ? ['✕ SL'] : [])
  ].join(' ')
}

function status(p: ChartPattern): string {
  if (p.state === 'forming') return 'forming'
  if (p.state === 'waiting') return 'awaiting breakout'
  if (p.state === 'expired') return 'no breakout'
  return steps(p) || (p.trade ? 'open' : `breakout ${p.up ? '↑' : '↓'}`)
}

function tipOf(p: ChartPattern, plan: SimpleTrade | null): string {
  const t = p.trade ?? (p.state === 'broken' ? null : plan)
  const head = `${p.name} · ${status(p)}`
  const levels = t
    ? [
        `${p.trade ? 'Entry' : 'Breakout level'} ${priceText(t.entry)} · stop ${priceText(t.stop)}${p.trade?.stopped != null ? ' (reached)' : ''}`,
        t.targets
          .map((x, k) => `T${k + 1} ${priceText(x)}${p.trade?.hits[k] != null ? ' ✓' : ''}`)
          .join('   ')
      ]
    : p.family === 'triangles' && p.state !== 'broken' && p.state !== 'expired'
      ? ['Either way: the stop and targets come with the breakout']
      : []
  const what =
    p.state === 'forming'
      ? ['Its last swing is not confirmed yet: the pattern holds if the next bars stay beyond it']
      : []
  const late =
    p.state === 'broken' && !p.trade && p.kind !== 'broad'
      ? ['No trade: the price was already past the first target (or the stop) at the entry']
      : []
  return [head, ...levels, ...what, ...late].join('\n')
}

// The bowl of a cup: two half parabolas from the rims down to the bottom
function bowl(
  b: [ChartPattern['legs'][number], ChartPattern['legs'][number], ChartPattern['legs'][number]]
): {
  x: number
  y: number
}[] {
  const [A, B, C] = b
  const steps = 8
  const pts: { x: number; y: number }[] = [{ x: A.bar, y: A.price }]
  for (let i = 1; i <= 2 * steps; i++) {
    const x =
      i <= steps
        ? A.bar + ((B.bar - A.bar) * i) / steps
        : B.bar + ((C.bar - B.bar) * (i - steps)) / steps
    const rim = A.price + ((C.price - A.price) * (x - A.bar)) / Math.max(C.bar - A.bar, 1)
    const t =
      x <= B.bar
        ? (B.bar - x) / Math.max(B.bar - A.bar, 1)
        : (x - B.bar) / Math.max(C.bar - B.bar, 1)
    pts.push({ x: Math.round(x), y: B.price + (rim - B.price) * t * t })
  }
  return pts
}

// The outer sides of a head and shoulders: from the neckline up to the left shoulder, and from the right shoulder back
// to the neckline (mirrored for the inverse one). Start: the bar where the price last crossed the neckline before the
// left shoulder, else as far from it as the next trough. End: the breakout, else (not there yet) as far from the right
// shoulder as the trough before it.
function outerSides(
  p: ChartPattern,
  candles: Candle[]
): { start: ChartPattern['legs'][number]; end: ChartPattern['legs'][number] } {
  const [left, t1, , t2, right] = p.legs
  const neck = p.edges[0].at
  const inverse = p.kind === 'invHs'
  // a steep neckline can pass beyond the shoulder: the level of the trough next to it then
  const foot = (bar: number, shoulder: typeof left, trough: typeof left): typeof left => {
    const y = neck(bar)
    return { bar, price: (inverse ? y > shoulder.price : y < shoulder.price) ? y : trough.price }
  }
  const width = t1.bar - left.bar
  const from = Math.max(0, left.bar - 3 * width)
  const crossed = candles
    .slice(from, left.bar)
    .findLastIndex((c, i) => (inverse ? c.high >= neck(from + i) : c.low <= neck(from + i)))
  const startBar = crossed >= 0 ? from + crossed : Math.max(0, left.bar - width)
  const endBar =
    p.state === 'broken' && p.until !== null ? p.until : right.bar + (right.bar - t2.bar)
  return { start: foot(startBar, left, t1), end: foot(endBar, right, t2) }
}

function drawPattern(
  p: ChartPattern,
  candles: Candle[],
  v: Values,
  o: {
    last: number
    latest: boolean
    targets: boolean
    stop: boolean
    labelBg: boolean
    wanted: number[]
  },
  out: Drawn
): void {
  const base = colorOf(p, v)
  const color = p.state === 'expired' ? alpha(base, 0.45) : base
  const forming = p.state === 'forming'
  const legStyle: IndicatorLine['style'] = forming ? 'dashed' : 'solid'
  const { last } = o
  // the lines of the pattern end at its breakout (or where it was given up), else a third of its width past it
  const span = Math.max(5, Math.round((p.last - p.first) / (p.family === 'cup' ? 4 : 3)))
  const end = Math.min(p.until ?? Math.max(p.last + span, last + 5), p.apex ?? Infinity)
  for (let i = 0; i + 1 < p.legs.length; i++) {
    const [a, b] = [p.legs[i], p.legs[i + 1]]
    out.lines.push(line(a.bar, a.price, b.bar, b.price, color, legStyle, 2))
  }
  const sides = p.family === 'hs' ? outerSides(p, candles) : null
  if (sides) {
    const [left, right] = [p.legs[0], p.legs[p.legs.length - 1]]
    const { start, end: foot } = sides
    const footStyle = p.state === 'broken' ? legStyle : 'dashed' // not there yet: a projection
    out.lines.push(
      line(start.bar, start.price, left.bar, left.price, color, legStyle, 2),
      line(right.bar, right.price, foot.bar, foot.price, color, footStyle, 2)
    )
  }
  if (p.bowl) {
    const pts = bowl(p.bowl)
    for (let i = 0; i + 1 < pts.length; i++)
      out.lines.push(line(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, color, legStyle, 2))
  }
  for (const e of p.edges) {
    const style: IndicatorLine['style'] = e.role === 'neck' || forming ? 'dashed' : 'solid'
    const width = e.role === 'side' ? 2 : 1
    const from = Math.min(e.from, sides?.start.bar ?? e.from)
    const to = Math.max(e.from + 1, e.role === 'flag' ? p.last : end, sides?.end.bar ?? 0)
    out.lines.push(line(from, e.at(from), to, e.at(to), color, style, width))
  }

  // the name, with how it stands on a second line
  const at =
    p.family === 'hs'
      ? p.legs[2]
      : p.family === 'cup' && p.bowl
        ? p.bowl[1]
        : p.family === 'flags'
          ? {
              bar: p.until ?? last,
              price: p.up ? candles[p.until ?? last].low : candles[p.until ?? last].high
            }
          : p.family === 'triangles'
            ? { bar: p.last, price: p.edges[0].at(p.last) }
            : p.legs[p.legs.length - 1]
  const below = p.family === 'triangles' ? false : p.up === true
  const plan = p.plan
  const name: IndicatorLabel = {
    ...text(at.bar, at.price, p.name, color, below ? 'label_up' : 'label_down'),
    sub: { text: status(p), color: '#ffffff' },
    tooltip: tipOf(p, plan),
    nudge: true
  }
  out.labels.push(o.labelBg ? name : { ...name, color: 'rgba(0,0,0,0)', textColor: color })
  if (p.state === 'broken' && p.until !== null) {
    const c = candles[p.until]
    out.labels.push({
      ...text(p.until, p.up ? c.low : c.high, p.up ? '▲' : '▼', color, 'none', 'normal'),
      yloc: p.up ? 'belowbar' : 'abovebar',
      tooltip: `${p.name}: breakout ${p.up ? 'up' : 'down'}, close ${priceText(c.close)}`
    })
  }

  // levels: the plan of a forming or waiting pattern, the trade of a broken one (while it runs, or the latest)
  const tag = TAG[p.name] ?? p.name
  const level = (
    from: number,
    price: number,
    to: number,
    style: IndicatorLine['style'],
    width: number,
    label: string,
    tip: string
  ): void => {
    out.lines.push(line(from, price, to, price, color, style, width))
    if (to > last)
      out.labels.push({
        ...text(to + 1, price, `${tag} ${label}`, color, 'label_left'),
        nudge: true,
        tooltip: `${p.name}: ${tip} ${priceText(price)}`
      })
  }
  // the fractions of the height set for the targets (0 = auto: that pattern's share reaching the full target)
  const fractions = (t: SimpleTrade): string[] =>
    targetFractions(t.id as ChartPatternId, o.wanted).map(ratioFmt)
  if ((forming || p.state === 'waiting') && plan) {
    const from = Math.max(p.last, last - 5)
    const to = last + 10
    level(from, plan.entry, to, 'dashed', 1, 'Entry', 'breakout level')
    if (o.stop) level(from, plan.stop, to, 'dashed', 1, 'SL', 'stop loss')
    if (o.targets) {
      const f = fractions(plan)
      plan.targets.forEach((x, k) =>
        level(
          from,
          x,
          to,
          'dotted',
          k === plan.targets.length - 1 ? 2 : 1,
          `T${k + 1} ${f[k]}`,
          `target ${k + 1}`
        )
      )
    }
  }
  const t = p.trade
  if (t && (!t.done || o.latest)) {
    const stopEnd = t.stopped ?? (t.done ? Math.max(...t.hits.map((h) => h ?? 0)) : last + 10)
    if (o.targets) {
      const f = fractions(t)
      t.targets.forEach((x, k) =>
        level(
          t.entryBar,
          x,
          t.hits[k] ?? stopEnd,
          'dotted',
          k === t.targets.length - 1 ? 2 : 1,
          `T${k + 1} ${f[k]}`,
          `target ${k + 1}`
        )
      )
    }
    if (o.stop) level(t.entryBar, t.stop, stopEnd, 'dashed', 1, 'SL', 'stop loss')
  }
}

const TABLE_TEXT = '#d1d4dc'
const TABLE_HEAD = '#9598a1'
const cell = (
  t: string,
  head = false,
  halign: 'left' | 'center' = 'center'
): IndicatorTableCell => ({
  text: t,
  textColor: head ? TABLE_HEAD : TABLE_TEXT,
  bgColor: null,
  halign,
  size: 'small',
  colSpan: 1
})
const pct = (hit: number, of: number): string =>
  of === 0 ? '-' : `${Math.round((hit / of) * 100)}%`
const RESULTS_LOGIC = [
  'Results of the breakouts in the bars loaded, with the settings of this drawing.',
  'Entry: the close that breaks out. Stop: the invalidation level of the pattern, plus the stop buffer. Targets: the pattern height from the breakout level, times T1, T2, T3 (0 = auto: the share of patterns reaching the full target in published statistics).',
  'Not counted: the patterns without a breakout, and the breakouts whose close is already past the first target (too late to trade). With Entry on Confirmed pattern: also the breakouts that failed before the last swing was confirmed.',
  'Reading T1: the stop is far (beyond the whole pattern) and T1 near, often less than half the distance to the stop. A high share of T1 is then normal and not a profit by itself: compare the P&L.',
  'T: reached before the stop, of the trades decided. Open: still running.'
]

// Named in the table when there is no row to tell which drawing it belongs to
const NO_TRADE: Record<ChartNative, string> = {
  chartHs: 'Head & Shoulders',
  chartTops: 'Tops & Bottoms',
  chartTriangles: 'Triangles & Wedges',
  chartFlags: 'Flags & Pennants',
  chartCup: 'Cup & Handle'
}

function resultsTable(
  patterns: ChartPattern[],
  native: ChartNative,
  position: string
): IndicatorTable {
  const trades = patterns.flatMap((p) => (p.trade ? [p.trade] : []))
  const rows = chartPatternResults(trades)
  const width = 6
  const span = (t: string, tip?: string): (IndicatorTableCell | null)[] => [
    { ...cell(t, true, 'left'), colSpan: width, ...(tip ? { tooltip: tip } : {}) },
    ...Array.from({ length: width - 1 }, () => null)
  ]
  return {
    position,
    bgColor: 'rgba(19, 23, 34, 0.9)',
    frameColor: '#434651',
    frameWidth: 1,
    borderColor: null,
    borderWidth: 0,
    rows: [
      ['Results', 'n', 'T1', 'T2', 'T3', 'Open'].map((x, i) =>
        cell(x, true, i === 0 ? 'left' : 'center')
      ),
      // Total first, then the patterns in the order of CHART_PATTERNS
      ...rows.map((r) => [
        cell(r.id === 'all' ? 'Total' : r.name, r.id === 'all', 'left'),
        cell(String(r.n)),
        ...r.targets.map((x) => cell(pct(x.hit, x.decided))),
        cell(String(r.open))
      ]),
      ...(rows.length === 0
        ? [span(`${NO_TRADE[native]}: no breakout traded in the bars loaded`)]
        : []),
      span('ⓘ How it is counted', RESULTS_LOGIC.join('\n'))
    ]
  }
}

export function runChartPatterns(
  native: ChartNative,
  candles: Candle[],
  v: Values,
  axisLog: boolean
): Drawn & { warnings: string[] } {
  const out: Drawn = { lines: [], labels: [], boxes: [] }
  const s = chartSetup(v, FAMILY[native], axisLog)
  const { patterns } = scanChartPatterns(candles, s.log, s.o)
  const last = candles.length - 1
  const keep = Math.max(1, Math.round(num(v, 'Past shown', 20)))
  const withExpired = bool(v, 'Patterns without breakout', true)
  const past = patterns
    .filter((p) => p.state === 'broken' || (withExpired && p.state === 'expired'))
    .slice(-keep)
  const now = patterns.filter((p) => p.state === 'forming' || p.state === 'waiting')
  const latestBroken = past.filter((p) => p.state === 'broken').at(-1)
  const look = {
    last,
    targets: bool(v, 'Profit targets', true),
    stop: bool(v, 'Stop-loss', true),
    labelBg: bool(v, 'Label background', true),
    wanted: s.o.targets
  }
  for (const p of [...past, ...now].sort((a, b) => a.known - b.known))
    drawPattern(p, candles, v, { ...look, latest: p === latestBroken }, out)
  if (bool(v, 'Results table', false)) {
    const position = str(v, 'Results position', 'Top right').toLowerCase().replace(' ', '_')
    out.tables = [resultsTable(patterns, native, position)]
  }
  return { ...out, warnings: [] }
}
