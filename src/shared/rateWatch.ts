// Central bank watch (top of the Market overview): the policy rate, the next decisions with a countdown and the odds a
// prediction market gives to each move, and where the short end of an official curve puts the rate later. The rate and the
// curve come from public institutions, the dates from the banks' calendars (rateMeetings.ts).

import type { OverviewTabId } from './marketOverview'

export type CentralBankId = 'fed' | 'boc' | 'ecb' | 'boe' | 'boj'

// One possible move at a decision, in basis points: 0 = hold, ±25, and ±50 for "more than 25"
export interface RateOutcome {
  move: number
  beyond: boolean // "more than 25 bps" (the move is then a floor, not an exact step)
  prob: number // 0..1, normalised over the outcomes of the decision
}

export interface RateMeeting {
  time: number // of the announcement, ms UTC
  dayOnly?: true // the bank fixes no hour
  odds?: RateOutcome[] // sorted by move; absent: no market on this decision
}

// What the curve says of a stretch of time ahead, on average
export interface RateStep {
  from: number // months from now
  to: number
  change: number // against today, in percentage points
}

export interface RatePath {
  asOf: number // day of the curve, seconds
  steps: RateStep[]
}

export interface RateWatch {
  bank: CentralBankId
  name: string // "Federal Reserve"
  rateName: string // "Fed funds target range"
  current: { low: number; high: number } | null // percent; a single rate has low = high
  asOf: string | null // date of the current rate (YYYY-MM-DD)
  meetings: RateMeeting[] // coming decisions, nearest first
  path: RatePath | null
  source: string
}

export type RateWatchResponse = { ok: true; watch: RateWatch } | { ok: false; error: string }

// The banks shown above each tab of the overview
// The bank of each region of the Macro panel (shared/yields.ts)
export const BANK_OF_REGION: Record<string, CentralBankId> = {
  us: 'fed',
  eu: 'ecb',
  uk: 'boe',
  jp: 'boj',
  ca: 'boc'
}

export const BANKS_OF_TAB: Partial<Record<OverviewTabId, CentralBankId[]>> = {
  us: ['fed'],
  canada: ['boc'],
  europe: ['ecb', 'boe'],
  asia: ['boj']
}

// From the yields of a curve to the rate of each stretch between two maturities: a 6-month yield is the average of the
// two quarters it covers. Told against the shortest yield, not against the policy rate: a treasury bill always pays a
// little less, and that gap is not a cut. `start`: the rate of today when the curve has no short maturity (Japan).
export function pathOf(curve: { months: number; rate: number }[], start?: number): RateStep[] {
  const points = [...curve].sort((a, b) => a.months - b.months)
  const known = start === undefined ? points : [{ months: 0, rate: start }, ...points]
  const base = start ?? points[0]?.rate
  return known.slice(1).map(({ months, rate }, i) => {
    const before = known[i]
    const forward = (months * rate - before.months * before.rate) / (months - before.months)
    return { from: before.months, to: months, change: Math.round((forward - base) * 100) / 100 }
  })
}
