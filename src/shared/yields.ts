// Yield curves of the macro panel: the whole curve of a country on a given day, and the usual spreads.
// The values are percentages per year, as published (no conversion).

import { macroPreview as macro, type RatePreview } from './ratePreview'
import { US_PREVIEWS } from './usRates'

export interface CurveTenor {
  key: string // 1mo, 2yr… (the column of the source)
  label: string // 1M, 2Y (drawn on the horizontal axis)
  months: number // place on the horizontal axis
}

export interface CurveDay {
  t: number // day of the quotation, seconds since epoch (UTC midnight)
  v: (number | null)[] // one value per tenor, in the order of `tenors`; null = not published that day
}

export interface CurveTable {
  country: string
  name: string
  source: string // shown under the chart
  tenors: CurveTenor[]
  days: CurveDay[] // oldest first
  real?: { tenors: CurveTenor[]; days: CurveDay[] } // inflation-protected curve (US, UK): for the breakeven
  extras?: CurveExtra[] // other spreads of the region (euro area sovereign spreads…)
}

// A spread that is not between two tenors of the curve: worked out by the main process, drawn as a small chart
export interface CurveExtra {
  id: string
  label: string
  about: string
  points: { t: number; v: number }[] // oldest first, in percentage points
}

export type CurveResponse = { ok: true; table: CurveTable } | { ok: false; error: string }

export interface CurveCountry {
  id: string
  name: string
  tab: string // label of the tab in the macro panel
  spreads: string[] // ids of CURVE_SPREADS shown for this curve
  previews: RatePreview[]
}

const MAIN_SPREADS = ['10y2y', '10y3m', '30y10y', '5y2y', '2y3m']

// Regions served, in the order of the tabs. A region is added here and in main/macro/yields.ts, nowhere else.
export const CURVE_COUNTRIES: CurveCountry[] = [
  {
    id: 'us',
    name: 'United States',
    tab: 'US',
    spreads: MAIN_SPREADS,
    previews: US_PREVIEWS
  },
  {
    id: 'eu',
    name: 'Euro area',
    tab: 'Europe',
    spreads: MAIN_SPREADS,
    previews: [
      macro(
        'EUDFR',
        'ECB deposit rate',
        'ECB deposit facility rate, in %: the policy rate that steers the euro money market.'
      ),
      macro('EUESTR', '€STR', 'Euro short-term rate (overnight, unsecured), published by the ECB.'),
      macro(
        'EU02Y',
        '2-year AAA',
        'Euro area 2-year AAA government yield (ECB curve): what the market expects of the ECB.'
      ),
      macro('EU10Y', '10-year AAA', 'Euro area 10-year AAA government yield (ECB curve).'),
      macro(
        'DE02Y',
        'Schatz 2Y',
        'German 2-year government yield (Bundesbank term structure), daily.'
      ),
      macro(
        'DE10Y',
        'Bund 10Y',
        'German 10-year government yield (Bundesbank term structure): the euro benchmark.'
      ),
      macro('DE30Y', 'Buxl 30Y', 'German 30-year government yield (Bundesbank term structure).'),
      macro(
        'EUHICP',
        'HICP inflation',
        'Euro area consumer prices, change over 12 months (Eurostat, monthly). The ECB aims at 2%.'
      )
    ]
  },
  {
    id: 'uk',
    name: 'United Kingdom',
    tab: 'UK',
    spreads: ['10y5y', '20y10y'],
    previews: [
      macro('GBBANK', 'Bank Rate', 'Bank of England Bank Rate, in %.'),
      macro('GBSONIA', 'SONIA', 'Sterling overnight index average (Bank of England).'),
      macro('GB05Y', '5-year gilt', 'UK 5-year nominal zero-coupon gilt yield (Bank of England).'),
      macro(
        'GB10Y',
        '10-year gilt',
        'UK 10-year nominal zero-coupon gilt yield (Bank of England).'
      ),
      macro(
        'GB20Y',
        '20-year gilt',
        'UK 20-year nominal zero-coupon gilt yield (Bank of England).'
      ),
      macro(
        'GB10YBE',
        '10Y implied inflation',
        'Inflation priced by gilts over 10 years (nominal minus index-linked, Bank of England). RPI based.'
      )
    ]
  },
  {
    id: 'jp',
    name: 'Japan',
    tab: 'Japan',
    spreads: ['10y2y', '30y10y', '5y2y', '40y30y'],
    previews: [
      macro(
        'JPCALL',
        'Call rate',
        'Uncollateralized overnight call rate (Bank of Japan): the policy rate target.'
      ),
      macro('JP02Y', '2-year JGB', 'Japan 2-year government bond yield (Ministry of Finance).'),
      macro('JP05Y', '5-year JGB', 'Japan 5-year government bond yield (Ministry of Finance).'),
      macro('JP10Y', '10-year JGB', 'Japan 10-year government bond yield (Ministry of Finance).'),
      macro('JP30Y', '30-year JGB', 'Japan 30-year government bond yield (Ministry of Finance).')
    ]
  },
  {
    id: 'ca',
    name: 'Canada',
    tab: 'Canada',
    spreads: MAIN_SPREADS,
    previews: [
      macro('CAPOLICY', 'Policy rate', 'Bank of Canada target for the overnight rate, in %.'),
      macro('CA03M', '3-month bill', 'Canada 3-month treasury bill yield (Bank of Canada).'),
      macro('CA02Y', '2-year bond', 'Canada 2-year benchmark bond yield (Bank of Canada).'),
      macro('CA05Y', '5-year bond', 'Canada 5-year benchmark bond yield (Bank of Canada).'),
      macro('CA10Y', '10-year bond', 'Canada 10-year benchmark bond yield (Bank of Canada).'),
      macro('CA30Y', 'Long bond', 'Canada long-term benchmark bond yield (Bank of Canada).')
    ]
  }
]

// Spreads worth watching, as (long, short) pairs of tenor keys; a region shows those its curve has both tenors of
export const CURVE_SPREADS: {
  id: string
  label: string
  long: string
  short: string
  about: string
}[] = [
  {
    id: '10y2y',
    label: '10Y − 2Y',
    long: '10yr',
    short: '2yr',
    about:
      'The most watched one. Below zero (inverted) it has preceded every US recession since 1970, by one to two years.'
  },
  {
    id: '10y3m',
    label: '10Y − 3M',
    long: '10yr',
    short: '3mo',
    about:
      'The New York Fed uses this one in its recession probability model. It reacts faster than 10Y − 2Y.'
  },
  {
    id: '30y10y',
    label: '30Y − 10Y',
    long: '30yr',
    short: '10yr',
    about: 'The long end: term premium and expectations about inflation and debt issuance far out.'
  },
  {
    id: '5y2y',
    label: '5Y − 2Y',
    long: '5yr',
    short: '2yr',
    about:
      'The belly of the curve: where the market places the end of the tightening or easing cycle.'
  },
  {
    id: '2y3m',
    label: '2Y − 3M',
    long: '2yr',
    short: '3mo',
    about: 'The front end: what the market expects the central bank to do in the next two years.'
  },
  {
    id: '10y5y',
    label: '10Y − 5Y',
    long: '10yr',
    short: '5yr',
    about:
      'Slope between the 5-year and the 10-year: the gauge of the slope where the curve has no 2-year (UK).'
  },
  {
    id: '20y10y',
    label: '20Y − 10Y',
    long: '20yr',
    short: '10yr',
    about: 'The long end where the curve stops at 20 years: term premium far out.'
  },
  {
    id: '40y30y',
    label: '40Y − 30Y',
    long: '40yr',
    short: '30yr',
    about: 'The ultra-long end of the Japanese curve, where life insurers and pension funds buy.'
  }
]
