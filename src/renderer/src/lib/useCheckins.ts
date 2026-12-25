import { useCallback, useEffect, useMemo, useState } from 'react'
import { sanitizeRules, type CheckinRule } from '../../../shared/checkin'
import { formatter, zoneDay } from './localeSettings'
import { usePref } from './usePref'

const DAY_CHECK_MS = 60_000

export const dateOf = (day: string): Date => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const dayTitle = (day: string): string =>
  formatter({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }, true).format(
    new Date(`${day}T00:00:00Z`)
  )

// Today's key; follows midnight in a window left open
export function useToday(): string {
  const [today, setToday] = useState(() => zoneDay(Date.now()))
  useEffect(() => {
    const id = window.setInterval(() => setToday(zoneDay(Date.now())), DAY_CHECK_MS)
    return () => window.clearInterval(id)
  }, [])
  return today
}

// The rules offered in the check-in of an entry. `ready` = the saved ones were read: nothing is written before, or
// they would be replaced. The rest of the preference (the daily check-ins of older versions) is kept as it is.
export function useCheckinRules(): {
  rules: CheckinRule[]
  ready: boolean
  setRules: (rules: CheckinRule[]) => void
} {
  const [raw, setRaw, ready] = usePref<unknown>('journalCheckins', null)
  const rules = useMemo(() => sanitizeRules(raw), [raw])
  const setRules = useCallback(
    (next: CheckinRule[]): void =>
      setRaw({ ...(typeof raw === 'object' ? raw : null), rules: next }),
    [raw, setRaw]
  )
  return { rules, ready, setRules }
}
