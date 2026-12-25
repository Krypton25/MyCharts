import { useCallback, useMemo, useRef } from 'react'
import { addItem, sanitize } from './watchlistState'
import { tellNotRead, updatePref } from './prefsBus'
import { usePref } from './usePref'
import type { WatchlistItem, WatchlistsState } from '../../../shared/watchlists'

// The watchlists of the profile, followed when another panel or screen changes them. A change starts from what is there
// now, and none is made (nor written) before they were read: an empty list would replace them all.
export function useWatchlists(): [
  WatchlistsState,
  (change: (lists: WatchlistsState) => WatchlistsState) => void,
  boolean
] {
  const [raw, setRaw, ready] = usePref<unknown>('watchlists', null)
  const data = useMemo(() => sanitize(raw), [raw])
  const latest = useRef({ data, ready })
  latest.current = { data, ready }
  const change = useCallback(
    (fn: (lists: WatchlistsState) => WatchlistsState): void => {
      if (!latest.current.ready) return tellNotRead()
      const next = fn(latest.current.data)
      if (next === latest.current.data) return
      latest.current.data = next // two changes in the same event
      setRaw(next)
    },
    [setRaw]
  )
  return [data, change, ready]
}

// Adds a symbol to a list, from anywhere else in the app
export const addToWatchlist = (listId: string, item: WatchlistItem): Promise<boolean> =>
  updatePref('watchlists', (saved) => addItem(sanitize(saved), listId, item))

// To the list that is open in the panel. Returns its name, or null when it is full or already holds the symbol.
export async function addToActiveWatchlist(
  providerId: string,
  symbol: string
): Promise<string | null> {
  let added: string | null = null
  await updatePref('watchlists', (saved) => {
    const state = sanitize(saved)
    const list = state.lists.find((l) => l.id === state.activeId) ?? state.lists[0]
    const next = addItem(state, list.id, { providerId, symbol: symbol.toUpperCase() })
    if (next !== state) added = list.name
    return next
  })
  return added
}
