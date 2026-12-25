import { t, type TextKey } from '../i18n'
import { CHART_COLORS, isLightTheme, type ThemeName } from '../lib/chartTheme'
import SettingHeader from './SettingHeader'
import Segmented from './Segmented'
import NumberInput from './NumberInput'
import { Card, ColorField, SettingRow, Slider, SwatchButton } from './SettingParts'
import {
  GridSwatch,
  LineSwatch,
  PresetPreview,
  ScaleArt,
  SeparatorArt,
  ThemePreview
} from './AppearanceArt'
import { DEFAULT_SCALE, SCALE_MAX, SCALE_MIN, useUiScale } from '../lib/uiScale'
import {
  AXIS_FONT_MAX,
  AXIS_FONT_MIN,
  CROSSHAIR_COLOR,
  CROSSHAIR_LABEL,
  LINE_WIDTHS,
  PREV_CLOSE_COLOR,
  applyAppearance,
  useAppearance,
  type Appearance,
  type GridStyle,
  type LineWidth
} from '../lib/appearance'
import type { PriceScaleKind } from '../lib/priceScale'
import { blockId } from '../lib/settingsBlocks'
import {
  AXIS_ITEMS,
  CAL_IMPACTS,
  CAL_SCOPES,
  EVENT_ITEMS,
  GRID_LINES,
  GRID_STYLES,
  LEGEND_ITEMS,
  SCALES,
  SEPARATORS,
  STATUS_ITEMS,
  THEMES,
  type BoolKey,
  type CheckItem
} from '../lib/appearanceItems'

export interface AxisSettings {
  scaleMode: PriceScaleKind
  onScaleMode: (v: PriceScaleKind) => void
  invert: boolean
  onInvert: (v: boolean) => void
}

// Margins of the price axis, in % (lib/appearance.ts bounds them)
const MARGINS: {
  key: 'marginTop' | 'marginBottom' | 'marginRight'
  label: TextKey
  tip: TextKey
  max: number
}[] = [
  { key: 'marginTop', label: 'apMarginTop', tip: 'apMarginTopTip', max: 40 },
  { key: 'marginBottom', label: 'apMarginBottom', tip: 'apMarginBottomTip', max: 40 },
  { key: 'marginRight', label: 'apMarginRight', tip: 'apMarginRightTip', max: 50 }
]

// Ready-made candle colours. `light`: darker ones for the pale themes, where those of the dark themes would fade
// (white candles would vanish on Light)
interface ColorPreset {
  id: string
  label: TextKey
  dark: { up: string; down: string }
  light?: { up: string; down: string }
}
const COLOR_PRESETS: ColorPreset[] = [
  { id: 'classic', label: 'apPresetClassic', dark: { up: '#26a69a', down: '#ef5350' } },
  { id: 'bright', label: 'apPresetBright', dark: { up: '#39ff14', down: '#ff1f6d' } },
  {
    id: 'bw',
    label: 'apPresetBw',
    dark: { up: '#e0e3eb', down: '#5d606b' },
    light: { up: '#b2b5be', down: '#131722' }
  },
  { id: 'ocean', label: 'apPresetOcean', dark: { up: '#2979ff', down: '#ff9100' } },
  { id: 'pastel', label: 'apPresetPastel', dark: { up: '#81c995', down: '#f28b82' } },
  { id: 'earth', label: 'apPresetEarth', dark: { up: '#8a9a5b', down: '#c0703a' } },
  {
    id: 'vivid',
    label: 'apPresetVivid',
    dark: { up: '#00c853', down: '#e53935' },
    light: { up: '#00843d', down: '#c62828' }
  },
  {
    id: 'aurora',
    label: 'apPresetAurora',
    dark: { up: '#00bcd4', down: '#ab47bc' },
    light: { up: '#00838f', down: '#8e24aa' }
  },
  {
    id: 'royal',
    label: 'apPresetRoyal',
    dark: { up: '#e0a800', down: '#6f7fe0' },
    light: { up: '#9a6a00', down: '#3949ab' }
  },
  {
    id: 'candy',
    label: 'apPresetCandy',
    dark: { up: '#4f8ef7', down: '#f06292' },
    light: { up: '#1e66d0', down: '#d81b60' }
  },
  {
    id: 'steel',
    label: 'apPresetSteel',
    dark: { up: '#42a5f5', down: '#78849b' },
    light: { up: '#1976d2', down: '#5b6577' }
  },
  {
    id: 'redUp',
    label: 'apPresetRedUp',
    dark: { up: '#ef5350', down: '#26a69a' },
    light: { up: '#c62828', down: '#00796b' }
  }
]
const presetColors = (p: ColorPreset, theme: ThemeName): { up: string; down: string } =>
  (isLightTheme(theme) && p.light) || p.dark

// Colours offered next to the theme's own: from discreet to clearly visible
const GRID_COLORS = ['#2a2e39', '#363a45', '#4a4f5c', '#787b86', '#2962ff55']

const Check = ({
  k,
  label,
  tip,
  a
}: {
  k: BoolKey
  label: TextKey
  tip?: TextKey
  a: Appearance
}): React.JSX.Element => (
  <label className="al-check" title={tip && t(tip)}>
    <input
      type="checkbox"
      checked={a[k]}
      onChange={(e) => applyAppearance({ [k]: e.target.checked })}
    />{' '}
    {t(label)}
  </label>
)

const Checklist = ({ items, a }: { items: CheckItem[]; a: Appearance }): React.JSX.Element => (
  <div className="ap-checklist">
    {items.map((it) => (
      <Check key={it.key} k={it.key} label={it.label} a={a} />
    ))}
  </div>
)

type ColorKey = {
  [K in keyof Appearance]: Appearance[K] extends string ? K : never
}[keyof Appearance]

// The up and the down colour of a part of the candles. `usual`: what an unset ('') colour stands for, and the words
// of the button that goes back to it. `patch`: what choosing a colour also turns on.
function UpDown({
  a,
  up,
  down,
  usual,
  patch
}: {
  a: Appearance
  up: ColorKey
  down: ColorKey
  usual?: TextKey
  patch?: Partial<Appearance>
}): React.JSX.Element {
  return (
    <>
      <ColorField
        label={t('apUpColor')}
        value={a[up] || a.upColor}
        onChange={(v) => applyAppearance({ ...patch, [up]: v })}
      />
      <ColorField
        label={t('apDownColor')}
        value={a[down] || a.downColor}
        onChange={(v) => applyAppearance({ ...patch, [down]: v })}
      />
      {usual && (a[up] !== '' || a[down] !== '') && (
        <button
          type="button"
          className="pill"
          onClick={() => applyAppearance({ [up]: '', [down]: '' })}
        >
          {t(usual)}
        </button>
      )}
    </>
  )
}

function GridRows({ a, theme }: { a: Appearance; theme: ThemeName }): React.JSX.Element {
  const c = CHART_COLORS[theme]
  // swatches are drawn a little stronger than the real grid so the pattern reads at this size
  const shown = a.gridColor || (isLightTheme(theme) ? c.border : c.text + '66')
  const dash = GRID_STYLES.find((s) => s.value === a.gridStyle)?.dash ?? ''
  const pick = (patch: Partial<Appearance>) => (): void => applyAppearance({ grid: true, ...patch })
  return (
    <>
      <SettingRow label={<Check k="grid" label="apGrid" a={a} />} off={!a.grid}>
        {GRID_STYLES.map((s) => (
          <SwatchButton
            key={'s' + s.value}
            on={a.gridStyle === s.value}
            title={t(s.label)}
            onClick={pick({ gridStyle: s.value })}
          >
            <GridSwatch dash={s.dash} lines={a.gridLines} color={shown} background={c.background} />
          </SwatchButton>
        ))}
        <span className="ap-grid-gap" />
        {GRID_LINES.map((l) => (
          <SwatchButton
            key={'l' + l.value}
            on={a.gridLines === l.value}
            title={t(l.label)}
            onClick={pick({ gridLines: l.value })}
          >
            <GridSwatch dash={dash} lines={l.value} color={shown} background={c.background} />
          </SwatchButton>
        ))}
      </SettingRow>
      <SettingRow label={<span className="set-under">{t('apGridColor')}</span>} off={!a.grid}>
        <SwatchButton
          on={a.gridColor === ''}
          title={t('apGridThemeColor')}
          onClick={pick({ gridColor: '' })}
        >
          <span className="ap-grid-chip" style={{ background: c.grid }} />
        </SwatchButton>
        {GRID_COLORS.map((col) => (
          <SwatchButton
            key={col}
            on={a.gridColor.toLowerCase() === col}
            title={t('apGridColor')}
            onClick={pick({ gridColor: col })}
          >
            <span className="ap-grid-chip" style={{ background: col }} />
          </SwatchButton>
        ))}
        <ColorField
          title={t('apGridCustomColor')}
          value={(a.gridColor || c.grid).slice(0, 7)}
          onChange={(v) => applyAppearance({ grid: true, gridColor: v })}
        />
      </SettingRow>
    </>
  )
}

// Style, width and (with `onColor`) colour of a line: the crosshair, the last price
interface LineSettingProps {
  style: GridStyle
  width: LineWidth
  onStyle: (v: GridStyle) => void
  onWidth: (v: LineWidth) => void
  color?: string // '' = the usual one
  usual?: string
  onColor?: (v: string) => void
}

function LineSetting({
  style,
  width,
  onStyle,
  onWidth,
  color = '',
  usual = CROSSHAIR_COLOR,
  onColor
}: LineSettingProps): React.JSX.Element {
  const dash = GRID_STYLES.find((s) => s.value === style)?.dash
  return (
    <>
      {GRID_STYLES.map((s) => (
        <SwatchButton
          key={'s' + s.value}
          on={s.value === style}
          title={t(s.label)}
          onClick={() => onStyle(s.value)}
        >
          <LineSwatch dash={s.dash} width={1.5} />
        </SwatchButton>
      ))}
      <span className="ap-grid-gap" />
      {LINE_WIDTHS.map((w) => (
        <SwatchButton
          key={'w' + w}
          on={w === width}
          title={t('apLineWidth').replace('{n}', String(w))}
          onClick={() => onWidth(w)}
        >
          <LineSwatch dash={dash} width={w} />
        </SwatchButton>
      ))}
      {onColor && (
        <>
          <span className="ap-grid-gap" />
          <UsualOrColor color={color} usual={usual} title={t('apLineColor')} onColor={onColor} />
        </>
      )}
    </>
  )
}

// The usual colour of a line, or one of your own
function UsualOrColor({
  color,
  usual,
  title,
  onColor
}: {
  color: string
  usual: string
  title: string
  onColor: (v: string) => void
}): React.JSX.Element {
  return (
    <>
      <SwatchButton on={color === ''} title={t('apLineUsualColor')} onClick={() => onColor('')}>
        <span className="ap-grid-chip" style={{ background: usual }} />
      </SwatchButton>
      <ColorField title={title} value={(color || usual).slice(0, 7)} onChange={onColor} />
    </>
  )
}

const SIZE_ROWS = [
  ['bars', 'scaleBars'],
  ['panels', 'scalePanels'],
  ['legend', 'scaleLegend']
] as const

const same = (x: string, y: string): boolean => x.toLowerCase() === y.toLowerCase()

// What the charts look like. Everything here applies at once to every chart of every window.
// Order: the whole window (theme, size), the candles, what is behind them, the lines, the axis, then the texts laid
// over the chart.
function AppearanceSection({
  axis,
  theme,
  onThemeChange
}: {
  axis: AxisSettings
  theme: ThemeName
  onThemeChange: (theme: ThemeName) => void
}): React.JSX.Element {
  const a = useAppearance()
  const [scale, setScale] = useUiScale()
  return (
    <>
      <div className="setting">
        <SettingHeader title={t('settingsTheme')} />
        <div className="set-cards">
          {THEMES.map((th) => (
            <Card
              key={th.value}
              on={th.value === theme}
              label={t(th.label)}
              onClick={() => onThemeChange(th.value)}
            >
              <ThemePreview colors={CHART_COLORS[th.value]} up={a.upColor} down={a.downColor} />
            </Card>
          ))}
        </div>
      </div>

      <div className="setting" id={blockId('size')}>
        <SettingHeader title={t('scaleTitle')} />
        {SIZE_ROWS.map(([k, label]) => (
          <SettingRow key={k} label={t(label)}>
            <Slider
              min={SCALE_MIN}
              max={SCALE_MAX}
              step={5}
              unit="%"
              value={scale[k]}
              onChange={(v) => setScale({ [k]: v })}
            />
          </SettingRow>
        ))}
        {SIZE_ROWS.some(([k]) => scale[k] !== DEFAULT_SCALE[k]) && (
          <button className="pill" onClick={() => setScale(DEFAULT_SCALE)}>
            {t('scaleReset')}
          </button>
        )}
      </div>

      <div className="setting" id={blockId('candles')}>
        <SettingHeader title={t('apCandleGroup')} info={t('apCandleLookHint')} />
        <div className="set-cards even">
          {COLOR_PRESETS.map((p) => {
            const c = presetColors(p, theme)
            return (
              <Card
                key={p.id}
                on={same(c.up, a.upColor) && same(c.down, a.downColor)}
                label={t(p.label)}
                onClick={() => applyAppearance({ upColor: c.up, downColor: c.down })}
              >
                <PresetPreview
                  up={c.up}
                  down={c.down}
                  borderUp={a.candleBorders ? a.borderUpColor : ''}
                  borderDown={a.candleBorders ? a.borderDownColor : ''}
                  hollow={a.hollow}
                  hollowDown={a.hollowDown}
                />
              </Card>
            )
          })}
        </div>
        <SettingRow label={t('apBody')}>
          <UpDown a={a} up="upColor" down="downColor" />
        </SettingRow>
        <SettingRow
          label={<Check k="candleBorders" label="apBorders" a={a} />}
          off={!a.candleBorders}
        >
          <UpDown a={a} up="borderUpColor" down="borderDownColor" patch={{ candleBorders: true }} />
        </SettingRow>
        <SettingRow label={<Check k="wicks" label="apWicks" a={a} />} off={!a.wicks}>
          <UpDown
            a={a}
            up="wickUpColor"
            down="wickDownColor"
            usual="apWickBody"
            patch={{ wicks: true }}
          />
        </SettingRow>
        <SettingRow label={t('apVolume')}>
          <UpDown a={a} up="volUpColor" down="volDownColor" usual="apCandleColors" />
        </SettingRow>
        <div className="ap-checklist">
          <Check k="hollow" label="apHollow" a={a} />
          <Check k="hollowDown" label="apHollowDown" a={a} />
        </div>
        <div className="ap-checklist">
          <Check k="byPrevClose" label="apByPrevClose" tip="apByPrevCloseTip" a={a} />
        </div>
      </div>

      <div className="setting" id={blockId('background')}>
        <SettingHeader title={t('apBackGroup')} />
        <GridRows a={a} theme={theme} />
        <div className="ap-checklist">
          <Check k="daySeparators" label="apDaySeparators" a={a} />
          <Check k="watermark" label="apWatermark" a={a} />
        </div>
        <SettingRow label={t('apSeparator')}>
          <div className="set-cards">
            {SEPARATORS.map((s) => (
              <Card
                key={s.value}
                on={a.separator === s.value}
                label={t(s.label)}
                onClick={() => applyAppearance({ separator: s.value })}
              >
                <SeparatorArt look={s.value} />
              </Card>
            ))}
          </div>
        </SettingRow>
        <SettingRow label={t('apMargins')}>
          {MARGINS.map((m) => (
            <label key={m.key} className="set-number" title={t(m.tip)}>
              <span>{t(m.label)}</span>
              <NumberInput
                className="ap-num"
                width={48}
                integer
                min={0}
                max={m.max}
                value={a[m.key]}
                onChange={(v) => applyAppearance({ [m.key]: v })}
              />
              <span>%</span>
            </label>
          ))}
        </SettingRow>
      </div>

      <div className="setting" id={blockId('lines')}>
        <SettingHeader title={t('apLineGroup')} info={t('apCrosshairHint')} />
        <SettingRow label={t('apCrosshair')}>
          <LineSetting
            style={a.crossStyle}
            width={a.crossWidth}
            color={a.crossColor}
            onStyle={(v) => applyAppearance({ crossStyle: v })}
            onWidth={(v) => applyAppearance({ crossWidth: v })}
            onColor={(v) => applyAppearance({ crossColor: v })}
          />
        </SettingRow>
        <SettingRow label={<span className="set-under">{t('apCrossLabels')}</span>}>
          <UsualOrColor
            color={a.crossLabelColor}
            usual={CROSSHAIR_LABEL}
            title={t('apLineColor')}
            onColor={(v) => applyAppearance({ crossLabelColor: v })}
          />
        </SettingRow>
        <SettingRow label={<Check k="priceLine" label="apPriceLine" a={a} />} off={!a.priceLine}>
          <LineSetting
            style={a.priceLineStyle}
            width={a.priceLineWidth}
            onStyle={(v) => applyAppearance({ priceLine: true, priceLineStyle: v })}
            onWidth={(v) => applyAppearance({ priceLine: true, priceLineWidth: v })}
          />
        </SettingRow>
        <SettingRow
          label={<Check k="prevClose" label="apPrevClose" tip="apPrevCloseTip" a={a} />}
          off={!a.prevClose}
        >
          <LineSetting
            style={a.prevCloseStyle}
            width={a.prevCloseWidth}
            color={a.prevCloseColor}
            usual={PREV_CLOSE_COLOR}
            onStyle={(v) => applyAppearance({ prevClose: true, prevCloseStyle: v })}
            onWidth={(v) => applyAppearance({ prevClose: true, prevCloseWidth: v })}
            onColor={(v) => applyAppearance({ prevClose: true, prevCloseColor: v })}
          />
        </SettingRow>
      </div>

      <div className="setting" id={blockId('axis')}>
        <SettingHeader title={t('apAxisGroup')} />
        <SettingRow label={t('apScale')}>
          <div className="set-cards">
            {SCALES.map((s) => (
              <Card
                key={s.value}
                on={axis.scaleMode === s.value}
                label={t(s.label)}
                onClick={() => axis.onScaleMode(s.value)}
              >
                <ScaleArt kind={s.value} />
              </Card>
            ))}
          </div>
        </SettingRow>
        <div className="ap-checklist">
          <label className="al-check">
            <input
              type="checkbox"
              checked={axis.invert}
              onChange={(e) => axis.onInvert(e.target.checked)}
            />{' '}
            {t('scaleInvert')}
          </label>
          {AXIS_ITEMS.map((it) => (
            <Check key={it.key} k={it.key} label={it.label} a={a} />
          ))}
        </div>
        <SettingRow label={t('apDecimals')} title={t('apDecimalsTip')}>
          <select
            className="tf-select"
            value={a.axisDecimals}
            onChange={(e) => applyAppearance({ axisDecimals: Number(e.target.value) })}
          >
            <option value={-1}>{t('apDecimalsAuto')}</option>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </SettingRow>
        <SettingRow label={t('apAxisFont')}>
          <Slider
            min={AXIS_FONT_MIN}
            max={AXIS_FONT_MAX}
            step={1}
            unit=" px"
            value={a.axisFont}
            onChange={(v) => applyAppearance({ axisFont: v })}
          />
        </SettingRow>
      </div>

      <div className="setting" id={blockId('events')}>
        <SettingHeader title={t('apEventLabels')} info={t('apEventLabelsHint')} />
        <div className="set-cards">
          {EVENT_ITEMS.map((it) => (
            <Card
              key={it.key}
              on={a[it.key]}
              label={t(it.label)}
              onClick={() => applyAppearance({ [it.key]: !a[it.key] })}
            >
              <span className={'set-event ' + it.look}>{it.letter}</span>
            </Card>
          ))}
        </div>
        <SettingRow label={t('apCalImpact')} off={!a.calendar}>
          <Segmented
            value={a.calImpact}
            options={CAL_IMPACTS.map((o) => ({ value: o.value, label: t(o.label) }))}
            onChange={(v) => applyAppearance({ calendar: true, calImpact: v })}
          />
        </SettingRow>
        <SettingRow label={t('apCalScope')} off={!a.calendar}>
          <Segmented
            value={a.calScope}
            options={CAL_SCOPES.map((o) => ({ value: o.value, label: t(o.label) }))}
            onChange={(v) => applyAppearance({ calendar: true, calScope: v })}
          />
        </SettingRow>
      </div>

      <div className="setting" id={blockId('status')}>
        <SettingHeader title={t('apStatusLine')} />
        <Checklist items={STATUS_ITEMS} a={a} />
      </div>
      <div className="setting" id={blockId('legend')}>
        <SettingHeader title={t('apLegend')} info={t('apLegendHint')} />
        <Checklist items={LEGEND_ITEMS} a={a} />
        <SettingRow label={t('apLgOpacity')} off={!a.lgBackground}>
          <Slider
            min={0}
            max={100}
            step={5}
            unit="%"
            value={a.lgOpacity}
            onChange={(v) => applyAppearance({ lgBackground: true, lgOpacity: v })}
          />
        </SettingRow>
      </div>
    </>
  )
}

export default AppearanceSection
