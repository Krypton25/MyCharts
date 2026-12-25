// "Recession risk" section of the macro panel: a few classic warning signals per region, each with its threshold,
// and the past recessions drawn as grey zones under their history. Data from main/macro/recession.ts.

import { EDITION } from './edition'

export type RecessionSignalId = 'sahm' | 'cmdi' | 'stress' | 'bci' | 'cli' | 'claims'

export interface RecessionSeries {
  id: RecessionSignalId
  points: { t: number; v: number }[] // oldest first; empty when the source did not answer
  at?: number // when these points were fetched (ms); older than now when they come from the stored copy
  error?: string // the sources failed (the points, if any, are the stored copy)
}

export interface RecessionTable {
  country: string
  series: RecessionSeries[]
}

export type RecessionResponse = { ok: true; table: RecessionTable } | { ok: false; error: string }

// Which side of the threshold is the warning
export type Danger = 'above' | 'below'

export interface RecessionSignal {
  id: RecessionSignalId
  label: string
  unit: string // written after the value
  threshold: number
  thresholdHigh?: number // a band (financial stress: 0.2 to 0.4): above `threshold` = watch, above this one = alarm
  danger: Danger
  about: string // how to read it (tooltip of the tile and of the chart)
  source: string
}

export interface RecessionRegion {
  signals: RecessionSignal[] // in the order of the tiles and charts
  missing: { label: string; why: string }[] // signals of the US set that this region does not publish for free
  recessions: [string, string][] // start and end months (YYYY-MM), inclusive
  recessionSource: string
}

const sahm = (threshold: number, why: string, source: string): RecessionSignal => ({
  id: 'sahm',
  label: 'Sahm rule',
  unit: ' pt',
  threshold,
  danger: 'above',
  about: `3-month average of the unemployment rate minus its lowest 3-month average of the previous 12 months. Unemployment rises slowly at first, then fast: crossing the line has marked the start of past recessions. Threshold ${threshold.toFixed(2)} pt for this region: ${why}`,
  source
})

// New York Fed, Corporate Bond Market Distress Index, high-yield part. The lines are read on its own history (2005-2026):
// above 0.42 one week in seven, above 0.6 one in twenty
const cmdi = (label: string, note = ''): RecessionSignal => ({
  id: 'cmdi',
  label,
  unit: '',
  threshold: 0.4,
  thresholdHigh: 0.6,
  danger: 'above',
  about: `How hard it is for risky US companies to borrow on the bond market: prices, volumes, spreads and new issues put together by the New York Fed, from 0 (easy) to 1, each week since 2005. Usual: 0.1 to 0.3. Above 0.4 lenders are nervous; above 0.6 the market barely works (2008 and 2009: 0.78, spring 2020: 0.61).${note}`,
  source: 'New York Fed (Corporate Bond Market Distress Index)'
})

const stress = (area: string, note = ''): RecessionSignal => ({
  id: 'stress',
  label: 'Financial stress (CISS)',
  unit: '',
  threshold: 0.2,
  thresholdHigh: 0.4,
  danger: 'above',
  about: `ECB Composite Indicator of Systemic Stress for ${area}, from 0 (calm) to 1: it combines credit spreads, bond, money, equity and currency markets, and rises when they come under strain together (so it covers what the price of credit says). Calm years: below 0.1. Above 0.2 markets are tense; above 0.4 is crisis level (2008: 0.8, euro crisis 2011: 0.6, March 2020: 0.5).${note}`,
  source: 'ECB Data Portal (CISS)'
})

const bci: RecessionSignal = {
  id: 'bci',
  label: 'Business confidence',
  unit: '',
  threshold: 100,
  danger: 'below',
  about:
    'OECD business confidence (manufacturing surveys, amplitude adjusted, 100 = long-term average). It is the free stand-in for the composite PMI (whose 50 line it mirrors): S&P Global PMIs are not free. Below 100 more firms see activity shrinking than growing; deep and lasting falls come with recessions.',
  source: 'OECD (MEI business tendency surveys)'
}

const cli = (note = ''): RecessionSignal => ({
  id: 'cli',
  label: 'OECD leading indicator',
  unit: '',
  threshold: 100,
  danger: 'below',
  about: `OECD composite leading indicator: built to turn 6 to 9 months before the economy. 100 = trend growth. Below 100 and falling = slowdown ahead; the direction matters as much as the level.${note}`,
  source: 'OECD (composite leading indicators)'
})

const claims: RecessionSignal = {
  id: 'claims',
  label: 'Initial claims',
  unit: '%',
  threshold: 20,
  danger: 'above',
  about:
    'New unemployment insurance claims, 4-week average, change over 12 months (the comparison with the same weeks of last year removes the seasons). Layoffs show up here first, every week: a rise above +20% has come with every recession since 1970.',
  source: 'US Department of Labor, weekly initial claims'
}

const NO_CLAIMS = {
  label: 'Initial claims',
  why: 'No weekly count of new unemployment claims is published for free in this region: the Sahm rule covers the labour market.'
}
const NO_HY = {
  label: 'High-yield credit',
  why: 'No free index of the high-yield corporate bonds exists for this market.'
}

const ALL_REGIONS: Record<string, RecessionRegion> = {
  us: {
    signals: [
      sahm(
        0.5,
        "Claudia Sahm's original calibration: every recession since 1970 crossed it, with one false alarm in 2024 (immigration swelled the labour force).",
        'OECD (harmonised unemployment rate, from BLS)'
      ),
      cmdi('High-yield stress'),
      stress('the United States'),
      bci,
      cli(),
      claims
    ],
    missing: [],
    recessions: [
      ['1960-04', '1961-02'],
      ['1969-12', '1970-11'],
      ['1973-11', '1975-03'],
      ['1980-01', '1980-07'],
      ['1981-07', '1982-11'],
      ['1990-07', '1991-03'],
      ['2001-03', '2001-11'],
      ['2007-12', '2009-06'],
      ['2020-02', '2020-04']
    ],
    recessionSource: 'NBER business cycle dates'
  },
  eu: {
    signals: [
      sahm(
        0.3,
        'European unemployment moves slowly (job protection, short-time work), so 0.5 comes too late; 0.3 catches 2008, 2011 and 2020 with few false alarms.',
        'Eurostat (unemployment rate, euro area)'
      ),
      stress('the euro area'),
      bci,
      cli(' For the euro area the OECD publishes the indicator of its four largest economies.')
    ],
    missing: [NO_HY, NO_CLAIMS],
    recessions: [
      ['1974-07', '1975-03'],
      ['1980-01', '1982-09'],
      ['1992-01', '1993-09'],
      ['2008-01', '2009-06'],
      ['2011-07', '2013-03'],
      ['2019-10', '2020-06']
    ],
    recessionSource: 'CEPR euro area business cycle dates'
  },
  uk: {
    signals: [
      sahm(
        0.4,
        'the UK labour market is flexible but the survey is noisy and published with delay; 0.4 caught 1990, 2008 and 2020.',
        'OECD (harmonised unemployment rate, from ONS)'
      ),
      stress('the United Kingdom'),
      bci,
      cli()
    ],
    missing: [NO_HY, NO_CLAIMS],
    recessions: [
      ['1974-09', '1975-08'],
      ['1979-06', '1981-05'],
      ['1990-05', '1992-03'],
      ['2008-05', '2010-01'],
      ['2020-02', '2020-04']
    ],
    recessionSource: 'ECRI business cycle dates'
  },
  jp: {
    signals: [
      sahm(
        0.3,
        'Japanese unemployment barely moves (firms keep staff and cut hours), so even small rises matter; 0.3 caught 1998, 2008 and 2020.',
        'OECD (harmonised unemployment rate)'
      ),
      bci,
      cli()
    ],
    missing: [
      NO_HY,
      {
        label: 'Financial stress (CISS)',
        why: 'The ECB computes its stress index for the euro area, the US, the UK and China, not for Japan.'
      },
      NO_CLAIMS
    ],
    recessions: [
      ['1973-11', '1975-03'],
      ['1980-02', '1983-02'],
      ['1985-06', '1986-11'],
      ['1991-02', '1993-10'],
      ['1997-05', '1999-01'],
      ['2000-11', '2002-01'],
      ['2008-02', '2009-03'],
      ['2012-03', '2012-11'],
      ['2018-10', '2020-05']
    ],
    recessionSource: 'Cabinet Office (ESRI) business cycle dates'
  },
  ca: {
    signals: [
      sahm(
        0.6,
        'Canadian unemployment swings more than the American one (resources, seasonal work), so 0.5 gives false alarms; 0.6 kept 1981, 1990, 2008 and 2020.',
        'OECD (harmonised unemployment rate, from Statistics Canada)'
      ),
      cmdi(
        'US high-yield stress (proxy)',
        ' Canada has no such index (the Canadian market is small: riskier Canadian firms mostly borrow in the US market, so the US one is the one that moves their cost of credit). The Bank of Canada stopped its corporate paper rates in 2018.'
      ),
      stress(
        'the United States',
        ' The ECB does not compute it for Canada: the US one stands in (same reasoning as for high-yield credit).'
      ),
      bci,
      cli()
    ],
    missing: [NO_CLAIMS],
    recessions: [
      ['1980-01', '1980-06'],
      ['1981-06', '1982-10'],
      ['1990-03', '1992-04'],
      ['2008-10', '2009-05'],
      ['2020-02', '2020-04']
    ],
    recessionSource: 'C.D. Howe Institute business cycle council'
  }
}

// Without the signals no source of the edition gives
export const RECESSION_REGIONS: Record<string, RecessionRegion> = Object.fromEntries(
  Object.entries(ALL_REGIONS).map(([id, r]) => [
    id,
    {
      ...r,
      signals: r.signals.filter((x) => !EDITION.signalsOff.some((off) => off.id === x.id)),
      missing: [
        ...r.missing,
        ...EDITION.signalsOff.filter((off) => r.signals.some((x) => x.id === off.id))
      ]
    }
  ])
)
