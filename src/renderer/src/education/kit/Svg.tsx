import { createContext, useContext, type ReactNode } from 'react'
import type { Bar, Pt } from './series'
import { W, type Box } from './layout'

// Drawing pieces of the Trading Education panel. A figure is a <Fig>; inside it each <Pane> maps prices and bars to
// its box, and the pieces below (candles, zones, levels, arrows, trades...) take values, not pixels. Colours come from
// css/education.css (tones), so every theme and the user's candle colours apply.

export type Tone = 'up' | 'down' | 'accent' | 'warn' | 'violet' | 'muted' | 'text'

interface Scale {
  x: (v: number) => number
  y: (v: number) => number
  box: Box
  spacing: number // pixels per bar
}

const FigHeight = createContext(160)
const ScaleContext = createContext<Scale>({
  x: (v) => v,
  y: (v) => v,
  box: [0, 0, W, 160],
  spacing: 8
})

const r = (v: number): number => Math.round(v * 10) / 10
const tone = (t: Tone | undefined, rest = ''): string => `edu-t-${t ?? 'text'} ${rest}`.trim()

export function Fig({
  h = 160,
  label,
  children
}: {
  h?: number
  label: string // read by screen readers
  children: ReactNode
}): React.JSX.Element {
  return (
    <svg className="edu-svg" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={label}>
      <FigHeight.Provider value={h}>{children}</FigHeight.Provider>
    </svg>
  )
}

export function Pane({
  x,
  y,
  box,
  title,
  mark,
  frame = true,
  children
}: {
  x: readonly [number, number]
  y: readonly [number, number]
  box?: Box
  title?: string
  mark?: 'good' | 'bad'
  frame?: boolean
  children: ReactNode
}): React.JSX.Element {
  const h = useContext(FigHeight)
  const b: Box = box ?? [4, title ? 20 : 4, W - 4, h - 4]
  const [l, t, rt, bt] = b
  const pad = 6
  const sx = (rt - l - pad * 2) / (x[1] - x[0])
  const sy = (bt - t - pad * 2) / (y[1] - y[0])
  const scale: Scale = {
    x: (v) => r(l + pad + (v - x[0]) * sx),
    y: (v) => r(bt - pad - (v - y[0]) * sy),
    box: b,
    spacing: sx
  }
  const markTone: Tone = mark === 'good' ? 'up' : mark === 'bad' ? 'down' : 'text'
  return (
    <ScaleContext.Provider value={scale}>
      {frame && <rect className="edu-frame" x={l} y={t} width={rt - l} height={bt - t} rx={4} />}
      {title && (
        <text
          className={tone(markTone, 'edu-title')}
          x={(l + rt) / 2}
          y={t - 6}
          textAnchor="middle"
        >
          {mark === 'good' ? '✓ ' : mark === 'bad' ? '✕ ' : ''}
          {title}
        </text>
      )}
      {children}
    </ScaleContext.Provider>
  )
}

// Text kept inside the figure (width estimated: about 5 units a letter at this size). '\n' breaks the line.
export function Text({
  x,
  y,
  text,
  t,
  anchor = 'middle',
  strong
}: {
  x: number // pixels
  y: number
  text: string
  t?: Tone
  anchor?: 'start' | 'middle' | 'end'
  strong?: boolean
}): React.JSX.Element {
  const lines = text.split('\n')
  const w = Math.max(...lines.map((s) => s.length)) * 4.9
  const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2
  const shift = left < 5 ? 5 - left : left + w > W - 5 ? W - 5 - left - w : 0
  return (
    <text className={tone(t, `edu-label${strong ? ' strong' : ''}`)} textAnchor={anchor}>
      {lines.map((s, i) => (
        <tspan key={i} x={r(x + shift)} y={r(y + i * 11)}>
          {s}
        </tspan>
      ))}
    </text>
  )
}

export function Candles({
  bars,
  dim,
  width
}: {
  bars: readonly Bar[]
  dim?: boolean
  width?: number
}): React.JSX.Element {
  const s = useContext(ScaleContext)
  const w = width ?? Math.max(1.5, Math.min(12, s.spacing * 0.62))
  return (
    <g opacity={dim ? 0.45 : 1}>
      {bars.map((b) => {
        const top = s.y(Math.max(b.o, b.c))
        const height = Math.max(1, s.y(Math.min(b.o, b.c)) - top)
        const cx = s.x(b.x)
        return (
          <g key={b.x} className={b.c >= b.o ? 'edu-t-up' : 'edu-t-down'}>
            <line className="edu-wick" x1={cx} x2={cx} y1={s.y(b.h)} y2={s.y(b.l)} />
            <rect className="edu-body" x={r(cx - w / 2)} y={top} width={r(w)} height={r(height)} />
          </g>
        )
      })}
    </g>
  )
}

// Volume: columns from the floor of the pane, heights 0 to 1 of `share` of it
export function Volume({
  bars,
  share = 1,
  highlight
}: {
  bars: readonly Bar[]
  share?: number
  highlight?: readonly number[] // bars drawn at full strength, the others fade
}): React.JSX.Element {
  const s = useContext(ScaleContext)
  const [, t, , b] = s.box
  const w = Math.max(1.5, Math.min(12, s.spacing * 0.62))
  return (
    <g>
      {bars.map((bar) => {
        const height = bar.v * (b - t - 6) * share
        return (
          <rect
            key={bar.x}
            className={`edu-vol ${bar.c >= bar.o ? 'edu-t-up' : 'edu-t-down'}`}
            opacity={highlight?.includes(bar.x) ? 1 : 0.45}
            x={r(s.x(bar.x) - w / 2)}
            y={r(b - 2 - height)}
            width={r(w)}
            height={r(height)}
          />
        )
      })}
    </g>
  )
}

export function Line({
  pts,
  t,
  dash,
  thick,
  fill,
  label,
  labelPos = 'above'
}: {
  pts: readonly Pt[]
  t?: Tone
  dash?: boolean
  thick?: boolean
  fill?: boolean // shaded down to the floor of the pane
  label?: string // written at the last point
  labelPos?: 'above' | 'below'
}): React.JSX.Element {
  const s = useContext(ScaleContext)
  const xy = pts.map(([x, y]) => `${s.x(x)},${s.y(y)}`).join(' ')
  const end = pts[pts.length - 1]
  return (
    <g>
      {fill && (
        <polygon
          className={tone(t, 'edu-area')}
          points={`${s.x(pts[0][0])},${s.box[3]} ${xy} ${s.x(end[0])},${s.box[3]}`}
        />
      )}
      <polyline
        className={tone(t, `edu-line${dash ? ' dash' : ''}${thick ? ' thick' : ''}`)}
        points={xy}
      />
      {label && (
        <Text
          x={s.x(end[0])}
          y={s.y(end[1]) + (labelPos === 'above' ? -5 : 12)}
          text={label}
          t={t}
          anchor="end"
        />
      )}
    </g>
  )
}

export function Shape({ pts, t }: { pts: readonly Pt[]; t?: Tone }): React.JSX.Element {
  const s = useContext(ScaleContext)
  return (
    <polygon
      className={tone(t, 'edu-area')}
      points={pts.map(([x, y]) => `${s.x(x)},${s.y(y)}`).join(' ')}
    />
  )
}

export function Zone({
  y,
  x,
  t = 'accent',
  label,
  at = 'left',
  place = 'inside'
}: {
  y?: readonly [number, number] // whole height when left out
  x?: readonly [number, number] // whole width when left out
  t?: Tone
  label?: string
  at?: 'left' | 'right' | 'middle'
  place?: 'inside' | 'above' | 'below' | 'top'
}): React.JSX.Element {
  const s = useContext(ScaleContext)
  const [l, tp, rt, bt] = s.box
  const x0 = x ? s.x(x[0]) : l
  const x1 = x ? s.x(x[1]) : rt
  const y0 = y ? s.y(Math.max(y[0], y[1])) : tp
  const y1 = y ? s.y(Math.min(y[0], y[1])) : bt
  const ty = { inside: (y0 + y1) / 2 + 3.5, above: y0 - 4, below: y1 + 11, top: y0 + 11 }[place]
  return (
    <g>
      <rect
        className={tone(t, 'edu-zone')}
        x={x0}
        y={y0}
        width={r(x1 - x0)}
        height={r(Math.max(1, y1 - y0))}
      />
      {label && (
        <Text
          x={at === 'left' ? x0 + 4 : at === 'right' ? x1 - 4 : (x0 + x1) / 2}
          y={ty}
          text={label}
          t={t}
          anchor={at === 'left' ? 'start' : at === 'right' ? 'end' : 'middle'}
        />
      )}
    </g>
  )
}

export function Level({
  y,
  x,
  t = 'muted',
  label,
  at = 'right',
  place = 'above',
  solid
}: {
  y: number
  x?: readonly [number, number]
  t?: Tone
  label?: string
  at?: 'left' | 'right'
  place?: 'above' | 'below'
  solid?: boolean
}): React.JSX.Element {
  const s = useContext(ScaleContext)
  const x0 = x ? s.x(x[0]) : s.box[0]
  const x1 = x ? s.x(x[1]) : s.box[2]
  const py = s.y(y)
  return (
    <g>
      <line
        className={tone(t, `edu-line${solid ? '' : ' dash'}`)}
        x1={x0}
        x2={x1}
        y1={py}
        y2={py}
      />
      {label && (
        <Text
          x={at === 'left' ? x0 + 4 : x1 - 4}
          y={py + (place === 'above' ? -4 : 11)}
          text={label}
          t={t}
          anchor={at === 'left' ? 'start' : 'end'}
        />
      )}
    </g>
  )
}

// A vertical separator (phases, sessions, a data release)
export function VLine({ x, t = 'muted' }: { x: number; t?: Tone }): React.JSX.Element {
  const s = useContext(ScaleContext)
  return (
    <line
      className={tone(t, 'edu-line dash')}
      x1={s.x(x)}
      x2={s.x(x)}
      y1={s.box[1]}
      y2={s.box[3]}
    />
  )
}

// A label at a point, with or without its dot
export function Mark({
  x,
  y,
  text,
  t,
  pos = 'above',
  dot,
  strong,
  gap = 0
}: {
  x: number
  y: number
  text?: string
  t?: Tone
  pos?: 'above' | 'below' | 'left' | 'right' | 'on'
  dot?: boolean
  strong?: boolean
  gap?: number // more room between the point and the text
}): React.JSX.Element {
  const s = useContext(ScaleContext)
  const px = s.x(x)
  const py = s.y(y)
  const extra = pos === 'above' ? ((text?.split('\n').length ?? 1) - 1) * 11 : 0
  const [dx, dy, anchor] = {
    above: [0, -6 - gap - extra, 'middle'] as const,
    below: [0, 13 + gap, 'middle'] as const,
    left: [-6 - gap, 3.5, 'end'] as const,
    right: [6 + gap, 3.5, 'start'] as const,
    on: [0, 3.5, 'middle'] as const
  }[pos]
  return (
    <g>
      {dot && <circle className={tone(t, 'edu-dot')} cx={px} cy={py} r={2.8} />}
      {text && <Text x={px + dx} y={py + dy} text={text} t={t} anchor={anchor} strong={strong} />}
    </g>
  )
}

export function Arrow({
  from,
  to,
  t,
  pixels
}: {
  from: Pt
  to: Pt
  t?: Tone
  pixels?: boolean // the two points are already in the units of the figure
}): React.JSX.Element {
  const s = useContext(ScaleContext)
  const [x0, y0] = pixels ? from : [s.x(from[0]), s.y(from[1])]
  const [x1, y1] = pixels ? to : [s.x(to[0]), s.y(to[1])]
  const a = Math.atan2(y1 - y0, x1 - x0)
  const wing = (d: number): string =>
    `${r(x1 - 6 * Math.cos(a + d))},${r(y1 - 6 * Math.sin(a + d))}`
  return (
    <g className={tone(t)}>
      <line className="edu-line" x1={r(x0)} y1={r(y0)} x2={r(x1)} y2={r(y1)} />
      <polyline className="edu-line" points={`${wing(0.45)} ${r(x1)},${r(y1)} ${wing(-0.45)}`} />
    </g>
  )
}

// Entry, stop and target(s) of a trade: the risk shaded one way, the reward the other
export function Trade({
  x,
  entry,
  stop,
  targets,
  labels = true,
  at = 'right',
  names
}: {
  x: readonly [number, number]
  entry: number
  stop: number
  targets: readonly number[]
  labels?: boolean
  at?: 'left' | 'right'
  names?: { entry?: string; stop?: string; targets?: readonly string[] }
}): React.JSX.Element {
  const far = targets[targets.length - 1]
  const long = stop < entry
  const beyond = long ? 'above' : 'below'
  const name = (s: string): string | undefined => (labels ? s : undefined)
  return (
    <g>
      {far !== undefined && <Zone x={x} y={[entry, far]} t="up" />}
      <Zone x={x} y={[entry, stop]} t="down" />
      <Level x={x} y={entry} t="accent" solid at={at} label={name(names?.entry ?? 'Entry')} />
      <Level
        x={x}
        y={stop}
        t="down"
        solid
        at={at}
        label={name(names?.stop ?? 'Stop')}
        place={long ? 'below' : 'above'}
      />
      {targets.map((v, i) => (
        <Level
          key={v}
          x={x}
          y={v}
          t="up"
          solid
          at={at}
          label={name(names?.targets?.[i] ?? (targets.length > 1 ? `Target ${i + 1}` : 'Target'))}
          place={beyond}
        />
      ))}
    </g>
  )
}

// Columns with a value: bar charts of the calculators and comparisons
export function Columns({
  data,
  tones,
  width = 0.7,
  base = 0
}: {
  data: readonly Pt[]
  tones?: (v: Pt, i: number) => Tone
  width?: number // share of a step
  base?: number
}): React.JSX.Element {
  const s = useContext(ScaleContext)
  const w = s.spacing * width
  return (
    <g>
      {data.map((d, i) => {
        const y0 = s.y(Math.max(d[1], base))
        const y1 = s.y(Math.min(d[1], base))
        return (
          <rect
            key={d[0]}
            className={tone(tones?.(d, i) ?? (d[1] >= base ? 'up' : 'down'), 'edu-column')}
            x={r(s.x(d[0]) - w / 2)}
            y={y0}
            width={r(w)}
            height={r(Math.max(0.8, y1 - y0))}
          />
        )
      })}
    </g>
  )
}

// A step of a diagram, in the units of the figure
export function Card({
  box,
  title,
  text,
  t
}: {
  box: Box
  title: string
  text?: string
  t?: Tone
}): React.JSX.Element {
  const [l, tp, rt, bt] = box
  const lines = text ? text.split('\n').length : 0
  const y = (tp + bt) / 2 + 3.5 - lines * 5.5
  return (
    <g>
      <rect
        className={tone(t, 'edu-card-box')}
        x={l}
        y={tp}
        width={rt - l}
        height={bt - tp}
        rx={5}
      />
      <Text x={(l + rt) / 2} y={y} text={title} t={t} strong />
      {text && <Text x={(l + rt) / 2} y={y + 12} text={text} t="muted" />}
    </g>
  )
}
