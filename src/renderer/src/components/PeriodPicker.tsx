import { t } from '../i18n'
import Segmented from './Segmented'
import type { EpsPeriod } from '../../../shared/earnings'

// Quarter / Half year / Year, for the figures of the security details
function PeriodPicker({
  value,
  onChange
}: {
  value: EpsPeriod
  onChange: (p: EpsPeriod) => void
}): React.JSX.Element {
  return (
    <Segmented
      className="td-period"
      value={value}
      options={[
        { value: 'Q', label: t('tdEpsQuarter') },
        { value: 'H', label: t('tdEpsHalf') },
        { value: 'Y', label: t('tdEpsYear') }
      ]}
      onChange={onChange}
    />
  )
}

export default PeriodPicker
