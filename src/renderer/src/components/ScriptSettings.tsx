import { useState } from 'react'
import { t } from '../i18n'
import type { InputValue, ScriptDef } from '../../../shared/indicators'
import { InputsEditor } from './IndicatorInputs'
import { GearIcon } from './Icons'

// Which script a filter or a condition reads
export function ScriptSelect({
  scriptId,
  name,
  scripts,
  onPick
}: {
  scriptId: string
  name: string // of the saved one, when it is no longer there
  scripts: ScriptDef[]
  onPick: (script: ScriptDef) => void
}): React.JSX.Element {
  return (
    <select
      className="tf-select scr-script"
      value={scriptId}
      title={t('scrScriptTip')}
      onChange={(e) => {
        const next = scripts.find((s) => s.id === e.target.value)
        if (next) onPick(next)
      }}
    >
      {!scripts.some((s) => s.id === scriptId) && (
        <option value={scriptId}>{name || t('scrPickScript')}</option>
      )}
      {scripts.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </select>
  )
}

type Inputs = Record<string, InputValue>
const orNone = (v: Inputs): Inputs | undefined => (Object.keys(v).length > 0 ? v : undefined)

// ⚙ of that script: its parameters for this filter or condition only (undefined: those of the script)
export function ScriptSettings({
  script,
  inputs,
  chartInputs,
  onChange
}: {
  script: ScriptDef
  inputs: Inputs | undefined
  chartInputs?: Inputs // settings of this script on the active chart, when it is there
  onChange: (inputs: Inputs | undefined) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [turn, setTurn] = useState(0) // remounts the boxes when they are replaced at once
  const changed = Object.keys(inputs ?? {}).length
  return (
    <>
      <button
        className={'icon-btn scr-gear' + (changed > 0 ? ' on' : '')}
        title={
          changed > 0
            ? t('scrSettingsChanged').replace('{n}', String(changed))
            : t('scrSettingsDefault')
        }
        onClick={() => setOpen(!open)}
      >
        <GearIcon />
        {changed > 0 ? ` ${changed}` : ''}
      </button>
      {open && (
        <div className="scr-script-settings">
          <div className="scr-settings-bar">
            <span className="oc-label">{t('scrSettingsTitle')}</span>
            {chartInputs && (
              <button
                className="pill"
                title={t('scrFromChartTip')}
                onClick={() => {
                  onChange(orNone({ ...chartInputs }))
                  setTurn((k) => k + 1)
                }}
              >
                {t('scrFromChart')}
              </button>
            )}
          </div>
          <InputsEditor
            key={`${script.id}:${turn}`}
            code={script.code}
            values={inputs ?? {}}
            idKey={`${script.id}:${turn}`}
            onChange={(v) => {
              onChange(orNone(v))
              if (!orNone(v)) setTurn((k) => k + 1)
            }}
          />
        </div>
      )}
    </>
  )
}
