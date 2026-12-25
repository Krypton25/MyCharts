import { useSyncExternalStore } from 'react'
import {
  DEFAULT_SHORTCUTS,
  effectiveShortcuts,
  isCombo,
  sanitizeShortcuts,
  type ShortcutMap
} from '../../../shared/shortcuts'
import { IS_MAC } from './platform'

// The shortcuts in use: defaults + the profile's changes (preference "shortcuts", see shared/shortcuts.ts).
// App.tsx loads them with the profile and its key handler asks commandOf(); tooltips and the palette ask keyOf().

let overrides: ShortcutMap = {}
let effective: ShortcutMap = effectiveShortcuts({})
let byCombo = new Map<string, string>()
let version = 0
const listeners = new Set<() => void>()

function apply(next: ShortcutMap): void {
  overrides = next
  effective = effectiveShortcuts(next)
  byCombo = new Map(Object.entries(effective).map(([id, c]) => [c, id] as const))
  version++
  listeners.forEach((l) => l())
}

export function loadShortcuts(raw: unknown): void {
  apply(sanitizeShortcuts(raw))
}

// Changed elsewhere (another window, a browser)
if (typeof window !== 'undefined' && window.api?.prefs)
  window.api.prefs.onChanged((key, value) => {
    if (key === 'shortcuts') loadShortcuts(value)
  })

const save = (next: ShortcutMap): void => {
  apply(next)
  void window.api.prefs.set({
    key: 'shortcuts',
    value: Object.keys(next).length > 0 ? next : undefined
  })
}

// combo: a new one, '' = none, null = back to the default
export function setShortcut(id: string, combo: string | null): void {
  const next = { ...overrides }
  if (combo === null || combo === (DEFAULT_SHORTCUTS[id] ?? '')) delete next[id]
  else next[id] = combo
  // the combo leaves the command that had it
  if (combo) {
    const owner = byCombo.get(combo)
    if (owner && owner !== id) next[owner] = ''
  }
  save(next)
}

export const resetShortcuts = (): void => save({})

export const keyOf = (id: string): string | undefined => effective[id] || undefined
export const commandOf = (combo: string): string | undefined => byCombo.get(combo)
export const isChanged = (id: string): boolean => id in overrides

// Re-renders a component when the shortcuts change
export function useShortcutsVersion(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => version
  )
}

// Modifiers held, as the recorder of Settings > Shortcuts saw them go down and up: some remote-desktop tools send the
// key without setting ctrlKey / altKey / shiftKey on it
export interface HeldMods {
  ctrl: boolean
  alt: boolean
  shift: boolean
}
export const MODIFIER_KEYS = ['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'CapsLock', 'OS']

// The key of a press, when e.key is unusable ('Unidentified', empty): from e.code, then from the old keyCode
function keyFromCode(e: KeyboardEvent): string | null {
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3)
  if (/^Digit[0-9]$/.test(e.code)) return e.code.slice(5)
  if (/^F([1-9]|1[0-2])$/.test(e.code)) return e.code
  const c = e.keyCode
  if (c >= 65 && c <= 90) return String.fromCharCode(c)
  if (c >= 48 && c <= 57) return String.fromCharCode(c)
  if (c >= 96 && c <= 105) return `Num${c - 96}`
  if (c >= 112 && c <= 123) return `F${c - 111}`
  return null
}

// The combo of a key press, as shared/shortcuts.ts writes it; null for a modifier alone or a key it cannot name.
// Letters: the one typed, whatever the layout of the keyboard; by the physical key when none is typed (on macOS
// Option+T types "†", a Greek or Cyrillic layout). Keypad digits are Num0…Num9 (apart from the digits of the top row).
export function comboOf(e: KeyboardEvent, held?: HeldMods): string | null {
  if (MODIFIER_KEYS.includes(e.key)) return null
  if (e.metaKey && !IS_MAC) return null // the Windows key belongs to the system
  const k = e.key === 'Unidentified' ? '' : e.key
  let key: string | null
  if (/^Numpad[0-9]$/.test(e.code)) key = `Num${e.code.slice(6)}`
  // a sign that a command uses wins over the key it is typed with: / is Shift+3 or Shift+7 on many keyboards
  else if (/^[!-/:-@[-`{-~]$/.test(k) && byCombo.has(k) && !e.altKey) key = k
  else if (k === ',') key = k
  else if (/^Key[A-Z]$/.test(e.code) && !/^[a-z]$/i.test(k)) key = e.code.slice(3)
  else if (/^Digit[0-9]$/.test(e.code)) key = e.code.slice(5)
  else if (k === ' ') key = 'Space'
  else if (k.length === 1) key = /^[a-z]$/i.test(k) ? k.toUpperCase() : k
  else if (/^[A-Za-z][A-Za-z0-9]{1,11}$/.test(k)) key = k
  else key = keyFromCode(e)
  if (!key) return null
  const ctrl = e.ctrlKey || (IS_MAC && e.metaKey) || !!held?.ctrl
  const alt = e.altKey || !!held?.alt
  // a sign typed with Shift (?, +, :) is named by the sign alone
  const shift = (e.shiftKey || !!held?.shift) && !(key.length === 1 && !/^[A-Z0-9]$/.test(key))
  return `${ctrl ? 'Ctrl+' : ''}${alt ? 'Alt+' : ''}${shift ? 'Shift+' : ''}${key}`
}

export const canBind = isCombo
