import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  ActiveIndicator,
  AutoDrawingsPref,
  CustomScript,
  IndicatorStatus,
  InputValue,
  PlotStyle,
  ScriptDef,
  ScriptVersion,
  VisibilityUnit
} from '../../../shared/indicators'
import {
  AUTO_DRAWINGS_KEY,
  PANE_STRETCH_MAX,
  PANE_STRETCH_MIN,
  VISIBILITY_UNITS,
  autoUid,
  isAutoUid
} from '../../../shared/indicators'
import { BUILTIN_SCRIPTS } from './indicatorLibrary'
import { AUTO_DRAWINGS, AUTO_DRAWINGS_DEFAULT, AUTO_HARMONICS_ID } from './autoDrawScripts'
import { renamedHarmonicInputs } from '../../../shared/autodraw/harmonicSetup'
import { isPlainScript } from '../../../shared/scriptLanguage'
import { isEditableNative } from './nativeSources'
import { layoutFree } from './scriptEdit'
import { MAX_DOC, docSummary } from './scriptDoc'
import { onPrefShared, setPrefShared, tellNotRead } from './prefsBus'
import { showNotice } from '../components/ConfirmHost'
import { t } from '../i18n'
import { newId } from '../../../shared/newId'

const SCRIPTS_KEY = 'indicatorScripts'
// Included scripts edited in place: their new code, by id (the original stays in the app: Reset brings it back)
const OVERRIDES_KEY = 'builtinOverrides'
const BUILTIN_IDS = new Set(BUILTIN_SCRIPTS.map((s) => s.id))
const FAVORITES_KEY = 'indicatorFavorites'
const ACTIVE_KEY = 'indicatorsActive'
// Preference key of the indicators of chart `cell` ('' = the first chart)
export const activePrefKey = (cell: string): string => (cell ? `${ACTIVE_KEY}:${cell}` : ACTIVE_KEY)
export const defaultActiveIndicators = (): ActiveIndicator[] => [
  { uid: newId(), scriptId: 'builtin:vrvp', inputs: {}, visible: true }
]
const AXIS_LABELS_KEY = 'indicatorAxisLabels'
const MAX_CODE = 200_000
const MAX_NAME = 60
const MAX_SCRIPTS = 200
const MAX_ACTIVE = 40
export const MAX_INPUT_TEXT = 2000 // characters of a text input of a script
const MAX_VERSIONS = 20 // earlier states kept for each personal script
const MAX_SAVED_CHARS = 1_800_000 // a preference is limited to 2,000,000 characters

// Too big for a preference: fewer earlier versions of each script (the copy of a drawing of the app is up to 90 KB)
const fitSaved = (list: CustomScript[]): CustomScript[] => {
  const keeping = (n: number): CustomScript[] =>
    n >= MAX_VERSIONS ? list : list.map((c) => ({ ...c, versions: c.versions?.slice(0, n) }))
  const fits = [MAX_VERSIONS, 10, 5, 3, 1].find(
    (n) => JSON.stringify(keeping(n)).length <= MAX_SAVED_CHARS
  )
  return keeping(fits ?? 0)
}

export interface IndicatorsApi {
  scripts: ScriptDef[] // included + personal
  byId: Map<string, ScriptDef>
  favorites: string[]
  toggleFavorite: (id: string) => void
  active: ActiveIndicator[] // on the chart, in pane order
  addIndicator: (scriptId: string) => void
  removeIndicator: (uid: string) => void
  setInputs: (uid: string, inputs: Record<string, InputValue>) => void
  setVisible: (uid: string, visible: boolean) => void
  patch: (
    uid: string,
    patch: {
      style?: Record<string, PlotStyle>
      hiddenOn?: VisibilityUnit[]
      axis?: ActiveIndicator['axis']
      pane?: number
      range?: ActiveIndicator['range'] | null
      barClose?: boolean | null // null: back to automatic
    }
  ) => void // Style / Visibility tabs, height and scale of the pane, bar close
  reorder: (uids: string[]) => void
  removeAll: () => void // takes every indicator off the chart
  applyTemplate: (items: ActiveIndicator[], mode: 'replace' | 'add') => void // puts a saved selection of indicators on the chart
  axisLabels: boolean // value labels of the indicators on the price axis (right-click on the axis)
  setAxisLabels: (show: boolean) => void
  hiddenAll: boolean // "hide indicators" of the drawing toolbar (not saved)
  setHiddenAll: (hidden: boolean) => void
  // Returns the script id. `doc` missing: the description stays as it is (always so for an included script)
  saveScript: (script: { id?: string; name: string; code: string; doc?: string }) => string
  deleteScript: (id: string) => void
  resetScript: (id: string) => void // an included script edited in place goes back to its original code
  status: Record<string, IndicatorStatus> // by uid, reported by the chart
  reportStatus: (status: Record<string, IndicatorStatus>) => void
}

function sanitizeInputs(raw: unknown): Record<string, InputValue> {
  const out: Record<string, InputValue> = {}
  if (typeof raw !== 'object' || raw === null) return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k.length > 100) continue
    if (
      typeof v === 'boolean' ||
      (typeof v === 'number' && Number.isFinite(v)) ||
      (typeof v === 'string' && v.length <= MAX_INPUT_TEXT)
    ) {
      out[k] = v
    }
  }
  return out
}

function sanitizeVersions(raw: unknown): ScriptVersion[] {
  if (!Array.isArray(raw)) return []
  const out: ScriptVersion[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null || out.length >= MAX_VERSIONS) continue
    const x = r as Record<string, unknown>
    if (typeof x.code !== 'string' || x.code.length > MAX_CODE) continue
    out.push({
      name: typeof x.name === 'string' ? x.name.slice(0, MAX_NAME) : '',
      code: x.code,
      savedAt: typeof x.savedAt === 'number' ? x.savedAt : 0
    })
  }
  return out
}

function sanitizeScripts(raw: unknown, builtin = false): CustomScript[] {
  if (!Array.isArray(raw)) return []
  const out: CustomScript[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null || out.length >= MAX_SCRIPTS) continue
    const x = r as Record<string, unknown>
    if (typeof x.id !== 'string' || !(builtin ? BUILTIN_IDS.has(x.id) : x.id.startsWith('custom:')))
      continue
    if (typeof x.name !== 'string' || typeof x.code !== 'string' || x.code.length > MAX_CODE)
      continue
    out.push({
      id: x.id,
      name: x.name.slice(0, MAX_NAME),
      code: x.code,
      ...(!builtin && typeof x.doc === 'string' && x.doc !== ''
        ? { doc: x.doc.slice(0, MAX_DOC) }
        : {}),
      updatedAt: typeof x.updatedAt === 'number' ? x.updatedAt : 0,
      versions: sanitizeVersions(x.versions)
    })
  }
  return out
}

function sanitizeFavorites(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((x): x is string => typeof x === 'string').slice(0, 500)
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/

function sanitizeStyle(raw: unknown): Record<string, PlotStyle> | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const out: Record<string, PlotStyle> = {}
  for (const [title, v] of Object.entries(raw as Record<string, unknown>).slice(0, 80)) {
    if (title.length > 110 || typeof v !== 'object' || v === null) continue
    const x = v as Record<string, unknown>
    const s: PlotStyle = {}
    if (x.visible === false) s.visible = false
    if (typeof x.color === 'string' && HEX_COLOR.test(x.color)) s.color = x.color
    if (typeof x.colors === 'object' && x.colors !== null) {
      const colors = Object.entries(x.colors as Record<string, unknown>).filter(
        (e): e is [string, string] =>
          (e[0] === '*' || HEX_COLOR.test(e[0])) && typeof e[1] === 'string' && HEX_COLOR.test(e[1])
      )
      if (colors.length > 0) s.colors = Object.fromEntries(colors.slice(0, 40))
    }
    if (typeof x.lineWidth === 'number' && x.lineWidth >= 1 && x.lineWidth <= 5)
      s.lineWidth = Math.round(x.lineWidth)
    if (x.lineStyle === 'solid' || x.lineStyle === 'dashed' || x.lineStyle === 'dotted')
      s.lineStyle = x.lineStyle
    if (Object.keys(s).length > 0) out[title] = s
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function sanitizeHiddenOn(raw: unknown): VisibilityUnit[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out = VISIBILITY_UNITS.filter((u) => raw.includes(u))
  return out.length > 0 ? out : undefined
}

export function sanitizeActive(raw: unknown): ActiveIndicator[] {
  if (!Array.isArray(raw)) return []
  const out: ActiveIndicator[] = []
  for (const r of raw) {
    if (typeof r !== 'object' || r === null || out.length >= MAX_ACTIVE) continue
    const x = r as Record<string, unknown>
    if (typeof x.uid !== 'string' || typeof x.scriptId !== 'string') continue
    const a: ActiveIndicator = {
      uid: x.uid,
      scriptId: x.scriptId,
      inputs:
        x.scriptId === AUTO_HARMONICS_ID
          ? renamedHarmonicInputs(sanitizeInputs(x.inputs))
          : sanitizeInputs(x.inputs),
      visible: x.visible !== false
    }
    const style = sanitizeStyle(x.style)
    if (style) a.style = style
    const hiddenOn = sanitizeHiddenOn(x.hiddenOn)
    if (hiddenOn) a.hiddenOn = hiddenOn
    if (typeof x.barClose === 'boolean') a.barClose = x.barClose
    if (typeof x.axis === 'object' && x.axis !== null) {
      const ax = x.axis as Record<string, unknown>
      const axis: NonNullable<ActiveIndicator['axis']> = {}
      if (ax.log === true) axis.log = true
      if (ax.labels === false) axis.labels = false
      if (Object.keys(axis).length > 0) a.axis = axis
    }
    if (typeof x.pane === 'number' && x.pane >= PANE_STRETCH_MIN && x.pane <= PANE_STRETCH_MAX)
      a.pane = x.pane
    if (typeof x.range === 'object' && x.range !== null) {
      const { from, to } = x.range as Record<string, unknown>
      if (
        typeof from === 'number' &&
        typeof to === 'number' &&
        isFinite(from) &&
        isFinite(to) &&
        from < to
      )
        a.range = { from, to }
    }
    out.push(a)
  }
  return out
}

// Auto drawings of the profile: unknown ids dropped, one settings entry per script, under its auto uid
const AUTO_IDS = new Set(AUTO_DRAWINGS.map((a) => a.scriptId))
export function sanitizeAutoDrawings(raw: unknown): AutoDrawingsPref {
  if (typeof raw !== 'object' || raw === null)
    return { on: true, ids: [...AUTO_DRAWINGS_DEFAULT], items: [] } // a new profile: on
  const r = raw as Record<string, unknown>
  const ids = Array.isArray(r.ids)
    ? [...new Set(r.ids.filter((x): x is string => typeof x === 'string' && AUTO_IDS.has(x)))]
    : [...AUTO_DRAWINGS_DEFAULT]
  const items = sanitizeActive(r.items)
    .filter((a) => AUTO_IDS.has(a.scriptId))
    .map((a) => ({ ...a, uid: autoUid(a.scriptId) }))
    .filter((a, i, all) => all.findIndex((b) => b.scriptId === a.scriptId) === i)
  return { on: r.on === true, ids, items }
}

// Built-in indicators that no longer exist: dropped from the charts when a profile loads (v3.16)
const REMOVED_BUILTINS = new Set(['builtin:ns-div', 'builtin:ns-ob'])

// The working copy of NS MA Cloud became NS MA Cloud itself (v3.157): a chart that had the copy keeps it under
// the usual id, in the place of the old one when it had both
const CLOUD_ID = 'builtin:ns-ma-cloud'
const CLOUD_COPY_ID = 'builtin:ns-ma-cloud2'
const mergeCloudCopy = (list: ActiveIndicator[]): ActiveIndicator[] =>
  list.some((a) => a.scriptId === CLOUD_COPY_ID)
    ? list
        .filter((a) => a.scriptId !== CLOUD_ID)
        .map((a) => (a.scriptId === CLOUD_COPY_ID ? { ...a, scriptId: CLOUD_ID } : a))
    : list

// The indicator library of the profile: personal scripts, favorites and the indicators on the chart.
export function useIndicatorManager(
  profileId: string | null,
  ready: boolean,
  cell = '',
  reloadKey = 0
): IndicatorsApi {
  const activeKey = cell ? `${ACTIVE_KEY}:${cell}` : ACTIVE_KEY // each chart of the grid has its own list
  const originRef = useRef<object>({}) // identifies this chart's hook among the others
  const [custom, setCustom] = useState<CustomScript[]>([])
  const [overrides, setOverrides] = useState<CustomScript[]>([])
  const overridesRef = useRef(overrides)
  const [favorites, setFavorites] = useState<string[]>([])
  const [own, setActive] = useState<ActiveIndicator[]>([]) // this chart's saved list
  const [auto, setAuto] = useState<AutoDrawingsPref>(() => sanitizeAutoDrawings(undefined))
  const autoRef = useRef(auto)
  const [status, setStatus] = useState<Record<string, IndicatorStatus>>({})
  const [hiddenAll, setHiddenAll] = useState(false)
  const [axisLabels, setAxisLabelsState] = useState(true)
  const customRef = useRef(custom)
  const favoritesRef = useRef(favorites)
  const activeRef = useRef(own)
  const loadedRef = useRef(false)

  // Load from the active profile (nothing is saved before this finished)
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    loadedRef.current = false
    window.api.prefs.get().then((res) => {
      if (cancelled || !res.ok) return
      const { prefs } = res
      customRef.current = sanitizeScripts(prefs[SCRIPTS_KEY])
      overridesRef.current = sanitizeScripts(prefs[OVERRIDES_KEY], true)
      setOverrides(overridesRef.current)
      favoritesRef.current = sanitizeFavorites(prefs[FAVORITES_KEY]).filter(
        (id) => !REMOVED_BUILTINS.has(id)
      )
      // A profile that never chose gets the Visible Range Volume Profile on its charts (an empty list that was saved stays empty)
      activeRef.current =
        prefs[activeKey] === undefined
          ? [{ uid: newId(), scriptId: 'builtin:vrvp', inputs: {}, visible: true }]
          : mergeCloudCopy(sanitizeActive(prefs[activeKey])).filter(
              (a) => !REMOVED_BUILTINS.has(a.scriptId)
            )
      setCustom(customRef.current)
      setFavorites(favoritesRef.current)
      setActive(activeRef.current)
      setAxisLabelsState(prefs[AXIS_LABELS_KEY] !== false)
      autoRef.current = sanitizeAutoDrawings(prefs[AUTO_DRAWINGS_KEY])
      setAuto(autoRef.current)
      loadedRef.current = true
    })
    return () => {
      cancelled = true
    }
  }, [ready, profileId, activeKey, reloadKey])

  // The library (scripts, favorites, axis labels) is shared by the charts: follow the changes made in another one
  useEffect(
    () =>
      onPrefShared((key, value, origin) => {
        if (origin === originRef.current) return
        if (key === SCRIPTS_KEY) {
          customRef.current = sanitizeScripts(value)
          setCustom(customRef.current)
        } else if (key === OVERRIDES_KEY) {
          overridesRef.current = sanitizeScripts(value, true)
          setOverrides(overridesRef.current)
        } else if (key === FAVORITES_KEY) {
          favoritesRef.current = sanitizeFavorites(value)
          setFavorites(favoritesRef.current)
        } else if (key === AXIS_LABELS_KEY) {
          setAxisLabelsState(value !== false)
        } else if (key === AUTO_DRAWINGS_KEY) {
          autoRef.current = sanitizeAutoDrawings(value)
          setAuto(autoRef.current)
        }
      }),
    []
  )

  const persist = useCallback((key: string, value: unknown[]): void => {
    if (!loadedRef.current) return tellNotRead()
    // the list of indicators on the chart keeps an empty value: "never chosen" and "removed everything" differ
    const keep = value.length > 0 || key.startsWith(ACTIVE_KEY)
    if (key === SCRIPTS_KEY || key === FAVORITES_KEY || key === OVERRIDES_KEY)
      setPrefShared(key, keep ? value : undefined, originRef.current)
    else void window.api.prefs.set({ key, value: keep ? value : undefined })
  }, [])

  const commitCustom = useCallback(
    (list: CustomScript[]): void => {
      const next = fitSaved(list)
      customRef.current = next
      setCustom(next)
      persist(SCRIPTS_KEY, next)
    },
    [persist]
  )
  const commitOverrides = useCallback(
    (list: CustomScript[]): void => {
      const next = fitSaved(list)
      overridesRef.current = next
      setOverrides(next)
      persist(OVERRIDES_KEY, next)
    },
    [persist]
  )
  const commitFavorites = useCallback(
    (next: string[]): void => {
      favoritesRef.current = next
      setFavorites(next)
      persist(FAVORITES_KEY, next)
    },
    [persist]
  )
  const commitActive = useCallback(
    (list: ActiveIndicator[]): void => {
      const next = list.filter((a) => !isAutoUid(a.uid)) // the auto drawings are kept apart
      activeRef.current = next
      setActive(next)
      persist(activeKey, next)
    },
    [persist, activeKey]
  )
  const commitAuto = useCallback((next: AutoDrawingsPref): void => {
    autoRef.current = next
    setAuto(next)
    if (loadedRef.current) setPrefShared(AUTO_DRAWINGS_KEY, next, originRef.current)
  }, [])
  // A change of an auto drawing's entry (inputs, style, eye) goes to the profile's auto drawings
  const changeAuto = useCallback(
    (uid: string, change: (a: ActiveIndicator) => ActiveIndicator): void => {
      const cur = autoRef.current
      const scriptId = uid.slice('auto:'.length)
      const base = cur.items.find((a) => a.scriptId === scriptId) ?? {
        uid,
        scriptId,
        inputs: {},
        visible: true
      }
      commitAuto({
        ...cur,
        items: [...cur.items.filter((a) => a.scriptId !== scriptId), change(base)]
      })
    },
    [commitAuto]
  )
  // On the chart: its own list, then the auto drawings switched on that it does not already have
  const active = useMemo<ActiveIndicator[]>(() => {
    if (!auto.on) return own
    const have = new Set(own.map((a) => a.scriptId))
    const extra = auto.ids
      .filter((id) => !have.has(id))
      .map(
        (id) =>
          auto.items.find((a) => a.scriptId === id) ?? {
            uid: autoUid(id),
            scriptId: id,
            inputs: {},
            visible: true
          }
      )
    return extra.length > 0 ? [...own, ...extra] : own
  }, [own, auto])

  const scripts = useMemo<ScriptDef[]>(
    () => [
      ...BUILTIN_SCRIPTS.map((s) => {
        const o = overrides.find((x) => x.id === s.id)
        if (!o) return s
        // a drawing of the app once edited is a script like the others; one put back to its included text (or an
        // override left by a former Pine version of it) stays computed by the app
        if (s.native)
          return isEditableNative(s.native) && isPlainScript(o.code)
            ? {
                ...s,
                native: undefined,
                editedNative: s.native,
                code: o.code,
                versions: o.versions,
                original: s.code
              }
            : { ...s, versions: o.versions?.filter((v) => isPlainScript(v.code)) }
        return layoutFree(o.code) === layoutFree(s.code)
          ? { ...s, versions: o.versions }
          : { ...s, code: o.code, versions: o.versions, original: s.code }
      }),
      ...custom.map((c) => ({
        id: c.id,
        name: c.name,
        description: docSummary(c.doc ?? ''),
        doc: c.doc,
        code: c.code,
        builtin: false,
        versions: c.versions
      }))
    ],
    [custom, overrides]
  )
  const byId = useMemo(() => new Map(scripts.map((s) => [s.id, s])), [scripts])

  const toggleFavorite = useCallback(
    (id: string): void => {
      const cur = favoritesRef.current
      commitFavorites(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])
    },
    [commitFavorites]
  )

  const addIndicator = useCallback(
    (scriptId: string): void => {
      if (activeRef.current.length >= MAX_ACTIVE)
        return showNotice(t('indFull').replace('{n}', String(MAX_ACTIVE)))
      commitActive([...activeRef.current, { uid: newId(), scriptId, inputs: {}, visible: true }])
    },
    [commitActive]
  )

  const removeIndicator = useCallback(
    (uid: string): void => {
      if (isAutoUid(uid)) {
        // taken off the chart: unticked in the Auto drawings menu
        const cur = autoRef.current
        commitAuto({ ...cur, ids: cur.ids.filter((id) => autoUid(id) !== uid) })
      } else commitActive(activeRef.current.filter((a) => a.uid !== uid))
    },
    [commitActive, commitAuto]
  )

  const setAxisLabels = useCallback((show: boolean): void => {
    setAxisLabelsState(show)
    if (loadedRef.current)
      setPrefShared(AXIS_LABELS_KEY, show ? undefined : false, originRef.current)
  }, [])

  const removeAll = useCallback((): void => {
    commitActive([])
    if (autoRef.current.on) commitAuto({ ...autoRef.current, on: false })
  }, [commitActive, commitAuto])

  const applyTemplate = useCallback(
    (items: ActiveIndicator[], mode: 'replace' | 'add'): void => {
      const fresh = items.map((a) => ({ ...a, uid: newId() })) // new uids: the same template can be applied twice
      commitActive(
        [...(mode === 'replace' ? [] : activeRef.current), ...fresh].slice(0, MAX_ACTIVE)
      )
    },
    [commitActive]
  )

  const setInputs = useCallback(
    (uid: string, inputs: Record<string, InputValue>): void =>
      isAutoUid(uid)
        ? changeAuto(uid, (a) => ({ ...a, inputs }))
        : commitActive(activeRef.current.map((a) => (a.uid === uid ? { ...a, inputs } : a))),
    [commitActive, changeAuto]
  )

  const setVisible = useCallback(
    (uid: string, visible: boolean): void =>
      isAutoUid(uid)
        ? changeAuto(uid, (a) => ({ ...a, visible }))
        : commitActive(activeRef.current.map((a) => (a.uid === uid ? { ...a, visible } : a))),
    [commitActive, changeAuto]
  )

  const patch = useCallback(
    (
      uid: string,
      p: {
        style?: Record<string, PlotStyle>
        hiddenOn?: VisibilityUnit[]
        axis?: ActiveIndicator['axis']
        pane?: number
        range?: ActiveIndicator['range'] | null // null: back to Auto
        barClose?: boolean | null // null: back to automatic
      }
    ): void => {
      const apply = (a: ActiveIndicator): ActiveIndicator => {
        const { range, barClose, ...rest } = p
        const next: ActiveIndicator = { ...a, ...rest }
        if (range === null) delete next.range
        else if (range) next.range = range
        if (barClose === null) delete next.barClose
        else if (barClose !== undefined) next.barClose = barClose
        if (next.style && Object.keys(next.style).length === 0) delete next.style
        if (next.hiddenOn && next.hiddenOn.length === 0) delete next.hiddenOn
        if (next.axis && !next.axis.log && next.axis.labels !== false) delete next.axis
        return next
      }
      if (isAutoUid(uid)) changeAuto(uid, apply)
      else commitActive(activeRef.current.map((a) => (a.uid === uid ? apply(a) : a)))
    },
    [commitActive, changeAuto]
  )

  const reorder = useCallback(
    (uids: string[]): void => {
      const byUid = new Map(activeRef.current.map((a) => [a.uid, a]))
      const next: ActiveIndicator[] = []
      for (const uid of uids) {
        const a = byUid.get(uid)
        if (a) {
          next.push(a)
          byUid.delete(uid)
        }
      }
      for (const a of byUid.values()) next.push(a)
      commitActive(next)
    },
    [commitActive]
  )

  const saveScript = useCallback(
    (script: { id?: string; name: string; code: string; doc?: string }): string => {
      const name = script.name.trim().slice(0, MAX_NAME) || 'Untitled'
      const code = script.code.slice(0, MAX_CODE)
      const doc = script.doc?.trim().slice(0, MAX_DOC)
      const original = script.id ? BUILTIN_SCRIPTS.find((s) => s.id === script.id) : undefined
      if (original) {
        // Included script edited in place: the name stays, the replaced code goes to its history
        const cur = overridesRef.current.find((o) => o.id === original.id)
        const prevCode = cur?.code ?? original.code
        if (prevCode === code) return original.id
        const versions = [
          // (the code of a drawing of the app only declares its settings: nothing to go back to there)
          ...(original.native && !isPlainScript(prevCode)
            ? []
            : [{ name: original.name, code: prevCode, savedAt: cur?.updatedAt ?? 0 }]),
          ...(cur?.versions ?? [])
        ].slice(0, MAX_VERSIONS)
        const rest = overridesRef.current.filter((o) => o.id !== original.id)
        commitOverrides([
          ...rest,
          { id: original.id, name: original.name, code, updatedAt: Date.now(), versions }
        ])
        return original.id
      }
      const existing = script.id ? customRef.current.find((c) => c.id === script.id) : undefined
      if (existing) {
        // The state being replaced goes to the history (newest first)
        const changed = existing.code !== code || existing.name !== name
        const versions = changed
          ? [
              { name: existing.name, code: existing.code, savedAt: existing.updatedAt },
              ...(existing.versions ?? [])
            ].slice(0, MAX_VERSIONS)
          : existing.versions
        commitCustom(
          customRef.current.map((c) =>
            c.id === existing.id
              ? { ...c, name, code, doc: doc ?? c.doc, updatedAt: Date.now(), versions }
              : c
          )
        )
        return existing.id
      }
      const id = `custom:${newId()}`
      commitCustom([...customRef.current, { id, name, code, doc, updatedAt: Date.now() }])
      return id
    },
    [commitCustom, commitOverrides]
  )

  const resetScript = useCallback(
    (id: string): void => commitOverrides(overridesRef.current.filter((o) => o.id !== id)),
    [commitOverrides]
  )

  const deleteScript = useCallback(
    (id: string): void => {
      commitCustom(customRef.current.filter((c) => c.id !== id))
      commitFavorites(favoritesRef.current.filter((x) => x !== id))
      commitActive(activeRef.current.filter((a) => a.scriptId !== id))
    },
    [commitCustom, commitFavorites, commitActive]
  )

  const reportStatus = useCallback((next: Record<string, IndicatorStatus>): void => {
    setStatus((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [])

  // One object while nothing in it changes: the chart publishes it to the whole window (indicatorsStore.ts), and a
  // new one at every Live tick would render the window again, side panel and all, several times a second
  return useMemo(
    () => ({
      scripts,
      byId,
      favorites,
      toggleFavorite,
      active,
      addIndicator,
      removeIndicator,
      setInputs,
      setVisible,
      patch,
      reorder,
      removeAll,
      applyTemplate,
      axisLabels,
      setAxisLabels,
      hiddenAll,
      setHiddenAll,
      saveScript,
      deleteScript,
      resetScript,
      status,
      reportStatus
    }),
    [
      scripts,
      byId,
      favorites,
      toggleFavorite,
      active,
      addIndicator,
      removeIndicator,
      setInputs,
      setVisible,
      patch,
      reorder,
      removeAll,
      applyTemplate,
      axisLabels,
      setAxisLabels,
      hiddenAll,
      saveScript,
      deleteScript,
      resetScript,
      status,
      reportStatus
    ]
  )
}
