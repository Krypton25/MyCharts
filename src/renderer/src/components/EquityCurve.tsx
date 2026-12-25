import { useMemo, useState } from 'react'
import InfoDot from './InfoDot'
import Sparkline from './Sparkline'
import { compactAxis, money } from '../lib/format'
import { indexAtOrBefore } from '../../../shared/barAxis'

export interface Curve {
  label: string
  color: string
  points: { t: number; v: number }[] // in time order
  steps?: boolean // the value only moves at its points (a trade that closes): drawn as steps
}

interface Props {
  curves: Curve[] // the first one is drawn over the others and gives the dates
  day: (ms: number) => string
  info: string[]
}

const HEIGHT = 110

const lineOf = ({ points, steps }: Curve): { x: number; y: number }[] =>
  points.flatMap((p, i) =>
    i === 0 || !steps
      ? [{ x: p.t, y: p.v }]
      : [
          { x: p.t, y: points[i - 1].v },
          { x: p.t, y: p.v }
        ]
  )
const valueAt = ({ points }: Curve, time: number): number => {
  const i = indexAtOrBefore(
    points.map((p) => ({ time: p.t })),
    time
  )
  return points[Math.max(0, i)].v
}

// Value of an account over time against a reference. The legend gives the values under the mouse, or at the end.
function EquityCurve({ curves, day, info }: Props): React.JSX.Element | null {
  const [hover, setHover] = useState<number | null>(null) // 0..1 across the plot
  const drawn = useMemo(() => curves.filter((c) => c.points.length > 0), [curves])
  const series = useMemo(
    () => [...drawn].reverse().map((c) => ({ points: lineOf(c), color: c.color })),
    [drawn]
  )
  if (drawn.length === 0) return null
  const from = drawn[0].points[0].t
  const to = Math.max(drawn[0].points[drawn[0].points.length - 1].t, from + 1)
  const time = hover === null ? to : from + hover * (to - from)
  const onMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const box = e.currentTarget.querySelector('svg')?.getBoundingClientRect()
    if (!box || box.width === 0) return
    setHover(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)))
  }
  return (
    <div className="strat-equity">
      <div className="strat-equity-legend">
        {drawn.map((c) => (
          <span key={c.label}>
            <i style={{ background: c.color }} />
            {c.label} <b>{money(valueAt(c, time))}</b>
          </span>
        ))}
        <InfoDot text={info} />
        <span className="strat-equity-date">{day(time * 1000)}</span>
      </div>
      <div
        className="strat-equity-plot"
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <Sparkline
          series={series}
          height={HEIGHT}
          xDomain={[from, to]}
          yFormat={compactAxis}
          dates
        />
        {hover !== null && (
          <div
            className="strat-equity-cursor"
            // the plot leaves the price labels their room on the right (.spark-y)
            style={{ height: HEIGHT, left: `calc((100% - 34px) * ${hover})` }}
          />
        )}
      </div>
    </div>
  )
}

export default EquityCurve
