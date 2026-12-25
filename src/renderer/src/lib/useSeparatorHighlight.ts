import { useEffect, useState, type RefObject } from 'react'

// The pane separators' hover / drag band, drawn by the app instead of the chart library: the library draws it inside
// the chart element, under the app's overlays (A / R / L / % buttons of the price axes, pane legends). This band is
// placed over them. The library's own band is made transparent (separatorHoverColor).

export interface SeparatorBand {
  top: number // px, from the top of the chart element
  height: number
}

// The library's separator handle: an absolute div with a row-resize cursor (lightweight-charts 5, pane-separator)
const isHandle = (el: EventTarget | null): el is HTMLElement =>
  el instanceof HTMLElement && el.style.cursor === 'row-resize' && el.style.position === 'absolute'

export function useSeparatorHighlight(
  containerRef: RefObject<HTMLDivElement | null>,
  enabled: boolean
): SeparatorBand | null {
  const [band, setBand] = useState<SeparatorBand | null>(null)
  useEffect(() => {
    const root = containerRef.current
    if (!root || !enabled) return
    let handle: HTMLElement | null = null
    let pressed = false
    const place = (): void => {
      if (!handle) return setBand(null)
      const r = handle.getBoundingClientRect()
      const base = root.getBoundingClientRect()
      setBand((b) => {
        const top = r.top - base.top
        return b && b.top === top && b.height === r.height ? b : { top, height: r.height }
      })
    }
    const over = (e: PointerEvent): void => {
      if (pressed || !isHandle(e.target)) return
      handle = e.target
      place()
    }
    const out = (e: PointerEvent): void => {
      if (pressed || e.target !== handle) return
      handle = null
      place()
    }
    const down = (e: PointerEvent): void => {
      if (e.target === handle) pressed = true
    }
    // while dragging, the separator follows the pointer (the panes are resized under it)
    const move = (): void => {
      if (pressed) requestAnimationFrame(place)
    }
    const up = (e: PointerEvent): void => {
      if (!pressed) return
      pressed = false
      // the band stays while the pointer is still on the separator
      requestAnimationFrame(() => {
        const under = document.elementFromPoint(e.clientX, e.clientY)
        if (under !== handle) handle = null
        place()
      })
    }
    root.addEventListener('pointerover', over)
    root.addEventListener('pointerout', out)
    root.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      root.removeEventListener('pointerover', over)
      root.removeEventListener('pointerout', out)
      root.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setBand(null)
    }
  }, [containerRef, enabled])
  return band
}
