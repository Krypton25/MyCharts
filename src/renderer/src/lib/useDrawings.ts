import { syncDrawingAlerts } from './drawingAlerts'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type {
  Drawing,
  DrawingFolder,
  DrawingKind,
  DrawingOptions,
  DrawingPoint,
  DrawingTemplate,
  FibLevel
} from '../../../shared/drawings'
import { HARMONIC_SCALES, MAX_FIB_LEVELS } from '../../../shared/drawings'
import {
  KINDS,
  STAMP_MAX,
  STAMP_MIN,
  clampImage,
  defaultWidthOf,
  isDrawingKind,
  axisLabelFrom
} from './drawingKinds'
import { publishDrawings } from './drawingsStore'
import { REMOTE, onPrefShared, onPrefsReset, setPrefShared, tellNotRead } from './prefsBus'
import {
  clearHistory,
  historyState,
  historyVersion,
  recordStep,
  redoStep,
  subscribeHistory,
  undoStep
} from './drawingHistory'
import { newId } from '../../../shared/newId'

// 'cursor' = select/move ; 'select' = multi-select box ; 'eraser' = drag over drawings to delete them ; else a drawing tool
// quickMeasure: a measurement that is not saved (same as Shift+click on the chart)
export type DrawingTool = 'cursor' | 'select' | 'eraser' | 'quickMeasure' | DrawingKind

const DEFAULT_COLOR = '#2962ff'
const DEFAULT_GLYPH = '★'
const MAX_POINTS = 3000
const MAX_TEXT = 2000
const IMAGE_URL = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/ // pasted pictures only
const HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/ // #rrggbb or #rrggbbaa
const EMPTY: Drawing[] = []
const NO_FOLDERS: DrawingFolder[] = []
const MAX_FOLDERS = 100
const MAX_FOLDER_NAME = 60
const NO_IDS: string[] = []
const DEFAULTS_KEY = 'drawingDefaults'
const TEMPLATES_KEY = 'drawingTemplates'
const ACTIVE_TEMPLATE_KEY = 'drawingTemplateActive'
const MAX_TEMPLATES_PER_KIND = 30
const MAX_LABEL = 500

type Patch = Partial<
  Pick<
    Drawing,
    'points' | 'color' | 'opacity' | 'lineWidth' | 'text' | 'options' | 'hidden' | 'locked'
  >
>

// What "use as default" remembers for a kind of drawing
interface ToolDefaults {
  lineWidth: number
  options?: DrawingOptions
}
type DefaultsMap = Partial<Record<DrawingKind, ToolDefaults>>
export type TemplatesMap = Partial<Record<DrawingKind, DrawingTemplate[]>>
type ActiveTemplates = Partial<Record<DrawingKind, string>>

export interface DrawingsApi {
  ticker: string // "provider|symbol": drawings belong to it
  converted: boolean // drawn on converted prices (another currency, a market cap): a list of their own, no alert
  list: Drawing[]
  tool: DrawingTool
  setTool: (tool: DrawingTool) => void
  selectedIds: string[]
  select: (ids: string[]) => void
  toggleSelect: (id: string) => void
  color: string // color of new drawings (and of the selected ones when changed)
  setColor: (color: string) => void
  glyph: string // character used by the "symbol" stamp tool
  setGlyph: (glyph: string) => void
  hidden: boolean // "hide all drawings"
  setHidden: (hidden: boolean) => void
  hideLocked: boolean // hide / remove all also act on locked drawings (default off)
  setHideLocked: (v: boolean) => void
  settingsId: string | null // drawing whose settings panel is open
  openSettings: (id: string | null) => void
  withDefaults: (d: Drawing) => Drawing // a new drawing with the active template of its tool, else its saved defaults
  templates: TemplatesMap // saved templates, by kind of drawing
  activeTemplate: (kind: DrawingKind) => DrawingTemplate | null // template used for new drawings of this tool
  setActiveTemplate: (kind: DrawingKind, id: string | null) => void
  saveTemplate: (d: Drawing, name: string) => 'ok' | 'taken' | 'full' // saves the look of a drawing as a template
  templateNameTaken: (kind: DrawingKind, name: string, exceptId?: string) => boolean // names are unique among the templates of a tool
  updateTemplate: (d: Drawing, id: string) => void // overwrites a template with the look of a drawing
  renameTemplate: (kind: DrawingKind, id: string, name: string) => void
  deleteTemplate: (kind: DrawingKind, id: string) => void
  applyTemplate: (drawingId: string, tpl: DrawingTemplate) => void // restyles an existing drawing
  saveDefaults: (d: Drawing) => void // remember this drawing's width and options for new ones
  add: (drawing: Drawing, select?: boolean) => void
  addMany: (drawings: Drawing[], select?: boolean) => void // one undo step
  update: (id: string, patch: Patch) => void
  updateMany: (patches: Record<string, Patch>) => void
  removeMany: (ids: string[], locked?: boolean) => void // the locked ones stay unless asked
  // new stacking order, back to front; `move`: the drawing dragged also goes to this folder (null = none)
  reorder: (ids: string[], move?: { id: string; folder: string | null }) => void
  folders: DrawingFolder[] // groups of the Object tree, saved with the drawings of the ticker
  addFolder: (name: string, ids: string[]) => string | null // with these drawings in it; returns its id
  updateFolder: (id: string, patch: Partial<Omit<DrawingFolder, 'id'>>) => void
  removeFolder: (id: string) => void // its drawings stay, out of any folder
  moveToFolder: (ids: string[], folder: string | null) => void
  focusReq: { id: string; n: number } | null // last request to center the chart on a drawing (Object tree)
  focus: (id: string) => void
  undo: () => void // Ctrl+Z: the last 20 changes of this ticker's drawings
  redo: () => void // Ctrl+Y / Ctrl+Shift+Z
  canUndo: boolean
  canRedo: boolean
}

// Alerts on drawings follow them: checked a moment after the last change (a drag commits many times)
let alertSync: { timer: number; removed: Set<string>; list: Drawing[] } | null = null
function scheduleAlertSync(prev: Drawing[], next: Drawing[]): void {
  const kept = new Set(next.map((d) => d.id))
  const removed = new Set(
    [...(alertSync?.removed ?? []), ...prev.map((d) => d.id)].filter((id) => !kept.has(id))
  )
  if (alertSync) window.clearTimeout(alertSync.timer)
  alertSync = {
    removed,
    list: next,
    timer: window.setTimeout(() => {
      const job = alertSync
      alertSync = null
      if (job) void syncDrawingAlerts(job.list, [...job.removed])
    }, 400)
  }
}

export function newDrawing(
  kind: DrawingKind,
  points: DrawingPoint[],
  color: string,
  text?: string
): Drawing {
  const d: Drawing = { id: newId(), kind, points, color, lineWidth: defaultWidthOf(kind) }
  if (text !== undefined) d.text = text
  return d
}

// The look kept by defaults and templates: everything but the turn of that one drawing
const lookOf = (o: DrawingOptions | undefined): DrawingOptions | undefined => {
  if (!o || o.rotation === undefined) return o
  const rest = { ...o }
  delete rest.rotation
  return Object.keys(rest).length > 0 ? rest : undefined
}

function sanitizeOptions(raw: unknown, kind: DrawingKind): DrawingOptions | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const r = raw as Record<string, unknown>
  const o: DrawingOptions = {}
  if (r.lineStyle === 'solid' || r.lineStyle === 'dashed' || r.lineStyle === 'dotted')
    o.lineStyle = r.lineStyle
  if (typeof r.showPrices === 'boolean') o.showPrices = r.showPrices
  if (r.fibScale === 'linear' || r.fibScale === 'log') o.fibScale = r.fibScale
  if (typeof r.showTrend === 'boolean') o.showTrend = r.showTrend
  if (typeof r.extendRight === 'boolean') o.extendRight = r.extendRight
  if (typeof r.fillBands === 'boolean') o.fillBands = r.fillBands
  if (typeof r.downColor === 'string' && HEX.test(r.downColor)) o.downColor = r.downColor
  if (typeof r.showBands === 'boolean') o.showBands = r.showBands
  if (typeof r.flipped === 'boolean') o.flipped = r.flipped
  if (typeof r.asLine === 'boolean') o.asLine = r.asLine
  if (HARMONIC_SCALES.includes(r.harmScale as never))
    o.harmScale = r.harmScale as DrawingOptions['harmScale']
  if (typeof r.harmAlt === 'boolean') o.harmAlt = r.harmAlt
  if (typeof r.harmTarget === 'boolean') o.harmTarget = r.harmTarget
  if (typeof r.account === 'number' && Number.isFinite(r.account) && r.account > 0)
    o.account = r.account
  if (
    typeof r.riskPct === 'number' &&
    Number.isFinite(r.riskPct) &&
    r.riskPct > 0 &&
    r.riskPct <= 100
  ) {
    o.riskPct = r.riskPct
  }
  if (typeof r.rows === 'number' && Number.isFinite(r.rows))
    o.rows = Math.max(4, Math.min(200, Math.round(r.rows)))
  if (typeof r.label === 'string' && r.label.trim() !== '') o.label = r.label.slice(0, MAX_LABEL)
  if (r.labelV === 'top' || r.labelV === 'middle' || r.labelV === 'bottom') o.labelV = r.labelV
  if (r.labelH === 'left' || r.labelH === 'center' || r.labelH === 'right') o.labelH = r.labelH
  if (typeof r.labelSize === 'number' && Number.isFinite(r.labelSize))
    o.labelSize = Math.max(8, Math.min(60, Math.round(r.labelSize)))
  if (typeof r.labelColor === 'string' && HEX.test(r.labelColor)) o.labelColor = r.labelColor
  if (typeof r.labelBold === 'boolean') o.labelBold = r.labelBold
  const axisLabel = axisLabelFrom(r.axisLabel, kind)
  if (axisLabel) o.axisLabel = axisLabel
  if (typeof r.showValue === 'boolean') o.showValue = r.showValue
  if (r.valueV === 'top' || r.valueV === 'middle' || r.valueV === 'bottom') o.valueV = r.valueV
  if (r.valueH === 'left' || r.valueH === 'center' || r.valueH === 'right') o.valueH = r.valueH
  if (typeof r.size === 'number' && Number.isFinite(r.size))
    o.size = Math.max(STAMP_MIN, Math.min(STAMP_MAX, Math.round(r.size)))
  if (typeof r.width === 'number' && Number.isFinite(r.width)) o.width = clampImage(r.width)
  if (typeof r.aspect === 'number' && r.aspect > 0.01 && r.aspect < 100) o.aspect = r.aspect
  if (typeof r.rotation === 'number' && Number.isFinite(r.rotation)) {
    const turn = ((((Math.round(r.rotation) + 180) % 360) + 360) % 360) - 180
    if (turn !== 0) o.rotation = turn
  }
  if (Array.isArray(r.fibLevels)) {
    const levels: FibLevel[] = []
    for (const l of r.fibLevels) {
      if (typeof l !== 'object' || l === null || levels.length >= MAX_FIB_LEVELS) continue
      const q = l as Record<string, unknown>
      if (
        typeof q.value === 'number' &&
        Number.isFinite(q.value) &&
        typeof q.on === 'boolean' &&
        typeof q.color === 'string' &&
        HEX.test(q.color)
      ) {
        levels.push({ value: q.value, on: q.on, color: q.color })
      }
    }
    if (levels.length > 0) o.fibLevels = levels
  }
  return Object.keys(o).length > 0 ? o : undefined
}

function sanitizeDefaults(raw: unknown): DefaultsMap {
  const out: DefaultsMap = {}
  if (typeof raw !== 'object' || raw === null) return out
  for (const [kind, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isDrawingKind(kind) || typeof v !== 'object' || v === null) continue
    const x = v as Record<string, unknown>
    const lineWidth =
      typeof x.lineWidth === 'number' && x.lineWidth > 0 && x.lineWidth <= 10
        ? x.lineWidth
        : defaultWidthOf(kind)
    const options = sanitizeOptions(x.options, kind)
    out[kind] = options ? { lineWidth, options } : { lineWidth }
  }
  return out
}

function sanitizeTemplates(raw: unknown): TemplatesMap {
  const out: TemplatesMap = {}
  if (typeof raw !== 'object' || raw === null) return out
  for (const [kind, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!isDrawingKind(kind) || !Array.isArray(list)) continue
    const tpls: DrawingTemplate[] = []
    for (const v of list) {
      if (typeof v !== 'object' || v === null || tpls.length >= MAX_TEMPLATES_PER_KIND) continue
      const x = v as Record<string, unknown>
      if (
        typeof x.id !== 'string' ||
        typeof x.name !== 'string' ||
        typeof x.color !== 'string' ||
        !HEX.test(x.color)
      )
        continue
      const lineWidth =
        typeof x.lineWidth === 'number' && x.lineWidth > 0 && x.lineWidth <= 10
          ? x.lineWidth
          : defaultWidthOf(kind)
      const tpl: DrawingTemplate = {
        id: x.id,
        name: x.name.slice(0, 40),
        color: x.color,
        lineWidth
      }
      if (typeof x.opacity === 'number' && x.opacity >= 0.05 && x.opacity < 1)
        tpl.opacity = x.opacity
      const options = sanitizeOptions(x.options, kind)
      if (options) tpl.options = options
      tpls.push(tpl)
    }
    if (tpls.length > 0) out[kind] = tpls
  }
  return out
}

function sanitizeActiveTemplates(raw: unknown): ActiveTemplates {
  const out: ActiveTemplates = {}
  if (typeof raw !== 'object' || raw === null) return out
  for (const [kind, id] of Object.entries(raw as Record<string, unknown>)) {
    if (isDrawingKind(kind) && typeof id === 'string') out[kind] = id
  }
  return out
}

const folderName = (raw: string): string =>
  raw.replace(/\s+/g, ' ').trim().slice(0, MAX_FOLDER_NAME)

function sanitizeFolders(raw: unknown): DrawingFolder[] {
  if (!Array.isArray(raw)) return NO_FOLDERS
  const seen = new Set<string>()
  const out: DrawingFolder[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null || out.length >= MAX_FOLDERS) continue
    const x = r as Record<string, unknown>
    if (typeof x.id !== 'string' || typeof x.name !== 'string' || seen.has(x.id)) continue
    const name = folderName(x.name)
    if (!x.id || !name) continue
    seen.add(x.id)
    out.push({
      id: x.id,
      name,
      ...(x.hidden === true ? { hidden: true } : {}),
      ...(x.collapsed === true ? { collapsed: true } : {})
    })
  }
  return out
}

// Turns whatever was saved into valid drawings (never trust saved data blindly)
function sanitize(raw: unknown): Drawing[] {
  if (!Array.isArray(raw)) return EMPTY
  const out: Drawing[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null) continue
    const x = r as Record<string, unknown>
    if (typeof x.id !== 'string' || typeof x.kind !== 'string' || !isDrawingKind(x.kind)) continue
    const kind: DrawingKind = x.kind
    if (!Array.isArray(x.points)) continue
    const points: DrawingPoint[] = []
    for (const p of x.points) {
      if (typeof p !== 'object' || p === null) continue
      const q = p as Record<string, unknown>
      if (
        typeof q.time === 'number' &&
        typeof q.price === 'number' &&
        Number.isFinite(q.time) &&
        Number.isFinite(q.price) &&
        points.length < MAX_POINTS
      ) {
        points.push({ time: q.time, price: q.price })
      }
    }
    const def = KINDS[kind]
    if (points.length < def.minPoints) continue
    const text = typeof x.text === 'string' ? x.text.slice(0, MAX_TEXT) : undefined
    if ((def.hasText || kind === 'symbol') && !text) continue // an empty text or stamp is invisible: drop it
    const image = typeof x.image === 'string' && IMAGE_URL.test(x.image) ? x.image : undefined
    if (kind === 'image' && !image) continue
    const color = typeof x.color === 'string' && HEX.test(x.color) ? x.color : DEFAULT_COLOR
    const lineWidth =
      typeof x.lineWidth === 'number' && x.lineWidth > 0 && x.lineWidth <= 10
        ? x.lineWidth
        : defaultWidthOf(kind)
    const d: Drawing = { id: x.id, kind, points, color, lineWidth }
    if (typeof x.opacity === 'number' && x.opacity >= 0.05 && x.opacity < 1) d.opacity = x.opacity
    if (text !== undefined) d.text = text
    if (image !== undefined) d.image = image
    const options = sanitizeOptions(x.options, kind)
    if (options) d.options = options
    if (x.hidden === true) d.hidden = true
    if (x.locked === true) d.locked = true
    if (typeof x.folder === 'string' && x.folder.length <= MAX_FOLDER_NAME) d.folder = x.folder
    const pane = x.pane as Record<string, unknown> | null | undefined
    if (
      pane &&
      typeof pane === 'object' &&
      typeof pane.uid === 'string' &&
      typeof pane.scriptId === 'string' &&
      pane.uid.length <= MAX_LABEL &&
      pane.scriptId.length <= MAX_LABEL
    )
      d.pane = { uid: pane.uid, scriptId: pane.scriptId }
    out.push(d)
  }
  return out
}

// A change of a drawing. A locked one can only be unlocked, hidden or shown; the options go through the check of the saved
// ones at once (a box takes any number, the paint does not).
const patched = (d: Drawing, patch: Patch): Drawing => {
  if (d.locked)
    return {
      ...d,
      ...('locked' in patch ? { locked: patch.locked } : {}),
      ...('hidden' in patch ? { hidden: patch.hidden } : {})
    }
  return {
    ...d,
    ...patch,
    ...(patch.options ? { options: sanitizeOptions(patch.options, d.kind) } : {})
  }
}

// Drawings of the ticker on the chart, saved in the active profile (one preference per ticker)
export function useDrawings(
  providerId: string,
  symbol: string,
  profileId: string | null,
  ready: boolean,
  publish: boolean, // the active chart shows its drawings to the side panels (Object tree)
  unit = '' // the prices of the chart are converted ("CAD", "cap"): a line at 138 CAD is not one at 138 USD
): DrawingsApi {
  const ticker = `${providerId}|${symbol}${unit && `@${unit}`}`
  const prefKey = `drawings:${ticker}`
  const foldersKey = `drawingFolders:${ticker}`
  const [state, setState] = useState<{ key: string; list: Drawing[] }>({ key: '', list: EMPTY })
  const [folderState, setFolderState] = useState<{ key: string; list: DrawingFolder[] }>({
    key: '',
    list: NO_FOLDERS
  })
  const foldersRef = useRef(folderState)
  const foldersKeyRef = useRef(foldersKey)
  const [tool, setToolState] = useState<DrawingTool>('cursor')
  const [selectedIds, setSelectedIds] = useState<string[]>(NO_IDS)
  const [color, setColorState] = useState(DEFAULT_COLOR)
  const [glyph, setGlyph] = useState(DEFAULT_GLYPH)
  const [hidden, setHidden] = useState(false)
  const [hideLocked, setHideLocked] = useState(false)
  const [settingsId, setSettingsId] = useState<string | null>(null)
  const [focusReq, setFocusReq] = useState<{ id: string; n: number } | null>(null)
  const originRef = useRef<object>({}) // identifies this chart's hook among the others
  const stateRef = useRef(state)
  const keyRef = useRef(prefKey)
  const selectedRef = useRef(selectedIds)
  const defaultsRef = useRef<DefaultsMap>({})
  const [templates, setTemplates] = useState<TemplatesMap>({})
  const [activeTpl, setActiveTpl] = useState<ActiveTemplates>({})
  const templatesRef = useRef<TemplatesMap>({})
  const activeTplRef = useRef<ActiveTemplates>({})

  useEffect(() => {
    keyRef.current = prefKey
    foldersKeyRef.current = foldersKey
    selectedRef.current = selectedIds
  })

  // Another chart changed something we share: the drawings of this ticker, the templates, the defaults
  useEffect(
    () =>
      onPrefShared((key, value, origin) => {
        if (origin === originRef.current) return
        if (key === keyRef.current) {
          if (origin === REMOTE) clearHistory(key)
          const next = { key, list: sanitize(value) }
          stateRef.current = next
          setState(next)
        } else if (key === foldersKeyRef.current) {
          foldersRef.current = { key, list: sanitizeFolders(value) }
          setFolderState(foldersRef.current)
        } else if (key === TEMPLATES_KEY) {
          templatesRef.current = sanitizeTemplates(value)
          setTemplates(templatesRef.current)
        } else if (key === ACTIVE_TEMPLATE_KEY) {
          activeTplRef.current = sanitizeActiveTemplates(value)
          setActiveTpl(activeTplRef.current)
        } else if (key === DEFAULTS_KEY) {
          defaultsRef.current = sanitizeDefaults(value)
        }
      }),
    []
  )

  // Load the ticker's drawings (new ticker, or profile switch)
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    setToolState('cursor')
    setSelectedIds(NO_IDS)
    setSettingsId(null)
    stateRef.current = { key: '', list: EMPTY } // of the previous profile, maybe under the same key
    window.api.prefs.get().then((res) => {
      if (cancelled || !res.ok) return // nothing can be drawn over drawings that were not read
      const next = { key: prefKey, list: sanitize(res.prefs[prefKey]) }
      stateRef.current = next
      setState(next)
      foldersRef.current = {
        key: foldersKey,
        list: sanitizeFolders(res.prefs[foldersKey])
      }
      setFolderState(foldersRef.current)
    })
    return () => {
      cancelled = true
    }
  }, [ready, prefKey, foldersKey, profileId])

  // Load the saved defaults of the tools (per profile)
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    window.api.prefs.get().then((res) => {
      if (cancelled || !res.ok) return
      const { prefs } = res
      defaultsRef.current = sanitizeDefaults(prefs[DEFAULTS_KEY])
      templatesRef.current = sanitizeTemplates(prefs[TEMPLATES_KEY])
      activeTplRef.current = sanitizeActiveTemplates(prefs[ACTIVE_TEMPLATE_KEY])
      setTemplates(templatesRef.current)
      setActiveTpl(activeTplRef.current)
    })
    return () => {
      cancelled = true
    }
  }, [ready, profileId])

  useEffect(() => onPrefsReset(() => clearHistory()), [])

  // Applies a change and saves it
  const apply = useCallback((next: Drawing[]): void => {
    const key = keyRef.current
    scheduleAlertSync(stateRef.current.list, next)
    const s = { key, list: next }
    stateRef.current = s
    setState(s)
    setPrefShared(key, next.length > 0 ? next : undefined, originRef.current)
  }, [])
  // The same, as a step of the undo (nothing is saved before this ticker's drawings are loaded)
  const commit = useCallback(
    (next: Drawing[], mergeable = false): void => {
      const key = keyRef.current
      if (stateRef.current.key !== key) return tellNotRead()
      recordStep(key, stateRef.current.list, mergeable)
      apply(next)
    },
    [apply]
  )

  // Choosing a tool shows the drawings again if they were hidden
  const setTool = useCallback((t: DrawingTool): void => {
    setToolState(t)
    if (t !== 'cursor') setHidden(false)
  }, [])

  const addMany = useCallback(
    (ds: Drawing[], select = true): void => {
      if (ds.length === 0) return
      commit([...stateRef.current.list, ...ds])
      setHidden(false)
      if (select) setSelectedIds(ds.map((d) => d.id))
    },
    [commit]
  )
  const add = useCallback((d: Drawing, select = true): void => addMany([d], select), [addMany])

  const updateMany = useCallback(
    (patches: Record<string, Patch>): void => {
      commit(
        stateRef.current.list.map((d) => (patches[d.id] ? patched(d, patches[d.id]) : d)),
        true
      )
    },
    [commit]
  )

  const update = useCallback(
    (id: string, patch: Patch): void => updateMany({ [id]: patch }),
    [updateMany]
  )

  const removeMany = useCallback(
    (ids: string[], locked = false): void => {
      const asked = new Set(ids)
      const gone = new Set(
        stateRef.current.list.flatMap((d) =>
          asked.has(d.id) && (locked || !d.locked) ? [d.id] : []
        )
      )
      if (gone.size === 0) return
      commit(stateRef.current.list.filter((d) => !gone.has(d.id)))
      setSelectedIds((cur) => cur.filter((id) => !gone.has(id)))
      setSettingsId((cur) => (cur !== null && gone.has(cur) ? null : cur))
    },
    [commit]
  )

  const toggleSelect = useCallback((id: string): void => {
    setSelectedIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  }, [])

  const setColor = useCallback(
    (c: string): void => {
      setColorState(c)
      const patches: Record<string, Patch> = {}
      for (const id of selectedRef.current) patches[id] = { color: c }
      if (selectedRef.current.length > 0) updateMany(patches)
    },
    [updateMany]
  )

  const withDefaults = useCallback((d: Drawing): Drawing => {
    // An active template of the tool wins over the saved defaults
    const tpl = templatesRef.current[d.kind]?.find((x) => x.id === activeTplRef.current[d.kind])
    if (tpl) {
      const styled: Drawing = { ...d, color: tpl.color, lineWidth: tpl.lineWidth }
      if (tpl.opacity !== undefined) styled.opacity = tpl.opacity
      if (tpl.options) styled.options = tpl.options
      return styled
    }
    const df = defaultsRef.current[d.kind]
    if (!df) return d
    return df.options
      ? { ...d, lineWidth: df.lineWidth, options: df.options }
      : { ...d, lineWidth: df.lineWidth }
  }, [])

  const saveDefaults = useCallback((d: Drawing): void => {
    const look = lookOf(d.options)
    const entry: ToolDefaults = look
      ? { lineWidth: d.lineWidth, options: look }
      : { lineWidth: d.lineWidth }
    const next: DefaultsMap = { ...defaultsRef.current, [d.kind]: entry }
    defaultsRef.current = next
    setPrefShared(DEFAULTS_KEY, next, originRef.current)
  }, [])

  // ---------- Templates ----------
  const commitTemplates = useCallback((next: TemplatesMap): void => {
    templatesRef.current = next
    setTemplates(next)
    setPrefShared(TEMPLATES_KEY, Object.keys(next).length > 0 ? next : undefined, originRef.current)
  }, [])

  const commitActiveTpl = useCallback((next: ActiveTemplates): void => {
    activeTplRef.current = next
    setActiveTpl(next)
    setPrefShared(
      ACTIVE_TEMPLATE_KEY,
      Object.keys(next).length > 0 ? next : undefined,
      originRef.current
    )
  }, [])

  const templateOf = (d: Drawing, id: string, name: string): DrawingTemplate => {
    const tpl: DrawingTemplate = { id, name, color: d.color, lineWidth: d.lineWidth }
    if (d.opacity !== undefined) tpl.opacity = d.opacity
    const look = lookOf(d.options)
    if (look) tpl.options = look
    return tpl
  }

  const saveTemplate = useCallback(
    (d: Drawing, name: string): 'ok' | 'taken' | 'full' => {
      const clean = name.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Template'
      const list = templatesRef.current[d.kind] ?? []
      if (list.some((x) => x.name.toLowerCase() === clean.toLowerCase())) return 'taken'
      if (list.length >= MAX_TEMPLATES_PER_KIND) return 'full'
      commitTemplates({
        ...templatesRef.current,
        [d.kind]: [...list, templateOf(d, newId(), clean)]
      })
      return 'ok'
    },
    [commitTemplates]
  )

  const updateTemplate = useCallback(
    (d: Drawing, id: string): void => {
      const list = templatesRef.current[d.kind] ?? []
      commitTemplates({
        ...templatesRef.current,
        [d.kind]: list.map((x) => (x.id === id ? templateOf(d, id, x.name) : x))
      })
    },
    [commitTemplates]
  )

  const renameTemplate = useCallback(
    (kind: DrawingKind, id: string, name: string): void => {
      const clean = name.replace(/\s+/g, ' ').trim().slice(0, 40)
      if (!clean) return
      const list = templatesRef.current[kind] ?? []
      if (list.some((x) => x.id !== id && x.name.toLowerCase() === clean.toLowerCase())) return
      commitTemplates({
        ...templatesRef.current,
        [kind]: list.map((x) => (x.id === id ? { ...x, name: clean } : x))
      })
    },
    [commitTemplates]
  )

  const templateNameTaken = useCallback(
    (kind: DrawingKind, name: string, exceptId?: string): boolean => {
      const clean = name.replace(/\s+/g, ' ').trim().toLowerCase()
      return (templatesRef.current[kind] ?? []).some(
        (x) => x.id !== exceptId && x.name.toLowerCase() === clean
      )
    },
    []
  )

  const deleteTemplate = useCallback(
    (kind: DrawingKind, id: string): void => {
      const list = (templatesRef.current[kind] ?? []).filter((x) => x.id !== id)
      const next = { ...templatesRef.current }
      if (list.length > 0) next[kind] = list
      else delete next[kind]
      commitTemplates(next)
      if (activeTplRef.current[kind] === id) {
        const a = { ...activeTplRef.current }
        delete a[kind]
        commitActiveTpl(a)
      }
    },
    [commitTemplates, commitActiveTpl]
  )

  const setActiveTemplate = useCallback(
    (kind: DrawingKind, id: string | null): void => {
      const a = { ...activeTplRef.current }
      if (id === null) delete a[kind]
      else a[kind] = id
      commitActiveTpl(a)
    },
    [commitActiveTpl]
  )

  const activeTemplate = (kind: DrawingKind): DrawingTemplate | null =>
    templates[kind]?.find((x) => x.id === activeTpl[kind]) ?? null

  const applyTemplate = useCallback(
    (drawingId: string, tpl: DrawingTemplate): void => {
      // the drawing keeps its own turn
      const rotation = stateRef.current.list.find((d) => d.id === drawingId)?.options?.rotation
      updateMany({
        [drawingId]: {
          color: tpl.color,
          lineWidth: tpl.lineWidth,
          opacity: tpl.opacity,
          options: rotation === undefined ? tpl.options : { ...tpl.options, rotation }
        }
      })
    },
    [updateMany]
  )

  // New order of the drawings (back to front); drawings missing from the list stay on top
  const reorder = useCallback(
    (ids: string[], move?: { id: string; folder: string | null }): void => {
      const byId = new Map(stateRef.current.list.map((d) => [d.id, d]))
      const next: Drawing[] = []
      for (const id of ids) {
        const d = byId.get(id)
        if (d) {
          next.push(d)
          byId.delete(id)
        }
      }
      for (const d of byId.values()) next.push(d)
      commit(
        move
          ? next.map((d) => (d.id === move.id ? { ...d, folder: move.folder ?? undefined } : d))
          : next
      )
    },
    [commit]
  )

  // ---------- Folders of the Object tree ----------
  const commitFolders = useCallback((next: DrawingFolder[]): void => {
    const key = foldersKeyRef.current
    if (foldersRef.current.key !== key) return // not loaded yet
    foldersRef.current = { key, list: next }
    setFolderState(foldersRef.current)
    setPrefShared(key, next.length > 0 ? next : undefined, originRef.current)
  }, [])

  const moveToFolder = useCallback(
    (ids: string[], folder: string | null): void => {
      const moved = new Set(ids)
      const to = folder ?? undefined
      if (!stateRef.current.list.some((d) => moved.has(d.id) && d.folder !== to)) return
      commit(stateRef.current.list.map((d) => (moved.has(d.id) ? { ...d, folder: to } : d)))
    },
    [commit]
  )

  const addFolder = useCallback(
    (name: string, ids: string[]): string | null => {
      const { key, list } = foldersRef.current
      const clean = folderName(name)
      if (key !== foldersKeyRef.current || !clean || list.length >= MAX_FOLDERS) return null
      const id = newId()
      commitFolders([...list, { id, name: clean }])
      moveToFolder(ids, id)
      return id
    },
    [commitFolders, moveToFolder]
  )

  const updateFolder = useCallback(
    (id: string, patch: Partial<Omit<DrawingFolder, 'id'>>): void => {
      const name = patch.name === undefined ? undefined : folderName(patch.name)
      if (name === '') return
      commitFolders(
        foldersRef.current.list.map((f) =>
          f.id === id ? { ...f, ...patch, ...(name ? { name } : {}) } : f
        )
      )
    },
    [commitFolders]
  )

  const removeFolder = useCallback(
    (id: string): void => {
      moveToFolder(
        stateRef.current.list.filter((d) => d.folder === id).map((d) => d.id),
        null
      )
      commitFolders(foldersRef.current.list.filter((f) => f.id !== id))
    },
    [commitFolders, moveToFolder]
  )

  const focus = useCallback(
    (id: string): void => setFocusReq((cur) => ({ id, n: (cur?.n ?? 0) + 1 })),
    []
  )

  // Undo / redo (lib/drawingHistory.ts): the list goes back as it was; a selection that no longer exists is dropped
  useSyncExternalStore(subscribeHistory, historyVersion)
  const { canUndo, canRedo } = historyState(prefKey)
  const travel = useCallback(
    (dir: 'undo' | 'redo'): void => {
      const key = keyRef.current
      if (stateRef.current.key !== key) return
      const next =
        dir === 'undo' ? undoStep(key, stateRef.current.list) : redoStep(key, stateRef.current.list)
      if (next === null) return
      apply(next)
      const ids = new Set(next.map((d) => d.id))
      setSelectedIds((cur) => cur.filter((id) => ids.has(id)))
      setSettingsId((cur) => (cur !== null && !ids.has(cur) ? null : cur))
    },
    [apply]
  )
  const undo = useCallback(() => travel('undo'), [travel])
  const redo = useCallback(() => travel('redo'), [travel])

  const api: DrawingsApi = {
    ticker,
    converted: unit !== '',
    list: state.key === prefKey ? state.list : EMPTY,
    tool,
    setTool,
    selectedIds,
    select: setSelectedIds,
    toggleSelect,
    color,
    setColor,
    glyph,
    setGlyph,
    templateNameTaken,
    hidden,
    setHidden,
    hideLocked,
    setHideLocked,
    settingsId,
    openSettings: setSettingsId,
    withDefaults,
    templates,
    activeTemplate,
    setActiveTemplate,
    saveTemplate,
    updateTemplate,
    renameTemplate,
    deleteTemplate,
    applyTemplate,
    saveDefaults,
    add,
    addMany,
    update,
    updateMany,
    removeMany,
    reorder,
    folders: folderState.key === foldersKey ? folderState.list : NO_FOLDERS,
    addFolder,
    updateFolder,
    removeFolder,
    moveToFolder,
    focusReq,
    focus,
    undo,
    redo,
    canUndo,
    canRedo
  }

  // Let the side pane panels (Object tree) reach the drawings
  const publishRef = useRef(publish)
  useEffect(() => {
    publishRef.current = publish
    if (publish) publishDrawings(api)
  })
  useEffect(
    () => () => {
      if (publishRef.current) publishDrawings(null)
    },
    []
  )

  return api
}
