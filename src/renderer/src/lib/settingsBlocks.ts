import type { TextKey } from '../i18n'
import { runAction } from './actions'

// The blocks of the Settings a part of the interface can open at, framed. One table for everything:
// - the block itself: <div className="setting" id={blockId('axis')}>
// - a part of the interface without a menu of its own: data-settings="status legend" (one or more blocks, in the
//   order of the menu); SettingsMenuHost shows a small menu on right-click
// - a part that already has a right-click menu: one <SettingsItem block="axis" /> in it
export type SettingsSection =
  'appearance' | 'shortcuts' | 'market' | 'database' | 'system' | 'about'

const BLOCKS = {
  size: { section: 'appearance', label: 'scaleTitle' },
  candles: { section: 'appearance', label: 'apCandleGroup' },
  background: { section: 'appearance', label: 'apBackGroup' },
  lines: { section: 'appearance', label: 'apLineGroup' },
  axis: { section: 'appearance', label: 'apAxisGroup' },
  events: { section: 'appearance', label: 'apEventLabels' },
  status: { section: 'appearance', label: 'apStatusLine' },
  legend: { section: 'appearance', label: 'apLegend' },
  topbar: { section: 'appearance', label: 'topBarSettings' },
  tabs: { section: 'appearance', label: 'tabTitleSettings' },
  logos: { section: 'appearance', label: 'logoSettingsTitle' },
  sessions: { section: 'market', label: 'setSessions' },
  keys: { section: 'market', label: 'dataSources' },
  database: { section: 'database', label: 'prebuildModeTitle' },
  region: { section: 'system', label: 'setRegion' },
  alerts: { section: 'system', label: 'alSoundTitle' },
  webhook: { section: 'system', label: 'whTitle' },
  performance: { section: 'system', label: 'setPerformance' },
  updates: { section: 'system', label: 'setUpdates' },
  profiles: { section: 'system', label: 'settingsProfile' }
} as const satisfies Record<string, { section: SettingsSection; label: TextKey }>

export type SettingsBlock = keyof typeof BLOCKS

export const isSettingsBlock = (v: string): v is SettingsBlock => Object.hasOwn(BLOCKS, v)
export const sectionOf = (block: SettingsBlock): SettingsSection => BLOCKS[block].section
export const labelOf = (block: SettingsBlock): TextKey => BLOCKS[block].label
export const blockId = (block: SettingsBlock): string => `settings-${block}`

export const openSettings = (block: SettingsBlock): void => runAction(`settings:${block}`)

const blocksOf = (el: Element): SettingsBlock[] =>
  (el.getAttribute('data-settings') ?? '').split(' ').filter(isSettingsBlock)

// The blocks of the element pressed, or of its nearest parent that names some
export function settingsOf(target: EventTarget | null): SettingsBlock[] {
  const el = target instanceof Element ? target.closest('[data-settings]') : null
  return el ? blocksOf(el) : []
}

// Same for what lets the mouse through (the legend over the chart): the innermost element drawn at this point
export function settingsAt(root: Element, x: number, y: number): SettingsBlock[] {
  const under = [...root.querySelectorAll('[data-settings]')].filter((el) => {
    const r = el.getBoundingClientRect()
    return x >= r.left && x < r.right && y >= r.top && y < r.bottom
  })
  return under.length > 0 ? blocksOf(under[under.length - 1]) : []
}

// The shared menu, opened by hand from a part that finds its blocks itself (the time axis of a chart)
export interface SettingsMenuRequest {
  x: number
  y: number
  blocks: SettingsBlock[]
}
const listeners = new Set<(r: SettingsMenuRequest) => void>()
export const openSettingsMenu = (r: SettingsMenuRequest): void => listeners.forEach((l) => l(r))
export function onSettingsMenu(listener: (r: SettingsMenuRequest) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
