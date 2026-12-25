import { t } from '../i18n'
import { formatPercent } from '../lib/format'
import { useKept } from '../lib/useKept'
import { byNarrative, useNarratives, weightedMove } from '../lib/narrativeData'
import { narrativeSection, revealAutoSection } from '../lib/autoReveal'
import { rowKeys } from '../lib/rowKeys'
import { loadAltSeason } from '../lib/altSeason'
import CenterBar from './CenterBar'
import OverviewCard from './OverviewCard'

const tone = (v: number | null): string => (v === null ? '' : v >= 0 ? 'up' : 'down')

// Tile of the crypto tab: which narratives beat bitcoin over 7 and 30 days (market-cap weighted), with bitcoin's
// share of the market, ETH/BTC and the altcoin season index.
function RotationTile(): React.JSX.Element {
  const state = useNarratives()
  const board = state.data?.data
  const alt = useKept('altSeason', loadAltSeason, 30 * 60_000).data?.value

  const btc = board?.coins.find((c) => c.id === 'bitcoin')
  const eth = board?.coins.find((c) => c.id === 'ethereum')
  const vsBtc = (v: number | null, b: number | null | undefined): number | null =>
    v === null || b === null || b === undefined ? null : ((1 + v / 100) / (1 + b / 100) - 1) * 100
  const rows = board
    ? byNarrative(board.coins)
        .map((n) => ({
          name: n.name,
          section: narrativeSection(n.id),
          w7: vsBtc(weightedMove(n.coins, 'pct7d'), btc?.pct7d),
          w30: vsBtc(weightedMove(n.coins, 'pct30d'), btc?.pct30d)
        }))
        .sort((a, b) => (b.w7 ?? -Infinity) - (a.w7 ?? -Infinity))
    : []
  const span = Math.max(1, ...rows.map((r) => Math.abs(r.w7 ?? 0)))

  const eth7 = vsBtc(eth?.pct7d ?? null, btc?.pct7d)
  const eth30 = vsBtc(eth?.pct30d ?? null, btc?.pct30d)

  return (
    <OverviewCard
      title={t('rotTitle')}
      right={<span className="val-asof">{t('rotVsBtc')}</span>}
      sub={
        <>
          {board?.btcShare != null && (
            <span title={t('rotBtcShareTip')}>
              {t('rotBtcShare')} <b>{board.btcShare.toFixed(1)}%</b>
            </span>
          )}
          <span title={t('rotEthBtcTip')}>
            ETH/BTC 7D <b className={tone(eth7)}>{formatPercent(eth7, 1)}</b> 30D{' '}
            <b className={tone(eth30)}>{formatPercent(eth30, 1)}</b>
          </span>
          {alt?.index !== undefined && (
            <span title={t('rotAltTip')}>
              {t('altSeason')} <b>{Math.round(alt.index)}</b>
            </span>
          )}
        </>
      }
      state={state}
      source={t('rotSource')}
    >
      <div className="cb-odds">
        <div className="rot-row rot-headrow">
          <span />
          <span>7D</span>
          <span />
          <span>30D</span>
        </div>
        {rows.map(({ section, ...r }) => (
          <div
            key={r.name}
            className={'rot-row' + (section ? ' link' : '')}
            title={section ? t('rotOpenTip') : undefined}
            onClick={section ? () => void revealAutoSection(section) : undefined}
            {...(section ? rowKeys(() => void revealAutoSection(section)) : {})}
          >
            <span className="rot-name">{r.name}</span>
            <span className={'rot-num ' + tone(r.w7)}>{formatPercent(r.w7, 1)}</span>
            <CenterBar value={r.w7} span={span} />
            <span className={'rot-num ' + tone(r.w30)}>{formatPercent(r.w30, 1)}</span>
          </div>
        ))}
      </div>
    </OverviewCard>
  )
}

export default RotationTile
