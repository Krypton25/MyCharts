import { useCallback } from 'react'
import { t } from '../i18n'
import { compactValue, formatDay } from '../lib/format'
import { incomeBars, type EpsPeriod, type IncomeBar } from '../../../shared/earnings'
import type { IncomePoint } from '../../../shared/fundamentals'
import PeriodBars from './PeriodBars'

const H = 70
const pct = (v: number | null): string => (v === null ? '—' : `${v.toFixed(1)}%`)
const tone = (b: IncomeBar): string => ((b.netIncome ?? 0) >= 0 ? 'up' : 'down')

// the margin scale: from 0 (or the worst loss) to the best margin, with some room above and below
function marginScale(bars: IncomeBar[]): { top: number; bottom: number; y: (v: number) => number } {
  const margins = bars.map((b) => b.margin).filter((v): v is number => v !== null)
  const [hi, lo] = [Math.max(...margins, 0), Math.min(...margins, 0)]
  const pad = (hi - lo || 1) * 0.1
  const [top, bottom] = [hi + pad, lo - pad]
  return { top, bottom, y: (v) => ((top - v) / (top - bottom)) * H }
}

// Income statement: revenue and net income as bars on the left scale (losses hang below zero), net margin as a line on
// its own scale, read on the right
function IncomeChart({
  points,
  fiscalYearEnd,
  fiscalYear
}: {
  points: IncomePoint[]
  fiscalYearEnd?: number
  fiscalYear?: number
}): React.JSX.Element {
  const read = useCallback(
    (period: EpsPeriod) =>
      incomeBars(points, period, { end: fiscalYearEnd, name: fiscalYear }).filter(
        (b) => b.revenue !== null || b.netIncome !== null
      ),
    [points, fiscalYearEnd, fiscalYear]
  )
  return (
    <PeriodBars
      title={t('tdIncome')}
      className="td-inc"
      read={read}
      height={H}
      values={(b) => [b.revenue, b.netIncome]}
      under={(bars) => {
        const { y } = marginScale(bars)
        const dots = bars.flatMap((b, i) => (b.margin === null ? [] : [{ i, y: y(b.margin) }]))
        const x = (i: number): number => ((i + 0.5) / bars.length) * 100
        return (
          <>
            <svg
              className="td-inc-line"
              viewBox={`0 0 100 ${H}`}
              preserveAspectRatio="none"
              style={{ height: H }}
            >
              <polyline
                points={dots.map((d) => `${x(d.i)},${d.y}`).join(' ')}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {dots.map((d) => (
              <span key={d.i} className="td-inc-dot" style={{ top: d.y, left: `${x(d.i)}%` }} />
            ))}
          </>
        )
      }}
      axis={(bars) => {
        const { top, bottom } = marginScale(bars)
        return (
          <div className="td-inc-axis" style={{ height: H }}>
            <span>{pct(top)}</span>
            <span>{pct(bottom)}</span>
          </div>
        )
      }}
      col={(b, { bar }) => (
        <>
          <span className="td-inc-rev" style={bar(b.revenue)} />
          <span className={'td-inc-net ' + tone(b)} style={bar(b.netIncome)} />
        </>
      )}
      tip={(b) => (
        <>
          <span>{b.title}</span>
          <span>
            {t('tdPeriodTo')} {formatDay(b.end * 1000)}
          </span>
          <span>
            {t('tdIncRevenue')} {compactValue(b.revenue)}
          </span>
          <span className={tone(b)}>
            {t('tdIncNet')} {compactValue(b.netIncome)}
          </span>
          <span className="td-inc-margin">
            {t('tdIncMargin')} {pct(b.margin)}
          </span>
          {b.derived && <span className="td-eps-gaap">{t('tdEpsDerived')}</span>}
        </>
      )}
      legend={
        <div className="td-inc-legend">
          <span className="rev">{t('tdIncRevenue')}</span>
          <span className="net">{t('tdIncNet')}</span>
          <span className="margin">{t('tdIncMargin')}</span>
        </div>
      }
      columns={[
        { head: t('tdEpsColPeriod'), cell: (b) => b.title },
        { head: t('tdEpsColEnd'), cell: (b) => formatDay(b.end * 1000) },
        { head: t('tdIncRevenue'), cell: (b) => compactValue(b.revenue) },
        { head: t('tdIncNet'), cell: (b) => compactValue(b.netIncome), tone },
        { head: t('tdIncMargin'), cell: (b) => pct(b.margin) },
        {
          head: t('tdEpsColSource'),
          cell: (b) =>
            t(b.sec ? 'tdIncSourceSec' : 'tdIncSourceStock') +
            (b.derived ? ` · ${t('tdEpsDerived')}` : ''),
          tone: () => 'td-eps-src'
        }
      ]}
    />
  )
}

export default IncomeChart
