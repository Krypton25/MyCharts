import { keyOf } from './keymap'
import { keysFor } from './platform'

// Keyboard shortcuts shown at the end of a tooltip, where a button has one: "Trend line (Alt+T)".
// The keys are the person's (Settings > Shortcuts, lib/keymap.ts).
export const withKeys = (label: string, keys?: string): string =>
  keys ? `${label} (${keysFor(keys)})` : label
export const toolHint = (label: string, toolId: string): string =>
  withKeys(label, keyOf(`tool:${toolId}`))
// A button of the favorites bar: the key of its tool, then the key of its place on the bar
export const favoriteHint = (label: string, toolId: string, digit: number | null): string =>
  withKeys(
    label,
    [keyOf(`tool:${toolId}`), digit === null ? undefined : keyOf(`fav:${digit}`)]
      .filter(Boolean)
      .join(', ')
  )
// The key alone, without its modifiers, for the hint drawn on a button: "Alt+1" gives "1"
export const shortKey = (combo: string | undefined): string | undefined =>
  combo?.match(/([^+]+|\+)$/)?.[0]
export const panelHint = (label: string, panelId: string): string =>
  withKeys(label, keyOf(`panel:${panelId}`))
