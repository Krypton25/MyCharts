import { useMemo } from 'react'
import { t } from '../i18n'
import { formatTime } from '../lib/format'
import {
  isFxOrFuture,
  MONTHS,
  MONTHS_LONG,
  pct,
  toneOf,
  useHistory,
  WEEKDAYS,
  type Ticker
} from '../lib/seasonality'
import {
  bucketsOf,
  centerOf,
  dailyObs,
  DAYPART,
  GROUPINGS,
  intradayData,
  intradayObs,
  isIntradayGrouping,
  SESSION,
  WEEKEND,
  type Bucket,
  type Center,
  type DailyData,
  type Grouping,
  type Obs
} from '../../../shared/seasonality'
import { marketOf, sessionAt } from '../../../shared/usMarket'
import { exchangeZone, zoneOffset } from '../../../shared/zones'
import { statsDetail, useDetail } from './seasonalityDetail'
import { Bars, CenterChoice, Count } from './SeasonalityParts'

// Returns by period: day of the week, week of the year, hour... one grouping at a time, a bar chart and its table. The
// groupings that make no sense for the symbol are not offered.

const RARE = 0.05 // an hour seen this rarely next to the others (a half-day close) is noise: left out

const hourText = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

function labelOf(g: Grouping, b: number, weekends: boolean): { short: string; long: string } {
  const same = (s: string): { short: string; long: string } => ({ short: s, long: s })
  switch (g) {
    case 'hour':
      return { short: hourText(b).slice(0, 2), long: hourText(b) }
    case 'daypart':
      return same(
        t(
          b === DAYPART.overnight
            ? 'seaOvernight'
            : b === DAYPART.night
              ? 'seaNight'
              : b === DAYPART.morning
                ? 'seaMorning'
                : b === DAYPART.afternoon
                  ? 'seaAfternoon'
                  : 'seaEvening'
        )
      )
    case 'session':
      return same(t(b === SESSION.overnight ? 'seaOvernight' : 'seaSession'))
    case 'weekday':
      return same(WEEKDAYS[b])
    case 'weekend':
      return same(t(b === WEEKEND.week ? 'seaWeekdays' : weekends ? 'seaWeekend' : 'seaWeekendGap'))
    case 'month':
      return { short: MONTHS[b][0], long: MONTHS_LONG[b] }
    case 'quarter':
      return same(`Q${b + 1}`)
    case 'uscycle':
      return same(
        t((['seaElection', 'seaPostElection', 'seaMidterm', 'seaPreElection'] as const)[b])
      )
    case 'monthday':
      return same(String(b))
    case 'week':
      return { short: String(b), long: `W${b}` }
  }
}

const NO_OBS: Obs[] = []

function Groups({
  ticker,
  data,
  today,
  hourly,
  grouping,
  keep,
  center,
  onGrouping,
  onCenter
}: {
  ticker: Ticker
  data: DailyData
  today: number
  hourly: boolean // the source serves 1h bars
  grouping: Grouping
  keep: (year: number) => boolean
  center: Center
  onGrouping: (g: Grouping) => void
  onCenter: (c: Center) => void
}): React.JSX.Element {
  const { providerId, symbol } = ticker
  const { open, card } = useDetail()
  // Night and session: only where the market closes every day (not coins, currencies, futures)
  const closes = !data.weekends && !isFxOrFuture(ticker) && !symbol.includes('/')
  const offered = GROUPINGS.filter((g) =>
    g === 'session' ? closes : isIntradayGrouping(g) ? hourly : true
  )
  const shown = offered.includes(grouping) ? grouping : 'weekday'
  const intraday = isIntradayGrouping(shown)
  const { history, error, retry } = useHistory(ticker, '1h', intraday)

  const zone = exchangeZone(providerId, symbol)
  const hours = useMemo(() => {
    if (!history) return null
    // with the extended sessions on, the pre-market and evening bars are left out
    const market = marketOf(providerId, symbol)
    const bars = market
      ? history.candles.filter((c) => sessionAt(market, c.time) === 'regular')
      : history.candles
    return { data: intradayData(bars, zoneOffset(zone, 0)), at: history.at }
  }, [history, providerId, symbol, zone])

  const obs = useMemo<Obs[]>(() => {
    if (shown === 'hour' || shown === 'daypart')
      return hours ? intradayObs(hours.data, shown, hours.at) : NO_OBS
    return dailyObs(data, shown, today)
  }, [shown, hours, data, today])
  const buckets = useMemo<Bucket[]>(() => {
    const all = bucketsOf(obs, keep)
    const most = all.reduce((a, b) => Math.max(a, b.stats.n), 0)
    return shown === 'hour' ? all.filter((b) => b.stats.n >= most * RARE) : all
  }, [obs, keep, shown])

  const from = obs.length > 0 ? obs[0].time : null
  const label = (b: number): { short: string; long: string } => labelOf(shown, b, data.weekends)
  return (
    <section className="sea-sec">
      <div className="sea-title">
        <h4>{t('seaByPeriod')}</h4>
        <CenterChoice value={center} onChange={onCenter} />
      </div>
      <div className="hb-tfs">
        {offered.map((g) => (
          <button
            key={g}
            className={'pill' + (g === shown ? ' on' : '')}
            title={t(`seaTip_${g}`)}
            onClick={() => onGrouping(g)}
          >
            {t(`sea_g_${g}`)}
          </button>
        ))}
      </div>
      {error && (
        <div className="hb-error">
          {error}{' '}
          <button className="pill" onClick={retry}>
            {t('seaRetry')}
          </button>
        </div>
      )}
      {intraday && !hours ? (
        !error && <div className="hb-note">{t('seaLoading')}</div>
      ) : (
        <>
          {from !== null && (
            <div className="sea-from">
              {t(intraday ? 'seaHourlySince' : 'seaDailySince')} {formatTime(from, false)} ·{' '}
              {t('seaClock')} {zone}
            </div>
          )}
          {buckets.length === 0 ? (
            <div className="hb-note">{t('seaNoYear')}</div>
          ) : (
            <>
              <Bars
                bars={buckets.map(({ bucket, stats }) => {
                  const v = centerOf(stats, center)
                  const { short, long } = label(bucket)
                  return {
                    key: bucket,
                    label: short,
                    value: v,
                    tone: v < 0 ? 'down' : 'up',
                    tip: `${long}: ${pct(v)} · n ${stats.n.toLocaleString('en-US')}`,
                    detail: statsDetail(long, stats)
                  }
                })}
                format={(v) => pct(v)}
                onOpen={open}
              />
              <div className="sea-list">
                <table className="hb-table sea-table">
                  <thead>
                    <tr>
                      <th className="hb-left">{t('seaPeriod')}</th>
                      <th>{t('seaAvg')}</th>
                      <th>{t('seaMed')}</th>
                      <th title={t('seaWinHeadTip')}>{t('seaWin')}</th>
                      <th title={t('seaSigma')}>1σ</th>
                      <th title={t('seaNTip')}>n</th>
                    </tr>
                  </thead>
                  <tbody>
                    {buckets.map(({ bucket, stats }) => (
                      <tr
                        key={bucket}
                        className="hb-click"
                        title={t('seaClickTip')}
                        onClick={(e) => open(e, statsDetail(label(bucket).long, stats))}
                      >
                        <td className="hb-left">{label(bucket).long}</td>
                        <td className={toneOf(stats.mean)}>{pct(stats.mean)}</td>
                        <td className={toneOf(stats.median)}>{pct(stats.median)}</td>
                        <td>{Math.round((stats.up / stats.n) * 100)}%</td>
                        <td>{pct(stats.sd, false)}</td>
                        <td>
                          <Count n={stats.n} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
      {card}
    </section>
  )
}

export default Groups
