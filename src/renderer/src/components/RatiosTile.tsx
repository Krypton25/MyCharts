import { t, type TextKey } from '../i18n'
import { CALC_PROVIDER } from '../../../shared/expr'
import { enNumber, formatNewsTime, formatPercent } from '../lib/format'
import { RATIO_EXPR, type RatioId } from '../lib/overviewEdition'
import { useKept } from '../lib/useKept'
import Sparkline from './Sparkline'

// Calculated symbols (provider "calc"): the same expression opens the ratio on the chart
const RATIOS: { id: RatioId; label: TextKey; tip: TextKey; digits: number }[] = [
  {
    id: 'gs',
    label: 'ratGoldSilver',
    tip: 'ratGoldSilverTip',
    digits: 1
  },
  {
    id: 'cg',
    label: 'ratCopperGold',
    tip: 'ratCopperGoldTip',
    digits: 3
  },
  {
    id: 'go',
    label: 'ratGoldOil',
    tip: 'ratGoldOilTip',
    digits: 1
  },
  {
    id: 'ge',
    label: 'ratGoldEur',
    tip: 'ratGoldEurTip',
    digits: 0
  },
  {
    id: 'gc',
    label: 'ratGoldCad',
    tip: 'ratGoldCadTip',
    digits: 0
  }
]

type Ratio = (typeof RATIOS)[number]
interface Props {
  onOpen: (providerId: string, symbol: string) => void
}

// One ratio: its last value, its month and its year
function RatioRow({ ratio, onOpen }: Props & { ratio: Ratio }): React.JSX.Element {
  const expr = RATIO_EXPR[ratio.id]
  const state = useKept(
    `ratio|${ratio.id}`,
    () =>
      window.api.getCandles({
        providerId: CALC_PROVIDER,
        symbol: expr,
        timeframe: '1d',
        maxAgeSec: 590
      }),
    10 * 60_000
  )
  const candles = state.data?.candles ?? []
  const last = candles.at(-1)
  const ago = (days: number): number => (last?.time ?? 0) - days * 86400
  const month = candles.findLast((b) => b.time <= ago(30))
  const change = last && month ? (last.close / month.close - 1) * 100 : null
  const year = candles.filter((b) => b.time > ago(365))
  const notes = [
    t(ratio.tip),
    expr,
    ...(state.error ? [state.error] : []),
    ...(state.old !== null ? [t('keptOld').replace('{time}', formatNewsTime(state.old))] : [])
  ]
  return (
    <button
      type="button"
      className="ratio-row"
      title={notes.join('\n')}
      onClick={() => onOpen(CALC_PROVIDER, expr)}
    >
      <span className="rot-name">{t(ratio.label)}</span>
      <span className="val-value">
        {last ? enNumber(ratio.digits, ratio.digits).format(last.close) : state.error ? '—' : '…'}
      </span>
      <span className={'rot-num ' + (change === null ? '' : change >= 0 ? 'up' : 'down')}>
        {change === null ? '' : formatPercent(change, 1)}
      </span>
      <span className="ratio-spark">
        <Sparkline
          series={[
            { points: year.map((b) => ({ x: b.time, y: b.close })), color: 'var(--text-muted)' }
          ]}
          width={90}
          height={18}
        />
      </span>
    </button>
  )
}

// Tile of the commodities tab: the classic ratios
function RatiosTile({ onOpen }: Props): React.JSX.Element {
  return (
    <div className="cb-tile">
      <div className="cb-head ratio-head">
        <span className="cb-name">{t('ratTitle')}</span>
        <span className="val-asof rot-num" title={t('ratMonthTip')}>
          {t('ratMonth')}
        </span>
        <span className="val-asof rot-num" title={t('ratYearTip')}>
          {t('ratYear')}
        </span>
      </div>
      <div className="cb-odds">
        {RATIOS.map((r) => (
          <RatioRow key={r.id} ratio={r} onOpen={onOpen} />
        ))}
      </div>
      <div className="cb-src">{t('ratSource')}</div>
    </div>
  )
}

export default RatiosTile
