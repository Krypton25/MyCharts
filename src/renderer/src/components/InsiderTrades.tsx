import { useState } from 'react'
import { t } from '../i18n'
import { compactValue, formatDay } from '../lib/format'
import {
  insiderTotal,
  soundTrades,
  type InsiderTrade,
  type InsidersResponse
} from '../../../shared/insiders'

const SHORT = 4
const LONG = 40

const capitalized = (name: string): string =>
  name.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (x) => x.toUpperCase())

// What the insiders of a company bought and sold on the market over the last quarters published by the SEC
function InsiderTrades({
  data,
  price
}: {
  data: Extract<InsidersResponse, { ok: true }>
  price: number | undefined
}): React.JSX.Element | null {
  const [all, setAll] = useState(false)
  if (data.quarters.length === 0) return null
  const trades = soundTrades(data.trades, price)
  const total = (side: InsiderTrade['side']): string => {
    const { dollars, count } = insiderTotal(trades, side)
    return count === 0 ? '—' : `${compactValue(dollars)} $ (${count})`
  }
  const [from, to] = [data.quarters[0], data.quarters[data.quarters.length - 1]].map((q) =>
    q.replace(/(\d{4})q(\d)/, 'Q$2 $1')
  )
  return (
    <div className="td-insiders">
      <span className="oc-label" title={t('tdInsidersTip')}>
        {t('tdInsiders')} · {from} – {to}
      </span>
      {trades.length === 0 ? (
        <div className="wl-hint small">{t('tdInsidersNone')}</div>
      ) : (
        <>
          <div className="td-insiders-sum">
            <span>
              {t('tdInsidersBought')} <b className="up">{total('buy')}</b>
            </span>
            <span>
              {t('tdInsidersSold')} <b className="down">{total('sell')}</b>
            </span>
          </div>
          {trades.slice(0, all ? LONG : SHORT).map((x, i) => (
            <a
              key={`${x.url}${x.time}${x.side}${i}`}
              href={x.url}
              target="_blank"
              rel="noreferrer"
              title={`${capitalized(x.name)}, ${x.role}\n${Math.round(x.shares).toLocaleString('en-US')} × ${(x.dollars / x.shares).toFixed(2)} $${x.planned ? `\n${t('tdInsidersPlanned')}` : ''}`}
            >
              <span className="td-news-time">{formatDay(x.time * 1000)}</span>
              <b className={x.side === 'buy' ? 'up' : 'down'}>
                {t(x.side === 'buy' ? 'tdInsiderBuy' : 'tdInsiderSell')} {compactValue(x.dollars)} $
              </b>{' '}
              {capitalized(x.name)}
              {x.planned ? ' *' : ''}
            </a>
          ))}
          {trades.length > SHORT && (
            <button type="button" className="td-more" onClick={() => setAll(!all)}>
              {all
                ? t('tdInsidersLess')
                : t('tdInsidersMore').replace('{n}', String(Math.min(LONG, trades.length)))}
            </button>
          )}
        </>
      )}
    </div>
  )
}

export default InsiderTrades
