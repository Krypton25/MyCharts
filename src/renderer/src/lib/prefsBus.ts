import { showNotice } from '../components/ConfirmHost'
import { t } from '../i18n'

// Several charts can be on screen, each with its own hooks (drawings, indicators...). Preferences they share
// (drawing templates, the script library...) are written through here: the other charts hear about it at once
// instead of keeping an old copy that they would save over the new one later.
// Changes made elsewhere (a browser, the desktop window, the main process: docs/sync.md) arrive here too, with
// REMOTE as their origin, so every listener follows them the same way.

type Listener = (key: string, value: unknown, origin: object) => void
const listeners = new Set<Listener>()
export const REMOTE: object = {}
let remoteOff: (() => void) | null = null

export function setPrefShared(key: string, value: unknown, origin: object): void {
  void window.api.prefs.set({ key, value })
  listeners.forEach((l) => l(key, value, origin))
}

export const tellNotRead = (): void => showNotice(t('prefNotRead'))

// A change made from what is saved now (add a ticker to a list, an entry to the journal), not from a copy that may be
// older or was never read. false: the profile could not be read, nothing was written.
export async function updatePref(
  key: string,
  change: (saved: unknown) => unknown,
  origin: object = {}
): Promise<boolean> {
  const res = await window.api.prefs.read(key)
  if (!res.ok) {
    tellNotRead()
    return false
  }
  setPrefShared(key, change(res.value), origin)
  return true
}

// Another profile became the active one: every component that keeps a preference takes the value of that profile.
// Without it, one that stays mounted (the charts) shows the old profile's value and would write it into the new one.
type ResetListener = (prefs: Record<string, unknown>) => void
const resetListeners = new Set<ResetListener>()

export function resetSharedPrefs(prefs: Record<string, unknown>): void {
  resetListeners.forEach((l) => l(prefs))
}

export function onPrefsReset(listener: ResetListener): () => void {
  resetListeners.add(listener)
  return () => {
    resetListeners.delete(listener)
  }
}

export function onPrefShared(listener: Listener): () => void {
  listeners.add(listener)
  remoteOff ??= window.api.prefs.onChanged((key, value) =>
    listeners.forEach((l) => l(key, value, REMOTE))
  )
  return () => {
    listeners.delete(listener)
  }
}
