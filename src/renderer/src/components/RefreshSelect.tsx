import { t } from '../i18n'
import { isIntradayRate, refreshLabel, type RefreshRate } from '../../../shared/refresh'
import { perfSuffix, type LivePlace } from '../lib/liveRates'
import { usePerformanceMode } from '../lib/performanceMode'

// Text of a refresh rate. With a place, Performance mode adds " ⚡ 5s" to 'live'
export function rateText(rate: RefreshRate, place?: LivePlace, perf = false): string {
  if (rate === 'live') return t('rfLive') + (place ? perfSuffix(place, perf) : '')
  if (rate === 'openclose') return t('rfOpenClose')
  if (rate === 'daily') return t('rfDaily')
  return refreshLabel(rate)
}

interface RefreshSelectProps {
  value: RefreshRate | null // null = off (only when `offLabel` is given)
  options: RefreshRate[]
  onChange: (v: RefreshRate | null) => void
  offLabel?: string // adds an "off" entry at the end
  chart?: boolean
  autoLabel?: string // adds an "Auto" entry first (alerts): value null
  title?: string
  className?: string
  daily?: string // the source gives one set of figures a day: no intraday rate, and this text says why
  place?: LivePlace // where the menu is: "Live" shows its Performance mode rate (lib/liveRates.ts)
}

const key = (r: RefreshRate | null): string => (r === null ? 'off' : String(r))

// One menu of refresh rates for the watchlist, the chart's Live and the alerts
function RefreshSelect({
  value,
  options,
  onChange,
  offLabel,
  autoLabel,
  chart = false,
  title,
  className,
  daily,
  place
}: RefreshSelectProps): React.JSX.Element {
  const perf = usePerformanceMode()
  return (
    <select
      className={className ?? 'tf-select'}
      value={key(value)}
      // first line of the tooltip: why Equities does not follow the fastest rates
      title={`⚠ ${daily ?? (chart ? t('rfStockNoteChart') : t('rfStockNote'))}\n\n${title ?? t('rfTip')}`}
      onChange={(e) => {
        const v = e.target.value
        if (v === 'off') onChange(null)
        else if (v === 'live' || v === 'openclose' || v === 'daily') onChange(v)
        else onChange(Number(v))
      }}
    >
      {autoLabel && <option value="off">{autoLabel}</option>}
      {options.map((r) => (
        <option key={String(r)} value={String(r)} disabled={!!daily && isIntradayRate(r)}>
          {rateText(r, place, perf)}
        </option>
      ))}
      {offLabel && <option value="off">{offLabel}</option>}
    </select>
  )
}

export default RefreshSelect
