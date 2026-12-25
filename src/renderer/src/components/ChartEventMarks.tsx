import { Fragment } from 'react'
import { t } from '../i18n'
import type { useCalendarMarks } from '../lib/calendarMarks'
import {
  paymentsPerYear,
  surprise,
  surpriseClass,
  type EventMark,
  type useEventMarks
} from '../lib/chartEvents'
import { formatPercent, formatPrice, formatTime } from '../lib/format'
import type { ChartEvent } from '../../../shared/marketExtras'

const EV_BOTTOM = 19 // D / S / E sit on the volume bars, at the bottom of the price pane
const CAL_RAISE = 18 // the C marks go one row higher when D / S / E are shown

const LETTER = { dividend: 'D', split: 'S', earnings: 'E' } as const
const TITLE = { dividend: 'evDividend', split: 'evSplit', earnings: 'evEarnings' } as const
const eps = (v: number | undefined, none: string): string => (v === undefined ? none : v.toFixed(2))

// What the picked mark was: amount and yield of a dividend, ratio of a split, EPS of a result
function eventRows(pick: EventMark, events: ChartEvent[]): [string, string, string?][] {
  const { ev, bar } = pick
  if (ev.kind === 'split') return [[t('evRatio'), ev.ratio ?? '—']]
  if (ev.kind === 'dividend') {
    if (ev.amount === undefined) return [[t('evAmount'), '—']]
    const pct = bar.close > 0 ? (ev.amount / bar.close) * 100 : null
    return [
      [t('evAmount'), formatPrice(ev.amount)],
      ...(pct === null
        ? []
        : ([
            [t('evYield'), formatPercent(pct)],
            [t('evAnnualized'), formatPercent(pct * paymentsPerYear(events, ev))]
          ] as [string, string][]))
    ]
  }
  const s = surprise(ev)
  return [
    [t('evEpsEst'), eps(ev.epsEstimate, '—')],
    [t('evEpsReported'), eps(ev.epsActual, t('evNotYet'))],
    ...(s === null
      ? []
      : ([[t('evSurprise'), formatPercent(s), surpriseClass(ev)]] as [string, string, string][]))
  ]
}

interface Props {
  events: ChartEvent[]
  marks: ReturnType<typeof useEventMarks>
  calendar: ReturnType<typeof useCalendarMarks>
  bottom: number // of the price pane
  right: number // width of the price axis
}

// Dividends (D), splits (S), results (E) and economic releases (C) in lines above the volume; a click opens what it was
function ChartEventMarks({ events, marks, calendar, bottom, right }: Props): React.JSX.Element {
  const { eventMarks, eventPick, setEventPick } = marks
  const { calMarks, calPick, setCalPick } = calendar
  const calBottom = EV_BOTTOM + (eventMarks.length > 0 ? CAL_RAISE : 0)
  return (
    <>
      {eventMarks.length > 0 && (
        <div className="ev-strip" data-settings="events" style={{ top: bottom - EV_BOTTOM, right }}>
          {eventMarks.map((m) => (
            <button
              key={`${m.ev.kind}${m.ev.time}`}
              className={
                `ev-mark ev-${m.ev.kind}` +
                (m.ev.kind === 'earnings' ? ` ${surpriseClass(m.ev)}` : '') +
                (eventPick?.ev === m.ev ? ' on' : '')
              }
              style={{ left: m.x }}
              title={m.ev.text}
              onClick={() => setEventPick(eventPick?.ev === m.ev ? null : m)}
            >
              {LETTER[m.ev.kind]}
            </button>
          ))}
        </div>
      )}
      {calMarks.length > 0 && (
        <div className="ev-strip" data-settings="events" style={{ top: bottom - calBottom, right }}>
          {calMarks.map((m) => (
            <button
              key={m.key}
              className={`cal-mark cal-${m.impact}` + (calPick?.key === m.key ? ' on' : '')}
              style={{ left: m.x }}
              title={t('calMarkTip').replace('{n}', String(m.events.length))}
              onClick={() => setCalPick(calPick?.key === m.key ? null : m)}
            >
              C
            </button>
          ))}
        </div>
      )}
      {calPick && (
        <div
          className="ev-pop cal-pop"
          style={{ left: Math.max(4, calPick.x - 120), top: bottom - calBottom - 6 }}
        >
          <div className="ev-pop-head">
            <b>{t('calMarkTitle')}</b>
            <button className="icon-btn" onClick={() => setCalPick(null)}>
              ×
            </button>
          </div>
          <div className="cal-pop-list">
            {calPick.events.map((e) => (
              <div key={e.id} className="cal-pop-row">
                <span className={'cal-dot cal-' + e.impact} />
                <span className="cal-pop-time">{formatTime(Math.floor(e.time / 1000), true)}</span>
                <b className="cal-pop-cur">{e.country}</b>
                <span className="cal-pop-title">{e.title}</span>
                {(e.actual || e.forecast || e.previous) && (
                  <span className="cal-pop-vals">
                    {e.actual ? `${t('calActual')} ${e.actual}  ` : ''}
                    {e.forecast ? `${t('calForecast')} ${e.forecast}  ` : ''}
                    {e.previous ? `${t('calPrevious')} ${e.previous}` : ''}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {eventPick && (
        <div
          className="ev-pop"
          style={{ left: Math.max(4, eventPick.x - 70), top: bottom - EV_BOTTOM - 6 }}
        >
          <div className="ev-pop-head">
            <b>{t(TITLE[eventPick.ev.kind])}</b>
            <span>{formatTime(eventPick.ev.time, false)}</span>
            <button className="icon-btn" onClick={() => setEventPick(null)}>
              ×
            </button>
          </div>
          <div className="ev-pop-grid">
            {eventRows(eventPick, events).map(([label, value, className]) => (
              <Fragment key={label}>
                <span>{label}</span>
                <b className={className}>{value}</b>
              </Fragment>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

export default ChartEventMarks
