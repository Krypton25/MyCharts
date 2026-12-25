import { useLayoutEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { useEscape } from '../lib/useDismiss'
import { useDraggable } from '../lib/useDraggable'
import { viewHeight, viewTop } from '../lib/viewport'

const MARGIN = 8

const heightLimit = (): number => Math.max(120, viewHeight() - 2 * MARGIN - viewTop())

interface Props {
  title: string
  anchor: { x: number; y: number } // where it opens (the button that was clicked), in window coordinates
  onClose: () => void
  children: React.ReactNode
}

// Small settings window above everything else: opens next to what was clicked, always fully inside the app window,
// can be moved by its title bar.
function FloatingWindow({ title, anchor, onClose, children }: Props): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useDraggable(ref)
  useEscape(true, onClose)
  // The height limit counts from the start: the scroll bar it brings is part of the width measured below
  const [pos, setPos] = useState(() => ({
    left: anchor.x,
    top: anchor.y,
    maxHeight: heightLimit()
  }))

  // Once its size is known: shift it so that the right and bottom edges stay inside the window, the top below the top bar
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const left = Math.max(MARGIN, Math.min(anchor.x, window.innerWidth - MARGIN - r.width))
    const above = viewTop() + MARGIN
    const maxHeight = heightLimit()
    const top = Math.max(
      above,
      Math.min(anchor.y, viewHeight() - MARGIN - Math.min(r.height, maxHeight))
    )
    setPos({ left, top, maxHeight })
  }, [anchor.x, anchor.y])

  return (
    <div
      className="float-win"
      ref={ref}
      style={{
        left: pos.left,
        top: pos.top,
        maxHeight: pos.maxHeight,
        ...drag.style
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') e.stopPropagation() // Delete / Backspace must not reach the drawing shortcuts
      }}
    >
      <div className="float-win-head drag-handle" {...drag.handleProps}>
        <span>{title}</span>
        <button className="ds-close" onClick={onClose} aria-label={t('close')}>
          ✕
        </button>
      </div>
      <div className="float-win-body">{children}</div>
    </div>
  )
}

export default FloatingWindow
