import { t } from '../i18n'
import { compactValue as compact, formatDay, usdShort as usd } from '../lib/format'
import type { CoinDetails } from '../../../shared/coinDetails'

const pct = (part: number | null, whole: number | null | undefined): number | null =>
  part !== null && whole !== null && whole !== undefined && whole > 0 ? (part / whole) * 100 : null
const fmtPct = (v: number | null, digits = 1): string =>
  v === null ? '—' : `${v.toFixed(digits)}%`

// The figures of a coin in the detail strip: value, trading, supply, then the coming unlocks when the coin
// publishes a schedule
function CoinStats({ coin }: { coin: CoinDetails }): React.JSX.Element {
  const circOfMax = pct(coin.circulating, coin.max ?? coin.total)
  // label, value, optional small line under the value, tooltip
  const stats: [string, string, string | undefined, string][] = [
    [
      t('tdMarketCap'),
      usd(coin.marketCap),
      coin.rank === null ? undefined : `${t('tdCoinRank')} #${coin.rank}`,
      t('tdCoinCapTip')
    ],
    [
      t('tdCoinFdv'),
      usd(coin.fdv),
      coin.fdv !== null && coin.marketCap !== null
        ? `${fmtPct(pct(coin.marketCap, coin.fdv), 0)} ${t('tdCoinCapOfFdv')}`
        : undefined,
      t('tdCoinFdvTip')
    ],
    [t('tdCoinVolume'), usd(coin.volume24h), undefined, t('tdCoinVolumeTip')],
    [
      t('tdCoinVolCap'),
      fmtPct(pct(coin.volume24h, coin.marketCap), 2),
      undefined,
      t('tdCoinVolCapTip')
    ],
    [
      t('tdCoinCirculating'),
      compact(coin.circulating),
      circOfMax === null
        ? undefined
        : `${fmtPct(circOfMax, 0)} ${coin.max ? t('tdCoinOfMax') : t('tdCoinOfTotal')}`,
      t('tdCoinCirculatingTip')
    ],
    [t('tdCoinTotal'), compact(coin.total), undefined, t('tdCoinTotalTip')],
    [
      t('tdCoinMax'),
      compact(coin.max),
      coin.max === null ? t('tdCoinNoCap') : undefined,
      t('tdCoinMaxTip')
    ]
  ]
  return (
    <>
      <div className="td-stats">
        {stats.map(([label, value, sub, tip]) => (
          <div className="td-stat" key={label} title={tip}>
            <span className="oc-label">{label}</span>
            <b>{value}</b>
            {sub && <small className="td-stat-sub">{sub}</small>}
          </div>
        ))}
      </div>
      {coin.unlocks && (
        <div className="td-unlocks">
          <span className="oc-label" title={t('tdUnlocksTip')}>
            {t('tdUnlocks')}
          </span>
          {coin.unlocks.length === 0 ? (
            <div className="wl-hint small">{t('tdUnlocksNone')}</div>
          ) : (
            <table>
              <tbody>
                {coin.unlocks.map((u) => {
                  const share = pct(u.amount, coin.circulating)
                  return (
                    <tr key={u.time} title={u.recipients.join(', ')}>
                      <td>{formatDay(u.time * 1000)}</td>
                      <td>{compact(u.amount)}</td>
                      <td className={share !== null && share >= 1 ? 'down' : ''}>
                        {share === null
                          ? '—'
                          : `${fmtPct(share, share < 0.1 ? 2 : 1)} ${t('tdCoinOfCirc')}`}
                      </td>
                      <td>{coin.price > 0 ? usd(u.amount * coin.price) : '—'}</td>
                      <td className="td-unlocks-who">{u.recipients.join(', ')}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
      <div className="wl-hint small">{t('tdCoinSource')}</div>
    </>
  )
}

export default CoinStats
