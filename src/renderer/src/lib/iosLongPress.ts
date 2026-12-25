// Safari on iPhone and iPad sends no `contextmenu` event on a long press (Chrome and Firefox on Android do), so the menus
// of the watchlist rows, sections and lists could not be opened there. This makes the event up, for the web client only.
// It is a PointerEvent, like the browser's own: the chart tells it from the menu of its double tap (useTouchGestures).

const HOLD_MS = 500
const SLOP_PX = 10
const NATIVE = 'input, textarea, select, a, [contenteditable]' // Safari's own long press is useful there

export const isIos = (): boolean =>
  /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) // an iPad says it is a Mac

export function installIosLongPress(): void {
  let timer = 0
  let start: { x: number; y: number } | null = null
  let fired = false
  const stop = (): void => {
    window.clearTimeout(timer)
    start = null
  }
  const onStart = (e: TouchEvent): void => {
    stop()
    fired = false
    const target = e.target
    if (e.touches.length !== 1 || !(target instanceof Element) || target.closest(NATIVE)) return
    const { clientX, clientY } = e.touches[0]
    start = { x: clientX, y: clientY }
    timer = window.setTimeout(() => {
      const menu = new PointerEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        button: 2,
        pointerType: 'touch'
      })
      fired = !target.dispatchEvent(menu) // false: something answered it
    }, HOLD_MS)
  }
  const onMove = (e: TouchEvent): void => {
    if (!start) return
    const { clientX, clientY } = e.touches[0]
    if (Math.hypot(clientX - start.x, clientY - start.y) > SLOP_PX) stop()
  }
  const onEnd = (e: TouchEvent): void => {
    stop()
    if (fired && e.cancelable) e.preventDefault() // no click on the row, or on the menu now under the finger
    fired = false
  }
  window.addEventListener('touchstart', onStart, { capture: true, passive: true })
  window.addEventListener('touchmove', onMove, { capture: true, passive: true })
  window.addEventListener('touchend', onEnd, { capture: true, passive: false })
  window.addEventListener('touchcancel', stop, { capture: true })
}
