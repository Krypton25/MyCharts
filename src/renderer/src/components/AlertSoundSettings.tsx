import { t } from '../i18n'
import AlertDeviceToggles from './AlertDeviceToggles'
import SettingHeader from './SettingHeader'
import { blockId } from '../lib/settingsBlocks'
import { SettingRow, Slider } from './SettingParts'
import { playAlertSound, useAlertVolume } from '../lib/alertSound'

// Settings > System: volume of the alert sound (the Alerts panel has a button that opens here)
function AlertSoundSettings(): React.JSX.Element {
  const [volume, setVolume] = useAlertVolume()
  return (
    <div className="setting" id={blockId('alerts')}>
      <SettingHeader
        title={t('alSoundTitle')}
        info={t(window.api.remote ? 'alSoundInfoRemote' : 'alSoundInfo')}
      />
      {window.api.remote && <AlertDeviceToggles />}
      <SettingRow label={t('alSoundVolume')}>
        <Slider value={volume} min={0} max={100} step={5} unit="%" onChange={setVolume} />
        <button className="pill" disabled={volume === 0} onClick={() => playAlertSound(volume)}>
          {t('alSoundListen')}
        </button>
      </SettingRow>
    </div>
  )
}

export default AlertSoundSettings
