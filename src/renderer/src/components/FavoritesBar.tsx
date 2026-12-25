import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import type { DrawingKind } from '../../../shared/drawings'
import { KINDS } from '../lib/drawingKinds'
import { cleanFavorites, favoriteDigit, FAVORITES_PREF, GLYPH_FAV } from '../lib/drawFavorites'
import { keyOf, useShortcutsVersion } from '../lib/keymap'
import { glyphClass } from '../lib/stampGlyphs'
import { favoriteHint, shortKey } from '../lib/shortcutHints'
import { usePref } from '../lib/usePref'
import KeyHint from './KeyHint'

export const FAV_BAR_SHOWN_PREF = 'drawFavBarShown' // the ★ button of the toolbar shows or hides the bar
const POS_PREF = 'drawFavBarPos'
const COLS_PREF = 'drawFavBarCols'
const MARGIN = 8
const BTN = 26 // button size, px
const DEFAULT_COLS = 12
const SLOP = 8 // pixels a finger slides before it moves the bar instead of pressing a button

interface Pos {
  x: number
  y: number
}
interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

interface FavoritesBarProps {
  tool: string
  glyph: string
  onPick: (kind: DrawingKind) => void
  onPickGlyph: (glyph: string) => void
}

// Floating bar of the favorite drawing tools (★ in the toolbar menus). Movable by its grip (a finger: anywhere on it), inside the chart area; the place is remembered, a
// double-click on the grip puts it back at the top of the chart. The handle on its right edge sets how many buttons
// a row holds (one: a vertical bar); the others go on the next rows. A double-click on it goes back to 12.
function FavoritesBar({
  tool,
  glyph,
  onPick,
  onPickGlyph
}: FavoritesBarProps): React.JSX.Element | null {
  const [favorites, setFavorites] = usePref<string[]>(FAVORITES_PREF, [])
  const [dragKind, setDragKind] = useState<string | null>(null)
  const [overKind, setOverKind] = useState<string | null>(null)
  const [saved, setSaved] = usePref<Pos | null>(POS_PREF, null)
  const [drag, setDrag] = useState<Pos | null>(null)
  const [home, setHome] = useState<Pos | null>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 200, h: 36 })
  const [savedCols, setSavedCols] = usePref<number>(COLS_PREF, DEFAULT_COLS)
  const [dragCols, setDragCols] = useState<number | null>(null)
  useShortcutsVersion() // the tooltips name the keys
  const list = cleanFavorites(favorites)
  const hasItems = list.length > 0

  useEffect(() => {
    const el = barRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.offsetWidth, h: el.offsetHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [hasItems])

  // The chart area, followed as panels open, close or get resized; default place: centered at its top
  const [area, setArea] = useState<Rect | null>(null)
  useEffect(() => {
    if (list.length === 0) return
    const el = document.querySelector('.chart-area')
    if (!el) return
    const place = (): void => {
      const r = el.getBoundingClientRect()
      setArea({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })
      setHome({ x: r.left + (r.width - size.w) / 2, y: r.top + MARGIN })
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    window.addEventListener('resize', place)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [list.length, size.w])

  if (list.length === 0) return null

  // Inside the chart area: never over the side panels or under the top bar (its grip could no longer be reached)
  const clamp = (p: Pos): Pos => {
    const a = area ?? { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
    return {
      x: Math.max(a.left, Math.min(a.right - size.w, p.x)),
      y: Math.max(a.top, Math.min(a.bottom - size.h, p.y))
    }
  }
  const pos = clamp(drag ?? saved ?? home ?? { x: 300, y: 80 })
  const colsOf = (n: unknown): number =>
    Math.max(1, Math.min(list.length, Math.round(Number.isFinite(n) ? Number(n) : DEFAULT_COLS)))
  const cols = colsOf(dragCols ?? savedCols)

  // Right edge: drag sideways to put more or fewer buttons on a row
  const onResize = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const startX = e.clientX
    const start = cols
    const id = e.pointerId
    e.currentTarget.setPointerCapture(id)
    let last = start
    const move = (ev: PointerEvent): void => {
      if (ev.pointerId !== id) return
      last = colsOf(start + (ev.clientX - startX) / BTN)
      setDragCols(last)
    }
    const up = (ev: PointerEvent): void => {
      if (ev.pointerId !== id) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      setSavedCols(last)
      setDragCols(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  // Moving the bar: the mouse by its grip; a finger anywhere on it (not the right edge), once it has slid a few
  // pixels (a short tap still presses the button under it). The listeners sit on the window and the bar captures the
  // touch only once it moves, the same way as the drawing bar (ScrollStrip), which a phone browser follows.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    const target = e.target as HTMLElement
    if (target.closest('.fav-resize')) return
    const touch = e.pointerType === 'touch'
    if (!touch && !target.closest('.fav-grip')) return
    if (!touch) e.preventDefault()
    const bar = e.currentTarget
    const id = e.pointerId
    const start = { x: e.clientX, y: e.clientY }
    const from = pos
    let moving = !touch
    let last = pos
    if (moving) bar.setPointerCapture(id)
    const move = (ev: PointerEvent): void => {
      if (ev.pointerId !== id) return
      const dx = ev.clientX - start.x
      const dy = ev.clientY - start.y
      if (!moving) {
        if (Math.hypot(dx, dy) < SLOP) return
        moving = true
        bar.setPointerCapture(id)
      }
      last = clamp({ x: from.x + dx, y: from.y + dy })
      setDrag(last)
    }
    const end = (ev: PointerEvent): void => {
      if (ev.pointerId !== id) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      if (!moving) return
      setSaved(last)
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  // Drag a button onto another one to put it in that place
  const moveTo = (target: string): void => {
    if (!dragKind || dragKind === target) return
    const rest = list.filter((k) => k !== dragKind)
    const at = rest.indexOf(target) + (list.indexOf(dragKind) < list.indexOf(target) ? 1 : 0)
    setFavorites([...rest.slice(0, at), dragKind, ...rest.slice(at)])
  }
  // Where the dragged button lands: after the target when it moves right, before it when it moves left
  const dropMark = (k: string): string =>
    !dragKind || overKind !== k || dragKind === k
      ? ''
      : list.indexOf(dragKind) < list.indexOf(k)
        ? ' drop-after'
        : ' drop-before'

  return createPortal(
    <div
      className="fav-bar"
      ref={barRef}
      style={{ left: pos.x, top: pos.y }}
      aria-label={t('favBarTitle')}
      onPointerDown={onPointerDown}
    >
      <div
        className="fav-grip"
        title={`${t('favBarMove')}. ${t('favBarReset')}`}
        onDoubleClick={() => setSaved(null)}
      >
        ⋮⋮
      </div>
      <div className="fav-grid" style={{ gridTemplateColumns: `repeat(${cols}, ${BTN}px)` }}>
        {list.map((k, i) => {
          const g = k.startsWith(GLYPH_FAV) ? k.slice(GLYPH_FAV.length) : null
          const kind = k as DrawingKind
          const digit = favoriteDigit(i)
          const on = g !== null ? tool === 'symbol' && glyph === g : tool === k
          return (
            <button
              key={k}
              type="button"
              className={
                'sidebar-btn fav-btn' +
                (on ? ' active' : '') +
                (dragKind === k ? ' dragging' : '') +
                dropMark(k)
              }
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', k) // Firefox starts no drag without data
                setDragKind(k)
              }}
              onDragOver={(e) => {
                if (!dragKind) return
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                if (overKind !== k) setOverKind(k)
              }}
              onDragLeave={() => setOverKind((o) => (o === k ? null : o))}
              onDrop={(e) => {
                e.preventDefault()
                moveTo(k)
                setOverKind(null)
              }}
              onDragEnd={() => {
                setDragKind(null)
                setOverKind(null)
              }}
              title={`${favoriteHint(g !== null ? `${t('kindSymbol')} ${g}` : t(KINDS[kind].label), k, digit)}. ${t('favBarRemove')}`}
              aria-label={g ?? t(KINDS[kind].label)}
              onClick={() => (g !== null ? onPickGlyph(g) : onPick(kind))}
              onContextMenu={(e) => {
                e.preventDefault()
                setFavorites(list.filter((x) => x !== k))
              }}
            >
              {g !== null || k === 'symbol' ? (
                <span className={glyphClass(g ?? glyph)}>{g ?? glyph}</span>
              ) : (
                KINDS[kind].icon
              )}
              {digit !== null && <KeyHint label={shortKey(keyOf(`fav:${digit}`))} />}
            </button>
          )
        })}
      </div>
      <div
        className="fav-resize"
        title={t('favBarResize')}
        onPointerDown={onResize}
        onDoubleClick={() => setSavedCols(DEFAULT_COLS)}
      />
    </div>,
    document.body
  )
}

export default FavoritesBar
