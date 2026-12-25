import { t } from '../i18n'
import { usePopover } from '../lib/usePopover'
import { usePref } from '../lib/usePref'
import { requestAutoSettings, useAutoDrawings } from '../lib/autoDrawings'
import { AUTO_DRAWINGS } from '../lib/autoDrawScripts'
import { AutoDrawIcon, GearIcon } from './Icons'
import { sanitizeHbPrefs } from '../../../shared/patternsBacktest'

// Top bar: Auto drawings. The icon switches them on or off for every chart of the profile (blue when on); the
// caret opens the list: a box per detector and a ⚙ that opens its settings window on the active chart.
function AutoDrawingsButton({
  profileId,
  onOpenBacktest
}: {
  profileId: string | null
  onOpenBacktest: () => void // opens the Patterns backtest panel
}): React.JSX.Element {
  const [state, setState] = useAutoDrawings(profileId)
  const { open, setOpen, ref, popRef } = usePopover()
  const [backtestPrefs, setBacktestPrefs] = usePref<unknown>('harmonicsBacktest', null)

  const tick = (scriptId: string, on: boolean): void => {
    const ids = AUTO_DRAWINGS.map((a) => a.scriptId).filter((id) =>
      id === scriptId ? on : state.ids.includes(id)
    )
    setState({ ...state, ids })
  }

  // The settings need the drawing on the chart: it is switched on (and ticked) first
  const settings = (scriptId: string, e: React.MouseEvent<HTMLElement>): void => {
    const r = e.currentTarget.getBoundingClientRect()
    if (!state.on || !state.ids.includes(scriptId)) {
      const ids = AUTO_DRAWINGS.map((a) => a.scriptId).filter(
        (id) => id === scriptId || state.ids.includes(id)
      )
      setState({ ...state, on: true, ids })
    }
    setOpen(false)
    requestAutoSettings(scriptId, r.left, r.bottom + 4)
  }

  return (
    <div className="ct-menu autodraw-menu" ref={ref}>
      <button
        className={'icon-btn autodraw-toggle' + (state.on ? ' active' : '')}
        title={t('autoDrawTip')}
        aria-pressed={state.on}
        onClick={() => setState({ ...state, on: !state.on })}
      >
        <AutoDrawIcon />
      </button>
      <button
        className="ct-btn autodraw-caret"
        title={t('autoDrawMenuTip')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="ct-caret">▾</span>
      </button>
      {open && (
        <div className="ct-pop autodraw-pop" ref={popRef}>
          <label className="autodraw-row autodraw-head">
            <input
              type="checkbox"
              checked={state.on}
              onChange={(e) => setState({ ...state, on: e.target.checked })}
            />
            <span>{t('autoDrawTitle')}</span>
          </label>
          {AUTO_DRAWINGS.map((a) => (
            <div key={a.scriptId} className={'autodraw-row' + (state.on ? '' : ' off')}>
              <label>
                <input
                  type="checkbox"
                  checked={state.ids.includes(a.scriptId)}
                  onChange={(e) => tick(a.scriptId, e.target.checked)}
                />
                <span>{t(a.label)}</span>
              </label>
              <button
                className="autodraw-gear"
                title={t('autoDrawSettings')}
                onClick={(e) => settings(a.scriptId, e)}
              >
                <GearIcon />
              </button>
            </div>
          ))}
          <div className="ct-note">{t('autoDrawNote')}</div>
          <div className="autodraw-backtest">
            {t('autoDrawBacktest')}{' '}
            <button
              className="link-btn"
              onClick={() => {
                setOpen(false)
                // the panel may have been left on its Seasonality tab, which tests no pattern
                const prefs = sanitizeHbPrefs(backtestPrefs)
                if (prefs.seasonality) setBacktestPrefs({ ...prefs, seasonality: false })
                onOpenBacktest()
              }}
            >
              {t('autoDrawBacktestLink')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default AutoDrawingsButton
