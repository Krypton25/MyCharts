import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  Logical,
  SeriesAttachedParameter,
  SeriesType,
  Time
} from 'lightweight-charts'
import { t, type TextKey } from '../i18n'
import { indexAtOrBefore } from '../../../shared/barAxis'
import type { Candle } from '../../../shared/types'
import type { TradeExit } from '../../../shared/patternsBacktest'
import type { ChartTrade } from './patternTrades'
import { formatPrice, formatTime } from './format'
import { drawTooltip } from './PinePrimitive'

// Marks of the Patterns backtest trades, placed like the paper trading ones (PaperMarksPrimitive): an arrow at the bar
// of the entry, under a buy and over a sell, and a square on the other side of the bar where the trade ended, in the
// colour of its result, with the result in R when there is room. The trades of one bar and side share a mark (×3).
// Hover: every trade of the mark in a tooltip, and a line to the other end of each.

type DrawTarget = Parameters<IPrimitivePaneRenderer['draw']>[0]
type Ctx = CanvasRenderingContext2D

interface PlacedTrade {
  trade: ChartTrade
  from: number | null // bar of the entry; null: before the bars loaded
  to: number | null // bar of the exit; null: still open at the last bar shown
}
interface Mark {
  bar: number
  exit: boolean
  below: boolean // side of the bar
  list: PlacedTrade[]
  r: number // sum of the results (exits)
}
export interface TradeColors {
  up: string
  down: string
}

const DAY_SEC = 86400
const FLAT = '#868993'
const REACH = 9 // px around a mark that shows its tooltip
const TIP_TRADES = 8 // trades listed in a tooltip, the others are counted
// Mouse over each chart. Outside the primitive: a new one replaces it at each new set of bars (live, replay), and the
// tooltip stays.
const mice = new WeakMap<HTMLElement, { x: number; y: number }>()
const SMALL_BARS = 2.5 // bar spacing (px) under which the marks shrink

// Bar at or before a time; null outside the bars shown (older than the ones loaded, or later than the last one: the
// future of a replay)
function barAt(bars: Candle[], time: number): number | null {
  return bars.length === 0 || time < bars[0].time || time > bars[bars.length - 1].time
    ? null
    : indexAtOrBefore(bars, time)
}

// The marks of the trades known at the last bar shown, by bar. A trade that ends later is still open there.
function marksOf(bars: Candle[], trades: ChartTrade[]): Mark[] {
  const marks = new Map<string, Mark>()
  const add = (bar: number, exit: boolean, below: boolean, p: PlacedTrade): void => {
    const key = `${bar}|${exit}|${below}`
    const mark = marks.get(key) ?? { bar, exit, below, list: [], r: 0 }
    mark.list.push(p)
    if (exit) mark.r += p.trade.r ?? 0
    marks.set(key, mark)
  }
  for (const trade of trades) {
    const p: PlacedTrade = {
      trade,
      from: barAt(bars, trade.entryTime),
      to: trade.exitTime === null ? null : barAt(bars, trade.exitTime)
    }
    if (p.from !== null) add(p.from, false, trade.up, p)
    if (p.to !== null) add(p.to, true, !trade.up, p)
  }
  return [...marks.values()].sort((a, b) => a.bar - b.bar)
}

const signed = (x: number, digits: number): string => (x > 0 ? '+' : '') + x.toFixed(digits)

// "+1.20R (+3.4%)": the result in R and in % of the entry price
function resultText({ r, entry, stop }: ChartTrade): string {
  if (r === null) return t('hbMarkOpen')
  return `${signed(r, 2)}R (${signed(((r * Math.abs(entry - stop)) / entry) * 100, 2)}%)`
}
const HOW: Record<TradeExit, TextKey> = {
  stop: 'hbMarkStopHit',
  entry: 'hbMarkStopEntry',
  target: 'hbMarkTarget',
  time: 'hbMarkTime'
}

function tooltipOf(mark: Mark, bars: Candle[]): string {
  const lastTime = bars[bars.length - 1].time
  const intraday = bars.length > 1 && lastTime - bars[bars.length - 2].time < DAY_SEC
  const nameOf = ({ trade }: PlacedTrade): string =>
    `${t(trade.up ? 'hbMarkLong' : 'hbMarkShort')} · ${trade.name}`
  const outcome = ({ trade, to }: PlacedTrade): string =>
    to === null ? t('hbMarkOpen') : resultText(trade)
  if (mark.list.length > 1) {
    const more = mark.list.length - TIP_TRADES
    return [
      ...mark.list.slice(0, TIP_TRADES).map((p) => `${nameOf(p)} · ${outcome(p)}`),
      ...(more > 0 ? [t('hbMarkMore').replace('{n}', String(more))] : [])
    ].join('\n')
  }
  const p = mark.list[0]
  const { entry, entryTime, stop, exit, exitTime, how, hits } = p.trade
  const reached = hits.filter((h) => h.time <= lastTime).map((h) => `T${h.n}`)
  return [
    nameOf(p),
    `${t('hbMarkEntry')} ${formatPrice(entry)} · ${formatTime(entryTime, intraday)}`,
    p.to !== null && exit !== null && exitTime !== null && how !== null
      ? `${t('hbMarkExit')} ${formatPrice(exit)} (${t(HOW[how])}) · ${formatTime(exitTime, intraday)}`
      : `${t('hbMarkStop')} ${formatPrice(stop)}`,
    ...(reached.length > 0 ? [`${t('hbMarkReached')} ${reached.join(', ')}`] : []),
    outcome(p)
  ].join('\n')
}

export class PatternTradesPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null
  private series: ISeriesApi<SeriesType> | null = null
  private requestUpdate: (() => void) | null = null
  private readonly marks: Mark[]
  private painted: { mark: Mark; x: number; y: number }[] = []
  private root: HTMLElement | null = null
  private hovered: Mark | null = null
  private readonly views: IPrimitivePaneView[]

  constructor(
    private readonly bars: Candle[],
    trades: ChartTrade[],
    private readonly colors: TradeColors
  ) {
    this.marks = marksOf(bars, trades)
    const marks: IPrimitivePaneRenderer = { draw: (target) => this.paint(target) }
    const hover: IPrimitivePaneRenderer = { draw: (target) => this.paintHover(target) }
    this.views = [
      { renderer: () => marks, zOrder: () => 'normal' },
      { renderer: () => hover, zOrder: () => 'top' }
    ]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart
    this.series = param.series
    this.requestUpdate = param.requestUpdate
    this.root = param.chart.chartElement()
    this.root.addEventListener('pointermove', this.onMove)
    this.root.addEventListener('pointerleave', this.onLeave)
  }

  detached(): void {
    this.root?.removeEventListener('pointermove', this.onMove)
    this.root?.removeEventListener('pointerleave', this.onLeave)
    this.root = null
    this.chart = null
    this.series = null
    this.requestUpdate = null
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views
  }

  // Read from the page, not from the crosshair: the magnet moves the crosshair to the prices of the bar, away from the
  // mark under the mouse. The price pane is the first one: it starts at the top left of the chart.
  private readonly onMove = (e: PointerEvent): void => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
    mice.set(e.currentTarget as HTMLElement, { x: e.clientX - box.left, y: e.clientY - box.top })
    this.refresh()
  }

  private readonly onLeave = (e: PointerEvent): void => {
    mice.delete(e.currentTarget as HTMLElement)
    this.refresh()
  }

  private refresh(): void {
    const before = this.hovered
    this.findHovered()
    if (before !== null || this.hovered !== null) this.requestUpdate?.()
  }

  // The mark nearest to the mouse, within reach
  private findHovered(): void {
    const m = this.root ? mice.get(this.root) : undefined
    const start = { mark: null as Mark | null, d: REACH }
    this.hovered = m
      ? this.painted
          .map((a) => ({ mark: a.mark, d: Math.max(Math.abs(a.x - m.x), Math.abs(a.y - m.y)) }))
          .reduce((a, b) => (b.d < a.d ? b : a), start).mark
      : null
  }

  // Where a mark points: just off the bar, the exits beyond an entry of the same bar and side
  private place(
    bar: number,
    below: boolean,
    exit: boolean,
    size: number
  ): { x: number; y: number } | null {
    const x = this.chart?.timeScale().logicalToCoordinate(bar as Logical)
    const edge = this.series?.priceToCoordinate(below ? this.bars[bar].low : this.bars[bar].high)
    if (x == null || edge == null) return null
    const off = 4 + size + (exit ? size * 2 + 4 : 0)
    return { x, y: below ? edge + off : edge - off }
  }

  private size(): number {
    return (this.chart?.timeScale().options().barSpacing ?? 6) < SMALL_BARS ? 2.5 : 4.5
  }

  private colorOf(mark: Mark): string {
    if (!mark.exit) return mark.below ? this.colors.up : this.colors.down
    return mark.r > 0 ? this.colors.up : mark.r < 0 ? this.colors.down : FLAT
  }

  private paint(target: DrawTarget): void {
    this.painted = []
    const range = this.chart?.timeScale().getVisibleLogicalRange()
    if (!range) return
    const size = this.size()
    this.painted = this.marks
      .filter((m) => m.bar >= range.from - 2 && m.bar <= range.to + 2)
      .flatMap((mark) => {
        const at = this.place(mark.bar, mark.below, mark.exit, size)
        return at ? [{ mark, ...at }] : []
      })
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      this.painted = this.painted.filter((a) => a.y > -size && a.y < mediaSize.height + size)
      this.findHovered()
      ctx.save()
      ctx.font = '10px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const busy = { above: -Infinity, below: -Infinity } // right end of the last label of each side
      for (const { mark, x, y } of this.painted) {
        ctx.fillStyle = this.colorOf(mark)
        if (mark.exit) ctx.fillRect(x - size + 0.5, y - size + 0.5, size * 2 - 1, size * 2 - 1)
        else this.arrow(ctx, x, y, size, mark.below)
        const n = mark.list.length > 1 ? `×${mark.list.length}` : ''
        const text = mark.exit ? `${signed(mark.r, 1)}R${n ? ` ${n}` : ''}` : n
        if (text === '' || size < 4) continue
        const half = ctx.measureText(text).width / 2
        const side = mark.below ? 'below' : 'above'
        if (x - half < busy[side] + 4) continue
        busy[side] = x + half
        ctx.fillText(text, x, mark.below ? y + size + 7 : y - size - 7)
      }
      ctx.restore()
    })
  }

  private arrow(ctx: Ctx, x: number, y: number, size: number, up: boolean): void {
    const tip = up ? y - size : y + size
    const base = up ? y + size : y - size
    ctx.beginPath()
    ctx.moveTo(x, tip)
    ctx.lineTo(x - size, base)
    ctx.lineTo(x + size, base)
    ctx.closePath()
    ctx.fill()
  }

  private paintHover(target: DrawTarget): void {
    const mark = this.hovered
    const mouse = this.root ? mice.get(this.root) : undefined
    if (!mark || !mouse || this.bars.length === 0) return
    const size = this.size()
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize: { width, height } }) => {
      ctx.save()
      ctx.lineWidth = 1.5
      ctx.setLineDash([4, 3])
      for (const { trade, from, to } of mark.list) {
        if (from === null || to === null) continue
        const a = this.place(from, trade.up, false, size)
        const b = this.place(to, !trade.up, true, size)
        if (!a || !b) continue
        const r = trade.r ?? 0
        ctx.strokeStyle = r > 0 ? this.colors.up : r < 0 ? this.colors.down : FLAT
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
      ctx.setLineDash([])
      const tip = tooltipOf(mark, this.bars)
      drawTooltip(ctx, tip, mouse, width, height)
      ctx.restore()
    })
  }
}

// Draws the trades on the price series of a chart; the function given back removes them
export function attachPatternTrades(
  series: ISeriesApi<SeriesType> | null,
  bars: Candle[],
  trades: ChartTrade[],
  colors: TradeColors
): (() => void) | undefined {
  if (!series || bars.length === 0 || trades.length === 0) return undefined
  const prim = new PatternTradesPrimitive(bars, trades, colors)
  series.attachPrimitive(prim)
  return () => {
    try {
      series.detachPrimitive(prim)
    } catch {
      /* the series is already gone */
    }
  }
}
