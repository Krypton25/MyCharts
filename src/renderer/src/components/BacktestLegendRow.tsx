import { memo } from 'react'
import { EyeIcon, EyeOffIcon, TrashIcon } from './Icons'
import { t } from '../i18n'
import { formatPercent } from '../lib/format'
import {
  setMarksView,
  setValueView,
  type BacktestMarks,
  type MarksView
} from '../lib/strategyMarks'

// Rows of the last strategy backtest in the legend: eye and trash, like an indicator. Nothing once removed.
function Row({
  view,
  setView,
  tips,
  children
}: {
  view: MarksView
  setView: (view: MarksView) => void
  tips: { show: string; hide: string; remove: string }
  children: React.ReactNode
}): React.JSX.Element | null {
  if (view === 'removed') return null
  const hidden = view === 'hidden'
  return (
    <div className={'legend-row legend-ind' + (hidden ? ' off' : '')}>
      <span className="legend-icons">
        <button
          className="legend-eye"
          title={hidden ? tips.show : tips.hide}
          onClick={() => setView(hidden ? 'shown' : 'hidden')}
        >
          {hidden ? <EyeOffIcon /> : <EyeIcon />}
        </button>
        <button className="legend-eye" title={tips.remove} onClick={() => setView('removed')}>
          <TrashIcon />
        </button>
      </span>
      {children}
    </div>
  )
}

// The entries and exits drawn under the bars
function BacktestLegendRow({ backtest }: { backtest: BacktestMarks }): React.JSX.Element {
  const { name, trades, view } = backtest
  return (
    <Row
      view={view}
      setView={setMarksView}
      tips={{
        show: t('stratMarksShow'),
        hide: t('stratMarksHide'),
        remove: t('stratMarksRemove')
      }}
    >
      <span className="legend-ind-name" title={t('stratMarksTip').replace('{n}', String(trades))}>
        <i>{t('stratMarksName')}</i> <b>{name}</b>
      </span>
    </Row>
  )
}

// The two lines over the price: the strategy and the buy & hold (lib/useBacktestLines.ts)
export const BacktestValueRow = memo(function BacktestValueRow({
  backtest
}: {
  backtest: BacktestMarks
}): React.JSX.Element | null {
  const { value, valueView } = backtest
  if (!value) return null
  return (
    <Row
      view={valueView}
      setView={setValueView}
      tips={{
        show: t('stratValueShow'),
        hide: t('stratValueHide'),
        remove: t('stratValueRemove')
      }}
    >
      <span className="legend-ind-name" title={t('stratValueTip')}>
        <span style={{ color: 'var(--warning)' }}>
          {t('stratVsHold')} {value.holdPct === null ? '–' : formatPercent(value.holdPct)}
        </span>{' '}
        <span style={{ color: 'var(--accent)' }}>
          {t('stratVsStrategy')} {formatPercent(value.strategyPct)}
        </span>
      </span>
    </Row>
  )
})

export default memo(BacktestLegendRow)
