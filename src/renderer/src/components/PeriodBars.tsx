import { useMemo, useState } from 'react'
import { t } from '../i18n'
import { chartTip } from '../lib/clampTip'
import type { EpsPeriod } from '../../../shared/earnings'
import PeriodPicker from './PeriodPicker'

const BARS = 12

interface Bar {
  key: string
  label: string
}
interface Scale {
  zero: number // px from the top, so losses hang below it
  bar: (v: number | null) => { top: number; height: number }
}

interface Props<T extends Bar> {
  title: string
  className?: string
  read: (period: EpsPeriod) => T[] // every period, oldest first
  height: number
  values: (b: T) => (number | null)[] // what the scale covers
  col: (b: T, scale: Scale) => React.ReactNode
  colClass?: (b: T) => string
  tip: (b: T) => React.ReactNode
  under?: (bars: T[]) => React.ReactNode // drawn behind the columns
  axis?: (bars: T[]) => React.ReactNode // right of the chart
  legend?: React.ReactNode
  columns: { head: string; cell: (b: T) => React.ReactNode; tone?: (b: T) => string }[]
}

// Figures by quarter, half year or year (EPS, income): the last 12 periods as bars from a zero line, the hovered one
// written over it, all of them in a table that unfolds
function PeriodBars<T extends Bar>({
  title,
  className = '',
  read,
  height,
  values,
  col,
  colClass,
  tip,
  under,
  axis,
  legend,
  columns
}: Props<T>): React.JSX.Element {
  const [hover, setHover] = useState<number | null>(null)
  const [period, setPeriod] = useState<EpsPeriod>('Q')
  const [table, setTable] = useState(false)
  const all = useMemo(() => read(period), [read, period])
  const bars = all.slice(-BARS)
  const known = bars.flatMap(values).filter((v): v is number => v !== null)
  const max = Math.max(...known, 0)
  const span = max - Math.min(...known, 0) || 1
  const zero = (max / span) * height
  const scale: Scale = {
    zero,
    bar: (v) => {
      if (v === null) return { top: zero, height: 0 }
      const y = ((max - v) / span) * height
      return { top: Math.min(y, zero), height: Math.max(1, Math.abs(zero - y)) }
    }
  }
  return (
    <div className={`td-eps ${className}`}>
      <div className="td-eps-head">
        <span className="oc-label">{title}</span>
        <PeriodPicker
          value={period}
          onChange={(p) => {
            setPeriod(p)
            setHover(null)
          }}
        />
      </div>
      {bars.length === 0 ? (
        <div className="wl-hint small">{t('tdEpsNoPeriod')}</div>
      ) : (
        <>
          <div className="td-inc-body">
            <div className="td-eps-chart" style={{ height }} onMouseLeave={() => setHover(null)}>
              <div className="td-eps-zero" style={{ top: zero }} />
              {under?.(bars)}
              {bars.map((b, i) => (
                <div
                  className={'td-eps-col ' + (colClass?.(b) ?? '')}
                  key={b.key}
                  onMouseEnter={() => setHover(i)}
                >
                  {col(b, scale)}
                  {hover === i && (
                    <div className="td-eps-tip" ref={chartTip}>
                      {tip(b)}
                    </div>
                  )}
                </div>
              ))}
            </div>
            {axis?.(bars)}
          </div>
          <div className={'td-eps-row' + (axis ? ' td-inc-labels' : '')}>
            {bars.map((b) => (
              <span key={b.key} className="oc-label td-eps-label">
                {b.label}
              </span>
            ))}
          </div>
          {legend}
        </>
      )}
      {all.length > 0 && (
        <button className="td-eps-more" onClick={() => setTable((v) => !v)}>
          {table ? '▾' : '▸'} {t('tdEpsHistorical')} ({all.length})
        </button>
      )}
      {table && all.length > 0 && (
        <div className="td-eps-table">
          <div className="h-scroll">
            <table>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c.head}>{c.head}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {all.toReversed().map((b) => (
                  <tr key={b.key}>
                    {columns.map((c) => (
                      <td key={c.head} className={c.tone?.(b)}>
                        {c.cell(b)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

export default PeriodBars
