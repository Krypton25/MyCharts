import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import {
  CROSSHAIR_COLOR,
  CROSSHAIR_LABEL,
  PREV_CLOSE_COLOR,
  type Appearance
} from '../lib/appearance'
import { GRID_STYLES } from '../lib/appearanceItems'
import { CHART_COLORS } from '../lib/chartTheme'
import {
  sameLook,
  styleRows,
  type StyleLook,
  type StyleRow,
  type StyleTemplate
} from '../lib/styleTemplates'
import { useKeepInView } from '../lib/useKeepInView'
import ConfirmButton, { DeleteButton } from './ConfirmButton'

// Size of a preview; the price axis is the strip on its right, an indicator pane the strip at its bottom
const W = 144
const H = 88
const PLOT_W = 122
const PANE_H = 68
// Bars of the preview: open, high, low, close from 0 (lowest) to 1 (highest)
const BARS = [
  [0.1, 0.3, 0, 0.24],
  [0.24, 0.46, 0.18, 0.4],
  [0.4, 0.47, 0.2, 0.26],
  [0.26, 0.62, 0.22, 0.56],
  [0.56, 0.78, 0.5, 0.72],
  [0.72, 0.76, 0.46, 0.52],
  [0.52, 0.6, 0.36, 0.42],
  [0.42, 0.84, 0.38, 0.8],
  [0.8, 1, 0.74, 0.94],
  [0.94, 0.97, 0.7, 0.78]
]
const isUp = (a: Appearance, i: number): boolean =>
  BARS[i][3] >= (a.byPrevClose && i > 0 ? BARS[i - 1][3] : BARS[i][0])
const PREV_CLOSE = 0.6
const VOLUMES = [5, 8, 6, 11, 9, 7, 5, 12, 10, 7]
const CROSS_X = 36 // the crosshair of the preview
const CROSS_Y = 52
const LAST_CLOSE = BARS[BARS.length - 1][3]

// A small chart drawn with the options of a style: background, grid, ticker watermark, candles, separator, axis
export function StylePreview({
  look,
  ticker
}: {
  look: StyleLook
  ticker: string
}): React.JSX.Element {
  const { appearance: a, theme, invert } = look
  const c = CHART_COLORS[theme]
  const top = (PANE_H * a.marginTop) / 100
  const room = PANE_H - top - (PANE_H * a.marginBottom) / 100
  const y = (v: number): number => top + (invert ? v : 1 - v) * room
  const step = (PLOT_W * (1 - a.marginRight / 100)) / BARS.length
  const body = step * 0.62
  const grid = {
    stroke: a.gridColor || c.border,
    strokeWidth: 0.7,
    strokeDasharray: GRID_STYLES.find((s) => s.value === a.gridStyle)?.dash
  }
  const lastColor = isUp(a, BARS.length - 1) ? a.upColor : a.downColor
  return (
    <svg className="stl-svg" viewBox={`0 0 ${W} ${H}`} aria-hidden>
      <rect width={W} height={H} fill={c.background} />
      {a.grid &&
        a.gridLines !== 'horz' &&
        [20, 50, 80, 110].map((x) => <line key={x} x1={x} x2={x} y1="0" y2={H} {...grid} />)}
      {a.grid &&
        a.gridLines !== 'vert' &&
        [14, 32, 50].map((gy) => <line key={gy} x1="0" x2={PLOT_W} y1={gy} y2={gy} {...grid} />)}
      {a.daySeparators && (
        <path d={`M65 0V${H}`} stroke={c.text} strokeOpacity="0.45" strokeDasharray="2 2" />
      )}
      {a.watermark && (
        <text
          x={PLOT_W / 2}
          y={PANE_H / 2 + 6}
          textAnchor="middle"
          fontSize={Math.min(20, (PLOT_W * 0.9) / (Math.max(ticker.length, 1) * 0.66))}
          fontWeight="700"
          fill={c.text}
          fillOpacity="0.28"
        >
          {ticker}
        </text>
      )}
      {BARS.map(([open, high, low, close], i) => {
        const up = isUp(a, i)
        const x = step * (i + 0.5)
        const color = up ? a.upColor : a.downColor
        const clear = up ? a.hollow : a.hollowDown
        const outline = a.candleBorders ? (up ? a.borderUpColor : a.borderDownColor) : color
        const [y1, y2] = [y(open), y(close)].sort((p, q) => p - q)
        const [w1, w2] = [y(high), y(low)].sort((p, q) => p - q)
        return (
          <g key={i}>
            {a.wicks && (
              <path
                d={`M${x} ${w1}V${y1}M${x} ${y2}V${w2}`}
                stroke={(up ? a.wickUpColor : a.wickDownColor) || color}
              />
            )}
            <rect
              x={x - body / 2}
              y={y1}
              width={body}
              height={Math.max(1, y2 - y1)}
              fill={clear ? 'none' : color}
              stroke={a.candleBorders || clear ? outline : 'none'}
            />
          </g>
        )
      })}
      {BARS.map((_, i) => (
        <rect
          key={i}
          x={step * (i + 0.5) - body / 2}
          y={PANE_H - VOLUMES[i]}
          width={body}
          height={VOLUMES[i]}
          fill={isUp(a, i) ? a.volUpColor || a.upColor : a.volDownColor || a.downColor}
          fillOpacity="0.4"
        />
      ))}
      <path
        d={`M${CROSS_X} 0V${H}M0 ${CROSS_Y}H${PLOT_W}`}
        stroke={a.crossColor || CROSSHAIR_COLOR}
        strokeWidth={a.crossWidth * 0.6}
        strokeDasharray={GRID_STYLES.find((s) => s.value === a.crossStyle)?.dash}
      />
      <rect
        x={PLOT_W + 1}
        y={CROSS_Y - 3.5}
        width={W - PLOT_W - 1}
        height="7"
        fill={a.crossLabelColor || CROSSHAIR_LABEL}
      />
      {(a.stTitle || a.stOhlc) && (
        <g fill={c.text}>
          {a.stTitle && <rect x="4" y="4" width="18" height="3" rx="1" />}
          {a.stOhlc && <rect x="25" y="4" width="26" height="3" rx="1" fillOpacity="0.5" />}
        </g>
      )}
      <path d="M0 81 18 76 36 82 54 74 72 80 90 73 122 78" fill="none" stroke="#2962ff" />
      {a.separator !== 'none' && (
        <line
          x2={W}
          y1={PANE_H}
          y2={PANE_H}
          stroke={a.separator === 'strong' ? c.text : c.border}
        />
      )}
      <line x1={PLOT_W} x2={PLOT_W} y2={H} stroke={c.border} />
      {[14, 32, 50].map((ly) => (
        <rect
          key={ly}
          x={PLOT_W + 5}
          y={ly - 1}
          width="11"
          height="2"
          fill={c.text}
          fillOpacity="0.55"
        />
      ))}
      {a.priceLine && (
        <line
          x2={PLOT_W}
          y1={y(LAST_CLOSE)}
          y2={y(LAST_CLOSE)}
          stroke={lastColor}
          strokeWidth={a.priceLineWidth * 0.7}
          strokeDasharray={GRID_STYLES.find((s) => s.value === a.priceLineStyle)?.dash}
        />
      )}
      {a.prevClose && (
        <line
          x2={PLOT_W}
          y1={y(PREV_CLOSE)}
          y2={y(PREV_CLOSE)}
          stroke={a.prevCloseColor || PREV_CLOSE_COLOR}
          strokeWidth={a.prevCloseWidth * 0.7}
          strokeDasharray={GRID_STYLES.find((s) => s.value === a.prevCloseStyle)?.dash}
        />
      )}
      {a.axisPrice && (
        <rect
          x={PLOT_W + 1}
          y={y(LAST_CLOSE) - 3.5}
          width={W - PLOT_W - 1}
          height="7"
          fill={lastColor}
        />
      )}
    </svg>
  )
}

function Row({ row }: { row: StyleRow }): React.JSX.Element {
  return (
    <>
      <dt>{row.label}</dt>
      <dd>
        {row.colors?.map((color, i) => (
          <span key={i} className="stl-chip" style={{ background: color }} />
        ))}
        {row.value}
      </dd>
    </>
  )
}

const DETAILS_W = 300
const GAP = 8

interface Hovered {
  tpl: StyleTemplate
  left: number
  top: number
}

// Card beside the menu with everything the template holds. Drawn at the end of the page: inside the menu, which
// scrolls, it would be cut.
function StyleDetails({ tpl, left, top }: Hovered): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  useKeepInView(ref)
  return createPortal(
    <div ref={ref} className="stl-details" style={{ left, top, width: DETAILS_W }}>
      <b>{tpl.name}</b>
      <dl>
        {styleRows(tpl.look).map((row) => (
          <Row key={row.label} row={row} />
        ))}
      </dl>
    </div>,
    document.body
  )
}

interface StyleTemplatesProps {
  templates: StyleTemplate[]
  current: StyleLook
  ticker: string // the symbol of the active chart, written in the previews that show the watermark
  onApply: (look: StyleLook) => void
  onOverwrite: (tpl: StyleTemplate) => void
  onDelete: (id: string) => void
}

// The saved styles as previews: a click applies one, the one in use is outlined
function StyleTemplates({
  templates,
  current,
  ticker,
  onApply,
  onOverwrite,
  onDelete
}: StyleTemplatesProps): React.JSX.Element {
  const [hovered, setHovered] = useState<Hovered | null>(null)
  const show = (tpl: StyleTemplate, el: HTMLElement): void => {
    const menu = (el.closest('.ct-pop') ?? el).getBoundingClientRect()
    const fits = menu.right + GAP + DETAILS_W <= window.innerWidth
    setHovered({
      tpl,
      left: fits ? menu.right + GAP : Math.max(GAP, menu.left - GAP - DETAILS_W),
      top: el.getBoundingClientRect().top
    })
  }
  const hide = (): void => setHovered(null)
  return (
    <div className="stl-grid">
      {templates.map((tpl) => {
        const on = sameLook(tpl.look, current)
        return (
          <div key={tpl.id} className="stl-card">
            <button
              type="button"
              className={'stl-apply' + (on ? ' on' : '')}
              aria-pressed={on}
              onClick={() => onApply(tpl.look)}
              onMouseEnter={(e) => show(tpl, e.currentTarget)}
              onMouseLeave={hide}
              onFocus={(e) => show(tpl, e.currentTarget)}
              onBlur={hide}
            >
              <StylePreview look={tpl.look} ticker={ticker} />
              <span className="stl-name">{tpl.name}</span>
            </button>
            <div className="stl-actions">
              <ConfirmButton
                label={t('tplOverwrite')}
                title={t('stlOverwriteTip')}
                disabled={on}
                onConfirm={() => onOverwrite(tpl)}
              />
              <DeleteButton
                onConfirm={() => {
                  hide()
                  onDelete(tpl.id)
                }}
              />
            </div>
          </div>
        )
      })}
      {hovered && <StyleDetails key={hovered.tpl.id} {...hovered} />}
    </div>
  )
}

export default StyleTemplates
