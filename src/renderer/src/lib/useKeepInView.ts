import { useLayoutEffect, type RefObject } from 'react'
import { viewBottom, viewRight } from './viewport'

const MARGIN = 8

// Keeps a menu, a tooltip or any floating box inside the window, or inside the nearest box marked
// data-keep-within around it (the chart area: a menu of a chart never slides under the side panels).
// It works whatever places the box (inline left/top, CSS, a parent): the correction is a transform, so the
// box is only moved, never re-laid out. Call it from every floating element; it costs one measurement.
export function useKeepInView(ref: RefObject<HTMLElement | null>, active = true): void {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !active) return
    let busy = false // our own style writes wake the observer up: ignore those, or it never settles
    const fit = (): void => {
      if (busy) return
      busy = true
      requestAnimationFrame(() => {
        busy = false
      })
      // Always measure where the box would sit without correction: otherwise the second pass reads the
      // corrected position, believes everything fits and drops the correction it had just applied.
      el.style.transform = ''
      el.style.maxWidth = ''
      el.style.maxHeight = ''
      // The bars and panels are zoomed (Settings > Interface size): measures are in screen pixels, styles in theirs
      const zoom = el.currentCSSZoom || 1
      const r = el.getBoundingClientRect()
      const zone = el.parentElement?.closest('[data-keep-within]')?.getBoundingClientRect()
      const left = Math.max(0, zone?.left ?? 0) + MARGIN
      const right = Math.min(viewRight(), zone?.right ?? Infinity) - MARGIN
      const top = Math.max(0, zone?.top ?? 0) + MARGIN
      const bottom = Math.min(viewBottom(), zone?.bottom ?? Infinity) - MARGIN
      const maxW = right - left
      const maxH = bottom - top
      // Wider or taller than the window: cap it first, the box scrolls on its own
      if (r.width > maxW) el.style.maxWidth = `${maxW / zoom}px`
      if (r.height > maxH) {
        el.style.maxHeight = `${maxH / zoom}px`
        el.style.overflowY = 'auto'
      }
      const r2 = el.getBoundingClientRect()
      let dx = 0
      let dy = 0
      if (r2.right > right) dx = right - r2.right
      if (r2.left + dx < left) dx = left - r2.left
      if (r2.bottom > bottom) dy = bottom - r2.bottom
      if (r2.top + dy < top) dy = top - r2.top
      el.style.transform =
        dx === 0 && dy === 0
          ? ''
          : `translate(${Math.round(dx / zoom)}px, ${Math.round(dy / zoom)}px)`
    }
    fit()
    // The box can grow after it opens (results arriving, a sub-menu unfolding) and the window can be resized
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    window.addEventListener('resize', fit)
    window.visualViewport?.addEventListener('resize', fit) // a phone's address bar showing / hiding
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fit)
      window.visualViewport?.removeEventListener('resize', fit)
    }
  })
}
