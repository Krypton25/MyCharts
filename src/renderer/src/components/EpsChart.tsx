import { useCallback } from 'react'
import { t } from '../i18n'
import { formatDay, formatPercent } from '../lib/format'
import { epsBars, type EpsBar, type EpsPeriod } from '../../../shared/earnings'
import type { EarningsPoint } from '../../../shared/fundamentals'
import PeriodBars from './PeriodBars'

const beatOf = (b: EpsBar): boolean | null =>
  b.actual !== null && b.estimate !== null ? b.actual >= b.estimate : null
const tone = (b: EpsBar): string => {
  const beat = beatOf(b)
  return beat === null ? '' : beat ? 'up' : 'down'
}
// three decimals for the small EPS of older years once split-adjusted
const fmt = (v: number | null): string =>
  v === null ? '—' : v.toFixed(v !== 0 && Math.abs(v) < 0.1 ? 3 : 2)
const sourceOf = (b: EpsBar): string =>
  b.gaap ? t('tdEpsGaap') + (b.derived ? ` · ${t('tdEpsDerived')}` : '') : t('tdEpsAdjusted')
const surpriseOf = (b: EpsBar): number | null =>
  b.actual !== null && b.estimate !== null && b.estimate !== 0
    ? ((b.actual - b.estimate) / Math.abs(b.estimate)) * 100
    : null

// Reported EPS against what was expected: a full bar for the estimate, a narrower one in front for what the
// company actually reported, green when it beat the estimate. The latest quarters come from Equities (adjusted EPS
// with estimates), the older ones from the SEC filings (GAAP, no estimate).
function EpsChart({
  points,
  fiscalYearEnd,
  fiscalYear
}: {
  points: EarningsPoint[]
  fiscalYearEnd?: number
  fiscalYear?: number
}): React.JSX.Element {
  const read = useCallback(
    (period: EpsPeriod) =>
      epsBars(points, period, { end: fiscalYearEnd, name: fiscalYear }).filter(
        (b) => b.actual !== null || b.estimate !== null
      ),
    [points, fiscalYearEnd, fiscalYear]
  )
  return (
    <PeriodBars
      title={t('tdEpsHistory')}
      read={read}
      height={60}
      values={(b) => [b.actual, b.estimate]}
      colClass={(b) => (b.gaap ? 'gaap' : '')}
      col={(b, { bar }) => (
        <>
          <span className="td-eps-est" style={bar(b.estimate)} />
          <span className={'td-eps-act ' + tone(b)} style={bar(b.actual)} />
        </>
      )}
      tip={(b) => (
        <>
          <span>{b.title}</span>
          <span>
            {t('tdPeriodTo')} {formatDay(b.end * 1000)}
          </span>
          {b.estimate !== null && (
            <span>
              {t('tdEst')} {fmt(b.estimate)}
            </span>
          )}
          <span className={tone(b)}>
            {t('tdEpsActual')} {fmt(b.actual)}
          </span>
          {b.gaap && <span className="td-eps-gaap">{sourceOf(b)}</span>}
        </>
      )}
      columns={[
        { head: t('tdEpsColPeriod'), cell: (b) => b.title },
        { head: t('tdEpsColEnd'), cell: (b) => formatDay(b.end * 1000) },
        { head: t('tdEpsColEstimate'), cell: (b) => fmt(b.estimate) },
        { head: t('tdEpsColReported'), cell: (b) => fmt(b.actual), tone },
        { head: t('tdEpsColSurprise'), cell: (b) => formatPercent(surpriseOf(b), 1), tone },
        { head: t('tdEpsColSource'), cell: sourceOf, tone: () => 'td-eps-src' }
      ]}
    />
  )
}

export default EpsChart
