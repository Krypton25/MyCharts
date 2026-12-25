import { useEffect, useRef, type RefObject } from 'react'
import type { IChartApi } from 'lightweight-charts'
import {
  PANE_STRETCH_DEFAULT,
  PANE_STRETCH_MAX,
  PANE_STRETCH_MIN
} from '../../../shared/indicators'
import type { IndicatorsApi } from './useIndicatorManager'
import type { IndicatorLegendItem } from './useIndicators'

const HEIGHT_MS = 400 // a separator drag is saved once it has stopped moving
const SCALE_MS = 600 // how often the scale of the panes is compared with the saved one
const isHeight = (f: number | undefined): f is number => f !== undefined && f > 1e-3 && f < 1e5

// The indicators with their own pane keep its height (beside the price pane's 1) and its scale: saved with the list, so
// the templates of indicators and of layouts bring the same view back.
export function usePaneMemory(
  chartRef: RefObject<IChartApi | null>,
  indicators: IndicatorsApi,
  rows: IndicatorLegendItem[], // those with a pane
  heights: number[], // of the panes, in pixels
  enlarged: boolean // one pane fills the chart: its height is not the one to keep
): void {
  const uids = rows.map((it) => `${it.uid}@${it.paneIndex}`).join('|')
  const latest = useRef(indicators)
  latest.current = indicators
  useEffect(() => {
    if (enlarged || !uids) return
    const timer = window.setTimeout(() => {
      try {
        const panes = chartRef.current?.panes() ?? []
        const base = panes[0]?.getStretchFactor()
        if (!isHeight(base)) return
        for (const pair of uids.split('|')) {
          const [uid, at] = pair.split('@')
          const f = panes[Number(at)]?.getStretchFactor()
          if (!isHeight(f)) continue
          const ratio = Math.min(
            PANE_STRETCH_MAX,
            Math.max(PANE_STRETCH_MIN, Math.round((f / base) * 1000) / 1000)
          )
          const kept =
            latest.current.active.find((a) => a.uid === uid)?.pane ?? PANE_STRETCH_DEFAULT
          if (Math.abs(ratio - kept) > kept * 0.005) latest.current.patch(uid, { pane: ratio })
        }
      } catch {
        /* the chart is already gone */
      }
    }, HEIGHT_MS)
    return () => window.clearTimeout(timer)
  }, [chartRef, heights, uids, enlarged])

  // Auto, or Manual with the price range shown (axis dragged / zoomed, plot moved up or down). There is no event for a
  // scale change: a slow timer compares what is shown with what is saved.
  useEffect(() => {
    if (!uids) return
    const id = window.setInterval(() => {
      const chart = chartRef.current
      if (!chart) return
      for (const pair of uids.split('|')) {
        const [uid, at] = pair.split('@')
        const saved = latest.current.active.find((a) => a.uid === uid)?.range
        try {
          const scale = chart.priceScale('right', Number(at))
          if (scale.options().autoScale) {
            if (saved) latest.current.patch(uid, { range: null })
            continue
          }
          const r = scale.getVisibleRange()
          if (!r || !isFinite(r.from) || !isFinite(r.to) || r.from >= r.to) continue
          const span = r.to - r.from
          const moved =
            !saved ||
            Math.abs(saved.from - r.from) > span * 0.002 ||
            Math.abs(saved.to - r.to) > span * 0.002
          if (moved) latest.current.patch(uid, { range: { from: r.from, to: r.to } })
        } catch {
          /* the pane is gone */
        }
      }
    }, SCALE_MS)
    return () => window.clearInterval(id)
  }, [chartRef, uids])
}
