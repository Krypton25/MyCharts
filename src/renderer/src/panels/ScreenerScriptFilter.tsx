import { useId } from 'react'
import { t, type TextKey } from '../i18n'
import {
  LABEL_STYLES,
  PLOT_SHAPES,
  SCRIPT_LOOKBACK_MAX,
  SCRIPT_SIGNAL_OPS,
  alertTitlesOf,
  colorOf,
  isBackgroundOp,
  isDrawnOp,
  isLabelOp,
  type ColorFamily,
  type ScriptFilter,
  type ScriptSignalOp,
  type ScriptVs
} from '../../../shared/screener'
import type { InputValue, ScriptDef } from '../../../shared/indicators'
import { showLines } from '../../../shared/scriptLines'
import { HiddenLines, ScriptSelect, ScriptSettings } from '../components/ScriptSettings'
import { uniq, useScriptLook } from '../lib/scriptLook'

const OP_LABEL: Record<ScriptSignalOp, TextKey> = {
  value: 'scrSigValue',
  noValue: 'scrSigNoValue',
  '>': 'scrSigAbove',
  '<': 'scrSigBelow',
  crossUp: 'scrSigCrossUp',
  crossDown: 'scrSigCrossDown',
  alert: 'scrSigAlert',
  bgOn: 'scrSigBgOn',
  bgEnter: 'scrSigBgEnter',
  bgExit: 'scrSigBgExit',
  labelNew: 'scrSigLabelNew',
  labelGone: 'scrSigLabelGone',
  shape: 'scrSigShape'
}
// What a signal reads: switching to another kind clears what was picked for the previous one
const kindOf = (op: ScriptSignalOp): string =>
  op === 'alert'
    ? 'alert'
    : isBackgroundOp(op)
      ? 'bg'
      : isLabelOp(op)
        ? 'label'
        : op === 'shape'
          ? 'shape'
          : 'line'
const FAMILY_LABEL: Record<ColorFamily, TextKey> = {
  red: 'colRed',
  orange: 'colOrange',
  yellow: 'colYellow',
  green: 'colGreen',
  teal: 'colTeal',
  blue: 'colBlue',
  purple: 'colPurple',
  pink: 'colPink',
  gray: 'colGray',
  white: 'colWhite',
  black: 'colBlack'
}

// The colours a script paints (backgrounds, labels or markers), as choices: each family, then each of its shades when it has several
// (darkest first). Keys: see colorMatches in shared/screener.ts
function colorChoices(colors: string[]): { key: string; label: string }[] {
  const shades = new Map<ColorFamily, number[]>()
  for (const css of colors) {
    const c = colorOf(css)
    if (!c) continue
    const list = shades.get(c.family) ?? []
    if (!list.includes(c.alpha)) list.push(c.alpha)
    shades.set(c.family, list)
  }
  const out: { key: string; label: string }[] = []
  for (const [family, alphas] of shades) {
    const name = t(FAMILY_LABEL[family])
    if (alphas.length === 1) {
      out.push({ key: family, label: name })
      continue
    }
    out.push({ key: family, label: t('scrColAny').replace('{c}', name) })
    alphas
      .sort((a, b) => b - a)
      .forEach((alpha, k) =>
        out.push({
          key: `${family}@${alpha}`,
          label:
            alphas.length === 2
              ? t(k === 0 ? 'scrColDark' : 'scrColLight').replace('{c}', name)
              : t('scrColShade')
                  .replace('{c}', name)
                  .replace('{n}', String(k + 1))
        })
      )
  }
  return out
}
const VS_LABEL: Record<ScriptVs, TextKey> = {
  level: 'scrVsLevel',
  close: 'scrVsClose',
  plot: 'scrVsPlot'
}

interface Props {
  f: ScriptFilter
  scripts: ScriptDef[]
  providerId: string // the chart's symbol: the script is run on it once to know its lines
  symbol: string
  chartInputs?: Record<string, InputValue> // settings of this script on the active chart, when it is there
  onChange: (next: ScriptFilter) => void
  numberInput: (value: number, onChange: (v: number) => void, width?: number) => React.JSX.Element
}

// The controls of a screener filter on the signal of an indicator script (see ScriptFilter in shared/screener.ts)
export default function ScreenerScriptFilter({
  f,
  scripts,
  providerId,
  symbol,
  chartInputs,
  onChange,
  numberInput
}: Props): React.JSX.Element {
  const def = scripts.find((s) => s.id === f.scriptId)
  const lineMode = f.op !== 'alert' && !isDrawnOp(f.op)
  const listId = useId()
  const look = useScriptLook(
    def,
    f.inputs,
    providerId,
    symbol,
    ({ plots }) => {
      // a script just picked: its first line
      if (lineMode && plots.length > 0 && !plots.includes(f.plot))
        onChange({ ...f, plot: plots[0] })
    },
    lineMode
  )

  const plots = look === null ? null : typeof look === 'string' ? look : look.plots
  const lines = Array.isArray(plots) ? plots : []
  const withKept = (list: string[], kept: string): string[] =>
    kept && !list.includes(kept) ? [kept, ...list] : list
  const seen = look !== null && typeof look !== 'string' ? look : null
  const colors = seen
    ? colorChoices(
        isLabelOp(f.op) ? seen.labelColors : f.op === 'shape' ? seen.shapeColors : seen.colors
      )
    : []
  // shapes found on the chart's symbol first, then the others the script could draw
  const shapes = isLabelOp(f.op)
    ? uniq([...(seen?.labelStyles ?? []), ...LABEL_STYLES])
    : uniq([...(seen?.shapeKinds ?? []), ...PLOT_SHAPES])
  const colorSelect = (
    value: string,
    set: (key: string) => void,
    tip: TextKey
  ): React.JSX.Element => (
    <select
      className="tf-select"
      value={value}
      title={t(tip)}
      onChange={(e) => set(e.target.value)}
    >
      <option value="">{t('scrAnyColor')}</option>
      {value && !colors.some((c) => c.key === value) && <option value={value}>{value}</option>}
      {colors.map((c) => (
        <option key={c.key} value={c.key}>
          {c.label}
        </option>
      ))}
    </select>
  )
  const shapeSelect = (
    <select
      className="tf-select"
      value={f.shape ?? ''}
      title={t('scrShapeTip')}
      onChange={(e) => onChange({ ...f, shape: e.target.value || undefined })}
    >
      <option value="">{t('scrAnyShape')}</option>
      {withKept(shapes, f.shape ?? '').map((x) => (
        <option key={x} value={x}>
          {x}
        </option>
      ))}
    </select>
  )
  const alerts = def ? alertTitlesOf(def.code) : []
  // a level, the close or another line: only for the comparisons and crossings of a line
  const compare = f.op === '>' || f.op === '<' || f.op === 'crossUp' || f.op === 'crossDown'

  // the lines read; one hidden by the script's own box is turned on when it is picked: it would have no value
  const linesOf = (x: ScriptFilter): string[] =>
    x.vs === 'plot' && compare ? [x.plot, x.plot2] : [x.plot]
  const pickLine = (patch: Partial<ScriptFilter>): void => {
    const next = { ...f, ...patch }
    onChange(def ? { ...next, inputs: showLines(def.code, f.inputs, linesOf(next)) } : next)
  }

  return (
    <>
      <ScriptSelect
        scriptId={f.scriptId}
        name={f.name}
        scripts={scripts}
        onPick={(s) =>
          onChange({ ...f, scriptId: s.id, name: s.name, plot: '', plot2: '', inputs: undefined })
        }
      />
      <select
        className="tf-select"
        value={f.op}
        onChange={(e) => {
          const op = e.target.value as ScriptSignalOp
          if (kindOf(op) === kindOf(f.op)) return onChange({ ...f, op })
          onChange({
            ...f,
            op,
            plot: kindOf(op) === 'line' ? (lines[0] ?? '') : '',
            text: undefined,
            shape: undefined,
            color: undefined
          })
        }}
      >
        {SCRIPT_SIGNAL_OPS.map((op) => (
          <option key={op} value={op}>
            {t(OP_LABEL[op])}
          </option>
        ))}
      </select>
      {isBackgroundOp(f.op) ? (
        colorSelect(f.plot, (key) => onChange({ ...f, plot: key }), 'scrColorTip')
      ) : isLabelOp(f.op) ? (
        <>
          <input
            className="wl-input scr-label-text"
            list={listId}
            value={f.text ?? ''}
            placeholder={t('scrAnyText')}
            title={t('scrLabelTextTip')}
            onChange={(e) => onChange({ ...f, text: e.target.value || undefined })}
          />
          <datalist id={listId}>
            {(seen?.labelTexts ?? []).map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
          {shapeSelect}
          {colorSelect(
            f.color ?? '',
            (key) => onChange({ ...f, color: key || undefined }),
            'scrLabelColorTip'
          )}
        </>
      ) : f.op === 'shape' ? (
        <>
          <select
            className="tf-select"
            value={f.plot}
            title={t('scrShapeTitleTip')}
            onChange={(e) => onChange({ ...f, plot: e.target.value })}
          >
            <option value="">{t('scrAnyMarker')}</option>
            {withKept(seen?.shapeTitles ?? [], f.plot).map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
          {shapeSelect}
          {colorSelect(
            f.color ?? '',
            (key) => onChange({ ...f, color: key || undefined }),
            'scrShapeColorTip'
          )}
        </>
      ) : f.op === 'alert' ? (
        <select
          className="tf-select"
          value={f.plot}
          onChange={(e) => onChange({ ...f, plot: e.target.value })}
        >
          <option value="">{t('scrAnyAlert')}</option>
          {withKept(alerts, f.plot).map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      ) : (
        <select
          className="tf-select"
          value={f.plot}
          title={typeof plots === 'string' ? plots : undefined}
          onChange={(e) => pickLine({ plot: e.target.value })}
        >
          {plots === null && def && <option value={f.plot}>{t('loading')}</option>}
          {typeof plots === 'string' && <option value={f.plot}>{f.plot || t('scrNoLines')}</option>}
          {withKept(lines, f.plot).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      )}
      {compare && (
        <select
          className="tf-select"
          value={f.vs}
          onChange={(e) => onChange({ ...f, vs: e.target.value as ScriptVs })}
        >
          {(Object.keys(VS_LABEL) as ScriptVs[]).map((v) => (
            <option key={v} value={v}>
              {t(VS_LABEL[v])}
            </option>
          ))}
        </select>
      )}
      {compare && f.vs === 'level' && numberInput(f.value, (v) => onChange({ ...f, value: v }))}
      {compare && f.vs === 'plot' && (
        <select
          className="tf-select"
          value={f.plot2}
          onChange={(e) => pickLine({ plot2: e.target.value })}
        >
          <option value="">{t('scrPickLine')}</option>
          {withKept(
            lines.filter((p) => p !== f.plot),
            f.plot2
          ).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      )}
      <span className="oc-label" title={t('scrLookbackTip')}>
        {t('scrWithin')}
      </span>
      {numberInput(
        f.lookback,
        (v) =>
          onChange({ ...f, lookback: Math.max(1, Math.min(SCRIPT_LOOKBACK_MAX, Math.round(v))) }),
        48
      )}
      <span className="oc-label">{t('scrLastBars')}</span>
      {def && lineMode && f.op !== 'noValue' && (
        <HiddenLines
          script={def}
          inputs={f.inputs}
          lines={linesOf(f)}
          onChange={(inputs) => onChange({ ...f, inputs })}
        />
      )}
      {def && (
        <ScriptSettings
          script={def}
          inputs={f.inputs}
          chartInputs={chartInputs}
          onChange={(inputs) => onChange({ ...f, inputs })}
        />
      )}
    </>
  )
}
