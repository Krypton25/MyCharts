import { formatDay } from '../lib/format'

// Small line drawing of one or several series, with the usual reading levels of the indicator.
// Purely visual, no interaction. With `yFormat` the highest and lowest values are written on the right edge.
export interface SparkSeries {
  points: { x: number; y: number }[]
  color?: string
  opacity?: number
}

interface SparklineProps {
  series: SparkSeries[]
  width?: number
  height?: number
  zones?: { high?: number; low?: number }
  xDomain?: [number, number] // forces the horizontal scale, so several series share it even when one is shorter
  xMarks?: number[] // vertical marks in the units of x (the years of a cycle, for instance)
  xLabels?: { x: number; text: string }[] // what those marks mean, written under the box
  yFormat?: (v: number) => string // writes the top and bottom of the vertical scale
  shades?: [number, number][] // grey zones between two x values (past recessions, for instance)
  dates?: boolean // x in Unix seconds: the first and last days written under the ends (when there is no xLabels)
}

function Sparkline({
  series,
  width = 300,
  height = 70,
  zones,
  xDomain,
  xMarks,
  xLabels,
  yFormat,
  shades,
  dates
}: SparklineProps): React.JSX.Element | null {
  const all = series.flatMap((s) => s.points)
  if (all.length < 2) return null
  const levels = [zones?.high, zones?.low].filter((v): v is number => typeof v === 'number')
  const minX = xDomain ? xDomain[0] : Math.min(...all.map((p) => p.x))
  const maxX = xDomain ? xDomain[1] : Math.max(...all.map((p) => p.x))
  const minY = Math.min(...all.map((p) => p.y), ...levels)
  const maxY = Math.max(...all.map((p) => p.y), ...levels)
  const spanX = maxX - minX || 1
  const spanY = maxY - minY || 1
  const X = (x: number): number => ((x - minX) / spanX) * width
  const Y = (y: number): number => height - ((y - minY) / spanY) * (height - 2) - 1
  const labels = (
    xLabels ?? (dates ? [minX, maxX].map((x) => ({ x, text: formatDay(x * 1000) })) : [])
  ).filter((l) => l.x >= minX && l.x <= maxX)
  return (
    <div className={'spark-wrap' + (yFormat ? ' spark-y' : '')}>
      {yFormat && (
        <div className="spark-yaxis" style={{ height }}>
          <span>{yFormat(maxY)}</span>
          <span>{yFormat(minY)}</span>
        </div>
      )}
      <svg
        className="spark"
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        preserveAspectRatio="none"
      >
        {(shades ?? [])
          .filter(([a, b]) => b >= minX && a <= maxX)
          .map(([a, b]) => (
            <rect
              key={`s${a}`}
              x={X(Math.max(a, minX))}
              width={Math.max(1, X(Math.min(b, maxX)) - X(Math.max(a, minX)))}
              y={0}
              height={height}
              fill="currentColor"
              fillOpacity="0.14"
            />
          ))}
        {(xMarks ?? []).map((v) => (
          <line
            key={`x${v}`}
            x1={X(v)}
            x2={X(v)}
            y1={0}
            y2={height}
            stroke="currentColor"
            strokeOpacity="0.18"
          />
        ))}
        {levels.map((v, i) => (
          <line
            key={`l${i}`}
            x1={0}
            x2={width}
            y1={Y(v)}
            y2={Y(v)}
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeDasharray="3 3"
          />
        ))}
        {series.map((s, i) => (
          <path
            key={i}
            d={s.points
              .map((p, k) => `${k === 0 ? 'M' : 'L'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`)
              .join(' ')}
            fill="none"
            stroke={s.color ?? 'var(--accent)'}
            strokeOpacity={s.opacity ?? 1}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {labels.length > 0 && (
        <div className="spark-axis">
          {labels.map((l, i) => (
            <span
              key={i}
              style={{
                left: `${((l.x - minX) / spanX) * 100}%`,
                transform:
                  l.x === minX ? 'none' : l.x === maxX ? 'translateX(-100%)' : 'translateX(-50%)'
              }}
            >
              {l.text}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// Time series as it is
export const timeSeries = (points: { t: number; v: number }[], color?: string): SparkSeries => ({
  points: points.map((p) => ({ x: p.t, y: p.v })),
  color
})

export default Sparkline
