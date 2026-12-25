import { t } from '../i18n'
import { addTab, sanitizeWorkspace, type CellConfig, type Workspace } from './layoutState'
import { newId } from '../../../shared/newId'

// ---------- Tab bars ----------
// Several sets of chart tabs, switched from the "Tabs" button of the title bar. The open bar's tabs are the
// `workspace` preference (everything else in the app works on it); the other bars keep theirs here, as saved.

export const MAX_BARS = 9 // the 3×3 grid of the menu
export const BAR_NAME_MAX = 16 // still readable in a cell of the grid

export interface TabBar {
  id: string
  name: string
  saved?: unknown // the tabs of a bar that is not open (sanitized when it opens again)
}

export interface TabBars {
  bars: TabBar[]
  current: number
}

const newBarId = (): string => `b${newId()}`

export const cleanBarName = (name: string): string =>
  name.replace(/\s+/g, ' ').trim().slice(0, BAR_NAME_MAX)

export function sanitizeTabBars(raw: unknown): TabBars {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const bars: TabBar[] = (Array.isArray(x.bars) ? x.bars : [])
    .slice(0, MAX_BARS)
    .map((r) => (typeof r === 'object' && r !== null ? r : {}) as Record<string, unknown>)
    .map((b) => ({
      id: typeof b.id === 'string' && b.id ? b.id.slice(0, 24) : newBarId(),
      name: (typeof b.name === 'string' && cleanBarName(b.name)) || t('tabBarDefault'),
      ...(b.saved !== undefined ? { saved: b.saved } : {})
    }))
  if (bars.length === 0) return { bars: [{ id: newBarId(), name: t('tabBarDefault') }], current: 0 }
  const current =
    typeof x.current === 'number' && x.current >= 0 && x.current < bars.length
      ? Math.floor(x.current)
      : 0
  // the open bar holds nothing: its tabs are the workspace
  return { bars: bars.map((b, i) => (i === current ? { id: b.id, name: b.name } : b)), current }
}

// Opens another bar: the tabs on screen are kept in the bar being left, the target's tabs come back.
// A bar never opened yet starts with one tab showing `from` (new cell ids: the per-chart settings stay apart).
export function switchBar(
  tb: TabBars,
  workspace: Workspace,
  target: number,
  from: CellConfig
): { tabBars: TabBars; workspace: Workspace } | null {
  if (target === tb.current || !tb.bars[target]) return null
  const saved = tb.bars[target].saved
  const next =
    saved === undefined ? addTab({ tabs: [], active: 0 }, from) : sanitizeWorkspace(saved, from)
  return {
    tabBars: {
      current: target,
      bars: tb.bars.map((b, i) =>
        i === tb.current
          ? { ...b, saved: workspace }
          : i === target
            ? { id: b.id, name: b.name }
            : b
      )
    },
    workspace: next
  }
}

export function addBar(tb: TabBars, name: string): TabBars {
  const clean = cleanBarName(name)
  if (!clean || tb.bars.length >= MAX_BARS) return tb
  return { ...tb, bars: [...tb.bars, { id: newBarId(), name: clean }] }
}

export function renameBar(tb: TabBars, index: number, name: string): TabBars {
  const clean = cleanBarName(name)
  if (!clean || !tb.bars[index]) return tb
  return { ...tb, bars: tb.bars.map((b, i) => (i === index ? { ...b, name: clean } : b)) }
}

// The open bar cannot be removed (its tabs are on screen)
export function removeBar(tb: TabBars, index: number): TabBars {
  if (index === tb.current || !tb.bars[index]) return tb
  return {
    bars: tb.bars.filter((_, i) => i !== index),
    current: tb.current > index ? tb.current - 1 : tb.current
  }
}
