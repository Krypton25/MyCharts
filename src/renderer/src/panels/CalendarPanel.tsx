import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import RefreshButton from '../components/RefreshButton'
import { formatClock, formatDay, formatHour, formatMonth } from '../lib/format'
import { formatter, fromZoneWall, zoneDay } from '../lib/localeSettings'
import { rowKeys } from '../lib/rowKeys'
import { usePref } from '../lib/usePref'
import { useVisibleInterval } from '../lib/visibility'
import { useWatchlists } from '../lib/watchlistStore'
import { t } from '../i18n'
import {
  CALENDAR_MONTHS,
  CALENDAR_REFRESH_MS,
  MAX_EARNINGS_SYMBOLS,
  earningsSymbolsOf,
  loadEarningsDates
} from '../lib/calendarData'
import type { EarningsEvent, EconomicEvent, EventImpact } from '../../../shared/calendar'
import type { PanelProps } from './registry'
import { EDITION } from '../../../shared/edition'
import { errorText } from '../../../shared/values'

// What the list shows: economic events, earnings dates, or both mixed day by day
type Kind = 'economic' | 'earnings'

const IMPACTS: { id: EventImpact; label: 'calHigh' | 'calMedium' | 'calLow' }[] = [
  { id: 'high', label: 'calHigh' },
  { id: 'medium', label: 'calMedium' },
  { id: 'low', label: 'calLow' }
]
const REFRESH_MS = 30 * 60_000
// heading of a day: Wednesday, Dec 23 (a date, read in UTC)
const dayLabel = (day: string): string =>
  formatter({ weekday: 'long', day: 'numeric', month: 'short' }, true).format(utc(day))

// An instant is in the day of the zone chosen in the settings; a time at midnight UTC is a date (some earnings)
const DAY_MS = 86_400_000
const dayOf = (ms: number): string =>
  ms % DAY_MS === 0 ? new Date(ms).toISOString().slice(0, 10) : zoneDay(ms)

type Span = 'week' | 'month' | 'quarter'
const SPANS: Span[] = ['week', 'month', 'quarter']
const MONTH_MS = 30.5 * 86_400_000
const SPAN_LABEL = { week: 'calSpanWeek', month: 'calSpanMonth', quarter: 'calSpan3m' } as const

interface Filters {
  kinds: Kind[] // never empty
  impacts: EventImpact[]
  countries: string[] // empty = all (economic events only)
  span: Span
}
const DEFAULT_FILTERS: Filters = {
  kinds: ['economic'],
  impacts: ['high', 'medium'],
  countries: [],
  span: 'week'
}

// Days are "YYYY-MM-DD": counted in UTC, where every day has 24 hours
const utc = (day: string): Date => new Date(`${day}T00:00:00Z`)
const addDays = (day: string, n: number): string =>
  new Date(utc(day).getTime() + n * DAY_MS).toISOString().slice(0, 10)
const monthStart = (day: string, months = 0): string =>
  new Date(Date.UTC(utc(day).getUTCFullYear(), utc(day).getUTCMonth() + months, 1))
    .toISOString()
    .slice(0, 10)
const monday = (day: string): string => addDays(day, -((utc(day).getUTCDay() + 6) % 7))
// Period of `span` holding a day: its first day, and the one after its last (weeks start on Monday)
const periodOf = (span: Span, day: string): [string, string] =>
  span === 'week'
    ? [monday(day), addDays(monday(day), 7)]
    : [monthStart(day), monthStart(day, span === 'month' ? 1 : 3)]
const startOf = (day: string): number => (fromZoneWall(`${day}T00:00`) ?? 0) * 1000

// Month grid on the right of the filters: hovering a day lights the period it would pick, a click picks it
function MiniCalendar({
  span,
  range,
  today,
  onPick
}: {
  span: Span
  range: [string, string]
  today: string
  onPick: (day: string) => void
}): React.JSX.Element {
  const [month, setMonth] = useState(() => monthStart(range[0]))
  const [hover, setHover] = useState<[string, string] | null>(null)
  const inMonth = (day: string): boolean => day.slice(0, 7) === month.slice(0, 7)
  const days = Array.from({ length: 42 }, (_, i) => addDays(monday(month), i))
  const weeks = Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7)).filter((wk) =>
    wk.some(inMonth)
  )
  const shift = (n: number): void => setMonth(monthStart(month, n))
  const inside = (r: [string, string] | null, day: string): boolean =>
    r !== null && day >= r[0] && day < r[1]
  return (
    <div className="cal-mini" onMouseLeave={() => setHover(null)}>
      <div className="cal-mini-head">
        <button type="button" onClick={() => shift(-1)} aria-label={t('calPrevMonth')}>
          ‹
        </button>
        <span>{formatMonth(utc(month).getTime() + 14 * DAY_MS, 'short')}</span>
        <button type="button" onClick={() => shift(1)} aria-label={t('calNextMonth')}>
          ›
        </button>
      </div>
      <div className="cal-mini-grid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className="cal-mini-dow">
            {d}
          </span>
        ))}
        {weeks.flat().map((day) => (
          <button
            key={day}
            type="button"
            className={
              'cal-mini-day' +
              (inMonth(day) ? '' : ' other') +
              (inside(range, day) ? ' sel' : '') +
              (inside(hover, day) ? ' hover' : '') +
              (day === today ? ' today' : '')
            }
            onMouseEnter={() => setHover(periodOf(span, day))}
            onClick={() => onPick(day)}
          >
            {Number(day.slice(8))}
          </button>
        ))}
      </div>
    </div>
  )
}

function sanitizeFilters(raw: unknown): Filters {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_FILTERS
  const r = raw as Record<string, unknown>
  const impacts = Array.isArray(r.impacts)
    ? (r.impacts.filter((x) => x === 'high' || x === 'medium' || x === 'low') as EventImpact[])
    : DEFAULT_FILTERS.impacts
  const countries = Array.isArray(r.countries)
    ? r.countries.filter((x): x is string => typeof x === 'string' && x.length <= 12).slice(0, 30)
    : []
  const kinds = Array.isArray(r.kinds)
    ? (r.kinds.filter((x) => x === 'economic' || x === 'earnings') as Kind[])
    : r.tab === 'earnings' // before v3.95: one tab at a time, a period per tab
      ? (['earnings'] as Kind[])
      : DEFAULT_FILTERS.kinds
  const oldSpan = r.tab === 'earnings' ? r.earnSpan : r.econSpan
  const span = [r.span, oldSpan].find((v): v is Span => SPANS.includes(v as Span))
  return {
    kinds: kinds.length > 0 ? [...new Set(kinds)] : DEFAULT_FILTERS.kinds,
    impacts,
    countries,
    span: span ?? DEFAULT_FILTERS.span
  }
}

function CalendarPanel({ providerId, symbol, openSymbol }: PanelProps): React.JSX.Element {
  const [savedFilters, setFilters, loadedPrefs] = usePref<unknown>('calendarFilters', null)
  const filters = useMemo(() => sanitizeFilters(savedFilters), [savedFilters])
  const [watchlists] = useWatchlists()
  const symbols = useMemo(() => earningsSymbolsOf(watchlists), [watchlists]) // earnings are looked up for them
  const [events, setEvents] = useState<EconomicEvent[]>([])
  const [econMonths, setEconMonths] = useState(CALENDAR_MONTHS) // months ahead asked of the sources
  const [econState, setEconState] = useState<{
    loading: boolean
    error: string | null
    at: number | null
    stale: boolean
  }>({
    loading: false,
    error: null,
    at: null,
    stale: false
  })
  const [earnings, setEarnings] = useState<EarningsEvent[]>([])
  const [earnState, setEarnState] = useState<{
    loading: boolean
    error: string | null
    asked: number
  }>({ loading: false, error: null, asked: 0 })
  const [picked, setPicked] = useState<string | null>(null) // a day of the period shown (null: today)
  const [showOlder, setShowOlder] = useState(false)

  const update = (patch: Partial<Filters>): void => setFilters({ ...filters, ...patch })

  // Both loads show the stored copy at once, then what the sources answer; a newer load makes an older one silent
  const econRun = useRef(0)
  const earnRun = useRef(0)
  const econShown = useRef(0) // months ahead already on screen: read again without a word
  const loadEconomic = useCallback(async (): Promise<void> => {
    const run = ++econRun.current
    setEconState((s) => ({ ...s, loading: true, error: null }))
    try {
      const kept = await window.api.calendar.economic(econMonths, true)
      if (run !== econRun.current) return
      if (kept.ok) {
        setEvents(kept.events)
        setEconState({ loading: true, error: null, at: kept.fetchedAt, stale: false })
      }
      const res = await window.api.calendar.economic(econMonths)
      if (run !== econRun.current) return
      if (res.ok) {
        econShown.current = econMonths
        setEvents(res.events)
        setEconState({ loading: false, error: null, at: res.fetchedAt, stale: res.stale })
      } else setEconState((s) => ({ ...s, loading: false, error: res.error }))
    } catch (e) {
      if (run !== econRun.current) return
      setEconState((s) => ({
        ...s,
        loading: false,
        error: errorText(e)
      }))
    }
  }, [econMonths])

  // The values released since, without the loading state
  const refreshEconomic = useCallback(async (): Promise<void> => {
    if (econShown.current !== econMonths) return loadEconomic()
    const run = ++econRun.current
    const res = await window.api.calendar.economic(econMonths).catch(() => null)
    if (run !== econRun.current || !res?.ok) return
    setEvents(res.events)
    setEconState({ loading: false, error: null, at: res.fetchedAt, stale: res.stale })
  }, [econMonths, loadEconomic])

  const earningsSymbols = useMemo(() => {
    const list = [...symbols]
    if (EDITION.companySources.includes(providerId) && !list.includes(symbol)) list.unshift(symbol)
    return list
  }, [symbols, providerId, symbol])

  const loadEarnings = useCallback(async (): Promise<void> => {
    const run = ++earnRun.current
    const stopped = (): boolean => run !== earnRun.current
    if (earningsSymbols.length === 0) {
      setEarnings([])
      return setEarnState({ loading: false, error: null, asked: 0 })
    }
    const asked = Math.min(MAX_EARNINGS_SYMBOLS, earningsSymbols.length)
    setEarnState({ loading: true, error: null, asked })
    try {
      const kept = await window.api.calendar.earnings(earningsSymbols, true)
      if (stopped()) return
      if (kept.ok) setEarnings(kept.events)
      const res = await loadEarningsDates(
        earningsSymbols,
        (part, found) => {
          if (stopped()) return
          setEarnings((cur) => [...cur.filter((e) => !part.includes(e.symbol)), ...found])
        },
        stopped
      )
      if (stopped()) return
      setEarnState({ loading: false, error: res.ok ? null : res.error, asked })
    } catch (e) {
      if (!stopped()) setEarnState({ loading: false, error: errorText(e), asked })
    }
  }, [earningsSymbols])

  const econOn = filters.kinds.includes('economic')
  const earnOn = filters.kinds.includes('earnings')
  // Read again while the panel stays open: the figures published since ("actual"), and another day
  useVisibleInterval(
    useCallback(
      () => void (loadedPrefs && econOn && refreshEconomic()),
      [loadedPrefs, econOn, refreshEconomic]
    ),
    CALENDAR_REFRESH_MS
  )
  useVisibleInterval(
    useCallback(
      () => void (loadedPrefs && earnOn && loadEarnings()),
      [loadedPrefs, earnOn, loadEarnings]
    ),
    REFRESH_MS
  )

  const countries = useMemo(
    () => [...new Set(events.map((e) => e.country).filter((c) => c && c !== 'All'))].sort(),
    [events]
  )

  const span = filters.span
  const now = Date.now()
  const today = zoneDay(now)
  const range = periodOf(span, picked ?? today)
  const [from, to] = range.map(startOf)
  // A period past what is loaded (3 months ahead at first): ask for more, up to a year
  const needMonths = Math.min(12, Math.ceil((to - now) / MONTH_MS))
  useEffect(() => {
    if (econOn && needMonths > econMonths) setEconMonths(needMonths)
  }, [econOn, needMonths, econMonths])
  const shown = useMemo(
    () =>
      events.filter(
        (e) =>
          e.time >= from &&
          e.time < to &&
          (e.impact === 'holiday' || filters.impacts.includes(e.impact)) &&
          (filters.countries.length === 0 ||
            e.country === 'All' ||
            filters.countries.includes(e.country))
      ),
    [events, filters, from, to]
  )

  const toggle = <T,>(list: T[], v: T): T[] =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v]

  const upcomingEarnings = useMemo(
    () => earnings.filter((e) => dayOf(e.time) >= range[0] && dayOf(e.time) < range[1]),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the two days are all a period is
    [earnings, range[0], range[1]]
  )
  // Both kinds in one list, by time (an earnings date has no hour: it sorts first in its day)
  const rows = useMemo(
    () =>
      [
        ...(econOn ? shown.map((e) => ({ kind: 'economic' as const, time: e.time, e })) : []),
        ...(earnOn
          ? upcomingEarnings.map((e) => ({ kind: 'earnings' as const, time: e.time, e }))
          : [])
      ].sort((a, b) => a.time - b.time),
    [econOn, earnOn, shown, upcomingEarnings]
  )
  // a kind can be added or removed, the last one stays
  const toggleKind = (k: Kind): void => {
    const next = toggle(filters.kinds, k)
    if (next.length > 0) update({ kinds: next })
  }
  const loading = !loadedPrefs || (econOn && econState.loading) || (earnOn && earnState.loading)

  // Events more than a day old fold into a section of their own, closed by default
  const older = rows.filter((r) => r.time < now - 86_400_000)
  const recent = rows.filter((r) => r.time >= now - 86_400_000)
  const rowList = (list: typeof rows): React.JSX.Element[] =>
    list.map((r, i) => (
      <div key={r.kind === 'economic' ? r.e.id : `earn|${r.e.symbol}`}>
        {(i === 0 || dayOf(list[i - 1].time) !== dayOf(r.time)) && (
          <div className={'cal-day' + (dayOf(r.time) === today ? ' today' : '')}>
            {dayLabel(dayOf(r.time))}
          </div>
        )}
        {r.kind === 'economic' ? (
          <div className={'cal-row' + (r.e.time < now ? ' past' : '')}>
            <span className={'cal-dot ' + r.e.impact} title={r.e.impact} />
            <span className="cal-time">{formatHour(r.e.time)}</span>
            <span className="cal-country">{r.e.country}</span>
            <span className="cal-title">{r.e.title}</span>
            {(r.e.forecast || r.e.previous || r.e.actual) && (
              <span className="cal-nums">
                {r.e.actual && (
                  <span className="strong">
                    {t('calActual')} {r.e.actual}
                  </span>
                )}
                {r.e.forecast && (
                  <span>
                    {t('calForecast')} {r.e.forecast}
                  </span>
                )}
                {r.e.previous && (
                  <span>
                    {t('calPrevious')} {r.e.previous}
                  </span>
                )}
              </span>
            )}
          </div>
        ) : (
          <div
            className="cal-row clickable"
            {...rowKeys(() => openSymbol(EDITION.companySources[0], r.e.symbol))}
            onClick={() => openSymbol(EDITION.companySources[0], r.e.symbol)}
          >
            {econOn && (
              <>
                <span className="cal-dot earn" />
                <span className="cal-time" />
                <span className="cal-country earn">{t('calEarnTag')}</span>
              </>
            )}
            <span className="cal-title strong">{r.e.symbol}</span>
            <span className="cal-nums">
              {r.e.epsEstimate !== null && <span>EPS {r.e.epsEstimate.toFixed(2)}</span>}
              {r.e.expected && <span title={t('calExpectedTip')}>{t('calExpected')}</span>}
            </span>
          </div>
        )}
      </div>
    ))

  return (
    <div className="cal">
      <div className="wl-toolbar">
        <span className="oc-label">{t('calShow')}</span>
        <button
          className={'pill' + (econOn ? ' on' : '')}
          title={t('calEconomicTip')}
          onClick={() => toggleKind('economic')}
        >
          {t('calEconomic')}
        </button>
        <button
          className={'pill' + (earnOn ? ' on' : '')}
          title={t('calEarningsHint')}
          onClick={() => toggleKind('earnings')}
        >
          {t('calEarnings')}
        </button>
        <span style={{ flex: 1 }} />
        <RefreshButton
          busy={econState.loading || earnState.loading}
          onClick={() => {
            if (econOn) void loadEconomic()
            if (earnOn) void loadEarnings()
          }}
        />
      </div>

      <div className="cal-filters">
        <div className="cal-filters-left">
          <div className="cal-chips">
            {SPANS.map((v) => (
              <button
                key={v}
                className={'pill' + (span === v ? ' on' : '')}
                onClick={() => update({ span: v })}
              >
                {t(SPAN_LABEL[v])}
              </button>
            ))}
          </div>
          <div className="wl-hint small">
            {formatDay(utc(range[0]).getTime())} – {formatDay(utc(addDays(range[1], -1)).getTime())}
          </div>
          {econOn && (
            <div className="cal-chips">
              {IMPACTS.map((i) => (
                <button
                  key={i.id}
                  className={'pill cal-imp ' + i.id + (filters.impacts.includes(i.id) ? ' on' : '')}
                  onClick={() => update({ impacts: toggle(filters.impacts, i.id) })}
                >
                  <span className={'cal-dot ' + i.id} /> {t(i.label)}
                </button>
              ))}
            </div>
          )}
          {econOn && countries.length > 0 && (
            <div className="cal-chips">
              <button
                className={'pill' + (filters.countries.length === 0 ? ' on' : '')}
                onClick={() => update({ countries: [] })}
              >
                {t('calAllCurrencies')}
              </button>
              {countries.map((c) => (
                <button
                  key={c}
                  className={'pill' + (filters.countries.includes(c) ? ' on' : '')}
                  onClick={() => update({ countries: toggle(filters.countries, c) })}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
        <MiniCalendar key={span} span={span} range={range} today={today} onPick={setPicked} />
      </div>

      {loading && rows.length === 0 && <div className="wl-hint">{t('loading')}</div>}
      {econOn && econState.error && <div className="wl-error">{econState.error}</div>}
      {earnOn && earnState.error && <div className="wl-error">{earnState.error}</div>}
      {econOn && econState.at && (
        <div className="wl-hint small">
          {t('calUpdated')} {zoneDay(econState.at) === today ? '' : `${formatDay(econState.at)} `}
          {formatClock(econState.at)}
          {econState.stale ? ` · ${t('calStale')}` : ''} · {t('calWeeks')}
        </div>
      )}
      {earnOn && earnState.asked < earningsSymbols.length && earnState.asked > 0 && (
        <div className="wl-hint small">
          {t('calEarnFirst')
            .replace('{n}', String(earnState.asked))
            .replace('{m}', String(earningsSymbols.length))}
        </div>
      )}
      {earnOn && !earnState.loading && earningsSymbols.length === 0 && (
        <div className="wl-hint">{t('calNoStock')}</div>
      )}
      {!loading && rows.length === 0 && (
        <div className="wl-hint">{t(econOn ? 'calNone' : 'calNoEarnings')}</div>
      )}
      {older.length > 0 && (
        <button
          className="cal-older"
          title={t('calOlderTip')}
          onClick={() => setShowOlder((v) => !v)}
        >
          {showOlder ? '▾' : '▸'} {t('calOlder').replace('{n}', String(older.length))}
        </button>
      )}
      {showOlder && <div className="cal-older-list">{rowList(older)}</div>}
      {rowList(recent)}
    </div>
  )
}

export default CalendarPanel
