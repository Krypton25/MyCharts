import { useEffect, useRef } from 'react'
import {
  MAX_TAB_BAR_H,
  MIN_TAB_BAR_H,
  PHONE_TAB_BAR_H,
  sanitizeBarHeight,
  TAB_BAR_H
} from '../../../shared/titleBar'
import { t } from '../i18n'
import { usePhone } from '../lib/usePhone'
import { useDraggedPref } from '../lib/usePref'

const DOUBLE_MS = 350
const STILL_PX = 3 // moved less than this: a click, not a drag

// The tab bar, with a bottom border that is dragged to resize it: its tabs grow and shrink with it (--tab-k in
// panels.css). A double click or double tap on the border brings back the usual height. Its children come from the app
// as they are, so a drag does not render them again.
export default function TabBar({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [saved, setSaved] = useDraggedPref<unknown>('tabBarHeight', null)
  const usual = usePhone() ? PHONE_TAB_BAR_H : TAB_BAR_H
  const height = sanitizeBarHeight(saved)
  const drag = useRef<{ y: number; from: number; zoom: number; moved: boolean } | null>(null)
  const lastClick = useRef(0)
  const shown = height ?? TAB_BAR_H

  useEffect(() => {
    if (!window.api.remote) window.api.app.titleBar({ height: shown }) // the buttons of the system
  }, [shown])

  const end = (e: React.PointerEvent): void => {
    const still = drag.current?.moved === false
    drag.current = null
    if (!still || e.type === 'pointercancel') return
    if (e.timeStamp - lastClick.current < DOUBLE_MS) setSaved(null)
    lastClick.current = e.timeStamp
  }

  return (
    <div
      className={'tabbar' + (window.api.remote ? '' : ' titlebar')}
      style={
        height === null
          ? undefined
          : ({ '--bar-h': `${height}px`, '--bar-k': height / usual } as React.CSSProperties)
      }
    >
      {children}
      <div
        className="tabbar-resize"
        title={t('tabBarResize')}
        onPointerDown={(e) => {
          const bar = e.currentTarget.parentElement
          if (e.button !== 0 || !e.isPrimary || !bar) return
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          const zoom = bar.getBoundingClientRect().height / bar.offsetHeight || 1
          drag.current = { y: e.clientY, from: bar.offsetHeight, zoom, moved: false }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !e.isPrimary) return
          const by = (e.clientY - d.y) / d.zoom
          if (!d.moved && Math.abs(by) < STILL_PX) return
          d.moved = true
          setSaved(Math.round(Math.min(MAX_TAB_BAR_H, Math.max(MIN_TAB_BAR_H, d.from + by))))
        }}
        onPointerUp={end}
        onPointerCancel={end}
      />
    </div>
  )
}
