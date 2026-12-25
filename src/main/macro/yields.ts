import { macroSeries, treasuryTable } from './macro'
import { servedOld } from '../oldCopy'
import { mofTable } from './macroIntl'
import type {
  CurveDay,
  CurveExtra,
  CurveResponse,
  CurveTable,
  CurveTenor
} from '../../shared/yields'
import { errorText } from '../../shared/values'

// Yield curves for the macro panel. Nothing new is downloaded here: the United States comes from the Treasury
// tables already read for the macro tickers (one CSV a year, the whole curve in one go), Japan from the Ministry of
// Finance table (macroIntl.ts), the euro area, the United Kingdom and Canada from series of MACRO_SYMBOLS (ECB,
// Bank of England, Bank of Canada), which have their own disk cache.

const US_TENORS: CurveTenor[] = [
  { key: '1mo', label: '1M', months: 1 },
  { key: '2mo', label: '2M', months: 2 },
  { key: '3mo', label: '3M', months: 3 },
  { key: '4mo', label: '4M', months: 4 },
  { key: '6mo', label: '6M', months: 6 },
  { key: '1yr', label: '1Y', months: 12 },
  { key: '2yr', label: '2Y', months: 24 },
  { key: '3yr', label: '3Y', months: 36 },
  { key: '5yr', label: '5Y', months: 60 },
  { key: '7yr', label: '7Y', months: 84 },
  { key: '10yr', label: '10Y', months: 120 },
  { key: '20yr', label: '20Y', months: 240 },
  { key: '30yr', label: '30Y', months: 360 }
]

// The real (TIPS) curve is published for these tenors only
const US_REAL_TENORS: CurveTenor[] = [
  { key: '5yr', label: '5Y', months: 60 },
  { key: '7yr', label: '7Y', months: 84 },
  { key: '10yr', label: '10Y', months: 120 },
  { key: '20yr', label: '20Y', months: 240 },
  { key: '30yr', label: '30Y', months: 360 }
]

// Canada: T-bills up to a year, then the benchmark bonds. "LONG" is the long-term bond, around 30 years.
const CA_TENORS: { tenor: CurveTenor; symbol: string }[] = [
  { tenor: { key: '1mo', label: '1M', months: 1 }, symbol: 'CA01M' },
  { tenor: { key: '3mo', label: '3M', months: 3 }, symbol: 'CA03M' },
  { tenor: { key: '6mo', label: '6M', months: 6 }, symbol: 'CA06M' },
  { tenor: { key: '1yr', label: '1Y', months: 12 }, symbol: 'CA01Y' },
  { tenor: { key: '2yr', label: '2Y', months: 24 }, symbol: 'CA02Y' },
  { tenor: { key: '3yr', label: '3Y', months: 36 }, symbol: 'CA03Y' },
  { tenor: { key: '5yr', label: '5Y', months: 60 }, symbol: 'CA05Y' },
  { tenor: { key: '7yr', label: '7Y', months: 84 }, symbol: 'CA07Y' },
  { tenor: { key: '10yr', label: '10Y', months: 120 }, symbol: 'CA10Y' },
  { tenor: { key: '30yr', label: 'Long', months: 360 }, symbol: 'CA30Y' }
]

// Euro area: the ECB AAA curve (spot rates of the AAA-rated governments, about the German curve)
const EU_TENORS: { tenor: CurveTenor; symbol: string }[] = [
  { tenor: { key: '3mo', label: '3M', months: 3 }, symbol: 'EU03M' },
  { tenor: { key: '6mo', label: '6M', months: 6 }, symbol: 'EU06M' },
  { tenor: { key: '1yr', label: '1Y', months: 12 }, symbol: 'EU01Y' },
  { tenor: { key: '2yr', label: '2Y', months: 24 }, symbol: 'EU02Y' },
  { tenor: { key: '3yr', label: '3Y', months: 36 }, symbol: 'EU03Y' },
  { tenor: { key: '5yr', label: '5Y', months: 60 }, symbol: 'EU05Y' },
  { tenor: { key: '7yr', label: '7Y', months: 84 }, symbol: 'EU07Y' },
  { tenor: { key: '10yr', label: '10Y', months: 120 }, symbol: 'EU10Y' },
  { tenor: { key: '15yr', label: '15Y', months: 180 }, symbol: 'EU15Y' },
  { tenor: { key: '20yr', label: '20Y', months: 240 }, symbol: 'EU20Y' },
  { tenor: { key: '30yr', label: '30Y', months: 360 }, symbol: 'EU30Y' }
]

// United Kingdom: the Bank of England publishes its zero-coupon gilt curve for free at 5, 10 and 20 years only
const UK_TENORS: { tenor: CurveTenor; symbol: string }[] = [
  { tenor: { key: '5yr', label: '5Y', months: 60 }, symbol: 'GB05Y' },
  { tenor: { key: '10yr', label: '10Y', months: 120 }, symbol: 'GB10Y' },
  { tenor: { key: '20yr', label: '20Y', months: 240 }, symbol: 'GB20Y' }
]
const UK_REAL_TENORS: { tenor: CurveTenor; symbol: string }[] = [
  { tenor: { key: '5yr', label: '5Y', months: 60 }, symbol: 'GB05YR' },
  { tenor: { key: '10yr', label: '10Y', months: 120 }, symbol: 'GB10YR' },
  { tenor: { key: '20yr', label: '20Y', months: 240 }, symbol: 'GB20YR' }
]

// Japan: the whole JGB curve of the Ministry of Finance
const JP_TENORS: CurveTenor[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30, 40].map((y) => ({
  key: `${y}yr`,
  label: `${y}Y`,
  months: y * 12
}))

const CACHE_MS = 3 * 3600_000
const cache = new Map<string, { at: number; table: CurveTable }>()
const inflight = new Map<string, Promise<CurveTable>>()

const daysOf = (table: Map<number, Record<string, number>>, tenors: CurveTenor[]): CurveDay[] =>
  [...table.entries()]
    .map(([t, rec]) => ({
      t,
      v: tenors.map((x) => (typeof rec[x.key] === 'number' ? rec[x.key] : null))
    }))
    .filter((d) => d.v.some((x) => x !== null))
    .sort((a, b) => a.t - b.t)

async function buildUs(fromYear: number): Promise<CurveTable> {
  const [nominal, real] = await Promise.all([
    treasuryTable(fromYear, 'nominal'),
    treasuryTable(fromYear, 'real').catch((e) => {
      console.warn('[yields] the real curve could not be read:', e instanceof Error ? e.message : e)
      return new Map<number, Record<string, number>>()
    })
  ])
  const days = daysOf(nominal, US_TENORS)
  if (days.length === 0) throw new Error('The US Treasury table is empty')
  const realDays = daysOf(real, US_REAL_TENORS)
  return {
    country: 'us',
    name: 'United States',
    source:
      'U.S. Department of the Treasury — daily par yield curve and daily real (TIPS) yield curve',
    tenors: US_TENORS,
    days,
    real: realDays.length > 0 ? { tenors: US_REAL_TENORS, days: realDays } : undefined
  }
}

// A curve made of one macro series per tenor, each read from its own cache
async function curveOf(
  list: { tenor: CurveTenor; symbol: string }[],
  fromYear: number
): Promise<{ tenors: CurveTenor[]; days: CurveDay[] }> {
  const from = Date.UTC(fromYear, 0, 1) / 1000
  const series = await Promise.all(
    list.map((x) =>
      macroSeries(x.symbol).catch((e) => {
        console.warn(`[yields] ${x.symbol}:`, e instanceof Error ? e.message : e)
        return []
      })
    )
  )
  const byDay = new Map<number, (number | null)[]>()
  series.forEach((points, i) => {
    for (const p of points) {
      if (p.time < from) continue
      let row = byDay.get(p.time)
      if (!row) {
        row = list.map(() => null)
        byDay.set(p.time, row)
      }
      row[i] = p.value
    }
  })
  const days = [...byDay.entries()]
    .map(([t, v]) => ({ t, v }))
    .filter((d) => d.v.some((x) => x !== null))
    .sort((a, b) => a.t - b.t)
  return { tenors: list.map((x) => x.tenor), days }
}

// long − short on the dates both series share (a series that fails leaves the spread out)
async function spreadOf(
  id: string,
  long: string,
  short: string,
  label: string,
  about: string,
  fromYear: number
): Promise<CurveExtra | null> {
  try {
    const [a, b] = await Promise.all([macroSeries(long), macroSeries(short)])
    const from = Date.UTC(fromYear, 0, 1) / 1000
    const other = new Map(b.map((p) => [p.time, p.value]))
    const points: { t: number; v: number }[] = []
    for (const p of a) {
      const y = other.get(p.time)
      if (p.time >= from && y !== undefined)
        points.push({ t: p.time, v: Math.round((p.value - y) * 100) / 100 })
    }
    return points.length > 1 ? { id, label, about, points } : null
  } catch (e) {
    console.warn(`[yields] spread ${id}:`, e instanceof Error ? e.message : e)
    return null
  }
}

async function buildCa(fromYear: number): Promise<CurveTable> {
  const { tenors, days } = await curveOf(CA_TENORS, fromYear)
  if (days.length === 0) throw new Error('No Bank of Canada yield could be read')
  return {
    country: 'ca',
    name: 'Canada',
    source: 'Bank of Canada (Valet) — treasury bills and benchmark bond yields',
    tenors,
    days
  }
}

async function buildEu(fromYear: number): Promise<CurveTable> {
  const [curve, ...extras] = await Promise.all([
    curveOf(EU_TENORS, fromYear),
    spreadOf(
      'eu-all-aaa',
      'EU10YALL',
      'EU10Y',
      'All governments − AAA, 10Y',
      'Euro area 10-year yield of all governments minus the AAA-rated ones (ECB curves, daily): the premium of the weaker issuers, a fragmentation gauge.',
      fromYear
    ),
    spreadOf(
      'it-de',
      'IT10YM',
      'DE10YM',
      'Italy − Germany, 10Y',
      'BTP − Bund spread from the monthly 10-year convergence yields (ECB): the classic euro stress gauge.',
      fromYear
    ),
    spreadOf(
      'fr-de',
      'FR10YM',
      'DE10YM',
      'France − Germany, 10Y',
      'OAT − Bund spread from the monthly 10-year convergence yields (ECB).',
      fromYear
    ),
    spreadOf(
      'es-de',
      'ES10YM',
      'DE10YM',
      'Spain − Germany, 10Y',
      'Bonos − Bund spread from the monthly 10-year convergence yields (ECB).',
      fromYear
    )
  ])
  if (curve.days.length === 0) throw new Error('No ECB yield curve value could be read')
  return {
    country: 'eu',
    name: 'Euro area',
    source:
      'ECB Data Portal — euro area AAA government yield curve (spot rates), 10-year convergence yields',
    ...curve,
    extras: extras.filter((x): x is CurveExtra => x !== null)
  }
}

async function buildUk(fromYear: number): Promise<CurveTable> {
  const [nominal, real] = await Promise.all([
    curveOf(UK_TENORS, fromYear),
    curveOf(UK_REAL_TENORS, fromYear)
  ])
  if (nominal.days.length === 0) throw new Error('No Bank of England gilt yield could be read')
  return {
    country: 'uk',
    name: 'United Kingdom',
    source: 'Bank of England — nominal and real zero-coupon gilt yields (5, 10 and 20 years)',
    ...nominal,
    real: real.days.length > 0 ? real : undefined
  }
}

async function buildJp(fromYear: number): Promise<CurveTable> {
  const from = Date.UTC(fromYear, 0, 1) / 1000
  const table = new Map([...(await mofTable())].filter(([t]) => t >= from))
  const days = daysOf(table, JP_TENORS)
  if (days.length === 0) throw new Error('The Ministry of Finance JGB table is empty')
  return {
    country: 'jp',
    name: 'Japan',
    source: 'Japan Ministry of Finance — JGB interest rates (yield curve, 1 to 40 years)',
    tenors: JP_TENORS,
    days
  }
}

const BUILDERS: Record<string, (fromYear: number) => Promise<CurveTable>> = {
  us: buildUs,
  eu: buildEu,
  uk: buildUk,
  jp: buildJp,
  ca: buildCa
}

// The latest day of a curve that has every one of these maturities (those the country publishes): only their series are
// read, a whole euro area curve takes fifteen
export async function latestRates(
  country: 'us' | 'ca' | 'eu' | 'jp',
  months: number[]
): Promise<{ t: number; rates: { months: number; rate: number }[] } | null> {
  const fromYear = new Date(Date.now() - 30 * 86400_000).getUTCFullYear()
  const near = <T>(list: T[], of: (x: T) => number): T[] =>
    list.filter((x) => months.includes(of(x)))
  const read = async (): Promise<{ tenors: CurveTenor[]; days: CurveDay[] }> => {
    if (country === 'ca' || country === 'eu')
      return curveOf(
        near(country === 'ca' ? CA_TENORS : EU_TENORS, (x) => x.tenor.months),
        fromYear
      )
    const tenors = near(country === 'us' ? US_TENORS : JP_TENORS, (x) => x.months)
    const table = country === 'us' ? await treasuryTable(fromYear, 'nominal') : await mofTable()
    return { tenors, days: daysOf(table, tenors) }
  }
  const { tenors, days } = await read()
  const day = days.findLast((d) => d.v.every((x) => x !== null))
  return day
    ? { t: day.t, rates: tenors.map((x, i) => ({ months: x.months, rate: day.v[i] as number })) }
    : null
}

export async function yieldCurve(country: string, fromYear: number): Promise<CurveResponse> {
  const id = country.toLowerCase()
  const key = `${id}|${fromYear}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return { ok: true, table: hit.table }
  const running = inflight.get(key)
  if (running) {
    try {
      return { ok: true, table: await running }
    } catch (e) {
      return { ok: false, error: errorText(e) }
    }
  }
  const job = (BUILDERS[id] ?? buildUs)(fromYear).finally(() => inflight.delete(key))
  inflight.set(key, job)
  try {
    const table = await job
    cache.set(key, { at: Date.now(), table })
    return { ok: true, table }
  } catch (e) {
    if (hit) {
      servedOld(hit.at)
      return { ok: true, table: hit.table } // what we had is better than nothing
    }
    return { ok: false, error: errorText(e) }
  }
}
