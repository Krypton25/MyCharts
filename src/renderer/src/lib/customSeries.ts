import {
  customSeriesDefaultOptions,
  type CustomData,
  type CustomSeriesOptions,
  type CustomSeriesPricePlotValues,
  type CustomSeriesWhitespaceData,
  type ICustomSeriesPaneRenderer,
  type ICustomSeriesPaneView,
  type PaneRendererCustomData,
  type PriceToCoordinateConverter,
  type Time
} from 'lightweight-charts'
import { MARKET_COLORS } from './chartTheme'
import type { HlcPoint, PfPoint, VolCandlePoint } from './chartTypes'

// Custom series of the chart types Lightweight Charts has no series for:
// volume candles (width follows the volume), HLC area, point & figure.

type CanvasTarget = Parameters<ICustomSeriesPaneRenderer['draw']>[0]
type View<D extends CustomData<Time>> = PaneRendererCustomData<Time, D>

abstract class BaseView<D extends CustomData<Time>>
  implements ICustomSeriesPaneView<Time, D, CustomSeriesOptions>, ICustomSeriesPaneRenderer
{
  protected data: View<D> | null = null
  renderer(): ICustomSeriesPaneRenderer {
    return this
  }
  update(data: View<D>): void {
    this.data = data
  }
  defaultOptions(): CustomSeriesOptions {
    return { ...customSeriesDefaultOptions }
  }
  abstract priceValueBuilder(plotRow: D): CustomSeriesPricePlotValues
  abstract isWhitespace(
    data: D | CustomSeriesWhitespaceData<Time>
  ): data is CustomSeriesWhitespaceData<Time>
  protected abstract paint(
    ctx: CanvasRenderingContext2D,
    hr: number,
    vr: number,
    conv: PriceToCoordinateConverter,
    data: View<D>
  ): void
  draw(target: CanvasTarget, conv: PriceToCoordinateConverter): void {
    const data = this.data
    if (!data || !data.visibleRange) return
    target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio, verticalPixelRatio }) => {
      this.paint(context, horizontalPixelRatio, verticalPixelRatio, conv, data)
    })
  }
}

// ---------- Volume candles ----------

type VolData = VolCandlePoint & CustomData<Time>

export class VolumeCandlesView extends BaseView<VolData> {
  priceValueBuilder(p: VolData): CustomSeriesPricePlotValues {
    return [p.high, p.low, p.close]
  }
  isWhitespace(
    d: VolData | CustomSeriesWhitespaceData<Time>
  ): d is CustomSeriesWhitespaceData<Time> {
    return (d as VolData).close === undefined
  }
  protected paint(
    ctx: CanvasRenderingContext2D,
    hr: number,
    vr: number,
    conv: PriceToCoordinateConverter,
    data: View<VolData>
  ): void {
    const range = data.visibleRange!
    const full = Math.max(1, data.barSpacing * hr * 0.9)
    for (let i = range.from; i <= range.to; i++) {
      const bar = data.bars[i]
      if (!bar) continue
      const d = bar.originalData
      const yo = conv(d.open)
      const yc = conv(d.close)
      const yh = conv(d.high)
      const yl = conv(d.low)
      if (yo === null || yc === null || yh === null || yl === null) continue
      const color = d.up ? MARKET_COLORS.up : MARKET_COLORS.down
      const x = bar.x * hr
      const width = Math.max(1, Math.round(full * d.w))
      ctx.fillStyle = color
      ctx.fillRect(
        Math.round(x - Math.max(1, hr) / 2),
        Math.round(yh * vr),
        Math.max(1, Math.round(hr)),
        Math.max(1, Math.round((yl - yh) * vr))
      )
      const top = Math.min(yo, yc) * vr
      ctx.fillRect(
        Math.round(x - width / 2),
        Math.round(top),
        width,
        Math.max(1, Math.round(Math.abs(yo - yc) * vr))
      )
    }
  }
}

// ---------- HLC area ----------

type HlcData = HlcPoint & CustomData<Time>

export class HlcAreaView extends BaseView<HlcData> {
  priceValueBuilder(p: HlcData): CustomSeriesPricePlotValues {
    return [p.high, p.low, p.close]
  }
  isWhitespace(
    d: HlcData | CustomSeriesWhitespaceData<Time>
  ): d is CustomSeriesWhitespaceData<Time> {
    return (d as HlcData).close === undefined
  }
  protected paint(
    ctx: CanvasRenderingContext2D,
    hr: number,
    vr: number,
    conv: PriceToCoordinateConverter,
    data: View<HlcData>
  ): void {
    const range = data.visibleRange!
    const pts: { x: number; h: number; l: number; c: number }[] = []
    for (
      let i = Math.max(0, range.from - 1);
      i <= Math.min(data.bars.length - 1, range.to + 1);
      i++
    ) {
      const bar = data.bars[i]
      const d = bar.originalData
      const h = conv(d.high)
      const l = conv(d.low)
      const c = conv(d.close)
      if (h === null || l === null || c === null) continue
      pts.push({ x: bar.x * hr, h: h * vr, l: l * vr, c: c * vr })
    }
    if (pts.length === 0) return
    // area between the low line and the close line
    ctx.beginPath()
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.c) : ctx.lineTo(p.x, p.c)))
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i].x, pts[i].l)
    ctx.closePath()
    ctx.fillStyle = 'rgba(41, 98, 255, 0.18)'
    ctx.fill()
    const line = (key: 'h' | 'l' | 'c', color: string, width: number): void => {
      ctx.beginPath()
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p[key]) : ctx.lineTo(p.x, p[key])))
      ctx.strokeStyle = color
      ctx.lineWidth = Math.max(1, Math.round(width * hr))
      ctx.lineJoin = 'round'
      ctx.stroke()
    }
    line('h', MARKET_COLORS.up, 1)
    line('l', MARKET_COLORS.down, 1)
    line('c', MARKET_COLORS.line, 2)
  }
}

// ---------- Point & figure ----------

type PfData = PfPoint & CustomData<Time>

export class PointFigureView extends BaseView<PfData> {
  priceValueBuilder(p: PfData): CustomSeriesPricePlotValues {
    return [p.high, p.low, p.up ? p.high : p.low]
  }
  isWhitespace(
    d: PfData | CustomSeriesWhitespaceData<Time>
  ): d is CustomSeriesWhitespaceData<Time> {
    return (d as PfData).high === undefined
  }
  protected paint(
    ctx: CanvasRenderingContext2D,
    hr: number,
    vr: number,
    conv: PriceToCoordinateConverter,
    data: View<PfData>
  ): void {
    const range = data.visibleRange!
    const colW = data.barSpacing * hr
    for (let i = range.from; i <= range.to; i++) {
      const bar = data.bars[i]
      if (!bar) continue
      const d = bar.originalData
      const n = Math.round((d.high - d.low) / d.box)
      const x = bar.x * hr
      ctx.strokeStyle = d.up ? MARKET_COLORS.up : MARKET_COLORS.down
      ctx.lineWidth = Math.max(1, Math.round(1.5 * hr))
      for (let k = 0; k < n; k++) {
        const y1 = conv(d.low + (k + 1) * d.box)
        const y0 = conv(d.low + k * d.box)
        if (y1 === null || y0 === null) continue
        const top = y1 * vr
        const bottom = y0 * vr
        const h = bottom - top
        const s = Math.max(2, Math.min(h, colW) * 0.38)
        const cy = (top + bottom) / 2
        ctx.beginPath()
        if (d.up) {
          ctx.moveTo(x - s, cy - s)
          ctx.lineTo(x + s, cy + s)
          ctx.moveTo(x + s, cy - s)
          ctx.lineTo(x - s, cy + s)
        } else {
          ctx.ellipse(x, cy, s, s, 0, 0, Math.PI * 2)
        }
        ctx.stroke()
      }
    }
  }
}
