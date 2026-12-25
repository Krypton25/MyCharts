import { useMemo } from 'react'
import EquityCurve, { type Curve } from '../components/EquityCurve'
import { t } from '../i18n'
import { reportDay } from '../lib/format'
import type { StrategyReport } from '../../../shared/strategy'

// Equity of the strategy and value of a buy & hold of the same capital, over the tested bars
function StrategyEquity({ report }: { report: StrategyReport }): React.JSX.Element {
  const curves = useMemo(
    (): Curve[] => [
      {
        label: t('stratVsStrategy'),
        color: 'var(--strat-line)',
        steps: true,
        points: [
          { t: report.from, v: report.initialCapital },
          ...report.equity,
          { t: report.to, v: report.equityFinal }
        ]
      },
      { label: t('stratVsHold'), color: 'var(--strat-hold)', points: report.hold ?? [] }
    ],
    [report]
  )
  return (
    <EquityCurve
      curves={curves}
      day={reportDay(report)}
      info={[t('stratCurveTip'), t('stratHoldTip')]}
    />
  )
}

export default StrategyEquity
