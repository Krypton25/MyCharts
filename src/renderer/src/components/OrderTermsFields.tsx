import { t } from '../i18n'
import { DEFAULT_FUNDING_HOURS, DEFAULT_FUNDING_PCT, type PaperKind } from '../../../shared/paper'
import NumberInput from './NumberInput'
import Segmented from './Segmented'

export interface OrderTerms {
  kind: PaperKind
  leverage: number
  fundingPct: number // maintenance fee of a perpetual, % per period: it varies, so it is set for each order
  fundingHours: number
}
export const DEFAULT_TERMS: OrderTerms = {
  kind: 'spot',
  leverage: 1,
  fundingPct: DEFAULT_FUNDING_PCT,
  fundingHours: DEFAULT_FUNDING_HOURS
}
// What an order keeps of them
export const termsOf = (x: OrderTerms): Partial<OrderTerms> & { kind: PaperKind } =>
  x.kind === 'perp' ? x : { kind: 'spot', leverage: 1 }

// Spot or perpetual, with the leverage and the funding of a perpetual
function OrderTermsFields({
  value,
  onChange
}: {
  value: OrderTerms
  onChange: (value: OrderTerms) => void
}): React.JSX.Element {
  const field = (
    key: 'leverage' | 'fundingPct' | 'fundingHours',
    min: number,
    max: number,
    width: number,
    step: number
  ): React.JSX.Element => (
    <NumberInput
      value={value[key]}
      min={min}
      max={max}
      step={step}
      width={width}
      onChange={(v) => onChange({ ...value, [key]: v })}
    />
  )
  return (
    <>
      <Segmented
        value={value.kind}
        options={[
          { value: 'spot', label: t('paperSpot') },
          { value: 'perp', label: t('paperPerp') }
        ]}
        onChange={(kind) => onChange({ ...value, kind })}
      />
      {value.kind === 'perp' && (
        <>
          <label className="paper-lev" title={t('paperLeverageTip')}>
            {field('leverage', 1, 125, 52, 1)}×
          </label>
          <label className="paper-lev" title={t('paperFundingTip')}>
            {field('fundingPct', -5, 5, 58, 0.01)}%/{field('fundingHours', 1, 168, 36, 1)}h
          </label>
        </>
      )}
    </>
  )
}

export default OrderTermsFields
