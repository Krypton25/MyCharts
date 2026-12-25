import { t } from '../i18n'
import ColorInput from './ColorInput'
import type { Candle } from '../../../shared/types'

// One compared symbol as the chart draws it
export interface CompareLine {
  id: string
  symbol: string
  color: string
  width: number
  visible: boolean
  candles: Candle[]
}

interface Props {
  line?: CompareLine
  onChange: (patch: { color?: string; width?: number; visible?: boolean }) => void
}

// The cogwheel of a compared symbol: how the line looks, and whether it is drawn. A compared symbol has no
// input of its own — it is a symbol, not a calculation.
function CompareSettingsForm({ line, onChange }: Props): React.JSX.Element {
  if (!line) return <div className="wl-hint small">{t('cmpGone')}</div>
  return (
    <div className="ind-form">
      <label className="al-check">
        <input
          type="checkbox"
          checked={line.visible}
          onChange={(e) => onChange({ visible: e.target.checked })}
        />{' '}
        {t('cmpVisible')}
      </label>
      <label className="al-field">
        <span className="st-label">{t('cmpColor')}</span>
        <ColorInput value={line.color} onChange={(v) => onChange({ color: v })} />
      </label>
      <label className="al-field">
        <span className="st-label">{t('cmpWidth')}</span>
        <select
          className="tf-select"
          value={String(line.width)}
          onChange={(e) => onChange({ width: Number(e.target.value) })}
        >
          {[1, 2, 3, 4].map((w) => (
            <option key={w} value={w}>
              {w} px
            </option>
          ))}
        </select>
      </label>
      <div className="wl-hint small">{t('cmpAbout')}</div>
    </div>
  )
}

export default CompareSettingsForm
