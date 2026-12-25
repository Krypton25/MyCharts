import type { RefreshRate } from '../../../shared/refresh'

// Refresh rate of the active chart (null: Live off), published by its cell and read by the prices of the tabs at each
// check: a plain value, nothing re-renders when it changes.
let rate: RefreshRate | null = 'live' // every chart opens with Live on

export const publishChartRate = (r: RefreshRate | null): void => {
  rate = r
}
export const activeChartRate = (): RefreshRate | null => rate
