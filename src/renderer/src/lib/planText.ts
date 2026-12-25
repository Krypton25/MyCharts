import { t, type TextKey } from '../i18n'
import {
  PLAN_STYLES,
  type Criterion,
  type CriterionId,
  type PlanProblem,
  type TradePlan
} from '../../../shared/planCheck'
import type { Check, CheckValues, PlanSection } from '../../../shared/planConfluence'
import type { Timeframe } from '../../../shared/types'
import { formatPrice } from './format'
import { timeframeLabel } from './timeframes'

// Words of the Plan check: what a criterion found, and what would improve it

export const CRITERION_TEXT: Record<CriterionId, TextKey> = {
  trend: 'pcTrend',
  rr: 'pcRr',
  stop: 'pcStopDist',
  levels: 'pcLevels',
  economic: 'pcEconomic',
  earnings: 'pcEarnings'
}

export const CRITERION_TIP: Record<CriterionId, TextKey> = {
  trend: 'pcTrendTip',
  rr: 'pcRrTip',
  stop: 'pcStopDistTip',
  levels: 'pcLevelsTip',
  economic: 'pcEconomicTip',
  earnings: 'pcEarningsTip'
}

export const SECTION_TEXT: Record<PlanSection, TextKey> = {
  risk: 'pcSecRisk',
  technicals: 'pcSecTechnicals',
  context: 'pcSecContext',
  discipline: 'pcSecDiscipline'
}

const PERIOD_TEXT: Partial<Record<Timeframe, TextKey>> = {
  '1d': 'pcDay',
  '1w': 'pcWeek',
  '1M': 'pcMonth'
}

const fill = (key: TextKey, values: Record<string, string | number>): string =>
  Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, () => String(v)), t(key))

const tfs = (list: Timeframe[]): string => list.map(timeframeLabel).join(' ')
const span = (hours: number): string =>
  hours < 1
    ? `${Math.max(1, Math.round(hours * 60))} min`
    : hours < 48
      ? `${Math.round(hours)} h`
      : `${Math.round(hours / 24)} d`

export function problemText(problem: PlanProblem, side: TradePlan['side']): string {
  const long = side === 'long'
  return t(
    problem === 'price'
      ? 'pcFill'
      : problem === 'stopAtEntry'
        ? 'pcErrStopAtEntry'
        : problem === 'stopSide'
          ? long
            ? 'pcErrStopLong'
            : 'pcErrStopShort'
          : long
            ? 'pcErrTargetLong'
            : 'pcErrTargetShort'
  )
}

export const farText = (pct: number): string => fill('pcFar', { n: Math.round(pct) })

export function criterionText(c: Criterion, plan: TradePlan): { why: string; fix: string | null } {
  const { atrTf, days } = PLAN_STYLES[plan.style]
  const improvable = c.status === 'fair' || c.status === 'poor'
  switch (c.id) {
    case 'trend': {
      if (!c.detail) return { why: t('pcNaTrend'), fix: null }
      const { withPlan, flat, against, missing } = c.detail
      const parts: [TextKey, Timeframe[]][] = [
        ['pcWith', withPlan],
        ['pcFlat', flat],
        ['pcAgainst', against],
        ['pcMissing', missing]
      ]
      const turn = against.length > 0 ? against : flat
      return {
        why: parts
          .filter(([, l]) => l.length > 0)
          .map(([k, l]) => fill(k, { l: tfs(l) }))
          .join(' · '),
        fix: improvable && turn.length > 0 ? fill('pcTrendFix', { l: tfs(turn) }) : null
      }
    }
    case 'rr':
      if (!c.detail) return { why: t('pcNa'), fix: null }
      return {
        why: fill('pcRrWhy', { r: c.detail.ratio.toFixed(c.detail.ratio < 10 ? 2 : 0) }),
        // the 2 : 1 target of a short with a wide stop can fall under zero
        fix:
          improvable && c.detail.target2 > 0
            ? fill('pcRrFix', {
                t: formatPrice(c.detail.target2),
                e: formatPrice(c.detail.entry2)
              })
            : null
      }
    case 'stop': {
      if (!c.detail) return { why: fill('pcNaStop', { tf: timeframeLabel(atrTf) }), fix: null }
      const { atrs, tf, tight, wide } = c.detail
      const near = atrs < 1
      const price = near ? tight : wide
      return {
        why: fill('pcStopWhy', { n: atrs.toFixed(1), tf: timeframeLabel(tf) }),
        fix:
          improvable && price > 0
            ? fill(near ? 'pcStopTight' : 'pcStopWide', { p: formatPrice(price) })
            : null
      }
    }
    case 'levels': {
      if (!c.detail) return { why: t('pcNaLevels'), fix: null }
      const { level, r, count } = c.detail
      if (!level) return { why: t('pcLevelNone'), fix: null }
      return {
        why: fill(count > 1 ? 'pcLevelMore' : 'pcLevelWhy', {
          p: formatPrice(level.price),
          tf: timeframeLabel(level.tf),
          r: r.toFixed(1),
          n: count
        }),
        fix: improvable ? t('pcLevelFix') : null
      }
    }
    case 'economic': {
      if (!c.detail) return { why: t('pcNaEconomic'), fix: null }
      const { event, hours, count } = c.detail
      if (!event) return { why: fill('pcEventNone', { d: days }), fix: null }
      return {
        why: fill(count > 1 ? 'pcEventMore' : 'pcEventWhy', {
          e: event.title,
          h: span(hours),
          n: count,
          d: days
        }),
        fix: improvable ? t('pcEventFix') : null
      }
    }
    case 'earnings': {
      if (!c.detail) return { why: t('pcNaEarnings'), fix: null }
      if (!c.detail.event) return { why: fill('pcEventNone', { d: days }), fix: null }
      return {
        why: fill('pcEarnWhy', { h: span(c.detail.hours) }),
        fix: improvable ? t('pcEarnFix') : null
      }
    }
  }
}

// What a counted line found (shared/planConfluence.ts)
export function checkText({ code, values }: Pick<Check, 'code' | 'values'>): string {
  const { p, q, n, c, tf, list }: CheckValues = values
  return fill(`pcx${code}`, {
    ...(p === undefined ? {} : { p: formatPrice(p) }),
    ...(q === undefined ? {} : { q: formatPrice(q) }),
    ...(n === undefined ? {} : { n: n.toFixed(1) }),
    ...(c === undefined ? {} : { c: Math.round(c) }),
    ...(tf === undefined ? {} : { tf: timeframeLabel(tf), period: t(PERIOD_TEXT[tf] ?? 'pcDay') }),
    ...(list === undefined ? {} : { list })
  })
}
