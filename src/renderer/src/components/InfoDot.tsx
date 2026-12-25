import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { useDismiss } from '../lib/useDismiss'
import { useKeepInView } from '../lib/useKeepInView'

// Small ⓘ next to a control. A native tooltip (title) does not show on a <select> once its list is open, so the
// explanation opens in a card instead. The card is drawn at the end of the page, fixed to the screen: that way it
// passes over the charts and the panels instead of being cut by the box it lives in.
function InfoDot({
  text,
  align = 'left'
}: {
  text: string | string[]
  align?: 'left' | 'right'
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ left: 0, top: 0 })
  const btnRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const lines = Array.isArray(text) ? text : [text]
  useKeepInView(popRef, open)

  useDismiss([btnRef, popRef], open, () => setOpen(false))
  // The card is fixed to the screen: anything that moves what it points at (scrolling a panel, dragging a floating
  // window, resizing) leaves it behind, so it closes instead.
  useEffect(() => {
    if (!open) return
    const close = (e: Event): void => {
      if (!(e.target instanceof Node) || !popRef.current?.contains(e.target)) setOpen(false)
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  const toggle = (): void => {
    const r = btnRef.current?.getBoundingClientRect()
    if (r) setPos({ left: align === 'right' ? r.right - 300 : r.left, top: r.bottom + 4 })
    setOpen((v) => !v)
  }

  return (
    <>
      <button
        type="button"
        ref={btnRef}
        className={'info-btn' + (open ? ' on' : '')}
        title={t('infoShow')}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          toggle()
        }}
      >
        i
      </button>
      {open &&
        createPortal(
          <div
            ref={popRef}
            className="info-pop"
            data-subpopup
            style={{ left: pos.left, top: pos.top }}
            onClick={(e) => e.stopPropagation()}
          >
            {lines.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>,
          document.body
        )}
    </>
  )
}

export default InfoDot
