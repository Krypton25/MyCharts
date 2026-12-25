import { EDITION } from '../../../shared/edition'
import { onchainMetric } from '../../../shared/onchain'

type Pt = { t: number; v: number }

// Checklists of the cycle: indicators whose threshold has marked tops, and others that have marked bottoms.
// `rest` is a usual level far from the threshold: the progress bar runs from it to the target.

export interface CycleSignal {
  id: string // series (shared/btcMetrics.ts), or a value the panel hands over (EXTRA_IDS)
  label: string
  rule: string
  target: number
  rest: number
  avg?: number // days averaged before the test
  pastFrom?: number // no past turns before this year: the threshold means nothing there
  scale?: number // the series divided by this before the test
  digits: number
  unit?: string
}
type Extra = 'etf-outflow-days' | 'alt-season'
export type SignalExtras = Partial<Record<Extra, Pt[]>>
const EXTRA_IDS: string[] = ['etf-outflow-days', 'alt-season'] satisfies Extra[]

const s = (
  id: string,
  label: string,
  rule: string,
  target: number,
  rest: number,
  digits = 2,
  more: Partial<CycleSignal> = {}
): CycleSignal => ({ id, label, rule, target, rest, digits, ...more })

// The signals whose value has a source in this edition
const known = (x: CycleSignal): boolean =>
  x.id === 'etf-outflow-days'
    ? EDITION.fundFlows
    : x.id === 'alt-season'
      ? EDITION.marketCaps
      : onchainMetric(x.id) !== undefined

const ALL_TOP_SIGNALS: CycleSignal[] = [
  s('pi-top-ratio', 'Pi cycle top', '111-day average ≥ 2 × 350-day average', 1, 0.4),
  s('mvrv-zscore', 'MVRV Z-score', '≥ 5', 5, 0),
  s('mvrv', 'MVRV', '≥ 3', 3, 1),
  s('nupl', 'NUPL', '≥ 0.7', 0.7, 0),
  s('puell-multiple', 'Puell multiple', '≥ 2.2', 2.2, 0.5),
  s('mayer-multiple', 'Mayer multiple', '≥ 2.2', 2.2, 0.8),
  s('ahr999', 'Ahr999', '≥ 4', 4, 0.45),
  s('rsi-22', 'RSI, 22 days', '≥ 80', 80, 30, 0),
  s('ma-2y-multiple', '2-year MA multiplier', 'price ≥ 5 × 2-year average', 5, 1),
  s('ma-4y-multiple', '4-year average', 'price ≥ 3.5 × 4-year average', 3.5, 1),
  s('golden-multiple', 'Golden ratio', 'price ≥ 2 × 350-day average', 2, 0.5),
  s('rainbow-band', 'Rainbow chart', 'band 8 or 9 of 9', 8, 2, 0),
  s('rhodl', 'RHODL ratio', '≥ 10,000', 10000, 500, 0),
  s('cbbi', 'CBBI', '≥ 90', 90, 10, 0),
  s('lth-supply', 'LTH supply', '≤ 13.5M BTC', 13.5, 15.5, 2, {
    scale: 1e6,
    unit: 'M',
    pastFrom: 2021 // a number of coins: fewer than that existed or were held before
  }),
  s('sth-pct', 'STH supply share', '≥ 30%', 30, 15, 1, { unit: '%' }),
  s('btc-dominance', 'BTC dominance', '≥ 65%', 65, 40, 1, { unit: '%' }),
  s('alt-season', 'Altcoin season', '≥ 75', 75, 25, 0),
  s('basis-quarterly', '3-month futures basis', '≥ 30% a year', 30, 0, 1, { unit: '%' }),
  s('usdt-yield', 'USDT savings rate', '≥ 29% a year', 29, 3, 1, { unit: '%' }),
  s('etf-outflow-days', 'ETF outflows in a row', '≥ 10 sessions', 10, 0, 0),
  s('mstr-cost-ratio', 'Price / Strategy cost', '≥ 2.07 × its average cost', 2.07, 1)
]

export const TOP_SIGNALS = ALL_TOP_SIGNALS.filter(known)

const ALL_BOTTOM_SIGNALS: CycleSignal[] = [
  s('mvrv', 'MVRV', '≤ 1: price under the realised price', 1, 3),
  s('lth-mvrv', 'LTH MVRV', '≤ 1: long-term holders at a loss', 1, 3),
  s('supply-profit', 'Supply in profit', '≤ 50%', 50, 95, 1, { unit: '%' }),
  s('btc-ath-return', 'Loss from the record', '≤ −70%', -70, 0, 0, { unit: '%' }),
  s('ma-200w-multiple', '200-week average', 'price ≤ 200-week average', 1, 2.5),
  s('ma-2y-multiple', '2-year average', 'price ≤ 2-year average', 1, 2.5),
  s('mayer-multiple', 'Mayer multiple', '≤ 0.6', 0.6, 1.5),
  s('puell-multiple', 'Puell multiple', '≤ 0.5', 0.5, 1.5),
  s('ahr999', 'Ahr999', '≤ 0.45', 0.45, 1.5),
  s('rsi-22', 'RSI, 22 days', '≤ 30', 30, 60, 0),
  s('pi-bottom-ratio', 'Pi cycle bottom', '150-day EMA ≤ 0.745 × 471-day average', 1, 2),
  s('rainbow-band', 'Rainbow chart', 'band 3 or below of 9', 3, 6, 0),
  s('price-vs-cost', 'Price / production cost', '≤ 1.5 × the electricity cost', 1.5, 3),
  s('hash-ribbon', 'Hash ribbon', '30-day hashrate < 60-day', 1, 1.05, 3),
  s('funding-rate', 'Funding, 7-day mean', '≤ 0%', 0, 0.03, 3, { avg: 7, unit: '%' }),
  s('fear-greed', 'Fear & greed', '≤ 20', 20, 60, 0),
  s('cbbi', 'CBBI', '≤ 10', 10, 50, 0)
]

export const BOTTOM_SIGNALS = ALL_BOTTOM_SIGNALS.filter(known)

export const SIGNAL_SERIES = [
  ...new Set([...TOP_SIGNALS, ...BOTTOM_SIGNALS].map((x) => x.id))
].filter((id) => !EXTRA_IDS.includes(id))

const DAY = 86400
const reached = (x: CycleSignal, v: number): boolean =>
  x.target > x.rest ? v >= x.target : v <= x.target

function values(x: CycleSignal, points: Pt[]): Pt[] {
  const k = x.scale ?? 1
  const n = x.avg ?? 1
  if (n === 1 && k === 1) return points
  let sum = 0
  return points.flatMap((p, i) => {
    sum += p.v - (i >= n ? points[i - n].v : 0)
    return i >= n - 1 ? [{ t: p.t, v: sum / n / k }] : []
  })
}

// The threshold was reached at least once since the cycle's last turn
export interface CycleHit {
  first: number // seconds
  last: number
  days: number
}
export interface SignalState {
  signal: CycleSignal
  value?: number
  hit: boolean
  progress: number // 0 to 1
  cycle?: CycleHit
  covered: boolean // the series goes back to the start of the cycle
  past: { year: number; hit: boolean }[] // turns the series covers
}

// `since`: the turn that starts the running cycle (cycleStarts). Nothing depends on the calendar year.
// Around a past turn: the year before a top (2021 topped twice, seven months apart), six months before a bottom
export function readSignals(
  signals: CycleSignal[],
  seriesOf: (id: string) => Pt[] | undefined,
  extras: SignalExtras,
  turns: Pt[],
  since: number,
  daysBefore: number,
  daysAfter: number
): SignalState[] {
  return signals.map((signal) => {
    const raw = EXTRA_IDS.includes(signal.id) ? extras[signal.id as Extra] : seriesOf(signal.id)
    const pts = values(signal, raw ?? [])
    const value = pts.at(-1)?.v
    const hits = pts.filter((p) => p.t >= since && reached(signal, p.v))
    const first = pts[0]?.t ?? Infinity
    return {
      signal,
      value,
      hit: value !== undefined && reached(signal, value),
      progress:
        value === undefined
          ? 0
          : Math.min(1, Math.max(0, (value - signal.rest) / (signal.target - signal.rest))),
      cycle:
        hits.length > 0
          ? { first: hits[0].t, last: hits[hits.length - 1].t, days: hits.length }
          : undefined,
      covered: first <= since,
      past: turns
        .filter((x) => first <= x.t - daysBefore * DAY)
        .filter((x) => new Date(x.t * 1000).getUTCFullYear() >= (signal.pastFrom ?? 0))
        .map((x) => ({
          year: new Date(x.t * 1000).getUTCFullYear(),
          hit: pts.some(
            (p) =>
              p.t >= x.t - daysBefore * DAY && p.t <= x.t + daysAfter * DAY && reached(signal, p.v)
          )
        }))
    }
  })
}
