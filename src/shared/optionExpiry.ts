// Kinds of option expiries, and the next one of each kind among those a ticker lists. Expiries are midnight UTC of
// their day, in seconds.

import { secondsToExpiry } from './optionStats'

const DAY_MS = 86400_000

// Labels of an expiry, several at once: W any Friday (weeklies), M the third Friday (monthlies), Q the last
// business day of March, June, September or December (quarterlies), QW the third Friday of those months (quad
// witching: stock options, index options and index futures all expire). With the dates a ticker lists, a Thursday whose
// Friday is missing takes the labels of that Friday: a holiday moved the expiry to the day before.
export type ExpiryTag = 'W' | 'M' | 'Q' | 'QW'

const ALL_TAGS: ExpiryTag[] = ['W', 'M', 'Q', 'QW']

export function expiryTags(sec: number, listed?: ReadonlySet<number>): ExpiryTag[] {
  const d = new Date(sec * 1000)
  const day = d.getUTCDay()
  const friday = sec + DAY_MS / 1000
  if (listed && day === 4 && !listed.has(friday)) {
    const both = [...expiryTags(sec), ...expiryTags(friday)]
    return ALL_TAGS.filter((x) => both.includes(x))
  }
  const quarterMonth = d.getUTCMonth() % 3 === 2
  const third = day === 5 && d.getUTCDate() >= 15 && d.getUTCDate() <= 21
  const nextBusiness = new Date(d.getTime() + (day === 5 ? 3 : day === 6 ? 2 : 1) * DAY_MS)
  const lastOfQuarter =
    quarterMonth && day >= 1 && day <= 5 && nextBusiness.getUTCMonth() !== d.getUTCMonth()
  return [
    ...(day === 5 ? (['W'] as const) : []),
    ...(third ? (['M'] as const) : []),
    ...(lastOfQuarter ? (['Q'] as const) : []),
    ...(third && quarterMonth ? (['QW'] as const) : [])
  ]
}

export type NextKind = 'W' | 'M' | 'Q'

const NEXT_TAGS: Record<NextKind, ExpiryTag[]> = { W: ['W'], M: ['M'], Q: ['Q', 'QW'] }

// Next expiry of a kind (Q: end of quarter or quad witching, whichever comes first), undefined when the ticker has
// none. A ticker whose only Fridays are the monthlies has no weekly.
export function nextExpiry(
  expirations: number[],
  kind: NextKind,
  nowSec: number
): number | undefined {
  const live = expirations.filter((e) => secondsToExpiry(e, nowSec) > 0).sort((a, b) => a - b)
  const listed = new Set(live)
  const matches = live.filter((e) => expiryTags(e, listed).some((x) => NEXT_TAGS[kind].includes(x)))
  const monthly = (e: number): boolean => expiryTags(e, listed).includes('M')
  return kind === 'W' && matches.every(monthly) ? undefined : matches[0]
}

// Far expiry of a diagonal whose near leg expires on `near`: the nearest to a year from now among those at least
// 90 days after it, else the last one at least 28 days after it
export function farExpiry(expirations: number[], near: number, nowSec: number): number | undefined {
  const after = (days: number): number[] => expirations.filter((e) => e - near >= days * 86400)
  return expiryNear(after(90), 365, nowSec) ?? after(28).sort((a, b) => b - a)[0]
}

// Expiry nearest to a number of days from now
export const expiryNear = (
  expirations: number[],
  days: number,
  nowSec: number
): number | undefined => {
  const target = nowSec + days * 86400
  return expirations.reduce<number | undefined>(
    (best, e) => (best === undefined || Math.abs(e - target) < Math.abs(best - target) ? e : best),
    undefined
  )
}
