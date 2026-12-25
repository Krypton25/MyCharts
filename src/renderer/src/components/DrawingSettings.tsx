import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t, type TextKey } from '../i18n'
import {
  HARMONIC_SCALES,
  MAX_FIB_LEVELS,
  type DrawingOptions,
  type FibLevel,
  type HarmonicScale,
  type LineStyle
} from '../../../shared/drawings'
import {
  DEFAULT_DOWN_COLOR,
  DEFAULT_SETTINGS,
  KINDS,
  defaultFibLevels,
  fibLevelsOf,
  fibOptionsOf,
  harmonicAltName,
  hasAxisLabel,
  hasCoordinates,
  valueModeOf,
  valuePlace,
  type SettingKey,
  type ValueMode
} from '../lib/drawingKinds'
import type { DrawingsApi } from '../lib/useDrawings'
import { useDraggable } from '../lib/useDraggable'
import { useEscape } from '../lib/useDismiss'
import { saveDrawingTemplate } from '../lib/askOverwrite'
import { DeleteButton } from './ConfirmButton'
import NumberInput from './NumberInput'
import Segmented from './Segmented'
import ColorInput from './ColorInput'
import DrawingCoords from './DrawingCoords'

type PlaceV = 'top' | 'middle' | 'bottom'
type PlaceH = 'left' | 'center' | 'right'

const STYLE_LABELS: Record<LineStyle, TextKey> = {
  solid: 'setSolid',
  dashed: 'setDashed',
  dotted: 'setDotted'
}
const WIDTHS = [1, 2, 3, 4, 5]
const V_LABELS = {
  line: { top: 'posAbove', middle: 'posOn', bottom: 'posBelow' },
  pane: { top: 'posTop', middle: 'posMiddle', bottom: 'posBottom' }
} as const satisfies Record<string, Record<PlaceV, TextKey>>
const H_LABELS: Record<PlaceH, TextKey> = {
  left: 'posLeft',
  center: 'posCenter',
  right: 'posRight'
}
const SCALE_LABELS: Record<HarmonicScale, TextKey> = {
  auto: 'setFibScaleAuto',
  linear: 'setFibScaleLinear',
  log: 'setFibScaleLog',
  both: 'setHarmScaleBoth'
}
const VALUE_LABELS: Record<ValueMode, TextKey> = {
  level: 'setValuePrice',
  time: 'setValueDate',
  cross: 'setValueBoth',
  ends: 'setValuePrices',
  edges: 'setValuePrices'
}
const STYLE_KEYS: SettingKey[] = ['color', 'width', 'style', 'down']

// A titled group of options, with the titles of the indicator settings
function Section({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="ind-section">
      <div className="ind-group">{title}</div>
      {children}
    </div>
  )
}

// Degrees brought back to -180..180 (0 = not turned, stored as undefined)
const wrapAngle = (deg: number): number | undefined => {
  const a = ((((deg + 180) % 360) + 360) % 360) - 180
  return a === 0 ? undefined : a
}

// Panel opened by the cogwheel on a drawing: color, thickness, style and the options of the tool
function DrawingSettings({
  drawings,
  intraday,
  lastPrice
}: {
  drawings: DrawingsApi
  intraday: boolean
  lastPrice: number
}): React.JSX.Element | null {
  const id = drawings.settingsId
  const d = id ? drawings.list.find((x) => x.id === id) : undefined
  const { openSettings } = drawings
  const winRef = useRef<HTMLDivElement>(null)
  const drag = useDraggable(winRef)
  const [tplName, setTplName] = useState('') // name typed for a new template
  const [newLevel, setNewLevel] = useState('') // custom fib level being typed
  const [tplError, setTplError] = useState(false) // the name typed is already used by a template of this tool
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)

  useEscape(id !== null && id !== undefined, () => openSettings(null))

  if (!d) return null
  const def = KINDS[d.kind]
  const keys = def.settings ?? DEFAULT_SETTINGS
  const o: DrawingOptions = d.options ?? {}
  const valueMode = valueModeOf(d.kind)
  const place = valuePlace(d)
  const setOpt = (patch: Partial<DrawingOptions>): void =>
    drawings.update(d.id, { options: { ...o, ...patch } })

  const hasDown = keys.includes('down')
  const fibOpts = fibOptionsOf(d.kind)
  const altName = harmonicAltName(d.kind)

  // One field and its title; several of them share a line (.ind-row, as in the settings of an indicator)
  const cell = (label: string, field: React.ReactNode, tip?: string): React.JSX.Element => (
    <span className="ind-cell" title={tip}>
      <span className="ind-cell-title">{label}</span>
      {field}
    </span>
  )
  const check = (
    label: string,
    value: boolean,
    onChange: (v: boolean) => void
  ): React.JSX.Element => (
    <label className="ds-check">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )

  // Number field; emptied = not set. The key restarts the field when another drawing is opened.
  const num = (
    label: TextKey,
    value: number | undefined,
    onChange: (v: number | undefined) => void,
    limits: { min?: number; max?: number; integer?: boolean } = {}
  ): React.JSX.Element => (
    <label className="ind-cell">
      <span className="ind-cell-title">{t(label)}</span>
      <NumberInput
        key={`${d.id}-${label}`}
        className="ds-number"
        value={value}
        min={0}
        {...limits}
        onEmpty={() => onChange(undefined)}
        onChange={onChange}
      />
    </label>
  )

  const pick = <T extends string>(
    title: TextKey,
    values: readonly T[],
    value: T,
    label: (v: T) => TextKey,
    onChange: (v: T) => void
  ): React.JSX.Element => (
    <select
      title={t(title)}
      aria-label={t(title)}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
    >
      {values.map((v) => (
        <option key={v} value={v}>
          {t(label(v))}
        </option>
      ))}
    </select>
  )
  // Where a text goes: above / on / below a line, or top / middle / bottom of a shape or of the pane; then the side
  const placeV = (
    of: keyof typeof V_LABELS,
    value: PlaceV,
    onChange: (v: PlaceV) => void
  ): React.JSX.Element =>
    pick('setTextV', ['top', 'middle', 'bottom'], value, (p) => V_LABELS[of][p], onChange)
  const placeH = (value: PlaceH, onChange: (v: PlaceH) => void): React.JSX.Element =>
    pick('setTextH', ['left', 'center', 'right'], value, (p) => H_LABELS[p], onChange)

  const scaleButtons = <T extends HarmonicScale>(
    modes: readonly T[],
    value: T,
    onChange: (m: T) => void
  ): React.JSX.Element => (
    <Segmented
      className="small"
      value={value}
      options={modes.map((m) => ({ value: m, label: t(SCALE_LABELS[m]) }))}
      onChange={onChange}
    />
  )

  // Thickness and style of the line, side by side
  const lineFields =
    keys.includes('width') || keys.includes('style')
      ? cell(
          t('setLine'),
          <>
            {keys.includes('width') && (
              <select
                title={t('setWidth')}
                aria-label={t('setWidth')}
                value={d.lineWidth}
                onChange={(e) => drawings.update(d.id, { lineWidth: Number(e.target.value) })}
              >
                {(WIDTHS.includes(d.lineWidth) ? WIDTHS : [...WIDTHS, d.lineWidth]).map((w) => (
                  <option key={w} value={w}>
                    {w}px
                  </option>
                ))}
              </select>
            )}
            {keys.includes('style') &&
              pick(
                'setStyle',
                ['solid', 'dashed', 'dotted'],
                o.lineStyle ?? 'solid',
                (s) => STYLE_LABELS[s],
                (s) => setOpt({ lineStyle: s })
              )}
          </>
        )
      : null

  const levels = keys.includes('fib') ? fibLevelsOf(d) : []
  const setLevel = (value: number, patch: Partial<FibLevel>): void =>
    setOpt({ fibLevels: levels.map((x) => (x.value === value ? { ...x, ...patch } : x)) })
  const typedLevel = Number(newLevel.replace(',', '.'))
  const newLevelValid =
    newLevel.trim() !== '' &&
    Number.isFinite(typedLevel) &&
    !levels.some((x) => x.value === typedLevel) &&
    levels.length < MAX_FIB_LEVELS
  const addLevel = (): void => {
    if (!newLevelValid) return
    setOpt({
      fibLevels: [
        ...levels,
        { value: typedLevel, on: true, color: levels.at(-1)?.color ?? '#2962ff' }
      ]
    })
    setNewLevel('')
  }

  // On the body: inside the drawing toolbar it was hidden with it (phone: the toolbar shows only after the pen button)
  return createPortal(
    <div className="draw-settings" ref={winRef} style={drag.style}>
      <div className="ds-head drag-handle" {...drag.handleProps}>
        <span>{t(def.label)}</span>
        <button className="ds-close" onClick={() => openSettings(null)} aria-label="Close">
          ✕
        </button>
      </div>

      <div className="ds-sections">
        {d.locked && <div className="ds-hint">{t('dcmLockedHint')}</div>}
        <fieldset className="ds-fields" disabled={d.locked}>
          {(keys.some((k) => STYLE_KEYS.includes(k)) || keys.includes('rotation')) && (
            <Section title={t('setSecStyle')}>
              {keys.includes('color') && (
                <div className="ind-input ind-row">
                  {cell(
                    t(hasDown ? 'setColorUp' : 'setColor'),
                    <ColorInput
                      alpha
                      value={d.color}
                      onChange={(v) => drawings.update(d.id, { color: v })}
                    />
                  )}
                  {hasDown &&
                    cell(
                      t('setColorDown'),
                      <ColorInput
                        alpha
                        value={o.downColor ?? DEFAULT_DOWN_COLOR}
                        onChange={(v) => setOpt({ downColor: v })}
                      />
                    )}
                  {!hasDown && lineFields}
                </div>
              )}
              {hasDown && lineFields && <div className="ind-input ind-row">{lineFields}</div>}
              {keys.includes('color') && (
                <label className="ds-row">
                  <span>{t('setOpacity')}</span>
                  <input
                    type="range"
                    min="5"
                    max="100"
                    step="5"
                    value={Math.round((d.opacity ?? 1) * 100)}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) / 100
                      drawings.update(d.id, { opacity: v >= 1 ? undefined : v })
                    }}
                  />
                  <span className="ds-value">{Math.round((d.opacity ?? 1) * 100)}%</span>
                </label>
              )}
              {keys.includes('rotation') && (
                <div className="ds-row">
                  <span>{t('setRotation')}</span>
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    step="1"
                    aria-label={t('setRotation')}
                    value={o.rotation ?? 0}
                    onChange={(e) => setOpt({ rotation: wrapAngle(parseInt(e.target.value, 10)) })}
                  />
                  <span className="ds-value">{o.rotation ?? 0}°</span>
                  <div className="ds-seg">
                    <button
                      title={t('setRotateLeft')}
                      onClick={() => setOpt({ rotation: wrapAngle((o.rotation ?? 0) - 90) })}
                    >
                      ↺
                    </button>
                    <button
                      title={t('setRotateRight')}
                      onClick={() => setOpt({ rotation: wrapAngle((o.rotation ?? 0) + 90) })}
                    >
                      ↻
                    </button>
                  </div>
                </div>
              )}
            </Section>
          )}

          {keys.includes('fib') && (
            <>
              <Section title={t('setSecDisplay')}>
                {fibOpts.includes('fibScale') && (
                  <div className="ds-row" title={t('setFibScaleTip')}>
                    <span>{t('setFibScale')}</span>
                    {scaleButtons(['auto', 'linear', 'log'], o.fibScale ?? 'auto', (m) =>
                      setOpt({ fibScale: m === 'auto' ? undefined : m })
                    )}
                  </div>
                )}
                <div className="ds-grid">
                  {fibOpts.includes('showPrices') &&
                    check(t('setShowPrices'), o.showPrices !== false, (v) =>
                      setOpt({ showPrices: v })
                    )}
                  {fibOpts.includes('showTrend') &&
                    check(t('setShowTrend'), o.showTrend !== false, (v) =>
                      setOpt({ showTrend: v })
                    )}
                  {fibOpts.includes('extendRight') &&
                    check(t('setExtendRight'), o.extendRight === true, (v) =>
                      setOpt({ extendRight: v })
                    )}
                  {fibOpts.includes('fillBands') &&
                    check(t('setFill'), o.fillBands !== false, (v) => setOpt({ fillBands: v }))}
                </div>
              </Section>
              <Section title={t('setLevels')}>
                <div className="ds-grid">
                  {levels.map((l) => (
                    <div className="ds-level" key={l.value}>
                      <label className="ds-level-value ind-cell">
                        <input
                          type="checkbox"
                          checked={l.on}
                          onChange={(e) => setLevel(l.value, { on: e.target.checked })}
                        />
                        {l.value}
                      </label>
                      <ColorInput
                        alpha
                        value={l.color}
                        onChange={(v) => setLevel(l.value, { color: v })}
                      />
                      <button
                        className="ds-level-del"
                        title={t('setRemoveLevel')}
                        onClick={() =>
                          setOpt({ fibLevels: levels.filter((x) => x.value !== l.value) })
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <div className="ds-level">
                  <input
                    className="ds-level-input"
                    inputMode="decimal"
                    placeholder={t('setNewLevel')}
                    value={newLevel}
                    onChange={(e) => setNewLevel(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addLevel()}
                  />
                  <button
                    className="ds-btn ds-level-add"
                    disabled={!newLevelValid}
                    onClick={addLevel}
                  >
                    {t('setAddLevel')}
                  </button>
                  <button
                    className="ds-btn ds-level-add"
                    onClick={() => setOpt({ fibLevels: defaultFibLevels(d.kind) })}
                  >
                    {t('setResetLevels')}
                  </button>
                </div>
              </Section>
            </>
          )}

          {keys.includes('position') && (
            <Section title={t('setSecPosition')}>
              <div className="ds-hint">{t('setPositionHint')}</div>
              <div className="ind-input ind-row">
                {num('setAccount', o.account, (v) => setOpt({ account: v }))}
                {num('setRiskPct', o.riskPct, (v) => setOpt({ riskPct: v }), { max: 100 })}
              </div>
            </Section>
          )}
          {keys.includes('vwap') && (
            <Section title={t('setSecBands')}>
              {check(t('setShowBands'), o.showBands === true, (v) => setOpt({ showBands: v }))}
            </Section>
          )}
          {keys.includes('profile') && (
            <Section title={t('setSecProfile')}>
              <div className="ind-input ind-row">
                {num('setRows', o.rows ?? 24, (v) => setOpt({ rows: v }), {
                  min: 4,
                  max: 200,
                  integer: true
                })}
              </div>
            </Section>
          )}
          {keys.includes('harmonic') && (
            <Section title={t('setSecPattern')}>
              <div className="ds-row" title={t('setHarmScaleTip')}>
                <span>{t('setHarmScale')}</span>
                {scaleButtons(HARMONIC_SCALES, o.harmScale ?? 'both', (m) =>
                  setOpt({ harmScale: m === 'both' ? undefined : m })
                )}
              </div>
              {altName !== null &&
                check(`${t('setHarmAlt')}${altName}`, o.harmAlt !== false, (v) =>
                  setOpt({ harmAlt: v })
                )}
              {check(t('setHarmTarget'), o.harmTarget !== false, (v) => setOpt({ harmTarget: v }))}
            </Section>
          )}
          {keys.includes('pattern') && (
            <Section title={t('setSecBars')}>
              <div className="ds-grid">
                {check(t('setFlipped'), o.flipped === true, (v) => setOpt({ flipped: v }))}
                {check(t('setAsLine'), o.asLine === true, (v) => setOpt({ asLine: v }))}
              </div>
            </Section>
          )}

          {(hasAxisLabel(d.kind) || valueMode !== null) && (
            <Section title={t('setSecLabels')}>
              {hasAxisLabel(d.kind) && (
                <label className="ds-row" title={t('setAxisLabelTip')}>
                  <span>{t('setAxisLabel')}</span>
                  <select
                    value={o.axisLabel ?? ''}
                    onChange={(e) =>
                      setOpt({
                        axisLabel: (e.target.value || undefined) as DrawingOptions['axisLabel']
                      })
                    }
                  >
                    <option value="">{t('setAxisFollow')}</option>
                    <option value="shown">{t('setAxisShown')}</option>
                    <option value="hidden">{t('setAxisHidden')}</option>
                  </select>
                </label>
              )}
              {valueMode !== null && (
                <div className="ds-row">
                  {check(t(VALUE_LABELS[valueMode]), o.showValue === true, (v) =>
                    setOpt({ showValue: v ? true : undefined })
                  )}
                  {o.showValue && (
                    <span className="ind-cell">
                      {placeV(valueMode === 'time' ? 'pane' : 'line', place.v, (v) =>
                        setOpt({ valueV: v })
                      )}
                      {valueMode !== 'ends' && placeH(place.h, (v) => setOpt({ valueH: v }))}
                    </span>
                  )}
                </div>
              )}
            </Section>
          )}

          {def.labelMode && (
            <Section title={t('setText')}>
              <textarea
                key={`${d.id}-label`}
                className="ds-textarea"
                rows={2}
                placeholder={t('setTextPlaceholder')}
                defaultValue={o.label ?? ''}
                onChange={(e) =>
                  setOpt({ label: e.target.value === '' ? undefined : e.target.value })
                }
              />
              <div className="ds-row">
                <span>{t('setPlace')}</span>
                <span className="ind-cell">
                  {placeV(
                    def.labelMode === 'line' ? 'line' : 'pane',
                    o.labelV ?? (def.labelMode === 'line' ? 'top' : 'middle'),
                    (v) => setOpt({ labelV: v })
                  )}
                  {placeH(o.labelH ?? 'center', (v) => setOpt({ labelH: v }))}
                </span>
              </div>
              <div className="ind-input ind-row">
                {num('setTextSize', o.labelSize ?? 12, (v) => setOpt({ labelSize: v }), {
                  min: 8,
                  max: 60,
                  integer: true
                })}
                {cell(
                  t('setColor'),
                  <ColorInput
                    alpha
                    title={t('setTextColor')}
                    value={o.labelColor ?? d.color}
                    onChange={(v) => setOpt({ labelColor: v })}
                  />
                )}
                {check(t('setTextBold'), o.labelBold === true, (v) =>
                  setOpt({ labelBold: v ? true : undefined })
                )}
              </div>
            </Section>
          )}

          {hasCoordinates(d.kind) && !d.locked && (
            <Section title={t('setCoordinates')}>
              <DrawingCoords
                key={d.id}
                d={d}
                drawings={drawings}
                intraday={intraday}
                lastPrice={lastPrice}
              />
            </Section>
          )}
        </fieldset>

        {!KINDS[d.kind].noTemplates && (
          <Section title={t('tplTitle')}>
            <form
              className="ds-tpl-new"
              onSubmit={(e) => {
                e.preventDefault()
                setTplError(false)
                void saveDrawingTemplate(drawings, d, tplName || t('tplTitle')).then(
                  (ok) => ok && setTplName('')
                )
              }}
            >
              <input
                type="text"
                value={tplName}
                maxLength={40}
                placeholder={t('tplSaveAs')}
                onChange={(e) => {
                  setTplName(e.target.value)
                  setTplError(false)
                }}
              />
              <button
                type="submit"
                className="ds-mini"
                disabled={tplName.trim() === ''}
                title={t('tplSave')}
              >
                ＋
              </button>
            </form>
            {tplError && <div className="ds-hint ds-warn">{t('tplNameTaken')}</div>}
            {(drawings.templates[d.kind] ?? []).length === 0 && (
              <div className="ds-hint">{t('tplEmpty')}</div>
            )}
            {(drawings.templates[d.kind] ?? []).map((tpl) => {
              const used = drawings.activeTemplate(d.kind)?.id === tpl.id
              return (
                <div className="ds-tpl" key={tpl.id}>
                  <span className="ds-tpl-swatch" style={{ background: tpl.color }} />
                  {renaming?.id === tpl.id ? (
                    <input
                      className="ds-tpl-rename"
                      autoFocus
                      value={renaming.name}
                      maxLength={40}
                      onChange={(e) => setRenaming({ id: tpl.id, name: e.target.value })}
                      onBlur={() => {
                        if (drawings.templateNameTaken(d.kind, renaming.name, tpl.id))
                          setTplError(true)
                        else drawings.renameTemplate(d.kind, tpl.id, renaming.name)
                        setRenaming(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                        if (e.key !== 'Escape') return
                        e.stopPropagation() // the name only, not the window
                        setRenaming(null)
                      }}
                    />
                  ) : (
                    <span className="ds-tpl-name" title={tpl.name}>
                      {tpl.name}
                    </span>
                  )}
                  <button
                    className="ds-mini"
                    disabled={d.locked}
                    title={t('tplApply')}
                    onClick={() => drawings.applyTemplate(d.id, tpl)}
                  >
                    ✓
                  </button>
                  <button
                    className={'ds-mini' + (used ? ' on' : '')}
                    title={used ? t('tplUsedNew') : t('tplUseNew')}
                    onClick={() => drawings.setActiveTemplate(d.kind, used ? null : tpl.id)}
                  >
                    ★
                  </button>
                  <button
                    className="ds-mini"
                    title={t('tplUpdate')}
                    onClick={() => drawings.updateTemplate(d, tpl.id)}
                  >
                    ⭳
                  </button>
                  <button
                    className="ds-mini"
                    title={t('tplRename')}
                    onClick={() => setRenaming({ id: tpl.id, name: tpl.name })}
                  >
                    ✎
                  </button>
                  <DeleteButton onConfirm={() => drawings.deleteTemplate(d.kind, tpl.id)} />
                </div>
              )
            })}

            <button className="ds-btn" onClick={() => drawings.saveDefaults(d)}>
              {t('setDefault')}
            </button>
          </Section>
        )}
      </div>
    </div>,
    document.body
  )
}

export default DrawingSettings
