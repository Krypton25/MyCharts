import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { applyAppearance, useAppearance, type Appearance } from '../lib/appearance'
import { applyExtendedHours, useExtendedHours } from '../lib/extendedHours'
import { PRICE_SCALE_KINDS, type PriceScaleKind } from '../lib/priceScale'
import { useKeepInView } from '../lib/useKeepInView'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import AxisMenuRow from './AxisMenuRow'
import SettingsItem from './SettingsItem'

type Switch = {
  [K in keyof Appearance]: Appearance[K] extends boolean ? K : never
}[keyof Appearance]

interface Props {
  top: number // on the screen: the menu is not cut by a small chart of a grid
  right: number
  indicators: IndicatorsApi
  scaleMode: PriceScaleKind
  onScaleModeChange: (kind: PriceScaleKind) => void
  invertScale: boolean
  onInvertChange: (invert: boolean) => void
  capMode?: { on: boolean; onChange: (on: boolean) => void } // market cap instead of price
  sessions: boolean // the symbol has a pre-market and an after-hours session
  auto: boolean
  onToggleAuto: () => void
  close: () => void
}

const SCALE_TEXT = { log: 'scaleLog', percent: 'scalePercent', regular: 'scaleRegular' } as const

// Right-click on the price axis: the options of Settings > Appearance that change it, its scale and the sessions. The
// switches leave the menu open, the choices close it.
function PriceAxisMenu({
  top,
  right,
  indicators,
  scaleMode,
  onScaleModeChange,
  invertScale,
  onInvertChange,
  capMode,
  sessions,
  auto,
  onToggleAuto,
  close
}: Props): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  useKeepInView(ref)
  const appearance = useAppearance()
  const extendedHours = useExtendedHours()
  const labels = indicators.axisLabels && appearance.axisIndicators
  const flip = (key: Switch, label: string): React.JSX.Element => (
    <AxisMenuRow
      checked={appearance[key]}
      label={label}
      onClick={() => applyAppearance({ [key]: !appearance[key] })}
    />
  )
  const choice = (
    checked: boolean,
    label: string,
    onPick: () => void,
    title?: string
  ): React.JSX.Element => (
    <AxisMenuRow
      key={label}
      checked={checked}
      label={label}
      title={title}
      onClick={() => {
        onPick()
        close()
      }}
    />
  )
  return createPortal(
    <div
      ref={ref}
      className="axis-menu"
      style={{ position: 'fixed', right, top }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="axis-menu-title">{t('axisMenuTitle')}</div>
      {choice(labels, t('axisIndLabels'), () => {
        // one switch, shared with Settings → Appearance (the old per-profile flag is put back on)
        applyAppearance({ axisIndicators: !labels })
        if (!indicators.axisLabels) indicators.setAxisLabels(true)
      })}
      {flip('axisPrice', t('apAxisPrice'))}
      {flip('axisHighLow', t('apAxisHighLow'))}
      {flip('axisDrawings', t('apAxisDrawings'))}
      <div className="axis-menu-sep" />
      {flip('grid', t('apGrid'))}
      {flip('watermark', t('apWatermark'))}
      <div className="axis-menu-sep" />
      {PRICE_SCALE_KINDS.map((kind) =>
        choice(scaleMode === kind, t(SCALE_TEXT[kind]), () => onScaleModeChange(kind))
      )}
      {capMode &&
        choice(capMode.on, t('capMode'), () => capMode.onChange(!capMode.on), t('capModeHint'))}
      <AxisMenuRow
        checked={invertScale}
        label={t('scaleInvert')}
        onClick={() => onInvertChange(!invertScale)}
      />
      {sessions && (
        <>
          <div className="axis-menu-sep" />
          <div className="axis-menu-title">{t('axisSession')}</div>
          <AxisMenuRow
            checked={!extendedHours}
            mark="●"
            label={t('sessRegular')}
            title={t('sessRegularTip')}
            onClick={() => applyExtendedHours(false)}
          />
          <AxisMenuRow
            checked={extendedHours}
            mark="●"
            label={t('sessExtended')}
            title={t('setExtendedHint')}
            onClick={() => applyExtendedHours(true)}
          />
          <div className="axis-menu-sep" />
        </>
      )}
      {flip('countdown', t('apCountdown'))}
      {flip('axisNoOverlap', t('apNoOverlap'))}
      {/* same option as in Settings > Appearance, where it is easier to miss */}
      <label className="axis-menu-item axis-menu-field" title={t('apDecimalsTip')}>
        <span className="axis-menu-check" />
        {t('apDecimals')}
        <select
          value={appearance.axisDecimals}
          onChange={(e) => applyAppearance({ axisDecimals: Number(e.target.value) })}
          onClick={(e) => e.stopPropagation()}
        >
          <option value={-1}>{t('apDecimalsAuto')}</option>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {choice(auto, t('autoScaleTip'), onToggleAuto)}
      <SettingsItem look="chart" block="axis" close={close} />
    </div>,
    document.body
  )
}

export default PriceAxisMenu
