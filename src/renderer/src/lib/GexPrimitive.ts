import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  SeriesType,
  Time
} from 'lightweight-charts'
import type { GexProfile, GexStyle } from '../../../shared/gex'

// Net GEX heatmap over the price pane: one horizontal band per strike, green where the net gamma is positive and red
// where it is negative, stronger with its size; a bar per strike on the right edge; the call wall, put wall and zero
// gamma lines. `scale` moves the strikes when the options are those of another symbol (futures → index basis).
export interface GexDraw {
  profile: GexProfile
  scale: number
  style: GexStyle
  labels: { callWall: string; putWall: string; flip: string }
}

const POS = '38, 166, 154'
const NEG = '239, 83, 80'
const BAR_MAX_PX = 110 // longest bar of the right edge

const fmtPrice = (v: number): string =>
  v.toLocaleString('en-US', { maximumFractionDigits: v >= 1000 ? 0 : 2 })

export class GexPrimitive implements ISeriesPrimitive<Time> {
  private series: ISeriesApi<SeriesType> | null = null
  private requestUpdate: (() => void) | null = null
  private data: GexDraw | null = null
  private readonly views: IPrimitivePaneView[]

  constructor() {
    const back: IPrimitivePaneRenderer = {
      draw: () => undefined,
      drawBackground: (t) => this.paintBands(t)
    }
    const front: IPrimitivePaneRenderer = { draw: (t) => this.paintLines(t) }
    this.views = [
      { renderer: () => back, zOrder: () => 'bottom' },
      { renderer: () => front, zOrder: () => 'top' }
    ]
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.series = param.series
    this.requestUpdate = param.requestUpdate
  }

  detached(): void {
    this.series = null
    this.requestUpdate = null
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views
  }

  setData(data: GexDraw | null): void {
    this.data = data
    this.requestUpdate?.()
  }

  // Each strike covers half the gap to its neighbours: [top, bottom] in pixels (y grows downwards)
  private bands(): { y1: number; y2: number; net: number }[] {
    const series = this.series
    const data = this.data
    if (!series || !data) return []
    const ys = data.profile.levels.map((l) => series.priceToCoordinate(l.strike * data.scale))
    return data.profile.levels.flatMap((l, i) => {
      const y = ys[i]
      if (y === null) return []
      const above = i + 1 < ys.length ? ys[i + 1] : null
      const below = i > 0 ? ys[i - 1] : null
      const halfUp = above === null ? (below === null ? 4 : (below - y) / 2) : (y - above) / 2
      const halfDown = below === null ? halfUp : (below - y) / 2
      return [{ y1: y - Math.max(0.5, halfUp), y2: y + Math.max(0.5, halfDown), net: l.net }]
    })
  }

  private paintBands(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const bands = this.bands()
    if (bands.length === 0) return
    const max = bands.reduce((m, b) => Math.max(m, Math.abs(b.net)), 0) || 1
    const { sensitivity, opacity } = this.data?.style ?? { sensitivity: 5, opacity: 100 }
    const power = 2.5 / sensitivity // 5 -> square root: the small strikes stay visible; 1 -> only the walls
    const strength = opacity / 100
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      ctx.save()
      for (const b of bands) {
        if (b.y2 < 0 || b.y1 > mediaSize.height) continue
        const share = Math.pow(Math.abs(b.net) / max, power)
        const a = Math.min(0.9, (0.03 + 0.3 * share) * strength)
        ctx.fillStyle = `rgba(${b.net >= 0 ? POS : NEG}, ${a.toFixed(3)})`
        ctx.fillRect(0, b.y1, mediaSize.width, b.y2 - b.y1)
        // bar on the right edge, linear in size so the walls stand out
        const w = (BAR_MAX_PX * Math.abs(b.net)) / max
        ctx.fillStyle = `rgba(${b.net >= 0 ? POS : NEG}, ${Math.min(1, 0.7 * strength).toFixed(3)})`
        const h = Math.max(1, (b.y2 - b.y1) * 0.7)
        ctx.fillRect(mediaSize.width - w, (b.y1 + b.y2) / 2 - h / 2, w, h)
      }
      ctx.restore()
    })
  }

  private paintLines(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const series = this.series
    const data = this.data
    if (!series || !data) return
    const { profile, scale, labels } = data
    const lines: { price: number | undefined; color: string; text: string; dash: number[] }[] = [
      { price: profile.callWall, color: `rgb(${POS})`, text: labels.callWall, dash: [] },
      { price: profile.putWall, color: `rgb(${NEG})`, text: labels.putWall, dash: [] },
      { price: profile.flip, color: '#e0b000', text: labels.flip, dash: [6, 4] }
    ]
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      ctx.save()
      ctx.font = '11px sans-serif'
      ctx.textBaseline = 'bottom'
      ctx.lineWidth = 1
      const taken: number[] = [] // label baselines already used: two levels on one strike stack their labels
      for (const l of lines) {
        if (l.price === undefined) continue
        const price = l.price * scale
        const y = series.priceToCoordinate(price)
        if (y === null || y < 0 || y > mediaSize.height) continue
        ctx.strokeStyle = l.color
        ctx.setLineDash(l.dash)
        ctx.beginPath()
        ctx.moveTo(0, Math.round(y) + 0.5)
        ctx.lineTo(mediaSize.width, Math.round(y) + 0.5)
        ctx.stroke()
        ctx.fillStyle = l.color
        const base = taken.reduce((b, u) => (Math.abs(u - b) < 12 ? u - 12 : b), y - 2)
        taken.push(base)
        ctx.fillText(`${l.text} ${fmtPrice(price)}`, 6, base)
      }
      ctx.restore()
    })
  }
}
