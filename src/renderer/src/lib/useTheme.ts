import { useSyncExternalStore } from 'react'

const root = document.documentElement
const subscribe = (l: () => void): (() => void) => {
  const seen = new MutationObserver(l)
  seen.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
  return () => seen.disconnect()
}
// The theme on screen: what draws on a canvas (it cannot use the CSS variables) draws again when it changes
export const useTheme = (): string =>
  useSyncExternalStore(subscribe, () => root.dataset.theme ?? '')

export const cssVar = (name: string): string => getComputedStyle(root).getPropertyValue(name).trim()
