import { t, type TextKey } from '../i18n'
import type { ValuationId, ValuationMetric } from '../../../shared/valuations'
import { formatDay } from '../lib/format'
import { useKept } from '../lib/useKept'
import OverviewCard from './OverviewCard'

const LABEL: Record<ValuationId, TextKey> = {
  buffett: 'valBuffett',
  cape: 'valCape',
  pe: 'valPe',
  erp: 'valErp',
  ecy: 'valEcy',
  dy: 'valDy'
}
const ABOUT: Record<ValuationId, TextKey> = {
  buffett: 'valBuffettTip',
  cape: 'valCapeTip',
  pe: 'valPeTip',
  erp: 'valErpTip',
  ecy: 'valEcyTip',
  dy: 'valDyTip'
}
const RATIO = new Set<ValuationId>(['cape', 'pe'])

const fmt = (id: ValuationId, v: number): string =>
  RATIO.has(id) ? v.toFixed(1) : id === 'buffett' ? `${Math.round(v)}%` : `${v.toFixed(2)}%`

// 0 = cheap, 1 = expensive, whichever way the gauge reads
const richness = (m: ValuationMetric): number => (m.richWhenHigh ? m.rank : 1 - m.rank)
const tone = (m: ValuationMetric): string => {
  const r = richness(m)
  return r >= 0.8 ? 'rich' : r <= 0.2 ? 'cheap' : 'fair'
}

// Full-width tile of the US tab: where the market's valuation stands, each gauge against its own history
function ValuationsTile(): React.JSX.Element {
  const state = useKept('valuations', () => window.api.marketValuations(), 30 * 60_000)
  const metrics = state.data?.data.metrics ?? []
  const asOf = Math.max(0, ...metrics.map((m) => m.asOf))

  return (
    <OverviewCard
      title={t('valTitle')}
      right={
        <span className="val-asof">{asOf > 0 ? `S&P 500 · ${formatDay(asOf * 1000)}` : ''}</span>
      }
      state={state}
      missing={state.data?.data.errors}
      source={t('valSource')}
    >
      <div className="cb-odds">
        {metrics.map((m) => (
          <div
            key={m.id}
            className={'val-row ' + tone(m)}
            title={`${t(ABOUT[m.id])}\n${t('valAvg')} ${m.since}: ${fmt(m.id, m.mean)} · ${t('valRankTip')} ${Math.round(m.rank * 100)}%`}
          >
            <span className="val-label">{t(LABEL[m.id])}</span>
            <span className="val-value">{fmt(m.id, m.value)}</span>
            <span className="cb-bar val-bar">
              <i style={{ width: `${Math.max(2, richness(m) * 100)}%` }} />
            </span>
            <span className="val-avg">
              {t('valAvgShort')} {fmt(m.id, m.mean)}
            </span>
          </div>
        ))}
      </div>
    </OverviewCard>
  )
}

export default ValuationsTile
