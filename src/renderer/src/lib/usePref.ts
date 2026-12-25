import { useCallback, useEffect, useRef, useState } from 'react'
import { onPrefShared, onPrefsReset, setPrefShared, tellNotRead } from './prefsBus'

// A saved list where an object is expected (an older version, a file edited by hand) is not used: .map on it would take
// the whole window down at every start
const kind = (v: unknown): string =>
  Array.isArray(v) ? 'list' : typeof v === 'object' && v !== null ? 'object' : 'plain'
const fits = <T>(saved: unknown, fallback: T): saved is T =>
  fallback === null || (saved !== null && saved !== undefined && kind(saved) === kind(fallback))

const RETRY_MS = 5000 // a browser whose line was cut

// A small preference of the active profile, read once and written through the shared bus so the other charts
// and panels see the change immediately. For lists of strings, favourites and the like.
// The third value says whether the saved one was read: until then `value` is the fallback and nothing is written (a
// list built on the fallback would replace the saved one).
export function usePref<T>(key: string, fallback: T): [T, (value: T) => void, boolean] {
  const [value, setValue] = useState<T>(fallback)
  const [readKey, setReadKey] = useState<string | null>(null)
  const ready = useRef(false)
  const origin = useRef<object>({})
  useEffect(() => {
    let cancelled = false
    ready.current = false
    const take = (saved: unknown): void => {
      ready.current = true
      setReadKey(key)
      setValue(fits(saved, fallback) ? saved : fallback)
    }
    let retry = 0
    const read = (): void =>
      void window.api.prefs.read(key).then((res) => {
        if (cancelled) return
        if (res.ok) take(res.value)
        else retry = window.setTimeout(read, RETRY_MS)
      })
    read()
    const off = onPrefShared((k, v, from) => {
      if (k !== key || from === origin.current) return
      cancelled = true // newer than the answer still on its way
      take(v)
    })
    const offReset = onPrefsReset((prefs) => {
      cancelled = true // an answer still on its way is the previous profile's
      take(prefs[key])
    })
    return () => {
      offReset()
      window.clearTimeout(retry)
      cancelled = true // a pane closed (or a key changed) before the saved value arrived: it is dropped
      off()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const update = useCallback(
    (next: T): void => {
      if (!ready.current) return tellNotRead()
      setValue(next)
      setPrefShared(key, next, origin.current)
    },
    [key]
  )
  return [value, update, readKey === key]
}

const QUIET_MS = 300
// The same for a size dragged with the mouse: followed at once on screen, saved when it stops moving
export function useDraggedPref<T>(key: string, fallback: T): [T, (value: T) => void] {
  const [saved, save] = usePref<T>(key, fallback)
  const [draft, setDraft] = useState<{ value: T } | null>(null)
  const waiting = useRef<{ value: T; timer: number } | null>(null)
  const flush = useCallback((): void => {
    if (!waiting.current) return
    window.clearTimeout(waiting.current.timer)
    save(waiting.current.value)
    waiting.current = null
    setDraft(null)
  }, [save])
  useEffect(() => flush, [flush])
  const set = useCallback(
    (value: T): void => {
      if (waiting.current) window.clearTimeout(waiting.current.timer)
      waiting.current = { value, timer: window.setTimeout(flush, QUIET_MS) }
      setDraft({ value })
    },
    [flush]
  )
  return [draft ? draft.value : saved, set]
}
