import type { IndicatorRunResponse } from '../../../shared/indicators'

// Results of hidden indicators, kept so that showing one draws it at once. Bounded for the whole window (every chart
// of a grid shares it): past the limit, the ones kept for the longest are dropped.

const MAX_POINTS = 1_500_000 // roughly 100 MB at most
const kept = new Map<string, { points: number; drop: () => void }>()

const pointsOf = (r: IndicatorRunResponse): number =>
  !r.ok
    ? 0
    : [r.plots, r.fills, r.backgrounds, r.shapes, r.candles ?? [], r.barColors ?? []]
        .flat()
        .reduce((n, x) => n + x.points.length, 0) +
      r.labels.length +
      r.lines.length +
      r.boxes.length

export function keepHidden(key: string, res: IndicatorRunResponse, drop: () => void): void {
  kept.delete(key)
  kept.set(key, { points: pointsOf(res), drop })
  let total = [...kept.values()].reduce((n, k) => n + k.points, 0)
  for (const [k, entry] of kept) {
    if (total <= MAX_POINTS) break
    total -= entry.points
    kept.delete(k)
    entry.drop()
  }
}

export const forgetHidden = (key: string): void => void kept.delete(key)

// One calculation in advance at a time, whatever the number of charts
let taken = false
export const takeTurn = (): boolean => {
  if (taken) return false
  taken = true
  return true
}
export const endTurn = (): void => {
  taken = false
}

interface Battery {
  charging: boolean
}
// Unknown (no battery, or a system that does not say): as plugged in
export const onBattery = (): Promise<boolean> =>
  (navigator as Navigator & { getBattery?: () => Promise<Battery> })
    .getBattery?.()
    .then((b) => !b.charging)
    .catch(() => false) ?? Promise.resolve(false)
