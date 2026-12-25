import { t } from '../i18n'
import { usePopover } from '../lib/usePopover'
import { DEFAULT_GEX_STYLE, type GexStyle } from '../../../shared/gex'

// Top bar, next to Auto drawings: GEX switches the net gamma heatmap on the active chart; the caret opens the
// sensitivity and opacity sliders (shared by every chart of the profile).
interface GexButtonProps {
  on: boolean
  onToggle: () => void
  supported: boolean
  busy: boolean
  error: boolean
  title: string
  style: GexStyle
  onStyle: (style: GexStyle) => void
}

function GexButton({
  on,
  onToggle,
  supported,
  busy,
  error,
  title,
  style,
  onStyle
}: GexButtonProps): React.JSX.Element {
  const { open, setOpen, ref, popRef } = usePopover()

  const slider = (
    key: keyof GexStyle,
    label: string,
    tip: string,
    min: number,
    max: number,
    unit: string
  ): React.JSX.Element => (
    <label className="gex-row" title={tip}>
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={key === 'opacity' ? 10 : 1}
        value={style[key]}
        onChange={(e) => onStyle({ ...style, [key]: Number(e.target.value) })}
      />
      <span className="gex-val">
        {style[key]}
        {unit}
      </span>
    </label>
  )

  return (
    <div className="ct-menu autodraw-menu" ref={ref}>
      <button
        className={'ind-top-btn' + (on ? ' on' : '') + (error ? ' warn' : '')}
        title={title}
        disabled={!supported}
        onClick={onToggle}
      >
        {/* gex-label, not ct-label: the phone hides the ct-label texts of the bar, and this button has no icon */}
        <span className="gex-label">{busy ? t('loading') : 'GEX'}</span>
      </button>
      <button
        className="ct-btn autodraw-caret"
        title={t('gexMenuTip')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="ct-caret">▾</span>
      </button>
      {open && (
        <div className="ct-pop gex-pop" ref={popRef}>
          <div className="gex-about">{t('gexAbout')}</div>
          {slider('sensitivity', t('gexSensitivity'), t('gexSensitivityTip'), 1, 10, '')}
          {slider('opacity', t('gexOpacity'), t('gexOpacityTip'), 10, 200, '%')}
          <button className="ind-btn" onClick={() => onStyle(DEFAULT_GEX_STYLE)}>
            {t('gexReset')}
          </button>
        </div>
      )}
    </div>
  )
}

export default GexButton
