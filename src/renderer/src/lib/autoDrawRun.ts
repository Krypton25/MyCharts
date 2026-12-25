import type { Candle, Timeframe } from '../../../shared/types'
import type {
  IndicatorPlot,
  IndicatorPolygon,
  IndicatorLabel,
  IndicatorLine,
  IndicatorRunResponse,
  IndicatorTable,
  IndicatorTableCell,
  ScriptDef
} from '../../../shared/indicators'
import {
  autoFib,
  higherTimeframe,
  macroFib,
  parseRatios,
  type FibSet
} from '../../../shared/autodraw/fib'
import { barSeconds } from '../../../shared/timeframes'
import { type Swing } from '../../../shared/autodraw/swings'
import { alpha, line, ratioFmt, text, type Drawn } from './autoDrawKit'
import { priceText } from '../../../shared/smallPrice'
import { FIB_LEVELS } from './autoDrawScripts'
import { findGaps } from '../../../shared/autodraw/gaps'
import {
  harmonicTrade,
  harmonicDeep,
  firstReversal,
  DEEP_RATIO,
  HARMONIC_TABLE,
  legRatios,
  ratioText,
  completedScales,
  scaleFit,
  scaleNote,
  type HarmonicId,
  type RatioSet,
  type HarmonicMatch,
  type HarmonicProjection,
  type HarmonicRatios,
  type HarmonicResultRow,
  type HarmonicSpec,
  type HarmonicTrade,
  type TradeRules
} from '../../../shared/autodraw/harmonics'
import {
  backtestLogic,
  bool,
  formingHarmonics,
  harmonicBacktest,
  formingList,
  harmonicSetup,
  num,
  pastHarmonics,
  str,
  type HarmonicTiming,
  type Values
} from '../../../shared/autodraw/harmonicSetup'
import { inputValues } from './pineInputs'
import { runChartPatterns } from './autoChartRun'
import { runQuoteVolume } from './quoteVolumeRun'
import { runDivergences } from './autoDivergences'
import { CHART_NATIVES, type ChartNative } from '../../../shared/autodraw/chartPatternSetup'

// Runs the app's own auto drawings (ScriptDef.native other than 'vrvp'): reads the declared inputs, calls the pure
// detector of src/shared/autodraw and turns what it found into the lines, labels and boxes a Pine script would draw.
// Swapping a detector for a faster or better one only touches src/shared/autodraw.

export interface NativeContext {
  timeframe: Timeframe
  log: boolean // the chart's price axis is logarithmic
}

// (also what an alert on a native drawing keeps)
export { inputValues }

const logRatios = (v: Values, ctx: NativeContext): boolean => {
  const s = str(v, 'Ratio scale', 'Auto')
  return s === 'Auto' ? ctx.log : s === 'Log'
}

// A mark per pattern, before its name and its level labels: tells apart two patterns completing together
const SYMBOL: Record<HarmonicId, string> = {
  gartley: 'Ⓖ',
  bat: '🦇',
  altBat: '🦇',
  butterfly: '🦋',
  deepButterfly: '🦋',
  crab: '🦀',
  deepCrab: '🦀',
  shark: '🦈',
  cypher: 'Ⓒ'
}

// A filled triangle of swings, in a fainter shade of the pattern colour
const triangle = (pts: { index: number; price: number }[], color: string): IndicatorPolygon => ({
  points: pts.map((p) => ({ x: p.index, y: p.price })),
  color: alpha(color, 0.35)
})

// ---------- Auto Fib ----------

function drawFib(
  set: FibSet,
  last: number,
  color: string,
  tag: string,
  macro: boolean, // the higher timeframe set: dashed, labels at the left end (the swing set has them on the right)
  o: { prices: boolean; swingLine: boolean; labelBg: boolean },
  out: Drawn
): void {
  const x1 = Math.min(set.from.index, set.to.index)
  if (o.swingLine)
    out.lines.push(
      line(set.from.index, set.from.price, set.to.index, set.to.price, alpha(color, 0.6), 'dotted')
    )
  for (const l of set.levels) {
    const key = l.ratio === 0 || l.ratio === 1
    out.lines.push(
      line(x1, l.price, last, l.price, color, macro ? 'dashed' : 'solid', key ? 2 : 1, 'right')
    )
    const label = text(
      macro ? x1 - 1 : last + 2,
      l.price,
      `${tag}${l.ratio < 0 ? `ext ${ratioFmt(1 - l.ratio)}` : ratioFmt(l.ratio)}${o.prices ? ` (${priceText(l.price)})` : ''}`,
      alpha(color, 0.85),
      macro ? 'label_right' : 'label_left'
    )
    // without background: same placement (the label style anchors the text), transparent box, text in the colour
    out.labels.push(o.labelBg ? label : { ...label, color: 'rgba(0,0,0,0)', textColor: color })
  }
}

// The two higher timeframe swings: the titles of their inputs, and how much longer than the chart Auto makes them
const HIGHER_SWINGS = [
  {
    on: 'Higher timeframe swing',
    default: true,
    timeframe: 'Timeframe',
    len: 'HTF pivot length',
    color: 'Higher timeframe',
    defaultColor: '#ff980066',
    times: 4
  },
  {
    on: 'Second higher timeframe swing',
    default: false,
    timeframe: 'Timeframe 2',
    len: 'HTF pivot length 2',
    color: 'Higher timeframe 2',
    defaultColor: '#ab47bc66',
    times: 8
  }
] as const

function runAutoFib(
  candles: Candle[],
  v: Values,
  ctx: NativeContext
): Drawn & { warnings: string[] } {
  const out: Drawn = { lines: [], labels: [], boxes: [] }
  const warnings: string[] = []
  const ratios = [
    ...FIB_LEVELS.filter((l) => bool(v, String(l.ratio), l.on)).map((l) => l.ratio),
    ...(bool(v, 'Custom', false) ? parseRatios(str(v, 'Custom levels', '')) : [])
  ]
  const log = logRatios(v, ctx)
  const last = candles.length - 1
  const look = {
    prices: bool(v, 'Prices next to the levels', true),
    swingLine: bool(v, 'Swing line', true),
    labelBg: bool(v, 'Label background', false)
  }
  if (bool(v, 'Latest swing', true)) {
    const set = autoFib(candles, {
      len: num(v, 'Pivot length', 8),
      ratios,
      log,
      live: bool(v, 'Leg in progress', true)
    })
    if (set) drawFib(set, last, str(v, 'Swing', '#2962ff66'), '', false, look, out)
    else warnings.push('Auto Fib: no complete swing yet with this pivot length')
  }
  const chartSeconds = barSeconds(ctx.timeframe) ?? 0
  for (const h of HIGHER_SWINGS) {
    if (!bool(v, h.on, h.default)) continue
    const pick = str(v, h.timeframe, 'Auto')
    const tf = pick === 'Auto' ? higherTimeframe(ctx.timeframe, h.times) : (pick as Timeframe)
    if (tf && (barSeconds(tf) ?? 0) <= chartSeconds) {
      warnings.push(`Auto Fib: ${tf} is not longer than the chart timeframe`)
      continue
    }
    const set = tf
      ? macroFib(candles, tf, { len: num(v, h.len, 5), ratios, log, live: false })
      : null
    if (!set) {
      warnings.push(`Auto Fib: no complete ${tf ?? 'higher timeframe'} swing in the bars loaded`)
      continue
    }
    const own: Drawn = { lines: [], labels: [], boxes: [] }
    drawFib(set, last, str(v, h.color, h.defaultColor), `${tf} `, true, look, own)
    out.lines.push(...own.lines)
    // a level both higher timeframes share (same swing end): one label with the two names
    for (const l of own.labels) {
      const same = out.labels.find((x) => x.x === l.x && x.y === l.y && x.style === l.style)
      if (same) same.text = `${tf} · ${same.text}`
      else out.labels.push(l)
    }
  }
  return { ...out, warnings }
}

// ---------- Auto Harmonics ----------

// ---- Tooltips of the harmonic labels ----

const LEGS: readonly (keyof RatioSet)[] = ['ab', 'bc', 'cd', 'xd']
const legName = (leg: keyof RatioSet, dOfXc: boolean): string =>
  leg === 'ab' ? 'XB' : leg === 'bc' ? 'AC' : leg === 'cd' ? 'BD' : dOfXc ? 'XC' : 'XD'

// One line per leg: the actual ratio, then what the pattern expects (perfect sets, fair range)
function ratioLines(
  spec: HarmonicSpec,
  perfect: readonly RatioSet[],
  r: HarmonicRatios,
  legs: readonly (keyof RatioSet)[]
): string[] {
  const actual = (leg: keyof RatioSet): number | null =>
    leg === 'xd' && spec.dOfXc ? r.xc : r[leg]
  return legs.map((leg) => {
    const a = actual(leg)
    const want = perfect.map((q) => ratioText(q[leg])).join(' or ')
    return `${legName(leg, spec.dOfXc === true)}  ${a === null ? '-' : ratioFmt(a)}    perfect ${want} · fair ${ratioText(spec.fair[leg])}`
  })
}

const pointsLine = (pts: readonly Swing[]): string =>
  pts.map((p, i) => `${'XABCD'[i]} ${priceText(p.price)}`).join('   ')

function matchTip(
  m: HarmonicMatch,
  o: {
    perfect: readonly RatioSet[]
    log: boolean
    note: string
    trade: HarmonicTrade | null
    skipped: number
  }
): string {
  const [, A, B, C, D] = m.points
  const ab = B.index - A.index
  const cd = D.index - C.index
  const trade = o.trade
    ? [
        `Stop ${priceText(o.trade.stop)}${o.trade.stopped !== null ? ' (reached)' : ''}`,
        o.trade.targets
          .map((t) => `T${t.n} ${priceText(t.price)}${t.hit !== null ? ' ✓' : ''}`)
          .join('   '),
        ...(o.trade.d !== D.price
          ? [
              `Targets moved: measured from ${priceText(o.trade.d)} (price past D), not D`,
              `From D: ${o.trade.targets.map((t, i) => `T${t.n} ${priceText(o.trade?.planned[i] ?? t.price)}`).join('   ')}`
            ]
          : [])
      ]
    : []
  return [
    `${m.bullish ? 'Bullish' : 'Bearish'} ${m.spec.name} · ${m.tier === 'perfect' ? '★ Perfect' : 'Fair'} ${o.note}`.trim(),
    pointsLine(m.points),
    `Ratios in ${o.log ? 'log' : 'linear'} price:`,
    ...ratioLines(m.spec, o.perfect, m.ratios, LEGS),
    `Bars AB ${ab} · CD ${cd}${ab > 0 ? ` (CD = ${ratioFmt(cd / ab)} × AB)` : ''}`,
    ...(o.skipped > 0 ? [`${o.skipped} minor swing${o.skipped > 1 ? 's' : ''} skipped`] : []),
    ...trade
  ].join('\n')
}

function projectionTip(p: HarmonicProjection, perfect: readonly RatioSet[], log: boolean): string {
  const r = legRatios(
    p.points.map((s) => s.price),
    log
  )
  return [
    `${p.bullish ? 'Bullish' : 'Bearish'} ${p.spec.name}, forming`,
    pointsLine(p.points),
    `D zone ${priceText(p.prz[0])} - ${priceText(p.prz[1])}${p.reached ? ' (price inside)' : ''}`,
    ...p.perfect.map((z) => `★ Perfect zone ${priceText(z[0])} - ${priceText(z[1])}`),
    `Ratios in ${log ? 'log' : 'linear'} price:`,
    ...ratioLines(p.spec, perfect, r, ['ab', 'bc']),
    `Expected: BD ${ratioText(p.spec.fair.cd)}, ${legName('xd', p.spec.dOfXc === true)} ${ratioText(p.spec.fair.xd)}`
  ].join('\n')
}

// ---- Ratio table (reference of the ticked patterns) ----

const TABLE_TEXT = '#d1d4dc'
const TABLE_HEAD = '#9598a1'
function ratioTable(
  ids: readonly HarmonicId[],
  grade: 'Perfect' | 'Fair',
  perfect: Partial<Record<HarmonicId, readonly RatioSet[]>>,
  position: string,
  rules: TradeRules
): IndicatorTable {
  // the stop column: the setting when it replaces the pattern's own
  const stopText = (s: HarmonicSpec): string =>
    rules.stopRatio > 0
      ? `${ratioFmt(rules.stopRatio)} ${rules.stopLeg === 'AD' ? 'AD' : s.dOfXc ? 'XC' : 'XA'}`
      : ratioFmt(s.sl) + (s.dOfXc ? ' XC' : '')
  const sets = (s: HarmonicSpec): readonly RatioSet[] =>
    grade === 'Fair' ? [s.fair] : (perfect[s.id] ?? [s.perfect])
  const col = (s: HarmonicSpec, leg: keyof RatioSet): string =>
    sets(s)
      .map((q) => ratioText(q[leg]))
      .filter((t, i, all) => all.indexOf(t) === i)
      .join(' | ')
  return {
    position,
    bgColor: 'rgba(19, 23, 34, 0.9)',
    frameColor: '#434651',
    frameWidth: 1,
    borderColor: null,
    borderWidth: 0,
    rows: [
      [`${grade} ratios`, 'XB', 'AC', 'BD', 'XD', 'Stop'].map((t, i) =>
        cell(t, true, i === 0 ? 'left' : 'center')
      ),
      ...HARMONIC_TABLE.filter((s) => ids.includes(s.id)).map((s) => [
        cell(s.name, false, 'left'),
        ...LEGS.map((leg) => cell(col(s, leg) + (leg === 'xd' && s.dOfXc ? ' XC' : ''))),
        cell(stopText(s))
      ])
    ]
  }
}

const cell = (
  t: string,
  head = false,
  halign: 'left' | 'center' = 'center',
  color?: string
): IndicatorTableCell => ({
  text: t,
  textColor: color ?? (head ? TABLE_HEAD : TABLE_TEXT),
  bgColor: null,
  halign,
  size: 'small',
  colSpan: 1
})

// ---- Results table (how the past patterns went) ----

const pct = (hit: number, of: number): string =>
  of === 0 ? '-' : `${Math.round((hit / of) * 100)}%`
function resultsTable(
  all: HarmonicResultRow[],
  perfect: HarmonicResultRow[],
  rules: TradeRules,
  wanted: number,
  position: string,
  perfectColor: string,
  entry: 'edge' | 'middle',
  timing: HarmonicTiming
): IndicatorTable {
  const tNames = rules.targets.map((r, i) => (r > 0 ? `T${i + 1}` : '')).filter((x) => x !== '')
  const tIdx = rules.targets.map((r, i) => (r > 0 ? i : -1)).filter((i) => i >= 0)
  const width = 3 + tNames.length
  const line = (r: HarmonicResultRow, color?: string): IndicatorTableCell[] => [
    cell(r.id === 'all' ? 'Total' : r.name, r.id === 'all', 'left', color),
    cell(String(r.n), false, 'center', color),
    ...tIdx.map((i) => cell(pct(r.targets[i].hit, r.targets[i].decided), false, 'center', color)),
    cell(String(r.open), false, 'center', color)
  ]
  const section = (
    title: string,
    rows: HarmonicResultRow[],
    color?: string
  ): (IndicatorTableCell | null)[][] =>
    rows[0].n === 0
      ? []
      : [
          [
            { ...cell(title, true, 'left', color), colSpan: width },
            ...Array.from({ length: width - 1 }, () => null)
          ],
          ...rows.map((r) => line(r, color))
        ]
  const n = all[0].n
  const what = timing === 'confirmed' ? 'patterns traded' : 'zones touched'
  const note =
    n === 0
      ? `Harmonics: no ${what} in the bars loaded`
      : n < 100
        ? `Only ${n} ${what} in the bars loaded: load more history`
        : n < wanted
          ? `All ${n} ${what} in the bars loaded`
          : `Latest ${n} ${what}`
  const foot = (t: string): (IndicatorTableCell | null)[] => [
    { ...cell(t, true, 'left'), colSpan: width },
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
      ['Results', 'n', ...tNames, 'Open'].map((t, i) => cell(t, true, i === 0 ? 'left' : 'center')),
      ...section(timing === 'confirmed' ? 'All patterns' : 'Fair zone', all),
      ...section(
        timing === 'confirmed' ? '★ Perfect patterns' : '★ Perfect zone',
        perfect,
        perfectColor
      ),
      foot(note),
      [
        {
          ...cell('ⓘ Backtest logic', true, 'left'),
          colSpan: width,
          tooltip: backtestLogic(entry, timing).join('\n')
        },
        ...Array.from({ length: width - 1 }, () => null)
      ]
    ]
  }
}

// Every step the price reached, in order: the targets, then the stop that closed the trade (✓ T1 ✓ T2 ✕ SL)
function tradeStatus(t: HarmonicTrade): string {
  return [
    ...t.targets.filter((x) => x.hit !== null).map((x) => `✓ T${x.n}`),
    ...(t.stopped !== null ? ['✕ SL'] : [])
  ].join(' ')
}

// A reversal candle (engulfing, pin bar) turning the way of a pattern: an arrow under (over) the bar
function reversalMark(
  r: { index: number; price: number; name: string },
  bullish: boolean,
  color: string,
  where: string
): IndicatorLabel {
  return {
    ...text(r.index, r.price, bullish ? '▲' : '▼', color, 'none', 'normal'),
    yloc: bullish ? 'belowbar' : 'abovebar',
    tooltip: `${bullish ? 'Bullish' : 'Bearish'} ${r.name.toLowerCase()} ${where}: a reversal candle, the confirmation an entry often waits for`
  }
}

function drawMatch(
  m: HarmonicMatch,
  color: string,
  o: {
    ratios: boolean
    perfectColor: string
    last: number
    labelBg: boolean
    note: string // the price scales the pattern holds in, after its name
    fill: boolean
    trade: HarmonicTrade | null // targets and stop followed after D (null: neither is shown)
    leg: 'AD' | 'CD' // what the targets are a share of
    levels: { targets: boolean; stop: boolean } // draw these lines (the trade still running, or the latest pattern)
    tip: string // tooltip of the name label
    deep: { price: number; hit: number | null } | null // deep 1.618 level to draw
    reversal: { index: number; price: number; name: string } | null // the confirmation candle after D
  },
  out: Drawn
): void {
  const [X, A, B, C, D] = m.points
  const pts = [X, A, B, C, D]
  const perfect = m.tier === 'perfect'
  const stopped = o.trade?.stopped != null
  // a perfect pattern: thicker legs in the perfect color; a stopped one: faded
  const legs = alpha(perfect ? o.perfectColor : color, stopped ? 0.4 : 1)
  if (o.fill) out.polygons?.push(triangle([X, A, B], legs), triangle([B, C, D], legs))
  for (let i = 0; i < 4; i++)
    out.lines.push(
      line(
        pts[i].index,
        pts[i].price,
        pts[i + 1].index,
        pts[i + 1].price,
        legs,
        'solid',
        perfect ? 3 : 2
      )
    )
  const faint = alpha(color, 0.55)
  out.lines.push(line(X.index, X.price, B.index, B.price, faint, 'dashed'))
  out.lines.push(line(B.index, B.price, D.index, D.price, faint, 'dashed'))
  const xd = m.spec.dOfXc ? C : X
  out.lines.push(line(xd.index, xd.price, D.index, D.price, faint, 'dotted'))
  ;['X', 'A', 'B', 'C', 'D'].forEach((n, i) =>
    out.labels.push({
      ...text(pts[i].index, pts[i].price, n, color),
      yloc: pts[i].high ? 'abovebar' : 'belowbar'
    })
  )
  const sub = [perfect ? '★ Perfect' : '', o.trade ? tradeStatus(o.trade) : '']
    .filter((s) => s !== '')
    .join(' · ')
  const name: IndicatorLabel = {
    ...text(
      D.index,
      D.price,
      `${SYMBOL[m.spec.id]} ${m.bullish ? 'Bullish' : 'Bearish'} ${m.spec.name}`,
      perfect ? o.perfectColor : color,
      m.bullish ? 'label_up' : 'label_down'
    ),
    yloc: m.bullish ? 'belowbar' : 'abovebar',
    note: o.note,
    tooltip: o.tip,
    nudge: true, // two patterns ending on one bar: their names are stacked
    // a reversal arrow next to D: the name moves away from the bar so the arrow stays visible
    ...(o.reversal && Math.abs(o.reversal.index - D.index) <= 3 ? { gap: 18 } : {}),
    // a second line, in white (more readable than inside the figure): perfect, then how the trade went
    ...(sub ? { sub: { text: sub, color: '#ffffff' } } : {})
  }
  // without background: same placement, transparent box, the text in the pattern colour
  out.labels.push(
    o.labelBg
      ? name
      : { ...name, color: 'rgba(0,0,0,0)', textColor: perfect ? o.perfectColor : color }
  )
  // Profit targets (dotted: minor at 0.382 and 0.618 of A -> D, full at 0.786, thicker) and stop (dashed), from D.
  // A level ends where the price reached it, every level where the trade ended; the ones still waiting run past the
  // last bar, with their name at the end.
  const mark = SYMBOL[m.spec.id]
  const who = `${m.bullish ? 'Bullish' : 'Bearish'} ${m.spec.name}`
  // level labels at the end of the lines: moved aside when another pattern's label covers them
  const levelLabel = (x: number, price: number, name: string, tip: string): IndicatorLabel => ({
    ...text(x, price, `${mark} ${name}`, color, 'label_left'),
    nudge: true,
    tooltip: `${who}: ${tip}`
  })
  const t = o.trade
  if (t) {
    const end = t.stopped ?? o.last + 10
    const level = (
      price: number,
      to: number,
      style: IndicatorLine['style'],
      width: number,
      name: string,
      tip: string
    ): void => {
      out.lines.push(line(D.index, price, to, price, color, style, width))
      if (to > o.last)
        out.labels.push(levelLabel(to + 1, price, name, `${tip} ${priceText(price)}`))
    }
    if (o.levels.targets)
      for (const x of t.targets)
        level(
          x.price,
          x.hit ?? end,
          'dotted',
          x.full ? 2 : 1,
          `T${x.n} ${ratioFmt(x.ratio)}`,
          `target ${x.n}, ${ratioFmt(x.ratio)} of ${o.leg},`
        )
    if (o.levels.stop) {
      const fullAt =
        t.targets.length > 0 && t.targets.every((x) => x.hit !== null)
          ? Math.max(...t.targets.map((x) => x.hit ?? 0))
          : null
      level(t.stop, t.stopped ?? fullAt ?? end, 'dashed', 1, 'SL', 'stop loss')
    }
  }
  // Deep completion 1.618: where a failed D often completes; ends at the bar that reached it
  if (o.deep) {
    const to = o.deep.hit ?? o.last + 10
    out.lines.push(line(D.index, o.deep.price, to, o.deep.price, alpha(color, 0.7), 'dashed', 2))
    if (to > o.last)
      out.labels.push(
        levelLabel(
          to + 1,
          o.deep.price,
          `Deep ${DEEP_RATIO}`,
          `deep completion, ${DEEP_RATIO} of ${m.spec.dOfXc ? 'XC' : 'XA'} (${priceText(o.deep.price)}).\nWhen D fails, the pattern often completes here instead.`
        )
      )
  }
  if (o.reversal) out.labels.push(reversalMark(o.reversal, m.bullish, color, 'after D'))
  if (o.ratios) {
    const r = m.ratios
    const at = (p: (typeof pts)[number], q: (typeof pts)[number], v: number | null): void => {
      if (v !== null)
        out.labels.push(text((p.index + q.index) / 2, (p.price + q.price) / 2, ratioFmt(v), faint))
    }
    at(X, B, r.ab)
    at(A, C, r.bc)
    at(B, D, r.cd)
    at(xd, D, m.spec.dOfXc ? r.xc : r.xd)
  }
}

function drawForming(
  list: (HarmonicProjection & { note: string; tip: string })[],
  last: number,
  bull: string,
  bear: string,
  perfectColor: string,
  fill: boolean,
  early: Swing | null, // a C taken before it is a full swing (C confirmation bars)
  reversalIn: Candle[] | null, // the bars to look for a reversal candle in the D zone (null: not marked)
  out: Drawn
): void {
  const first = list[0]
  if (!first) return
  const [X, A, B, C] = first.points
  const provisional = early !== null && early.index === C.index
  // the scales may pick different X-A-B (C is always the last swing): the zones of the drawn one only
  const same = list.filter((p) => p.points.every((s, i) => s.index === first.points[i].index))
  const color = first.bullish ? bull : bear
  if (fill) out.polygons?.push(triangle([X, A, B], color))
  const pts = [X, A, B, C]
  for (let i = 0; i < 3; i++)
    out.lines.push(
      line(pts[i].index, pts[i].price, pts[i + 1].index, pts[i + 1].price, color, 'dashed', 2)
    )
  ;['X', 'A', 'B', provisional ? 'C?' : 'C'].forEach((n, i) =>
    out.labels.push({
      ...text(pts[i].index, pts[i].price, n, color),
      yloc: pts[i].high ? 'abovebar' : 'belowbar',
      ...(i === 3 && provisional
        ? {
            tooltip: `C not confirmed yet: ${last - C.index} bar${last - C.index > 1 ? 's' : ''} closed after it.\nIt becomes a full swing once the pivot length is reached; a price beyond it moves C.`
          }
        : {})
    })
  )
  // Zones from C to as far ahead as the X -> C span (at least to the last bar and 10 bars past it)
  const right = Math.max(C.index + (C.index - X.index), last + 10)
  same.forEach((p) => {
    out.boxes.push({
      left: C.index,
      top: p.prz[1],
      right,
      bottom: p.prz[0],
      extend: 'none',
      borderColor: alpha(color, 0.8),
      borderStyle: p.reached ? 'solid' : 'dashed',
      borderWidth: 1,
      bgColor: alpha(color, 0.1),
      // centred like the ★ zones inside it: named only when it has none, the ★ text would cover it
      text: p.perfect.length > 0 ? '' : `Potential D endpoint of ${p.spec.name}`,
      textColor: color
    })
    out.labels.push({
      ...text(
        right + 1,
        (p.prz[0] + p.prz[1]) / 2,
        `${SYMBOL[p.spec.id]} ${p.spec.name} D ${priceText(p.prz[0])} - ${priceText(p.prz[1])}`,
        color,
        'label_left'
      ),
      nudge: true,
      note: p.note,
      tooltip: p.tip
    })
    // the narrower zones of the perfect ratios, inside the fair one
    for (const z of p.perfect)
      out.boxes.push({
        left: C.index,
        top: z[1],
        right,
        bottom: z[0],
        extend: 'none',
        borderColor: alpha(perfectColor, 0.9),
        borderStyle: 'solid',
        borderWidth: 1,
        bgColor: alpha(perfectColor, 0.25),
        text: `★ Potential D endpoint of Perfect ${p.spec.name}`,
        textColor: perfectColor
      })
  })
  // the first reversal candle in any of the zones drawn
  if (reversalIn && same.length > 0) {
    const zone: [number, number] = [
      Math.min(...same.map((p) => p.prz[0])),
      Math.max(...same.map((p) => p.prz[1]))
    ]
    const r = firstReversal(reversalIn, C.index + 1, last, first.bullish, zone)
    if (r) out.labels.push(reversalMark(r, first.bullish, color, 'in the D zone'))
  }
}

function runAutoHarmonics(
  candles: Candle[],
  v: Values,
  ctx: NativeContext
): Drawn & { warnings: string[] } {
  const out: Drawn = { lines: [], labels: [], boxes: [], polygons: [] }
  const s = harmonicSetup(candles, v, ctx.log)
  const { opts, rules } = s
  const last = candles.length - 1
  const bull = str(v, 'Bullish', '#26a69a80')
  const bear = str(v, 'Bearish', '#ef535033')
  const perfectColor = str(v, 'Perfect', '#f5a40033')
  const fillShape = bool(v, 'Fill the triangles', true)
  const reversalOn = bool(v, 'Reversal candle', true)
  const showPast = bool(v, 'Past patterns', true)
  const showResults = bool(v, 'Results table', false)
  const found = showPast ? pastHarmonics(s) : []
  if (showPast) {
    const all = bool(v, 'Perfect only', false) ? found.filter((f) => f.m.tier === 'perfect') : found
    const keep = Math.max(1, Math.round(num(v, 'Past shown', 30)))
    const shown = all.slice(-keep)
    const targets = bool(v, 'Profit targets', true)
    const stop = bool(v, 'Stop-loss', true)
    const deepOn = bool(v, 'Deep 1.618 level', true)
    const order = new Map(s.swings.map((w, i) => [w.index, i]))
    shown.forEach(({ m, log }, i) => {
      const latest = i === shown.length - 1
      const trade =
        targets || stop ? harmonicTrade(candles, m, { log, dynamic: s.dynamic, rules }) : null
      // the levels of every trade still running, and of the latest pattern however it ended
      const levels = trade !== null && (!trade.done || latest)
      const deepAt = deepOn ? harmonicDeep(candles, m, log) : null
      // the deep level with the other levels, and after a stop until the price reaches it
      const deep =
        deepAt &&
        (trade === null ? latest : levels || (trade.stopped !== null && deepAt.hit === null))
          ? deepAt
          : null
      const perfect = opts.perfect[m.spec.id] ?? [m.spec.perfect]
      // the scales are always both checked here, whatever Ratio scale searches
      const note = scaleNote(
        completedScales(
          m.points.map((p) => p.price),
          m.spec,
          opts.tolerance,
          perfect
        )
      )
      const skipped = (order.get(m.points[4].index) ?? 0) - (order.get(m.points[0].index) ?? 0) - 4
      const D = m.points[4]
      // the confirmation candle: within the pivot length after D, near D (up to the first target), before a stop
      const reversal = reversalOn
        ? firstReversal(
            candles,
            D.index,
            Math.min(D.index + s.len, (trade?.stopped ?? Infinity) - 1),
            m.bullish,
            m.bullish
              ? [D.price, trade?.targets[0]?.price ?? Infinity]
              : [trade?.targets[0]?.price ?? -Infinity, D.price]
          )
        : null
      drawMatch(
        m,
        m.bullish ? bull : bear,
        {
          ratios: bool(v, 'Ratios on the legs', true),
          labelBg: bool(v, 'Label background', true),
          trade,
          leg: rules.from === 'C' ? 'CD' : 'AD',
          levels: { targets: levels && targets, stop: levels && stop },
          perfectColor,
          last,
          fill: fillShape,
          note,
          tip: matchTip(m, { perfect, log, note, trade, skipped }),
          deep,
          reversal
        },
        out
      )
    })
  }
  if (bool(v, 'Forming pattern + D zone', true)) {
    const { proj, early } = formingHarmonics(candles, s, num(v, 'C confirmation bars', 3))
    const key = (p: HarmonicProjection): string => `${p.spec.id}:${p.bullish}`
    const inScale = (log: boolean, p: HarmonicProjection): boolean =>
      (proj.get(log) ?? []).some((q) => key(q) === key(p))
    drawForming(
      // one zone set per pattern and direction: the first scale's (log with Both)
      formingList(s, proj).map((p) => ({
        ...p,
        note: scaleNote(scaleFit(inScale(true, p), inScale(false, p))),
        tip: projectionTip(p, opts.perfect[p.spec.id] ?? [p.spec.perfect], p.log)
      })),
      last,
      bull,
      bear,
      perfectColor,
      fillShape,
      early,
      reversalOn ? candles : null,
      out
    )
  }
  const position = (k: string, d: string): string => str(v, k, d).toLowerCase().replace(' ', '_')
  const tables: IndicatorTable[] = []
  const grade = str(v, 'Ratio table', 'Off')
  if (grade === 'Perfect' || grade === 'Fair')
    tables.push(
      ratioTable(opts.ids, grade, opts.perfect, position('Table position', 'Bottom right'), rules)
    )
  if (showResults) {
    // every D zone the price touched (failures included), up to the setting, whatever Past shown and Perfect only draw
    const r = harmonicBacktest(candles, v, ctx.log, s)
    tables.push(
      resultsTable(
        r.fair,
        r.perfect,
        rules,
        r.wanted,
        position('Results position', 'Top right'),
        perfectColor,
        r.entry,
        r.timing
      )
    )
  }
  if (tables.length > 0) out.tables = tables
  return { ...out, warnings: [] }
}

// ---------- Auto Gaps ----------

// A gap often lies in a fair value gap: its word sits right of the FVG one instead of on it
const GAP_TEXT_DX = 30

function runAutoGaps(candles: Candle[], v: Values): Drawn & { warnings: string[] } {
  const out: Drawn = { lines: [], labels: [], boxes: [] }
  const all = findGaps(candles, {
    fvg: bool(v, 'Fair value gaps', true),
    gaps: bool(v, 'Gaps between candles', true),
    realGap: str(v, 'Gap measured from', 'Previous wick') === 'Previous close' ? 'open' : 'wick',
    minPct: Math.max(0, num(v, 'Minimum size %', 0.1)),
    fill: str(v, 'Filled when', 'Fully filled') === 'Touched' ? 'touch' : 'full',
    fvgMinAtr: Math.max(0, num(v, 'FVG min. size (× ATR)', 0.3)),
    displacement: Math.max(0, num(v, 'Displacement (× ATR)', 0.8))
  })
  const open = bool(v, 'Show filled zones', false) ? all : all.filter((g) => g.filledAt === null)
  // the latest of each kind and direction: the many FVGs no longer push the gaps out
  const cap = (kind: 'fvg' | 'gap'): number =>
    Math.max(1, Math.round(num(v, kind === 'fvg' ? 'FVGs shown' : 'Gaps shown', 15)))
  const shown = (['fvg', 'gap'] as const).flatMap((kind) =>
    [true, false].flatMap((bullish) =>
      open.filter((g) => g.kind === kind && g.bullish === bullish).slice(-cap(kind))
    )
  )
  const labels = bool(v, 'Labels in the zones', true)
  const shrink = bool(v, 'Shrink when partly filled', true)
  for (const g of shown) {
    // an open zone keeps only the part the price has not reached yet
    const partial = shrink && g.filledAt === null
    const color =
      g.kind === 'fvg'
        ? str(v, g.bullish ? 'Bullish FVG' : 'Bearish FVG', g.bullish ? '#26a69a66' : '#ef535066')
        : str(v, g.bullish ? 'Gap up' : 'Gap down', g.bullish ? '#2962ff66' : '#ff98004d')
    out.boxes.push({
      left: g.start,
      top: partial && g.bullish ? g.reached : g.top,
      right: g.filledAt, // null: runs to the right edge until filled
      bottom: partial && !g.bullish ? g.reached : g.bottom,
      extend: 'none',
      borderColor: alpha(color, g.filledAt === null ? 0.7 : 0.35),
      borderStyle: g.filledAt === null ? 'solid' : 'dotted',
      borderWidth: 1,
      bgColor: alpha(color, g.filledAt === null ? 0.15 : 0.06),
      text: labels ? (g.kind === 'fvg' ? 'FVG' : 'Gap') : '',
      textDx: g.kind === 'gap' ? GAP_TEXT_DX : 0,
      textColor: alpha(color, 0.9)
    })
  }
  return { ...out, warnings: [] }
}

// ---------- Entry ----------

const RUNNERS: Record<
  Exclude<NonNullable<ScriptDef['native']>, 'vrvp'>,
  (
    candles: Candle[],
    v: Values,
    ctx: NativeContext
  ) => Drawn & { warnings: string[]; overlay?: boolean; plots?: IndicatorPlot[] }
> = {
  autoFib: runAutoFib,
  autoHarmonics: runAutoHarmonics,
  autoGaps: runAutoGaps,
  autoDivergences: runDivergences,
  quoteVolume: runQuoteVolume,
  ...(Object.fromEntries(
    CHART_NATIVES.map((k) => [
      k,
      (candles: Candle[], v: Values, ctx: NativeContext) => runChartPatterns(k, candles, v, ctx.log)
    ])
  ) as Record<
    ChartNative,
    (candles: Candle[], v: Values, ctx: NativeContext) => Drawn & { warnings: string[] }
  >)
}

export function runNative(
  def: ScriptDef,
  candles: Candle[],
  overrides: Values,
  ctx: NativeContext
): IndicatorRunResponse {
  const empty = { fills: [], backgrounds: [], shapes: [], labels: [], lines: [], boxes: [] }
  if (!def.native || def.native === 'vrvp' || candles.length === 0)
    return { ok: true, overlay: true, plots: [], warnings: [], ...empty }
  try {
    const r = RUNNERS[def.native](candles, inputValues(def.code, overrides), ctx)
    return { ok: true, overlay: true, plots: [], ...empty, ...r }
  } catch (e) {
    return { ok: false, error: String(e) }
  }
}
