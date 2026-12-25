import {
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject
} from 'react'
import { viewTop } from './viewport'

const KEEP_VISIBLE = 60 // pixels of the window that must stay on screen
const remembered = new Map<string, { x: number; y: number }>() // where each named window was left (this session)

// Makes a window movable by its title bar (drag and drop). `ref` = the window element,
// `handleProps` go on the title bar, `style` on the window. With a `memoryKey`, the window reopens where it was left.
export function useDraggable(
  ref: RefObject<HTMLElement | null>,
  memoryKey?: string
): {
  style: CSSProperties
  handleProps: { onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void }
} {
  const [offset, setOffsetState] = useState(
    () => (memoryKey && remembered.get(memoryKey)) || { x: 0, y: 0 }
  )
  const setOffset = (o: { x: number; y: number }): void => {
    if (memoryKey) remembered.set(memoryKey, o)
    setOffsetState(o)
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>): void => {
    if (
      e.button !== 0 ||
      (e.target as HTMLElement).closest('button, input, select, textarea, a, label')
    )
      return
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const start = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y }
    const handle = e.currentTarget
    // never under the top bar (unless the window already started there)
    const minTop = Math.min(viewTop(), rect.top)
    handle.setPointerCapture(e.pointerId)
    e.preventDefault() // no text selection while dragging

    const onMove = (ev: PointerEvent): void => {
      // The window can leave the screen only partly: its title bar stays reachable
      const left = Math.min(
        window.innerWidth - KEEP_VISIBLE,
        Math.max(KEEP_VISIBLE - rect.width, rect.left + ev.clientX - start.x)
      )
      const top = Math.min(
        window.innerHeight - 40,
        Math.max(minTop, rect.top + ev.clientY - start.y)
      )
      setOffset({ x: start.ox + left - rect.left, y: start.oy + top - rect.top })
    }
    const onUp = (): void => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  }

  return {
    style: { transform: `translate(${offset.x}px, ${offset.y}px)` },
    handleProps: { onPointerDown }
  }
}
