import { useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'

const EDGE_PX = 36 // pointer this close to the top / bottom (left / right) edge of the scrolled box: it scrolls
const MAX_STEP = 14 // pixels per frame at the very edge

// The nearest ancestor that scrolls along the axis (the list itself, or the panel around it)
export function scrollParent(el: Element | null, axis: 'x' | 'y'): HTMLElement | null {
  for (let n = el?.parentElement ?? null; n; n = n.parentElement) {
    const st = getComputedStyle(n)
    const overflow = axis === 'x' ? st.overflowX : st.overflowY
    const room = axis === 'x' ? n.scrollWidth > n.clientWidth : n.scrollHeight > n.clientHeight
    if (room && (overflow === 'auto' || overflow === 'scroll')) return n
  }
  return null
}

interface RowProps {
  'data-reorder-row': string
  onDragOver: (e: DragEvent<HTMLElement>) => void
  onDrop: (e: DragEvent<HTMLElement>) => void
}
interface HandleProps {
  draggable: boolean
  onDragStart: (e: DragEvent<HTMLElement>) => void
  onDragEnd: () => void
}
export interface DragReorder {
  rowProps: (id: string) => RowProps
  handleProps: (id: string) => HandleProps
  dropClass: (id: string) => string
  // A place that takes a dragged row without being one (a folder header): add zoneClass(id) to its className
  zoneProps: (id: string, onDropRow: (dragId: string) => void) => Omit<RowProps, 'data-reorder-row'>
  zoneClass: (id: string) => string
}

// Drag-and-drop reordering of a list (Object tree, watchlists). axis 'x' for a horizontal row (tabs).
// Put handleProps(id) on the grip, rowProps(id) on the row, and add dropClass(id) to the row's className.
// onReorder receives the ids in their new order, the id dragged and the row it was dropped on.
export function useDragReorder<T>(
  items: T[],
  getId: (item: T) => string,
  onReorder: (ids: string[], dragId: string, targetId: string) => void,
  axis: 'y' | 'x' = 'y'
): DragReorder {
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<{ id: string; after: boolean } | null>(null)
  const scrollerRef = useRef<HTMLElement | null>(null) // box that scrolls while dragging near its edge

  // While dragging, a pointer near an edge of the scrolled box scrolls it (faster closer to the edge)
  useEffect(() => {
    const box = scrollerRef.current
    if (dragId === null || !box) return
    let pointer: number | null = null
    let frame = 0
    const onOver = (e: globalThis.DragEvent): void => {
      pointer = axis === 'x' ? e.clientX : e.clientY
    }
    const tick = (): void => {
      frame = requestAnimationFrame(tick)
      if (pointer === null) return
      const r = box.getBoundingClientRect()
      const start = axis === 'x' ? r.left : r.top
      const end = axis === 'x' ? r.right : r.bottom
      const step = (dist: number): number => Math.ceil(MAX_STEP * (1 - Math.max(0, dist) / EDGE_PX))
      let delta = 0
      if (pointer < start + EDGE_PX && pointer > start - EDGE_PX) delta = -step(pointer - start)
      else if (pointer > end - EDGE_PX && pointer < end + EDGE_PX) delta = step(end - pointer)
      if (delta === 0) return
      if (axis === 'x') box.scrollLeft += delta
      else box.scrollTop += delta
    }
    frame = requestAnimationFrame(tick)
    document.addEventListener('dragover', onOver)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('dragover', onOver)
    }
  }, [dragId, axis])

  const reset = (): void => {
    setDragId(null)
    setOver(null)
  }

  const isAfter = (e: DragEvent<HTMLElement>): boolean => {
    const r = e.currentTarget.getBoundingClientRect()
    return axis === 'x' ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2
  }

  const rowProps = (id: string): RowProps => ({
    'data-reorder-row': '',
    onDragOver: (e: DragEvent<HTMLElement>): void => {
      if (dragId === null) return // not one of our drags
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      const after = isAfter(e)
      setOver((prev) => (prev && prev.id === id && prev.after === after ? prev : { id, after }))
    },
    onDrop: (e: DragEvent<HTMLElement>): void => {
      e.preventDefault()
      if (dragId !== null) {
        const ids = items.map(getId).filter((x) => x !== dragId)
        const target = ids.indexOf(id) // -1 when dropped on itself: nothing moves
        if (target >= 0) {
          ids.splice(target + (isAfter(e) ? 1 : 0), 0, dragId)
          onReorder(ids, dragId, id)
        }
      }
      reset()
    }
  })

  const handleProps = (id: string): HandleProps => ({
    draggable: true,
    onDragStart: (e: DragEvent<HTMLElement>): void => {
      const row = e.currentTarget.closest('[data-reorder-row]')
      if (row) e.dataTransfer.setDragImage(row, 12, 12) // the whole row follows the pointer
      scrollerRef.current = scrollParent(row ?? e.currentTarget, axis)
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', id)
      window.setTimeout(() => setDragId(id), 0) // changing the DOM inside dragstart can cancel the drag
    },
    onDragEnd: reset
  })

  // Classes of a row: the one being dragged, and the line showing where it would land
  const dropClass = (id: string): string => {
    let cls = ''
    if (dragId === id) cls += ' dragging'
    if (over && over.id === id && dragId !== id) cls += over.after ? ' drop-after' : ' drop-before'
    return cls
  }

  const zoneProps = (
    id: string,
    onDropRow: (dragId: string) => void
  ): Omit<RowProps, 'data-reorder-row'> => ({
    onDragOver: (e: DragEvent<HTMLElement>): void => {
      if (dragId === null) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setOver((prev) => (prev?.id === id ? prev : { id, after: false }))
    },
    onDrop: (e: DragEvent<HTMLElement>): void => {
      e.preventDefault()
      if (dragId !== null) onDropRow(dragId)
      reset()
    }
  })
  const zoneClass = (id: string): string => (dragId !== null && over?.id === id ? ' drop-into' : '')

  return { rowProps, handleProps, dropClass, zoneProps, zoneClass }
}
