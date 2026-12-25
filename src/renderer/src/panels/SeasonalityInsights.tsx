import { useMemo } from 'react'
import { t } from '../i18n'
import { MONTHS, MONTHS_LONG, pct, toneOf } from '../lib/seasonality'
import {
  centerOf,
  columnStats,
  yearTable,
  type Center,
  type Period,
  type Stats
} from '../../../shared/seasonality'
import { columnDetail, useDetail } from './seasonalityDetail'
import { Bars, CenterChoice, Count, type Bar } from './SeasonalityParts'

// Seasonality insights: the months that stand out, the return and the win rate of each month

interface MonthStats {
  month: number
  s: Stats
}
const winOf = (s: Stats): number => s.up / s.n
const topBy = (list: MonthStats[], score: (s: Stats) => number): MonthStats =>
  list.reduce((a, b) => (score(b.s) > score(a.s) ? b : a))

function Insights({
  months,
  keep,
  center,
  onCenter
}: {
  months: Period[]
  keep: (year: number) => boolean
  center: Center
  onCenter: (c: Center) => void
}): React.JSX.Element | null {
  const { open, card } = useDetail()
  const rows = useMemo(() => yearTable(months, 12, keep), [months, keep])
  const list = useMemo<MonthStats[]>(
    () =>
      MONTHS.flatMap((_, month) => {
        const s = columnStats(rows, month, 'returns')
        return s ? [{ month, s }] : []
      }),
    [rows]
  )
  if (list.length === 0) return null

  const centerName = t(center === 'median' ? 'seaMedian' : 'seaAverage')
  const best = topBy(list, (s) => centerOf(s, center))
  const worst = topBy(list, (s) => -centerOf(s, center))
  const win = topBy(list, winOf)
  const wild = topBy(list, (s) => s.sd ?? -1)
  const tiles = [
    { id: 'best', label: t('seaBestMonth'), m: best, text: pct(centerOf(best.s, center)) },
    { id: 'worst', label: t('seaWorstMonth'), m: worst, text: pct(centerOf(worst.s, center)) },
    {
      id: 'win',
      label: t('seaTopWin'),
      m: win,
      text: `${Math.round(winOf(win.s) * 100)}% ${t('seaPositiveMonths')}`
    },
    ...(wild.s.sd === null
      ? []
      : [
          {
            id: 'wild',
            label: t('seaMostVolatile'),
            m: wild,
            text: `σ ${pct(wild.s.sd, false)}`,
            tip: t('seaMostVolatileTip')
          }
        ])
  ]
  const bars = (
    value: (s: Stats) => number,
    tone: (v: number) => Bar['tone'],
    text: (s: Stats) => string
  ): Bar[] =>
    list.map(({ month, s }) => ({
      key: month,
      label: MONTHS[month][0],
      value: value(s),
      tone: tone(value(s)),
      tip: `${MONTHS_LONG[month]}: ${text(s)} · n ${s.n}`,
      detail: columnDetail(MONTHS_LONG[month], rows, month) ?? undefined
    }))
  return (
    <section className="sea-sec">
      <div className="sea-title">
        <h4>{t('seaInsights')}</h4>
        <CenterChoice value={center} onChange={onCenter} />
      </div>
      <div className="sea-tiles">
        {tiles.map((x) => (
          <button
            key={x.id}
            className="sea-tile"
            title={'tip' in x ? x.tip : t('seaClickTip')}
            onClick={(e) => {
              const d = columnDetail(MONTHS_LONG[x.m.month], rows, x.m.month)
              if (d) open(e, d)
            }}
          >
            <span>{x.label}</span>
            <b>{MONTHS_LONG[x.m.month]}</b>
            <span>
              <span
                className={
                  x.id === 'best' || x.id === 'worst' ? toneOf(centerOf(x.m.s, center)) : ''
                }
              >
                {x.text}
              </span>{' '}
              <Count n={x.m.s.n} />
            </span>
          </button>
        ))}
      </div>
      <div className="sea-charts">
        <div>
          <h5>
            {centerName} {t('seaReturnByMonth')}
          </h5>
          <Bars
            bars={bars(
              (s) => centerOf(s, center),
              (v) => (v < 0 ? 'down' : 'up'),
              (s) => pct(centerOf(s, center))
            )}
            format={(v) => pct(v)}
            onOpen={open}
          />
        </div>
        <div>
          <h5 title={t('seaWinTip')}>{t('seaWinByMonth')}</h5>
          <Bars
            bars={bars(
              winOf,
              (v) => (v > 0.5 ? 'plain' : 'dim'),
              (s) => `${Math.round(winOf(s) * 100)}% (${s.up} ${t('seaOf')} ${s.n})`
            )}
            format={(v) => `${Math.round(v * 100)}%`}
            max={1}
            mark={0.5}
            onOpen={open}
          />
        </div>
      </div>
      {card}
    </section>
  )
}

export default Insights
