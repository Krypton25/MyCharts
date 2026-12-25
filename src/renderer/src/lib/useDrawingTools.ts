import { useCallback, useEffect, useRef } from 'react'
import type {
  IChartApi,
  ISeriesApi,
  Logical,
  MouseEventParams,
  SeriesType,
  Time
} from 'lightweight-charts'
import type { Candle, Timeframe } from '../../../shared/types'
import { onPrefShared } from './prefsBus'
import type { Drawing, DrawingKind, DrawingPoint } from '../../../shared/drawings'
import {
  DrawingsPrimitive,
  type CogInfo,
  type DrawingPatch,
  type Snap,
  type DrawingsViewState
} from './DrawingsPrimitive'
import type { IndicatorPane } from './useIndicators'
import {
  KINDS,
  IMAGE_MIN,
  MIN_TEXT_WIDTH,
  TEXT_FONT,
  TEXT_LINE,
  angleAt,
  isDrawingKind,
  unturn,
  type Bounds,
  type PxPoint,
  type Turn
} from './drawingKinds'
import { newDrawing, type DrawingsApi } from './useDrawings'
import { t } from '../i18n'
import { usePref } from './usePref'
import { useAppearance } from './appearance'
import {
  MAX_PASTE_TEXT,
  leavePasteTarget,
  pasteSpot,
  pictureOf,
  textHeight,
  textWidth,
  trackPasteTarget
} from './chartPaste'
import { copyDrawings, heldDrawings, placeCopies } from './drawingClipboard'
import { createEditBar } from './drawingEditBar'
import { ANN_FONT } from './drawingKindsExtra2'
import { useChartCursor } from './chartCursor'
import { alertLinesOf, drawingAlertIds, toggleDrawingAlert } from './drawingAlerts'
import { showNotice } from '../components/ConfirmHost'
import { modalOpen, typing } from './actions'

export const MAGNET_PREF = 'drawMagnet'
export const MAGNET_CANDLES_PREF = 'drawMagnetCandles' // attracted by the bars (open / high / low / close)
export const MAGNET_INDICATORS_PREF = 'drawMagnetIndicators' // attracted by the indicator lines of the price pane
export const MAGNET_MODE_PREF = 'drawMagnetMode'
// normal: attracted only from close by; strong: always on the nearest value of the bar, whatever the distance
export type MagnetMode = 'normal' | 'strong'
export const magnetModeOf = (raw: unknown): MagnetMode => (raw === 'strong' ? 'strong' : 'normal')
// The magnet at work now (null: none). Ctrl switches it the other way: off when it is on, strong when it is off.
export const magnetNow = (on: boolean, mode: MagnetMode, ctrl: boolean): MagnetMode | null =>
  ctrl ? (on ? null : 'strong') : on ? mode : null
const MAGNET_PX = 28 // the normal magnet takes hold when the pointer is this close (pixels) to a bar's open / high / low / close

interface Options {
  containerRef: { current: HTMLDivElement | null }
  chartRef: { current: IChartApi | null }
  mainSeriesRef: { current: ISeriesApi<SeriesType> | null }
  candles: Candle[] // candles on screen (live changes included): used to convert time <-> position
  drawings: DrawingsApi
  axis: { timeframe: Timeframe; log: boolean } // of the chart: an alert on a drawing follows its line there
  panes: IndicatorPane[] // the indicator panes: drawings can be made there too
  onContext?: (info: { id: string; x: number; y: number }) => void // right-click on a drawing
  crosshairRef: { current: CrosshairMagnet | null } // set here, called by the chart at each move of the crosshair
  picking: boolean // the next click chooses the first bar of a replay: it belongs to no drawing
}

// Puts the crosshair on what the magnet is attracted to; returns its price there (null: not moved)
export type CrosshairMagnet = (param: MouseEventParams) => number | null

// The last place of the mouse on the chart (pane pixels), and where the crosshair was put for it
interface CrosshairSpot {
  pane: number
  logical: Logical
  time: Time
  x: number
  y: number
  shown: PxPoint
}

// A pane that takes drawings: the price pane (key '') or an indicator pane (key = the indicator's uid), with its
// place in the chart container
interface PaneCtx {
  key: string
  index: number
  prim: DrawingsPrimitive
  top: number
  height: number
}

// The pane a drawing is shown in: '' for the price pane, an indicator's uid, null when that indicator is not drawn
export function paneOfDrawing(d: Drawing, panes: readonly IndicatorPane[]): string | null {
  const ref = d.pane
  if (!ref) return ''
  return (
    (panes.find((p) => p.uid === ref.uid) ?? panes.find((p) => p.scriptId === ref.scriptId))?.uid ??
    null
  )
}

// The drawing placed in the pane `key` ('' = the price pane)
function withPane(d: Drawing, key: string, panes: readonly IndicatorPane[]): Drawing {
  const out = { ...d }
  delete out.pane
  if (key !== '')
    out.pane = { uid: key, scriptId: panes.find((p) => p.uid === key)?.scriptId ?? '' }
  return out
}

// Where each pane that takes drawings is (container pixels)
function contextsOf(
  chart: IChartApi | null,
  el: HTMLElement | null,
  pricePrim: DrawingsPrimitive,
  panes: readonly IndicatorPane[],
  prims: ReadonlyMap<string, { prim: DrawingsPrimitive }>
): PaneCtx[] {
  if (!chart || !el) return []
  const base = el.getBoundingClientRect().top
  const all = [
    { key: '', index: 0, prim: pricePrim },
    ...panes.flatMap((p) => {
      const e = prims.get(p.uid)
      return e ? [{ key: p.uid, index: p.pane, prim: e.prim }] : []
    })
  ]
  return all.flatMap((c) => {
    try {
      const api = chart.panes()[c.index]
      const node = api?.getHTMLElement()
      return api && node
        ? [{ ...c, top: node.getBoundingClientRect().top - base, height: api.getHeight() }]
        : []
    } catch {
      return [] // the chart is being taken down
    }
  })
}

// The pane under a container point (null: on an axis, a separator, or outside)
const paneAt = (
  ctxs: readonly PaneCtx[],
  x: number,
  y: number,
  plotWidth: number
): PaneCtx | null =>
  x < 0 || x >= plotWidth ? null : (ctxs.find((c) => y >= c.top && y < c.top + c.height) ?? null)

interface Drag {
  part: 'body' | 'rotate' | number
  startX: number
  startY: number
  active: boolean // true once the pointer moved a few pixels (a simple click only selects)
  items: {
    id: string
    kind: DrawingKind
    orig: DrawingPoint[]
    origPx: PxPoint[]
    turn: Turn | null // a rotatable drawing's frame when the drag started
    only: number[] | null // the points a body drag moves (null: all)
  }[]
  moved: Record<string, DrawingPatch> | null
}

const MOVE_THRESHOLD_PX = 3
const TOUCH_SLACK_PX = 10 // a finger grabs a drawing from this much farther than the mouse
const TOUCH_DRAG_PX = 12 // a finger that moves this far while placing a point drags the next point out
const ERASE_STEP_PX = 4 // the eraser checks the path every few pixels (fast moves do not skip thin lines)
const STROKE_STEP_PX = 3 // freehand: a point is kept every few pixels
const MAX_STROKE_POINTS = 1500
const MAX_SAVED = 1_800_000 // characters of a ticker's drawings, pasted pictures included
const DOUBLE_PRESS_MS = 350
const DOUBLE_PRESS_PX = 6 // a second press this close to the last point of a path finishes it

// Draws the drawings (one primitive per pane: the main series, and a series of each indicator pane) and handles
// creating / selecting / moving / erasing / editing them.
export function useDrawingTools({
  containerRef,
  chartRef,
  mainSeriesRef,
  candles,
  drawings,
  axis,
  panes,
  onContext,
  crosshairRef,
  picking
}: Options): void {
  const primRef = useRef<DrawingsPrimitive | null>(null)
  if (primRef.current === null) primRef.current = new DrawingsPrimitive()
  const pricePrim = primRef.current
  // The primitive of each indicator pane (by the indicator's uid) and the series it is attached to
  const panePrims = useRef(new Map<string, { prim: DrawingsPrimitive; series: unknown }>())
  const panesRef = useRef(panes)
  const lastPanes = useRef<IndicatorPane[] | null>(null)
  const viewRef = useRef<Partial<DrawingsViewState>>({}) // what every primitive shows (list, selection, hidden)
  const snapRef = useRef({ candles: true, indicators: false })
  const paintRef = useRef<((key: string, info: CogInfo) => void) | null>(null) // edit bar, set by the tools
  const allPrims = (): DrawingsPrimitive[] => [
    pricePrim,
    ...[...panePrims.current.values()].map((e) => e.prim)
  ]

  const candlesRef = useRef(candles)
  const apiRef = useRef(drawings)
  const axisRef = useRef(axis)
  const contextRef = useRef(onContext)
  const pickingRef = useRef(picking)
  const placedRef = useRef<DrawingPoint[]>([]) // points already placed of the drawing being created
  const typedRef = useRef<Drawing | null>(null) // a new drawing whose text is being typed: saved with it
  const attachedRef = useRef<unknown>(null)
  // Magnet (snap to the open / high / low / close of the bar). On by default; the toolbar switch changes it and Ctrl
  // inverts it for as long as the key is held (see magnetNow).
  const [magnetOn] = usePref<boolean>(MAGNET_PREF, true)
  const [snapCandles] = usePref<boolean>(MAGNET_CANDLES_PREF, true)
  const [snapIndicators] = usePref<boolean>(MAGNET_INDICATORS_PREF, false)
  const [savedMode] = usePref<MagnetMode>(MAGNET_MODE_PREF, 'normal')
  const magnetMode = magnetModeOf(savedMode)
  const { axisDrawings } = useAppearance()
  const magnetRef = useRef({ on: magnetOn, mode: magnetMode })

  useEffect(() => {
    magnetRef.current = { on: magnetOn, mode: magnetMode }
    candlesRef.current = candles
    apiRef.current = drawings
    axisRef.current = axis
    contextRef.current = onContext
    pickingRef.current = picking
  })

  useEffect(() => {
    pricePrim.setCandlesGetter(() => candlesRef.current)
    pricePrim.setFilter((d) => !d.pane)
    pricePrim.setPaintListener((info) => paintRef.current?.('', info))
  }, [pricePrim])

  // Nothing ticked would make the magnet do nothing at all: the bars are then kept
  useEffect(() => {
    snapRef.current = { candles: snapCandles || !snapIndicators, indicators: snapIndicators }
    pricePrim.setSnapTargets(snapRef.current)
  }, [pricePrim, snapCandles, snapIndicators])

  // The main series is rebuilt when data changes, the indicator series when the indicators change: attach the
  // primitives to the current ones (runs every render)
  useEffect(() => {
    const series = mainSeriesRef.current
    if (series && attachedRef.current !== series) {
      attachedRef.current = series
      series.attachPrimitive(pricePrim)
      pricePrim.refresh()
    }
    panesRef.current = panes
    const map = panePrims.current
    for (const [uid, e] of map) {
      if (panes.some((p) => p.uid === uid)) continue
      try {
        ;(e.series as ISeriesApi<SeriesType> | null)?.detachPrimitive(e.prim)
      } catch {
        /* the series is already gone */
      }
      map.delete(uid)
    }
    const chart = chartRef.current
    if (chart) {
      for (const p of panes) {
        let e = map.get(p.uid)
        if (!e) {
          const prim = new DrawingsPrimitive(true)
          const uid = p.uid
          prim.setFilter((d) => paneOfDrawing(d, panesRef.current) === uid)
          prim.setCandlesGetter(() => candlesRef.current)
          prim.setPaintListener((info) => paintRef.current?.(uid, info))
          e = { prim, series: null }
          map.set(uid, e)
        }
        e.prim.setPane(p.pane)
        const s = chart.panes()[p.pane]?.getSeries()[0] ?? null
        if (s && e.series !== s) {
          e.series = s
          s.attachPrimitive(e.prim)
        }
      }
    }
    if (lastPanes.current !== panes) {
      lastPanes.current = panes
      for (const prim of allPrims()) prim.setState(viewRef.current) // the drawings of each pane again
    }
  })

  // Ctrl+V: a text copied elsewhere becomes a text box, a picture an image drawing, where the mouse is (or in the
  // middle of the chart clicked last). A text field that has the focus keeps the normal paste.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const at = (e: PointerEvent, over: boolean): void => {
      const r = el.getBoundingClientRect()
      trackPasteTarget(el, e.clientX - r.left, e.clientY - r.top, over)
    }
    const move = (e: PointerEvent): void => at(e, true)
    const leave = (): void => leavePasteTarget(el)
    const paste = (e: ClipboardEvent): void => {
      const spot0 = pasteSpot(el)
      const chart = chartRef.current
      if (!spot0 || !chart || typing(e) || modalOpen()) return
      // the pane under the mouse (else the price pane); its own coordinates
      const ctxs = contextsOf(chart, el, pricePrim, panesRef.current, panePrims.current)
      const plotWidth = el.clientWidth - chart.priceScale('right').width()
      const c =
        (spot0.over ? paneAt(ctxs, spot0.x, spot0.y, plotWidth) : null) ??
        ctxs.find((x) => x.key === '')
      if (!c) return
      const spot = { ...spot0, y: spot0.y - c.top }
      const prim = c.prim
      const tag = (d: Drawing): Drawing => withPane(d, c.key, panesRef.current)
      const plot = chart.paneSize(c.index)
      // Top-left corner of a w × h box: at the mouse (or centred), moved so the box stays in the price pane
      const place = (w: number, h: number): { x: number; y: number } => {
        const x = spot.over ? spot.x : (plot.width - w) / 2
        const y = spot.over ? spot.y : (plot.height - h) / 2
        return {
          x: Math.max(0, Math.min(x, plot.width - w)),
          y: Math.max(0, Math.min(y, plot.height - h))
        }
      }
      const data = e.clipboardData
      if (!data) return
      // Drawings copied with Ctrl+C: their earliest point goes where the mouse is
      const copied = heldDrawings(data.getData('text/plain'))
      if (copied) {
        e.preventDefault()
        const to = prim.fromXY(
          spot.over ? spot.x : plot.width / 2,
          spot.over ? spot.y : plot.height / 2
        )
        const scale = axisRef.current.log || copied.ticker !== apiRef.current.ticker
        if (to) apiRef.current.addMany(placeCopies(copied.drawings, to, { scale }).map(tag), true)
        return
      }
      const file = [...data.items].find((i) => i.type.startsWith('image/'))?.getAsFile()
      const text = data
        .getData('text/plain')
        .replace(/\r\n?/g, '\n')
        .trim()
        .slice(0, MAX_PASTE_TEXT)
      if (!file && !text) return
      e.preventDefault()
      const api = apiRef.current
      if (file) {
        void pictureOf(file).then((pic) => {
          if (!pic) return
          // a big picture first takes at most half of the pane, whichever side limits it
          const width = Math.round(
            Math.max(IMAGE_MIN, Math.min(pic.width, plot.width / 2, plot.height / 2 / pic.aspect))
          )
          const at = place(width, width * pic.aspect)
          const p = prim.fromXY(at.x, at.y)
          if (!p) return
          const d = tag(newDrawing('image', [p], api.color))
          d.image = pic.url
          d.options = { width, aspect: pic.aspect }
          // all the drawings of a ticker are one saved value, with a limit
          if (JSON.stringify(api.list).length + pic.url.length > MAX_SAVED)
            return showNotice(t('dwPicturesFull'))
          api.add(d, true)
        })
        return
      }
      const w = textWidth(text)
      const at = place(w, textHeight(text))
      const p = prim.fromXY(at.x, at.y)
      const right = prim.fromXY(at.x + w, at.y)
      if (!p || !right) return
      api.add(api.withDefaults(tag(newDrawing('text', [p, right], api.color, text))), true)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerdown', move)
    el.addEventListener('pointerleave', leave)
    document.addEventListener('paste', paste)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerdown', move)
      el.removeEventListener('pointerleave', leave)
      document.removeEventListener('paste', paste)
    }
  }, [containerRef, chartRef, pricePrim])

  // The crosshair follows the magnet too, with the same targets as the drawing points. The magnet of the library is
  // not used (the chart stays in CrosshairMode.Normal): it sticks to every visible series of the pane, so to the
  // moving averages even with "Indicator lines" unticked. Returns the price the crosshair was put on (null: left
  // where it is).
  const ctrlRef = useRef(false)
  const magnetAt = useCallback(
    (prim: DrawingsPrimitive, x: number, y: number, ctrl: boolean): Snap | null => {
      const mode = magnetNow(magnetRef.current.on, magnetRef.current.mode, ctrl)
      const s = mode ? prim.snap(x, y) : null
      return s && (mode === 'strong' || Math.hypot(s.px.x - x, s.px.y - y) <= MAGNET_PX) ? s : null
    },
    []
  )
  const hoverRef = useRef<CrosshairSpot | null>(null)
  const placeCrosshair = useCallback(
    (h: CrosshairSpot): number | null => {
      const chart = chartRef.current
      const prim =
        h.pane === 0
          ? pricePrim
          : panePrims.current.get(panesRef.current.find((p) => p.pane === h.pane)?.uid ?? '')?.prim
      const x = chart?.timeScale().logicalToCoordinate(h.logical) ?? null
      if (!prim || x === null) return null
      const snapped = magnetAt(prim, h.x, h.y, ctrlRef.current)
      const price = snapped?.point.price ?? prim.fromXY(x, h.y)?.price
      if (price === undefined) return null
      prim.moveCrosshair(price, h.time)
      hoverRef.current = { ...h, shown: { x, y: snapped?.px.y ?? h.y } }
      return price
    },
    [chartRef, pricePrim, magnetAt]
  )
  useEffect(() => {
    crosshairRef.current = (param) => {
      const { point, logical, time } = param
      const last = hoverRef.current
      hoverRef.current = null
      if (!point || logical === undefined || time === undefined) return null
      // Without a mouse event (zoom, new data) the chart repeats the place the crosshair was put on: the height of
      // the mouse is kept from its last move. Any other place comes from a linked chart: not ours to move.
      const same =
        last !== null &&
        Math.abs(last.shown.x - point.x) < 1 &&
        Math.abs(last.shown.y - point.y) < 1
      if (!param.sourceEvent && !same) return null
      const { x, y } = param.sourceEvent || !last ? point : last
      const spot = { pane: param.paneIndex ?? 0, logical, time, x, y, shown: point }
      hoverRef.current = spot
      const free = !magnetNow(magnetRef.current.on, magnetRef.current.mode, ctrlRef.current)
      try {
        return free && param.sourceEvent ? null : placeCrosshair(spot)
      } catch {
        return null // a series being rebuilt: the crosshair stays where it is
      }
    }
    return () => {
      crosshairRef.current = null
    }
  }, [crosshairRef, placeCrosshair])
  useEffect(() => {
    const sync = (ctrl: boolean): void => {
      if (ctrlRef.current === ctrl) return
      ctrlRef.current = ctrl
      try {
        if (hoverRef.current) placeCrosshair(hoverRef.current)
      } catch {
        /* a series being rebuilt: the next move places the crosshair */
      }
    }
    const key = (e: KeyboardEvent): void => sync(e.ctrlKey || e.metaKey)
    const off = (): void => sync(false)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', off)
    }
  }, [placeCrosshair])

  useChartCursor(containerRef, chartRef)

  // Show the saved drawings, the selection and the hidden state (each pane keeps its own drawings)
  useEffect(() => {
    viewRef.current = {
      drawings: drawings.list,
      selectedIds: new Set(drawings.selectedIds),
      hidden: drawings.hidden,
      hiddenFolders: new Set(drawings.folders.filter((f) => f.hidden).map((f) => f.id)),
      hideLocked: drawings.hideLocked,
      axisLabels: axisDrawings
    }
    for (const prim of allPrims()) prim.setState(viewRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allPrims only reads refs
  }, [
    pricePrim,
    drawings.list,
    drawings.folders,
    drawings.selectedIds,
    drawings.hidden,
    drawings.hideLocked,
    axisDrawings
  ])

  // Another tool, or another ticker: forget a drawing being created
  useEffect(() => {
    placedRef.current = []
    // the text being typed on a new drawing keeps it on screen
    for (const prim of allPrims())
      prim.setState(typedRef.current ? { marquee: null } : { preview: null, marquee: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allPrims only reads refs
  }, [pricePrim, drawings.tool, drawings.ticker])

  useEffect(() => {
    const el = containerRef.current
    const wrap = el?.parentElement
    if (!el || !wrap) return

    let mode: 'drag' | 'marquee' | 'erase' | 'stroke' | null = null
    let drag: Drag | null = null
    let marqueeStart: { x: number; y: number } | null = null
    let lastErase: { x: number; y: number } | null = null
    let stroke: { kind: DrawingKind; points: DrawingPoint[]; lastX: number; lastY: number } | null =
      null
    let lastDown = { id: '', t: 0 }
    let pressOwned = false // the last press was taken by a drawing or a tool: its double-click is not the pane's
    let lastPlace = { x: 0, y: 0, t: 0 } // last point placed (a second press there finishes a path)
    // Quick measurement (Shift+click, or the Quick measure tool): first point, then frozen until the next click.
    // keep: started with Ctrl+Shift, the second click saves it as a normal measurement.
    let quick: { start: DrawingPoint; keep: boolean; frozen: boolean } | null = null
    let editor: HTMLTextAreaElement | null = null
    const erased = new Set<string>()
    // The pane being worked in (chosen at the press; a drawing being placed stays in its pane): its primitive, and
    // where it starts in the container (pointer positions are made relative to it)
    let prim = pricePrim
    let paneKey = ''
    let top = 0
    const ctxs = (): PaneCtx[] =>
      contextsOf(chartRef.current, el, pricePrim, panesRef.current, panePrims.current)
    const enter = (c: PaneCtx): void => {
      if (c.prim !== prim) prim.setState({ preview: null, marquee: null, magnet: null })
      prim = c.prim
      paneKey = c.key
      top = c.top
    }
    const inPane = (d: Drawing): Drawing => withPane(d, paneKey, panesRef.current)
    const primOf = (d: Drawing): DrawingsPrimitive => {
      const k = paneOfDrawing(d, panesRef.current)
      return k ? (panePrims.current.get(k)?.prim ?? pricePrim) : pricePrim
    }

    // Edit bar above the selected drawing (color, width, style, lock, clone, alert, settings, delete). It follows the
    // drawing at every paint.
    let alertIds = new Set<string>()
    const loadAlertIds = (): void => {
      void drawingAlertIds().then((ids) => {
        alertIds = ids
        prim.refresh()
      })
    }
    loadAlertIds()
    const offAlerts = onPrefShared((key) => key === 'alerts' && loadAlertIds())
    const drawingOf = (id: string): Drawing | undefined =>
      apiRef.current.list.find((x) => x.id === id)
    const bar = createEditBar({
      update: (id, patch) => apiRef.current.update(id, patch),
      clone: (id) => {
        const d = drawingOf(id)
        const first = d?.points.reduce((a, p) => (p.time < a.time ? p : a))
        if (!d || !first) return
        const p = primOf(d)
        const at = p.toXY(first)
        const to = at.x !== null && at.y !== null ? p.fromXY(at.x + 30, at.y) : null
        if (to)
          apiRef.current.addMany(
            placeCopies([d], { time: to.time, price: first.price }, { inFolder: true }),
            true
          )
      },
      alert: (id) => {
        const d = drawingOf(id)
        if (!d) return
        if (apiRef.current.converted) return showNotice(t('alDrawingConverted'))
        void toggleDrawingAlert(apiRef.current.ticker, d, axisRef.current).then((res) => {
          if (typeof res === 'string') showNotice(res)
        })
      },
      settings: (id) => apiRef.current.openSettings(id),
      remove: (id) => apiRef.current.removeMany([id])
    })
    wrap.appendChild(bar.el)
    // Each pane's primitive tells where its selected drawing is (pane pixels); the bar goes over it
    const cogs = new Map<string, NonNullable<CogInfo>>()
    paintRef.current = (key, info) => {
      if (info) cogs.set(key, info)
      else cogs.delete(key)
      const chart = chartRef.current
      const [entry] = cogs.entries()
      const d = entry ? drawingOf(entry[1].id) : undefined
      const c = entry ? ctxs().find((x) => x.key === entry[0]) : undefined
      if (!entry || !chart || !d || !c || mode !== null) {
        bar.hide()
        return
      }
      const b = entry[1].bounds
      bar.show(d, alertLinesOf(d, false) === null ? null : alertIds.has(d.id))
      const right = el.clientWidth - chart.priceScale('right').width()
      const w = bar.el.offsetWidth
      const h = bar.el.offsetHeight
      const mid = (b.minX + b.maxX) / 2
      const above = b.minY - h - 10
      const y = above >= 2 ? above : Math.min(b.maxY + 10, c.height - h - 2)
      bar.el.style.left = `${Math.max(2, Math.min(mid - w / 2, right - w - 2))}px`
      bar.el.style.top = `${c.top + Math.max(2, y)}px`
    }

    const inContainer = (e: PointerEvent): { x: number; y: number } => {
      const rect = el.getBoundingClientRect()
      return { x: e.clientX - rect.left, y: e.clientY - rect.top }
    }
    // The pointer in the coordinates of the pane being worked in
    const local = (e: PointerEvent): { x: number; y: number } => {
      const p = inContainer(e)
      return { x: p.x, y: p.y - top }
    }

    // The plot area of a pane under the pointer (not an axis, not a separator), or null. Taken as the pane being
    // worked in, unless a drawing is being placed (its next points stay in its pane, wherever the pointer is).
    const pressPane = (e: PointerEvent): PaneCtx | null => {
      const chart = chartRef.current
      if (!chart) return null
      const p = inContainer(e)
      const c = paneAt(ctxs(), p.x, p.y, el.clientWidth - chart.priceScale('right').width())
      if (!c) return null
      const placing = placedRef.current.length > 0 || (quick !== null && !quick.frozen)
      if (!placing) enter(c)
      return c
    }

    // The point under the pointer: on what the magnet is attracted to when it takes hold there, else free
    const pointAt = (x: number, y: number, ctrl: boolean): DrawingPoint | null => {
      const s = magnetAt(prim, x, y, ctrl)
      prim.setState({ magnet: s?.point ?? null })
      return s?.point ?? prim.fromXY(x, y)
    }

    // Touch (web client on a phone): a finger press taken by a drawing tool must not reach the chart either. The chart
    // reads touch events, which come after the pointer events: they are stopped while the press is ours.
    let ownTouch = false
    let hitSlack = 0 // findHit tolerance of the current press (wider for a finger)
    // a finger placing the first point of a two-point drawing: lifting it after a drag places the next point there
    let touchPlace: { x: number; y: number; moved: boolean } | null = null

    const swallow = (e: Event): void => {
      pressOwned = true
      if (e instanceof PointerEvent && e.pointerType !== 'mouse') ownTouch = true
      e.preventDefault()
      e.stopPropagation() // the chart (and its pan code) must not see this press
      const active = document.activeElement
      if (active instanceof HTMLElement && active !== document.body) active.blur() // commits an open text editor; so Delete reaches us
    }

    const rectOf = (a: { x: number; y: number }, x: number, y: number): Bounds => ({
      minX: Math.min(a.x, x),
      minY: Math.min(a.y, y),
      maxX: Math.max(a.x, x),
      maxY: Math.max(a.y, y)
    })

    // Drawing being created: the points placed + the pointer for the ones still missing
    const previewOf = (
      kind: DrawingKind,
      placed: DrawingPoint[],
      mouse?: DrawingPoint // none: a stroke
    ): Drawing => {
      const points = [...placed]
      const want = KINDS[kind].variable ? placed.length + 1 : KINDS[kind].clicks
      while (mouse && points.length < want) points.push(mouse)
      const api = apiRef.current
      return {
        ...api.withDefaults(newDrawing(kind, points, KINDS[kind].defaultColor ?? api.color)),
        id: 'preview'
      }
    }

    // The point brought to its bar, for the tools computed from one
    const onBar = (kind: DrawingKind, p: DrawingPoint): DrawingPoint => {
      const px = KINDS[kind].onBar ? prim.toXY(p) : null
      const at = px && px.x !== null ? prim.fromXY(px.x, px.y ?? 0, true) : null
      return at ? { time: at.time, price: p.price } : p
    }
    const inverted = (p: PxPoint): boolean =>
      (prim.fromXY(p.x, p.y - 10)?.price ?? 0) < (prim.fromXY(p.x, p.y)?.price ?? 0)

    // Final points of a new drawing (some shapes complete or adjust their points: text box width, channel...)
    const finalPoints = (
      kind: DrawingKind,
      placed: DrawingPoint[],
      last: DrawingPoint
    ): DrawingPoint[] => {
      const def = KINDS[kind]
      const all = [...placed, last].map((p) => onBar(kind, p))
      if (!def.expand && !def.normalize) return all
      let px = prim.pixelsOf({ id: '', kind, points: all, color: '', lineWidth: 1 })
      if (!px) return all
      if (def.expand) px = def.expand(px, inverted(px[0]) ? -1 : 1)
      if (def.normalize) px = def.normalize(px)
      return px.map((q, i) => prim.fromXY(q.x, q.y) ?? all[i] ?? last)
    }

    const quickPreview = (start: DrawingPoint, end: DrawingPoint): Drawing => {
      const api = apiRef.current
      const base = newDrawing('measure', [start, end], KINDS.measure.defaultColor ?? api.color)
      return { ...api.withDefaults(base), id: 'preview' }
    }

    const endQuick = (): void => {
      quick = null
      prim.setState({ preview: null, magnet: null })
      if (apiRef.current.tool === 'quickMeasure') apiRef.current.setTool('cursor')
    }

    // Returns true when the press belonged to a quick measurement
    const quickDown = (e: PointerEvent, x: number, y: number): boolean => {
      const api = apiRef.current
      if (quick && api.tool !== 'cursor' && api.tool !== 'quickMeasure') quick = null // another tool was picked meanwhile
      if (quick?.frozen) {
        swallow(e)
        endQuick() // the click after a quick measurement removes it
        return true
      }
      if (quick) {
        const end = pointAt(x, y, false) ?? quick.start
        swallow(e)
        if (quick.keep) {
          const drawing = api.withDefaults(
            inPane(
              newDrawing('measure', [quick.start, end], KINDS.measure.defaultColor ?? api.color)
            )
          )
          endQuick()
          api.add(drawing, true)
        } else {
          quick.frozen = true
          prim.setState({ preview: quickPreview(quick.start, end), magnet: null })
        }
        return true
      }
      const starts =
        api.tool === 'quickMeasure' ||
        (e.shiftKey && api.tool === 'cursor' && !prim.findHit(x, y, hitSlack))
      if (!starts) return false
      const start = pointAt(x, y, false)
      if (!start) return false
      swallow(e)
      quick = { start, keep: (e.ctrlKey || e.metaKey) && e.shiftKey, frozen: false }
      prim.setState({ preview: quickPreview(start, start) })
      return true
    }

    const eraseAt = (x: number, y: number): void => {
      const hit = prim.findHit(x, y, hitSlack)
      if (!hit || erased.has(hit.id)) return
      if (apiRef.current.list.find((d) => d.id === hit.id)?.locked) return // locked: the eraser skips it
      erased.add(hit.id)
      prim.setState({ drawings: apiRef.current.list.filter((d) => !erased.has(d.id)) }) // vanishes right away
    }

    // ---------- Text editor: a textarea placed on the box, right on the chart ----------

    // fresh: a new drawing, saved once its text is typed (and not at all without one)
    const startEdit = (d: Drawing, fresh = false): void => {
      editor?.blur() // validates a previous edit
      // Text boxes: the box spans points 1-2; annotations (note, callout, pin...) say where their text goes
      const px = prim.pixelsOf(d)
      const box = prim.textBoxOf(d)
      const spot = box
        ? { x: box.minX, y: box.minY, w: Math.max(160, box.maxX - box.minX) }
        : px && px.length >= 2
          ? { x: px[0].x, y: px[0].y, w: Math.max(MIN_TEXT_WIDTH, px[1].x - px[0].x) }
          : null
      if (!spot) return
      const ta = document.createElement('textarea')
      ta.className = 'draw-text-edit'
      ta.value = d.text ?? ''
      ta.spellcheck = false
      ta.style.left = `${spot.x}px`
      ta.style.top = `${top + spot.y}px`
      ta.style.width = `${spot.w}px`
      ta.style.font = box ? ANN_FONT : TEXT_FONT
      ta.style.lineHeight = String(TEXT_LINE)
      ta.style.color = d.color
      const fit = (): void => {
        ta.style.height = 'auto' // height follows the text
        ta.style.height = `${ta.scrollHeight}px`
      }
      let done = false
      const finish = (): void => {
        if (done) return
        done = true
        const text = ta.value.trim()
        ta.remove()
        if (editor === ta) editor = null
        const api = apiRef.current
        if (fresh) {
          typedRef.current = null
          prim.setState({ editingId: null, preview: null })
          if (text !== '') api.add({ ...d, text }, !KINDS[d.kind].sticky)
          return
        }
        if (text === '') {
          prim.setState({ editingId: null })
          api.removeMany([d.id]) // an empty text is removed
          return
        }
        prim.setState({
          editingId: null,
          drawings: api.list.map((item) => (item.id === d.id ? { ...item, text } : item))
        })
        api.update(d.id, { text })
      }
      ta.addEventListener('input', fit)
      ta.addEventListener('blur', finish)
      ta.addEventListener('keydown', (e) => {
        e.stopPropagation()
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
          e.preventDefault()
          ta.blur()
        }
      })
      wrap.appendChild(ta)
      editor = ta
      typedRef.current = fresh ? d : null
      prim.setState(fresh ? { editingId: d.id, preview: d } : { editingId: d.id })
      window.setTimeout(() => {
        ta.focus()
        ta.select()
        fit()
      }, 0)
    }

    // A point of a new drawing (press of a drawing tool, or a finger lifted after dragging out the second point)
    const placeAt = (tool: DrawingKind, x: number, y: number, e: PointerEvent): void => {
      const p = KINDS[tool].freehand ? prim.fromXY(x, y) : pointAt(x, y, e.ctrlKey || e.metaKey)
      if (!p) return
      swallow(e)
      const def = KINDS[tool]
      if (def.freehand) {
        mode = 'stroke' // brush, highlighter: press, drag, release
        stroke = { kind: tool, points: [p], lastX: x, lastY: y }
        wrap.setPointerCapture(e.pointerId)
        return
      }
      const placed = placedRef.current
      if (def.variable) {
        const now = performance.now()
        const again =
          placed.length > 0 &&
          now - lastPlace.t < DOUBLE_PRESS_MS &&
          Math.hypot(x - lastPlace.x, y - lastPlace.y) <= DOUBLE_PRESS_PX
        lastPlace = { x, y, t: now }
        if (again) {
          finishPath() // double press: the point is already placed
          return
        }
      }
      if (placed.length + 1 < def.clicks) {
        placed.push(p)
        prim.setState({ preview: previewOf(tool, placed, p) })
        if (e.type === 'pointerdown' && e.pointerType !== 'mouse') {
          touchPlace = { x, y, moved: false } // a finger has no hover: drag to the next point, or tap again
          wrap.setPointerCapture(e.pointerId)
        }
        return
      }
      addPlaced(tool, finalPoints(tool, placed, p))
    }

    // Saves the drawing whose points were just placed
    const addPlaced = (tool: DrawingKind, points: DrawingPoint[]): void => {
      const api = apiRef.current
      const def = KINDS[tool]
      placedRef.current = []
      prim.setState({ preview: null, magnet: null })
      const text = tool === 'symbol' ? api.glyph : def.hasText ? '' : undefined
      const drawing = api.withDefaults(
        inPane(newDrawing(tool, points, def.defaultColor ?? api.color, text))
      )
      if (def.hasText)
        startEdit(drawing, true) // type the text right away
      else api.add(drawing, !def.sticky)
      if (!def.sticky) api.setTool('cursor')
    }

    // Ends a path of any number of points (right-click, double press, Enter): the last point placed is its end.
    // False when no such drawing is being placed.
    const finishPath = (): boolean => {
      const tool = apiRef.current.tool
      if (!isDrawingKind(tool) || !KINDS[tool].variable || placedRef.current.length === 0)
        return false
      const placed = placedRef.current
      if (placed.length >= KINDS[tool].minPoints) addPlaced(tool, [...placed])
      else {
        placedRef.current = []
        prim.setState({ preview: null, magnet: null })
      }
      return true
    }

    // Capture phase on the PARENT: runs before the chart's own handlers. Mouse, pen and the first finger (a second
    // finger is a pinch: the chart's)
    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0 || !e.isPrimary || pickingRef.current) return
      pressOwned = false
      hitSlack = e.pointerType === 'mouse' ? 0 : TOUCH_SLACK_PX
      if (
        (e.target as HTMLElement | null)?.closest?.(
          '.draw-bar, .draw-text-edit, .legend-eye, .float-win, [data-subpopup]'
        )
      )
        return // our own widgets
      if (!pressPane(e)) return
      const { x, y } = local(e)
      if (quickDown(e, x, y)) return
      const api = apiRef.current
      const tool = api.tool

      // --- Drawing tools ---
      if (isDrawingKind(tool)) {
        placeAt(tool, x, y, e)
        return
      }

      // --- Multi-select box ---
      if (tool === 'select') {
        swallow(e)
        mode = 'marquee'
        marqueeStart = { x, y }
        wrap.setPointerCapture(e.pointerId)
        return
      }

      // --- Eraser: every drawing the pointer crosses while pressed is deleted ---
      if (tool === 'eraser') {
        swallow(e)
        mode = 'erase'
        erased.clear()
        lastErase = { x, y }
        eraseAt(x, y)
        wrap.setPointerCapture(e.pointerId)
        return
      }

      // --- Cursor: grab a drawing, or let the chart handle the press (pan) ---
      const hit = prim.findHit(x, y, hitSlack)
      if (!hit) {
        if (api.selectedIds.length > 0) api.select([])
        return
      }
      swallow(e)
      const hitDrawing = api.list.find((item) => item.id === hit.id)
      const now = performance.now()
      if (
        hitDrawing &&
        !e.shiftKey &&
        lastDown.id === hit.id &&
        now - lastDown.t < DOUBLE_PRESS_MS
      ) {
        lastDown = { id: '', t: 0 }
        api.select([hit.id])
        // double press: a text is edited in place, any other drawing (or a locked text) opens its settings
        if (KINDS[hitDrawing.kind].hasText && !hitDrawing.locked) startEdit(hitDrawing)
        else api.openSettings(hit.id)
        return
      }
      lastDown = { id: hit.id, t: now }
      if (e.shiftKey) {
        api.toggleSelect(hit.id) // Shift+click: add to / remove from the selection
        return
      }
      let ids = api.selectedIds
      if (!ids.includes(hit.id)) {
        ids = [hit.id]
        api.select(ids)
      }
      if (hit.part !== 'body') ids = [hit.id] // grabbing a handle moves that point only
      const items: Drag['items'] = []
      for (const id of ids) {
        const d = api.list.find((item) => item.id === id)
        const origPx = d ? prim.pixelsOf(d) : null
        if (d && origPx && !d.locked) {
          const orig = d.points.map((p) => ({ ...p }))
          const px = origPx.slice()
          // A handle that has no point yet (the resize handle of a bars pattern): grabbing it creates the point under the pointer
          if (
            typeof hit.part === 'number' &&
            hit.part >= orig.length &&
            id === hit.id &&
            !KINDS[d.kind].resize
          ) {
            const q = prim.fromXY(x, y)
            if (q) {
              orig[hit.part] = q
              px[hit.part] = { x, y }
            }
          }
          // the grabbed drawing may move only one of its parts (bars pattern: the source or the copy)
          const only = hit.part === 'body' && id === hit.id ? prim.bodyPointsOf(d, x, y) : null
          items.push({ id, kind: d.kind, orig, origPx: px, turn: prim.turnOf(d), only })
        }
      }
      if (items.length === 0) return
      mode = 'drag'
      drag = { part: hit.part, startX: x, startY: y, active: false, items, moved: null }
      wrap.setPointerCapture(e.pointerId)
    }

    const onMove = (e: PointerEvent): void => {
      const { x, y } = local(e)
      if (touchPlace && Math.hypot(x - touchPlace.x, y - touchPlace.y) >= TOUCH_DRAG_PX)
        touchPlace.moved = true

      if (mode === 'drag' && drag) {
        const d = drag
        const dx = x - d.startX
        const dy = y - d.startY
        if (!d.active && Math.hypot(dx, dy) < MOVE_THRESHOLD_PX) return
        d.active = true
        lastDown = { id: '', t: 0 } // a drag, not the first press of a double one
        const moved: Record<string, DrawingPatch> = {}
        if (d.part === 'rotate') {
          // the rotation handle: the angle from the centre to the pointer (Shift: steps of 15°)
          for (const it of d.items) {
            if (it.turn)
              moved[it.id] = { options: { rotation: angleAt({ x, y }, it.turn, e.shiftKey) } }
          }
          d.moved = moved
          prim.setState({ override: moved })
          return
        }
        const part = d.part
        // a handle follows the magnet (not on a turned drawing: its points live in the upright frame)
        const turned = part !== 'body' && d.items.some((it) => it.turn?.a)
        // nor the handle of a stamp, which sets a size
        const free = part === 'body' || turned || d.items.some((it) => KINDS[it.kind].resize)
        const snapped = free ? null : pointAt(x, y, e.ctrlKey || e.metaKey)
        if (free) prim.setState({ magnet: null })
        for (const it of d.items) {
          const def = KINDS[it.kind]
          // on a turned drawing, the handle is moved in its upright frame
          const at = it.turn?.a && part !== 'body' ? unturn({ x, y }, it.turn) : { x, y }
          const drawing = def.resize && apiRef.current.list.find((o) => o.id === it.id)
          if (part !== 'body' && def.resize && drawing) {
            moved[it.id] = { options: def.resize(it.origPx, at.x, at.y, drawing) } // a stamp's handle sets its size
            continue
          }
          let px: PxPoint[] =
            part === 'body'
              ? it.origPx.map((o, i) =>
                  !it.only || it.only.includes(i) ? { x: o.x + dx, y: o.y + dy } : o
                )
              : it.origPx.map((o, i) => (i === part ? at : o))
          if (def.normalize) px = def.normalize(px)
          const constraint = part === 'body' ? def.drag : (def.handleDrag ?? def.drag)
          const points = px.map((q, i) => {
            if (part === 'body' && it.only && !it.only.includes(i)) return it.orig[i] // the part left alone
            const r = snapped && i === part ? snapped : prim.fromXY(q.x, q.y)
            if (!r) return it.orig[i]
            if (constraint === 'vertical') return { time: it.orig[i].time, price: r.price }
            if (constraint === 'horizontal')
              return { time: onBar(it.kind, r).time, price: it.orig[i].price }
            return r
          })
          moved[it.id] = { points }
        }
        d.moved = moved
        prim.setState({ override: moved })
        return
      }

      if (mode === 'marquee' && marqueeStart) {
        prim.setState({ marquee: rectOf(marqueeStart, x, y) })
        return
      }

      if (mode === 'erase' && lastErase) {
        const steps = Math.max(
          1,
          Math.ceil(Math.hypot(x - lastErase.x, y - lastErase.y) / ERASE_STEP_PX)
        )
        for (let i = 1; i <= steps; i++) {
          eraseAt(
            lastErase.x + ((x - lastErase.x) * i) / steps,
            lastErase.y + ((y - lastErase.y) * i) / steps
          )
        }
        lastErase = { x, y }
        return
      }

      if (mode === 'stroke' && stroke) {
        const s = stroke
        if (
          s.points.length < MAX_STROKE_POINTS &&
          Math.hypot(x - s.lastX, y - s.lastY) >= STROKE_STEP_PX
        ) {
          const q = prim.fromXY(x, y)
          if (q) {
            s.points.push(q)
            s.lastX = x
            s.lastY = y
            prim.setState({
              preview: previewOf(s.kind, s.points)
            })
          }
        }
        return
      }

      if (quick && !quick.frozen) {
        const q = pointAt(x, y, false)
        if (q) prim.setState({ preview: quickPreview(quick.start, q) })
        return
      }

      // A drawing is being created: its last point follows the pointer
      const tool = apiRef.current.tool
      if (isDrawingKind(tool) && !KINDS[tool].freehand) {
        const q = pointAt(x, y, e.ctrlKey || e.metaKey)
        if (q && placedRef.current.length > 0)
          prim.setState({ preview: previewOf(tool, placedRef.current, q) })
      }
    }

    const onUp = (e: PointerEvent): void => {
      if (touchPlace) {
        const tp = touchPlace
        touchPlace = null
        if (wrap.hasPointerCapture(e.pointerId)) wrap.releasePointerCapture(e.pointerId)
        const tool = apiRef.current.tool
        if (tp.moved && e.type === 'pointerup' && isDrawingKind(tool)) {
          const { x, y } = local(e)
          placeAt(tool, x, y, e)
        }
        return
      }
      if (mode === null) return
      const api = apiRef.current
      const current = mode
      mode = null
      if (wrap.hasPointerCapture(e.pointerId)) wrap.releasePointerCapture(e.pointerId)
      prim.setState({ magnet: null })

      if (current === 'drag' && drag) {
        const moved = drag.moved
        drag = null
        if (moved) {
          // Show the new places right away (no flash back to the old ones), then save
          const patches = Object.fromEntries(
            api.list
              .filter((d) => moved[d.id])
              .map((d) => {
                const { points, options } = moved[d.id]
                return [
                  d.id,
                  {
                    ...(points ? { points } : {}),
                    ...(options ? { options: { ...d.options, ...options } } : {})
                  }
                ]
              })
          )
          prim.setState({
            override: null,
            drawings: api.list.map((d) => (patches[d.id] ? { ...d, ...patches[d.id] } : d))
          })
          api.updateMany(patches)
        } else {
          prim.setState({ override: null })
        }
      } else if (current === 'marquee' && marqueeStart) {
        const { x, y } = local(e)
        const rect = rectOf(marqueeStart, x, y)
        marqueeStart = null
        prim.setState({ marquee: null })
        const big =
          rect.maxX - rect.minX > MOVE_THRESHOLD_PX || rect.maxY - rect.minY > MOVE_THRESHOLD_PX
        const found = big ? prim.findInRect(rect) : []
        api.select(e.shiftKey ? Array.from(new Set([...api.selectedIds, ...found])) : found)
        if (found.length > 0) api.setTool('cursor') // ready to move / recolor / delete the selection
      } else if (current === 'erase') {
        lastErase = null
        const ids = Array.from(erased)
        erased.clear()
        api.removeMany(ids)
      } else if (current === 'stroke' && stroke) {
        const s = stroke
        stroke = null
        prim.setState({ preview: null })
        if (s.points.length >= 2) {
          const def = KINDS[s.kind]
          api.add(
            api.withDefaults(inPane(newDrawing(s.kind, s.points, def.defaultColor ?? api.color))),
            false
          ) // the tool stays active
        }
      }
    }

    const onKey = (e: KeyboardEvent): void => {
      if (typing(e) || modalOpen()) return
      const api = apiRef.current
      if (e.key === 'Escape') {
        quick = null
        placedRef.current = []
        prim.setState({ preview: null, marquee: null })
        api.setTool('cursor')
        api.select([])
      } else if (e.key === 'Enter' && finishPath()) {
        e.preventDefault()
      } else if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        (e.key === 'c' || e.key === 'x') &&
        api.selectedIds.length > 0
      ) {
        // Ctrl+C / Ctrl+X: the selected drawings (Ctrl+X removes the unlocked ones)
        const picked = api.list.filter((d) => api.selectedIds.includes(d.id))
        if (picked.length === 0) return
        e.preventDefault()
        copyDrawings(picked, api.ticker)
        if (e.key === 'x') api.removeMany(picked.map((d) => d.id))
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && api.selectedIds.length > 0) {
        e.preventDefault()
        api.removeMany(api.selectedIds)
      }
    }

    // Right-click on a drawing: quick menu (the chart shows it)
    const onContextMenu = (e: MouseEvent): void => {
      if (finishPath()) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      if (!contextRef.current || !pressPane(e as PointerEvent)) return
      const { x, y } = local(e as PointerEvent)
      const hit = prim.findHit(x, y, hitSlack)
      if (!hit) return
      e.preventDefault()
      e.stopPropagation()
      const api = apiRef.current
      if (!api.selectedIds.includes(hit.id)) api.select([hit.id])
      contextRef.current({ id: hit.id, x, y: y + top })
    }
    // The browser still sends its own double-click after presses taken here: kept from the pane, which would enlarge
    const onDblClick = (e: MouseEvent): void => {
      if (pressOwned) e.stopPropagation()
    }
    const blockTouch = (e: TouchEvent): void => {
      if (!ownTouch) return
      e.stopPropagation()
      if (e.cancelable) e.preventDefault() // no pan or pinch of the chart, no mouse events made up after it
    }
    const endTouch = (e: TouchEvent): void => {
      if (!ownTouch) return
      e.stopPropagation()
      if (e.touches.length === 0) ownTouch = false
    }
    const touchOpts = { capture: true, passive: false }
    wrap.addEventListener('touchstart', blockTouch, touchOpts)
    wrap.addEventListener('touchmove', blockTouch, touchOpts)
    wrap.addEventListener('touchend', endTouch, { capture: true })
    wrap.addEventListener('touchcancel', endTouch, { capture: true })
    wrap.addEventListener('contextmenu', onContextMenu, { capture: true })
    wrap.addEventListener('dblclick', onDblClick, { capture: true })
    wrap.addEventListener('pointerdown', onDown, { capture: true })
    wrap.addEventListener('pointermove', onMove)
    wrap.addEventListener('pointerup', onUp)
    wrap.addEventListener('pointercancel', onUp)
    window.addEventListener('keydown', onKey)
    return () => {
      editor?.blur() // validates a text being typed
      paintRef.current = null
      bar.el.remove()
      offAlerts()
      wrap.removeEventListener('touchstart', blockTouch, { capture: true })
      wrap.removeEventListener('touchmove', blockTouch, { capture: true })
      wrap.removeEventListener('touchend', endTouch, { capture: true })
      wrap.removeEventListener('touchcancel', endTouch, { capture: true })
      wrap.removeEventListener('contextmenu', onContextMenu, { capture: true })
      wrap.removeEventListener('dblclick', onDblClick, { capture: true })
      wrap.removeEventListener('pointerdown', onDown, { capture: true })
      wrap.removeEventListener('pointermove', onMove)
      wrap.removeEventListener('pointerup', onUp)
      wrap.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey)
    }
  }, [containerRef, chartRef, pricePrim, magnetAt])
}
