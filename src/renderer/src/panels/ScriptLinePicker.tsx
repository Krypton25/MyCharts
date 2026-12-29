import { t } from '../i18n'
import { useScriptLook } from '../lib/scriptLook'
import { HiddenLines, ScriptSelect, ScriptSettings } from '../components/ScriptSettings'
import type { InputValue, ScriptDef } from '../../../shared/indicators'
import { showLines } from '../../../shared/scriptLines'

export interface ScriptLine {
  scriptId: string
  name: string
  plot: string
  inputs?: Record<string, InputValue>
}

interface Props {
  value: ScriptLine
  scripts: ScriptDef[]
  providerId: string // the chart's symbol: the script is run on it once to list its lines
  symbol: string
  chartInputs?: Record<string, InputValue> // settings of this script on the active chart, when it is there
  onChange: (next: ScriptLine) => void
}

// One line (plot) of an indicator script, with the script's settings: the reference of a "price vs" condition
export default function ScriptLinePicker({
  value,
  scripts,
  providerId,
  symbol,
  chartInputs,
  onChange
}: Props): React.JSX.Element {
  const def = scripts.find((s) => s.id === value.scriptId)
  const look = useScriptLook(def, value.inputs, providerId, symbol, ({ plots }) => {
    // a script just picked: its first line
    if (plots.length > 0 && !plots.includes(value.plot)) onChange({ ...value, plot: plots[0] })
  })
  const lines = look !== null && typeof look !== 'string' ? look.plots : []
  const kept = value.plot && !lines.includes(value.plot) ? [value.plot, ...lines] : lines

  return (
    <>
      <ScriptSelect
        scriptId={value.scriptId}
        name={value.name}
        scripts={scripts}
        onPick={(s) => onChange({ scriptId: s.id, name: s.name, plot: '', inputs: undefined })}
      />
      {def && (
        <select
          className="tf-select"
          value={value.plot}
          title={typeof look === 'string' ? look : undefined}
          onChange={(e) => {
            const plot = e.target.value
            // a line hidden by the script's own box is turned on: it would have no value
            onChange({ ...value, plot, inputs: showLines(def.code, value.inputs, [plot]) })
          }}
        >
          {look === null && <option value={value.plot}>{t('loading')}</option>}
          {typeof look === 'string' && (
            <option value={value.plot}>{value.plot || t('scrNoLines')}</option>
          )}
          {kept.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      )}
      {def && (
        <HiddenLines
          script={def}
          inputs={value.inputs}
          lines={[value.plot]}
          onChange={(inputs) => onChange({ ...value, inputs })}
        />
      )}
      {def && (
        <ScriptSettings
          script={def}
          inputs={value.inputs}
          chartInputs={chartInputs}
          onChange={(inputs) => onChange({ ...value, inputs })}
        />
      )}
    </>
  )
}
