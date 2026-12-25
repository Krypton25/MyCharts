import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isRefreshDue, type RefreshRate } from '../../../shared/refresh'
import { CALC_PROVIDER } from '../../../shared/expr'
import type { QuoteResult } from '../../../shared/watchlists'
import { activeChartRate } from './activeChartRate'
import { allCachedQuotes, getCachedQuote, prefetchQuotes, subscribeQuotes } from './autoQuotes'
import { usePhone } from './usePhone'
import { usePref } from './usePref'
import { useTopBarView } from './topBarView'
import { useVisibleInterval } from './visibility'
import { keyOf } from './watchlistState'

// What a chart tab shows (Settings > Appearance > Tab title).
export interface TabTitle {
  logo: boolean
  ticker: boolean
  price: boolean
  change: boolean
}
export const DEFAULT_TAB_TITLE: TabTitle = { logo: true, ticker: true, price: false, change: true }

export function sanitizeTabTitle(raw: unknown): TabTitle {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const flag = (k: keyof TabTitle): boolean =>
    typeof x[k] === 'boolean' ? (x[k] as boolean) : DEFAULT_TAB_TITLE[k]
  return {
    logo: flag('logo'),
    ticker: flag('ticker'),
    price: flag('price'),
    change: flag('change')
  }
}

export function useTabTitle(): [TabTitle, (next: TabTitle) => void] {
  const [raw, setRaw] = usePref<unknown>('tabTitle', DEFAULT_TAB_TITLE)
  return [useMemo(() => sanitizeTabTitle(raw), [raw]), setRaw]
}

// What the tabs show now: no price nor change on a compact bar (a phone always is)
export function useShownTabTitle(): TabTitle {
  const [title] = useTabTitle()
  const [view] = useTopBarView()
  const compact = usePhone() || view === 'compact'
  return useMemo(
    () => (compact ? { ...title, price: false, change: false } : title),
    [title, compact]
  )
}

interface TabSymbol {
  providerId: string
  symbol: string
}

const CHECK_MS = 5_000
const MIN_SEC = 15 // the tabs follow the rate of the active chart, never faster than this
const SMALL_QUOTA_SEC = 900 // sources with a small daily quota
const SMALL_QUOTA = new Set(['twelvedata', 'dexpools'])

// Is the price of a tab due? `last`: ms of the last one (0: none yet, asked whatever the rate)
function isDue(s: TabSymbol, rate: RefreshRate | null, last: number, now: number): boolean {
  if (last === 0) return true
  if (rate === null) return false // Live off on the active chart: the prices stay as they are
  const floor = SMALL_QUOTA.has(s.providerId) ? SMALL_QUOTA_SEC : MIN_SEC
  const every = rate === 'live' ? floor : typeof rate === 'number' ? Math.max(rate, floor) : rate
  return isRefreshDue(every, s.providerId, last, now)
}

// Prices of the tabs, by keyOf(provider, symbol). Nothing is asked while `enabled` is false or the window hidden. The
// quotes are those of the watchlists: a ticker the panel has just read costs no request here.
export function useTabQuotes(
  tabs: TabSymbol[],
  active: number,
  enabled: boolean
): Record<string, QuoteResult> {
  const [quotes, setQuotes] = useState<Record<string, QuoteResult>>({})
  const askedRef = useRef<Map<string, number>>(new Map()) // last request, ms (a failure also waits for its turn)
  const busyRef = useRef(false)
  const tabsRef = useRef({ tabs, active })
  useEffect(() => {
    tabsRef.current = { tabs, active }
  })

  useEffect(() => {
    if (!enabled) return
    setQuotes(allCachedQuotes())
    return subscribeQuotes(() => setQuotes(allCachedQuotes()))
  }, [enabled])

  const refresh = useCallback(async (): Promise<void> => {
    if (!enabled || busyRef.current) return
    const now = Date.now()
    const rate = activeChartRate()
    const { tabs: list, active: open } = tabsRef.current
    const seen = new Set<string>()
    // the open tab first, then the others in order, each ticker once
    const due = [...(list[open] ? [list[open]] : []), ...list].filter((s) => {
      const key = keyOf(s.providerId, s.symbol)
      if (seen.has(key) || s.providerId === CALC_PROVIDER) return false
      seen.add(key)
      const last = Math.max(
        askedRef.current.get(key) ?? 0,
        getCachedQuote(s.providerId, s.symbol)?.at ?? 0
      )
      return isDue(s, rate, last, now)
    })
    if (due.length === 0) return
    due.forEach((s) => askedRef.current.set(keyOf(s.providerId, s.symbol), now))
    busyRef.current = true
    try {
      await prefetchQuotes(due, { maxAgeSec: MIN_SEC })
    } finally {
      busyRef.current = false
    }
  }, [enabled])
  // tabs opened or changed: their price is asked at once
  const symbols = tabs.map((s) => keyOf(s.providerId, s.symbol)).join(' ')
  useVisibleInterval(refresh, CHECK_MS, [symbols])

  return quotes
}
