import { useState } from 'react'
import { t } from '../i18n'

const W = 300

export interface DailyBar {
  date: string
  up: number // height above the line, 0 or more
  down: number // depth under it
}

// One bar a day around a line (ETF flows, liquidations). Hovering a day writes it in the title (the last one otherwise).
function DailyBars<T extends DailyBar>({
  days,
  height,
  head,
  total,
  foot,
  attribution,
  stale
}: {
  days: T[]
  height: number
  head: (day: T) => React.ReactNode
  total: React.ReactNode
  foot: React.ReactNode
  attribution: string
  stale: boolean
}): React.JSX.Element {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...days.map((d) => Math.max(d.up, d.down)))
  const mid = height / 2
  const step = W / Math.max(1, days.length)
  const width = Math.max(1, step - 1)
  const size = (v: number): number => (v > 0 ? Math.max(0.5, (v / max) * (mid - 2)) : 0)
  const shown = days[hover ?? days.length - 1]
  return (
    <div className="etf-box">
      <div className="etf-head">
        <span>{shown ? head(shown) : '—'}</span>
        <span>{total}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="etf-svg"
        preserveAspectRatio="none"
        onMouseLeave={() => setHover(null)}
      >
        <line x1={0} x2={W} y1={mid} y2={mid} className="etf-zero" />
        {days.map((d, i) => (
          <g key={d.date} className={hover === i ? 'hot' : ''} onMouseEnter={() => setHover(i)}>
            <rect x={i * step} y={0} width={width} height={height} fill="transparent" />
            <rect
              x={i * step}
              y={mid - size(d.up)}
              width={width}
              height={size(d.up)}
              className="etf-in"
            />
            <rect x={i * step} y={mid} width={width} height={size(d.down)} className="etf-out" />
          </g>
        ))}
      </svg>
      <div className="etf-foot">{foot}</div>
      <div className="etf-attr">
        {attribution}
        {stale ? ` · ${t('etfStale')}` : ''}
      </div>
    </div>
  )
}

export default DailyBars
