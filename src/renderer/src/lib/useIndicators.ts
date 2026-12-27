import { readable } from './readableColor'
import { applyStyle } from './scriptStyle'
import { CHART_COLORS } from './chartTheme'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppearance } from './appearance'
import {
  PriceScaleMode,
  type AutoscaleInfo,
  type IChartApi,
  type UTCTimestamp
} from 'lightweight-charts'
import {
  backdropSeries,
  buildPlan,
  patchSeries,
  planShape,
  type PrimPlan,
  type Row
} from './indicatorPlan'
import { withoutCrosshair } from './crosshairHold'
import { removeBuilt, setPrim, syncSeries, type Autoscale, type Built } from './indicatorSeries'
import { endTurn, forgetHidden, keepHidden, onBattery, takeTurn } from './hiddenResults'
import type { Candle, Timeframe } from '../../../shared/types'
import { pineTimeframeOf } from '../../../shared/alerts'
import { applyDelta } from '../../../shared/indicatorDelta'
import { packCandles } from '../../../shared/candlePack'
import {
  PANE_STRETCH_DEFAULT,
  type ActiveIndicator,
  type IndicatorRunResponse,
  type IndicatorStatus,
  type InputValue,
  type PlotPoint,
  type ScriptDef,
  type VisibilityUnit
} from '../../../shared/indicators'
import type { IndicatorsApi } from './useIndicatorManager'
import { isPlainScript } from '../../../shared/scriptLanguage'
import { isEditableNative } from './nativeSources'
import { indicatorParts, isOverlayScript, parsePineInputs } from './pineInputs'
import { followsChartScale, withChartScale } from './targetScale'
import { VRVP_DEFAULTS, type VrvpOptions } from './VrvpPrimitive'
import { runNative } from './autoDrawRun'
import { liveSecondsOf } from './liveRates'
import { getPerformanceMode } from './performanceMode'
import type { BarColors } from './chartSeries'

// An indicator drawn in its own pane (drawings can be made there)
export interface IndicatorPane {
  uid: string
  scriptId: string
  pane: number // index of the chart pane
}

// What the chart legend shows for one indicator on the chart
export interface IndicatorLegendItem {
  uid: string
  name: string
  params: string[] // numeric parameters shown after the name (hidden with the values when there are many)
  visible: boolean
  error: boolean
  waiting: boolean // shown, but its first answer has not come yet: nothing of it is on the chart
  drawn: boolean // its plots are on the chart right now
  dim: boolean // hidden now (eye, toolbar or timeframe): the line is shown dimmed
  hasInputs: boolean // the script has parameters
  scriptId: string
  native: boolean // computed by the app
  editable?: boolean // its code can be opened in the editor
  wholeLive: boolean // its Live runs compute the whole history: updating on bar close is recommended (Settings)
  styleRows: PlotLook[] // every plot with the script's own look (Style tab)
  result: Extract<IndicatorRunResponse, { ok: true }> | null // what the script drew, before the user's Style changes
  overlay: boolean // drawn on the price chart (otherwise in its own pane)
  paneIndex: number | null // chart pane of an indicator drawn in its own pane
  plots: { title: string; color: string; values: Map<number, number>; last: number | undefined }[]
}

// One plot of an indicator, with the look given by the script (before the user's Style changes)
export interface PlotLook {
  title: string
  color: string
  lineWidth: number
  kind: 'line' | 'histogram' | 'points' | 'level' | 'area'
}

// barcolor() of the indicators drawn: color by candle time (a later indicator wins), and a fingerprint that changes
// only when the colors do
export interface IndicatorBarColors {
  colors: BarColors | null
  sig: number
}

// Timeframe family of a timeframe (for the Visibility tab)
export function visibilityUnit(tf: Timeframe): VisibilityUnit {
  if (tf.endsWith('m')) return 'm'
  if (tf.endsWith('h')) return 'h'
  if (tf === '1d') return 'd'
  if (tf === '1w') return 'w'
  return 'M'
}

// Options of the visible range volume profile: its declared inputs, overridden by the user's values
function vrvpOptions(code: string, overrides: Record<string, InputValue>): VrvpOptions {
  const v: Record<string, InputValue> = {}
  for (const i of parsePineInputs(code)) v[i.title] = overrides[i.title] ?? i.defval
  const num = (k: string, d: number): number => (typeof v[k] === 'number' ? (v[k] as number) : d)
  const col = (k: string, d: string): string =>
    typeof v[k] === 'string' && (v[k] as string).trim() !== '' ? (v[k] as string) : d
  return {
    rows: Math.max(2, Math.min(200, Math.round(num('Rows', VRVP_DEFAULTS.rows)))),
    valueAreaPct: Math.max(1, Math.min(100, num('Value area %', VRVP_DEFAULTS.valueAreaPct))),
    widthPct: Math.max(5, Math.min(90, num('Width %', VRVP_DEFAULTS.widthPct))),
    right: v['Placement'] === 'Right',
    upColor: col('Up color', VRVP_DEFAULTS.upColor),
    downColor: col('Down color', VRVP_DEFAULTS.downColor),
    vaUpColor: col('Value area up color', VRVP_DEFAULTS.vaUpColor),
    vaDownColor: col('Value area down color', VRVP_DEFAULTS.vaDownColor),
    pocColor: col('POC color', VRVP_DEFAULTS.pocColor),
    opacity: Math.max(0.05, Math.min(1, num('Opacity %', VRVP_DEFAULTS.opacity * 100) / 100))
  }
}

const pineTimeframe = pineTimeframeOf // timeframe of the chart in Pine's notation

const NO_EXTRAS = { fills: [], backgrounds: [], shapes: [], labels: [], lines: [], boxes: [] }

const RUN_DELAY_MS = 250 // wait a little after a change of series before running
// A Live tick (same series, same settings, only the last bars moved) re-runs every script on the whole history:
// with a dozen scripts and a tick per second that kept a core busy. Live runs are spaced by this much; the run
// waiting always takes the latest candles, so the indicators never stay behind by more than this (liveRates.ts:
// 2 s, 10 s in Performance mode).
const liveRunMinMs = (): number => liveSecondsOf('indicators') * 1000
// Runs that compute the whole history (the app's own detectors at each run; a script that reads a lower timeframe,
// or one that reads other timeframes on a new bar: answers with a `cost`) took hundreds of ms each, every 2 s, and
// kept a core busy while the window was visible. The next Live run of such a script waits so that it takes at most
// 1/liveCostShare() of a core (half of that in Performance mode); a new bar waits for that too. Live steps on the
// last bars are not spaced more.
const liveCostShare = (): number => (getPerformanceMode() ? 40 : 20)
const BATCH_MS = 60 // answers landing within this delay are drawn together
const MAX_ASIDE = 4 // answers of earlier settings kept for each indicator (a box ticked back, a number put back)
// Live answers come back spread over about a second (the engine waits before each Live step): drawn together over a
// longer window, the chart and every indicator pane are redrawn once per Live cycle instead of once per answer
const LIVE_BATCH_MS = 400
// Bar replay: a script still running when the next bar is played runs again this soon after (not spaced by Live)
const REPLAY_RETRY_MS = 50
// Hidden indicators calculated in advance (see the effect below): the chart has not changed for this long, then one
// at a time with a pause between two
const AHEAD_AFTER_MS = 4000
const AHEAD_PAUSE_MS = 600 // also before looking again when a script is running

// The inputs that differ from the script's defaults, in one order: a box ticked back to its default is the state it
// was in before (the defaults are read once per script)
const defaults = new WeakMap<ScriptDef, Map<string, InputValue>>()
function changedInputs(def: ScriptDef, inputs: Record<string, InputValue>): [string, InputValue][] {
  const known =
    defaults.get(def) ?? new Map(parsePineInputs(def.code).map((i) => [i.title, i.defval]))
  defaults.set(def, known)
  return Object.entries(inputs)
    .filter(([title, v]) => known.get(title) !== v)
    .sort(([a], [b]) => (a < b ? -1 : 1))
}

// An answer with what it was computed from: the state of the indicator (code, inputs, price axis), and the bars
interface Stamped {
  res: IndicatorRunResponse
  made: string
  last: number // time of the last bar
}
const NO_STAMPS: Record<string, Stamped> = {}

// Short fingerprint of a script: a new run is needed when the code changes
function hash(s: string): number {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return h
}

const samePrim = (a: PrimPlan | null, b: PrimPlan): boolean =>
  a !== null &&
  a.candles === b.candles &&
  (a.kind === 'pine' && b.kind === 'pine'
    ? a.extras === b.extras && a.overlay === b.overlay
    : a.kind === 'vrvp' &&
      b.kind === 'vrvp' &&
      JSON.stringify(a.options) === JSON.stringify(b.options))

// The legend asks for the values of every plot after each answer: plots whose answer did not change keep theirs
const knownCache = new WeakMap<PlotPoint[], { time: number; value: number }[]>()
const valuesCache = new WeakMap<object[], Map<number, number>>()

function knownPoints(points: PlotPoint[]): { time: number; value: number }[] {
  const hit = knownCache.get(points)
  if (hit) return hit
  const known = points.filter((pt): pt is { time: number; value: number } => pt.value !== null)
  knownCache.set(points, known)
  return known
}

function valuesByTime(known: { time: number; value: number }[]): Map<number, number> {
  const hit = valuesCache.get(known)
  if (hit) return hit
  const map = new Map(known.map((pt) => [pt.time, pt.value] as const))
  valuesCache.set(known, map)
  return map
}

// Runs the indicators of the chart (in the main process) and draws their plots:
// overlays in the price pane, the others in their own panes below, in the order of the list.
export function useIndicators(
  chartRef: { current: IChartApi | null },
  candles: Candle[],
  resetKey: string,
  timeframe: Timeframe,
  indicators: IndicatorsApi,
  overlayAutoscale: (base: () => AutoscaleInfo | null) => AutoscaleInfo | null,
  // bar replay: the number of bars played (`candles` holds only those). The scripts run on them as in Live, step by
  // step, never on the bars to come; an answer for more bars (a step back) is drawn up to the last bar played.
  visibleCount: number | null = null,
  feed?: { providerId: string; symbol: string }, // symbol of the chart (request.security on a lower timeframe)
  logScale = false, // the price axis is logarithmic (pattern targets on Auto follow it)
  background = CHART_COLORS.dark.background, // chart background: script colours too close to it are flipped
  onPanes?: (panes: IndicatorPane[]) => void // the indicator panes, after each rebuild of the series (drawings)
): {
  legend: IndicatorLegendItem[]
  barColors: IndicatorBarColors
  hideOnPrice: () => () => void
  keepHeights: (heights: Record<string, number>) => void // by indicator, beside a price pane of 1
} {
  const feedRef = useRef(feed)
  feedRef.current = feed
  const onPanesRef = useRef(onPanes)
  onPanesRef.current = onPanes
  const logRef = useRef(logScale)
  logRef.current = logScale
  const visible = useMemo(
    () => (visibleCount === null ? candles : candles.slice(0, visibleCount)),
    [candles, visibleCount]
  )
  const clipTime =
    visibleCount === null || visible.length === 0 ? Infinity : visible[visible.length - 1].time
  const { active: allActive, byId, reportStatus, hiddenAll, axisLabels } = indicators
  const appearance = useAppearance()
  const active = allActive
  // Not drawn: hidden by the user, by "hide indicators" of the toolbar, or on this timeframe (Visibility tab).
  // They do not run until shown again (shownKey below).
  const unit = visibilityUnit(timeframe)
  const drawActive = useMemo(
    () =>
      allActive.map((a) => ({
        ...a,
        visible: a.visible && !hiddenAll && !a.hiddenOn?.includes(unit)
      })),
    [allActive, hiddenAll, unit]
  )
  // The results, with the symbol / timeframe (resetKey) they were computed for. Only those of the current one are
  // drawn, from the very render where it changes: lines of the previous timeframe left on the chart (an answer that
  // was on its way, a batch waiting to be drawn) put their dates on the shared time scale, and the view placed on the
  // new candles then landed on the wrong bars (D -> 6h jumping to a date of the year before).
  const [stamped, setStamped] = useState<{
    key: string
    map: Record<string, Stamped>
  }>(() => ({ key: resetKey, map: {} }))
  const stamps = stamped.key === resetKey ? stamped.map : NO_STAMPS
  const resetKeyRef = useRef(resetKey)
  resetKeyRef.current = resetKey
  const scaleMemory = useRef<Record<string, { from: number; to: number }>>({}) // manual price range of each indicator pane
  const stretchMemory = useRef<Record<string, number>>({}) // height the user gave each indicator pane (price pane = 1)
  const [busy, setBusy] = useState<Record<string, boolean>>({})
  const latest = useRef({ active, byId, stamps })
  const timeframeRef = useRef(timeframe)
  // Runs of each indicator: `gens` moves with the settings (older answers dropped), `seqs` with every run, `shownSeq`
  // is the run last delivered (an older answer never replaces a newer one)
  const gens = useRef<Record<string, number>>({})
  const seqs = useRef<Record<string, number>>({})
  const shownSeq = useRef<Record<string, number>>({})
  // Last whole answer of each indicator with its version: the next run asks for the changes only
  const held = useRef<Record<string, { key: string; version: number; res: IndicatorRunResponse }>>(
    {}
  )
  // Live session of each indicator in the main process: the next runs only compute the bars that changed
  const [instance] = useState(() => Math.random().toString(36).slice(2))
  const sessionOf = useCallback((uid: string) => `${instance}:${uid}`, [instance])
  const sessionUids = useRef(new Set<string>())
  // Answers that arrived but are not drawn yet. Everything is redrawn from scratch whenever the results change,
  // so answers that land close together are merged into a single update instead of one redraw each.
  const inbox = useRef<Record<string, Stamped & { key: string }>>({})
  const flushTimer = useRef<{ id: number; due: number } | null>(null)
  const deliver = useCallback((uid: string, answer: Stamped, key: string, ms = BATCH_MS): void => {
    inbox.current[uid] = { ...answer, key }
    const due = performance.now() + ms
    if (flushTimer.current !== null) {
      if (flushTimer.current.due <= due) return
      window.clearTimeout(flushTimer.current.id) // the user waits for this one, not for the Live answers with it
    }
    const id = window.setTimeout(() => {
      flushTimer.current = null
      const batch = inbox.current
      inbox.current = {}
      const now = resetKeyRef.current
      const fresh = Object.fromEntries(
        Object.entries(batch)
          .filter(([, e]) => e.key === now)
          .map(([uid, { res, made, last }]) => [uid, { res, made, last }])
      )
      setStamped((cur) => ({
        key: now,
        map: cur.key === now ? { ...cur.map, ...fresh } : fresh
      }))
    }, ms)
    flushTimer.current = { id, due }
  }, [])
  useEffect(
    () => () => {
      if (flushTimer.current !== null) window.clearTimeout(flushTimer.current.id)
    },
    []
  )

  useEffect(() => {
    latest.current = { active, byId, stamps }
    timeframeRef.current = timeframe
  })

  // What requires a new run: the indicator, its code and its parameters (not visibility or order)
  // (and the price axis, for the scripts whose targets follow it)
  // Hashing every script's code at each render (a Live tick re-renders the chart) was a large share of the idle CPU
  const runSigs = useMemo<Record<string, string>>(
    () =>
      Object.fromEntries(
        active.map((a) => {
          const def = byId.get(a.scriptId)
          const code = def?.code ?? ''
          // the app's auto drawings space their ratios as the price axis does
          const scaled =
            (def?.native && def.native !== 'vrvp') ||
            isPlainScript(code) ||
            followsChartScale(code, a.inputs)
          return [
            a.uid,
            JSON.stringify([
              a.scriptId,
              def ? changedInputs(def, a.inputs) : [],
              hash(code),
              code.length,
              scaled && logScale
            ])
          ]
        })
      ),
    [active, byId, logScale]
  )
  const runKey = JSON.stringify(runSigs)
  // What an answer must have been computed from to be drawn when its indicator is shown: the same code, inputs and
  // first bar (drawings are placed by bar number), and in Bar replay no bar to come
  const firstBar = candles[0]?.time
  const replayed = visibleCount !== null
  const madeNow = useCallback(
    (uid: string): string => `${firstBar}|${replayed}|${runSigs[uid]}`,
    [firstBar, replayed, runSigs]
  )
  const fits = useCallback(
    (uid: string, e: Stamped): boolean => e.made === madeNow(uid) && e.last <= clipTime,
    [madeNow, clipTime]
  )

  // Not drawn (hidden by the user, by "hide indicators", or on this timeframe): not run either, Live included. Showing
  // one changes this key, which runs it at once.
  const shownKey = drawActive
    .filter((a) => a.visible)
    .map((a) => a.uid)
    .join('|')
  // Shown at the last update: their answers stay until the next one replaces them. An indicator just shown gets the
  // answer kept for it only if it fits.
  const wasShown = useRef(new Set<string>())
  const results = useMemo<Record<string, IndicatorRunResponse>>(() => {
    const shown = new Set(shownKey.split('|'))
    return Object.fromEntries(
      Object.entries(stamps)
        .filter(([uid, e]) => !shown.has(uid) || wasShown.current.has(uid) || fits(uid, e))
        .map(([uid, e]) => [uid, e.res])
    )
  }, [stamps, shownKey, fits])
  // Answers of the settings an indicator just left, by indicator, newest first: going back to them draws at once.
  // Of the series on screen only, and within the limit of the hidden ones (hiddenResults.ts).
  const aside = useRef<Record<string, Stamped[]>>({})
  const asideKey = useCallback(
    (uid: string, e: Stamped): string => `${sessionOf(uid)}#${e.made}`,
    [sessionOf]
  )
  const dropAside = useCallback(
    (uid: string, gone: (e: Stamped) => boolean = () => true): void => {
      const list = aside.current[uid] ?? []
      list.filter(gone).forEach((e) => forgetHidden(asideKey(uid, e)))
      aside.current[uid] = list.filter((e) => !gone(e))
    },
    [asideKey]
  )
  const setAside = useCallback(
    (uid: string, e: Stamped): void => {
      dropAside(uid, (x) => x.made === e.made)
      const list = [e, ...(aside.current[uid] ?? [])]
      aside.current[uid] = list
      list.slice(MAX_ASIDE).forEach((old) => dropAside(uid, (x) => x === old))
      keepHidden(asideKey(uid, e), e.res, () => dropAside(uid, (x) => x === e))
    },
    [asideKey, dropAside]
  )
  const ranSigs = useRef<Record<string, string>>({}) // settings (runSigs) of the last run of each indicator
  const lastRunRef = useRef<{ at: number; series: string; candles: Candle[] | null }>({
    at: 0,
    series: '',
    candles: null // null: some scripts have not run on the latest ones yet
  })
  // Whole-history runs (see liveCostShare): when the last one ended and how long it took
  const costRef = useRef<Record<string, { end: number; ms: number }>>({})
  const inFlight = useRef(new Set<string>()) // scripts with a run on the way
  // Bar close (ActiveIndicator.barClose): the bar of each script's last run (barOf below), whether its Live runs are
  // whole-history runs (the automatic choice), and the shortest lower timeframe it reads (seconds)
  const barOfRun = useRef<Record<string, string>>({})
  const wholeLive = useRef<Record<string, boolean>>({})
  const lowerSec = useRef<Record<string, number>>({})
  useEffect(() => {
    if (candles.length === 0) {
      // The same series loaded again (stored candles deleted, Ext switched) may come back with other bars: the answers
      // of the old ones go away, and those on their way are not waited for
      for (const uid of Object.keys(gens.current)) gens.current[uid] += 1
      inbox.current = {}
      setBusy((b) => (Object.values(b).some(Boolean) ? {} : b))
      setStamped((cur) =>
        cur.key === resetKey && Object.keys(cur.map).length > 0 ? { ...cur, map: {} } : cur
      )
      return
    }
    // Same series as the last run, same first bar: only Live moved the end of it. The indicators whose settings
    // changed run apart (`now` below).
    const replaying = visibleCount !== null
    const series = `${resetKey}|${candles[0].time}|${replaying}`
    const live = lastRunRef.current.series === series
    // a replay step is drawn at once: every script runs on it, not spaced like the Live ticks
    const delay = live
      ? replaying
        ? 0
        : Math.max(RUN_DELAY_MS, lastRunRef.current.at + liveRunMinMs() - Date.now())
      : RUN_DELAY_MS
    const noteCost = (uid: string, ms: number | undefined): void => {
      if (ms === undefined) delete costRef.current[uid]
      else costRef.current[uid] = { end: performance.now(), ms }
    }
    const lastBar = candles[candles.length - 1].time
    const onBarClose = (a: ActiveIndicator): boolean =>
      a.barClose ?? wholeLive.current[a.uid] === true
    // The bar a script on bar close was last run for: the chart's last bar, and the bar of the shortest lower
    // timeframe it reads (UTC grid), so a 4h chart reading 1h runs again each hour
    const barOf = (uid: string): string => {
      const sec = lowerSec.current[uid]
      return sec ? `${lastBar}|${Math.floor(Date.now() / 1000 / sec)}` : String(lastBar)
    }
    // ms before this indicator may run again in Live (one run on the way: look again later). A script on bar close
    // runs once per bar: not spaced by its cost.
    const waitOf = (a: ActiveIndicator): number => {
      const uid = a.uid
      if (inFlight.current.has(uid)) return replaying ? REPLAY_RETRY_MS : liveRunMinMs()
      if (replaying) return 0
      if (onBarClose(a)) return 0
      const c = costRef.current[uid]
      return c ? c.end + c.ms * liveCostShare() - performance.now() : 0
    }
    let later = 0
    const shown = new Set(shownKey.split('|').filter(Boolean))
    // `refresh`: only Live moved the bars. Otherwise the user waits for the answer (settings, series, shown again).
    const runSome = (all: typeof latest.current.active, refresh: boolean): void => {
      // Live: a script on bar close waits for the next bar
      const list = all.filter(
        (a) =>
          shown.has(a.uid) &&
          !(refresh && onBarClose(a) && barOfRun.current[a.uid] === barOf(a.uid))
      )
      // Live: the costly scripts not due yet run later, on the latest candles of this effect
      const waiting = refresh ? list.filter((a) => waitOf(a) > 0) : []
      if (waiting.length > 0)
        later = window.setTimeout(
          () => runSome(waiting, true),
          Math.min(...waiting.map((a) => waitOf(a)))
        )
      const key = resetKeyRef.current // the symbol / timeframe these candles belong to
      // one indicator the user waits for has no other answer to be drawn with
      const batchMs = refresh && !replaying ? LIVE_BATCH_MS : list.length === 1 ? 0 : BATCH_MS
      for (const a of list.filter((x) => !waiting.includes(x))) {
        ranSigs.current[a.uid] = runSigs[a.uid]
        const stamp = (res: IndicatorRunResponse): Stamped => ({
          res,
          made: madeNow(a.uid),
          last: lastBar
        })
        const def = latest.current.byId.get(a.scriptId)
        if (!def) {
          deliver(a.uid, stamp({ ok: false, error: 'Script not found' }), key)
          continue
        }
        if (def.native === 'vrvp') {
          // Computed by the app while drawing: nothing to run
          deliver(
            a.uid,
            stamp({ ok: true, overlay: true, plots: [], warnings: [], ...NO_EXTRAS }),
            key
          )
          continue
        }
        if (def.native) {
          // The app's own detectors (src/shared/autodraw): pure, run here on the whole history
          const start = performance.now()
          const res = runNative(def, candles, a.inputs, {
            timeframe: timeframeRef.current,
            log: logRef.current
          })
          noteCost(a.uid, performance.now() - start)
          deliver(a.uid, stamp(res), key, batchMs)
          continue
        }
        // A Live run does not make the answer on its way obsolete (same code, inputs and series): when a run took
        // longer than the Live interval, each answer was dropped for the next one and the indicator was never
        // drawn (a busy worker after a reload). Only a run of other settings drops the older answers.
        const gen = refresh ? (gens.current[a.uid] ?? 0) : (gens.current[a.uid] ?? 0) + 1
        gens.current[a.uid] = gen
        const seq = (seqs.current[a.uid] ?? 0) + 1
        seqs.current[a.uid] = seq
        const sameGen = (): boolean => gens.current[a.uid] === gen
        const current = (): boolean => sameGen() && seq > (shownSeq.current[a.uid] ?? 0)
        // "running" is for the runs the user waits on (a script added, its inputs changed), not the Live refreshes
        // in the background: each flag change renders the chart, and through the status the whole window
        if (!refresh) setBusy((b) => ({ ...b, [a.uid]: true }))
        const freshLower = refresh && onBarClose(a) && lowerSec.current[a.uid] !== undefined
        const ask = (known?: number): Promise<IndicatorRunResponse> =>
          window.api.runIndicator({
            code: def.code,
            inputs: withChartScale(def.code, a.inputs, logRef.current),
            candles: [],
            packed: packCandles(candles), // packed once per candle list for all the indicators
            timeframe: pineTimeframe(timeframeRef.current),
            chart: { timeframe: timeframeRef.current, log: logRef.current },
            session: sessionOf(a.uid),
            feed: feedRef.current && { ...feedRef.current },
            // a lower timeframe bar just closed: its candles must not come from a cache entry older than that
            ...(freshLower ? { freshLower } : {}),
            ...(refresh ? {} : { waited: true }),
            known
          })
        const prior = held.current[a.uid]
        inFlight.current.add(a.uid)
        barOfRun.current[a.uid] = barOf(a.uid)
        ask(prior?.key === key ? prior.version : undefined)
          .then(async (res) => {
            noteCost(a.uid, res.ok ? res.cost : undefined)
            if (res.ok) {
              wholeLive.current[a.uid] = res.wholeLive === true
              if (res.lowerSec) lowerSec.current[a.uid] = res.lowerSec
              else delete lowerSec.current[a.uid]
            }
            if (!current()) return
            let whole = res
            if (res.ok && res.delta) {
              // changes only: put back on the answer held; if they do not fit, ask for the whole answer
              const base = held.current[a.uid]
              const merged =
                base?.key === key && base.version === res.delta.base
                  ? applyDelta(base.res, res)
                  : null
              whole = merged ?? (await ask())
              if (!current()) return
            }
            if (whole.ok && whole.version !== undefined)
              held.current[a.uid] = { key, version: whole.version, res: whole }
            else delete held.current[a.uid]
            shownSeq.current[a.uid] = seq
            deliver(a.uid, stamp(whole), key, batchMs)
          })
          .catch((e) => {
            if (!current()) return
            shownSeq.current[a.uid] = seq
            deliver(a.uid, stamp({ ok: false, error: String(e) }), key)
          })
          .finally(() => {
            if (seqs.current[a.uid] === seq) inFlight.current.delete(a.uid) // not when a newer run is on the way
            if (sameGen()) setBusy((b) => (b[a.uid] ? { ...b, [a.uid]: false } : b))
          })
      }
    }
    // Another series: nothing set aside can be drawn on it
    if (!live) Object.keys(aside.current).forEach((uid) => dropAside(uid))
    // Shown again, or other settings (inputs, code, price axis), on the same series: only those run, at once (not
    // spaced like Live). A kept answer that does not fit any more goes away.
    const again = [...shown].filter((uid) => !wasShown.current.has(uid))
    wasShown.current = shown
    again.forEach((uid) => forgetHidden(sessionOf(uid)))
    if (again.length > 0)
      setStamped((cur) => {
        const old = again.filter((uid) => cur.map[uid] && !fits(uid, cur.map[uid]))
        return old.length === 0
          ? cur
          : {
              ...cur,
              map: Object.fromEntries(Object.entries(cur.map).filter(([uid]) => !old.includes(uid)))
            }
      })
    const changed = live
      ? [...shown].filter((uid) => !again.includes(uid) && ranSigs.current[uid] !== runSigs[uid])
      : []
    if (changed.length > 0) {
      for (const uid of changed) {
        delete inbox.current[uid] // an answer of the settings just left, about to be drawn
        const left = latest.current.stamps[uid]
        if (left?.res.ok && left.made !== madeNow(uid)) setAside(uid, left)
      }
      const back = Object.fromEntries(
        changed.flatMap((uid) => {
          const known = aside.current[uid]?.find((e) => fits(uid, e))
          return known ? [[uid, known]] : []
        })
      )
      if (Object.keys(back).length > 0)
        setStamped((cur) => (cur.key === resetKey ? { ...cur, map: { ...cur.map, ...back } } : cur))
    }
    const now = [...again, ...changed]
    if (live && now.length > 0)
      runSome(
        latest.current.active.filter((a) => now.includes(a.uid)),
        false
      )
    if (live && lastRunRef.current.candles === candles) return // the others are up to date
    const timer = window.setTimeout(() => {
      lastRunRef.current = { at: Date.now(), series, candles: null }
      runSome(latest.current.active, live)
      if (later === 0) lastRunRef.current.candles = candles
    }, delay)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(later)
    }
  }, [
    candles,
    runKey,
    runSigs,
    resetKey,
    deliver,
    sessionOf,
    shownKey,
    visibleCount,
    madeNow,
    fits,
    setAside,
    dropAside
  ])

  // Answers of the hidden indicators: kept to draw them at once when shown again, within a limit (hiddenResults.ts)
  const dropStamp = useCallback(
    (uid: string): void =>
      setStamped((cur) => ({
        ...cur,
        map: Object.fromEntries(Object.entries(cur.map).filter(([u]) => u !== uid))
      })),
    []
  )
  useEffect(() => {
    const shown = new Set(shownKey.split('|'))
    const keys = Object.entries(stamps)
      .filter(([uid]) => !shown.has(uid))
      .map(([uid, e]) => {
        keepHidden(sessionOf(uid), e.res, () => dropStamp(uid))
        return sessionOf(uid)
      })
    return () => keys.forEach(forgetHidden)
  }, [stamps, shownKey, sessionOf, dropStamp])

  // The hidden indicators this chart has no answer for are calculated once in advance when nothing else is going on:
  // not again at each Live tick or new bar (showing one refreshes it anyway). Never in Performance mode, on battery,
  // with the window hidden, during a Bar replay or in the web client; not for the drawings the app computes in the
  // window itself (they would block it).
  const aheadKey = drawActive
    .filter((a) => {
      const own = allActive.find((x) => x.uid === a.uid)
      const def = byId.get(a.scriptId)
      return !a.visible && !own?.hiddenOn?.includes(unit) && def !== undefined && !def.native
    })
    .map((a) => a.uid)
    .join('|')
  const ahead = useRef({ candles, stamps, runSigs, madeNow, fits })
  useEffect(() => {
    ahead.current = { candles, stamps, runSigs, madeNow, fits }
  })
  useEffect(() => {
    if (aheadKey === '' || firstBar === undefined || replayed || window.api.remote) return
    const state = { stopped: false, timer: 0 }
    const tried = new Set<string>() // failed, or dropped since for lack of room
    const wait = (ms: number): void => {
      state.timer = window.setTimeout(() => void next(), ms)
    }
    const next = async (): Promise<void> => {
      const allowed = !document.hidden && !getPerformanceMode() && !(await onBattery())
      if (state.stopped) return
      if (!allowed) return wait(AHEAD_AFTER_MS)
      const now = ahead.current
      const uid = aheadKey
        .split('|')
        .find((u) => !tried.has(u) && !(now.stamps[u] && now.fits(u, now.stamps[u])))
      if (uid === undefined) return
      const a = latest.current.active.find((x) => x.uid === uid)
      const def = a && latest.current.byId.get(a.scriptId)
      if (inFlight.current.size > 0 || !a || !def || !takeTurn()) return wait(AHEAD_PAUSE_MS)
      const made = now.madeNow(uid)
      const res = await window.api
        .runIndicator({
          code: def.code,
          inputs: withChartScale(def.code, a.inputs, logRef.current),
          candles: [],
          packed: packCandles(now.candles),
          timeframe: pineTimeframe(timeframeRef.current),
          chart: { timeframe: timeframeRef.current, log: logRef.current },
          feed: feedRef.current && { ...feedRef.current },
          background: true
        })
        .catch((e): IndicatorRunResponse => ({ ok: false, error: String(e) }))
      endTurn()
      if (state.stopped) return
      if (!res.ok && res.later) return wait(AHEAD_PAUSE_MS)
      tried.add(uid)
      // shown in the meantime: its own run gives the answer
      if (res.ok && !wasShown.current.has(uid))
        deliver(uid, { res, made, last: now.candles[now.candles.length - 1].time }, resetKey)
      wait(AHEAD_PAUSE_MS)
    }
    wait(AHEAD_AFTER_MS)
    return () => {
      state.stopped = true
      window.clearTimeout(state.timer)
    }
  }, [aheadKey, firstBar, resetKey, runKey, replayed, deliver])

  // The sessions of removed indicators are closed, and all of them when the chart goes away
  const uidsKey = active.map((a) => a.uid).join('|')
  useEffect(() => {
    const now = new Set(uidsKey.split('|').filter(Boolean))
    const gone = [...sessionUids.current].filter((uid) => !now.has(uid))
    for (const uid of gone) {
      delete held.current[uid]
      delete ranSigs.current[uid]
      dropAside(uid)
    }
    if (gone.length > 0) window.api.releaseIndicators(gone.map(sessionOf))
    sessionUids.current = now
  }, [uidsKey, sessionOf, dropAside])
  useEffect(
    () => () => {
      window.api.releaseIndicators([...sessionUids.current].map(sessionOf))
      Object.keys(aside.current).forEach((uid) => dropAside(uid))
    },
    [sessionOf, dropAside]
  )

  // Draw the plots. The plan says what is on screen; the series are added or removed only when its shape changes
  // (another indicator, plot, style, visibility or pane). Otherwise only the points that moved are updated:
  // a Live tick or a new bar no longer rebuilds every series of every indicator.
  const anchorRows = useMemo<Row[]>(
    () => visible.map((c) => ({ time: c.time as UTCTimestamp, value: c.close })),
    [visible]
  )
  const axisShown = axisLabels && appearance.axisIndicators
  // The answers with the colours and elements changed in the Style tab
  const styled = useMemo<Record<string, IndicatorRunResponse>>(() => {
    const out = { ...results }
    for (const a of drawActive) {
      const r = out[a.uid]
      if (r?.ok) out[a.uid] = applyStyle(r, a.style)
    }
    return out
  }, [drawActive, results])
  const plan = useMemo(
    () =>
      buildPlan({
        drawActive,
        results: styled,
        byId,
        visible,
        anchorRows,
        visibleCount,
        clipTime,
        axisLabels: axisShown,
        background,
        vrvpOptions: (def, inputs) => vrvpOptions(def.code, inputs)
      }),
    [drawActive, styled, byId, visible, anchorRows, visibleCount, clipTime, axisShown, background]
  )
  const shape = useMemo(() => planShape(plan), [plan])
  const latestPlan = useRef(plan)
  const drawn = useRef<{
    shape: string
    built: Built[]
    chart: IChartApi
    autoscale: Autoscale
  } | null>(null)
  useEffect(() => {
    latestPlan.current = plan
  })

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const before = drawn.current
    // other autoscale function: given to a series when it is created, so all of them again
    const reusable = before?.chart === chart && before.autoscale === overlayAutoscale
    if (before && !reusable) removeBuilt(before.chart, before.built)
    const built = withoutCrosshair(chart, () =>
      syncSeries(chart, reusable ? before.built : [], latestPlan.current, overlayAutoscale)
    )
    const panes = latestPlan.current.panes
    // Heights are kept beside a price pane of 1: dragging a separator also changed the price pane's factor
    const price = chart.panes()[0]
    const f0 = price?.getStretchFactor()
    if (panes.length > 0 && f0 !== undefined && f0 > 1e-3 && f0 < 1e5) price.setStretchFactor(1)
    for (const { uid, pane, log } of panes) {
      // the height the user gave the pane (separator dragged) survives the rebuild (a checkbox that adds a plot),
      // and comes with the indicator (saved list, template)
      const saved = latest.current.active.find((a) => a.uid === uid)?.pane
      chart
        .panes()
        [pane]?.setStretchFactor(stretchMemory.current[uid] ?? saved ?? PANE_STRETCH_DEFAULT)
      // Each indicator pane has its own scale: linear unless the user chose Log for this indicator
      const scale = chart.priceScale('right', pane)
      // Thin margins: the Auto / Log buttons sit over the axis labels, not over the plot
      scale.applyOptions({
        mode: log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        scaleMargins: { top: 0.04, bottom: 0.06 }
      })
      // a manual range (drag / wheel on the axis) survives the rebuild of the series, and comes with the indicator
      const kept =
        scaleMemory.current[uid] ?? latest.current.active.find((a) => a.uid === uid)?.range
      if (kept) {
        try {
          scale.setVisibleRange(kept)
        } catch {
          /* the range does not fit this mode */
        }
      }
    }
    drawn.current = { shape, built, chart, autoscale: overlayAutoscale }
    onPanesRef.current?.(
      panes.map(({ uid, pane }) => ({
        uid,
        pane,
        scriptId: latest.current.active.find((a) => a.uid === uid)?.scriptId ?? ''
      }))
    )
    const memory = scaleMemory.current // the same object for the whole life of the hook
    const heights = stretchMemory.current
    return () => {
      const base = (() => {
        try {
          return chart.panes()[0]?.getStretchFactor()
        } catch {
          return undefined
        }
      })()
      for (const { uid, pane } of panes) {
        try {
          const f = chart.panes()[pane]?.getStretchFactor()
          // not the factors of an enlarged pane (1e6 / 1e-6): Chart puts those back itself
          if (
            f !== undefined &&
            base !== undefined &&
            f > 1e-3 &&
            f < 1e5 &&
            base > 1e-3 &&
            base < 1e5
          )
            heights[uid] = f / base
          const sc = chart.priceScale('right', pane)
          const range = sc.getVisibleRange()
          if (!sc.options().autoScale && range) memory[uid] = range
          else delete memory[uid]
        } catch {
          /* the chart is already gone */
        }
      }
    }
  }, [shape, chartRef, overlayAutoscale])
  useEffect(
    () => () => {
      // the chart itself going away takes its series along: one by one they cost much more
      if (drawn.current && chartRef.current === drawn.current.chart)
        removeBuilt(drawn.current.chart, drawn.current.built)
      drawn.current = null
    },
    [chartRef]
  )

  // Same shape: move the existing series to the new values
  useEffect(() => {
    const d = drawn.current
    if (!d || d.shape !== shape) return
    withoutCrosshair(d.chart, () =>
      plan.series.forEach((sp, i) => {
        const b = d.built[i]
        patchSeries(b.s, b.data, sp.data)
        b.data = sp.data
        if (sp.backdrop) backdropSeries.add(b.s)
        else backdropSeries.delete(b.s)
        if (sp.prim && b.prim && !samePrim(b.primPlan, sp.prim)) {
          setPrim(b.prim, sp.prim)
          b.primPlan = sp.prim
        }
      })
    )
  }, [plan, shape])

  // Tell the manager how each indicator is doing (running, error, warnings)
  const status: Record<string, IndicatorStatus> = {}
  for (const a of active) {
    const r = results[a.uid]
    status[a.uid] = {
      busy: busy[a.uid] === true,
      error: r && !r.ok ? r.error : null,
      warnings: r && r.ok ? r.warnings : []
    }
  }
  const statusKey = JSON.stringify(status)
  useEffect(() => {
    reportStatus(JSON.parse(statusKey) as Record<string, IndicatorStatus>)
  }, [statusKey, reportStatus])

  // What the legend reads from each script's code: parsed once per indicator list, not at every Live tick
  const legendMeta = useMemo(
    () =>
      new Map(
        drawActive.map((a) => {
          const def = byId.get(a.scriptId)
          return [
            a.uid,
            {
              parts: def
                ? indicatorParts(def.code, def.name, a.inputs)
                : { name: a.scriptId, params: [] as string[] },
              hasInputs: def ? parsePineInputs(def.code).length > 0 : false,
              overlay: def ? isOverlayScript(def.code) : false
            }
          ]
        })
      ),
    [drawActive, byId]
  )

  const barColors = useMemo<IndicatorBarColors>(() => {
    const colors: BarColors = new Map()
    let sig = 0
    for (const a of drawActive) {
      const r = styled[a.uid]
      if (!a.visible || !r?.ok) continue
      for (const b of r.barColors ?? [])
        for (const pt of b.points) {
          if (pt.time > clipTime) break
          colors.set(pt.time, pt.color)
        }
    }
    for (const [time, color] of colors) sig = ((sig << 5) - sig + time + hash(color)) | 0
    return { colors: colors.size > 0 ? colors : null, sig: colors.size > 0 ? sig || 1 : 0 }
  }, [drawActive, styled, clipTime])

  // Legend: one line per indicator (short name, visibility, values by candle time)
  const legend = useMemo<IndicatorLegendItem[]>(() => {
    const lastBarTime = visible[visible.length - 1]?.time
    let pane = 0 // same numbering as the drawing effect: overlays in pane 0, the others one pane each, in list order
    return drawActive.map((a) => {
      const def = byId.get(a.scriptId)
      const r = results[a.uid]
      const meta = legendMeta.get(a.uid)
      const overlay = r && r.ok ? r.overlay : (meta?.overlay ?? false)
      const drawn =
        a.visible && r !== undefined && r.ok && (r.plots.length > 0 || (r.candles?.length ?? 0) > 0)
      const parts = meta?.parts ?? { name: a.scriptId, params: [] as string[] }
      const own = allActive.find((x) => x.uid === a.uid) // the user's own visibility (the eye), not the forced one
      return {
        uid: a.uid,
        name: parts.name,
        params: parts.params,
        visible: own?.visible ?? a.visible,
        error: r !== undefined && !r.ok,
        waiting: a.visible && r === undefined && def !== undefined,
        drawn,
        dim: !a.visible,
        styleRows:
          r && r.ok
            ? r.plots
                .filter((p) => !p.hidden)
                .map((p) => ({
                  title: p.title,
                  color: p.color,
                  lineWidth: p.lineWidth,
                  kind: p.style
                }))
            : [],
        result: r?.ok ? r : null,
        hasInputs: meta?.hasInputs ?? false,
        scriptId: a.scriptId,
        native: def?.native !== undefined,
        editable: def?.native === undefined || isEditableNative(def.native),
        wholeLive: r !== undefined && r.ok && r.wholeLive === true,
        overlay,
        paneIndex: drawn && !overlay ? ++pane : null,
        plots:
          r && r.ok
            ? r.plots
                .filter(
                  (p) => p.style !== 'level' && !p.hidden && a.style?.[p.title]?.visible !== false
                ) // reference lines (hline) and hidden plots are not listed
                .flatMap((p) => {
                  const known = knownPoints(p.points)
                  const shown = known.filter((pt) => pt.time <= clipTime)
                  if (known.length === 0) return [] // a plot that never has a value (feature switched off) is not listed
                  // A broken line (plot.style_linebr) has no value of its own between two runs: the legend stays empty there
                  const atLastBar = p.breaks ? shown[shown.length - 1]?.time === lastBarTime : true
                  return [
                    {
                      title: p.title,
                      color: a.style?.[p.title]?.color ?? readable(p.color, background),
                      values: valuesByTime(known),
                      last: !atLastBar
                        ? undefined
                        : shown.length > 0
                          ? shown[shown.length - 1].value
                          : known[known.length - 1].value
                    }
                  ]
                })
            : []
      }
    })
  }, [drawActive, allActive, byId, results, clipTime, visible, legendMeta, background])
  // Image of the chart without its indicators: those of the price pane are hidden, and shown again by the function
  // returned. Both calls belong to one task, so the screen never shows the state between.
  const hideOnPrice = useCallback((): (() => void) => {
    const hidden = (drawn.current?.built ?? []).filter((b) => b.pane === 0)
    const seen = hidden.map((b) => b.s.options().visible)
    for (const b of hidden) {
      if (b.prim) b.prim.muted = true
      b.s.applyOptions({ visible: false })
    }
    return () =>
      hidden.forEach((b, i) => {
        if (b.prim) b.prim.muted = false
        b.s.applyOptions({ visible: seen[i] })
      })
  }, [])

  // Heights chosen while the panes themselves cannot show them (one of them has the focus)
  const keepHeights = useCallback((heights: Record<string, number>): void => {
    Object.assign(stretchMemory.current, heights)
  }, [])

  return { legend, barColors, hideOnPrice, keepHeights }
}
