import { useEffect, useState } from 'react'
import { t } from '../i18n'
import type { PushDevice } from '../../../shared/push'

// Server popover: the phones and browsers that receive the alerts with their page closed
function PushDevices(): React.JSX.Element | null {
  const [devices, setDevices] = useState<PushDevice[]>([])
  useEffect(() => {
    void window.api.push.devices().then(setDevices)
  }, [])
  if (devices.length === 0) return null
  return (
    <div className="srv-tunnel">
      <b>{t('srvPush')}</b>
      {devices.map((d) => (
        <div key={d.id} className="srv-row">
          <span className="srv-name">
            {d.name}
            {d.error && ` · ${t('srvPushError').replace('{e}', d.error)}`}
          </span>
          <button
            className="icon-btn"
            title={t('srvPushForget')}
            aria-label={t('srvPushForget')}
            onClick={() => void window.api.push.forget(d.id).then(setDevices)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}

export default PushDevices
