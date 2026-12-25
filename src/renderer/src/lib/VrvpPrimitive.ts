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
import type { Candle } from '../../../shared/types'

// Visible Range Volume Profile: volume by price of the candles on screen, drawn as horizontal bars at one side of the pane.
export interface VrvpOptions {
  rows: number
  valueAreaPct: number // 0..100
  widthPct: number // of the pane width
  right: boolean // bars grow from the right edge (otherwise from the left)
  upColor: string
  downColor: string
  vaUpColor: string
  vaDownColor: string
  pocColor: string
  opacity: number // 0..1, applied over the colours (the bars stay readable over the candles)
}

export const VRVP_DEFAULTS: VrvpOptions = {
  rows: 100,
  valueAreaPct: 30,
  widthPct: 10,
  right: false,
  upColor: 'rgba(41,98,255,0.35)',
  downColor: 'rgba(251,140,0,0.35)',
  vaUpColor: 'rgba(41,98,255,0.70)',
  vaDownColor: 'rgba(251,140,0,0.70)',
  pocColor: '#f23645',
  opacity: 0.6
}

export interface VrvpResult {
  low: number
  step: number
  up: number[]
  down: number[]
  poc: number // row index
  vaFrom: number
  vaTo: number
}

// Pure computation (tested without the chart): rows of equal height between the lowest low and the highest high
export function computeVrvp(
  candles: Candle[],
  from: number,
  to: number,
  rows: number,
  vaPct: number
): VrvpResult | null {
  const i0 = Math.max(0, Math.ceil(from))
  const i1 = Math.min(candles.length - 1, Math.floor(to))
  if (i1 < i0 || rows < 2) return null
  let lo = Infinity
  let hi = -Infinity
  for (let i = i0; i <= i1; i++) {
    lo = Math.min(lo, candles[i].low)
    hi = Math.max(hi, candles[i].high)
  }
  if (!(hi > lo)) return null
  const step = (hi - lo) / rows
  const up = new Array<number>(rows).fill(0)
  const down = new Array<number>(rows).fill(0)
  for (let i = i0; i <= i1; i++) {
    const c = candles[i]
    const h = c.high - c.low
    const vol = c.volume
    if (!(vol > 0)) continue
    const target = c.close >= c.open ? up : down
    if (h <= 0) {
      const r = Math.min(rows - 1, Math.max(0, Math.floor((c.low - lo) / step)))
      target[r] += vol
      continue
    }
    const r0 = Math.max(0, Math.floor((c.low - lo) / step))
    const r1 = Math.min(rows - 1, Math.floor((c.high - lo) / step))
    for (let r = r0; r <= r1; r++) {
      const overlap = Math.min(lo + (r + 1) * step, c.high) - Math.max(lo + r * step, c.low)
      if (overlap > 0) target[r] += vol * (overlap / h)
    }
  }
  const total = up.map((u, r) => u + down[r])
  let poc = 0
  for (let r = 1; r < rows; r++) if (total[r] > total[poc]) poc = r
  const sum = total.reduce((a, b) => a + b, 0)
  let vaFrom = poc
  let vaTo = poc
  let acc = total[poc]
  while (acc < (sum * vaPct) / 100 && (vaFrom > 0 || vaTo < rows - 1)) {
    const below = vaFrom > 0 ? total[vaFrom - 1] : -1
    const above = vaTo < rows - 1 ? total[vaTo + 1] : -1
    if (above >= below) acc += total[++vaTo]
    else acc += total[--vaFrom]
  }
  return { low: lo, step, up, down, poc, vaFrom, vaTo }
}

export class VrvpPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null
  private series: ISeriesApi<SeriesType> | null = null
  private requestUpdate: (() => void) | null = null
  private candles: Candle[] = []
  private opt: VrvpOptions = VRVP_DEFAULTS
  private cacheKey = ''
  private cache: VrvpResult | null = null
  private readonly views: IPrimitivePaneView[]
  muted = false // draws nothing (see PinePrimitive)

  constructor() {
    const renderer: IPrimitivePaneRenderer = { draw: (t) => this.paint(t) }
    this.views = [{ renderer: () => (this.muted ? null : renderer), zOrder: () => 'bottom' }]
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

  setData(candles: Candle[], opt: VrvpOptions): void {
    this.candles = candles
    this.opt = opt
    this.cacheKey = ''
    this.requestUpdate?.()
  }

  private paint(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const chart = this.chart
    const series = this.series
    if (!chart || !series) return
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const range = chart.timeScale().getVisibleLogicalRange()
      if (!range) return
      const { rows, valueAreaPct } = this.opt
      const last = this.candles[this.candles.length - 1]
      const key = `${Math.ceil(range.from)}:${Math.floor(range.to)}:${rows}:${valueAreaPct}:${this.candles.length}:${last?.volume}:${last?.close}`
      if (key !== this.cacheKey) {
        this.cacheKey = key
        this.cache = computeVrvp(this.candles, range.from, range.to, rows, valueAreaPct)
      }
      const res = this.cache
      if (!res) return
      const maxTotal = Math.max(...res.up.map((u, r) => u + res.down[r]))
      if (!(maxTotal > 0)) return
      const maxW = (mediaSize.width * this.opt.widthPct) / 100
      ctx.save()
      ctx.globalAlpha = this.opt.opacity ?? 1
      for (let r = 0; r < rows; r++) {
        const yTop = series.priceToCoordinate(res.low + (r + 1) * res.step)
        const yBot = series.priceToCoordinate(res.low + r * res.step)
        if (yTop === null || yBot === null) continue
        const inVa = r >= res.vaFrom && r <= res.vaTo
        const upW = (res.up[r] / maxTotal) * maxW
        const downW = (res.down[r] / maxTotal) * maxW
        const h = Math.max(1, Math.abs(yBot - yTop) - 1)
        const y = Math.min(yTop, yBot)
        const edge = this.opt.right ? mediaSize.width : 0
        ctx.fillStyle = inVa ? this.opt.vaUpColor : this.opt.upColor
        ctx.fillRect(this.opt.right ? edge - upW : edge, y, upW, h)
        ctx.fillStyle = inVa ? this.opt.vaDownColor : this.opt.downColor
        ctx.fillRect(this.opt.right ? edge - upW - downW : edge + upW, y, downW, h)
      }
      const pocY = series.priceToCoordinate(res.low + (res.poc + 0.5) * res.step)
      if (pocY !== null) {
        ctx.strokeStyle = this.opt.pocColor
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(0, pocY)
        ctx.lineTo(mediaSize.width, pocY)
        ctx.stroke()
      }
      ctx.restore()
    })
  }
}
