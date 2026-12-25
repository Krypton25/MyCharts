export type ThemeName = 'dark' | 'oled' | 'lightgray' | 'light' | 'sepia' // ids kept: 'dark' is shown as Gray, 'oled' as Dark

// Pale backgrounds: dark text halos, the light editor theme
export const isLightTheme = (name: string | undefined): boolean =>
  name === 'light' || name === 'lightgray' || name === 'sepia'
export type ChartType =
  | 'bars'
  | 'candles'
  | 'hollow'
  | 'volumeCandles'
  | 'highLow'
  | 'line'
  | 'lineMarkers'
  | 'step'
  | 'area'
  | 'hlcArea'
  | 'columns'
  | 'heikin'
  | 'renko'
  | 'lineBreak'
  | 'kagi'
  | 'pf'
  | 'range'

export interface ChartColors {
  background: string
  text: string
  grid: string
  border: string
}

export const CHART_COLORS: Record<ThemeName, ChartColors> = {
  dark: { background: '#0f1115', text: '#b2b5be', grid: '#1c2027', border: '#2a2e39' },
  oled: { background: '#000000', text: '#a9acb6', grid: '#111317', border: '#23262e' },
  light: { background: '#ffffff', text: '#4a4f5c', grid: '#eceff3', border: '#d1d4dc' },
  lightgray: { background: '#c4c8cf', text: '#2f333b', grid: '#b4b9c1', border: '#9a9fa9' },
  sepia: { background: '#f4ecd8', text: '#5b4a36', grid: '#e7dcc0', border: '#cdbf9c' }
}

// Same in both themes. The up and down colours can be changed in the settings (see lib/appearance.ts), which
// writes them here: everything that draws a candle or a volume bar reads them from this object.
export const MARKET_COLORS = {
  up: '#26a69a',
  down: '#ef5350',
  line: '#2962ff',
  volumeUp: 'rgba(38, 166, 154, 0.4)',
  volumeDown: 'rgba(239, 83, 80, 0.4)'
}

// Look of the bodies of plain and Heikin Ashi candles, also from Settings > Appearance (written by
// lib/appearance.ts): borders ('' = none), hollow candles, wicks
export const CANDLE_LOOK = {
  borderUp: '',
  borderDown: '',
  hollow: false, // up candles
  hollowDown: false,
  byPrevClose: false, // up or down from the close of the bar before
  wicks: true,
  wickUp: '', // '' = the colour of the body
  wickDown: ''
}

export const CLEAR = 'rgba(0, 0, 0, 0)' // body of a hollow candle

// Options of a CandlestickSeries for plain / Heikin Ashi candles with the colours and look above
export function candleOptions(): {
  upColor: string
  downColor: string
  borderVisible: boolean
  borderUpColor: string
  borderDownColor: string
  wickVisible: boolean
  wickUpColor: string
  wickDownColor: string
} {
  const { up, down } = MARKET_COLORS
  const { borderUp, borderDown, hollow, hollowDown, wicks, wickUp, wickDown } = CANDLE_LOOK
  const borders = borderUp !== '' || borderDown !== ''
  return {
    upColor: hollow ? CLEAR : up,
    downColor: hollowDown ? CLEAR : down,
    // a hollow candle needs its outline, in the body colour when no border colour is chosen
    borderVisible: borders || hollow || hollowDown,
    borderUpColor: borderUp || up,
    borderDownColor: borderDown || down,
    wickVisible: wicks,
    wickUpColor: wickUp || up,
    wickDownColor: wickDown || down
  }
}

// Black or white, whichever reads on this #rrggbb background (the chart library does the same for its axis labels)
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1, 7), 16)
  return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 160
    ? '#000000'
    : '#ffffff'
}
