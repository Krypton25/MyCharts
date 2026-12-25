import type { Drawing } from '../../../shared/drawings'

// Undo / redo of the drawings, per ticker. The history lives here rather than in a chart's hook because the
// drawings of a ticker are shared by every chart of the grid that shows it: whichever chart made the change, any
// of them can undo it. 60 steps are kept (rolling); nothing is written to disk.

const MAX_STEPS = 60
const MERGE_MS = 600 // edits of the settings closer than this (a slider dragged, a text typed) make one step.
// Adding, deleting or reordering never merges: every drawing placed is its own step.

interface History {
  past: Drawing[][]
  future: Drawing[][]
  lastAt: number
  lastMerge: boolean // the last step recorded was an edit that may absorb the next close edit
}

const histories = new Map<string, History>()
const listeners = new Set<() => void>()
let version = 0
const emit = (): void => {
  version++
  listeners.forEach((l) => l())
}

function of(key: string): History {
  let h = histories.get(key)
  if (!h) {
    h = { past: [], future: [], lastAt: 0, lastMerge: false }
    histories.set(key, h)
  }
  return h
}

// Called before a change is applied, with the list as it was
export function recordStep(key: string, before: Drawing[], mergeable = false): void {
  const h = of(key)
  const now = Date.now()
  if (!(mergeable && h.lastMerge) || now - h.lastAt > MERGE_MS || h.past.length === 0) {
    h.past.push(before)
    if (h.past.length > MAX_STEPS) h.past.shift()
  }
  h.lastAt = now
  h.lastMerge = mergeable
  h.future = []
  emit()
}

// The list to show after an undo (null: nothing to undo); `current` goes to the redo side
export function undoStep(key: string, current: Drawing[]): Drawing[] | null {
  const h = histories.get(key)
  const prev = h?.past.pop()
  if (!h || prev === undefined) return null
  h.future.push(current)
  h.lastAt = 0
  h.lastMerge = false
  emit()
  return prev
}

export function redoStep(key: string, current: Drawing[]): Drawing[] | null {
  const h = histories.get(key)
  const next = h?.future.pop()
  if (!h || next === undefined) return null
  h.past.push(current)
  if (h.past.length > MAX_STEPS) h.past.shift()
  h.lastAt = 0
  h.lastMerge = false
  emit()
  return next
}

// The drawings of a ticker came from another screen (its additions would be undone with ours), or of every ticker:
// another profile
export function clearHistory(key?: string): void {
  if (key === undefined) histories.clear()
  else histories.delete(key)
  emit()
}

export function historyState(key: string): { canUndo: boolean; canRedo: boolean } {
  const h = histories.get(key)
  return { canUndo: (h?.past.length ?? 0) > 0, canRedo: (h?.future.length ?? 0) > 0 }
}

export function subscribeHistory(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const historyVersion = (): number => version
