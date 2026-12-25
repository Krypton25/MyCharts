import { useEffect, useRef, type RefObject } from 'react'

// Escape closes one thing at a time, the last one opened: a palette before the window it is in, a menu before the
// enlarged chart behind it. The key is caught on the document, after the text fields (a rename box keeps its own
// Escape with stopPropagation) and before the listeners of the window (drawing tools, App).
const opened: { close: () => void }[] = []
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || opened.length === 0) return
  e.stopPropagation()
  opened[opened.length - 1].close()
})

export function useEscape(active: boolean, onEscape: () => void): void {
  const close = useRef(onEscape)
  useEffect(() => {
    close.current = onEscape
  })
  useEffect(() => {
    if (!active) return
    const entry = { close: () => close.current() }
    opened.push(entry)
    return () => {
      opened.splice(opened.indexOf(entry), 1)
    }
  }, [active])
}

// Closes a menu, popup or picker on a press (mouse, finger or pen: pointerdown, since a touch on the chart sends no
// mousedown) outside `ref` and on Escape, while `active`.
// Several refs: a press inside any of them keeps it open (a popup drawn in a portal, away from its button).
// A press inside a child picker drawn in a portal (marked data-subpopup, the colour palette) does not close the
// window behind it: that picker is part of it, though it sits outside in the page.
export function useDismiss(
  ref: RefObject<HTMLElement | null> | RefObject<HTMLElement | null>[],
  active: boolean,
  onClose: () => void
): void {
  const latest = useRef({ ref, onClose })
  useEffect(() => {
    latest.current = { ref, onClose }
  })
  useEscape(active, onClose)
  useEffect(() => {
    if (!active) return
    const onDown = (e: PointerEvent): void => {
      const { ref: r, onClose: close } = latest.current
      const els = (Array.isArray(r) ? r : [r])
        .map((x) => x.current)
        .filter((el): el is HTMLElement => el !== null)
      const target = e.target instanceof Node ? e.target : null
      if (!target || els.length === 0 || els.some((el) => el.contains(target))) return
      const sub = target instanceof Element ? target.closest('[data-subpopup]') : null
      if (sub && !els.some((el) => el.contains(sub))) return
      close()
    }
    window.addEventListener('pointerdown', onDown, true) // capture: a drawing tool keeps the presses of the chart
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [active])
}
