import { useCallback, useEffect, useRef, useState } from 'react'

interface ScrollStripProps {
  axis: 'x' | 'y'
  bleed: 'down' | 'left' | 'right' // side the menus of the bar open towards: they stay visible when it scrolls
  className?: string
  trackClassName?: string
  children: React.ReactNode
  backTitle: string // tooltip of the arrow towards the start (up / left)
  forwardTitle: string // tooltip of the arrow towards the end (down / right)
}

const STEP = 48 // pixels per wheel notch or per click
const REPEAT_MS = 60
const SLOP = 8 // pixels a finger moves before it scrolls the bar instead of pressing a button

// A bar whose content is wider (or taller) than the room it has, which happens with a big interface scale:
// the mouse wheel moves it (the side wheel for a horizontal bar) and small triangles appear at the ends that
// can still be reached. The content is moved with a transform, not with a native scrollbar, so that the menus
// opening from the buttons are not cut at the edge.
function ScrollStrip({
  axis,
  bleed,
  className = '',
  trackClassName = '',
  children,
  backTitle,
  forwardTitle
}: ScrollStripProps): React.JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState(0)
  const [max, setMax] = useState(0)
  const maxRef = useRef(0)
  const timerRef = useRef<number | null>(null)

  const measure = useCallback((): void => {
    const box = boxRef.current
    const track = trackRef.current
    if (!box || !track) return
    // Both sizes from the screen rectangles, turned into the track's own pixels (those of the transform) by the
    // ratio of its rectangle to its layout size: under the CSS zoom of the bar (interface scale) a browser may give
    // clientWidth and offsetWidth in different units, and the last button then stayed partly out of reach.
    const tr = track.getBoundingClientRect()
    const br = box.getBoundingClientRect()
    const layout = axis === 'x' ? track.offsetWidth : track.offsetHeight
    const shown = axis === 'x' ? tr.width : tr.height
    const ratio = layout > 0 && shown > 0 ? shown / layout : 1
    const view = axis === 'x' ? br.width : br.height
    const next = Math.max(0, Math.ceil((shown - view) / ratio))
    maxRef.current = next
    setMax(next)
    setOffset((o) => Math.min(o, next))
  }, [axis])

  useEffect(() => {
    measure()
    const ro = new ResizeObserver(measure)
    if (boxRef.current) ro.observe(boxRef.current)
    if (trackRef.current) ro.observe(trackRef.current)
    return () => ro.disconnect()
  }, [measure])

  const scrollBy = useCallback(
    (d: number): void => setOffset((o) => Math.max(0, Math.min(maxRef.current, o + d))),
    []
  )
  const stop = useCallback((): void => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current)
    timerRef.current = null
  }, [])
  useEffect(() => stop, [stop])
  // Holding an arrow keeps moving. The release is heard on the window: at the end of the bar the arrow is gone before it,
  // and the bar then kept pulling against the finger
  const hold = (d: number): void => {
    scrollBy(d)
    stop()
    window.addEventListener('mouseup', stop, { once: true })
    timerRef.current = window.setInterval(() => scrollBy(d / 2), REPEAT_MS)
  }

  const onWheel = (e: React.WheelEvent): void => {
    if (maxRef.current <= 0) return
    // vertical bar: the wheel; horizontal bar: the side wheel (or Shift + wheel)
    const delta = axis === 'y' ? e.deltaY : e.deltaX !== 0 ? e.deltaX : e.shiftKey ? e.deltaY : 0
    if (delta !== 0) scrollBy(delta > 0 ? STEP : -STEP)
  }

  // A finger slid along the bar moves it (phone, tablet). Past a few pixels the bar captures the touch: the button
  // under the finger then gets no click, a short tap still presses it.
  const offsetRef = useRef(0)
  offsetRef.current = offset
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.pointerType !== 'touch' || maxRef.current <= 0) return
    stop()
    const box = e.currentTarget
    const id = e.pointerId
    const at = (ev: { clientX: number; clientY: number }): number =>
      axis === 'x' ? ev.clientX : ev.clientY
    const start = at(e)
    const from = offsetRef.current
    let moving = false
    const move = (ev: PointerEvent): void => {
      if (ev.pointerId !== id) return
      const d = start - at(ev)
      if (!moving) {
        if (Math.abs(d) < SLOP) return
        moving = true
        box.setPointerCapture(id)
      }
      setOffset(Math.max(0, Math.min(maxRef.current, Math.round(from + d))))
    }
    const end = (ev: PointerEvent): void => {
      if (ev.pointerId !== id) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  const canBack = max > 0 && offset > 0
  const canForward = max > 0 && offset < max
  const arrow = (dir: -1 | 1, glyph: string, cls: string, title: string): React.JSX.Element => (
    <button
      type="button"
      className={'scroll-btn ' + cls}
      title={title}
      aria-label={title}
      tabIndex={-1}
      onMouseDown={() => hold(dir * STEP)}
      onMouseLeave={stop}
    >
      {glyph}
    </button>
  )

  return (
    <div
      className={`scroll-strip scroll-${axis} bleed-${bleed}${max > 0 ? ' scrolling' : ''} ${className}`}
      ref={boxRef}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
    >
      <div
        className={'scroll-track ' + trackClassName}
        ref={trackRef}
        // no transform at rest: it would make this bar a stacking context, and its menus would be trapped inside it
        style={
          offset > 0
            ? { transform: axis === 'x' ? `translateX(${-offset}px)` : `translateY(${-offset}px)` }
            : undefined
        }
      >
        {children}
      </div>
      {canBack &&
        (axis === 'y'
          ? arrow(-1, '▲', 'scroll-up', backTitle)
          : arrow(-1, '◀', 'scroll-left', backTitle))}
      {canForward &&
        (axis === 'y'
          ? arrow(1, '▼', 'scroll-down', forwardTitle)
          : arrow(1, '▶', 'scroll-right', forwardTitle))}
    </div>
  )
}

export default ScrollStrip
