import { runAction } from './actions'
import { setPrefShared } from './prefsBus'
import { AUTO_LISTS, isSectionShown, sectionKey } from './autoWatchlists'

// A click elsewhere (a narrative of the rotation tile) opens the watchlists panel on its Auto tab, scrolled to one
// section. The preferences that pick the list and show the section are written first, so a panel mounted by this
// call reads them; the section to scroll to waits here until the Auto tab takes it.
export interface RevealTarget {
  listId: string
  title: string
}

const ORIGIN = {}
const bus = new EventTarget()
let pending: RevealTarget | null = null

const isRecord = (v: unknown): v is Record<string, boolean> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

export async function revealAutoSection(target: RevealTarget): Promise<void> {
  const list = AUTO_LISTS.find((l) => l.id === target.listId)
  const section = list?.sections.find((s) => s.title === target.title)
  if (!list || !section) return
  const res = await window.api.prefs.get()
  const shown = res.ok && isRecord(res.prefs.autoSections) ? res.prefs.autoSections : {}
  if (!isSectionShown(list, section, shown))
    setPrefShared('autoSections', { ...shown, [sectionKey(list, section)]: true }, ORIGIN)
  setPrefShared('autoWatchlist', list.id, ORIGIN)
  setPrefShared('watchlistTab', 'auto', ORIGIN)
  pending = target
  runAction('panel:watchlists')
  bus.dispatchEvent(new Event('reveal'))
}

// The section waiting to be shown, once: null when there is none
export function takeReveal(): RevealTarget | null {
  const t = pending
  pending = null
  return t
}

export function onReveal(handler: () => void): () => void {
  bus.addEventListener('reveal', handler)
  return () => bus.removeEventListener('reveal', handler)
}

// The section of the crypto narratives list that matches a narrative of the rotation tile
export function narrativeSection(narrativeId: string): RevealTarget | null {
  const list = AUTO_LISTS.find((l) => l.id === 'narratives')
  const s = list?.sections.find((x) => x.narrative === narrativeId)
  return list && s ? { listId: list.id, title: s.title } : null
}
