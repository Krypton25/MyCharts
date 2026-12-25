import { t } from '../i18n'
import { applyPerformanceMode, usePerformanceMode } from '../lib/performanceMode'

// ⚡ next to the globe (OnlineSwitch): Performance mode on / off for the whole app (lib/performanceMode.ts)
function PerformanceSwitch(): React.JSX.Element {
  const on = usePerformanceMode()
  return (
    <button
      type="button"
      className={'icon-btn bar-icon perf-switch' + (on ? ' on' : '')}
      title={on ? t('perfModeOn') : t('perfModeOff')}
      aria-label={t('setPerformanceMode')}
      aria-pressed={on}
      onClick={() => applyPerformanceMode(!on)}
    >
      ⚡
    </button>
  )
}

export default PerformanceSwitch
