import { useEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from 'react'
import {
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type SeriesType
} from 'lightweight-charts'
import {
  alertTimeframes,
  sanitizeAlertLog,
  sanitizeAlerts,
  type AlertDef,
  type AlertLogEntry
} from '../../../shared/alerts'
import type { ActiveIndicator, InputValue } from '../../../shared/indicators'
import type { Timeframe } from '../../../shared/types'
import { isSection, type Watchlist } from '../../../shared/watchlists'
import type { IndicatorsApi } from './useIndicatorManager'
import type { IndicatorLegendItem } from './useIndicators'
import { onPrefShared } from './prefsBus'
import { t } from '../i18n'

// Alerts whose level is known in advance, as dotted lines on the chart: a price, or a level watched by a line of an
// indicator (drawn in the pane of that indicator while it is on the chart). The others have no level to draw:
// signals and patterns, a line against another line, watchlist figures, earnings; a drawing's alert is its drawing.

const WAITING_COLOR = '#4f9cf9'
const FIRED_COLOR = '#f0a020'

export type AlertLevel =
  | { id: string; fired: boolean; kind: 'price'; level: number }
  | {
      id: string
      fired: boolean
      kind: 'plot'
      level: number
      code: string
      inputs: Record<string, InputValue>
    }

// --- The alerts and watchlists of the profile, read once for every chart ---
interface AlertPrefs {
  profileId: string | null
  alerts: AlertDef[]
  log: AlertLogEntry[]
  lists: Watchlist[]
}
const NOTHING: AlertPrefs = { profileId: null, alerts: [], log: [], lists: [] }
const listsOf = (raw: unknown): Watchlist[] => {
  const lists = (raw as { lists?: unknown } | undefined)?.lists
  return Array.isArray(lists)
    ? (lists as Watchlist[]).filter((l) => typeof l?.id === 'string' && Array.isArray(l.items))
    : []
}
let state = NOTHING
let wanted: string | null = null // profile being read
const listeners = new Set<() => void>()
let prefsOff: (() => void) | null = null

const publish = (next: AlertPrefs): void => {
  state = next
  listeners.forEach((l) => l())
}

async function load(profileId: string): Promise<void> {
  wanted = profileId
  const res = await window.api.prefs.get()
  if (!res.ok || wanted !== profileId) return
  publish({
    profileId,
    alerts: sanitizeAlerts(res.prefs.alerts),
    log: sanitizeAlertLog(res.prefs.alertLog),
    lists: listsOf(res.prefs.watchlists)
  })
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  // Every write of the alerts must come through here: a browser's, the main process's (an alert that fired), and this
  // window's, provided it is made with setPrefShared (window.api.prefs.set alone is not echoed to its own window)
  prefsOff ??= onPrefShared((key, value) => {
    if (key === 'alerts') publish({ ...state, alerts: sanitizeAlerts(value) })
    else if (key === 'alertLog') publish({ ...state, log: sanitizeAlertLog(value) })
    else if (key === 'watchlists') publish({ ...state, lists: listsOf(value) })
  })
  return () => {
    listeners.delete(l)
    if (listeners.size > 0) return
    prefsOff?.()
    prefsOff = null
    wanted = null
    state = NOTHING // changes are no longer followed: read again next time
  }
}
const snapshot = (): AlertPrefs => state

// An alert that turned itself off by firing keeps its line, in the "fired" color. Turning an alert on again forgets
// its last firing (AlertsPanel), so one that was turned off by hand is never taken for it.
const isShown = (a: AlertDef): boolean => a.enabled || (a.once && a.lastFiredAt !== undefined)

// The levels to draw on a chart of this symbol and timeframe
export function useAlertLevels(
  profileId: string | null,
  providerId: string,
  symbol: string,
  timeframe: Timeframe
): AlertLevel[] {
  const { profileId: loaded, alerts, log, lists } = useSyncExternalStore(subscribe, snapshot)
  useEffect(() => {
    if (profileId !== null && loaded !== profileId && wanted !== profileId) void load(profileId)
  }, [profileId, loaded])
  return useMemo(() => {
    if (loaded !== profileId) return []
    const watches = (a: AlertDef): boolean =>
      a.watchlistId
        ? (lists
            .find((l) => l.id === a.watchlistId)
            ?.items.some(
              (it) => !isSection(it) && it.providerId === providerId && it.symbol === symbol
            ) ?? false)
        : a.providerId === providerId && a.symbol === symbol
    // the alert of a watchlist may have fired on another of its symbols: the journal tells which
    const hasFired = (a: AlertDef): boolean =>
      a.lastFiredAt !== undefined &&
      (!a.watchlistId ||
        log.some((e) => e.alertId === a.id && e.providerId === providerId && e.symbol === symbol))
    return alerts.flatMap((a): AlertLevel[] => {
      const c = a.condition
      if (!isShown(a) || !watches(a)) return []
      const fired = hasFired(a)
      if (c.kind === 'price') return [{ id: a.id, fired, kind: 'price', level: c.level }]
      if (c.kind !== 'plot' || c.plot2 || !alertTimeframes(a).includes(timeframe)) return []
      const { code, inputs } = c.script
      return [{ id: a.id, fired, kind: 'plot', level: c.level, code, inputs }]
    })
  }, [loaded, profileId, alerts, log, lists, providerId, symbol, timeframe])
}

const sameInputs = (a: Record<string, InputValue>, b: Record<string, InputValue>): boolean => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every((k) => a[k] === b[k])
}

interface Target {
  key: string
  series: ISeriesApi<SeriesType>
  price: number
  fired: boolean
}

// Keeps the dotted lines in step with the levels and with the series they sit on, which the chart rebuilds often
export function useAlertLines(
  chartRef: RefObject<IChartApi | null>,
  mainSeriesRef: RefObject<ISeriesApi<SeriesType> | null>,
  levels: AlertLevel[],
  rawPrices: boolean, // the price axis is in the symbol's own prices (not converted, not a market cap)
  legend: IndicatorLegendItem[],
  indicators: IndicatorsApi
): void {
  const drawn = useRef<(Target & { line: IPriceLine })[]>([])
  // No dependency list: the series may have been rebuilt by any render. Nothing is touched when nothing moved.
  useEffect(() => {
    const chart = chartRef.current
    const main = mainSeriesRef.current
    if (!chart) return
    const panes = levels.length > 0 ? chart.panes() : []

    // Where an indicator is drawn: the first line of its pane that has values, or the price chart
    const seriesOf = (item: IndicatorLegendItem): ISeriesApi<SeriesType> | null => {
      if (item.overlay) return rawPrices ? main : null
      if (item.paneIndex === null) return null
      const own = (panes[item.paneIndex]?.getSeries() ?? []).filter((s) => s.options().visible)
      // a pane just built has no scale yet, so none of its lines gives a price: the first one is taken meanwhile
      return own.find((s) => s.coordinateToPrice(0) !== null) ?? own[0] ?? null
    }
    // The indicator the alert was made from: the same script, the one with the same parameters first
    const itemOf = (l: AlertLevel & { kind: 'plot' }): IndicatorLegendItem | undefined => {
      const same = indicators.active.filter(
        (a: ActiveIndicator) =>
          indicators.byId.get(a.scriptId)?.code === l.code &&
          legend.some((i) => i.uid === a.uid && i.drawn && !i.dim)
      )
      const best = same.find((a) => sameInputs(a.inputs, l.inputs)) ?? same[0]
      return best && legend.find((i) => i.uid === best.uid)
    }
    const targets = levels.flatMap((l): Target[] => {
      const item = l.kind === 'plot' ? itemOf(l) : undefined
      const series = l.kind === 'price' ? (rawPrices ? main : null) : item ? seriesOf(item) : null
      return series ? [{ key: l.id, series, price: l.level, fired: l.fired }] : []
    })

    const matches = (a: Target, b: Target): boolean =>
      a.key === b.key && a.series === b.series && a.price === b.price && a.fired === b.fired
    const kept = drawn.current.filter((d) => targets.some((x) => matches(x, d)))
    drawn.current
      .filter((d) => !kept.includes(d))
      .forEach((d) => {
        try {
          d.series.removePriceLine(d.line)
        } catch {
          /* the series is already gone */
        }
      })
    const added = targets
      .filter((x) => !kept.some((d) => matches(x, d)))
      .map((x) => ({
        ...x,
        line: x.series.createPriceLine({
          price: x.price,
          color: x.fired ? FIRED_COLOR : WAITING_COLOR,
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          lineVisible: true,
          axisLabelVisible: true,
          title: t('alertLineTag')
        })
      }))
    drawn.current = [...kept, ...added]
  })
}
