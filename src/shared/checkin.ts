// Check-in of a Journal entry: the user's own rules to tick and four ratings. Saved in the entry, with a copy of the
// rules as they were then. The list of rules offered in the form is the profile's ('journalCheckins').

export interface CheckinRule {
  id: string
  text: string
}

export const RATINGS = ['mood', 'focus', 'stress', 'clarity'] as const
export type Rating = (typeof RATINGS)[number]

export interface Checkin {
  at: number // ms, last change
  rules: (CheckinRule & { done: boolean })[]
  ratings: Partial<Record<Rating, number>> // 1 to 5; absent = not given
}

export type Readiness = 'good' | 'fair' | 'low'

export const MAX_RULES = 15
export const MAX_RULE_LENGTH = 120

export const DEFAULT_RULES: CheckinRule[] = [
  { id: 'plan', text: 'I know my entry, my stop and my target' },
  { id: 'risk', text: 'I risk no more than my usual amount' },
  { id: 'events', text: 'I looked at the events of the day' },
  { id: 'revenge', text: 'I am not trying to win back a loss' },
  { id: 'patience', text: 'I am fine with not trading today' }
]

export const dayKey = (ms: number): string => {
  const d = new Date(ms)
  const two = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const ruleOf = (v: unknown): CheckinRule | null =>
  isObject(v) && typeof v.id === 'string' && v.id !== '' && typeof v.text === 'string'
    ? { id: v.id.slice(0, 40), text: v.text.slice(0, MAX_RULE_LENGTH) }
    : null

export const sanitizeCheckin = (v: unknown): Checkin | null => {
  if (!isObject(v)) return null
  const given = isObject(v.ratings) ? v.ratings : {}
  return {
    at: Number.isFinite(v.at) ? Number(v.at) : 0,
    rules: (Array.isArray(v.rules) ? v.rules : []).flatMap((r: unknown) => {
      const rule = ruleOf(r)
      return rule ? [{ ...rule, done: (r as { done?: unknown }).done === true }] : []
    }),
    ratings: Object.fromEntries(
      RATINGS.flatMap((k) => {
        const n = Number(given[k])
        return Number.isInteger(n) && n >= 1 && n <= 5 ? [[k, n]] : []
      })
    )
  }
}

// An emptied list stays empty: only a profile without any list gets the defaults
export const sanitizeRules = (raw: unknown): CheckinRule[] =>
  isObject(raw) && Array.isArray(raw.rules)
    ? raw.rules
        .map(ruleOf)
        .filter((r): r is CheckinRule => r !== null)
        .slice(0, MAX_RULES)
    : DEFAULT_RULES

export const isBlank = (c: Checkin): boolean =>
  !c.rules.some((r) => r.done) && RATINGS.every((k) => c.ratings[k] === undefined)

const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length

// Readiness, 0..100: half the share of the rules ticked, half the mean of the ratings given (stress the other way
// round). A half with nothing in it is left out; null when the check-in is blank.
export function readiness(c: Checkin | undefined): number | null {
  if (!c || isBlank(c)) return null
  const ratings = RATINGS.flatMap((k) => {
    const v = c.ratings[k]
    return v === undefined ? [] : [(((k === 'stress' ? 6 - v : v) - 1) / 4) * 100]
  })
  const halves = [
    ...(c.rules.length > 0 ? [(c.rules.filter((r) => r.done).length / c.rules.length) * 100] : []),
    ...(ratings.length > 0 ? [mean(ratings)] : [])
  ]
  return halves.length > 0 ? Math.round(mean(halves)) : null
}

export const readinessLevel = (score: number): Readiness =>
  score >= 75 ? 'good' : score >= 50 ? 'fair' : 'low'

export const blankCheckin = (rules: CheckinRule[]): Checkin => ({
  at: 0,
  rules: rules.map((r) => ({ ...r, done: false })),
  ratings: {}
})

export const toggleRule = (c: Checkin, id: string): Checkin => ({
  ...c,
  rules: c.rules.map((r) => (r.id === id ? { ...r, done: !r.done } : r))
})

// A rating given again is taken back
export const rate = (c: Checkin, id: Rating, value: number): Checkin => ({
  ...c,
  ratings: Object.fromEntries(
    RATINGS.flatMap((k) => {
      const v = k === id ? (c.ratings[k] === value ? undefined : value) : c.ratings[k]
      return v === undefined ? [] : [[k, v]]
    })
  )
})

// Another list of rules, the ticks kept by rule id
export const withRules = (c: Checkin, rules: CheckinRule[]): Checkin => {
  const done = new Set(c.rules.filter((r) => r.done).map((r) => r.id))
  return { ...c, rules: rules.map((r) => ({ ...r, done: done.has(r.id) })) }
}

// --- The daily check-ins of v3.145 to v3.147 ('journalCheckins'.days, one per local day) ---------------------------

interface Dated {
  id: string
  at: number
  checkin?: Checkin
}
export interface CheckinNote extends Dated {
  kind: 'note'
  text: string
  checkin: Checkin
}

// The entries with the daily check-ins moved in: every entry of the day takes a copy (it was about the whole day),
// and a day without any entry gets a note of its own, so none is lost. Its id is the day's: the same move made twice
// (the window and a browser) gives the same journal.
export function moveDailyCheckins<T extends Dated>(
  entries: T[],
  raw: unknown
): (T | CheckinNote)[] {
  const days = isObject(raw) && isObject(raw.days) ? raw.days : {}
  const byDay = new Map(
    Object.entries(days).flatMap(([day, v]) => {
      const c = /^\d{4}-\d{2}-\d{2}$/.test(day) ? sanitizeCheckin(v) : null
      return c && !isBlank(c) ? [[day, c] as const] : []
    })
  )
  const used = new Set(entries.map((e) => dayKey(e.at)))
  const notes = [...byDay]
    .filter(([day]) => !used.has(day))
    .map<CheckinNote>(([day, checkin]) => ({
      id: `checkin-${day}`,
      at: dayKey(checkin.at) === day ? checkin.at : new Date(`${day}T12:00:00`).getTime(),
      kind: 'note',
      text: '',
      checkin
    }))
  return [
    ...entries.map((e) => {
      const checkin = byDay.get(dayKey(e.at))
      return checkin && !e.checkin ? { ...e, checkin } : e
    }),
    ...notes
  ]
}

// The days stay in the preference as they were (a copy to go back to); `moved` tells they are in the entries now
export const needsMove = (raw: unknown): boolean =>
  isObject(raw) && raw.moved !== true && isObject(raw.days) && Object.keys(raw.days).length > 0
