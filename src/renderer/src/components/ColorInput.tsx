import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useDismiss } from '../lib/useDismiss'
import { useKeepInView } from '../lib/useKeepInView'

// Colour button with its own palette. A second click on the button (or anywhere else, or Escape) closes the palette,
// which the native colour input of the browser does not do. The palette is drawn at the end of the page (portal,
// fixed position): it opens in front of everything, never cut by a scrolling settings window.

function hsl(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const f = (n: number): string => {
    const k = (n + h / 30) % 12
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)))
    return Math.round(255 * c)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

// shown behind a see-through colour
const CHECKER = 'repeating-conic-gradient(#808080 0% 25%, #c0c0c0 0% 50%)'

const HUES = [0, 25, 48, 120, 170, 195, 215, 260, 290, 330]
const LIGHTNESS = [88, 72, 56, 42, 30, 20]
const GRAYS = [
  '#ffffff',
  '#e0e3eb',
  '#b2b5be',
  '#9598a1',
  '#787b86',
  '#5d606b',
  '#434651',
  '#2a2e39',
  '#131722',
  '#000000'
]

// '#rrggbb', '#rrggbbaa' or 'rgba(r,g,b,a)' -> base colour '#rrggbb' + opacity in percent (null when unreadable)
function splitColor(c: string): { rgb: string; pct: number } | null {
  const hex = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(c.trim())
  if (hex)
    return {
      rgb: '#' + hex[1].toLowerCase(),
      pct: hex[2] ? Math.round((parseInt(hex[2], 16) / 255) * 100) : 100
    }
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(c.trim())
  if (!m) return null
  const to2 = (v: string): string => Math.min(255, Number(v)).toString(16).padStart(2, '0')
  const a = m[4] === undefined ? 1 : Math.min(1, Number(m[4]))
  return { rgb: `#${to2(m[1])}${to2(m[2])}${to2(m[3])}`, pct: Math.round(a * 100) }
}

// Base colour + opacity -> '#rrggbb' when opaque, '#rrggbbaa' otherwise
const joinColor = (rgb: string, pct: number): string =>
  pct >= 100
    ? rgb
    : rgb +
      Math.round((Math.max(0, pct) / 100) * 255)
        .toString(16)
        .padStart(2, '0')

function buildPalette(): string[] {
  const rows: string[] = [...GRAYS]
  for (const l of LIGHTNESS) for (const h of HUES) rows.push(hsl(h, h === 0 && l > 80 ? 70 : 78, l))
  return rows
}

interface ColorInputProps {
  value: string
  onChange: (value: string) => void
  className?: string
  title?: string
  align?: 'left' | 'right' | 'side' // left: under the button, towards the right; right: towards the left; side: beside
  alpha?: boolean // opacity slider; the value becomes #rrggbbaa below 100 %
  disabled?: boolean
}

function ColorInput({
  value,
  onChange,
  className,
  title,
  align = 'left',
  alpha = false,
  disabled
}: ColorInputProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [hex, setHex] = useState(value)
  const [place, setPlace] = useState<CSSProperties>({})
  const wrapRef = useRef<HTMLSpanElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const palette = useMemo(buildPalette, [])

  const parts = splitColor(value)
  const pct = alpha ? (parts?.pct ?? 100) : 100
  const base = parts?.rgb ?? value

  useEffect(() => setHex(value), [value])

  useDismiss([wrapRef, popRef], open, () => setOpen(false))
  useKeepInView(popRef, open)

  const toggle = (): void => {
    const r = wrapRef.current?.getBoundingClientRect()
    if (!open && r)
      setPlace(
        align === 'side'
          ? { left: r.right + 6, top: r.top }
          : align === 'right'
            ? { right: window.innerWidth - r.right, top: r.bottom + 4 }
            : { left: r.left, top: r.bottom + 4 }
      )
    setOpen((o) => !o)
  }

  // a palette colour keeps the current opacity
  const pick = (c: string): void => {
    onChange(joinColor(c, pct))
    setOpen(false)
  }

  return (
    <span className="color-input" ref={wrapRef} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className={'color-btn ' + (className ?? '')}
        title={title}
        disabled={disabled}
        style={{
          background:
            pct < 100 ? `linear-gradient(${value}, ${value}), ${CHECKER} 0 0 / 8px 8px` : value
        }}
        onClick={toggle}
      />
      {open &&
        createPortal(
          <div
            className="color-pop"
            data-subpopup
            ref={popRef}
            style={place}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="color-grid">
              {palette.map((c, i) => (
                <button
                  key={i}
                  type="button"
                  className={'color-cell' + (c.toLowerCase() === base.toLowerCase() ? ' on' : '')}
                  style={{ background: c }}
                  onClick={() => pick(c)}
                />
              ))}
            </div>
            <div className="color-custom">
              <input
                className="color-hex"
                value={hex}
                spellCheck={false}
                maxLength={alpha ? 9 : 7}
                onChange={(e) => {
                  const v = e.target.value
                  setHex(v)
                  if (/^#[0-9a-fA-F]{6}$/.test(v) || (alpha && /^#[0-9a-fA-F]{8}$/.test(v)))
                    onChange(v)
                }}
              />
            </div>
            {alpha && (
              <div className="color-alpha">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={pct}
                  style={{ '--alpha-rgb': base } as CSSProperties}
                  onChange={(e) => onChange(joinColor(base, Number(e.target.value)))}
                />
                <span>{pct}%</span>
              </div>
            )}
          </div>,
          document.body
        )}
    </span>
  )
}

export default ColorInput
