import { t } from '../i18n'
import { GlobeIcon } from './Icons'
import { setOnlineLocal, useOnline } from '../lib/online'

// Globe of the top bar, "Main: Online / Offline": green dot online, orange and struck through offline, when no live or periodic request leaves the app
function OnlineSwitch(): React.JSX.Element {
  const online = useOnline()
  const toggle = (): void => {
    const next = !online
    setOnlineLocal(next)
    void window.api.app.setSettings({ online: next }).then((s) => setOnlineLocal(s.online))
  }
  return (
    <button
      type="button"
      className={'icon-btn bar-icon' + (online ? '' : ' warn')}
      title={online ? t('onlineTipOn') : t('onlineTipOff')}
      aria-label={online ? t('onlineTipOn') : t('onlineTipOff')}
      aria-pressed={online}
      disabled={window.api.remote} // the PC decides; the others only see it
      onClick={toggle}
    >
      <GlobeIcon off={!online} />
      <span className={'state-dot ' + (online ? 'ok' : 'warn')} />
    </button>
  )
}

export default OnlineSwitch
