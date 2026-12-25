import { t } from '../i18n'
import { usePopover } from '../lib/usePopover'
import type { IndicatorsApi } from '../lib/useIndicatorManager'
import ConfirmButton from './ConfirmButton'
import { EyeIcon, EyeOffIcon } from './Icons'

// ▾ next to "Indicators": the indicators of the active chart and the favorites. Templates have their own menu.
function IndicatorsMenu({ indicators }: { indicators: IndicatorsApi | null }): React.JSX.Element {
  const { open, setOpen, ref, popRef } = usePopover()
  const active = indicators?.active ?? []
  const favorites = (indicators?.favorites ?? []).filter((id) => indicators?.byId.has(id))
  const nameOf = (scriptId: string): string => indicators?.byId.get(scriptId)?.name ?? scriptId

  return (
    <div className="ct-menu lm-menu" ref={ref}>
      <button className="ct-btn lm-caret" title={t('layoutMenuTip')} onClick={() => setOpen(!open)}>
        <span className="ct-caret">▾</span>
      </button>
      {open && indicators && (
        <div ref={popRef} className="ct-pop lm-pop">
          <div className="lm-body">
            <div className="ct-group">{t('lmOnChart')}</div>
            {active.length === 0 && <div className="lm-empty">{t('lmNoIndicators')}</div>}
            {active.map((a) => (
              <div key={a.uid} className="lm-row">
                <button
                  className="lm-eye"
                  title={t('lmToggle')}
                  onClick={() => indicators.setVisible(a.uid, !a.visible)}
                >
                  {a.visible ? <EyeIcon /> : <EyeOffIcon />}
                </button>
                <span className={'lm-name' + (a.visible ? '' : ' dim')}>{nameOf(a.scriptId)}</span>
                <button
                  className="lm-x"
                  title={t('lmRemove')}
                  onClick={() => indicators.removeIndicator(a.uid)}
                >
                  ×
                </button>
              </div>
            ))}
            {active.length > 0 && (
              <ConfirmButton
                className="lm-link"
                label={t('lmRemoveAll')}
                armedLabel={t('lmRemoveAllSure')}
                armedTitle={t('lmRemoveAll')}
                onConfirm={indicators.removeAll}
              />
            )}
            <div className="ct-group">{t('lmFavorites')}</div>
            {favorites.length === 0 && <div className="lm-empty">{t('lmNoFavorites')}</div>}
            {favorites.map((id) => (
              <button key={id} className="ct-item" onClick={() => indicators.addIndicator(id)}>
                <span className="lm-plus">+</span>
                <span>{nameOf(id)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default IndicatorsMenu
