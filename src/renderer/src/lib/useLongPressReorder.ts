import { useEffect, useRef, useState, type RefObject } from 'react'
import { scrollParent } from './useDragReorder'

const HOLD_MS = 450 // press this long without moving to pick the item up
const SLOP_PX = 8 // moving more before that is a scroll, not a press
const EDGE_PX = 48 // finger this close to the top / bottom of the scrolled list while holding an item: it scrolls
const MAX_STEP = 12 // pixels per frame at the very edge

// Touch reordering (phone / web app), where HTML drag and drop does not exist: a long press on an item marked
// data-reorder-key="<key>" inside the container picks it up, sliding the finger shows the target, lifting drops it.
// Native touch listeners: the scroll can only be held back from a non-passive touchmove, which React does not give.
// Returns the key under the finger while dragging (for a drop mark) and a guard for the click that ends the press.
// grip: only a press on an element marked data-reorder-grip inside the item picks it up, at once (no hold: the grip
// has touch-action none, so it never scrolls); a long press elsewhere on the item keeps its own menu. Grip lists are
// vertical: while an item is held near the top / bottom edge of the list's scrolling box, the box scrolls.
// onHold: a long press lifted where it was, without sliding, asks for the item's menu instead.
export function useLongPressReorder(
  containerRef: RefObject<HTMLElement | null>,
  onMove: (from: string, to: string) => void,
  enabled = true,
  grip = false,
  onHold?: (key: string, x: number, y: number) => void
): { over: string | null; dragged: string | null; swallowClick: () => boolean } {
  const [dragged, setDragged] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const moveRef = useRef(onMove)
  moveRef.current = onMove
  const holdRef = useRef(onHold)
  holdRef.current = onHold
  const justDropped = useRef(false)

  useEffect(() => {
    const box = containerRef.current
    if (!box || !enabled) return
    let timer = 0
    let start: { x: number; y: number } | null = null
    let from: string | null = null
    let target: string | null = null
    let active = false
    let slid = false // the finger moved since the item was picked up
    let finger: { x: number; y: number } | null = null
    let frame = 0
    let scroller: HTMLElement | null = null

    const keyAt = (x: number, y: number): string | null =>
      document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-reorder-key]')?.dataset
        .reorderKey ?? null

    // Near an edge of the scrolled list: scroll it, and look again for the item now under the finger
    const tick = (): void => {
      frame = requestAnimationFrame(tick)
      if (!active || !scroller || !finger) return
      const r = scroller.getBoundingClientRect()
      const step = (dist: number): number => Math.ceil(MAX_STEP * (1 - Math.max(0, dist) / EDGE_PX))
      let delta = 0
      if (finger.y < r.top + EDGE_PX) delta = -step(finger.y - r.top)
      else if (finger.y > r.bottom - EDGE_PX) delta = step(r.bottom - finger.y)
      if (delta === 0) return
      const before = scroller.scrollTop
      scroller.scrollTop += delta
      if (scroller.scrollTop === before) return
      const key = keyAt(finger.x, finger.y)
      if (key && key !== target) {
        target = key
        setOver(key)
      }
    }

    const pickUp = (key: string): void => {
      active = true
      slid = false
      target = key
      setDragged(key)
      setOver(key)
      navigator.vibrate?.(15)
      if (grip) {
        scroller = scrollParent(box, 'y')
        frame = requestAnimationFrame(tick)
      }
    }

    const end = (): void => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      scroller = null
      finger = null
      start = null
      from = null
      target = null
      active = false
      setDragged(null)
      setOver(null)
    }

    const onStart = (e: TouchEvent): void => {
      if (e.touches.length !== 1) return end()
      const el = e.target as Element | null
      if (grip && !el?.closest('[data-reorder-grip]')) return
      const key = el?.closest<HTMLElement>('[data-reorder-key]')?.dataset.reorderKey
      if (!key) return
      const tch = e.touches[0]
      start = { x: tch.clientX, y: tch.clientY }
      from = key
      if (grip) pickUp(key)
      else timer = window.setTimeout(() => pickUp(key), HOLD_MS)
    }

    const onTouchMove = (e: TouchEvent): void => {
      if (!start) return
      const tch = e.touches[0]
      if (!active) {
        if (Math.hypot(tch.clientX - start.x, tch.clientY - start.y) > SLOP_PX) end() // a scroll
        return
      }
      e.preventDefault() // holding an item: the list must not scroll under the finger
      if (Math.hypot(tch.clientX - start.x, tch.clientY - start.y) > SLOP_PX) slid = true
      finger = { x: tch.clientX, y: tch.clientY }
      const key = keyAt(tch.clientX, tch.clientY)
      if (key && key !== target) {
        target = key
        setOver(key)
      }
    }

    const onEnd = (e: TouchEvent): void => {
      if (active && !slid && from && start && holdRef.current) {
        e.preventDefault() // no click on the item, nor on the menu now under the finger
        holdRef.current(from, start.x, start.y)
      }
      if (active && from && target && from !== target) moveRef.current(from, target)
      if (active) {
        // the click that follows the lift is not a sort (there is none when the finger moved: forget it soon)
        justDropped.current = true
        window.setTimeout(() => (justDropped.current = false), 400)
      }
      end()
    }

    // a long press opens the context menu on Android (and runs the item's own right-click action): not while a
    // finger is on an item that can be picked up
    const onMenu = (e: Event): void => {
      if (!start) return
      e.preventDefault()
      e.stopPropagation()
    }

    box.addEventListener('touchstart', onStart, { passive: true })
    box.addEventListener('touchmove', onTouchMove, { passive: false })
    box.addEventListener('touchend', onEnd, { passive: false })
    box.addEventListener('touchcancel', end)
    box.addEventListener('contextmenu', onMenu)
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      box.removeEventListener('touchstart', onStart)
      box.removeEventListener('touchmove', onTouchMove)
      box.removeEventListener('touchend', onEnd)
      box.removeEventListener('touchcancel', end)
      box.removeEventListener('contextmenu', onMenu)
    }
  }, [containerRef, enabled, grip])

  const swallowClick = (): boolean => {
    if (!justDropped.current) return false
    justDropped.current = false
    return true
  }

  return { over, dragged, swallowClick }
}
