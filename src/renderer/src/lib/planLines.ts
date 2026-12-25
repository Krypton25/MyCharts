import { t } from '../i18n'
import type { CriterionStatus, PlanRating, SavedLine, TradePlan } from '../../../shared/planCheck'
import {
  CRITERION_SECTION,
  MANUAL_CHECKS,
  PLAN_SECTIONS,
  manualOf,
  type Check,
  type ManualId,
  type PlanSection
} from '../../../shared/planConfluence'
import { CRITERION_TEXT, CRITERION_TIP, checkText, criterionText } from './planText'

// The lines of the Plan check in words, in the order they are shown: in each section the graded ones, the counted
// ones, then those ticked by hand

export interface PlanLine extends SavedLine {
  key: string
  section: PlanSection
  tip: string | null // what the line means
  mark: string // points of a graded line, side of a counted one
  graded: boolean
  fix: string | null
  manual: ManualId | null
}

const SIDE_TEXT = {
  good: 'pcWithPlan',
  fair: 'pcNeutral',
  poor: 'pcAgainstPlan',
  na: 'pcNa'
} as const satisfies Record<CriterionStatus, string>

export function planLines({
  rating,
  plan,
  checks,
  ticks,
  eventsPending
}: {
  rating: PlanRating
  plan: TradePlan
  checks: Check[]
  ticks: ManualId[]
  eventsPending: boolean // the calendar and the market have not answered yet
}): PlanLine[] {
  const waiting = { why: t('pcEventsLoading'), mark: '…', fix: null }
  const graded = rating.criteria.map<PlanLine>((c) => ({
    key: c.id,
    section: CRITERION_SECTION[c.id],
    label: t(CRITERION_TEXT[c.id]),
    tip: t(CRITERION_TIP[c.id]),
    status: c.status,
    graded: true,
    manual: null,
    mark: c.points === null ? t('pcNa') : `${c.points}/100`,
    ...criterionText(c, plan),
    ...(eventsPending && CRITERION_SECTION[c.id] === 'context' ? waiting : null)
  }))
  const counted = checks.map<PlanLine>((c) => ({
    key: c.id,
    section: c.section,
    label: t(`pcx${c.id}`),
    tip: t(`pcx${c.id}Tip`),
    status: c.status,
    graded: false,
    manual: null,
    mark: t(SIDE_TEXT[c.status]),
    why: checkText(c),
    fix: null,
    ...(eventsPending && c.id === 'Market' ? waiting : null)
  }))
  const manual = PLAN_SECTIONS.flatMap(manualOf).map<PlanLine>((id) => {
    const ticked = ticks.includes(id)
    return {
      key: id,
      section: MANUAL_CHECKS[id],
      label: t(`pcm${id}`),
      tip: null,
      status: ticked ? 'good' : 'na',
      graded: false,
      manual: id,
      ticked,
      mark: '',
      why: t(ticked ? 'pcTickedWhy' : 'pcNotTicked'),
      fix: null
    }
  })
  return PLAN_SECTIONS.flatMap((s) =>
    [...graded, ...counted, ...manual].filter((l) => l.section === s)
  )
}
