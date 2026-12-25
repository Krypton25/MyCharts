import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time
} from 'lightweight-charts'

export interface BandPoint {
  time: Time
  low: number
  high: number
}

// Fills the space between two curves (mean ± 1σ) under the lines of the series it is attached to
export class BandPrimitive implements ISeriesPrimitive<Time> {
  private host: SeriesAttachedParameter<Time> | null = null
  private readonly views: IPrimitivePaneView[]

  constructor(
    private readonly points: BandPoint[],
    private readonly color: string
  ) {
    const renderer: IPrimitivePaneRenderer = { draw: (t) => this.paint(t) }
    this.views = [{ renderer: () => renderer, zOrder: () => 'bottom' }]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.host = param
  }

  detached(): void {
    this.host = null
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views
  }

  private paint(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    if (!this.host || this.points.length < 2) return
    const { chart, series } = this.host
    const ts = chart.timeScale()
    const xy = this.points.flatMap((p) => {
      const x = ts.timeToCoordinate(p.time)
      const [lo, hi] = [series.priceToCoordinate(p.low), series.priceToCoordinate(p.high)]
      return x === null || lo === null || hi === null ? [] : [{ x, lo, hi }]
    })
    if (xy.length < 2) return
    target.useMediaCoordinateSpace(({ context: ctx }) => {
      ctx.save()
      ctx.fillStyle = this.color
      ctx.beginPath()
      xy.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.hi) : ctx.lineTo(p.x, p.hi)))
      xy.toReversed().forEach((p) => ctx.lineTo(p.x, p.lo))
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    })
  }
}
