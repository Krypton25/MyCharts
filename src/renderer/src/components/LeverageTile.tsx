import { t } from '../i18n'
import type { LeverageRow } from '../../../shared/cryptoBoard'
import { formatPercent, usdShort } from '../lib/format'
import { useKept } from '../lib/useKept'
import OverviewCard from './OverviewCard'

// Crowded longs: funding well above the usual 10 %/year while open interest keeps growing
const hot = (r: LeverageRow): boolean =>
  r.fundingApr !== null && r.fundingApr > 15 && (r.oiChange7d === null || r.oiChange7d > 10)
const fundingTone = (v: number | null): string =>
  v === null ? '' : v > 25 ? 'down' : v < 0 ? 'up' : ''

// Tile of the crypto tab: funding and open interest of the perpetual futures (Binance + Bybit), the BTC
// liquidations of the last day when a Coinalyze key is saved.
function LeverageTile(): React.JSX.Element {
  const state = useKept('leverage', () => window.api.cryptoLeverage(), 5 * 60_000)
  const data = state.data?.data

  return (
    <OverviewCard
      title={t('levTitle')}
      right={<span className="val-asof">{t('levSub')}</span>}
      state={state}
      missing={data?.errors}
      source={t('levSource')}
    >
      <div className="cb-odds">
        <div className="lev-row rot-headrow">
          <span />
          <span title={t('levFundingTip')}>{t('levFunding')}</span>
          <span title={t('levOiTip')}>{t('levOi')}</span>
          <span>OI 7D</span>
        </div>
        {data?.rows.map((r) => (
          <div
            key={r.symbol}
            className={'lev-row' + (hot(r) ? ' hot' : '')}
            title={hot(r) ? t('levHotTip') : undefined}
          >
            <span className="rot-name">{r.symbol === 'ALTS' ? t('levAlts') : r.symbol}</span>
            <span className={'rot-num ' + fundingTone(r.fundingApr)}>
              {formatPercent(r.fundingApr, 1)}
            </span>
            <span className="rot-num">{usdShort(r.oiUsd)}</span>
            <span className="rot-num">{formatPercent(r.oiChange7d, 1)}</span>
          </div>
        ))}
        <div className="cb-sub">
          {data?.liq24h ? (
            <span title={t('levLiqTip')}>
              {t('levLiq')} {data.liq24h.date}: <b className="down">{usdShort(data.liq24h.long)}</b>{' '}
              long · <b className="up">{usdShort(data.liq24h.short)}</b> short
            </span>
          ) : (
            <span>{t('levLiqNoKey')}</span>
          )}
        </div>
      </div>
    </OverviewCard>
  )
}

export default LeverageTile
