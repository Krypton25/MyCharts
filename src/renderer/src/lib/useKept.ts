import { useCallback, useRef, useSyncExternalStore } from 'react'
import { useOnline } from './online'
import { useVisibleInterval } from './visibility'
import { errorText } from '../../../shared/values'

type Failure = { ok: false; error: string }
type Fresh = { ok: true; oldAt?: number }
interface Slot {
  data: unknown
  at: number | null // when the data came
  oldAt: number | null // the main process gave a copy made then, its source did not answer
  error: string | null // of the last request
  busy: boolean
}
const EMPTY: Slot = { data: null, at: null, oldAt: null, error: null, busy: false }

// Kept for the session and shared: a tile opened again shows its figures at once, two tiles that show the same
// data make one request
const slots = new Map<string, Slot>()
const listeners = new Set<() => void>()
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
const put = (key: string, patch: Partial<Slot>): void => {
  slots.set(key, { ...(slots.get(key) ?? EMPTY), ...patch })
  listeners.forEach((l) => l())
}

async function ask(key: string, load: () => Promise<Fresh | Failure>): Promise<void> {
  if (slots.get(key)?.busy) return
  put(key, { busy: true })
  const res = await load().catch((e: unknown): Failure => ({ ok: false, error: errorText(e) }))
  put(
    key,
    res.ok
      ? { data: res, at: Date.now(), oldAt: res.oldAt ?? null, error: null, busy: false }
      : { error: res.error, busy: false }
  )
}

export interface KeptState<T> {
  data: T | null
  error: string | null
  old: number | null // time of the data when it should be newer: its source did not answer, or the app is offline
  busy: boolean
  reload: () => void
}

// Data of a tile or a panel: what is known at once, asked again every `ms` while it is on screen and when it comes
// back. A failed request keeps the old data and says so. Another `key` = other data (a region, a bank).
// `load` gets true when the person asked for fresh values.
export function useKept<T extends Fresh>(
  key: string,
  load: (force: boolean) => Promise<T | Failure>,
  ms: number,
  enabled = true
): KeptState<T> {
  const online = useOnline()
  const slot = useSyncExternalStore(subscribe, () => slots.get(key) ?? EMPTY)
  const loadRef = useRef(load)
  loadRef.current = load
  const tick = useCallback((): void => {
    const at = slots.get(key)?.at ?? 0
    if (enabled && online && Date.now() - at > ms / 2) void ask(key, () => loadRef.current(false))
  }, [enabled, key, ms, online])
  useVisibleInterval(tick, ms)
  const reload = useCallback(
    () => void (enabled && online && ask(key, () => loadRef.current(true))),
    [enabled, key, online]
  )
  return {
    data: slot.data as T | null,
    error: slot.error,
    old:
      slot.data !== null && (slot.error !== null || slot.oldAt !== null || !online)
        ? (slot.oldAt ?? slot.at)
        : null,
    busy: slot.busy,
    reload
  }
}

// An answer without the ok / error form
export const answered = <T>(p: Promise<T>): Promise<{ ok: true; value: T }> =>
  p.then((value) => ({ ok: true, value }))
