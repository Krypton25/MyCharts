import { useMemo } from 'react'
import InfoDot from '../components/InfoDot'
import { useProviders } from '../lib/useProviders'
import { t } from '../i18n'
import { formatTime } from '../lib/format'
import { dailyOf, todayOf, useHistory, useSeasonPrefs } from '../lib/seasonality'
import { symbolLabel } from '../lib/symbolLabel'
import {
  parseYears,
  periodsOf,
  unreadYears,
  YEAR_PRESETS,
  yearFilter,
  yearOfDay,
  type Center
} from '../../../shared/seasonality'
import { isServed } from '../../../shared/timeframes'
import Compare from './SeasonalityCompare'
import Groups from './SeasonalityGroups'
import Insights from './SeasonalityInsights'
import MonthlyTable from './SeasonalityMonthly'
import QuarterlyTable from './SeasonalityQuarterly'

// Seasonality tab of the Patterns backtest panel: past returns of the chart's symbol by calendar period. One year
// filter and one Average / Median choice for the whole page. The figures are worked out here from the daily bars
// (shared/seasonality.ts).
function SeasonalityTab({
  providerId,
  symbol,
  openSymbol
}: {
  providerId: string
  symbol: string
  openSymbol: (providerId: string, symbol: string) => void
}): React.JSX.Element {
  const [prefs, update] = useSeasonPrefs()
  const providers = useProviders()
  const ticker = useMemo(() => ({ providerId, symbol }), [providerId, symbol])
  const { history, error, retry } = useHistory(ticker, '1d')
  const at = history?.at ?? null
  const today = useMemo(() => (at === null ? null : todayOf(ticker, at)), [ticker, at])
  const data = useMemo(() => (history ? dailyOf(ticker, history) : null), [ticker, history])
  const months = useMemo(
    () => (data && today !== null ? periodsOf(data.bars, 'month', today) : []),
    [data, today]
  )
  const thisYear = yearOfDay(today ?? 0)
  const keep = useMemo(
    () => yearFilter(prefs.years, prefs.custom, thisYear),
    [prefs.years, prefs.custom, thisYear]
  )

  const unread = unreadYears(prefs.custom)

  const onCenter = (center: Center): void => update({ center })
  const served = providers.find((p) => p.id === providerId)?.timeframes ?? null
  const hourly = served !== null && isServed('1h', served)

  return (
    <div className="sea">
      <div className="hb-head">
        <span className="hb-symbol" title={symbol}>
          {symbolLabel(providerId, symbol)}
        </span>
        {data && data.bars.length > 0 && (
          <span className="sea-from">
            {t('seaDailySince')} {formatTime(data.bars[0].time, false)}
          </span>
        )}
        <InfoDot
          text={[t('seaInfo1'), t('seaInfo2'), t('seaInfo3'), t('seaInfo4')]}
          align="right"
        />
      </div>
      <div className="hb-params">
        <label className="hb-group" title={t('seaYearsTip')}>
          {t('seaYears')}
          <select
            value={prefs.years}
            onChange={(e) =>
              update({ years: YEAR_PRESETS.find((p) => p === e.target.value) ?? 'all' })
            }
          >
            {YEAR_PRESETS.map((p) => (
              <option key={p} value={p}>
                {t(`sea_${p}`)}
              </option>
            ))}
          </select>
        </label>
        {prefs.years === 'custom' && (
          <input
            key={prefs.custom}
            className="hb-num sea-years"
            defaultValue={prefs.custom}
            placeholder="2014, 2018-2020"
            title={t('seaCustomTip')}
            onBlur={(e) => {
              if (e.target.value !== prefs.custom) update({ custom: e.target.value })
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        )}
      </div>
      {prefs.years === 'custom' && unread.length > 0 && (
        <div className="hb-error">
          {t(parseYears(prefs.custom) ? 'seaYearsUnread' : 'seaYearsNone').replace(
            '{x}',
            unread.join(', ')
          )}
        </div>
      )}
      {error && (
        <div className="hb-error">
          {error}{' '}
          <button className="pill" onClick={retry}>
            {t('seaRetry')}
          </button>
        </div>
      )}
      {!data || today === null ? (
        !error && <div className="hb-note">{t('seaLoading')}</div>
      ) : data.bars.length < 2 ? (
        <div className="hb-note">{t(history?.candles.length ? 'seaUnusable' : 'seaNoData')}</div>
      ) : !data.usable ? (
        <div className="hb-note">{t('seaUnusable')}</div>
      ) : (
        <>
          <MonthlyTable
            months={months}
            keep={keep}
            center={prefs.center}
            measure={prefs.measure}
            onCenter={onCenter}
            onMeasure={(measure) => update({ measure })}
          />
          <QuarterlyTable
            bars={data.bars}
            today={today}
            keep={keep}
            center={prefs.center}
            onCenter={onCenter}
          />
          <Insights months={months} keep={keep} center={prefs.center} onCenter={onCenter} />
          <Groups
            ticker={ticker}
            data={data}
            today={today}
            hourly={hourly}
            grouping={prefs.grouping}
            keep={keep}
            center={prefs.center}
            onGrouping={(grouping) => update({ grouping })}
            onCenter={onCenter}
          />
        </>
      )}
      <Compare
        chart={ticker}
        list={prefs.compare}
        providers={providers}
        thisMonth={new Date().getMonth()}
        years={prefs.years}
        custom={prefs.custom}
        center={prefs.center}
        onCenter={onCenter}
        onList={(compare) => update({ compare })}
        openSymbol={openSymbol}
      />
    </div>
  )
}

export default SeasonalityTab
