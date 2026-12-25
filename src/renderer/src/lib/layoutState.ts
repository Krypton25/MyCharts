import type { Timeframe } from '../../../shared/types'
import type { ActiveIndicator } from '../../../shared/indicators'
import type { ChartType } from './chartTheme'
import { CHART_TYPE_IDS } from './chartTypes'
import { isTimeframeName } from '../../../shared/timeframes'
import { newId } from '../../../shared/newId'
import { EDITION } from '../../../shared/edition'

const FIRST = { providerId: EDITION.start.providerId, symbol: EDITION.start.symbol }

// Pure logic of the chart grid (no React): the layout saved in the profile, resizing, synchronisation flags, templates.

export interface CellConfig {
  id: string // never changes: the per-chart preferences (indicators, volume) are saved under it
  providerId: string
  symbol: string
  timeframe: Timeframe
  chartType: ChartType
  typeBefore?: ChartType // the type chosen by the user, put back when a dropped symbol that forced another one (an on-chain line) is replaced
}

export interface SyncFlags {
  symbol: boolean // a new symbol is shown in every chart
  interval: boolean // same for the timeframe
  crosshair: boolean // the crosshair follows in the other charts (on by default)
  time: boolean // scrolling keeps the same last bar in every chart
  range: boolean // same visible date range in every chart (zoom included)
}

export const DEFAULT_SYNC: SyncFlags = {
  symbol: false,
  interval: false,
  crosshair: true,
  time: false,
  range: false
}

export interface LayoutState {
  cols: number
  rows: number
  cells: CellConfig[] // always MAX_CELLS entries; only the first cols x rows are shown
  active: number // index of the chart the top bar and the tools act on
  sync: SyncFlags
}

// Shapes of the Grid menu (columns x rows)
export const GRID_PRESETS: { cols: number; rows: number }[] = [
  { cols: 1, rows: 1 },
  { cols: 1, rows: 2 },
  { cols: 2, rows: 1 },
  { cols: 2, rows: 2 },
  { cols: 3, rows: 2 },
  { cols: 2, rows: 3 },
  { cols: 3, rows: 3 },
  { cols: 4, rows: 4 }
]

export const MAX_CELLS = 16
const MAX_TEMPLATES = 30
const MAX_SYMBOL = 400 // a calculated symbol is a whole expression

export const cellCount = (l: Pick<LayoutState, 'cols' | 'rows'>): number => l.cols * l.rows

// Key suffix of the per-chart preferences (indicators, volume). The very first chart of the first tab keeps
// the historical keys (empty suffix), so a profile saved before the tabs existed keeps its indicators.
export const cellKey = (cell: CellConfig): string => cell.id
export const defaultCellId = (tab: number, index: number): string =>
  tab === 0 ? (index === 0 ? '' : String(index)) : `t${tab}c${index}`

const sanitizeCell = (raw: unknown, fallback: CellConfig, id: string): CellConfig => {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return {
    id: typeof x.id === 'string' && x.id.length <= 24 ? x.id : id,
    providerId:
      typeof x.providerId === 'string' && x.providerId ? x.providerId : fallback.providerId,
    symbol:
      typeof x.symbol === 'string' && x.symbol ? x.symbol.slice(0, MAX_SYMBOL) : fallback.symbol,
    timeframe: isTimeframeName(x.timeframe) ? x.timeframe : fallback.timeframe,
    chartType: CHART_TYPE_IDS.includes(x.chartType as ChartType)
      ? (x.chartType as ChartType)
      : fallback.chartType,
    ...(CHART_TYPE_IDS.includes(x.typeBefore as ChartType)
      ? { typeBefore: x.typeBefore as ChartType }
      : {})
  }
}

export function sanitizeSync(raw: unknown): SyncFlags {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const flag = (k: keyof SyncFlags): boolean =>
    typeof x[k] === 'boolean' ? (x[k] as boolean) : DEFAULT_SYNC[k]
  return {
    symbol: flag('symbol'),
    interval: flag('interval'),
    crosshair: flag('crosshair'),
    time: flag('time'),
    range: flag('range')
  }
}

const clampDim = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 4 ? v : fallback

// What was saved (or nothing: one chart made of the former single-chart preferences) into a valid layout
export function sanitizeLayout(raw: unknown, legacy: CellConfig, tab = 0): LayoutState {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  let cols = clampDim(x.cols, 1)
  let rows = clampDim(x.rows, 1)
  if (cols * rows > MAX_CELLS) {
    cols = 1
    rows = 1
  }
  const saved = Array.isArray(x.cells) ? x.cells : []
  const first = sanitizeCell(saved[0], legacy, defaultCellId(tab, 0))
  const cells: CellConfig[] = []
  for (let i = 0; i < MAX_CELLS; i++)
    cells.push(i === 0 ? first : sanitizeCell(saved[i], first, defaultCellId(tab, i)))
  const active =
    typeof x.active === 'number' && x.active >= 0 && x.active < cols * rows
      ? Math.floor(x.active)
      : 0
  return { cols, rows, cells, active, sync: sanitizeSync(x.sync) }
}

// Other grid shape: the charts that appear start as a copy of the active chart (symbol, timeframe, type);
// the active one stays the active one when it still fits
export function resizeLayout(l: LayoutState, cols: number, rows: number): LayoutState {
  if (cols === l.cols && rows === l.rows) return l
  const before = cols * rows > 0 ? l.cols * l.rows : 0
  const count = cols * rows
  const cells = l.cells.slice()
  for (let i = before; i < count; i++) cells[i] = { ...l.cells[l.active], id: cells[i].id } // its own id stays: it carries this chart's settings
  return { ...l, cols, rows, cells, active: l.active < count ? l.active : 0 }
}

export function patchCell(l: LayoutState, index: number, patch: Partial<CellConfig>): LayoutState {
  if (index < 0 || index >= l.cells.length) return l
  const cells = l.cells.slice()
  const cur = cells[index]
  const next = { ...cur, ...patch }
  const newSymbol =
    (patch.symbol !== undefined && patch.symbol !== cur.symbol) ||
    (patch.providerId !== undefined && patch.providerId !== cur.providerId)
  if (patch.chartType !== undefined && !('typeBefore' in patch))
    delete next.typeBefore // the user picked a type: it is theirs now
  else if (newSymbol && patch.chartType === undefined && cur.typeBefore) {
    next.chartType = cur.typeBefore // the forced type does not follow to another ticker
    delete next.typeBefore
  }
  cells[index] = next
  return { ...l, cells }
}

// A change made on the active chart, spread to the others according to the sync flags
export function applyChange(
  l: LayoutState,
  index: number,
  patch: Partial<CellConfig>
): LayoutState {
  let next = patchCell(l, index, patch)
  const count = cellCount(l)
  const everyone: Partial<CellConfig> = {}
  if (l.sync.symbol && (patch.symbol !== undefined || patch.providerId !== undefined)) {
    everyone.symbol = next.cells[index].symbol
    everyone.providerId = next.cells[index].providerId
  }
  if (l.sync.interval && patch.timeframe !== undefined) everyone.timeframe = patch.timeframe
  if (Object.keys(everyone).length > 0)
    for (let i = 0; i < count; i++) if (i !== index) next = patchCell(next, i, everyone)
  return next
}

// ---------- Templates ----------

export interface IndicatorTemplate {
  id: string
  name: string
  items: ActiveIndicator[] // the indicators with their inputs and style (uids are renewed when applied)
}

export interface LayoutTemplateCell extends CellConfig {
  indicators: ActiveIndicator[]
  volume: unknown // VolumeSettings (validated when loaded by the volume hook)
  compare?: unknown // compared symbols (the same)
  capMode?: boolean // market cap instead of price
}

export interface LayoutTemplate {
  id: string
  name: string
  cols: number
  rows: number
  cells: LayoutTemplateCell[]
  sync: SyncFlags
}

const norm = (s: string): string => s.replace(/\s+/g, ' ').trim().toLowerCase()
export const uniqueName = (taken: string[], name: string): boolean =>
  !taken.some((n) => norm(n) === norm(name))

export function sanitizeIndicatorTemplates(
  raw: unknown,
  sanitizeActive: (r: unknown) => ActiveIndicator[]
): IndicatorTemplate[] {
  if (!Array.isArray(raw)) return []
  const out: IndicatorTemplate[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null || out.length >= MAX_TEMPLATES) continue
    const x = r as Record<string, unknown>
    if (typeof x.id !== 'string' || typeof x.name !== 'string' || !x.name.trim()) continue
    out.push({ id: x.id, name: x.name.slice(0, 40), items: sanitizeActive(x.items) })
  }
  return out
}

export function sanitizeLayoutTemplates(
  raw: unknown,
  sanitizeActive: (r: unknown) => ActiveIndicator[]
): LayoutTemplate[] {
  if (!Array.isArray(raw)) return []
  const out: LayoutTemplate[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null || out.length >= MAX_TEMPLATES) continue
    const x = r as Record<string, unknown>
    if (
      typeof x.id !== 'string' ||
      typeof x.name !== 'string' ||
      !x.name.trim() ||
      !Array.isArray(x.cells) ||
      x.cells.length === 0
    )
      continue
    const cols = clampDim(x.cols, 1)
    const rows = clampDim(x.rows, 1)
    if (cols * rows > MAX_CELLS) continue
    const fallback = sanitizeCell(
      x.cells[0],
      { id: '', ...FIRST, timeframe: '1d', chartType: 'candles' },
      ''
    )
    const cells: LayoutTemplateCell[] = []
    for (let i = 0; i < cols * rows; i++) {
      const c = (typeof x.cells[i] === 'object' && x.cells[i] !== null ? x.cells[i] : {}) as Record<
        string,
        unknown
      >
      cells.push({
        ...sanitizeCell(c, fallback, defaultCellId(0, i)),
        indicators: sanitizeActive(c.indicators),
        volume: c.volume,
        ...(c.compare === undefined ? {} : { compare: c.compare }),
        ...(c.capMode === true ? { capMode: true } : {})
      })
    }
    out.push({ id: x.id, name: x.name.slice(0, 40), cols, rows, cells, sync: sanitizeSync(x.sync) })
  }
  return out
}

// ---------- Tabs ----------
// A tab is a whole grid of its own. The charts of a tab keep their settings under their cell id, so switching
// tabs changes nothing on disk.

export interface WorkspaceTab {
  id: string
  layout: LayoutState
}

export interface Workspace {
  tabs: WorkspaceTab[]
  active: number
}

// 50 tabs: only the tab on screen holds live charts, the others are just a saved layout (see App)
export const MAX_TABS = 50

const newTabId = (): string => `t${newId()}`

export function sanitizeWorkspace(
  raw: unknown,
  legacy: CellConfig,
  legacyLayout?: unknown
): Workspace {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const saved = Array.isArray(x.tabs) ? x.tabs.slice(0, MAX_TABS) : []
  const tabs: WorkspaceTab[] = []
  saved.forEach((r, i) => {
    const tb = (typeof r === 'object' && r !== null ? r : {}) as Record<string, unknown>
    tabs.push({
      id: typeof tb.id === 'string' && tb.id ? tb.id : newTabId(),
      layout: sanitizeLayout(tb.layout, legacy, i)
    })
  })
  // Nothing saved yet: the single grid of the older versions becomes the first tab
  if (tabs.length === 0)
    tabs.push({ id: newTabId(), layout: sanitizeLayout(legacyLayout, legacy, 0) })
  const active =
    typeof x.active === 'number' && x.active >= 0 && x.active < tabs.length
      ? Math.floor(x.active)
      : 0
  return { tabs, active }
}

// A new tab starts as a single chart showing what the current one shows
export function addTab(w: Workspace, from: Omit<CellConfig, 'id'>): Workspace {
  if (w.tabs.length >= MAX_TABS) return w
  const index = w.tabs.length
  const id = newTabId()
  const base = sanitizeLayout(undefined, { ...from, id: `${id}c0` }, 1)
  const cells = base.cells.map((c, i) => ({ ...c, id: `${id}c${i}` }))
  return { tabs: [...w.tabs, { id, layout: { ...base, cells } }], active: index }
}

// A copy of a tab, placed after it: same grid, symbols, timeframes and chart types. `pairs` tells which cell copies which
// one, so the caller can copy the per-chart settings (indicators, volume) saved under the cell ids.
export function duplicateTab(
  w: Workspace,
  index: number
): { workspace: Workspace; pairs: { from: string; to: string }[] } | null {
  const src = w.tabs[index]
  if (!src || w.tabs.length >= MAX_TABS) return null
  const id = newTabId()
  const cells = src.layout.cells.map((c, i) => ({ ...c, id: `${id}c${i}` }))
  const pairs = src.layout.cells.map((c, i) => ({ from: c.id, to: cells[i].id }))
  const tab: WorkspaceTab = {
    id,
    layout: { ...src.layout, cells }
  }
  const tabs = [...w.tabs.slice(0, index + 1), tab, ...w.tabs.slice(index + 1)]
  return { workspace: { tabs, active: index + 1 }, pairs }
}

// Drag and drop of the tabs: the tab `from` goes before the one at `to` (to = length: at the end). The active tab
// stays the same tab, wherever it lands.
export function moveTab(w: Workspace, from: number, to: number): Workspace {
  if (
    from < 0 ||
    from >= w.tabs.length ||
    to < 0 ||
    to > w.tabs.length ||
    to === from ||
    to === from + 1
  )
    return w
  const activeId = w.tabs[w.active]?.id
  const moved = w.tabs[from]
  const rest = w.tabs.filter((_, i) => i !== from)
  const at = to > from ? to - 1 : to
  const tabs = [...rest.slice(0, at), moved, ...rest.slice(at)]
  return {
    tabs,
    active: Math.max(
      0,
      tabs.findIndex((t) => t.id === activeId)
    )
  }
}

export function closeTab(w: Workspace, index: number): Workspace {
  if (w.tabs.length <= 1) return w
  const tabs = w.tabs.filter((_, i) => i !== index)
  return {
    tabs,
    active: Math.max(0, Math.min(tabs.length - 1, w.active > index ? w.active - 1 : w.active))
  }
}

// Settings of the charts of tabs closed for a month: nobody deletes them when a tab closes (it can be opened again, and
// a browser reads them for its own tabs). A tab id holds its date ("t" + milliseconds in base 36).
const FORGET_MS = 30 * 86_400_000
export function forgottenCellKeys(prefs: Record<string, unknown>, now = Date.now()): string[] {
  const used = JSON.stringify([prefs.workspace, prefs.tabBars])
  return Object.keys(prefs).filter((key) => {
    const tab =
      /^(?:indicatorsActive|volumeSettings|compare|capMode):(t([0-9a-z]{8})[0-9a-z]*)c\d+$/.exec(
        key
      )
    return !!tab && now - parseInt(tab[2], 36) > FORGET_MS && !used.includes(`"${tab[1]}`)
  })
}

export function patchActiveLayout(w: Workspace, fn: (l: LayoutState) => LayoutState): Workspace {
  const tab = w.tabs[w.active]
  if (!tab) return w
  const layout = fn(tab.layout)
  return layout === tab.layout
    ? w
    : { ...w, tabs: w.tabs.map((t, i) => (i === w.active ? { ...t, layout } : t)) }
}
