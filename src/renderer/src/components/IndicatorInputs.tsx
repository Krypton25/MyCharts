import { useCallback, useEffect, useMemo, useRef } from 'react'
import { t } from '../i18n'
import type { InputValue } from '../../../shared/indicators'
import { parsePineInputs, pineTimeframeLabel, type PineInput } from '../lib/pineInputs'
import { displayInputTitle } from '../../../shared/pineTitles'
import { MAX_INPUT_TEXT, type IndicatorsApi } from '../lib/useIndicatorManager'
import InfoDot from './InfoDot'
import ColorInput from './ColorInput'
import NumberInput from './NumberInput'

// Parameters (the input.* of the Pine script) of one indicator on the chart.
// Used by the indicator manager and by the cogwheel of the chart legend.
// Layout of the script: `group = "..."` makes a section, `inline = "..."` puts the inputs on one row.
const DEBOUNCE_MS = 350

function IndicatorInputs({
  indicators,
  uid
}: {
  indicators: IndicatorsApi
  uid: string
}): React.JSX.Element | null {
  const a = indicators.active.find((x) => x.uid === uid)
  const code = a ? indicators.byId.get(a.scriptId)?.code : undefined
  if (!a || !code) return null
  return (
    <InputsEditor
      key={a.uid}
      code={code}
      values={a.inputs}
      idKey={a.uid}
      onChange={(v) => indicators.setInputs(a.uid, v)}
      busy={indicators.status[a.uid]?.busy === true}
    />
  )
}

// The editor itself, for any script and any set of values (also the screener's indicator filters)
export function InputsEditor({
  code,
  values,
  idKey,
  onChange,
  busy = false
}: {
  code: string
  values: Record<string, InputValue> // the inputs changed from the script's defaults, by title
  idKey: string // remounts the text and number boxes when it changes
  onChange: (values: Record<string, InputValue>) => void
  busy?: boolean
}): React.JSX.Element | null {
  const timer = useRef<number | null>(null)
  const draft = useRef<Record<string, InputValue> | null>(null)
  const send = useRef(onChange)
  useEffect(() => {
    send.current = onChange
  })
  // A change still waiting is sent at once: the window closes, a checkbox is ticked
  const flush = useCallback((): void => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    if (draft.current) send.current(draft.current)
    draft.current = null
  }, [])
  useEffect(() => flush, [flush])
  const inputs = useMemo(() => parsePineInputs(code), [code])
  // Sections in order of appearance; inside a section, the inputs that share an `inline` key form one row
  const groups = useMemo(() => {
    const out: { name: string | undefined; rows: { key: string; items: PineInput[] }[] }[] = []
    for (const inp of inputs) {
      let g = out.find((x) => x.name === inp.group)
      if (!g) out.push((g = { name: inp.group, rows: [] }))
      const last = g.rows[g.rows.length - 1]
      if (inp.inline !== undefined && last && last.key === inp.inline) last.items.push(inp)
      else g.rows.push({ key: inp.inline ?? `\u0000${inp.title}`, items: [inp] })
    }
    return out
  }, [inputs])
  if (inputs.length === 0) return null

  const control = (inp: PineInput): React.JSX.Element => {
    const overridden = values[inp.title] !== undefined
    const current = values[inp.title] ?? inp.defval
    // Typing a number would otherwise recompute the whole script at every keystroke: the change is sent once
    // the user stops for a moment. A checkbox or a list is a single act, so it goes through at once.
    const set = (v: InputValue, instant = false): void => {
      draft.current = { ...(draft.current ?? values), [inp.title]: v }
      if (timer.current !== null) window.clearTimeout(timer.current)
      if (instant) flush()
      else timer.current = window.setTimeout(flush, DEBOUNCE_MS)
    }
    if (inp.kind === 'bool')
      return (
        <input
          type="checkbox"
          checked={current === true}
          onChange={(e) => set(e.target.checked, true)}
        />
      )
    if (inp.options)
      return (
        <select
          value={String(current)}
          onChange={(e) => {
            const o = inp.options?.find((x) => String(x) === e.target.value)
            if (o !== undefined) set(o, true)
          }}
        >
          {inp.options.map((o) => (
            <option key={String(o)} value={String(o)}>
              {o === '' ? 'Chart' : inp.timeframe ? pineTimeframeLabel(String(o)) : String(o)}
            </option>
          ))}
        </select>
      )
    if (inp.kind === 'color') {
      const c = String(current)
      return <ColorInput alpha value={c} onChange={(v) => set(v, true)} />
    }
    if (inp.kind === 'string')
      return (
        <input
          type="text"
          maxLength={MAX_INPUT_TEXT}
          key={`${idKey}:${inp.title}:${overridden}`}
          defaultValue={String(current)}
          onChange={(e) => set(e.target.value)}
        />
      )
    return (
      <NumberInput
        className="ind-num"
        width={52} // room for a ratio such as 0.886 or 3.543
        step={inp.step ?? 1}
        min={inp.min}
        max={inp.max}
        integer={inp.kind === 'int'}
        value={Number(current)}
        onChange={(v) => set(v)}
      />
    )
  }

  // A checkbox reads better after its title's left edge, so it comes first; the other controls follow their title.
  // The ⓘ sits after the title, except for the last field of a row: there it ends the row, after the field.
  const cell = (inp: PineInput, inRow: boolean, last = false): React.JSX.Element => {
    const info = inp.tooltip ? (
      <InfoDot text={inp.tooltip} align={inRow ? 'right' : 'left'} />
    ) : null
    const atEnd = inRow && last && inp.kind !== 'bool'
    return (
      <span className={'ind-cell' + (inp.kind === 'bool' ? ' bool' : '')} key={inp.title}>
        {inp.kind === 'bool' && control(inp)}
        <span className="ind-cell-title">
          {displayInputTitle(inp.title, inp.group)}
          {!atEnd && info}
        </span>
        {inp.kind !== 'bool' && control(inp)}
        {atEnd && info}
      </span>
    )
  }

  return (
    <div className="ind-inputs">
      {groups.map((grp, gi) => (
        <div className="ind-section" key={(grp.name ?? '') + gi}>
          {grp.name && <div className="ind-group">{grp.name}</div>}
          {grp.rows.map((row) =>
            row.items.length === 1 ? (
              <label className="ind-input" key={row.key}>
                {cell(row.items[0], false)}
              </label>
            ) : (
              <div className="ind-input ind-row" key={row.key}>
                {row.items.map((inp, i) => cell(inp, true, i === row.items.length - 1))}
              </div>
            )
          )}
        </div>
      ))}
      <div className="ind-foot">
        <button
          className="ind-btn"
          onClick={() => {
            draft.current = {}
            flush()
          }}
        >
          {t('indReset')}
        </button>
        {busy && <span className="oc-label">{t('indUpdating')}</span>}
      </div>
    </div>
  )
}

export default IndicatorInputs
