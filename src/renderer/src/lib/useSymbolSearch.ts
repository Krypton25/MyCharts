import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import type { ProviderInfo, SymbolMatch } from '../../../shared/types'
import { rankHits } from './searchRank'

export type Hit = SymbolMatch & { providerId: string }
export type Unanswered = { providerId: string; error: string }

const PER_SOURCE_WHEN_ALL = 6 // results kept per source when several are searched
const DEBOUNCE_MS = 250 // before asking the sources; the local index answers at each keystroke
const STEADY_ROWS = 6 // rows on screen that an online answer never moves once the local ones are shown

const keyOf = (h: Hit): string => `${h.providerId}|${h.symbol.toUpperCase()}`

// The same symbol of the same source twice is one result (whatever made the source list it twice)
function unique(hits: Hit[]): Hit[] {
  const seen = new Set<string>()
  return hits.filter((h) => {
    const k = keyOf(h)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

// The first `steady` rows shown keep their place (with their details brought up to date), the others are ranked
export function mergeSteady(shown: Hit[], ranked: Hit[], steady: number): Hit[] {
  const next = new Map(ranked.map((h) => [keyOf(h), h]))
  const head = shown.slice(0, steady).map((h) => next.get(keyOf(h)) ?? h)
  return unique([...head, ...ranked])
}

interface SearchOptions {
  query: string
  targets: ProviderInfo[] // the sources to search
  filters?: Record<string, string>
  accept?: (hit: Hit) => boolean // the results of another kind are left out
  wanted: boolean // false: nothing is searched and the list empties
  listRef?: RefObject<HTMLElement | null> // the scrolled list: once scrolled, no row moves any more
}

// Symbol search in two steps: the local index at once (when it is on), then the sources online, 250 ms after the last
// keystroke, for what the index cannot answer. Each source is added as soon as it answers.
export function useSymbolSearch({
  query,
  targets,
  filters,
  accept,
  wanted,
  listRef
}: SearchOptions): {
  results: Hit[]
  active: number
  setActive: (update: (i: number) => number) => void
  keys: (e: KeyboardEvent<HTMLInputElement>, onEnter: (hit: Hit | undefined) => void) => boolean // arrows and Enter of the field; true: the key was one of them
  searching: boolean
  error: string | null // no source answered
  unanswered: Unanswered[] // the others did
} {
  const [results, setResults] = useState<Hit[]>([])
  const [active, setActiveState] = useState(-1)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [unanswered, setUnanswered] = useState<Unanswered[]>([])
  const shownRef = useRef<Hit[]>([])
  const activeRef = useRef(-1)
  const acceptRef = useRef(accept)
  acceptRef.current = accept
  const fresh = useRef(true) // the rows are those of what is typed (they stay on screen until the new ones come)
  const entered = useRef<((hit: Hit | undefined, results: Hit[]) => void) | null>(null)
  const setActive = (update: (i: number) => number): void => {
    activeRef.current = update(activeRef.current)
    setActiveState(activeRef.current)
  }

  const targetKey = targets.map((p) => p.id).join()
  const filterKey = JSON.stringify(filters ?? {})
  useEffect(() => {
    fresh.current = false
    entered.current = null
    const show = (list: Hit[]): void => {
      shownRef.current = list
      setResults(list)
      fresh.current = true
      const go = entered.current
      entered.current = null
      go?.(list[activeRef.current], list)
    }
    if (!wanted || targetKey === '') {
      show([])
      setSearching(false)
      setError(null)
      setUnanswered([])
      return
    }
    const ids = targetKey.split(',')
    const keep = ids.length === 1 ? Infinity : PER_SOURCE_WHEN_ALL
    const local: Hit[][] = ids.map(() => [])
    const online: Hit[][] = ids.map(() => [])
    const errors: (string | null)[] = ids.map(() => null)
    const done = ids.map(() => false)
    let started = false // this search has put rows on screen
    let steady = 0
    let outdated = false // a newer search, or the list closed: the answers still on their way are ignored
    setSearching(true)

    const update = (): void => {
      if (outdated) return
      const lists = ids.map((_, i) =>
        unique([...online[i].slice(0, keep), ...local[i].slice(0, keep)])
      )
      const kept = acceptRef.current
      const ranked = unique(rankHits(lists, query)).filter((h) => !kept || kept(h))
      const finished = done.every(Boolean)
      if (started) {
        const scrolled = (listRef?.current?.scrollTop ?? 0) > 0
        const fixed = scrolled ? shownRef.current.length : Math.max(steady, activeRef.current + 1)
        show(mergeSteady(shownRef.current, ranked, fixed))
      } else {
        started = true
        setActive(() => -1)
        show(ranked)
      }
      if (finished) setSearching(false)
      const failed = ids.flatMap((providerId, i) => {
        const error = errors[i]
        return finished && error !== null ? [{ providerId, error }] : []
      })
      const none = failed.length === ids.length
      setError(none ? failed[0].error : null)
      setUnanswered(none ? [] : failed)
    }

    const chosen = JSON.parse(filterKey) as Record<string, string>
    const askLocal = window.api
      .searchSymbolsLocal({ query, providerIds: ids, filters: chosen })
      .then((res) => {
        if (outdated || !res.enabled) return
        for (const s of res.sources) {
          const i = ids.indexOf(s.providerId)
          if (i < 0) continue
          local[i] = s.results.map((m) => ({ ...m, providerId: s.providerId }))
          done[i] = s.done
        }
        update()
        if (started) steady = STEADY_ROWS
      })
      .catch(() => undefined) // the sources are asked anyway

    const timer = window.setTimeout(() => {
      void askLocal.then(() => {
        if (outdated) return
        ids.forEach((providerId, i) => {
          if (done[i]) return
          void window.api
            .searchSymbols({ providerId, query, filters: chosen })
            .then((res) => {
              if (res.ok) online[i] = res.results.map((m) => ({ ...m, providerId }))
              else errors[i] = res.error
            })
            .catch((e: unknown) => {
              errors[i] = String(e)
            })
            .finally(() => {
              done[i] = true
              update()
            })
        })
      })
    }, DEBOUNCE_MS)
    return () => {
      outdated = true
      window.clearTimeout(timer)
    }
  }, [query, targetKey, filterKey, wanted, listRef])

  const enter = (then: (hit: Hit | undefined, results: Hit[]) => void): void => {
    if (fresh.current) then(results[active], results)
    else entered.current = then
  }
  // Enter takes the row chosen with the arrows, else the exact ticker, else the first one
  const keys = (
    e: KeyboardEvent<HTMLInputElement>,
    onEnter: (hit: Hit | undefined) => void
  ): boolean => {
    if (e.key === 'ArrowDown') setActive((i) => Math.min(i + 1, results.length - 1))
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(i - 1, -1))
    else if (e.key === 'Enter')
      enter((hit, rows) =>
        onEnter(hit ?? rows.find((r) => r.symbol === query.toUpperCase()) ?? rows[0])
      )
    else return false
    e.preventDefault()
    return true
  }
  return { results, active, setActive, keys, searching, error, unanswered }
}
