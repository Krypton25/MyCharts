import type { IChartApi, MouseEventParams, Time } from 'lightweight-charts'

// Each change of a series makes the library look again for what is under the crosshair, among all the points of all
// the lines of the pane: with the mouse over a chart of a dozen indicators, redrawing them blocked the window for a
// second. The crosshair is taken off while many series change, and put back at the same place before the next paint.

const spots = new WeakMap<IChartApi, { x: number; y: number; pane: number }>()

const attempt = <T>(read: () => T): T | null => {
  try {
    return read()
  } catch {
    return null // the chart is already gone
  }
}

// Called at each move of the crosshair of the chart
export function noteCrosshair(chart: IChartApi, param: MouseEventParams<Time>): void {
  if (param.point) spots.set(chart, { ...param.point, pane: param.paneIndex ?? 0 })
  else spots.delete(chart)
}

export function withoutCrosshair<T>(chart: IChartApi, change: () => T): T {
  const spot = spots.get(chart)
  // right of the last bar there is no date to put it back on: it stays
  if (!spot || !attempt(() => chart.timeScale().coordinateToTime(spot.x))) return change()
  attempt(() => chart.clearCrosshairPosition())
  try {
    return change()
  } finally {
    attempt(() => {
      // one on the scale the crosshair is placed with (the volume has its own)
      const series = chart
        .panes()
        [spot.pane]?.getSeries()
        .find((s) => (s.options().priceScaleId ?? 'right') === 'right')
      const price = series?.coordinateToPrice(spot.y) ?? null
      const time = chart.timeScale().coordinateToTime(spot.x)
      if (series && price !== null && time !== null) chart.setCrosshairPosition(price, time, series)
    })
  }
}
