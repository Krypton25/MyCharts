import { BROWSER_UA, getBytes, getJson, getText } from '../providers/util'
import { servedOld } from '../oldCopy'
import { nextMeetings } from '../../shared/rateMeetings'
import {
  pathOf,
  type CentralBankId,
  type RateMeeting,
  type RatePath,
  type RateWatch
} from '../../shared/rateWatch'
import { asArray, asNumber, asRecord, errorText } from '../../shared/values'
import { sheetDay, sheetRows, unzip } from './xlsx'
import { ODDS_CREDIT, rateOdds, type OddsOfMeeting } from './rateOdds'
import { latestRates } from './yields'

// Central bank watch. Current rate: the bank's own free source (NY Fed, Bank of Canada Valet, ECB data portal, Bank of
// England database, Bank of Japan time-series API). Path: the short end of an official curve, worked out in
// shared/rateWatch.ts: treasury bills (US, Canada), the ECB AAA curve, government bonds of Japan, and the sterling OIS
// curve of the Bank of England, the only one made of the policy rate itself. Dates: shared/rateMeetings.ts. Odds by decision: rateOdds.ts, per edition.

const RATE_TTL_MS = 3 * 3600_000

type Rate = { low: number; high: number; asOf: string }
interface BankDef {
  name: string
  rateName: string
  rate: () => Promise<Rate | null>
  path: (rate: Promise<Rate | null>) => Promise<RatePath | null>
  source: string
}

const single = (v: number | null, asOf: string): Rate | null =>
  v === null ? null : { low: v, high: v, asOf }

async function fedRate(): Promise<Rate | null> {
  const body = asRecord(
    await getJson('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json')
  )
  const r = asRecord(asArray(body.refRates)[0])
  const low = asNumber(r.targetRateFrom)
  const high = asNumber(r.targetRateTo)
  return low === null || high === null ? null : { low, high, asOf: String(r.effectiveDate ?? '') }
}

async function bocRate(): Promise<Rate | null> {
  const body = asRecord(
    await getJson('https://www.bankofcanada.ca/valet/observations/V39079/json?recent=1')
  )
  const o = asRecord(asArray(body.observations)[0])
  return single(asNumber(asRecord(o.V39079).v), String(o.d ?? ''))
}

// ECB deposit facility rate (the rate that steers the euro money market since 2024)
async function ecbRate(): Promise<Rate | null> {
  const body = asRecord(
    await getJson(
      'https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?lastNObservations=1&format=jsondata' +
        // published ahead, up to the next decision: the rate of today
        `&endPeriod=${new Date().toISOString().slice(0, 10)}`,
      {},
      60_000 // its first answer of the day can take half a minute
    )
  )
  const series = Object.values(asRecord(asRecord(asArray(body.dataSets)[0]).series))[0]
  const obs = Object.entries(asRecord(asRecord(series).observations))
  if (obs.length === 0) return null
  const [idx, val] = obs[obs.length - 1]
  const dates = asArray(
    asRecord(asArray(asRecord(asRecord(body.structure).dimensions).observation)[0]).values
  )
  return single(asNumber(asArray(val)[0]), String(asRecord(dates[Number(idx)]).id ?? ''))
}

// Bank of England Bank Rate, from its statistical database (CSV, last month)
async function boeRate(): Promise<Rate | null> {
  const from = new Date(Date.now() - 40 * 86400_000)
  const d = `${String(from.getUTCDate()).padStart(2, '0')}/${from.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })}/${from.getUTCFullYear()}`
  const csv = await getText(
    `https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=${d}&Dateto=now&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`,
    { headers: { 'User-Agent': BROWSER_UA } }
  )
  const rows = csv
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.split(','))
    .filter((c) => c.length >= 2 && asNumber(c[1]) !== null)
  const last = rows[rows.length - 1]
  if (!last) return null
  const t = Date.parse(`${last[0]} UTC`)
  return single(
    asNumber(last[1]),
    Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : last[0]
  )
}

// Bank of Japan: its statistics API (no key) has no series for the policy rate itself (the target of the
// uncollateralized overnight call rate), but it has the basic loan rate, which the Bank has set at the policy rate
// + 0.25 point at every decision since July 2024 (0.5 / 0.25, 0.75 / 0.5, 1 / 0.75...). The overnight call rate
// itself trades a few hundredths under the target, so it is not used. A change shows late: the new rates apply from
// the next business day after the decision, and the series is published a day or two behind.
const BOJ_LOAN_SPREAD = 0.25
async function bojRate(): Promise<Rate | null> {
  const from = new Date(Date.now() - 400 * 86400_000)
  const start = `${from.getUTCFullYear()}${String(from.getUTCMonth() + 1).padStart(2, '0')}`
  const body = asRecord(
    await getJson(
      `https://www.stat-search.boj.or.jp/api/v1/getDataCode?format=json&lang=en&db=IR01&code=MADR1Z@D&startDate=${start}`,
      { headers: { 'User-Agent': BROWSER_UA } }
    )
  )
  const vals = asRecord(asRecord(asArray(body.RESULTSET)[0]).VALUES)
  const dates = asArray(vals.SURVEY_DATES)
  const values = asArray(vals.VALUES)
  for (let i = values.length - 1; i >= 0; i--) {
    const loan = asNumber(values[i])
    if (loan === null) continue
    const policy = Math.round((loan - BOJ_LOAN_SPREAD) * 100) / 100
    const d = String(dates[i] ?? '')
    return policy < 0
      ? null
      : single(policy, /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : d)
  }
  return null
}

const HORIZONS = [1, 3, 6, 12, 24] // months
async function curvePath(
  country: Parameters<typeof latestRates>[0],
  fromPolicy?: number
): Promise<RatePath | null> {
  const day = await latestRates(country, HORIZONS)
  return day && { asOf: day.t, steps: pathOf(day.rates, fromPolicy) }
}

// Sterling overnight index swaps: what the market pays to fix the average of SONIA, which follows Bank Rate. Spot rates by
// month, one line a day
const BOE_CURVES =
  'https://www.bankofengland.co.uk/-/media/boe/files/statistics/yield-curves/latest-yield-curve-data.zip'
async function sterlingPath(current: Promise<Rate | null>): Promise<RatePath | null> {
  const rate = await current
  if (!rate) return null
  const zip = unzip(await getBytes(BOE_CURVES, { headers: { 'User-Agent': BROWSER_UA } }, 60_000))
  const file = [...zip].find(([name]) => name.startsWith('OIS'))?.[1]
  if (!file) throw new Error('Bank of England: no OIS curve in the file')
  const rows = sheetRows(file(), 'spot, short end')
  const months = rows.find((r) => r.A === 'months:') ?? {}
  const columns = Object.entries(months).flatMap(([column, v]) => {
    const m = Math.round(Number(v))
    return m > 1 && HORIZONS.includes(m) ? [{ column, months: m }] : []
  })
  const last = rows.findLast((r) => sheetDay(r.A) !== null && columns.every((c) => r[c.column]))
  if (!last || columns.length === 0) throw new Error('Bank of England: the OIS file has changed')
  const curve = columns.map((c) => ({ months: c.months, rate: Number(last[c.column]) }))
  return { asOf: sheetDay(last.A) as number, steps: pathOf(curve, rate.low) }
}

const BANKS: Record<CentralBankId, BankDef> = {
  fed: {
    name: 'Federal Reserve',
    rateName: 'Fed funds target range',
    rate: fedRate,
    path: () => curvePath('us'),
    source: 'Rate: Federal Reserve Bank of New York · Curve: US Treasury'
  },
  boc: {
    name: 'Bank of Canada',
    rateName: 'Policy rate (overnight target)',
    rate: bocRate,
    path: () => curvePath('ca'),
    source: 'Rate and curve: Bank of Canada'
  },
  ecb: {
    name: 'European Central Bank',
    rateName: 'Deposit facility rate',
    rate: ecbRate,
    path: () => curvePath('eu'),
    source: 'Rate and curve (AAA governments): ECB data portal'
  },
  boe: {
    name: 'Bank of England',
    rateName: 'Bank Rate',
    rate: boeRate,
    path: sterlingPath,
    source: 'Rate and curve (sterling OIS): Bank of England'
  },
  boj: {
    name: 'Bank of Japan',
    rateName: 'Policy rate (overnight call rate target)',
    rate: bojRate,
    path: async (current) => {
      const rate = await current
      return rate && curvePath('jp', rate.low)
    },
    source: 'Rate: Bank of Japan (basic loan rate minus 0.25 point) · Curve: Ministry of Finance'
  }
}

const ODDS_TTL_MS = 290_000 // a little less than the refresh of the tile (5 min)
const SAME_MEETING_MS = 3 * 86400_000 // its event may close a day or two after the announcement
// The dates of the bank, each with the odds of its event
const withOdds = (meetings: RateMeeting[], events: OddsOfMeeting[] | null): RateMeeting[] =>
  meetings.map((m) => ({
    ...m,
    odds: events?.find((e) => Math.abs(e.time - m.time) < SAME_MEETING_MS)?.odds
  }))

// Kept three hours (the odds five minutes); what was known stays when the source does not answer
const kept = new Map<string, { at: number; value: unknown }>()
async function keep<T>(
  key: string,
  load: () => Promise<T | null>,
  ttl = RATE_TTL_MS
): Promise<T | null> {
  const hit = kept.get(key) as { at: number; value: T } | undefined
  if (hit && Date.now() - hit.at < ttl) return hit.value
  const value = await load().catch((e: unknown) => {
    console.warn(`[rates] ${key}:`, errorText(e))
    return null
  })
  if (value !== null) kept.set(key, { at: Date.now(), value })
  else if (hit) servedOld(hit.at)
  return value ?? hit?.value ?? null
}

export async function rateWatch(bank: CentralBankId): Promise<RateWatch> {
  const def = BANKS[bank]
  if (!def) throw new Error(`Unknown central bank: ${bank}`)
  const reading = keep(`${bank} rate`, def.rate)
  const [rate, path, odds] = await Promise.all([
    reading,
    keep(`${bank} path`, () => def.path(reading)),
    keep(`${bank} odds`, () => rateOdds(bank), ODDS_TTL_MS)
  ])
  if (!rate && !path && !odds) throw new Error(`${def.name}: the source does not answer`)
  return {
    bank,
    name: def.name,
    rateName: def.rateName,
    current: rate ? { low: rate.low, high: rate.high } : null,
    asOf: rate?.asOf || null,
    meetings: withOdds(nextMeetings(bank, Date.now()), odds),
    path,
    source: odds ? `${ODDS_CREDIT} · ${def.source}` : def.source
  }
}
