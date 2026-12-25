import { useEffect, type RefObject } from 'react'
import {
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type SeriesType
} from 'lightweight-charts'
import type { Candle } from '../../../shared/types'
import type { TouchGestures } from './useTouchGestures'

export const INITIAL_VISIBLE_BARS = 300 // bars shown when a symbol/timeframe is opened
// Home: empty space right of the last bar, as a share of the bars shown. From the right margin of Settings >
// Appearance > Price axis (lib/appearance.ts writes it): 11 % of the width = 0.12 of the bars
export const VIEW_LOOK = { rightGap: 0.12 }

// The Home view: the last `bars` bars with free space on the right, so the volume profile (VRVP) does not sit on
// the latest candles. Every automatic placing of the chart uses it: Home key and button, "Jump to the latest bar",
// a symbol opened (watchlist, search, tab), an Ext switch, another timeframe.
export const homeRange = (
  n: number,
  bars = INITIAL_VISIBLE_BARS
): { from: number; to: number } => ({
  from: Math.max(0, n - bars),
  // a share of the bars really on screen: a short series (BTC monthly, ~110 bars) got the gap of 300 bars, a third
  // of the width
  to: n + Math.max(1, Math.round(Math.min(n, bars) * VIEW_LOOK.rightGap))
})
export const PRICE_AXIS_MIN_WIDTH = 58 // room for the A / L buttons under the price axis and the currency button above it
const WHEEL_ZOOM_SPEED = 0.0015 // price-axis zoom sensitivity (mouse wheel)
const DRAG_ZOOM_SPEED = 0.004 // price-axis zoom sensitivity (dragging the axis)
const TIME_WHEEL_STEP = 0.12 // time zoom: share of the bars shown added / removed per wheel notch
const TIME_ZOOM_EASE = 0.28 // share of the remaining way covered each frame (the zoom slows down as it lands)
const MIN_VISIBLE_BARS = 10 // the wheel never zooms in closer than this
const MIN_ZOOM_OUT_BARS = 300 // short histories (3M, 6M...) can still be zoomed out to this many bar slots
const DOUBLE_CLICK_MS = 350
const PAN_THRESHOLD_PX = 4 // vertical movement needed before dragging the plot moves the price range

// A price range in REAL prices (the chart library handles the log conversion itself)
export interface PriceRange {
  min: number
  max: number
}

// Zooms a price range around an anchor price. factor > 1 zooms out, < 1 zooms in.
export function scaleRange(
  range: PriceRange,
  anchor: number,
  factor: number,
  log: boolean
): PriceRange | null {
  let min: number
  let max: number
  if (log && range.min > 0 && anchor > 0) {
    // In log mode, zoom in log space so the anchor price stays where it is on screen
    const a = Math.log(anchor)
    min = Math.exp(a - (a - Math.log(range.min)) * factor)
    max = Math.exp(a + (Math.log(range.max) - a) * factor)
  } else {
    min = anchor - (anchor - range.min) * factor
    max = anchor + (range.max - anchor) * factor
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return null
  return { min, max }
}

export function centerOf(range: PriceRange, log: boolean): number {
  return log && range.min > 0 ? Math.sqrt(range.min * range.max) : (range.min + range.max) / 2
}

interface AxisRefs {
  containerRef: RefObject<HTMLDivElement | null>
  chartRef: RefObject<IChartApi | null>
  mainSeriesRef: RefObject<ISeriesApi<SeriesType> | null>
  manualRangeRef: RefObject<PriceRange | null>
  lastAutoRangeRef: RefObject<PriceRange | null>
  candlesRef: RefObject<Candle[]>
}

// Mouse on the chart (Chart.tsx, section 5): price axis wheel zoom, drag zoom, double-click back to Auto; the same on
// the indicator pane axes; vertical pan of the plot in Manual mode; eased time zoom with the wheel over the plot
export function useAxisMouse(
  { containerRef, chartRef, mainSeriesRef, manualRangeRef, lastAutoRangeRef, candlesRef }: AxisRefs,
  setManualRange: (range: PriceRange | null) => void,
  touchRef: RefObject<TouchGestures>
): void {
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    let drag: { startY: number; start: PriceRange; anchor: number; pointerId: number } | null = null
    let lastAxisDown = 0
    // Indicator panes have their own price scale (always linear): same wheel / drag / double-click as the price axis
    let paneDrag: { index: number; startY: number; start: PriceRange; pointerId: number } | null =
      null
    let lastPaneAxisDown = 0

    // The indicator pane whose price axis is under the pointer (the price pane has its own code below)
    const indicatorAxisAt = (
      e: MouseEvent
    ): { index: number; top: number; height: number } | null => {
      const chart = chartRef.current
      if (!chart) return null
      const rect = el.getBoundingClientRect()
      const axisWidth = chart.priceScale('right').width()
      if (axisWidth <= 0 || e.clientX - rect.left < rect.width - axisWidth) return null
      const panes = chart.panes()
      for (let i = 1; i < panes.length; i++) {
        const r = panes[i].getHTMLElement()?.getBoundingClientRect()
        if (r && e.clientY >= r.top && e.clientY < r.bottom)
          return { index: i, top: r.top, height: panes[i].getHeight() }
      }
      return null
    }

    // Bottom of the price pane (indicator panes below it have their own scales)
    const paneBottom = (): number => {
      const chart = chartRef.current
      return chart?.panes()[0]?.getHeight() ?? el.clientHeight - (chart?.timeScale().height() ?? 0)
    }

    const isLog = (): boolean =>
      chartRef.current?.priceScale('right').options().mode === PriceScaleMode.Logarithmic

    // Is the pointer over the price axis (right side, above the time axis)?
    const overPriceAxis = (e: MouseEvent): boolean => {
      const chart = chartRef.current
      if (!chart) return false
      const axisWidth = chart.priceScale('right').width()
      const rect = el.getBoundingClientRect()
      return (
        axisWidth > 0 &&
        e.clientX - rect.left >= rect.width - axisWidth &&
        e.clientY - rect.top <= paneBottom()
      )
    }

    // --- Vertical pan: only in Manual mode. In Auto, dragging the plot scrolls horizontally and the chart rescales the price axis itself ---
    // Horizontal scrolling stays handled by the chart itself: we never block these mouse events.
    let pan: {
      startY: number
      start: PriceRange
      k: number // price (or log price) change per pixel, measured on the chart at the start of the drag
      log: boolean
      active: boolean // true once the pointer moved more than PAN_THRESHOLD_PX vertically
    } | null = null

    // Is the pointer inside the plot area (not on the price axis, not on the time axis)?
    const overPlot = (e: MouseEvent): boolean => {
      const chart = chartRef.current
      if (!chart) return false
      const rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      return (
        x >= 0 && y >= 0 && x < rect.width - chart.priceScale('right').width() && y < paneBottom()
      )
    }

    const onPanMove = (e: PointerEvent): void => {
      if (!pan) return
      if (touchRef.current.held) {
        pan.startY = e.clientY // a resting finger, or one that moves the crosshair: the pan starts from here
        return
      }
      const dy = e.clientY - pan.startY
      if (!pan.active) {
        if (Math.abs(dy) < PAN_THRESHOLD_PX) return // mostly horizontal: ignore small vertical movement
        pan.active = true
      }
      // Keep the price that was under the pointer at the start under the pointer now
      const shift = -pan.k * dy
      const { start } = pan
      const moved: PriceRange = pan.log
        ? { min: start.min * Math.exp(shift), max: start.max * Math.exp(shift) }
        : { min: start.min + shift, max: start.max + shift }
      if (Number.isFinite(moved.min) && Number.isFinite(moved.max) && moved.max > moved.min) {
        setManualRange(moved)
      }
    }

    const endPan = (): void => {
      pan = null
      window.removeEventListener('pointermove', onPanMove)
      window.removeEventListener('pointerup', endPan)
      window.removeEventListener('pointercancel', endPan)
    }

    const beginPan = (e: PointerEvent): void => {
      if (!overPlot(e)) return // mouse, pen or a finger (web client on a phone)
      // Auto mode: never start a vertical pan (that would switch to Manual by accident)
      if (!manualRangeRef.current) return
      const chart = chartRef.current
      const series = mainSeriesRef.current
      const start = manualRangeRef.current ?? lastAutoRangeRef.current
      if (!chart || !series || !start) return

      // Measure how the chart maps pixels to prices right now (margins included): two sample points
      const height = paneBottom()
      const ya = height * 0.25
      const yb = height * 0.75
      const pa = series.coordinateToPrice(ya)
      const pb = series.coordinateToPrice(yb)
      if (pa === null || pb === null || pa === pb) return
      const log = isLog() && pa > 0 && pb > 0 && start.min > 0
      const k = log ? (Math.log(pb) - Math.log(pa)) / (yb - ya) : (pb - pa) / (yb - ya)

      pan = { startY: e.clientY, start, k, log, active: false }
      window.addEventListener('pointermove', onPanMove)
      window.addEventListener('pointerup', endPan)
      window.addEventListener('pointercancel', endPan)
    }

    // --- Time zoom with the wheel over the plot: a share of the bars shown per notch, around the bar under the
    // mouse, eased over a few frames (fast first, then slowing down to the final width) ---
    let zoomTarget: { from: number; to: number } | null = null
    let zoomFrame = 0
    const stopZoom = (): void => {
      window.cancelAnimationFrame(zoomFrame)
      zoomFrame = 0
      zoomTarget = null
    }
    const zoomStep = (): void => {
      const ts = chartRef.current?.timeScale()
      const cur = ts?.getVisibleLogicalRange()
      if (!ts || !cur || !zoomTarget) return stopZoom()
      const from = cur.from + (zoomTarget.from - cur.from) * TIME_ZOOM_EASE
      const to = cur.to + (zoomTarget.to - cur.to) * TIME_ZOOM_EASE
      const done = Math.abs(zoomTarget.from - from) < 0.05 && Math.abs(zoomTarget.to - to) < 0.05
      ts.setVisibleLogicalRange(done ? zoomTarget : { from, to })
      zoomFrame = done ? 0 : window.requestAnimationFrame(zoomStep)
      if (done) zoomTarget = null
    }
    const zoomTime = (e: WheelEvent): void => {
      const ts = chartRef.current?.timeScale()
      const cur = ts?.getVisibleLogicalRange()
      if (!ts || !cur) return
      const plotWidth = ts.width()
      if (plotWidth <= 0) return
      // The bar under the mouse, taken in the view the zoom is heading to: while it eases, the view on screen lags
      // behind, and a fast wheel anchored in it made the chart slide left and right
      const frac = Math.min(
        1,
        Math.max(0, (e.clientX - el.getBoundingClientRect().left) / plotWidth)
      )
      const base = zoomTarget ?? { from: cur.from, to: cur.to }
      const width = base.to - base.from
      const anchor = base.from + frac * width
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY
      const factor = Math.exp(
        (Math.max(-300, Math.min(300, dy)) / 100) * Math.log(1 + TIME_WHEEL_STEP)
      ) // > 1 zooms out
      const n = candlesRef.current.length
      // The chart draws no more bars than its width allows (minBarSpacing): a wider target was cut down by it, and
      // the next notches zoomed from a view that was not on screen, so the chart slid sideways instead of zooming
      const widest = plotWidth / (chartRef.current?.options().timeScale.minBarSpacing || 0.5)
      const next = Math.max(
        MIN_VISIBLE_BARS,
        Math.min(Math.max(n * (1 + VIEW_LOOK.rightGap), MIN_ZOOM_OUT_BARS), widest, width * factor)
      )
      // Centred on the mouse: the bar under it stays under it
      let from = anchor - frac * next
      let to = from + next
      const last = n - 1
      const margin = next * VIEW_LOOK.rightGap // the volume profile sits there
      // Zooming out with the last bar on screen never widens the space right of it past that margin (or what was
      // already there): with the mouse on the left, the bars fled off to the left and the screen went empty
      if (factor > 1 && last <= to) {
        const most = Math.max(last + margin, base.to)
        if (to > most) {
          from -= to - most
          to = most
        }
      }
      // Nor does it leave empty space left of the first bar while the bars can fill the view: it slides right
      // instead. A history shorter than the view keeps the empty space on its left (MIN_ZOOM_OUT_BARS).
      if (factor > 1 && from < 0) {
        to = Math.min(Math.max(to, last + margin), to - from)
        from = to - next
      }
      // When the whole history fits, its last bar stays clear of that margin. Otherwise the user may zoom into it.
      if (next >= n + margin && to < last + margin) {
        from += last + margin - to
        to = last + margin
      }
      zoomTarget = { from, to }
      if (!zoomFrame) zoomFrame = window.requestAnimationFrame(zoomStep)
    }

    const onWheel = (e: WheelEvent): void => {
      const ia = indicatorAxisAt(e)
      if (ia) {
        e.preventDefault() // vertical zoom of this indicator, not the time axis
        e.stopPropagation()
        const scale = chartRef.current?.priceScale('right', ia.index)
        const range = scale?.getVisibleRange()
        if (!scale || !range || range.to <= range.from) return
        const dy = Math.max(-200, Math.min(200, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY))
        const frac = Math.min(1, Math.max(0, (e.clientY - ia.top) / Math.max(1, ia.height)))
        const anchor = range.to - frac * (range.to - range.from)
        const zoomed = scaleRange(
          { min: range.from, max: range.to },
          anchor,
          Math.exp(dy * WHEEL_ZOOM_SPEED),
          false
        )
        if (zoomed) scale.setVisibleRange({ from: zoomed.min, to: zoomed.max })
        return
      }
      if (!overPriceAxis(e)) {
        // Plot area (any pane) or time axis: our own eased zoom. A sideways wheel (or Shift) still scrolls in time.
        if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.deltaY === 0) return
        const rect = el.getBoundingClientRect()
        if (
          e.clientX - rect.left >=
          rect.width - (chartRef.current?.priceScale('right').width() ?? 0)
        )
          return
        e.preventDefault()
        e.stopPropagation()
        zoomTime(e)
        return
      }
      // We handle this wheel event ourselves: the chart must not zoom the time axis
      e.preventDefault()
      e.stopPropagation()

      const series = mainSeriesRef.current
      const range = manualRangeRef.current ?? lastAutoRangeRef.current
      if (!series || !range) return

      const rect = el.getBoundingClientRect()
      const dy = Math.max(-200, Math.min(200, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY))
      const factor = Math.exp(dy * WHEEL_ZOOM_SPEED) // > 1 zooms out, < 1 zooms in
      const log = isLog()
      const anchor: number = series.coordinateToPrice(e.clientY - rect.top) ?? centerOf(range, log)
      const zoomed = scaleRange(range, anchor, factor, log)
      if (zoomed) setManualRange(zoomed)
    }

    // Touch: the chart reads touch events (they come after the pointer events). A finger press on an axis is ours alone,
    // or the chart scales the axis too and both fight (the axis flashed while zooming on a phone).
    let ownTouch = false
    const own = (e: PointerEvent): void => {
      if (e.pointerType !== 'mouse') ownTouch = true
    }
    const blockTouch = (e: TouchEvent): void => {
      if (!ownTouch) return
      e.stopPropagation()
      if (e.cancelable) e.preventDefault()
    }
    const endTouch = (e: TouchEvent): void => {
      if (!ownTouch) return
      e.stopPropagation()
      if (e.touches.length === 0) ownTouch = false
    }

    const onPointerDown = (e: PointerEvent): void => {
      stopZoom() // grabbing the chart ends a zoom still easing
      if (!e.isPrimary) {
        endPan() // a second finger: a pinch of the chart, not a vertical pan
        return
      }
      if (e.button !== 0) return
      // The buttons painted over the axis (Ext, A, L, currency) keep their clicks
      if (
        (e.target as HTMLElement | null)?.closest?.('button, .axis-controls, .axis-top, .axis-menu')
      )
        return
      const ia = indicatorAxisAt(e)
      if (ia) {
        const scale = chartRef.current?.priceScale('right', ia.index)
        if (!scale) return
        const now = performance.now()
        if (now - lastPaneAxisDown < DOUBLE_CLICK_MS) {
          lastPaneAxisDown = 0
          e.preventDefault()
          own(e)
          scale.setAutoScale(true) // two quick presses on the axis = back to Auto
          return
        }
        lastPaneAxisDown = now
        const range = scale.getVisibleRange()
        if (!range) return
        e.preventDefault()
        own(e)
        paneDrag = {
          index: ia.index,
          startY: e.clientY,
          start: { min: range.from, max: range.to },
          pointerId: e.pointerId
        }
        el.setPointerCapture(e.pointerId)
        return
      }
      if (!overPriceAxis(e)) {
        beginPan(e) // inside the plot area: vertical pan (no preventDefault: the chart scrolls horizontally)
        return
      }

      // Two quick presses on the axis = back to Auto
      const now = performance.now()
      if (now - lastAxisDown < DOUBLE_CLICK_MS) {
        lastAxisDown = 0
        e.preventDefault()
        own(e)
        setManualRange(null)
        return
      }
      lastAxisDown = now

      const start = manualRangeRef.current ?? lastAutoRangeRef.current
      if (!start) return
      e.preventDefault() // the chart must not start its own mouse handling here
      own(e)
      drag = { startY: e.clientY, start, anchor: centerOf(start, isLog()), pointerId: e.pointerId }
      el.setPointerCapture(e.pointerId)
    }

    const onPointerMove = (e: PointerEvent): void => {
      if (paneDrag) {
        const factor = Math.exp((e.clientY - paneDrag.startY) * DRAG_ZOOM_SPEED)
        const zoomed = scaleRange(paneDrag.start, centerOf(paneDrag.start, false), factor, false)
        if (zoomed)
          chartRef.current
            ?.priceScale('right', paneDrag.index)
            .setVisibleRange({ from: zoomed.min, to: zoomed.max })
        return
      }
      if (!drag) return
      // Dragging down zooms out, dragging up zooms in
      const factor = Math.exp((e.clientY - drag.startY) * DRAG_ZOOM_SPEED)
      const zoomed = scaleRange(drag.start, drag.anchor, factor, isLog())
      if (zoomed) setManualRange(zoomed)
    }

    const onPointerEnd = (): void => {
      if (paneDrag) {
        if (el.hasPointerCapture(paneDrag.pointerId)) el.releasePointerCapture(paneDrag.pointerId)
        paneDrag = null
      }
      if (!drag) return
      if (el.hasPointerCapture(drag.pointerId)) el.releasePointerCapture(drag.pointerId)
      drag = null
    }

    el.addEventListener('touchstart', blockTouch, { capture: true, passive: false })
    el.addEventListener('touchmove', blockTouch, { capture: true, passive: false })
    el.addEventListener('touchend', endTouch, { capture: true })
    el.addEventListener('touchcancel', endTouch, { capture: true })
    el.addEventListener('wheel', onWheel, { passive: false, capture: true })
    el.addEventListener('pointerdown', onPointerDown, { capture: true })
    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerup', onPointerEnd)
    el.addEventListener('pointercancel', onPointerEnd)
    return () => {
      endPan()
      stopZoom()
      el.removeEventListener('touchstart', blockTouch, { capture: true })
      el.removeEventListener('touchmove', blockTouch, { capture: true })
      el.removeEventListener('touchend', endTouch, { capture: true })
      el.removeEventListener('touchcancel', endTouch, { capture: true })
      el.removeEventListener('wheel', onWheel, { capture: true })
      el.removeEventListener('pointerdown', onPointerDown, { capture: true })
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerup', onPointerEnd)
      el.removeEventListener('pointercancel', onPointerEnd)
    }
  }, [
    containerRef,
    chartRef,
    mainSeriesRef,
    manualRangeRef,
    lastAutoRangeRef,
    candlesRef,
    setManualRange,
    touchRef
  ]) // the refs never change
}
