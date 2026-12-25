import { t } from '../i18n'
import { useLineLost } from '../lib/connection'
import { formatHour } from '../lib/format'

// Web client: said as long as nothing comes from the PC any more, over everything else and without catching the finger
function ConnectionNotice(): React.JSX.Element | null {
  const since = useLineLost()
  if (since === null) return null
  const time = formatHour(since)
  return (
    <div className="line-notice" role="status">
      <strong>{t('webLineLost')}</strong> {t('webLineLostSince').replace('{time}', time)}
    </div>
  )
}

export default ConnectionNotice
