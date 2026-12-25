import { useEffect, useRef, useState } from 'react'
import type { LiqHeatmap as Heat } from '../../../shared/onchain'
import { t } from '../i18n'
import { formatHour, formatPrice, usdShort } from '../lib/format'
import { formatter } from '../lib/localeSettings'
import { useTheme } from '../lib/useTheme'

// Bitcoin price (hourly bars) over an estimate of the liquidation levels still waiting: the brighter a line, the more
// leveraged money would be wiped out when the price reaches it. Lines start where the positions were opened and stop
// where the price traded through them.
const DEFAULT_HEIGHT = 230
const AXIS = 52 // width of the price labels
const TIME_AXIS = 15 // height kept at the bottom for the dates

const MIN_LEVEL = 0.14 // piles under this share of the biggest one (square-root scale) are not drawn: fewer, clearer lines

// soft indigo -> violet -> orange -> pale yellow; the opacity grows with the size of the pile too, so the small piles
// stay discreet and only the big ones stand out
function heat(v: number): string {
  const x = Math.max(0, Math.min(1, v))
  const stops: [number, number, number][] = [
    [70, 80, 170],
    [150, 70, 170],
    [235, 120, 70],
    [255, 225, 130]
  ]
  const f = x * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(f))
  const k = f - i
  const c = stops[i].map((a, j) => Math.round(a + (stops[i + 1][j] - a) * k))
  const alpha = 0.22 + 0.6 * x
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha.toFixed(2)})`
}

// `fill`: the heatmap takes the whole height it is given (a chart cell, also full screen); otherwise a fixed height (panel)
function LiqHeatmap({
  data,
  height,
  fill = false
}: {
  data: Heat
  height?: number
  fill?: boolean
}): React.JSX.Element {
  const wrapRef = useRef<HTMLDivElement>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(300)
  const [boxH, setBoxH] = useState(DEFAULT_HEIGHT)
  const HEIGHT = fill ? Math.max(100, boxH) : Math.max(120, Math.floor(height ?? DEFAULT_HEIGHT))
  const [tip, setTip] = useState<string>('')
  const [floating, setFloating] = useState<{ x: number; y: number; text: string } | null>(null)

  useEffect(() => {
    const el = fill ? plotRef.current : wrapRef.current
    if (!el) return
    const measure = (): void => {
      setWidth(Math.max(200, Math.floor(el.clientWidth)))
      if (fill) setBoxH(Math.floor(el.clientHeight))
    }
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    measure()
    return () => obs.disconnect()
  }, [fill])

  const theme = useTheme()
  const bars = data.bars
  const view = bars.length > 0 ? bars.slice(-Math.min(bars.length, 480)) : []
  const offset = bars.length - view.length
  const lo = view.length ? Math.min(...view.map((b) => b.l)) : 0
  const hi = view.length ? Math.max(...view.map((b) => b.h)) : 1
  const pad = (hi - lo) * 0.12 || 1
  const pMin = lo - pad
  const pMax = hi + pad

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || view.length === 0) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = HEIGHT * dpr
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.scale(dpr, dpr)
    const css = getComputedStyle(canvas)
    const text = css.getPropertyValue('--text-muted').trim() || '#888'
    const plotW = width - AXIS
    const plotH = HEIGHT - TIME_AXIS
    const x = (i: number): number => ((i - offset) / Math.max(1, view.length - 1)) * plotW
    const y = (p: number): number => plotH - ((p - pMin) / (pMax - pMin)) * plotH
    ctx.clearRect(0, 0, width, HEIGHT)
    const maxUsd = Math.max(1, ...data.segs.map((s) => s.usd))
    const rowH = Math.max(2, (data.step / (pMax - pMin)) * plotH)
    // brightness: square root, so the small piles still show
    for (const s of [...data.segs].sort((a, b) => a.usd - b.usd)) {
      if (s.x1 < offset || s.price < pMin || s.price > pMax) continue
      const level = Math.sqrt(s.usd / maxUsd)
      if (level < MIN_LEVEL) continue
      const x0 = Math.max(0, x(Math.max(s.x0, offset)))
      const x1 = Math.max(x0 + 1, x(s.x1))
      ctx.fillStyle = heat(level)
      ctx.fillRect(x0, y(s.price) - rowH / 2, x1 - x0, rowH)
    }
    // price: a thin candle per bar
    const bw = Math.max(1, plotW / view.length - 0.5)
    view.forEach((b, k) => {
      const cx = x(k + offset)
      const up = b.c >= b.o
      ctx.strokeStyle = ctx.fillStyle = up ? 'rgba(38,166,154,0.85)' : 'rgba(239,83,80,0.85)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(cx, y(b.h))
      ctx.lineTo(cx, y(b.l))
      ctx.stroke()
      ctx.fillRect(
        cx - (bw * 0.7) / 2,
        Math.min(y(b.o), y(b.c)),
        bw * 0.7,
        Math.max(1, Math.abs(y(b.o) - y(b.c)))
      )
    })
    // price axis
    ctx.fillStyle = text
    ctx.font = '10px sans-serif'
    ctx.textAlign = 'left'
    for (let k = 0; k <= 5; k++) {
      const p = pMin + ((pMax - pMin) * k) / 5
      ctx.fillText(
        formatPrice(Math.round(p)),
        plotW + 4,
        Math.min(plotH - 2, Math.max(10, y(p) + 3))
      )
    }
    // time axis: the hours are read as days, with the hour when the whole picture covers less than two days
    ctx.strokeStyle = text
    ctx.globalAlpha = 0.25
    ctx.beginPath()
    ctx.moveTo(0, plotH + 0.5)
    ctx.lineTo(plotW, plotH + 0.5)
    ctx.stroke()
    ctx.globalAlpha = 1
    const spanH = view.length > 1 ? (view[view.length - 1].t - view[0].t) / 3600 : 0
    const withHour = spanH <= 48
    const marks = Math.max(2, Math.min(6, Math.floor(plotW / 90)))
    ctx.textAlign = 'center'
    for (let k = 0; k <= marks; k++) {
      const idx = Math.round((k / marks) * (view.length - 1))
      const bar = view[idx]
      if (!bar) continue
      const label = withHour
        ? formatHour(bar.t * 1000)
        : formatter({ month: 'short', day: 'numeric' }).format(bar.t * 1000)
      const px = Math.min(plotW - 18, Math.max(18, x(idx + offset)))
      ctx.globalAlpha = 0.25
      ctx.beginPath()
      ctx.moveTo(px, 0)
      ctx.lineTo(px, plotH)
      ctx.stroke()
      ctx.globalAlpha = 1
      ctx.fillText(label, px, HEIGHT - 3)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, width, HEIGHT, theme])

  if (!data.ok && data.bars.length === 0)
    return <div className="wl-hint small">{t('heatError').replace('{e}', data.error ?? '')}</div>

  const onMove = (e: React.MouseEvent<HTMLCanvasElement>): void => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - r.left
    const py = e.clientY - r.top
    const plotW = width - AXIS
    const plotH = HEIGHT - TIME_AXIS
    if (px > plotW || px < 0 || py < 0 || py > plotH) {
      setTip('')
      setFloating(null)
      return
    }
    const price = pMin + ((plotH - py) / plotH) * (pMax - pMin)
    const idx = Math.round((px / plotW) * (view.length - 1)) + offset
    const near = data.segs
      .filter((s) => s.x0 <= idx && s.x1 >= idx && Math.abs(s.price - price) <= data.step * 1.5)
      .sort((a, b) => b.usd - a.usd)[0]
    const text = near
      ? `${near.side === 'long' ? t('liqLongs') : t('liqShorts')} ≈ $${formatPrice(Math.round(near.price))} · ${t('heatPile')} ≈ ${usdShort(near.usd)}`
      : `$${formatPrice(Math.round(price))}`
    setTip(text)
    setFloating({ x: px, y: py, text })
  }

  const canvas = (
    <canvas
      ref={canvasRef}
      style={{ width: '100%', height: HEIGHT, display: 'block' }}
      onMouseMove={onMove}
      onMouseLeave={() => {
        setTip('')
        setFloating(null)
      }}
    />
  )
  // The estimate of what would be liquidated follows the pointer (also on a full-size chart); it flips to the other
  // side of the pointer near the edges so it stays inside the picture
  const plotW = width - AXIS
  const maxPile = Math.max(0, ...data.segs.map((s) => s.usd))
  const floatEl = floating && (
    <div
      className="liq-float"
      style={{
        left: floating.x > plotW / 2 ? undefined : floating.x + 12,
        right: floating.x > plotW / 2 ? width - floating.x + 12 : undefined,
        top: Math.max(2, Math.min(HEIGHT - 26, floating.y - 28))
      }}
    >
      {floating.text}
    </div>
  )
  return (
    <div className={'etf-box' + (fill ? ' liq-fill' : '')} ref={wrapRef}>
      {fill ? (
        <div className="liq-plot" ref={plotRef}>
          {canvas}
          {floatEl}
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          {canvas}
          {floatEl}
        </div>
      )}
      <div className="etf-foot">
        <span>{tip || t('heatHover')}</span>
        {/* what the colours mean: the brightness is the size of the pile waiting at that level */}
        <span className="liq-legend" title={t('heatLegendTip')}>
          {t('heatLegendSmall')}
          <i className="liq-legend-bar" />
          {`${t('heatLegendBig')} ≈ ${usdShort(maxPile)}`}
        </span>
      </div>
      <div className="etf-attr">
        {data.note}
        {data.error ? ` · ${t('etfStale')}` : ''}
      </div>
    </div>
  )
}

export default LiqHeatmap
