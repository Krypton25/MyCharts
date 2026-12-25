import { t } from '../i18n'
import { showStrategyMarks, type BacktestMarks } from '../lib/strategyMarks'

// An entry (arrow up) and an exit (arrow down)
function TradesIcon(): React.JSX.Element {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7.5 20V5M3 9.5 7.5 5 12 9.5M16.5 4v15M12 14.5l4.5 4.5 4.5-4.5" />
    </svg>
  )
}

// Top bar: shows or hides the trades of the last strategy backtest. Only there while the active chart is on the symbol
// and timeframe of that backtest; the way back once they were removed from the legend.
function StrategyMarksButton({ backtest }: { backtest: BacktestMarks }): React.JSX.Element {
  const on = backtest.view === 'shown'
  const label = t(on ? 'stratMarksHide' : 'stratMarksShow')
  return (
    <button
      type="button"
      className={'icon-btn bar-icon strat-marks-btn' + (on ? ' on' : '')}
      title={`${label}\n${backtest.name} · ${backtest.trades} ${t('stratMarksTrades')}`}
      aria-label={label}
      aria-pressed={on}
      onClick={() => showStrategyMarks(!on)}
    >
      <TradesIcon />
    </button>
  )
}

export default StrategyMarksButton
