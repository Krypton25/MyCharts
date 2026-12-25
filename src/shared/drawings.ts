// Drawings saved per ticker (in the profile preferences, key "drawings:<provider>|<symbol>").
// Points are anchored by TIME and PRICE, so they stay in place across timeframes.

export type DrawingKind =
  | 'trend'
  | 'hray'
  | 'hline'
  | 'vline'
  | 'channel'
  | 'brush'
  | 'highlighter'
  | 'rect'
  | 'arrowUp'
  | 'arrowDown'
  | 'symbol'
  | 'text'
  | 'fib'
  | 'measure'
  | 'xabcd'
  | 'hs'
  | 'elliott'
  | 'long'
  | 'short'
  | 'barsPattern'
  | 'barsPatternXY'
  | 'avwap'
  | 'volProfile'
  | 'ray'
  | 'arrowMarker'
  | 'pitchfork'
  | 'rotRect'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'arc'
  | 'path'
  | 'curve'
  | 'fibExt'
  | 'fibChannel'
  | 'threeDrives'
  | 'fibTimeZone'
  | 'trendFibTime'
  | 'fibSpiral'
  | 'abcd'
  | 'trianglePattern'
  | 'cypher'
  | 'elliottCorrection'
  | 'harmAuto'
  | 'harmGartley'
  | 'harmBat'
  | 'harmButterfly'
  | 'harmCrab'
  | 'harmShark'
  | 'image'
  | 'extLine'
  | 'infoLine'
  | 'trendAngle'
  | 'crossLine'
  | 'arrowLine'
  | 'doubleCurve'
  | 'regression'
  | 'flatChannel'
  | 'disjointChannel'
  | 'schiffPitchfork'
  | 'modSchiffPitchfork'
  | 'insidePitchfork'
  | 'priceRange'
  | 'dateRange'
  | 'forecast'
  | 'forecastPath'
  | 'ghostFeed'
  | 'sector'
  | 'elliottTriangle'
  | 'elliottDouble'
  | 'elliottTriple'
  | 'note'
  | 'anchoredText'
  | 'priceNote'
  | 'callout'
  | 'comment'
  | 'pin'
  | 'signpost'
  | 'priceLabel'
  | 'table'
  | 'speedFan'
  | 'speedArcs'
  | 'fibCircles'
  | 'fibWedge'
  | 'pitchfan'
  | 'gannBox'
  | 'gannSquare'
  | 'gannSquareFixed'
  | 'gannFan'
  | 'cyclicLines'
  | 'timeCycles'
  | 'sineLine'
  | 'anchoredVP'

export interface DrawingPoint {
  time: number // seconds (UTC)
  price: number
}

export type LineStyle = 'solid' | 'dashed' | 'dotted'

export const MAX_FIB_LEVELS = 40 // levels a fib drawing keeps (defaults and custom ones together)

export interface FibLevel {
  value: number // 0.618...
  on: boolean
  color: string // #rrggbb
}

// Per-drawing settings (everything optional: the code supplies defaults)
// Price scale the harmonic ratios are measured in: the chart's axis, log, linear, or both (the better fit wins)
export type HarmonicScale = 'auto' | 'log' | 'linear' | 'both'
export const HARMONIC_SCALES: readonly HarmonicScale[] = ['auto', 'log', 'linear', 'both']

export interface DrawingOptions {
  lineStyle?: LineStyle
  fibLevels?: FibLevel[] // fib: levels with their visibility and color
  showPrices?: boolean // fib: price next to each level (default true)
  showTrend?: boolean // fib: dashed line between the two points (default true)
  extendRight?: boolean // fib: levels run to the right edge (default false)
  fillBands?: boolean // fib: fill between levels (default true)
  fibScale?: 'auto' | 'linear' | 'log' // fib / fib extension: levels spaced in price or in log price (auto = the chart's scale)
  downColor?: string // measure / patterns / positions / profile: "down" color (stop, bearish...)
  account?: number // long/short: account size (optional: adds quantity and P&L on the chart)
  riskPct?: number // long/short: risk per trade, in %
  showBands?: boolean // anchored VWAP: +/-1 and 2 standard deviation bands
  flipped?: boolean // bars pattern: mirrored vertically
  asLine?: boolean // bars pattern: close line instead of candles
  harmScale?: HarmonicScale // harmonic tools: price scale of the ratios (default 'both')
  harmAlt?: boolean // harmonic tools: also accept the second completion (Alt Bat, Deep Butterfly, Deep Crab; default true)
  harmTarget?: boolean // harmonic tools: profit targets at 0.382 / 0.618 (minor) and 0.786 (full) of A-D (default true)
  rows?: number // volume profile: number of price rows
  label?: string // text shown with the drawing (lines: above / on / below; shapes: inside), may have several lines
  labelV?: 'top' | 'middle' | 'bottom' // vertical position of the text (lines: above / on / below the line)
  labelH?: 'left' | 'center' | 'right' // horizontal position of the text
  labelSize?: number // font size in pixels (default 12)
  labelColor?: string // #rrggbb (default: the color of the drawing)
  labelBold?: boolean
  size?: number // stamps (emoji, symbol, arrows): size in pixels, kept whatever the zoom
  width?: number // image: width in pixels, kept whatever the zoom
  aspect?: number // image: height / width of the picture
  axisLabel?: 'shown' | 'hidden' // price / date label on the axis, chosen by hand (default: follows the axis option)
  showValue?: boolean // price (vertical line: date) written on the drawing itself (default false)
  valueV?: 'top' | 'middle' | 'bottom' // over / on / under the line; vertical line: place along it
  valueH?: 'left' | 'center' | 'right'
  rotation?: number // shapes, stamps, pictures: degrees, clockwise, around the centre of the upright box
}

// The indicator pane a drawing belongs to (none: the price pane). Shown in the pane of the indicator with this uid,
// else in the first pane of the same script (another chart, a template); hidden when there is none.
export interface DrawingPane {
  uid: string
  scriptId: string
}

export interface Drawing {
  id: string
  kind: DrawingKind // the number of points depends on the kind (see lib/drawingKinds.ts)
  points: DrawingPoint[]
  color: string // #rrggbb
  opacity?: number // 0.05..1 (default 1): transparency of the whole drawing
  lineWidth: number
  text?: string // text of a "text" drawing, character of a "symbol" stamp
  image?: string // picture of an "image" drawing (pasted with Ctrl+V), as a data: URL
  options?: DrawingOptions
  hidden?: boolean // hidden from the chart (Object tree)
  locked?: boolean // cannot be moved, erased or edited
  pane?: DrawingPane
  folder?: string // id of its folder in the Object tree (an unknown id = no folder)
}
// A folder of the Object tree: groups drawings of a ticker (preference "drawingFolders:<provider>|<symbol>")
export interface DrawingFolder {
  id: string
  name: string
  hidden?: boolean // hides its drawings; each keeps its own shown / hidden state
  collapsed?: boolean // its rows are folded in the list
}
// A named set of settings for one kind of drawing, picked for new drawings or applied to an existing one
export interface DrawingTemplate {
  id: string
  name: string
  color: string // #rrggbb
  opacity?: number
  lineWidth: number
  options?: DrawingOptions
}
