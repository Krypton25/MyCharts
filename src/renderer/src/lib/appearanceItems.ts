import type { TextKey } from '../i18n'
import type {
  Appearance,
  CalendarImpact,
  CalendarScope,
  GridLines,
  GridStyle,
  SeparatorLook
} from './appearance'
import type { ThemeName } from './chartTheme'
import type { PriceScaleKind } from './priceScale'

// The checklists of Settings > Appearance. To offer a new item: its switch in lib/appearance.ts (type, default,
// sanitizer), one line here, its text in i18n/appearance.ts, and the chart reading it.
export type BoolKey = {
  [K in keyof Appearance]: Appearance[K] extends boolean ? K : never
}[keyof Appearance]

export interface CheckItem {
  key: BoolKey
  label: TextKey
}

// Status line (top left of each chart)
export const STATUS_ITEMS: CheckItem[] = [
  { key: 'stLogo', label: 'apStLogo' },
  { key: 'stTitle', label: 'apStTitle' },
  { key: 'stOhlc', label: 'apStOhlc' },
  { key: 'stChange', label: 'apStChange' },
  { key: 'stVolume', label: 'apStVolume' }
]

// Legend of the indicators (the backdrop also has an opacity slider)
export const LEGEND_ITEMS: CheckItem[] = [
  { key: 'lgTitles', label: 'apLgTitles' },
  { key: 'lgInputs', label: 'apLgInputs' },
  { key: 'lgValues', label: 'apLgValues' },
  { key: 'lgBackground', label: 'apLgBackground' }
]

// Event labels under the bars (the calendar also has a level and currencies)
export interface EventItem extends CheckItem {
  letter: string // the mark drawn on the chart, and its class
  look: string
}
export const EVENT_ITEMS: EventItem[] = [
  { key: 'evDividends', label: 'apEvDividends', letter: 'D', look: 'ev-dividend' },
  { key: 'evSplits', label: 'apEvSplits', letter: 'S', look: 'ev-split' },
  { key: 'evEarnings', label: 'apEvEarnings', letter: 'E', look: 'ev-earnings' },
  { key: 'calendar', label: 'apEvCalendar', letter: 'C', look: 'cal-high' }
]

// Labels of the price axis
export const AXIS_ITEMS: CheckItem[] = [
  { key: 'axisPrice', label: 'apAxisPrice' },
  { key: 'axisHighLow', label: 'apAxisHighLow' },
  { key: 'axisIndicators', label: 'apAxisIndicators' },
  { key: 'axisDrawings', label: 'apAxisDrawings' },
  { key: 'countdown', label: 'apCountdown' },
  { key: 'axisNoOverlap', label: 'apNoOverlap' }
]

// The choices with one answer
export const THEMES: { value: ThemeName; label: TextKey }[] = [
  { value: 'oled', label: 'themeOled' },
  { value: 'dark', label: 'themeDark' },
  { value: 'lightgray', label: 'themeLightGray' },
  { value: 'light', label: 'themeLight' },
  { value: 'sepia', label: 'themeSepia' }
]
export const SCALES: { value: PriceScaleKind; label: TextKey }[] = [
  { value: 'regular', label: 'apScaleRegular' },
  { value: 'log', label: 'apScaleLog' },
  { value: 'percent', label: 'apScalePercent' }
]
export const SEPARATORS: { value: SeparatorLook; label: TextKey }[] = [
  { value: 'line', label: 'apSepLine' },
  { value: 'strong', label: 'apSepStrong' },
  { value: 'none', label: 'apSepNone' }
]
export const CAL_SCOPES: { value: CalendarScope; label: TextKey }[] = [
  { value: 'auto', label: 'apCalAuto' },
  { value: 'usd', label: 'apCalUsd' },
  { value: 'all', label: 'apCalAll' }
]
export const CAL_IMPACTS: { value: CalendarImpact; label: TextKey }[] = [
  { value: 'high', label: 'apCalImpactHigh' },
  { value: 'medium', label: 'apCalImpactMedium' },
  { value: 'low', label: 'apCalImpactAll' }
]

// Grid swatches: the dash pattern of each LWC line style, and which lines are drawn
export const GRID_STYLES: { value: GridStyle; label: TextKey; dash: string }[] = [
  { value: 0, label: 'apGridSolid', dash: '' },
  { value: 1, label: 'apGridDotted', dash: '1 2' },
  { value: 2, label: 'apGridDashed', dash: '3 2' },
  { value: 3, label: 'apGridLargeDashed', dash: '6 3' },
  { value: 4, label: 'apGridSparse', dash: '1 4' }
]
export const GRID_LINES: { value: GridLines; label: TextKey }[] = [
  { value: 'both', label: 'apGridBoth' },
  { value: 'vert', label: 'apGridVert' },
  { value: 'horz', label: 'apGridHorz' }
]
