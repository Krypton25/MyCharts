import { kvDelete, kvGet, kvSet } from '../cache/kvCache'
import { servedOld } from '../oldCopy'
import type { Candle } from '../../shared/types'
import { robotSeries } from '../providers/dataRepo'
import { BROWSER_UA, getJson, getText } from '../providers/util'
import { fredSeries } from './fred'
import { fetchBbk, fetchBoe, fetchBoj, fetchEurostat, fetchMof } from './macroIntl'
import {
  RRP_EXPECT,
  TGA_EXPECT,
  fetchFedSeries,
  fetchRrp,
  fetchTga,
  validatePoints
} from './macroSources'

// Macro series from official sources that need no key:
//   US Treasury (CSV), NY Fed Markets (JSON), BLS (JSON, v1) — tried FIRST for the yields, the federal funds rate,
//                                    the CPI and the unemployment rate: the original publishers, no key, no account
//   US Treasury FiscalData (TGA), NY Fed (reverse repo), Federal Reserve Board XML (M2, balance sheet, dollar index)
//                                  — also tried first (macroSources.ts), each answer validated before it is used; FRED is their fallback
//   FRED (St. Louis Fed)           — the fallback of the series above (fred.ts: API, graph CSV, ALFRED)
//   ECB Data Portal (CSV)          — euro area M2 / M3, Eurosystem balance sheet
//   Bank of Canada Valet (JSON)    — Canadian M2, policy rate, T-bill and benchmark bond yields
//   ECB Data Portal (CSV)          — also the euro area AAA yield curve, €STR, deposit rate, 10-year convergence yields
//   Bundesbank, Bank of England, Eurostat, Bank of Japan, Japan MOF — see macroIntl.ts
//   EIA (spot oil and natural gas) — half a megabyte a page: read by the robot of the data repository (dataRepo.ts)
// Each value becomes a flat candle (open = high = low = close) on its observation date. Money amounts are in
// units of currency (USD, EUR, CAD), yields in %. Composites (GLOBALM2, USNETLIQ, GLI) are worked out here from
// their parts, each part carried forward to the dates of the others.

type Source =
  | { kind: 'fred'; id: string; scale?: number }
  | { kind: 'ecb'; flow: string; key: string; scale?: number }
  | { kind: 'boc'; id: string; scale?: number }
  | { kind: 'bbk'; key: string; scale?: number }
  | { kind: 'boe'; code: string; scale?: number }
  | { kind: 'eurostat'; dataset: string; query: string; scale?: number }
  | { kind: 'boj'; db: string; code: string; scale?: number }
  | { kind: 'mof'; col: string; scale?: number }
  | { kind: 'robot'; id: string; scale?: number }

export interface MacroDef {
  symbol: string
  name: string
  unit: string // USD, EUR, CAD, %, index
  group: 'US' | 'Euro area' | 'Canada' | 'UK' | 'Japan' | 'Global' | 'FX'
  source?: Source
  composite?: true
}

// Euro area AAA government curve of the ECB (spot rates, Svensson model), one series per tenor
const ecbCurve = (symbol: string, tenor: string, label: string): MacroDef => ({
  symbol,
  name: `Euro area ${label} AAA government yield (ECB curve)`,
  unit: '%',
  group: 'Euro area',
  source: { kind: 'ecb', flow: 'YC', key: `B.U2.EUR.4F.G_N_A.SV_C_YM.SR_${tenor}` }
})
// 10-year yield "for convergence purposes" of a euro area country (monthly average, ECB)
const ecbLongTerm = (symbol: string, country: string, name: string): MacroDef => ({
  symbol,
  name: `${name} 10-year government yield (monthly average)`,
  unit: '%',
  group: 'Euro area',
  source: { kind: 'ecb', flow: 'IRS', key: `M.${country}.L.L40.CI.0000.EUR.N.Z` }
})
const bundCurve = (symbol: string, years: string): MacroDef => ({
  symbol,
  name: `Germany ${Number(years)}-year government yield (Bundesbank)`,
  unit: '%',
  group: 'Euro area',
  source: { kind: 'bbk', key: `D.I.ZST.ZI.EUR.S1311.B.A604.R${years}XX.R.A.A._Z._Z.A` }
})
const boe = (symbol: string, code: string, name: string): MacroDef => ({
  symbol,
  name,
  unit: '%',
  group: 'UK',
  source: { kind: 'boe', code }
})
const jgb = (symbol: string, years: number): MacroDef => ({
  symbol,
  name: `Japan ${years}-year government bond yield (Ministry of Finance)`,
  unit: '%',
  group: 'Japan',
  source: { kind: 'mof', col: `${years}yr` }
})

export const MACRO_SYMBOLS: MacroDef[] = [
  // United States
  {
    symbol: 'USM2',
    name: 'US M2 money supply (seasonally adjusted)',
    unit: 'USD',
    group: 'US',
    source: { kind: 'fred', id: 'M2SL', scale: 1e9 }
  },
  {
    symbol: 'USM1',
    name: 'US M1 money supply',
    unit: 'USD',
    group: 'US',
    source: { kind: 'fred', id: 'M1SL', scale: 1e9 }
  },
  {
    symbol: 'USCBBS',
    name: 'Federal Reserve total assets (balance sheet)',
    unit: 'USD',
    group: 'US',
    source: { kind: 'fred', id: 'WALCL', scale: 1e6 }
  },
  {
    symbol: 'USTGA',
    name: 'US Treasury General Account (TGA)',
    unit: 'USD',
    group: 'US',
    source: { kind: 'fred', id: 'WTREGEN', scale: 1e6 }
  },
  {
    symbol: 'USRRP',
    name: 'Fed overnight reverse repo (RRP)',
    unit: 'USD',
    group: 'US',
    source: { kind: 'fred', id: 'RRPONTSYD', scale: 1e9 }
  },
  {
    symbol: 'USNETLIQ',
    name: 'Fed net liquidity: balance sheet − TGA − reverse repo',
    unit: 'USD',
    group: 'US',
    composite: true
  },
  {
    symbol: 'US01M',
    name: 'US 1-month Treasury yield',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'DGS1MO' }
  },
  {
    symbol: 'US03M',
    name: 'US 3-month Treasury yield',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'DGS3MO' }
  },
  {
    symbol: 'US06M',
    name: 'US 6-month Treasury yield',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'DGS6MO' }
  },
  {
    symbol: 'US01Y',
    name: 'US 1-year Treasury yield',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'DGS1' }
  },
  {
    symbol: 'US02Y',
    name: 'US 2-year Treasury yield',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'DGS2' }
  },
  {
    symbol: 'US05Y',
    name: 'US 5-year Treasury yield',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'DGS5' }
  },
  {
    symbol: 'US10Y',
    name: 'US 10-year Treasury yield',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'DGS10' }
  },
  {
    symbol: 'US30Y',
    name: 'US 30-year Treasury yield',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'DGS30' }
  },
  {
    symbol: 'US10Y02Y',
    name: 'US 10-year minus 2-year yield spread',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'T10Y2Y' }
  },
  {
    symbol: 'USFFR',
    name: 'US effective federal funds rate',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'DFF' }
  },
  {
    symbol: 'USCPI',
    name: 'US consumer price index (CPI-U, 1982-84 = 100)',
    unit: 'index',
    group: 'US',
    source: { kind: 'fred', id: 'CPIAUCSL' }
  },
  {
    symbol: 'USUR',
    name: 'US unemployment rate',
    unit: '%',
    group: 'US',
    source: { kind: 'fred', id: 'UNRATE' }
  },
  {
    symbol: 'USDBROAD',
    name: 'Broad US dollar index (Fed, trade-weighted)',
    unit: 'index',
    group: 'US',
    source: { kind: 'fred', id: 'DTWEXBGS' }
  },
  {
    symbol: 'WTI',
    name: 'WTI crude oil, spot price per barrel (EIA)',
    unit: 'USD',
    group: 'US',
    source: { kind: 'robot', id: 'wti' }
  },
  {
    symbol: 'BRENT',
    name: 'Brent crude oil, spot price per barrel (EIA)',
    unit: 'USD',
    group: 'Global',
    source: { kind: 'robot', id: 'brent' }
  },
  {
    symbol: 'NATGAS',
    name: 'Natural gas, Henry Hub spot price per million BTU (EIA)',
    unit: 'USD',
    group: 'US',
    source: { kind: 'robot', id: 'natgas' }
  },
  // Euro area
  {
    symbol: 'EUM2',
    name: 'Euro area M2 money supply',
    unit: 'EUR',
    group: 'Euro area',
    source: { kind: 'ecb', flow: 'BSI', key: 'M.U2.Y.V.M20.X.1.U2.2300.Z01.E', scale: 1e6 }
  },
  {
    symbol: 'EUM3',
    name: 'Euro area M3 money supply',
    unit: 'EUR',
    group: 'Euro area',
    source: { kind: 'ecb', flow: 'BSI', key: 'M.U2.Y.V.M30.X.1.U2.2300.Z01.E', scale: 1e6 }
  },
  {
    symbol: 'EUCBBS',
    name: 'Eurosystem total assets (ECB balance sheet)',
    unit: 'EUR',
    group: 'Euro area',
    source: { kind: 'ecb', flow: 'ILM', key: 'W.U2.C.T000000.Z5.Z01', scale: 1e6 }
  },
  {
    symbol: 'EUDFR',
    name: 'ECB deposit facility rate',
    unit: '%',
    group: 'Euro area',
    source: { kind: 'ecb', flow: 'FM', key: 'D.U2.EUR.4F.KR.DFR.LEV' }
  },
  {
    symbol: 'EUESTR',
    name: 'Euro short-term rate (€STR)',
    unit: '%',
    group: 'Euro area',
    source: { kind: 'ecb', flow: 'EST', key: 'B.EU000A2X2A25.WT' }
  },
  ecbCurve('EU03M', '3M', '3-month'),
  ecbCurve('EU06M', '6M', '6-month'),
  ecbCurve('EU01Y', '1Y', '1-year'),
  ecbCurve('EU02Y', '2Y', '2-year'),
  ecbCurve('EU03Y', '3Y', '3-year'),
  ecbCurve('EU05Y', '5Y', '5-year'),
  ecbCurve('EU07Y', '7Y', '7-year'),
  ecbCurve('EU10Y', '10Y', '10-year'),
  ecbCurve('EU15Y', '15Y', '15-year'),
  ecbCurve('EU20Y', '20Y', '20-year'),
  ecbCurve('EU30Y', '30Y', '30-year'),
  {
    symbol: 'EU10YALL',
    name: 'Euro area 10-year yield, all governments (ECB curve)',
    unit: '%',
    group: 'Euro area',
    source: { kind: 'ecb', flow: 'YC', key: 'B.U2.EUR.4F.G_N_C.SV_C_YM.SR_10Y' }
  },
  bundCurve('DE02Y', '02'),
  bundCurve('DE10Y', '10'),
  bundCurve('DE30Y', '30'),
  ecbLongTerm('DE10YM', 'DE', 'Germany'),
  ecbLongTerm('FR10YM', 'FR', 'France'),
  ecbLongTerm('IT10YM', 'IT', 'Italy'),
  ecbLongTerm('ES10YM', 'ES', 'Spain'),
  {
    symbol: 'EUHICP',
    name: 'Euro area HICP inflation, annual rate (Eurostat)',
    unit: '%',
    group: 'Euro area',
    source: {
      kind: 'eurostat',
      dataset: 'prc_hicp_minr',
      query: 'geo=EA&unit=RCH_A&coicop18=TOTAL'
    }
  },
  // United Kingdom (Bank of England database): gilt zero-coupon yields, nominal and real
  boe('GBBANK', 'IUDBEDR', 'Bank of England Bank Rate'),
  boe('GBSONIA', 'IUDSOIA', 'Sterling overnight index average (SONIA)'),
  boe('GB05Y', 'IUDSNZC', 'UK 5-year gilt yield (nominal zero coupon)'),
  boe('GB10Y', 'IUDMNZC', 'UK 10-year gilt yield (nominal zero coupon)'),
  boe('GB20Y', 'IUDLNZC', 'UK 20-year gilt yield (nominal zero coupon)'),
  boe('GB05YR', 'IUDSRZC', 'UK 5-year real gilt yield (zero coupon)'),
  boe('GB10YR', 'IUDMRZC', 'UK 10-year real gilt yield (zero coupon)'),
  boe('GB20YR', 'IUDLRZC', 'UK 20-year real gilt yield (zero coupon)'),
  boe('GB10YBE', 'IUDMIZC', 'UK 10-year implied inflation (gilts)'),
  // Japan
  {
    symbol: 'JPCALL',
    name: 'Japan uncollateralized overnight call rate (Bank of Japan)',
    unit: '%',
    group: 'Japan',
    source: { kind: 'boj', db: 'FM01', code: 'STRDCLUCON' }
  },
  jgb('JP02Y', 2),
  jgb('JP05Y', 5),
  jgb('JP10Y', 10),
  jgb('JP30Y', 30),
  // Canada
  {
    symbol: 'CAPOLICY',
    name: 'Bank of Canada policy rate (overnight target)',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'V39079' }
  },
  {
    symbol: 'CAM2',
    name: 'Canada M2 money supply (gross, seasonally adjusted)',
    unit: 'CAD',
    group: 'Canada',
    source: { kind: 'boc', id: 'V41552796', scale: 1e6 }
  },
  {
    symbol: 'CA01M',
    name: 'Canada 1-month T-bill yield',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'V80691342' }
  },
  {
    symbol: 'CA03M',
    name: 'Canada 3-month T-bill yield',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'V80691344' }
  },
  {
    symbol: 'CA06M',
    name: 'Canada 6-month T-bill yield',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'V80691345' }
  },
  {
    symbol: 'CA01Y',
    name: 'Canada 1-year T-bill yield',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'V80691346' }
  },
  {
    symbol: 'CA02Y',
    name: 'Canada 2-year benchmark bond yield',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'BD.CDN.2YR.DQ.YLD' }
  },
  {
    symbol: 'CA03Y',
    name: 'Canada 3-year benchmark bond yield',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'BD.CDN.3YR.DQ.YLD' }
  },
  {
    symbol: 'CA05Y',
    name: 'Canada 5-year benchmark bond yield',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'BD.CDN.5YR.DQ.YLD' }
  },
  {
    symbol: 'CA07Y',
    name: 'Canada 7-year benchmark bond yield',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'BD.CDN.7YR.DQ.YLD' }
  },
  {
    symbol: 'CA10Y',
    name: 'Canada 10-year benchmark bond yield',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'BD.CDN.10YR.DQ.YLD' }
  },
  {
    symbol: 'CA30Y',
    name: 'Canada long-term benchmark bond yield',
    unit: '%',
    group: 'Canada',
    source: { kind: 'boc', id: 'BD.CDN.LONG.DQ.YLD' }
  },
  // Exchange rates used by the composites
  // (ECB reference rates, key-free, since 1999; the symbols keep their old names so saved charts still open)
  {
    symbol: 'EURUSD.FED',
    name: 'US dollars per euro (ECB reference rate)',
    unit: 'USD',
    group: 'FX',
    source: { kind: 'ecb', flow: 'EXR', key: 'D.USD.EUR.SP00.A' }
  },
  {
    symbol: 'EURCAD.ECB',
    name: 'Canadian dollars per euro (ECB reference rate)',
    unit: 'CAD',
    group: 'FX',
    source: { kind: 'ecb', flow: 'EXR', key: 'D.CAD.EUR.SP00.A' }
  },
  {
    symbol: 'USDCAD.FED',
    name: 'Canadian dollars per US dollar (from the ECB reference rates)',
    unit: 'CAD',
    group: 'FX',
    composite: true
  },
  // Composites
  {
    symbol: 'GLOBALM2',
    name: 'M2 of the US, the euro area and Canada, in US dollars',
    unit: 'USD',
    group: 'Global',
    composite: true
  },
  {
    symbol: 'GLI',
    name: 'Liquidity: Fed net liquidity + Eurosystem balance sheet, in US dollars',
    unit: 'USD',
    group: 'Global',
    composite: true
  }
]

const TTL_MS = 6 * 3600_000
// How often a series is read again: its own publication rhythm (a monthly series does not change every six hours)
const TTL_BY_SYMBOL: Record<string, number> = {
  USM2: 24 * 3600_000,
  USM1: 24 * 3600_000,
  USCBBS: 3 * 24 * 3600_000,
  USDBROAD: 12 * 3600_000,
  USCPI: 24 * 3600_000, // 4 requests each, 25 a day at the BLS without a key
  USUR: 24 * 3600_000,
  CAM2: 24 * 3600_000,
  EUM2: 24 * 3600_000,
  EUM3: 24 * 3600_000,
  EUHICP: 24 * 3600_000,
  DE10YM: 24 * 3600_000,
  FR10YM: 24 * 3600_000,
  IT10YM: 24 * 3600_000,
  ES10YM: 24 * 3600_000
}
const ttlOf = (symbol: string): number => TTL_BY_SYMBOL[symbol] ?? TTL_MS
const cache = new Map<string, { at: number; points: Point[] }>()
const inflight = new Map<string, Promise<Point[]>>()
const failedAt = new Map<string, number>()
const FAIL_MS = 3 * 60_000 // a publisher that does not answer costs two minutes: not at every opening of the chart

type Point = { time: number; value: number } // time in seconds (UTC midnight of the observation date)

const dayOf = (iso: string): number | null => {
  // 2026-10-01, 2026-10 (monthly ECB), 2026-W40 (weekly ECB)
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000
  m = /^(\d{4})-(\d{2})$/.exec(iso)
  if (m) return Date.UTC(+m[1], +m[2] - 1, 1) / 1000
  m = /^(\d{4})-W(\d{2})$/.exec(iso)
  if (m) {
    // ISO week: the Monday of that week
    const jan4 = Date.UTC(+m[1], 0, 4)
    const dow = (new Date(jan4).getUTCDay() + 6) % 7
    return (jan4 - dow * 86400_000 + (+m[2] - 1) * 7 * 86400_000) / 1000
  }
  return null
}

function parseCsv(text: string): string[][] {
  // simple CSV: quoted fields may hold commas
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map((line) => {
      const out: string[] = []
      let cur = ''
      let q = false
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (q) {
          if (ch === '"' && line[i + 1] === '"') {
            cur += '"'
            i++
          } else if (ch === '"') q = false
          else cur += ch
        } else if (ch === '"') q = true
        else if (ch === ',') {
          out.push(cur)
          cur = ''
        } else cur += ch
      }
      out.push(cur)
      return out
    })
}

// Free statistics servers are slow or picky: a longer timeout, one more try, and the headers of a browser (the Bank of
// Canada answers 403 to a request that says nothing about who sends it)
const BROWSER_HEADERS = {
  'User-Agent': BROWSER_UA,
  Accept: 'application/json, text/csv, */*;q=0.8',
  'Accept-Language': 'en-CA,en;q=0.9'
}
async function twice<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch {
    await new Promise((r) => setTimeout(r, 1500))
    return run()
  }
}

// ---- Direct publishers (no key). They are tried before FRED for the series FRED only relays. ----
type Alt =
  | { kind: 'treasury'; cols: string[]; spread?: boolean }
  | { kind: 'effr' }
  | { kind: 'bls'; id: string }
  | { kind: 'tga' }
  | { kind: 'rrp' }
  | { kind: 'fed'; symbol: string; fredFirst?: boolean }
const ALT: Record<string, Alt> = {
  USTGA: { kind: 'tga' }, // Treasury FiscalData, daily closing balance
  USRRP: { kind: 'rrp' }, // New York Fed, overnight operations
  USM2: { kind: 'fed', symbol: 'USM2' }, // Federal Reserve Board XML (H.6, H.4.1, H.10)
  USM1: { kind: 'fed', symbol: 'USM1' },
  USCBBS: { kind: 'fed', symbol: 'USCBBS', fredFirst: true }, // a 9 MB zip for one weekly series: 30 KB at FRED
  USDBROAD: { kind: 'fed', symbol: 'USDBROAD' },
  US01M: { kind: 'treasury', cols: ['1mo'] },
  US03M: { kind: 'treasury', cols: ['3mo'] },
  US06M: { kind: 'treasury', cols: ['6mo'] },
  US01Y: { kind: 'treasury', cols: ['1yr'] },
  US02Y: { kind: 'treasury', cols: ['2yr'] },
  US05Y: { kind: 'treasury', cols: ['5yr'] },
  US10Y: { kind: 'treasury', cols: ['10yr'] },
  US30Y: { kind: 'treasury', cols: ['30yr'] },
  US10Y02Y: { kind: 'treasury', cols: ['10yr', '2yr'], spread: true },
  USFFR: { kind: 'effr' },
  USCPI: { kind: 'bls', id: 'CUSR0000SA0' }, // CPI-U, all items, seasonally adjusted (same series as FRED CPIAUCSL)
  USUR: { kind: 'bls', id: 'LNS14000000' } // unemployment rate, seasonally adjusted (same series as FRED UNRATE)
}

// US Treasury daily par yield curve: one CSV per year. Past years never change: they are read once and stored. The
// current year is read again every few hours.
const TREASURY_FIRST_YEAR = 1990
const treasuryYears = new Map<string, { at: number; rows: Map<number, Record<string, number>> }>()
const treasuryInflight = new Map<string, Promise<Map<number, Record<string, number>>>>()

const colKey = (h: string): string => h.toLowerCase().replace(/[\s"]/g, '') // "10 Yr" -> "10yr", "1 Mo" -> "1mo"

// 'nominal' = daily par yield curve, 'real' = daily real (TIPS) yield curve. Their difference is the breakeven
// inflation rate, which is why both are read here.
export type TreasuryCurve = 'nominal' | 'real'
const TREASURY_TYPE: Record<TreasuryCurve, string> = {
  nominal: 'daily_treasury_yield_curve',
  real: 'daily_treasury_real_yield_curve'
}
export const TREASURY_REAL_FIRST_YEAR = 2003 // the real curve starts in January 2003

function treasuryYear(
  year: number,
  curve: TreasuryCurve = 'nominal'
): Promise<Map<number, Record<string, number>>> {
  const id = `${curve}|${year}`
  const running = treasuryInflight.get(id)
  if (running) return running
  const job = treasuryYearLoad(year, curve).finally(() => treasuryInflight.delete(id))
  treasuryInflight.set(id, job)
  return job
}

async function treasuryYearLoad(
  year: number,
  curve: TreasuryCurve
): Promise<Map<number, Record<string, number>>> {
  const id = `${curve}|${year}`
  const hit = treasuryYears.get(id)
  const past = year < new Date().getUTCFullYear()
  if (hit && (past || Date.now() - hit.at < TTL_MS)) return hit.rows
  const stored = past ? kvGet<[number, Record<string, number>][]>(`treasury:${id}`) : undefined
  if (stored) {
    const rows = new Map(stored)
    treasuryYears.set(id, { at: Date.now(), rows })
    return rows
  }
  const url = `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all?type=${TREASURY_TYPE[curve]}&field_tdr_date_value=${year}&page&_format=csv`
  const rows = parseCsv(await twice(() => getText(url, { headers: BROWSER_HEADERS }, 45_000)))
  const head = (rows[0] ?? []).map(colKey)
  if (rows.length < 2 || head[0] !== 'date')
    throw new Error(`The US Treasury answer for ${year} is not the yield curve table`)
  const out = new Map<number, Record<string, number>>()
  for (const r of rows.slice(1)) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((r[0] ?? '').trim())
    if (!m) continue
    const t = Date.UTC(+m[3], +m[1] - 1, +m[2]) / 1000
    const rec: Record<string, number> = {}
    head.forEach((h, i) => {
      const v = Number(r[i])
      if (i > 0 && r[i] !== '' && Number.isFinite(v)) rec[h] = v
    })
    out.set(t, rec)
  }
  treasuryYears.set(id, { at: Date.now(), rows: out })
  if (past) kvSet(`treasury:${id}`, [...out])
  return out
}

export async function treasuryTable(
  fromYear: number,
  curve: TreasuryCurve = 'nominal'
): Promise<Map<number, Record<string, number>>> {
  const all = new Map<number, Record<string, number>>()
  const years: number[] = []
  const first = Math.max(
    curve === 'real' ? TREASURY_REAL_FIRST_YEAR : TREASURY_FIRST_YEAR,
    fromYear
  )
  for (let y = first; y <= new Date().getUTCFullYear(); y++) years.push(y)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < years.length) {
      const y = years[next++]
      try {
        for (const [t, rec] of await treasuryYear(y, curve)) all.set(t, rec)
      } catch (e) {
        // an old year that does not answer leaves a hole until the next time; without the current one there is no curve
        if (y >= years[years.length - 1]) throw e
        console.warn(`[macro] Treasury ${curve} ${y}:`, e instanceof Error ? e.message : e)
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  return all
}

async function fetchTreasury(
  a: Extract<Alt, { kind: 'treasury' }>,
  fromYear = TREASURY_FIRST_YEAR
): Promise<Point[]> {
  const table = await treasuryTable(fromYear)
  const out: Point[] = []
  for (const [time, rec] of table) {
    if (a.spread) {
      if (rec[a.cols[0]] !== undefined && rec[a.cols[1]] !== undefined)
        out.push({ time, value: Math.round((rec[a.cols[0]] - rec[a.cols[1]]) * 100) / 100 })
    } else if (rec[a.cols[0]] !== undefined) out.push({ time, value: rec[a.cols[0]] })
  }
  return out.sort((x, y) => x.time - y.time)
}

// Effective federal funds rate published by the New York Fed (since 2016; before that only FRED has it)
async function fetchEffr(): Promise<Point[]> {
  const end = new Date().toISOString().slice(0, 10)
  const json = (await twice(() =>
    getJson(
      `https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=2016-03-01&endDate=${end}`,
      { headers: BROWSER_HEADERS },
      45_000
    )
  )) as {
    refRates?: { effectiveDate?: string; percentRate?: number }[]
  }
  if (!Array.isArray(json.refRates)) throw new Error('The New York Fed answer has no refRates')
  const out: Point[] = []
  for (const r of json.refRates) {
    const t = dayOf(r.effectiveDate ?? '')
    if (t !== null && Number.isFinite(r.percentRate))
      out.push({ time: t, value: r.percentRate as number })
  }
  return out.sort((a, b) => a.time - b.time)
}

// Bureau of Labor Statistics public API v1: no key, 10 years per request, 25 requests a day
async function fetchBls(id: string): Promise<Point[]> {
  const out: Point[] = []
  const thisYear = new Date().getUTCFullYear()
  for (let from = 1990; from <= thisYear; from += 10) {
    const json = (await twice(() =>
      getJson(
        'https://api.bls.gov/publicAPI/v1/timeseries/data/',
        {
          method: 'POST',
          headers: { ...BROWSER_HEADERS, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            seriesid: [id],
            startyear: String(from),
            endyear: String(Math.min(thisYear, from + 9))
          })
        },
        45_000
      )
    )) as {
      status?: string
      message?: string[]
      Results?: { series?: { data?: { year?: string; period?: string; value?: string }[] }[] }
    }
    if (json.status !== 'REQUEST_SUCCEEDED')
      throw new Error(`BLS: ${(json.message ?? []).join(' ') || json.status || 'no answer'}`)
    for (const d of json.Results?.series?.[0]?.data ?? []) {
      const m = /^M(\d{2})$/.exec(d.period ?? '')
      const v = Number(d.value)
      if (m && Number(m[1]) <= 12 && Number.isFinite(v))
        out.push({ time: Date.UTC(Number(d.year), Number(m[1]) - 1, 1) / 1000, value: v })
    }
  }
  const seen = new Set<number>()
  return out.filter((p) => !seen.has(p.time) && seen.add(p.time)).sort((a, b) => a.time - b.time)
}

async function fetchAlt(a: Alt, prev?: Point[]): Promise<Point[]> {
  // Treasury: with a stored copy, only the last two years are read again and spliced onto it
  if (a.kind === 'treasury' && prev && prev.length > 0) {
    const fromYear = new Date(prev[prev.length - 1].time * 1000).getUTCFullYear() - 1
    const fresh = await fetchTreasury(a, fromYear)
    if (fresh.length > 0) {
      const cut = fresh[0].time
      return [...prev.filter((p) => p.time < cut), ...fresh]
    }
  }
  if (a.kind === 'tga') return validatePoints(await fetchTga(prev), TGA_EXPECT) // millions of USD, like FRED
  if (a.kind === 'rrp') {
    // the New York Fed gives USD, FRED billions: the stored copy is brought to USD to be extended, then back
    const usd = await fetchRrp(prev?.map((p) => ({ time: p.time, value: p.value * 1e9 })))
    return validatePoints(usd, RRP_EXPECT).map((p) => ({ time: p.time, value: p.value / 1e9 }))
  }
  if (a.kind === 'fed') return fetchFedSeries(a.symbol, prev) // already in the unit of the FRED series
  const pts =
    a.kind === 'treasury'
      ? await fetchTreasury(a)
      : a.kind === 'effr'
        ? await fetchEffr()
        : await fetchBls(a.id)
  if (pts.length === 0) throw new Error('empty answer')
  return pts
}

// FRED: the shared client (fred.ts), with its own fallbacks; here it is only the fallback of the original publishers
const fetchFred = async (id: string): Promise<Point[]> =>
  (await fredSeries(id)).map((p) => ({ time: p.t, value: p.v }))

async function fetchEcb(flow: string, key: string): Promise<Point[]> {
  const rows = parseCsv(
    await twice(() =>
      getText(
        `https://data-api.ecb.europa.eu/service/data/${flow}/${key}?format=csvdata&detail=dataonly`,
        { headers: BROWSER_HEADERS },
        60_000
      )
    )
  )
  const head = rows[0] ?? []
  const ti = head.indexOf('TIME_PERIOD')
  const vi = head.indexOf('OBS_VALUE')
  if (ti < 0 || vi < 0)
    throw new Error(`The ECB answer for ${flow}.${key} has no TIME_PERIOD / OBS_VALUE`)
  // the key rates are published ahead, up to the next decision: only the days already reached are kept
  const today = Date.now() / 1000
  const out: Point[] = []
  for (const r of rows.slice(1)) {
    const t = dayOf(r[ti])
    const v = Number(r[vi])
    if (t !== null && t <= today && r[vi] !== '' && Number.isFinite(v))
      out.push({ time: t, value: v })
  }
  return out.sort((a, b) => a.time - b.time)
}

async function fetchBoc(id: string): Promise<Point[]> {
  const json = (await twice(() =>
    getJson(
      `https://www.bankofcanada.ca/valet/observations/${encodeURIComponent(id)}/json?start_date=1990-01-01`,
      { headers: BROWSER_HEADERS },
      60_000
    )
  )) as {
    observations?: Record<string, unknown>[]
  }
  if (!Array.isArray(json.observations))
    throw new Error(`The Bank of Canada answer for ${id} has no observations`)
  const out: Point[] = []
  for (const o of json.observations) {
    const t = typeof o.d === 'string' ? dayOf(o.d) : null
    const cell = o[id] as { v?: unknown } | undefined
    const v = Number(cell?.v)
    if (t !== null && cell?.v !== undefined && cell.v !== '' && Number.isFinite(v))
      out.push({ time: t, value: v })
  }
  return out.sort((a, b) => a.time - b.time)
}

const fetchRobot = async (id: string): Promise<Point[]> =>
  (await robotSeries(id)).map(({ t, values: [value] }) => ({ time: t, value }))

async function load(def: MacroDef, prev?: Point[]): Promise<Point[]> {
  const s = def.source
  if (!s) throw new Error(`${def.symbol} is not a stored series`)
  let raw: Point[]
  if (s.kind === 'fred') {
    // the original publisher first (no key); FRED, with or without a key, when it does not answer
    const alt = ALT[def.symbol]
    let direct: Point[] | null = null
    if (alt?.kind === 'fed' && alt.fredFirst)
      direct = await fetchFred(s.id)
        .then((p) => (p.length > 0 ? p : null))
        .catch(() => null)
    if (alt && !direct) {
      try {
        direct = await fetchAlt(alt, prev && prev.length > 0 ? rescale(prev, s.scale) : undefined)
      } catch (e) {
        console.warn(
          `[macro] ${def.symbol}: direct source failed, falling back to FRED:`,
          e instanceof Error ? e.message : e
        )
      }
    }
    raw = direct ?? (await fetchFred(s.id))
  } else
    raw =
      s.kind === 'ecb'
        ? await fetchEcb(s.flow, s.key)
        : s.kind === 'boc'
          ? await fetchBoc(s.id)
          : s.kind === 'bbk'
            ? await fetchBbk(s.key)
            : s.kind === 'boe'
              ? await fetchBoe(s.code)
              : s.kind === 'eurostat'
                ? await fetchEurostat(s.dataset, s.query)
                : s.kind === 'boj'
                  ? await fetchBoj(s.db, s.code)
                  : s.kind === 'robot'
                    ? await fetchRobot(s.id)
                    : await fetchMof(s.col)
  const k = s.scale ?? 1
  return k === 1 ? raw : raw.map((p) => ({ time: p.time, value: p.value * k }))
}

// Local copy in the market data database: a restart (or no network) does not mean downloading thirty years of
// history again.
// Settings > Database > Recompute: the composites are worked out again from their parts at the next read
// (the parts stay cached)
export async function forgetComposites(): Promise<void> {
  for (const d of MACRO_SYMBOLS.filter((x) => x.composite)) {
    cache.delete(d.symbol)
    kvDelete(`macro:${d.symbol}`)
  }
}

async function readDisk(key: string): Promise<{ at: number; points: Point[] } | null> {
  const raw = kvGet<{ at?: number; points?: Point[] }>(`macro:${key}`)
  if (!raw || typeof raw.at !== 'number' || !Array.isArray(raw.points) || raw.points.length === 0)
    return null
  return { at: raw.at, points: raw.points }
}
async function writeDisk(key: string, at: number, points: Point[]): Promise<void> {
  kvSet(`macro:${key}`, { at, points })
}
// stored points carry the scale already (money series): bring them back to the publisher's unit for splicing
const rescale = (points: Point[], scale = 1): Point[] =>
  scale === 1 ? points : points.map((p) => ({ time: p.time, value: p.value / scale }))

async function series(symbol: string): Promise<Point[]> {
  const key = symbol.toUpperCase()
  const points = await readSeries(key)
  const at = cache.get(key)?.at
  if (at !== undefined && (failedAt.get(key) ?? 0) > at) servedOld(at)
  return points
}
async function readSeries(key: string): Promise<Point[]> {
  let hit = cache.get(key)
  if (!hit) {
    const disk = await readDisk(key)
    if (disk) {
      hit = disk
      cache.set(key, disk)
    }
  }
  if (hit && Date.now() - hit.at < ttlOf(key)) return hit.points
  if (hit && Date.now() - (failedAt.get(key) ?? 0) < FAIL_MS) return hit.points
  const running = inflight.get(key)
  if (running) return running
  const def = MACRO_SYMBOLS.find((d) => d.symbol === key)
  if (!def) throw new Error(`Unknown macro symbol: ${key}`)
  const job = (async (): Promise<Point[]> => {
    try {
      const points = def.composite ? await composite(key) : await load(def, hit?.points)
      if (points.length === 0) throw new Error(`No data for ${key}`)
      cache.set(key, { at: Date.now(), points })
      void writeDisk(key, Date.now(), points)
      return points
    } catch (e) {
      failedAt.set(key, Date.now())
      if (hit) return hit.points // the last values we had, rather than nothing
      throw e
    } finally {
      inflight.delete(key)
    }
  })()
  inflight.set(key, job)
  return job
}

// The value of a series on each of `dates`, carried forward from its last observation (at most maxGapDays old)
function asOf(points: Point[], dates: number[], maxGapDays: number): (number | null)[] {
  const out: (number | null)[] = []
  let j = -1
  for (const d of dates) {
    while (j + 1 < points.length && points[j + 1].time <= d) j++
    out.push(j >= 0 && d - points[j].time <= maxGapDays * 86400 ? points[j].value : null)
  }
  return out
}

async function composite(symbol: string): Promise<Point[]> {
  if (symbol === 'USNETLIQ') {
    const [bs, tga, rrp] = await Promise.all([series('USCBBS'), series('USTGA'), series('USRRP')])
    const dates = bs.map((p) => p.time) // weekly (Wednesday): the TGA and the reverse repo are daily, read on those days
    const g = asOf(tga, dates, 10)
    const r = asOf(rrp, dates, 10)
    return dates.flatMap((t, i) =>
      g[i] === null ? [] : [{ time: t, value: bs[i].value - (g[i] as number) - (r[i] ?? 0) }]
    )
  }
  if (symbol === 'USDCAD.FED') {
    const [eurcad, eurusd] = await Promise.all([series('EURCAD.ECB'), series('EURUSD.FED')])
    const u = asOf(
      eurusd,
      eurcad.map((p) => p.time),
      0
    )
    return eurcad.flatMap((p, i) =>
      u[i] ? [{ time: p.time, value: p.value / (u[i] as number) }] : []
    )
  }
  if (symbol === 'GLOBALM2') {
    const [us, eu, ca, eurusd, usdcad] = await Promise.all([
      series('USM2'),
      series('EUM2'),
      series('CAM2'),
      series('EURUSD.FED'),
      series('USDCAD.FED')
    ])
    const dates = us.map((p) => p.time) // monthly
    const e = asOf(eu, dates, 62)
    const c = asOf(ca, dates, 62)
    const fx1 = asOf(eurusd, dates, 15)
    const fx2 = asOf(usdcad, dates, 15)
    return dates.flatMap((t, i) =>
      e[i] === null || c[i] === null || fx1[i] === null || fx2[i] === null
        ? []
        : [
            {
              time: t,
              value:
                us[i].value +
                (e[i] as number) * (fx1[i] as number) +
                (c[i] as number) / (fx2[i] as number)
            }
          ]
    )
  }
  if (symbol === 'GLI') {
    const [net, ecb, eurusd] = await Promise.all([
      series('USNETLIQ'),
      series('EUCBBS'),
      series('EURUSD.FED')
    ])
    const dates = net.map((p) => p.time)
    const e = asOf(ecb, dates, 10)
    const fx = asOf(eurusd, dates, 15)
    return dates.flatMap((t, i) =>
      e[i] === null || fx[i] === null
        ? []
        : [{ time: t, value: net[i].value + (e[i] as number) * (fx[i] as number) }]
    )
  }
  throw new Error(`Unknown composite: ${symbol}`)
}

// Used by the macro panel (yield curves): one macro series, from the same cache as the charts
export const macroSeries = (symbol: string): Promise<Point[]> => series(symbol)

export async function macroCandles(symbol: string): Promise<Candle[]> {
  const points = await series(symbol)
  return points.map((p) => ({
    time: p.time,
    open: p.value,
    high: p.value,
    low: p.value,
    close: p.value,
    volume: 0
  }))
}
