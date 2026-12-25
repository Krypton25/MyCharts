import { useState } from 'react'
import type { BookSnapshot } from '../../../shared/onchain'
import { t } from '../i18n'
import { formatPrice } from '../lib/format'

// Combined depth of the bitcoin order books (Binance, Kraken, Bitstamp, OKX, Bybit): cumulative BTC on each
// side of the mid price, within ±0.5 %.
function OrderBookChart({ data }: { data: BookSnapshot }): React.JSX.Element {
  const [hover, setHover] = useState<{ side: 'bid' | 'ask'; i: number } | null>(null)
  if (!data.ok || data.mid === undefined)
    return <div className="wl-hint small">{t('bookError').replace('{e}', data.error ?? '')}</div>
  const w = 300
  const h = 130
  const half = w / 2
  const n = data.bids.length
  const max = Math.max(1, data.bids[n - 1]?.cum ?? 1, data.asks[n - 1]?.cum ?? 1)
  const step = half / n
  const yOf = (c: number): number => h - (c / max) * (h - 4)
  const area = (pts: { cum: number }[], dir: 1 | -1): string => {
    let d = `M ${half} ${h}`
    pts.forEach((p, i) => (d += ` L ${half + dir * (i + 1) * step} ${yOf(p.cum)}`))
    return d + ` L ${half + dir * n * step} ${h} Z`
  }
  const bidBtc = data.bids[n - 1]?.cum ?? 0
  const askBtc = data.asks[n - 1]?.cum ?? 0
  const imbalance = bidBtc + askBtc > 0 ? ((bidBtc - askBtc) / (bidBtc + askBtc)) * 100 : 0
  const sel = hover ? (hover.side === 'bid' ? data.bids[hover.i] : data.asks[hover.i]) : null
  return (
    <div className="etf-box">
      <div className="etf-head">
        <span>
          {t('bookMid')} <b>${formatPrice(Math.round(data.mid))}</b>
        </span>
        <span title={t('bookImbalanceTip')}>
          {t('bookImbalance')}{' '}
          <b className={imbalance >= 0 ? 'up' : 'down'}>
            {(imbalance >= 0 ? '+' : '') + imbalance.toFixed(1)}%
          </b>
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="etf-svg"
        style={{ height: 130 }}
        preserveAspectRatio="none"
        onMouseLeave={() => setHover(null)}
      >
        <path d={area(data.bids, -1)} className="etf-in" opacity={0.55} />
        <path d={area(data.asks, 1)} className="etf-out" opacity={0.55} />
        <line x1={half} x2={half} y1={0} y2={h} className="etf-zero" />
        {data.bids.map((_, i) => (
          <rect
            key={'b' + i}
            x={half - (i + 1) * step}
            y={0}
            width={step}
            height={h}
            fill="transparent"
            onMouseEnter={() => setHover({ side: 'bid', i })}
          />
        ))}
        {data.asks.map((_, i) => (
          <rect
            key={'a' + i}
            x={half + i * step}
            y={0}
            width={step}
            height={h}
            fill="transparent"
            onMouseEnter={() => setHover({ side: 'ask', i })}
          />
        ))}
      </svg>
      <div className="etf-foot">
        <span>
          {sel ? (
            <>
              ${formatPrice(Math.round(sel.price))} · <b>{sel.cum.toFixed(1)} BTC</b>
            </>
          ) : (
            <>
              <b className="up">{bidBtc.toFixed(0)} BTC</b> {t('bookBids')} ·{' '}
              <b className="down">{askBtc.toFixed(0)} BTC</b> {t('bookAsks')}
            </>
          )}
        </span>
        <span>±{data.rangePct}%</span>
      </div>
      <table className="oc-check-table book-venues">
        <thead>
          <tr>
            <th>{t('bookVenue')}</th>
            <th>{t('bookBestBid')}</th>
            <th>{t('bookBestAsk')}</th>
            <th>BTC ±</th>
          </tr>
        </thead>
        <tbody>
          {data.venues.map((v) => (
            <tr key={v.name} title={v.error}>
              <td>{v.name}</td>
              <td>{v.ok && v.bestBid !== undefined ? formatPrice(v.bestBid) : '—'}</td>
              <td>{v.ok && v.bestAsk !== undefined ? formatPrice(v.bestAsk) : '—'}</td>
              <td>
                {v.ok
                  ? `${(v.bidBtc ?? 0).toFixed(0)} / ${(v.askBtc ?? 0).toFixed(0)}`
                  : t('bookDown')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="etf-attr">
        {t('bookAttribution')}
        {data.error ? ` · ${t('etfStale')}` : ''}
      </div>
    </div>
  )
}

export default OrderBookChart
