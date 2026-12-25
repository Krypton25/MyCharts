import { useCallback, useState } from 'react'
import { t } from '../i18n'
import type { CentralBankId, RateMeeting, RateOutcome, RateWatch } from '../../../shared/rateWatch'
import { formatter } from '../lib/localeSettings'
import { useKept } from '../lib/useKept'
import { useVisibleInterval } from '../lib/visibility'
import InfoDot from './InfoDot'
import OverviewCard from './OverviewCard'

const pct = (v: number): string => v.toFixed(2)

const rateText = (low: number, high: number): string =>
  low === high ? `${pct(low)}%` : `${pct(low)}–${pct(high)}%`

// The rate after a move, or the move itself when the current rate is unknown
function outcomeLabel(o: RateOutcome, current: RateWatch['current']): string {
  const mark = o.beyond ? (o.move > 0 ? '≥ ' : '≤ ') : ''
  if (!current) return o.move === 0 ? t('cbHold') : `${mark}${o.move > 0 ? '+' : ''}${o.move} bp`
  const d = o.move / 100
  return mark + rateText(current.low + d, current.high + d)
}
function moveLabel(o: RateOutcome): string {
  if (o.move === 0) return t('cbHold')
  const what = t(o.move > 0 ? 'cbHike' : 'cbCut')
  return o.beyond ? `${what} > 25 bp` : `${what} 25 bp`
}
const likeliest = (odds: RateOutcome[]): RateOutcome =>
  odds.reduce((a, b) => (b.prob > a.prob ? b : a))
const SHOWN_FROM = 0.005 // a smaller probability is noise

const signed = (v: number): string => `${v > 0 ? '+' : ''}${pct(v)}`
const MOVE = 0.25 // one usual move of a central bank, in points
const SCALE = 1.5 // points for a full bar

// "+0.40 · 1.6 moves": the change against today, and what it is worth in usual moves
function changeText(change: number): string {
  const moves = Math.abs(change) / MOVE
  if (moves < 0.3) return t('cbHold')
  return `${signed(change)} · ${t(change > 0 ? 'cbHikes' : 'cbCuts').replace('{n}', moves.toFixed(1))}`
}

// "in 2d 04h 15m", "in 04h 15m"; past: "now"
function countdown(ms: number): string {
  if (ms <= 0) return t('cbNow')
  const m = Math.floor(ms / 60_000)
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  const mm = String(m % 60).padStart(2, '0')
  const hh = String(h).padStart(2, '0')
  return d > 0 ? `${d}d ${hh}h ${mm}m` : `${hh}h ${mm}m`
}

const when = (ms: number): string =>
  formatter({
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short'
  }).format(ms)
const day = (ms: number, timeZone?: string): string =>
  formatter({ month: 'short', day: 'numeric', ...(timeZone && { timeZone }) }).format(ms)

// Full-width tile at the top of a Market overview tab: one central bank's rate, its next decision with the odds of each move, and the rate a curve expects later
function CentralBankTile({ bank }: { bank: CentralBankId }): React.JSX.Element {
  const state = useKept(`bank|${bank}`, () => window.api.rateWatch(bank), 5 * 60_000)
  const watch = state.data?.watch
  const [now, setNow] = useState(Date.now())
  useVisibleInterval(
    useCallback(() => setNow(Date.now()), []),
    20_000
  )

  const meetings = (watch?.meetings ?? []).filter((m) => m.time > now - 3600_000)
  const next = meetings[0]
  const steps = watch?.path?.steps ?? []
  const dateOf = (m: RateMeeting): string => (m.dayOnly ? day(m.time) : when(m.time))

  return (
    <OverviewCard
      title={watch?.name ?? '…'}
      right={
        <span className="cb-rate" title={watch?.asOf ? `${t('cbAsOf')} ${watch.asOf}` : undefined}>
          {watch?.current ? rateText(watch.current.low, watch.current.high) : '—'}
        </span>
      }
      sub={
        watch && (
          <>
            <span>{watch.rateName}</span>
            {next && (
              <span className="cb-next">
                {t('cbNext')} {dateOf(next)} · <b>{countdown(next.time - now)}</b>
              </span>
            )}
          </>
        )
      }
      state={state}
      source={watch?.source ?? ''}
    >
      {next?.odds && (
        <div className="cb-odds">
          <div className="wl-hint small">
            {t('cbOdds')} <InfoDot text={t('cbOddsInfo')} />
          </div>
          {next.odds
            .filter((o) => o.prob >= SHOWN_FROM)
            .map((o) => (
              <div
                key={o.move}
                className={'cb-row' + (o === likeliest(next.odds ?? []) ? ' top' : '')}
                title={moveLabel(o)}
              >
                <span className="cb-out">{outcomeLabel(o, watch?.current ?? null)}</span>
                <span className="cb-bar">
                  <i
                    className={o.move > 0 ? 'up' : o.move < 0 ? 'down' : ''}
                    style={{ width: `${Math.max(1, o.prob * 100)}%` }}
                  />
                </span>
                <span className="cb-pct">
                  {moveLabel(o)} · {(o.prob * 100).toFixed(1)}%
                </span>
              </div>
            ))}
        </div>
      )}
      {watch && steps.length === 0 && <div className="wl-hint small">{t('cbNoPath')}</div>}
      {steps.length > 0 && (
        <div className="cb-odds">
          <div className="wl-hint small">
            {t('cbPath').replace('{d}', day((watch?.path?.asOf ?? 0) * 1000, 'UTC'))}{' '}
            <InfoDot text={[t('cbPathInfo'), t('cbPathInfo2')]} />
          </div>
          {steps.map((s) => (
            <div key={s.to} className="cb-row">
              <span className="cb-out">
                {t(s.from === 0 ? 'cbWithin' : 'cbMonths')
                  .replace('{a}', String(s.from))
                  .replace('{b}', String(s.to))}
              </span>
              <span className="cb-bar">
                <i
                  className={s.change > 0 ? 'up' : 'down'}
                  style={{ width: `${Math.min(100, (Math.abs(s.change) / SCALE) * 100)}%` }}
                />
              </span>
              <span className="cb-pct">{changeText(s.change)}</span>
            </div>
          ))}
        </div>
      )}
      {meetings.length > 1 && (
        <div className="cb-later">
          <span>{t('cbThen')}</span>
          {meetings.slice(1).map((m) => (
            <span key={m.time} title={dateOf(m)}>
              {day(m.time)}
              {m.odds &&
                `: ${moveLabel(likeliest(m.odds))} ${(likeliest(m.odds).prob * 100).toFixed(0)}%`}
            </span>
          ))}
        </div>
      )}
    </OverviewCard>
  )
}

export default CentralBankTile
