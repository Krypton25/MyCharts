import { useMemo } from 'react'
import { t, type TextKey } from '../i18n'
import Tile from '../components/Tile'
import { money, reportDay } from '../lib/format'
import { usePref } from '../lib/usePref'
import type { StrategyReport } from '../../../shared/strategy'
import {
  durationStats,
  exitStats,
  feeStats,
  sideStats,
  type ExitGroup,
  type TradeGroup
} from '../../../shared/strategyStats'

const EXIT_LABEL = {
  signal: 'stratBySignal',
  reverse: 'stratByReverse',
  margin: 'stratByMargin',
  unknown: 'stratByUnknown',
  others: 'stratByOthers',
  open: 'stratByOpen'
} as const satisfies Record<Exclude<ExitGroup['kind'], 'named'>, TextKey>

const exitLabel = (g: ExitGroup): string =>
  g.kind === 'named' ? (g.id ?? '') : t(EXIT_LABEL[g.kind])

const UNITS: [string, number][] = [
  ['d', 86400],
  ['h', 3600],
  ['min', 60]
]

// Two largest units at most: 3 d 4 h, 45 min; years from two on
function formatDuration(sec: number | null): string {
  if (sec === null) return '—'
  if (sec < 60) return t('stratSameBar')
  if (sec >= 2 * 365 * 86400) return `${(sec / (365.25 * 86400)).toFixed(1)} y`
  const at = UNITS.findIndex(([, size]) => sec >= size)
  const [unit, size] = UNITS[at]
  const next = UNITS[at + 1]
  const rest = next ? Math.floor((sec % size) / next[1]) : 0
  return `${Math.floor(sec / size)} ${unit}` + (rest > 0 ? ` ${rest} ${next[0]}` : '')
}

// 3.2 a day, or how many days for one below that
function formatPerDay(v: number | null): string {
  if (v === null) return '—'
  if (v === 0) return '0'
  return v >= 1
    ? v.toFixed(1)
    : `${v.toPrecision(2)} (${t('stratEvery').replace('{n}', (1 / v).toFixed(1))})`
}

interface SplitRow extends TradeGroup {
  key: string
  label: string
}

// A split of the trades: a heading, then one line per group
function Split({
  title,
  tip,
  rows
}: {
  title: string
  tip: string
  rows: SplitRow[]
}): React.JSX.Element {
  return (
    <tbody>
      <tr>
        <th title={tip}>{title}</th>
        <th className="num">{t('stratSplitTrades')}</th>
        <th className="num">{t('stratWinRate')}</th>
        <th className="num">{t('stratProfit')}</th>
      </tr>
      {rows.map((r) => (
        <tr key={r.key}>
          <td className="strat-split-name" title={r.label}>
            {r.label}
          </td>
          <td className="num">{r.trades}</td>
          <td className="num">{r.winRate === null ? '—' : `${r.winRate.toFixed(1)}%`}</td>
          <td className={'num' + (r.trades === 0 ? '' : r.profit >= 0 ? ' up' : ' down')}>
            {r.trades === 0 ? '—' : money(r.profit)}
          </td>
        </tr>
      ))}
    </tbody>
  )
}

// Second level of the backtest report, folded by default: how long the trades last, the worst moment,
// and the result by side and by exit
function StrategyDetails({
  report,
  onShowTime
}: {
  report: StrategyReport
  onShowTime: (time: number) => void // moves the chart to that date
}): React.JSX.Element {
  const [open, setOpen] = usePref<boolean>('strategyDetails', false)
  const time = useMemo(() => durationStats(report), [report])
  const fees = useMemo(() => feeStats(report), [report])
  const sides = useMemo(() => sideStats(report.trades), [report])
  const exits = useMemo(() => exitStats(report), [report])
  const day = reportDay(report)
  const worst = report.worst ?? null

  return (
    <div className="strat-details">
      <button
        type="button"
        className="strat-details-head"
        title={t('stratDetailsTip')}
        aria-expanded={open === true}
        onClick={() => setOpen(!open)}
      >
        {open ? '▾' : '▸'} {t('stratDetails')}
      </button>
      {open && (
        <>
          <div className="oc-grid">
            <Tile
              label={t('stratMedian')}
              tip={t('stratMedianTip')}
              value={formatDuration(time.median)}
            />
            <Tile label={t('stratLongest')} tip={t('stratLongestTip')}>
              <b>
                {formatDuration(time.longest)}
                {time.longestOpen && ` (${t('stratOpen')})`}
              </b>
            </Tile>
            <Tile
              label={t('stratPerDay')}
              tip={t('stratPerDayTip')}
              value={formatPerDay(time.perDay)}
            />
            <Tile label={t('stratWorst')} tip={t('stratWorstTip')}>
              <b className={worst ? 'down' : ''}>{worst ? `-${worst.pct.toFixed(2)}%` : '—'}</b>
              {worst && (
                <button
                  type="button"
                  className="link-btn strat-worst-date"
                  title={t('stratWorstGoTip')
                    .replace('{side}', worst.dir)
                    .replace('{date}', day(worst.entryTime * 1000))}
                  onClick={() => onShowTime(worst.time)}
                >
                  {day(worst.time * 1000)}
                </button>
              )}
            </Tile>
            <Tile label={t('stratFees')} tip={t('stratFeesTip')}>
              <b>{report.trades.length === 0 ? '—' : money(fees.total)}</b>
              {fees.share !== null && (
                <span className="oc-label">
                  {t('stratFeesShare').replace('{p}', fees.share.toFixed(1))}
                </span>
              )}
            </Tile>
          </div>
          {report.trades.length > 0 && (
            <table className="strat-splits">
              <Split
                title={t('stratBySide')}
                tip={t('stratBySideTip')}
                rows={(['long', 'short'] as const).map((side) => ({
                  ...sides[side],
                  key: side,
                  label: t(side === 'long' ? 'stratLong' : 'stratShort')
                }))}
              />
              <Split
                title={t('stratByExit')}
                tip={t('stratByExitTip')}
                rows={exits.map((g) => ({
                  ...g,
                  key: `${g.kind}|${g.id ?? ''}`,
                  label: exitLabel(g)
                }))}
              />
            </table>
          )}
        </>
      )}
    </div>
  )
}

export default StrategyDetails
