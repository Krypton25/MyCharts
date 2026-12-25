import { useEffect, useRef } from 'react'
import type { AgentUiRequest } from '../../../shared/agent'
import type { Drawing, DrawingKind, DrawingPoint, LineStyle } from '../../../shared/drawings'
import type { InputValue, ScriptDef } from '../../../shared/indicators'
import type { ProviderInfo } from '../../../shared/types'
import { isTimeframeName } from '../../../shared/timeframes'
import { CALC_PROVIDER } from '../../../shared/expr'
import type { IndicatorsApi } from './useIndicatorManager'
import type { DrawingsApi } from './useDrawings'
import { KINDS } from './drawingKinds'
import { CHART_TYPE_IDS } from './chartTypes'
import { symbolLabel } from './symbolLabel'
import type { ChartType } from './chartTheme'
import {
  applyChange,
  cellCount,
  patchActiveLayout,
  patchCell,
  resizeLayout,
  type LayoutState,
  type Workspace,
  type WorkspaceTab
} from './layoutState'
import { newId } from '../../../shared/newId'
import { asRecord, errorText } from '../../../shared/values'

// The window's side of the AI agents (main/agent/bridge.ts): the main process asks, this runs the same functions as
// the buttons of the app and answers. Each chart on screen registers its indicators and drawings here (ChartCell);
// the grid and the tabs come from App. `lock` (set by the main process) limits an agent to one chart.

interface ChartHandle {
  indicators: IndicatorsApi
  drawings: DrawingsApi
}
const charts = new Map<string, () => ChartHandle>() // by CellConfig.id

export function registerAgentChart(id: string, get: () => ChartHandle): () => void {
  charts.set(id, get)
  return () => {
    if (charts.get(id) === get) charts.delete(id)
  }
}

export interface AgentAppCtx {
  workspace: Workspace
  setWorkspace: (fn: (w: Workspace) => Workspace) => void
  providers: ProviderInfo[]
}

// Kinds an agent may draw: every tool placed by clicks (not the freehand ones, nor pictures)
const drawable = (kind: string): boolean => {
  const def = KINDS[kind as DrawingKind]
  return !!def && !def.freehand && kind !== 'image'
}
// A tab is named after the symbol of its active chart
const tabName = ({ layout }: WorkspaceTab): string => {
  const head = layout.cells[layout.active]
  return symbolLabel(head.providerId, head.symbol)
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const str = (a: Record<string, unknown>, k: string): string =>
  typeof a[k] === 'string' ? (a[k] as string).trim() : ''

function inputsOf(v: unknown): Record<string, InputValue> {
  const out: Record<string, InputValue> = {}
  for (const [k, x] of Object.entries(asRecord(v)))
    if (
      typeof x === 'boolean' ||
      typeof x === 'string' ||
      (typeof x === 'number' && Number.isFinite(x))
    )
      out[k] = x
  return out
}

function run(ctx: AgentAppCtx, req: AgentUiRequest): Promise<unknown> | unknown {
  const a = req.args
  const { workspace } = ctx
  const layout: LayoutState = workspace.tabs[workspace.active]?.layout ?? workspace.tabs[0].layout
  const count = cellCount(layout)
  const lock = typeof a.lock === 'string' ? a.lock : null

  const pick = (): number => {
    if (lock !== null) {
      const i = layout.cells.slice(0, count).findIndex((c) => c.id === lock)
      if (i < 0) throw new Error('The chart this agent is limited to is not on screen (other tab?)')
      return i
    }
    if (a.chart === undefined || a.chart === null) return layout.active
    const n = Number(a.chart)
    if (!Number.isInteger(n) || n < 0 || n >= count)
      throw new Error(`chart: 0 to ${count - 1} (the grid of the open tab has ${count})`)
    return n
  }
  const handleOf = (index: number): ChartHandle => {
    const get = charts.get(layout.cells[index].id)
    if (!get) throw new Error('This chart is not ready yet')
    return get()
  }
  const scripts = (): ScriptDef[] => {
    const first = charts.values().next().value
    if (!first) throw new Error('No chart on screen')
    return first().indicators.scripts
  }
  const findScript = (q: string): ScriptDef => {
    const all = scripts()
    const lower = q.toLowerCase()
    const hit =
      all.find((s) => s.id === q) ??
      all.find((s) => s.name.toLowerCase() === lower) ??
      all
        .filter((s) => s.name.toLowerCase().includes(lower))
        .sort((x, y) => x.name.length - y.name.length)[0]
    if (!hit) throw new Error(`No script named "${q}" (list_scripts)`)
    return hit
  }
  const setLayout = (fn: (l: LayoutState) => LayoutState): void =>
    ctx.setWorkspace((w) => patchActiveLayout(w, fn))

  switch (req.action) {
    case 'state': {
      const shown = layout.cells
        .slice(0, count)
        .map((c, i) => ({ c, i }))
        .filter(({ c }) => lock === null || c.id === lock)
      return {
        tabs:
          lock === null ? workspace.tabs.map((t, i) => ({ tab: i, name: tabName(t) })) : undefined,
        activeTab: workspace.active,
        grid: { cols: layout.cols, rows: layout.rows },
        activeChart: layout.active,
        charts: shown.map(({ c, i }) => {
          const h = charts.get(c.id)?.()
          return {
            chart: i,
            source: c.providerId,
            symbol: c.symbol,
            timeframe: c.timeframe,
            chartType: c.chartType,
            active: i === layout.active,
            indicators: h?.indicators.active.map((x) => ({
              uid: x.uid,
              script: x.scriptId,
              name: h.indicators.byId.get(x.scriptId)?.name ?? x.scriptId,
              visible: x.visible,
              inputs: x.inputs
            })),
            drawings: h?.drawings.list.length ?? 0
          }
        })
      }
    }
    case 'chartOf': {
      const c = layout.cells[pick()]
      return { providerId: c.providerId, symbol: c.symbol, timeframe: c.timeframe }
    }
    case 'setChart': {
      const index = pick()
      const patch: Partial<LayoutState['cells'][number]> = {}
      const source = str(a, 'source')
      const symbol = str(a, 'symbol').toUpperCase()
      if (source && source !== CALC_PROVIDER && !ctx.providers.some((p) => p.id === source))
        throw new Error(`Unknown source ${source} (list_sources)`)
      if (source) patch.providerId = source
      if (symbol) patch.symbol = symbol
      const tf = str(a, 'timeframe')
      if (tf) {
        if (!isTimeframeName(tf)) throw new Error(`Unknown timeframe ${tf}`)
        patch.timeframe = tf
      }
      const type = str(a, 'chartType')
      if (type) {
        if (!CHART_TYPE_IDS.includes(type as ChartType))
          throw new Error(`chartType: one of ${CHART_TYPE_IDS.join(', ')}`)
        patch.chartType = type as ChartType
      }
      if (!Object.keys(patch).length) throw new Error('Nothing to change')
      setLayout((l) =>
        index === l.active ? applyChange(l, index, patch) : patchCell(l, index, patch)
      )
      const c = { ...layout.cells[index], ...patch }
      return {
        chart: index,
        source: c.providerId,
        symbol: c.symbol,
        timeframe: c.timeframe,
        chartType: c.chartType
      }
    }
    case 'focusChart': {
      const index = pick()
      setLayout((l) => (l.active === index ? l : { ...l, active: index }))
      return { activeChart: index }
    }
    case 'setGrid': {
      const cols = Number(a.cols)
      const rows = Number(a.rows)
      if (![cols, rows].every((n) => Number.isInteger(n) && n >= 1 && n <= 4))
        throw new Error('cols and rows: 1 to 4')
      setLayout((l) => resizeLayout(l, cols, rows))
      return { cols, rows }
    }
    case 'selectTab': {
      const tab = Number(a.tab)
      if (!Number.isInteger(tab) || tab < 0 || tab >= workspace.tabs.length)
        throw new Error(`tab: 0 to ${workspace.tabs.length - 1}`)
      ctx.setWorkspace((w) => ({ ...w, active: tab }))
      return { activeTab: tab, name: tabName(workspace.tabs[tab]) }
    }
    case 'listScripts': {
      const q = str(a, 'query').toLowerCase()
      return scripts()
        .filter((s) => !s.superseded || s.original !== undefined)
        .filter((s) => !q || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q))
        .map((s) => ({
          id: s.id,
          name: s.name,
          ...(s.category ? { category: s.category } : {}),
          ...(s.builtin ? {} : { personal: true })
        }))
    }
    case 'scriptCode': {
      const q = str(a, 'script')
      // the uid of an indicator on the chart: its script, with the inputs it has there
      try {
        const h = handleOf(pick())
        const on = h.indicators.active.find((x) => x.uid === q)
        const def = on && h.indicators.byId.get(on.scriptId)
        if (on && def)
          return {
            id: def.id,
            name: def.name,
            code: def.code,
            inputs: on.inputs,
            native: def.native
          }
      } catch {
        // no chart needed for a script of the library
      }
      const s = findScript(q)
      return { id: s.id, name: s.name, code: s.code, native: s.native }
    }
    case 'addIndicator':
      return (async () => {
        const h = handleOf(pick())
        const s = findScript(str(a, 'script'))
        const before = new Set(h.indicators.active.map((x) => x.uid))
        h.indicators.applyTemplate(
          [{ uid: '', scriptId: s.id, inputs: inputsOf(a.inputs), visible: true }],
          'add'
        )
        for (let i = 0; i < 40; i++) {
          await wait(50)
          const added = handleOf(pick()).indicators.active.find(
            (x) => !before.has(x.uid) && x.scriptId === s.id
          )
          if (added) return { uid: added.uid, name: s.name }
        }
        throw new Error('Not added (the chart may already hold the most indicators it can)')
      })()
    case 'removeIndicator': {
      const h = handleOf(pick())
      const uid = str(a, 'uid')
      if (!h.indicators.active.some((x) => x.uid === uid))
        throw new Error('No indicator with this uid on the chart')
      h.indicators.removeIndicator(uid)
      return { removed: uid }
    }
    case 'setInputs': {
      const h = handleOf(pick())
      const uid = str(a, 'uid')
      const on = h.indicators.active.find((x) => x.uid === uid)
      if (!on) throw new Error('No indicator with this uid on the chart')
      const inputs = { ...on.inputs, ...inputsOf(a.inputs) }
      h.indicators.setInputs(uid, inputs)
      return { uid, inputs }
    }
    case 'listDrawings': {
      const h = handleOf(pick())
      return h.drawings.list.slice(0, 300).map((d) => ({
        id: d.id,
        kind: d.kind,
        points: d.points,
        color: d.color,
        ...(d.text ? { text: d.text } : {}),
        ...(d.options?.label ? { label: d.options.label } : {}),
        ...(d.locked ? { locked: true } : {}),
        ...(d.hidden ? { hidden: true } : {})
      }))
    }
    case 'addDrawing': {
      const h = handleOf(pick())
      const kind = str(a, 'kind')
      if (!drawable(kind)) throw new Error(`Unknown or unsupported drawing kind ${kind}`)
      const def = KINDS[kind as DrawingKind]
      const points: DrawingPoint[] = (Array.isArray(a.points) ? a.points : [])
        .map(asRecord)
        .filter((p) => Number.isFinite(p.time) && Number.isFinite(p.price))
        .map((p) => ({ time: Math.round(p.time as number), price: p.price as number }))
      const want = def.variable ? def.minPoints : Math.max(def.minPoints, def.clicks)
      if (points.length < want) throw new Error(`${kind} needs ${want} point(s)`)
      const color = str(a, 'color')
      const text = str(a, 'text').slice(0, 500)
      const style = str(a, 'lineStyle') as LineStyle
      const base = h.drawings.withDefaults({
        id: newId(),
        kind: kind as DrawingKind,
        points: def.variable ? points : points.slice(0, want),
        color: def.defaultColor ?? h.drawings.color,
        lineWidth: 2
      })
      const d: Drawing = {
        ...base,
        ...(/^#[0-9a-f]{6}$/i.test(color) ? { color } : {}),
        ...(text && def.hasText ? { text } : {}),
        options: {
          ...base.options,
          ...(text && !def.hasText ? { label: text } : {}),
          ...(['solid', 'dashed', 'dotted'].includes(style) ? { lineStyle: style } : {})
        }
      }
      h.drawings.add(d, false)
      return { id: d.id, kind: d.kind }
    }
    case 'removeDrawings': {
      const h = handleOf(pick())
      const ids = new Set(
        (Array.isArray(a.ids) ? a.ids : []).filter((x): x is string => typeof x === 'string')
      )
      const gone = h.drawings.list.filter((d) => ids.has(d.id) && !d.locked).map((d) => d.id)
      if (gone.length) h.drawings.removeMany(gone)
      return { removed: gone.length }
    }
  }
  throw new Error(`Unknown action ${String(req.action)}`)
}

// The AI agent button (drawing toolbar) asks App to open its panel
const panelListeners = new Set<() => void>()
export function requestAgentPanel(): void {
  panelListeners.forEach((l) => l())
}
export function onAgentPanelRequest(listener: () => void): () => void {
  panelListeners.add(listener)
  return () => {
    panelListeners.delete(listener)
  }
}

// The active chart of the open tab, for "limit this agent to the active chart"
let appCtx: AgentAppCtx | null = null
export function activeChartRef(): { id: string; label: string } | null {
  const w = appCtx?.workspace
  const l = w?.tabs[w.active]?.layout
  const c = l?.cells[l.active]
  return c ? { id: c.id, label: `${c.symbol} ${c.timeframe}` } : null
}

// App: answers the main process with the state of the moment (read through a ref, the listener is set once)
export function useAgentBridge(ctx: AgentAppCtx): void {
  const ref = useRef(ctx)
  useEffect(() => {
    ref.current = ctx
    appCtx = ctx
  })
  useEffect(() => {
    if (window.api.remote) return
    return window.api.agent.onUiRequest((req) => {
      void (async () => {
        try {
          const result = await run(ref.current, req)
          window.api.agent.uiReply({ id: req.id, ok: true, result })
        } catch (e) {
          window.api.agent.uiReply({
            id: req.id,
            ok: false,
            error: errorText(e)
          })
        }
      })()
    })
  }, [])
}
