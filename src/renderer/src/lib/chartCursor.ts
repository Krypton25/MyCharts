import { useEffect, type RefObject } from 'react'
import type { IChartApi } from 'lightweight-charts'
import { usePref } from './usePref'

// Cursor of the charts (menu of the cursor button): crosshair lines, a dot, an arrow, or the demonstration laser that
// leaves a fading trail behind the mouse (for screen captures and presentations).

export type CursorStyle = 'cross' | 'dot' | 'arrow' | 'demo'
export const CURSOR_STYLES: CursorStyle[] = ['cross', 'dot', 'arrow', 'demo']
export const isCursorStyle = (v: unknown): v is CursorStyle =>
  typeof v === 'string' && (CURSOR_STYLES as string[]).includes(v)

const TRAIL_MS = 700
const TRAIL_COLOR = '#ff1744'

export const useCursorStyle = (): [CursorStyle, (s: CursorStyle) => void] => {
  const [raw, set] = usePref<string>('cursorStyle', 'cross')
  return [isCursorStyle(raw) ? raw : 'cross', set]
}

export function useChartCursor(
  containerRef: RefObject<HTMLElement | null>,
  chartRef: RefObject<IChartApi | null>
): void {
  const [style] = useCursorStyle()

  useEffect(() => {
    const chart = chartRef.current
    const wrap = containerRef.current?.parentElement
    if (!chart || !wrap) return
    const lines = style === 'cross'
    chart.applyOptions({
      crosshair: { vertLine: { visible: lines }, horzLine: { visible: lines } }
    })
    const cls = `cur-${style}`
    wrap.classList.add(cls)
    if (style !== 'demo') return () => wrap.classList.remove(cls)

    // Demonstration: a canvas over the chart draws the last moves of the mouse, fading out
    const canvas = document.createElement('canvas')
    canvas.className = 'cur-trail'
    wrap.appendChild(canvas)
    const ctx = canvas.getContext('2d')
    let trail: { x: number; y: number; t: number }[] = []
    let frame = 0
    const paint = (): void => {
      frame = 0
      if (!ctx) return
      const now = performance.now()
      trail = trail.filter((p) => now - p.t < TRAIL_MS)
      const dpr = window.devicePixelRatio || 1
      const w = wrap.clientWidth
      const h = wrap.clientHeight
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
        canvas.style.width = `${w}px`
        canvas.style.height = `${h}px`
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.lineCap = 'round'
      ctx.strokeStyle = TRAIL_COLOR
      for (let i = 1; i < trail.length; i++) {
        const age = (now - trail[i].t) / TRAIL_MS
        ctx.globalAlpha = Math.max(0, 1 - age)
        ctx.lineWidth = 4 * (1 - age) + 1
        ctx.beginPath()
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y)
        ctx.lineTo(trail[i].x, trail[i].y)
        ctx.stroke()
      }
      if (trail.length > 0) frame = requestAnimationFrame(paint)
    }
    const move = (e: PointerEvent): void => {
      const r = wrap.getBoundingClientRect()
      trail.push({ x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() })
      if (!frame) frame = requestAnimationFrame(paint)
    }
    wrap.addEventListener('pointermove', move)
    return () => {
      wrap.classList.remove(cls)
      wrap.removeEventListener('pointermove', move)
      if (frame) cancelAnimationFrame(frame)
      canvas.remove()
    }
  }, [style, containerRef, chartRef])
}
