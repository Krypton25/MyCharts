import {
  TICKER_MARKS,
  isSection,
  type Watchlist,
  type WatchlistEntry,
  type WatchlistItem,
  type WatchlistSection,
  type WatchlistsState
} from '../../../shared/watchlists'
import { newId } from '../../../shared/newId'

// Pure logic of the watchlists (no React): cleaning of saved data, markers, sections, drag-and-drop units.

export const MAX_ITEMS = 500
export const MAX_NAME = 40
export const LIST_COLORS = [
  '#2962ff',
  '#26a69a',
  '#ef5350',
  '#ff9800',
  '#ab47bc',
  '#fbc02d',
  '#8d6e63',
  '#78909c'
]

export const keyOf = (providerId: string, symbol: string): string => `${providerId}|${symbol}`
export const entryId = (e: WatchlistEntry): string =>
  isSection(e) ? 's:' + e.id : 'i:' + keyOf(e.providerId, e.symbol)

export const DEFAULT_STATE: WatchlistsState = {
  lists: [{ id: 'default', name: 'Watchlist', items: [] }],
  activeId: 'default'
}

const markIds = new Set(TICKER_MARKS.map((m) => m.id))
export const markById = (id: string | undefined): (typeof TICKER_MARKS)[number] | null =>
  TICKER_MARKS.find((m) => m.id === id) ?? null

export const itemsOf = (list: Watchlist): WatchlistItem[] =>
  list.items.filter((e): e is WatchlistItem => !isSection(e))

const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.length > 0 && v.length <= max ? v : null

// Turns whatever was saved into a valid state (never trust saved data blindly)
export function sanitize(raw: unknown): WatchlistsState {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_STATE
  const r = raw as { lists?: unknown; activeId?: unknown; marks?: unknown }
  const lists: Watchlist[] = []
  const usedIds = new Set<string>()
  if (Array.isArray(r.lists)) {
    for (const l of r.lists) {
      if (typeof l !== 'object' || l === null) continue
      const x = l as {
        id?: unknown
        name?: unknown
        items?: unknown
        color?: unknown
        mark?: unknown
        protect?: unknown
      }
      const id = str(x.id, 80)
      const name = typeof x.name === 'string' ? x.name.slice(0, MAX_NAME) : null
      if (!id || name === null || usedIds.has(id)) continue
      usedIds.add(id)
      const items: WatchlistEntry[] = []
      const seen = new Set<string>()
      let count = 0
      if (Array.isArray(x.items)) {
        for (const it of x.items) {
          if (typeof it !== 'object' || it === null) continue
          const y = it as {
            type?: unknown
            id?: unknown
            name?: unknown
            collapsed?: unknown
            providerId?: unknown
            symbol?: unknown
          }
          if (y.type === 'section') {
            const sid = str(y.id, 80)
            if (!sid || typeof y.name !== 'string') continue
            const s: WatchlistSection = {
              type: 'section',
              id: sid,
              name: y.name.slice(0, MAX_NAME)
            }
            if (y.collapsed === true) s.collapsed = true
            items.push(s)
          } else if (
            typeof y.providerId === 'string' &&
            typeof y.symbol === 'string' &&
            count < MAX_ITEMS
          ) {
            const k = keyOf(y.providerId, y.symbol)
            if (seen.has(k)) continue
            seen.add(k)
            items.push({ providerId: y.providerId, symbol: y.symbol })
            count++
          }
        }
      }
      const list: Watchlist = { id, name, items }
      if (typeof x.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(x.color)) list.color = x.color
      if (typeof x.mark === 'string' && markIds.has(x.mark)) list.mark = x.mark
      if (x.protect === true) list.protect = true
      lists.push(list)
    }
  }
  const marks: Record<string, string> = {}
  if (typeof r.marks === 'object' && r.marks !== null) {
    for (const [k, v] of Object.entries(r.marks as Record<string, unknown>)) {
      if (typeof v === 'string' && markIds.has(v) && k.includes('|')) marks[k] = v
    }
  }
  return normalize({ lists, activeId: typeof r.activeId === 'string' ? r.activeId : '', marks })
}

// At least one list, a valid active list, no marker without ticker
export function normalize(state: WatchlistsState): WatchlistsState {
  const lists = state.lists.length > 0 ? state.lists : DEFAULT_STATE.lists
  const activeId = lists.some((l) => l.id === state.activeId) ? state.activeId : lists[0].id
  const marks = state.marks && Object.keys(state.marks).length > 0 ? state.marks : undefined
  return { lists, activeId, marks }
}

const mapList = (
  state: WatchlistsState,
  id: string,
  fn: (l: Watchlist) => Watchlist
): WatchlistsState => ({
  ...state,
  lists: state.lists.map((l) => (l.id === id ? fn(l) : l))
})

const sameItem = (e: WatchlistEntry, item: WatchlistItem): boolean =>
  !isSection(e) && e.providerId === item.providerId && e.symbol === item.symbol

// ---------- Markers ----------

// Gives a ticker a marker symbol (null = none). The ticker is added to the automatic list of that symbol
// (created on the first use) and removed from the one of its previous symbol (deleted when it gets empty).
export function setMark(
  state: WatchlistsState,
  item: WatchlistItem,
  markId: string | null
): WatchlistsState {
  const k = keyOf(item.providerId, item.symbol)
  const marks = { ...(state.marks ?? {}) }
  const previous = marks[k]
  if ((markId ?? undefined) === previous) return state
  if (markId) marks[k] = markId
  else delete marks[k]
  let lists = state.lists
  if (previous) {
    lists = lists
      .map((l) =>
        l.mark === previous ? { ...l, items: l.items.filter((e) => !sameItem(e, item)) } : l
      )
      .filter((l) => !(l.mark === previous && itemsOf(l).length === 0))
  }
  if (markId) {
    const def = markById(markId)
    const entry: WatchlistItem = { providerId: item.providerId, symbol: item.symbol }
    if (lists.some((l) => l.mark === markId)) {
      lists = lists.map((l) =>
        l.mark === markId &&
        !l.items.some((e) => sameItem(e, item)) &&
        itemsOf(l).length < MAX_ITEMS
          ? { ...l, items: [...l.items, entry] }
          : l
      )
    } else if (def) {
      lists = [
        ...lists,
        {
          id: newId(),
          name: `${def.glyph} ${def.label}`,
          color: def.color,
          mark: markId,
          items: [entry]
        }
      ]
    }
  }
  return normalize({ ...state, lists, marks })
}

// ---------- Lists ----------

export function addList(state: WatchlistsState, name: string): WatchlistsState {
  const list: Watchlist = { id: newId(), name, items: [] }
  return { ...state, lists: [...state.lists, list], activeId: list.id }
}

export function renameList(state: WatchlistsState, id: string, name: string): WatchlistsState {
  return mapList(state, id, (l) => ({ ...l, name }))
}

// "Protect data": the stored bars of the list's symbols are kept out of the automatic cleanup of the cache
export function protectList(state: WatchlistsState, id: string, protect: boolean): WatchlistsState {
  return mapList(state, id, (l) => {
    const { protect: _old, ...rest } = l
    void _old
    return protect ? { ...rest, protect: true } : rest
  })
}

export function colorList(
  state: WatchlistsState,
  id: string,
  color: string | null
): WatchlistsState {
  return mapList(state, id, (l) => {
    const { color: _old, ...rest } = l
    void _old
    return color ? { ...rest, color } : rest
  })
}

// Deleting an automatic list also removes the markers it gathers
export function deleteList(state: WatchlistsState, id: string): WatchlistsState {
  if (state.lists.length <= 1) return state
  const gone = state.lists.find((l) => l.id === id)
  if (!gone) return state
  const marks = { ...(state.marks ?? {}) }
  if (gone.mark) for (const k of Object.keys(marks)) if (marks[k] === gone.mark) delete marks[k]
  const lists = state.lists.filter((l) => l.id !== id)
  return normalize({ lists, activeId: state.activeId === id ? lists[0].id : state.activeId, marks })
}

export function reorderLists(state: WatchlistsState, ids: string[]): WatchlistsState {
  const byId = new Map(state.lists.map((l) => [l.id, l]))
  const lists = ids.map((id) => byId.get(id)).filter((l): l is Watchlist => !!l)
  return lists.length === state.lists.length ? { ...state, lists } : state
}

// ---------- Tickers ----------

// Adds at the end. In an automatic list this also gives the ticker that list's marker.
export function addItem(
  state: WatchlistsState,
  listId: string,
  item: WatchlistItem
): WatchlistsState {
  const list = state.lists.find((l) => l.id === listId)
  if (!list || list.items.some((e) => sameItem(e, item)) || itemsOf(list).length >= MAX_ITEMS)
    return state
  if (list.mark) return setMark(state, item, list.mark)
  return mapList(state, listId, (l) => ({ ...l, items: [...l.items, item] }))
}

// Removes from a list. In an automatic list this also removes the marker.
export function removeItem(
  state: WatchlistsState,
  listId: string,
  item: WatchlistItem
): WatchlistsState {
  const list = state.lists.find((l) => l.id === listId)
  if (!list) return state
  if (list.mark) return setMark(state, item, null)
  return mapList(state, listId, (l) => ({ ...l, items: l.items.filter((e) => !sameItem(e, item)) }))
}

// ---------- Sections ----------

export function addSection(state: WatchlistsState, listId: string, name: string): WatchlistsState {
  const s: WatchlistSection = { type: 'section', id: newId(), name }
  return mapList(state, listId, (l) => ({ ...l, items: [...l.items, s] }))
}

export function updateSection(
  state: WatchlistsState,
  listId: string,
  sectionId: string,
  patch: { name?: string; collapsed?: boolean }
): WatchlistsState {
  return mapList(state, listId, (l) => ({
    ...l,
    items: l.items.map((e) => {
      if (!isSection(e) || e.id !== sectionId) return e
      const next = { ...e, ...patch }
      if (!next.collapsed) delete next.collapsed
      return next
    })
  }))
}

// The section line goes away, its tickers stay (they join the section above)
export function removeSection(
  state: WatchlistsState,
  listId: string,
  sectionId: string
): WatchlistsState {
  return mapList(state, listId, (l) => ({
    ...l,
    items: l.items.filter((e) => !(isSection(e) && e.id === sectionId))
  }))
}

// Tickers under a section (up to the next section)
export function sectionItems(list: Watchlist, sectionId: string): WatchlistItem[] {
  const out: WatchlistItem[] = []
  let inside = false
  for (const e of list.items) {
    if (isSection(e)) inside = e.id === sectionId
    else if (inside) out.push(e)
  }
  return out
}

// The section line and its tickers go away (in an automatic list the tickers also lose their marker)
export function removeSectionWithItems(
  state: WatchlistsState,
  listId: string,
  sectionId: string
): WatchlistsState {
  const list = state.lists.find((l) => l.id === listId)
  if (!list) return state
  const gone = sectionItems(list, sectionId)
  return gone.reduce(
    (next, item) => removeItem(next, listId, item),
    removeSection(state, listId, sectionId)
  )
}

// ---------- What is shown, and drag-and-drop ----------

// Entries of a list without the tickers hidden in collapsed sections
export function visibleEntries(entries: WatchlistEntry[]): WatchlistEntry[] {
  const out: WatchlistEntry[] = []
  let hidden = false
  for (const e of entries) {
    if (isSection(e)) {
      hidden = e.collapsed === true
      out.push(e)
    } else if (!hidden) out.push(e)
  }
  return out
}

// Applies a new order of the visible entries. A collapsed section carries its hidden tickers with it.
export function reorderEntries(entries: WatchlistEntry[], visibleIds: string[]): WatchlistEntry[] {
  const units = new Map<string, WatchlistEntry[]>()
  let current: WatchlistEntry[] | null = null
  let hidden = false
  for (const e of entries) {
    if (isSection(e)) {
      current = [e]
      units.set(entryId(e), current)
      hidden = e.collapsed === true
    } else if (hidden && current) {
      current.push(e)
    } else {
      current = [e]
      units.set(entryId(e), current)
    }
  }
  const out: WatchlistEntry[] = []
  for (const id of visibleIds) {
    const u = units.get(id)
    if (u) out.push(...u)
  }
  return out.length === entries.length ? out : entries
}

export function reorderList(
  state: WatchlistsState,
  listId: string,
  visibleIds: string[]
): WatchlistsState {
  return mapList(state, listId, (l) => ({ ...l, items: reorderEntries(l.items, visibleIds) }))
}
