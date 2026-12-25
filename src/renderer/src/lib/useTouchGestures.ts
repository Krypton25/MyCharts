import { useEffect, useRef, type RefObject } from 'react'
import type { IChartApi } from 'lightweight-charts'

// Fingers on the plot of the chart (web app on a phone or a tablet):
// - press then move: the chart pans, and a long press is not looked for again until the finger is lifted;
// - press and hold: the chart is locked and the finger moves the crosshair on both axes, until it is lifted;
// - two fingers: the bars under them stay under them, zooming in and out alike (the library's own pinch needs three
//   gestures to undo one: it adds up steps that are smaller when the fingers close);
// - double tap: the right-click menu (of the drawing under the finger, or of the chart).
// The chart library pans and moves the crosshair itself. This hook settles which of the two a press is, for the
// library and for the app's own vertical pan (useAxisMouse), and replaces the browser's long-press menu.

const MIN_BARS = 10 // a pinch never zooms in closer (same as the wheel)
const MIN_FINGERS_PX = 24 // fingers closer than this count as this far apart
const LONG_PRESS_MS = 240 // the library's own delay (Delay.LongTap): both must decide at the same moment
const SLOP_PX = 10 // a finger that rests still trembles this much
const DOUBLE_TAP_MS = 350
const DOUBLE_TAP_PX = 30
const AFTER_TOUCH_MS = 700 // events made up by the browser after a touch come within this delay

export interface TouchGestures {
  held: boolean // a finger rests (not known yet if it will pan) or moves the crosshair: the chart must not pan
  recent: () => boolean // a finger is on the chart, or just left it
}

// Two fingers on the plot, as they landed: the bar between them, how far apart they were, the bars then on screen
interface Pinch {
  bar: number
  apart: number
  bars: number
}

interface Press {
  x: number
  y: number
  kind: 'undecided' | 'pan' | 'crosshair'
}

export function useTouchGestures(
  containerRef: RefObject<HTMLDivElement | null>,
  chartRef: RefObject<IChartApi | null>,
  menuAllowed: () => boolean // false while a tap means something else (drawing tool, bar replay start)
): RefObject<TouchGestures> {
  const allowed = useRef(menuAllowed)
  useEffect(() => {
    allowed.current = menuAllowed
  })
  const gestures = useRef<TouchGestures>({ held: false, recent: () => false })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const g = gestures.current
    let press: Press | null = null
    let pinch: Pinch | null = null
    let timer = 0
    let menuTimer = 0
    let lastTap: { x: number; y: number; at: number } | null = null
    let touching = false
    let lastTouch = -Infinity
    g.recent = () => touching || performance.now() - lastTouch < AFTER_TOUCH_MS

    // On the plot of any pane: the axes keep their own gestures
    const onPlot = (target: EventTarget | null, x: number, y: number, box: Node = el): boolean => {
      const chart = chartRef.current
      if (!chart || !(target instanceof Node) || !box.contains(target)) return false
      const r = el.getBoundingClientRect()
      return (
        x - r.left < r.width - chart.priceScale('right').width() &&
        y - r.top < r.height - chart.timeScale().height()
      )
    }
    // Middle of the two fingers (from the left of the plot) and how far apart they are
    const fingers = (e: TouchEvent): { mid: number; apart: number } => {
      const [a, b] = [e.touches[0], e.touches[1]]
      return {
        mid: (a.clientX + b.clientX) / 2 - el.getBoundingClientRect().left,
        apart: Math.max(MIN_FINGERS_PX, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))
      }
    }
    const startPinch = (e: TouchEvent): void => {
      const scale = chartRef.current?.timeScale()
      const view = scale?.getVisibleLogicalRange()
      const box = el.parentElement ?? el // a finger may land on the legend, over the plot
      const inside = [...e.touches].every((f) => onPlot(f.target, f.clientX, f.clientY, box))
      if (!scale || !view || !inside || e.touches.length !== 2 || !allowed.current()) return
      const { mid, apart } = fingers(e)
      const bars = view.to - view.from
      pinch = { bar: view.from + (mid / scale.width()) * bars, apart, bars }
    }
    const movePinch = (e: TouchEvent, p: Pinch): void => {
      const chart = chartRef.current
      if (!chart) return
      const width = chart.timeScale().width()
      const widest = width / (chart.options().timeScale.minBarSpacing || 0.5)
      const { mid, apart } = fingers(e)
      const bars = Math.min(widest, Math.max(MIN_BARS, (p.bars * p.apart) / apart))
      const from = p.bar - (mid / width) * bars
      chart.timeScale().setVisibleLogicalRange({ from, to: from + bars })
    }
    const drop = (): void => {
      window.clearTimeout(timer)
      press = null
      g.held = false
    }

    const onStart = (e: TouchEvent): void => {
      const { clientX: x, clientY: y } = e.changedTouches[0]
      if (e.touches.length > 1) {
        // A second finger is a pinch, unless the first one already moves the crosshair
        const crosshair = press?.kind === 'crosshair'
        if (press && !crosshair) drop()
        pinch = null
        if (!crosshair) startPinch(e)
        lastTap = null
        return
      }
      drop()
      if (!onPlot(e.target, x, y)) {
        lastTap = null
        return
      }
      touching = true
      const p: Press = { x, y, kind: 'undecided' }
      press = p
      g.held = true
      timer = window.setTimeout(() => {
        p.kind = 'crosshair'
        lastTap = null
      }, LONG_PRESS_MS)
    }

    const onMove = (e: TouchEvent): void => {
      if (pinch) {
        e.stopPropagation()
        if (e.cancelable) e.preventDefault()
        if (e.touches.length === 2) movePinch(e, pinch)
        return
      }
      if (press?.kind !== 'undecided') return
      const { clientX: x, clientY: y } = e.touches[0]
      if (Math.hypot(x - press.x, y - press.y) < SLOP_PX) {
        // Not a pan yet: the library would give up on the long press after 5 px
        e.stopPropagation()
        if (e.cancelable) e.preventDefault()
        return
      }
      window.clearTimeout(timer)
      press.kind = 'pan'
      g.held = false
      lastTap = null
    }

    const onEnd = (e: TouchEvent): void => {
      if (touching) lastTouch = performance.now()
      // one finger lifted: the other one does nothing until it is lifted too (the chart jumped to it)
      if (e.touches.length === 0) pinch = null
      if (e.touches.length > 0) return
      touching = false
      const p = press
      drop()
      if (e.type === 'touchcancel' || p?.kind !== 'undecided' || !allowed.current()) {
        lastTap = null
        return
      }
      const now = performance.now()
      const double =
        lastTap !== null &&
        now - lastTap.at < DOUBLE_TAP_MS &&
        Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < DOUBLE_TAP_PX
      if (!double) {
        lastTap = { x: p.x, y: p.y, at: now }
        return
      }
      lastTap = null
      if (e.cancelable) e.preventDefault() // no click made up on the menu that opens under the finger
      const target = e.target
      // Once the library and the drawing tools are done with this touch
      menuTimer = window.setTimeout(() => {
        // a double tap on a text drawing edits it
        if (el.parentElement?.querySelector('.draw-text-edit')) return
        target?.dispatchEvent(
          new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
            clientX: p.x,
            clientY: p.y,
            button: 2
          })
        )
      }, 0)
    }

    // The menu a phone browser asks for on a long press: that gesture is the crosshair's
    const onContext = (e: MouseEvent): void => {
      const byMouse = e instanceof PointerEvent && e.pointerType === 'mouse'
      const doubleTap = !e.isTrusted && !(e instanceof PointerEvent) // made up in onEnd
      if (doubleTap || byMouse || !g.recent() || !onPlot(e.target, e.clientX, e.clientY)) return
      e.preventDefault()
      e.stopImmediatePropagation()
    }

    // On the window, in capture: before the drawing tools and the axes, which keep some touches for themselves
    const active = { capture: true, passive: false }
    window.addEventListener('touchstart', onStart, { capture: true, passive: true })
    window.addEventListener('touchmove', onMove, active)
    window.addEventListener('touchend', onEnd, active)
    window.addEventListener('touchcancel', onEnd, active)
    window.addEventListener('contextmenu', onContext, { capture: true })
    return () => {
      drop()
      window.clearTimeout(menuTimer)
      window.removeEventListener('touchstart', onStart, { capture: true })
      window.removeEventListener('touchmove', onMove, { capture: true })
      window.removeEventListener('touchend', onEnd, { capture: true })
      window.removeEventListener('touchcancel', onEnd, { capture: true })
      window.removeEventListener('contextmenu', onContext, { capture: true })
    }
  }, [containerRef, chartRef])

  return gestures
}
