import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time
} from 'lightweight-charts'

// Background bands behind the bars outside the regular session (pre-market, after-hours, overnight), drawn under
// the candles over the whole height of the price pane. `ranges` are [first bar time, last bar time] in seconds.
export class SessionShadePrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null
  private requestUpdate: (() => void) | null = null
  private ranges: [number, number][] = []
  private color = 'rgba(41, 98, 255, 0.08)'
  private readonly views: IPrimitivePaneView[]

  constructor() {
    const renderer: IPrimitivePaneRenderer = {
      draw: () => undefined,
      drawBackground: (t) => this.paint(t)
    }
    this.views = [{ renderer: () => renderer, zOrder: () => 'bottom' }]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart
    this.requestUpdate = param.requestUpdate
  }

  detached(): void {
    this.chart = null
    this.requestUpdate = null
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views
  }

  setRanges(ranges: [number, number][], color?: string): void {
    this.ranges = ranges
    if (color) this.color = color
    this.requestUpdate?.()
  }

  private paint(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const chart = this.chart
    if (!chart || this.ranges.length === 0) return
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const ts = chart.timeScale()
      const half = Math.max(0.5, ts.options().barSpacing / 2)
      ctx.save()
      ctx.fillStyle = this.color
      for (const [from, to] of this.ranges) {
        const x1 = ts.timeToCoordinate(from as Time)
        const x2 = ts.timeToCoordinate(to as Time)
        if (x1 === null && x2 === null) continue // off screen (or not a bar of this chart)
        const left = (x1 ?? 0) - half
        const right = (x2 ?? mediaSize.width) + half
        if (right < 0 || left > mediaSize.width) continue
        ctx.fillRect(Math.floor(left), 0, Math.ceil(right - left), mediaSize.height)
      }
      ctx.restore()
    })
  }
}
