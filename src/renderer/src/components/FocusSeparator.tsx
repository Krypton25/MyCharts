import { useRef } from 'react'

const MIN_PANE_PX = 30 // as the chart library

// The border between the price pane and the focused indicator pane. The library's own borders resize the two panes they
// separate, folded ones included, which brought those back on screen: they are off during a focus.
export default function FocusSeparator({
  top,
  color,
  heights,
  onResize,
  onDone
}: {
  top: number
  color: string
  heights: { price: number; focus: number } // px
  onResize: (ratio: number) => void // height of the focused pane, beside a price pane of 1
  onDone: (ratio: number) => void
}): React.JSX.Element {
  const drag = useRef<{ y: number; price: number; total: number; ratio: number | null } | null>(
    null
  )
  const end = (): void => {
    const ratio = drag.current?.ratio
    drag.current = null
    if (typeof ratio === 'number') onDone(ratio)
  }
  return (
    <div
      className="focus-separator"
      style={{ top, '--band': color } as React.CSSProperties}
      onPointerDown={(e) => {
        const total = heights.price + heights.focus
        if (e.button !== 0 || !e.isPrimary || total < MIN_PANE_PX * 2) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { y: e.clientY, price: heights.price, total, ratio: null }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || !e.isPrimary) return
        const wanted = d.price + e.clientY - d.y
        const price = Math.max(MIN_PANE_PX, Math.min(d.total - MIN_PANE_PX, wanted))
        d.ratio = (d.total - price) / price
        onResize(d.ratio)
      }}
      onPointerUp={end}
      onPointerCancel={end}
    />
  )
}
