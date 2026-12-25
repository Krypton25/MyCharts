import { t } from '../i18n'
import type { VolumeApi } from '../lib/useVolumeSettings'
import ColorInput from './ColorInput'
import NumberInput from './NumberInput'

// Parameters of the volume (window opened by the cogwheel of its legend line)
function VolumeSettingsForm({ volume }: { volume: VolumeApi }): React.JSX.Element {
  const { settings, update } = volume
  return (
    <div className="ind-inputs">
      <label className="ind-input">
        <span>{t('volMa')}</span>
        <input
          type="checkbox"
          checked={settings.maOn}
          onChange={(e) => update({ maOn: e.target.checked })}
        />
      </label>
      <label className="ind-input">
        <span>{t('volMaLength')}</span>
        <NumberInput
          value={settings.maLength}
          min={1}
          max={500}
          integer
          onChange={(maLength) => update({ maLength })}
        />
      </label>
      <label className="ind-input">
        <span>{t('volMaColor')}</span>
        <ColorInput
          value={settings.maColor}
          align="right"
          onChange={(v) => update({ maColor: v })}
        />
      </label>
    </div>
  )
}

export default VolumeSettingsForm
