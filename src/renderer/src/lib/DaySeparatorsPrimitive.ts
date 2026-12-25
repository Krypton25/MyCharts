import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time
} from 'lightweight-charts'
import type { Candle } from '../../../shared/types'

const MIN_GAP = 24 // zoomed out so far that the days are closer than this (px): no lines

// Vertical dashed line at the first bar of each day (Settings > Appearance), under the candles. A day is a daily candle
// of this market (tradingDayOf), whatever the time zone of the axis. Reads the bars on
// screen at each paint: a day that starts while the chart is Live gets its line at once.
export class DaySeparatorsPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null
  private readonly views: IPrimitivePaneView[]

  constructor(
    private readonly candles: { readonly current: Candle[] },
    private readonly dayOf: (timeSec: number) => number,
    private readonly color: string
  ) {
    const renderer: IPrimitivePaneRenderer = {
      draw: () => undefined,
      drawBackground: (t) => this.paint(t)
    }
    this.views = [{ renderer: () => renderer, zOrder: () => 'bottom' }]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart
    param.requestUpdate()
  }

  detached(): void {
    this.chart = null
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views
  }

  private paint(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const ts = this.chart?.timeScale()
    const range = ts?.getVisibleRange()
    if (!ts || !range) return
    const bars = this.candles.current
    // first bar on screen
    let lo = 0
    let hi = bars.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (bars[mid].time < (range.from as number)) lo = mid + 1
      else hi = mid
    }
    const last = range.to as number
    const width = ts.width()
    // more days than can be told apart: nothing to read, and nothing to compute
    if ((last - (range.from as number)) / 86_400 > (width / MIN_GAP) * 1.5) return
    const half = ts.options().barSpacing / 2
    const xs: number[] = []
    for (let i = Math.max(1, lo); i < bars.length && bars[i].time <= last; i++) {
      if (this.dayOf(bars[i].time) === this.dayOf(bars[i - 1].time)) continue
      const x = ts.timeToCoordinate(bars[i].time as Time)
      if (x !== null) xs.push(x - half)
    }
    if (xs.length > width / MIN_GAP) return
    target.useBitmapCoordinateSpace(({ context: ctx, bitmapSize, horizontalPixelRatio: r }) => {
      ctx.save()
      ctx.strokeStyle = this.color
      ctx.globalAlpha = 0.4
      ctx.lineWidth = Math.max(1, Math.floor(r))
      ctx.setLineDash([4 * r, 4 * r])
      ctx.beginPath()
      for (const x of xs) {
        const px = Math.round(x * r) + 0.5
        ctx.moveTo(px, 0)
        ctx.lineTo(px, bitmapSize.height)
      }
      ctx.stroke()
      ctx.restore()
    })
  }
}
