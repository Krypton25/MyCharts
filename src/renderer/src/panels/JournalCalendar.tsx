import { useState } from 'react'
import { t } from '../i18n'
import { dayKey } from '../../../shared/checkin'
import type { DayResult } from '../../../shared/tradeResult'
import { dateOf, dayTitle } from '../lib/useCheckins'
import { formatMonth, num } from '../lib/format'

const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] // weeks start on Monday, like the Calendar panel

// Days of the month of `first`, with empty cells before the 1st
function monthCells(first: Date): (string | null)[] {
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return [
    ...Array.from({ length: (first.getDay() + 6) % 7 }, () => null),
    ...Array.from({ length: count }, (_, i) =>
      dayKey(new Date(first.getFullYear(), first.getMonth(), i + 1).getTime())
    )
  ]
}

const UNIT_TEXT = { r: 'jcAvgR', pct: 'jcAvgPct', money: 'jcAvgMoney' } as const

// "Average result +1.20 R (2 trades closed)"; the trades without a result are told, they are not in the average
function resultText(d: DayResult): string {
  const value = `${d.mean > 0 ? '+' : ''}${num(d.mean)}`
  const trades =
    d.counted < d.closed
      ? t('jcTradesOf').replace('{n}', String(d.counted)).replace('{total}', String(d.closed))
      : t(d.closed === 1 ? 'jcTrade1' : 'jcTrades').replace('{n}', String(d.closed))
  return `${t(UNIT_TEXT[d.unit]).replace('{v}', value)} (${trades})`
}

export interface JournalDay {
  entries: number
  result: DayResult | null
}

// Month of the Journal, a date filter for the list below: a day takes the colour of the average result of the trades
// closed that day, a dot tells it has entries.
function JournalCalendar({
  days,
  today,
  day,
  onPick
}: {
  days: ReadonlyMap<string, JournalDay>
  today: string
  day: string | null
  onPick: (day: string | null) => void
}): React.JSX.Element {
  const [first, setFirst] = useState(() => {
    const d = dateOf(day ?? today)
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const shift = (n: number): void =>
    setFirst(new Date(first.getFullYear(), first.getMonth() + n, 1))
  const describe = (k: string): string => {
    const d = days.get(k)
    const n = d?.entries ?? 0
    return [
      n === 0 ? t('jcDayEmpty') : t(n === 1 ? 'jcEntry1' : 'jcEntries').replace('{n}', String(n)),
      ...(d?.result ? [resultText(d.result)] : n > 0 ? [t('jcNoResult')] : [])
    ].join(' · ')
  }
  return (
    <div className="j-form j-cal">
      <div className="cal-mini-head">
        <button type="button" onClick={() => shift(-1)} aria-label={t('calPrevMonth')}>
          ‹
        </button>
        <span>{formatMonth(new Date(first.getFullYear(), first.getMonth(), 15).getTime())}</span>
        <button type="button" onClick={() => shift(1)} aria-label={t('calNextMonth')}>
          ›
        </button>
      </div>
      <div className="j-cal-grid">
        {DOW.map((d, i) => (
          <span key={i} className="cal-mini-dow">
            {d}
          </span>
        ))}
        {monthCells(first).map((k, i) => {
          if (k === null) return <span key={`e${i}`} />
          const tone = days.get(k)?.result?.tone
          return (
            <button
              key={k}
              type="button"
              className={
                'j-cal-day' +
                (tone ? ' ' + tone : '') +
                (k === today ? ' today' : '') +
                (k === day ? ' sel' : '')
              }
              title={`${dayTitle(k)} · ${describe(k)}`}
              disabled={k > today}
              onClick={() => onPick(k === day ? null : k)}
            >
              {Number(k.slice(8))}
              {days.has(k) && <i className="j-cal-mark" />}
            </button>
          )
        })}
      </div>
      <div className="wl-hint small">{day !== null ? describe(day) : t('jcCalendarTip')}</div>
    </div>
  )
}

export default JournalCalendar
