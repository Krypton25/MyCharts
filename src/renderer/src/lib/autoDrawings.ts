import { useCallback, useEffect, useRef, useState } from 'react'
import { AUTO_DRAWINGS_KEY, type AutoDrawingsPref } from '../../../shared/indicators'
import { onPrefShared, setPrefShared } from './prefsBus'
import { sanitizeAutoDrawings } from './useIndicatorManager'

// The Auto drawings switch of the profile, for the top bar button. Every chart's indicator manager follows the
// same preference (useIndicatorManager adds the drawings switched on to its list).
export function useAutoDrawings(
  profileId: string | null
): [AutoDrawingsPref, (next: AutoDrawingsPref) => void] {
  const origin = useRef<object>({})
  const [state, setState] = useState<AutoDrawingsPref>(() => sanitizeAutoDrawings(undefined))
  const loaded = useRef(false)
  useEffect(() => {
    let cancelled = false
    loaded.current = false
    window.api.prefs.get().then((res) => {
      if (cancelled) return
      setState(sanitizeAutoDrawings(res.ok ? res.prefs[AUTO_DRAWINGS_KEY] : undefined))
      loaded.current = true
    })
    const off = onPrefShared((key, value, from) => {
      if (key === AUTO_DRAWINGS_KEY && from !== origin.current)
        setState(sanitizeAutoDrawings(value))
    })
    return () => {
      cancelled = true
      off()
    }
  }, [profileId])
  const set = useCallback((next: AutoDrawingsPref): void => {
    setState(next)
    if (loaded.current) setPrefShared(AUTO_DRAWINGS_KEY, next, origin.current)
  }, [])
  return [state, set]
}

// The ⚙ of an auto drawing in the menu: the active chart opens that drawing's settings window, at `at`, as soon as
// the drawing is on its legend (it may just have been switched on)
type AutoSettingsAsk = { scriptId: string; x: number; y: number }
// One bus for the page. Kept on globalThis: in development a hot update re-runs this module, and a fresh listener
// set would leave the mounted charts subscribed to the old one (the ⚙ of the menu then reached no chart).
const bus: { pending: AutoSettingsAsk | null; listeners: Set<() => void> } = ((
  globalThis as {
    autoSettingsBus?: { pending: AutoSettingsAsk | null; listeners: Set<() => void> }
  }
).autoSettingsBus ??= { pending: null, listeners: new Set() })

export function requestAutoSettings(scriptId: string, x: number, y: number): void {
  bus.pending = { scriptId, x, y }
  bus.listeners.forEach((l) => l())
}

export const peekAutoSettings = (): AutoSettingsAsk | null => bus.pending

export function clearAutoSettings(): void {
  bus.pending = null
}

export function onAutoSettingsRequest(listener: () => void): () => void {
  bus.listeners.add(listener)
  return () => {
    bus.listeners.delete(listener)
  }
}
