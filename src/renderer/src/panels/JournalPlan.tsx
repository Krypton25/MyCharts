import { t } from '../i18n'
import { formatPrice } from '../lib/format'
import type { SavedPlan } from '../../../shared/planCheck'
import { SavedPlanLines } from './PlanSections'

// A plan saved from the Plan check: its prices, its grade and the reason of each line
export function PlanEntry({ plan }: { plan: SavedPlan }): React.JSX.Element {
  return (
    <>
      <div className="j-summary">
        {t(plan.side === 'long' ? 'jLong' : 'jShort')} @ {formatPrice(plan.entry)} · {t('pcStop')}{' '}
        {formatPrice(plan.stop)} · {t('pcTarget')} {formatPrice(plan.target)}
        {plan.grade && (
          <b>
            {' '}
            · {plan.grade} {plan.score}/100
          </b>
        )}
      </div>
      <SavedPlanLines lines={plan.lines} />
    </>
  )
}
