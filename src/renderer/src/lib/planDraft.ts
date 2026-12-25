import { parseNumber } from './format'
import type { PlanSide, PlanStyle, TradePlan } from '../../../shared/planCheck'
import type { ManualId } from '../../../shared/planConfluence'
import type { Timeframe } from '../../../shared/types'

// The form of the Plan check, kept by the Paper trading panel so that changing tab does not lose it
export interface PlanDraft {
  ticker: { providerId: string; symbol: string } | null // null = follows the chart
  side: PlanSide
  style: PlanStyle | null // null = from the timeframe of the chart
  entry: string
  stop: string
  target: string
  ticks: ManualId[] // lines ticked by hand
  // What followed the chart when a price was typed: kept until the form is cleared, or the plan would be read on
  // another ticker or graded by other rules. Once the plan is saved, the style follows the chart again as soon as it
  // leaves `savedOn`, its timeframe then; the ticker stays with its prices.
  frozen: {
    ticker: { providerId: string; symbol: string }
    style: PlanStyle
    savedOn?: Timeframe
  } | null
}

export const EMPTY_PLAN: PlanDraft = {
  ticker: null,
  side: 'long',
  style: null,
  entry: '',
  stop: '',
  target: '',
  ticks: [],
  frozen: null
}

const num = (s: string): number => {
  const v = parseNumber(s) ?? NaN
  return s.trim() === '' ? NaN : v
}

export const planOf = (d: PlanDraft, style: PlanStyle): TradePlan => ({
  side: d.side,
  style,
  entry: num(d.entry),
  stop: num(d.stop),
  target: num(d.target)
})
