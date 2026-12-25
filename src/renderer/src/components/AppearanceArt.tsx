import type { ChartColors } from '../lib/chartTheme'
import type { GridLines, SeparatorLook } from '../lib/appearance'
import type { PriceScaleKind } from '../lib/priceScale'

// The small pictures of Settings > Appearance

// Heights of the small candles drawn in a preset (up, down, up...)
const PREVIEW = [10, 14, 8, 16, 12, 18]

interface PresetPreviewProps {
  up: string
  down: string
  borderUp?: string // '' or absent: no border
  borderDown?: string
  hollow?: boolean // up candles
  hollowDown?: boolean
}

// A few small candles in the colours and look given (presets)
export function PresetPreview({
  up,
  down,
  borderUp = '',
  borderDown = '',
  hollow = false,
  hollowDown = false
}: PresetPreviewProps): React.JSX.Element {
  return (
    <svg viewBox="0 0 48 22" width="48" height="22">
      {PREVIEW.map((h, i) => {
        const isUp = i % 2 === 0
        const color = isUp ? up : down
        const clear = isUp ? hollow : hollowDown
        const stroke = (isUp ? borderUp : borderDown) || (clear ? color : '')
        return (
          <rect
            key={i}
            x={3 + i * 7.5}
            y={(22 - h) / 2 + (isUp ? -2 : 2)}
            width="4"
            height={h}
            rx="1.5"
            fill={clear ? 'none' : color}
            stroke={stroke || 'none'}
            strokeWidth={stroke ? 1 : 0}
          />
        )
      })}
    </svg>
  )
}

// A chart in the colours of a theme, with the candle colours in use
export function ThemePreview({
  colors: c,
  up,
  down
}: {
  colors: ChartColors
  up: string
  down: string
}): React.JSX.Element {
  const bars = [
    { x: 9, y: 17, h: 9, color: up },
    { x: 19, y: 12, h: 8, color: up },
    { x: 29, y: 14, h: 9, color: down },
    { x: 39, y: 8, h: 10, color: up }
  ]
  return (
    <svg className="set-frame" viewBox="0 0 60 34" width="60" height="34">
      <rect width="60" height="34" fill={c.background} />
      <line x1="50" x2="50" y1="0" y2="34" stroke={c.border} />
      {[8, 17, 26].map((y) => (
        <line key={y} x1="53" x2="57" y1={y} y2={y} stroke={c.text} strokeWidth="1.5" />
      ))}
      {bars.map((b) => (
        <rect key={b.x} x={b.x} y={b.y} width="5" height={b.h} rx="1" fill={b.color} />
      ))}
    </svg>
  )
}

const GRID_AT = [8, 18, 28]

export function GridSwatch({
  dash,
  lines,
  color,
  background
}: {
  dash: string
  lines: GridLines
  color: string
  background: string
}): React.JSX.Element {
  return (
    <svg className="ap-grid-svg" viewBox="0 0 36 36" width="36" height="36">
      <rect width="36" height="36" fill={background} />
      {lines !== 'horz' &&
        GRID_AT.map((x) => (
          <line key={'v' + x} x1={x} y1="0" x2={x} y2="36" stroke={color} strokeDasharray={dash} />
        ))}
      {lines !== 'vert' &&
        GRID_AT.map((y) => (
          <line key={'h' + y} x1="0" y1={y} x2="36" y2={y} stroke={color} strokeDasharray={dash} />
        ))}
    </svg>
  )
}

export function LineSwatch({ dash, width }: { dash?: string; width: number }): React.JSX.Element {
  return (
    <svg className="ap-grid-svg" viewBox="0 0 24 24">
      <line
        x1="2"
        x2="22"
        y1="12"
        y2="12"
        stroke="currentColor"
        strokeWidth={width}
        strokeDasharray={dash}
      />
    </svg>
  )
}

// The price pane above an indicator pane, and what is drawn between them
export function SeparatorArt({ look }: { look: SeparatorLook }): React.JSX.Element {
  return (
    <svg viewBox="0 0 48 26" width="48" height="26" fill="none" stroke="currentColor">
      <polyline points="2,13 11,7 20,10 31,3 46,6" strokeWidth="1.5" />
      {look !== 'none' && (
        <line
          x1="0"
          x2="48"
          y1="17"
          y2="17"
          strokeWidth={look === 'strong' ? 2 : 1}
          strokeOpacity={look === 'strong' ? 1 : 0.45}
        />
      )}
      <polyline points="2,23 12,21 24,24 35,20 46,22" strokeWidth="1" strokeOpacity="0.8" />
    </svg>
  )
}

// Where the marks of the axis fall: evenly spaced, closer and closer, or around 0 %
const SCALE_TICKS: Record<PriceScaleKind, number[]> = {
  regular: [3, 8, 13, 18, 23],
  log: [3, 5, 8, 13, 23],
  percent: [3, 13, 23]
}

export function ScaleArt({ kind }: { kind: PriceScaleKind }): React.JSX.Element {
  return (
    <svg viewBox="0 0 48 26" width="48" height="26" stroke="currentColor">
      <line x1="16" x2="16" y1="0" y2="26" strokeOpacity="0.5" />
      {SCALE_TICKS[kind].map((y) => (
        <line key={y} x1="16" x2="22" y1={y} y2={y} strokeWidth="1.5" />
      ))}
      {kind === 'percent' && (
        <text x="26" y="17" fontSize="11" fill="currentColor" stroke="none">
          %
        </text>
      )}
      {kind !== 'percent' &&
        SCALE_TICKS[kind].map((y) => (
          <line key={'l' + y} x1="26" x2="34" y1={y} y2={y} strokeOpacity="0.45" />
        ))}
    </svg>
  )
}
