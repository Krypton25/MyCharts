import { t } from '../i18n'
import { usePref } from '../lib/usePref'
import { formatPercent, formatPrice } from '../lib/format'
import { DOLLAR_INDEX, FX_SOURCE } from '../lib/overviewEdition'
import { closes, usdMoves, useFx, type Currency, type FxPeriod } from '../lib/fxData'
import CenterBar from './CenterBar'
import OverviewCard from './OverviewCard'

// ICE US Dollar Index: geometric average of the dollar against six currencies
const WEIGHTS: [Currency, number][] = [
  ['EUR', 0.576],
  ['JPY', 0.136],
  ['GBP', 0.119],
  ['CAD', 0.091],
  ['SEK', 0.042],
  ['CHF', 0.036]
]
const LABEL: Record<FxPeriod, string> = { '1d': '1D', '1w': '1W', '1m': '1M' }

interface Props {
  onOpen: (providerId: string, symbol: string) => void
}

// Tile of the currencies tab: the DXY and what each currency of its basket added to the move over the period
// of the strength map. ln(DXY move) = sum of weight x ln(dollar against that currency).
function DxyTile({ onOpen }: Props): React.JSX.Element {
  const index = DOLLAR_INDEX
  const { candles, state } = useFx()
  const [saved] = usePref<string>('moFxPeriod', '1d')
  const period: FxPeriod = saved === '1w' || saved === '1m' ? saved : '1d'
  const moves = usdMoves(candles, period)
  const dxy = index ? closes(candles.get(index), period) : null
  const parts = WEIGHTS.map(([c, w]) => {
    const r = moves[c]
    return { c, w, v: r === undefined ? null : -w * Math.log(1 + r) * 100 }
  })
  const sum = parts.every((p) => p.v !== null)
    ? parts.reduce((s, p) => s + (p.v as number), 0)
    : null
  const actual = dxy
    ? (dxy.now / dxy.then - 1) * 100
    : !index && sum !== null
      ? (Math.exp(sum / 100) - 1) * 100
      : null
  const span = Math.max(0.05, ...parts.map((p) => Math.abs(p.v ?? 0)))

  return (
    <OverviewCard
      title={
        index ? (
          <button type="button" className="dxy-link" onClick={() => onOpen(FX_SOURCE, index)}>
            {t('dxyTitle')}
          </button>
        ) : (
          t('dxyTitle')
        )
      }
      right={
        <span className="cb-rate">
          {dxy ? formatPrice(dxy.now) : index || actual === null ? '—' : ''}{' '}
          {actual !== null && (
            <span className={actual >= 0 ? 'up' : 'down'}>{formatPercent(actual)}</span>
          )}
        </span>
      }
      sub={
        <>
          <span>
            {t('dxyContrib')} · {LABEL[period]}
          </span>
          {index && sum !== null && (
            <span title={t('dxySumTip')}>
              {t('dxySum')} <b>{formatPercent(sum)}</b>
            </span>
          )}
        </>
      }
      state={state}
      source={t('dxySource')}
    >
      <div className="cb-odds">
        {parts.map((p) => (
          <div key={p.c} className="rot-row" title={t('dxyRowTip')}>
            <span className="rot-name">
              {p.c} <small className="val-avg">{(p.w * 100).toFixed(1)}%</small>
            </span>
            <span className={'rot-num ' + (p.v === null ? '' : p.v >= 0 ? 'up' : 'down')}>
              {formatPercent(p.v)}
            </span>
            <CenterBar value={p.v} span={span} />
            <span />
          </div>
        ))}
      </div>
    </OverviewCard>
  )
}

export default DxyTile
