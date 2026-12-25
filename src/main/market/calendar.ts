import { kvGet, kvSet } from '../cache/kvCache'
import { BROWSER_UA, getBytes, getJson, getText } from '../providers/util'
import { earningsReleases } from './edgar'
import { allMeetings, wallTime } from '../../shared/rateMeetings'
import type {
  EarningsEvent,
  EarningsResponse,
  EconomicEvent,
  EconomicResponse,
  EventImpact
} from '../../shared/calendar'
import { asArray, asRecord, errorText } from '../../shared/values'

// Calendar made from the schedules of those who publish: Bureau of Economic Analysis, Census Bureau, Eurostat, central
// banks, and the Bureau of Labor Statistics, whose site refuses programs (dates read by hand, once a year). They give
// the day and the hour, neither the forecasts nor the values.

const DAY_MS = 86_400_000
const TTL_MS = 12 * 3600_000
const FAIL_MS = 10 * 60_000
const PAST_MS = 31 * DAY_MS
const NEW_YORK = 'America/New_York'

const event = (
  source: string,
  time: number,
  country: string,
  title: string,
  impact: EventImpact
): EconomicEvent => ({
  id: `${source}|${time}|${title}`,
  time,
  country,
  title,
  impact,
  forecast: '',
  previous: ''
})

// bls.gov/schedule/news_release, read on 25 December 2026: the first date of each list is about November 2026, then one
// a month. To complete at the end of 2027.
const MONTHS =
  'January February March April May June July August September October November December'.split(' ')
const BLS: { title: string; impact: EventImpact; hour: string; days: string }[] = [
  {
    title: 'Employment Situation (jobs, unemployment rate)',
    impact: 'high',
    hour: '08:30',
    days: '2026-12-04 2027-01-08 2027-02-05 2027-03-05 2027-04-02 2027-05-07 2027-06-04 2027-07-02 2027-08-06 2027-09-03 2027-10-08 2027-11-05 2027-12-03'
  },
  {
    title: 'Consumer Price Index',
    impact: 'high',
    hour: '08:30',
    days: '2026-12-10 2027-01-13 2027-02-11 2027-03-10 2027-04-13 2027-05-12 2027-06-10 2027-07-14 2027-08-11 2027-09-14 2027-10-14 2027-11-10 2027-12-10'
  },
  {
    title: 'Producer Price Index',
    impact: 'medium',
    hour: '08:30',
    days: '2026-12-15 2027-01-14 2027-02-12 2027-03-12 2027-04-14 2027-05-13 2027-06-11 2027-07-15 2027-08-10 2027-09-10 2027-10-15 2027-11-12 2027-12-15'
  },
  {
    title: 'Job openings (JOLTS)',
    impact: 'medium',
    hour: '10:00',
    days: '2027-01-05 2027-02-02 2027-03-09 2027-03-30 2027-05-04 2027-06-02 2027-06-29 2027-08-03 2027-08-31 2027-10-05 2027-11-02 2027-12-01'
  }
]
const labor = (): EconomicEvent[] =>
  BLS.flatMap(({ title, impact, hour, days }) =>
    days
      .split(' ')
      .map((day, i) =>
        event(
          'bls',
          wallTime(day, hour, NEW_YORK),
          'USD',
          `${title}, ${MONTHS[(10 + i) % 12]}`,
          impact
        )
      )
  )

const decisions = (): EconomicEvent[] =>
  (
    [
      ['fed', 'USD', 'Federal Reserve'],
      ['ecb', 'EUR', 'European Central Bank'],
      ['boe', 'GBP', 'Bank of England'],
      ['boj', 'JPY', 'Bank of Japan'],
      ['boc', 'CAD', 'Bank of Canada']
    ] as const
  ).flatMap(([bank, currency, name]) =>
    allMeetings(bank).map((m) => event('bank', m.time, currency, `${name}: rate decision`, 'high'))
  )

const BEA_KEPT: [name: string, title: string, impact: EventImpact][] = [
  ['Gross Domestic Product', 'Gross Domestic Product', 'high'],
  ['Personal Income and Outlays', 'Personal income, spending and PCE prices', 'high'],
  ['U.S. International Trade in Goods and Services', 'Trade balance', 'medium']
]
async function bea(): Promise<EconomicEvent[]> {
  const raw = asRecord(await getJson('https://apps.bea.gov/API/signup/release_dates.json'))
  return BEA_KEPT.flatMap(([name, title, impact]) =>
    asArray(asRecord(raw[name]).release_dates).map((d) =>
      event('bea', Date.parse(String(d)), 'USD', title, impact)
    )
  )
}

const CENSUS_KEPT: [RegExp, title: string, impact: EventImpact][] = [
  [/^Advance Monthly Sales for Retail/i, 'Retail sales', 'high'],
  [/^Advance Report on Durable Goods/i, 'Durable goods orders', 'medium'],
  [/^New Residential Construction/i, 'Housing starts and building permits', 'medium'],
  [/^New Residential Sales/i, 'New home sales', 'medium'],
  [/^Construction Spending/i, 'Construction spending', 'low'],
  [/^Full Report - Manufacturers/i, 'Factory orders', 'low'],
  [/^Monthly Wholesale Trade/i, 'Wholesale inventories', 'low']
]
async function census(): Promise<EconomicEvent[]> {
  // a web page: getText refuses those
  const html = (
    await getBytes('https://www.census.gov/economic-indicators/calendar-listview.html', {
      headers: { 'User-Agent': BROWSER_UA }
    })
  ).toString('utf8')
  return html
    .split(/<tr[\s>]/i)
    .slice(1)
    .flatMap((row): EconomicEvent[] => {
      const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
        m[1]
          .replace(/<[^>]+>/g, ' ')
          .replace(/&#39;/g, "'")
          .replace(/\s+/g, ' ')
          .trim()
      )
      const found = CENSUS_KEPT.find(([re]) => re.test(cells[0] ?? ''))
      const day = Date.parse(`${cells[1]} UTC`)
      const clock = /^(\d{1,2}):(\d{2}) ([AP])M/i.exec(cells[2] ?? '')
      if (!found || !Number.isFinite(day) || !clock) return []
      const hour = (Number(clock[1]) % 12) + (clock[3].toUpperCase() === 'P' ? 12 : 0)
      const time = wallTime(
        new Date(day).toISOString().slice(0, 10),
        `${String(hour).padStart(2, '0')}:${clock[2]}`,
        NEW_YORK
      )
      return [
        event('census', time, 'USD', [found[1], cells[3]].filter(Boolean).join(', '), found[2])
      ]
    })
}

const EUROSTAT_KEPT: [RegExp, title: string, impact: EventImpact][] = [
  [/^Flash estimate inflation euro area/i, 'Euro area inflation, flash estimate', 'high'],
  [/^Inflation \(HICP\)/i, 'Euro area inflation (HICP)', 'medium'],
  [/GDP.*flash|flash.*GDP/i, 'Euro area GDP, flash estimate', 'high'],
  [/^GDP main aggregates/i, 'Euro area GDP and employment', 'medium'],
  [/^Unemployment$/i, 'Euro area unemployment', 'medium'],
  [/^Retail trade$/i, 'Euro area retail trade', 'medium'],
  [/^Industrial production$/i, 'Euro area industrial production', 'medium'],
  [/^International trade in goods$/i, 'Euro area trade balance', 'low']
]
async function eurostat(): Promise<EconomicEvent[]> {
  const ics = await getText(
    'https://ec.europa.eu/eurostat/o/calendars/eventsIcal?theme=0&category=0',
    {},
    60_000
  )
  const seen = new Set<string>()
  return ics
    .replace(/\r?\n[ \t]/g, '')
    .split('BEGIN:VEVENT')
    .slice(1)
    .flatMap((block): EconomicEvent[] => {
      const day = /DTSTART[^:]*:(\d{4})(\d{2})(\d{2})/.exec(block)
      const summary = /\nSUMMARY[^:]*:([^\r\n]*)/.exec(block)?.[1]?.replace(/\\/g, '').trim()
      const found = EUROSTAT_KEPT.find(([re]) => re.test(summary ?? ''))
      if (!day || !found) return []
      const date = `${day[1]}-${day[2]}-${day[3]}`
      const key = `${date}|${found[1]}` // the news and the table of one release
      if (seen.has(key)) return []
      seen.add(key)
      // its figures come out at 11:00 in Luxembourg
      return [
        event('eurostat', wallTime(date, '11:00', 'Europe/Luxembourg'), 'EUR', found[1], found[2])
      ]
    })
}

interface Copy {
  at: number
  events: EconomicEvent[]
}
let kept: Copy | null = null
let failedAt = 0
let job: Promise<Copy> | null = null

async function download(): Promise<Copy> {
  const loads: [string, () => Promise<EconomicEvent[]>][] = [
    ['bea', bea],
    ['census', census],
    ['eurostat', eurostat]
  ]
  const answers = await Promise.allSettled(loads.map(([, load]) => load()))
  // a publisher that does not answer keeps its last known dates
  const events = answers.flatMap((a, i) =>
    a.status === 'fulfilled' && a.value.length > 0
      ? a.value
      : (kept?.events ?? []).filter((e) => e.id.startsWith(`${loads[i][0]}|`))
  )
  if (answers.some((a) => a.status === 'rejected')) failedAt = Date.now()
  const copy = { at: Date.now(), events: events.filter((e) => Number.isFinite(e.time)) }
  kvSet('calendar-official', copy)
  return copy
}

export async function getEconomicCalendar(
  months = 3,
  cachedOnly = false
): Promise<EconomicResponse> {
  kept ??= kvGet<Copy>('calendar-official') ?? null
  const age = Date.now() - (kept?.at ?? 0)
  const due = age > TTL_MS || (failedAt > 0 && Date.now() - failedAt > FAIL_MS)
  if (due && !cachedOnly) {
    job ??= download().finally(() => (job = null))
    kept = await job
    if (Date.now() - failedAt > 1000) failedAt = 0
  }
  const [from, to] = [Date.now() - PAST_MS, Date.now() + months * 30.5 * DAY_MS]
  return {
    ok: true,
    events: [...labor(), ...decisions(), ...(kept?.events ?? [])]
      .filter((e) => e.time >= from && e.time < to)
      .sort((a, b) => a.time - b.time),
    fetchedAt: kept?.at ?? Date.now(),
    stale: age > 2 * TTL_MS && cachedOnly
  }
}

// The next results of a company, expected on the weekday it published those of the same quarter a year before: it
// announces the real date itself, a few weeks ahead.
const YEAR_MS = 364 * DAY_MS
const EXPECTED_DAYS = 120
async function expected(symbol: string): Promise<EarningsEvent[]> {
  const past = await earningsReleases(symbol)
  if (!past.ok) throw new Error(past.error)
  const now = Date.now()
  const days = past.releases.map((r) => Math.floor(r.accepted / 86_400) * DAY_MS)
  const next = days
    // figures given ahead of the results (deliveries of a car maker): the last document of the quarter is the one
    .filter((t) => !days.some((d) => d > t && d - t < 45 * DAY_MS))
    .map((t) => t + YEAR_MS)
    .filter((t) => t > now - 7 * DAY_MS && t < now + EXPECTED_DAYS * DAY_MS)
    // already published this quarter, a few days earlier than a year ago
    .filter((t) => !days.some((d) => Math.abs(d - t) < 20 * DAY_MS))
    .sort((a, b) => a - b)[0]
  return next === undefined
    ? []
    : [{ symbol, time: next, epsEstimate: null, revenueEstimate: null, expected: true }]
}
export async function getEarningsDates(
  symbols: string[],
  _cachedOnly = false
): Promise<EarningsResponse> {
  const events: EarningsEvent[] = []
  let errors = 0
  let last = ''
  for (const symbol of symbols)
    try {
      events.push(...(await expected(symbol)))
    } catch (e) {
      errors++
      last = errorText(e)
    }
  return errors > 0 && errors === symbols.length
    ? { ok: false, error: last }
    : { ok: true, events, errors }
}
