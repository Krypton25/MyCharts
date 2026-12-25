import { useMemo } from 'react'
import type { CurveTenor } from '../../../shared/yields'
import { usePhone } from '../lib/usePhone'

export interface CurveLine {
  id: string
  label: string
  color: string
  values: (number | null)[] // one value per tenor of the chart
  hidden?: boolean
  strong?: boolean // hovered in the table: drawn thicker
}

interface Props {
  tenors: CurveTenor[]
  lines: CurveLine[]
  height?: number
  hoverTenor?: number | null // index of the tenor hovered in the table: a guide and its points
  onHoverTenor?: (index: number | null) => void
  yLabel: string
}

const PAD = { left: 44, right: 10, top: 10, bottom: 20 }

// The curve of one or several days: duration on the horizontal axis (one step per tenor, as the Treasury draws it),
// yield in percent on the vertical one. Pure SVG, so it stays sharp at any interface scale.
function YieldCurveChart({
  tenors,
  lines,
  height = 230,
  hoverTenor = null,
  onHoverTenor,
  yLabel
}: Props): React.JSX.Element {
  const W = usePhone() ? 360 : 620 // close to the real width: the text keeps its size
  const H = height
  const shown = lines.filter((l) => !l.hidden)
  const vals = shown.flatMap((l) => l.values.filter((v): v is number => v !== null))
  const [lo, hi] = vals.length > 0 ? [Math.min(...vals), Math.max(...vals)] : [0, 5]
  const pad = Math.max(0.05, (hi - lo) * 0.12)
  const [min, max] = [lo - pad, hi + pad]

  const stepX = (W - PAD.left - PAD.right) / Math.max(1, tenors.length - 1)
  const X = (i: number): number => PAD.left + i * stepX
  const Y = (v: number): number =>
    PAD.top + (1 - (v - min) / (max - min || 1)) * (H - PAD.top - PAD.bottom)

  // Four or five round values on the vertical axis
  const ticks = useMemo(() => {
    const span = max - min
    const raw = span / 4
    const mag = Math.pow(10, Math.floor(Math.log10(raw)))
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag * 10
    const out: number[] = []
    for (let v = Math.ceil(min / step) * step; v <= max; v += step)
      out.push(Math.round(v * 1000) / 1000)
    return out
  }, [min, max])

  const path = (values: (number | null)[]): string => {
    let d = ''
    let open = false
    values.forEach((v, i) => {
      if (v === null) {
        open = false
        return
      }
      d += `${open ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)} `
      open = true
    })
    return d.trim()
  }

  return (
    <svg
      className="yc-chart"
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      height={H}
      role="img"
      onMouseLeave={() => onHoverTenor?.(null)}
    >
      {ticks.map((v) => (
        <g key={v}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={Y(v)}
            y2={Y(v)}
            stroke="currentColor"
            strokeOpacity="0.14"
          />
          <text className="yc-axis-text" x={PAD.left - 6} y={Y(v) + 3} textAnchor="end">
            {v.toFixed(2)}
          </text>
        </g>
      ))}
      <text className="yc-axis-text" x={4} y={PAD.top - 2}>
        {yLabel}
      </text>
      {tenors.map((x, i) => (
        <g key={x.key}>
          {/* a wide invisible band: hovering it highlights the tenor in the table and on every curve */}
          <rect
            x={X(i) - stepX / 2}
            y={PAD.top}
            width={stepX}
            height={H - PAD.top - PAD.bottom}
            fill="transparent"
            onMouseEnter={() => onHoverTenor?.(i)}
          />
          <line
            x1={X(i)}
            x2={X(i)}
            y1={PAD.top}
            y2={H - PAD.bottom}
            stroke="currentColor"
            strokeOpacity={hoverTenor === i ? 0.4 : 0.07}
          />
          <text
            className={'yc-axis-text' + (hoverTenor === i ? ' on' : '')}
            x={X(i)}
            y={H - 6}
            textAnchor="middle"
          >
            {x.label}
          </text>
        </g>
      ))}
      {shown.map((l) => (
        <path
          key={l.id}
          d={path(l.values)}
          fill="none"
          stroke={l.color}
          strokeWidth={l.strong ? 3.2 : 1.6}
          strokeOpacity={l.strong ? 1 : 0.85}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {hoverTenor !== null &&
        shown.map((l) => {
          const v = l.values[hoverTenor]
          return v === null || v === undefined ? null : (
            <circle key={l.id} cx={X(hoverTenor)} cy={Y(v)} r={l.strong ? 4 : 3} fill={l.color} />
          )
        })}
    </svg>
  )
}

export default YieldCurveChart
