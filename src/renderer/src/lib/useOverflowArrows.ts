import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

const REPEAT_MS = 30
const HOLD_DELAY_MS = 350

// Arrows at the ends of a row that scrolls sideways (the tab bar): which ends can still be reached, and a scroll that
// keeps going while an arrow is held. The row scrolls natively (scrollLeft), so the mouse wheel keeps working too.
export function useOverflowArrows(ref: RefObject<HTMLElement | null>): {
  canBack: boolean
  canForward: boolean
  hold: (dir: -1 | 1) => void
  stop: () => void
} {
  const [ends, setEnds] = useState({ canBack: false, canForward: false })
  const timerRef = useRef<number | null>(null)

  const measure = useCallback((): void => {
    const el = ref.current
    if (!el) return
    const canBack = el.scrollLeft > 1
    const canForward = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setEnds((e) =>
      e.canBack === canBack && e.canForward === canForward ? e : { canBack, canForward }
    )
  }, [ref])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    // tabs added, removed or renamed change the width of the content, not of the row
    const mo = new MutationObserver(measure)
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    el.addEventListener('scroll', measure, { passive: true })
    return () => {
      ro.disconnect()
      mo.disconnect()
      el.removeEventListener('scroll', measure)
    }
  }, [ref, measure])

  const stop = useCallback((): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      window.clearInterval(timerRef.current)
    }
    timerRef.current = null
  }, [])
  useEffect(() => stop, [stop])

  const hold = useCallback(
    (dir: -1 | 1): void => {
      const el = ref.current
      if (!el) return
      const step = Math.max(80, Math.round(el.clientWidth * 0.6))
      el.scrollBy({ left: dir * step, behavior: 'smooth' })
      stop()
      // on the window: at the end of the row the arrow is gone before the release
      window.addEventListener('mouseup', stop, { once: true })
      // held past the first step: keeps sliding until the button is released
      timerRef.current = window.setTimeout(() => {
        timerRef.current = window.setInterval(() => {
          el.scrollLeft += dir * 16
        }, REPEAT_MS)
      }, HOLD_DELAY_MS)
    },
    [ref, stop]
  )

  return { ...ends, hold, stop }
}
