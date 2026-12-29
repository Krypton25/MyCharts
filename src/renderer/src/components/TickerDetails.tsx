import { t } from '../i18n'
import { compactValue as compact, formatDay, formatNewsTime, formatVolume } from '../lib/format'
import type { QuoteResult } from '../../../shared/watchlists'
import { useKept } from '../lib/useKept'
import EpsChart from './EpsChart'
import KeyBanner from './KeyBanner'
import { usePref } from '../lib/usePref'
import { EDITION } from '../../../shared/edition'
import IncomeChart from './IncomeChart'
import InsiderTrades from './InsiderTrades'
import { isUsEquity } from '../../../shared/usMarket'
import CoinStats from './CoinStats'
import SymbolLogo from './SymbolLogo'
import { coinBaseOf } from '../../../shared/cryptoSymbol'

type QuoteOk = Extract<QuoteResult, { ok: true }>

interface TickerDetailsProps {
  providerId: string
  symbol: string
  quote: QuoteOk | null
  height: number
  onHeightChange: (h: number) => void
  onCollapse: () => void // folds the strip into the one-line bar at the bottom of the watchlist
}

export const MIN_DETAILS_HEIGHT = 90
export const MAX_DETAILS_HEIGHT = 560

const n2 = (v: number | undefined, suffix = ''): string =>
  v === undefined || !Number.isFinite(v) ? '—' : `${v.toFixed(2)}${suffix}`

const NEWS_COUNT = 5
const MIN = 60_000

// Details of the symbol shown on the chart, under the watchlist: what it is, how busy it is today, a few
// headlines, and the figures people look up. The figures are kept locally for half a day; the headlines are not.
function TickerDetails({
  providerId,
  symbol,
  quote,
  height,
  onHeightChange,
  onCollapse
}: TickerDetailsProps): React.JSX.Element {
  // a coin gets crypto figures (supply, FDV...) instead of the stock ones
  const isCoin = coinBaseOf(providerId, symbol) !== null
  const id = { providerId, symbol }
  const key = `${providerId}|${symbol}`
  const stockS = useKept(`stock|${key}`, () => window.api.fundamentals(id), 60 * MIN, !isCoin)
  const coinS = useKept(
    `coin|${key}`,
    () => window.api.coinDetails(id),
    10 * MIN,
    isCoin && EDITION.marketCaps
  )
  const newsS = useKept(
    `headlines|${key}`,
    () => window.api.news({ ...id, limit: NEWS_COUNT }),
    15 * MIN
  )
  const insidersS = useKept(
    `insiders|${symbol}`,
    () => window.api.insiders(symbol),
    12 * 60 * MIN,
    isUsEquity(providerId, symbol)
  )
  const [newsHintClosed, setNewsHintClosed] = usePref<boolean>('newsKeyHintClosed', false)
  const data = stockS.data?.data
  const coin = coinS.data?.data
  const news = newsS.data?.items ?? []
  const figures = isCoin ? coinS : stockS
  const busy = (figures.busy && !figures.data) || (newsS.busy && !newsS.data)
  const error = figures.error

  // Drag the top edge to resize
  const onResize = (e: React.PointerEvent<HTMLDivElement>): void => {
    e.preventDefault()
    const handle = e.currentTarget
    const startY = e.clientY
    const start = height
    handle.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent): void =>
      onHeightChange(
        Math.max(MIN_DETAILS_HEIGHT, Math.min(MAX_DETAILS_HEIGHT, start + startY - ev.clientY))
      )
    const up = (): void => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', up)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', up)
  }

  const volPct = quote?.volumePct30 ?? null
  // Short interest: % of the float, then the report date and days to cover under it, the shares in the tooltip
  const shortSub = [
    data?.shortDate === undefined
      ? null
      : formatDay(data.shortDate * 1000).replace(/,?\s?\d{4}$/, ''),
    data?.shortRatio === undefined ? null : `${data.shortRatio.toFixed(1)} ${t('tdDaysToCover')}`
  ]
    .filter(Boolean)
    .join(' · ')
  const shortTip = [
    data?.sharesShort === undefined
      ? null
      : `${t('tdSharesShort')} ${compact(data.sharesShort)}${data.sharesShortPrior === undefined ? '' : ` (${t('tdPriorReport')} ${compact(data.sharesShortPrior)})`}`,
    data?.shortDate === undefined
      ? null
      : `${t('tdShortDate')} ${formatDay(data.shortDate * 1000)}`,
    t('tdShortTip')
  ]
    .filter(Boolean)
    .join('\n')
  // label, value, optional small line under the value, optional tooltip
  const stats: [string, string, string?, string?][] = [
    [t('tdMarketCap'), compact(data?.marketCap ?? quote?.marketCap ?? undefined)],
    [t('tdPe'), n2(data?.peTtm)],
    [t('tdPs'), n2(data?.psTtm)],
    [t('tdEps'), n2(data?.epsTtm)],
    [t('tdEbitda'), compact(data?.ebitda)],
    [t('tdYield'), data?.dividendYield === undefined ? '—' : n2(data.dividendYield, '%')],
    [t('tdFloat'), compact(data?.sharesFloat)],
    [t('tdShortFloat'), n2(data?.shortPctFloat, '%'), shortSub || undefined, shortTip],
    [t('tdBeta'), n2(data?.beta)],
    [
      t('tdEarnings'),
      data?.nextEarnings === undefined
        ? '—'
        : `${formatDay(data.nextEarnings * 1000)}${data.nextEarningsEps === undefined ? '' : ` · ${t('tdEst')} ${data.nextEarningsEps.toFixed(2)}`}`
    ]
  ]

  return (
    <div className="td" style={{ height }}>
      <div className="td-resize" onPointerDown={onResize} />
      <div className="td-head">
        <SymbolLogo providerId={providerId} symbol={symbol} />
        <span className="wl-symbol">{symbol}</span>
        <span className="td-name">{coin?.name ?? data?.name ?? quote?.name ?? ''}</span>
        <span className="td-sub">
          {[quote?.exchange ?? data?.exchange, data?.sector].filter(Boolean).join(' · ')}
        </span>
        <button className="icon-btn td-x" title={t('tdCollapse')} onClick={onCollapse}>
          −
        </button>
      </div>
      <div className="td-body">
        <div className="td-vol">
          <span className="oc-label">
            {t('tdVolume')} {quote ? formatVolume(quote.volume) : '—'}
            {volPct === null ? '' : ` · ${Math.round(volPct)}% ${t('tdOfAvg')}`}
          </span>
          <div className="td-bar" title={t('tdVolumeTip')}>
            {/* the mark sits at 100%: the bar passing it means today is busier than usual */}
            <div
              className="td-bar-fill"
              style={{ width: `${Math.min(100, ((volPct ?? 0) / 200) * 100)}%` }}
            />
            <div className="td-bar-avg" />
          </div>
        </div>
        {coin ? (
          <CoinStats coin={coin} />
        ) : (
          !isCoin && (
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
              {data?.earningsHistory && data.earningsHistory.length > 0 && (
                <EpsChart
                  points={data.earningsHistory}
                  fiscalYearEnd={data.fiscalYearEnd}
                  fiscalYear={data.fiscalYear}
                />
              )}
              {data?.incomeHistory && data.incomeHistory.length > 0 && (
                <IncomeChart
                  points={data.incomeHistory}
                  fiscalYearEnd={data.fiscalYearEnd}
                  fiscalYear={data.fiscalYear}
                />
              )}
              {insidersS.data && <InsiderTrades data={insidersS.data} price={quote?.last} />}
            </>
          )
        )}
        {!newsHintClosed && (
          <KeyBanner feature="headlines" onClose={() => setNewsHintClosed(true)} />
        )}
        {news.length > 0 && (
          <div className="td-news">
            <span className="oc-label">
              {t(news.every((x) => x.publisher === 'SEC EDGAR') ? 'tdFilings' : 'tdNews')}
            </span>
            {news.map((item) => (
              <a
                key={item.url}
                href={item.url}
                target="_blank"
                rel="noreferrer"
                title={[item.publisher, item.summary].filter(Boolean).join('\n')}
              >
                {item.time !== undefined && (
                  <span className="td-news-time">{formatNewsTime(item.time * 1000)}</span>
                )}
                {item.title}
              </a>
            ))}
          </div>
        )}
        {busy && <div className="wl-hint small">{t('loading')}</div>}
        {error && <div className="wl-hint small">{error}</div>}
        {!busy && !error && !EDITION.companySources.includes(providerId) && !isCoin && (
          <div className="wl-hint small">{t('tdOnlyStock')}</div>
        )}
      </div>
    </div>
  )
}

export default TickerDetails
