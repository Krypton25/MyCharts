import { t, type TextKey } from '../i18n'
import PushToggle from './PushToggle'
import { canVibrate, useAlertDevice, vibrate, type AlertDevice } from '../lib/alertDevice'

const TOGGLES: { key: keyof AlertDevice; label: TextKey }[] = [
  { key: 'sound', label: 'alDevSound' },
  { key: 'vibrate', label: 'alDevVibrate' },
  { key: 'banner', label: 'alDevBanner' }
]

// What the alerts do on this phone or browser, whatever the PC does (Alerts panel and Settings)
function AlertDeviceToggles(): React.JSX.Element {
  const [device, setDevice] = useAlertDevice()
  return (
    <div className="al-device" title={t('alDevTip')}>
      <span className="oc-label">{t('alDevTitle')}</span>
      {TOGGLES.filter(({ key }) => key !== 'vibrate' || canVibrate()).map(({ key, label }) => (
        <button
          key={key}
          className={'pill' + (device[key] ? ' on' : '')}
          aria-pressed={device[key]}
          onClick={() => {
            setDevice({ [key]: !device[key] })
            if (key === 'vibrate' && !device.vibrate) vibrate()
          }}
        >
          {t(label)}
        </button>
      ))}
      <PushToggle />
    </div>
  )
}

export default AlertDeviceToggles
