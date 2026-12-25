import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  SeriesType,
  Time
} from 'lightweight-charts'

// Buy / sell marks of paper trading: an arrow under the low (buy) or over the high (sell) of the bar, with the label on
// two lines (the lightweight-charts markers only know one): "B 1000$" then "@52,561.01".
export interface PaperMarkItem {
  time: number // time of the bar the order belongs to (seconds)
  low: number
  high: number
  side: 'buy' | 'sell'
  lines: string[]
}

export class PaperMarksPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null
  private series: ISeriesApi<SeriesType> | null = null
  private requestUpdate: (() => void) | null = null
  private items: PaperMarkItem[] = []
  private up = '#26a69a'
  private down = '#ef5350'
  private readonly views: IPrimitivePaneView[]

  constructor() {
    const renderer: IPrimitivePaneRenderer = { draw: (t) => this.paint(t) }
    this.views = [{ renderer: () => renderer, zOrder: () => 'top' }]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart
    this.series = param.series
    this.requestUpdate = param.requestUpdate
  }

  detached(): void {
    this.chart = null
    this.series = null
    this.requestUpdate = null
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views
  }

  setItems(items: PaperMarkItem[], colors: { up: string; down: string }): void {
    this.items = items
    this.up = colors.up
    this.down = colors.down
    this.requestUpdate?.()
  }

  private paint(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const chart = this.chart
    const series = this.series
    if (!chart || !series || this.items.length === 0) return
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const ts = chart.timeScale()
      const ARROW = 9
      const LINE = 12
      ctx.save()
      ctx.font = '11px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      // Several orders on the same bar and side are stacked: each one starts where the previous one ends
      const used = new Map<string, number>()
      for (const it of this.items) {
        const x = ts.timeToCoordinate(it.time as Time)
        if (x === null || x < -60 || x > mediaSize.width + 60) continue
        const buy = it.side === 'buy'
        const yEdge = series.priceToCoordinate(buy ? it.low : it.high)
        if (yEdge === null) continue
        const color = buy ? this.up : this.down
        const key = `${it.time}|${it.side}`
        const shift = used.get(key) ?? 0
        used.set(key, shift + ARROW + 6 + it.lines.length * LINE + 4)
        const tip = buy ? yEdge + 4 + shift : yEdge - 4 - shift // the arrow points at the bar (or at the stack)
        const base = buy ? tip + ARROW : tip - ARROW
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.moveTo(x, tip)
        ctx.lineTo(x - 5, base)
        ctx.lineTo(x + 5, base)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = color
        it.lines.forEach((line, i) => {
          // buy: lines go down from the arrow; sell: they go up from it (first line stays on top)
          const y = buy ? base + 8 + i * LINE : base - 8 - (it.lines.length - 1 - i) * LINE
          ctx.fillText(line, x, y)
        })
      }
      ctx.restore()
    })
  }
}
