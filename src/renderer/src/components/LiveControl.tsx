import { t } from '../i18n'
import RefreshSelect from './RefreshSelect'
import { REFRESH_CHART, minSeconds, type RefreshRate } from '../../../shared/refresh'

interface LiveControlProps {
  providerId: string
  rate: RefreshRate | null // null = Live off
  onChange: (rate: RefreshRate | null) => void
}

// Refresh rate of the chart: Live on (the fastest the source gives for free), a fixed rate, open/close, daily, or off.
// The fixed rates the source cannot serve are not offered.
function LiveControl({ providerId, rate, onChange }: LiveControlProps): React.JSX.Element {
  const min = minSeconds(providerId)
  const options = REFRESH_CHART.filter((r) => typeof r !== 'number' || r >= min)
  return (
    <span className="live-wrap" title={t('rfTip')}>
      <span className={'live-dot' + (rate !== null ? ' on' : '')} />
      <RefreshSelect
        value={rate}
        options={options}
        onChange={onChange}
        offLabel={t('liveOff')}
        title={`${t('liveTip')}. ${t('rfTip')}`}
        className="tf-select live-select"
        place="chart"
        chart
      />
    </span>
  )
}

export default LiveControl
