import { smallDecimals } from '../../../shared/smallPrice'
import { useSyncExternalStore } from 'react'
import { CANDLE_LOOK, MARKET_COLORS } from './chartTheme'
import { VIEW_LOOK } from './useAxisMouse'

// What the chart looks like: grid, candle colours, watermark, labels on the price axis.
// Shared by every chart of the window, saved in the profile, and reachable both from the settings window and
// from the right-click menu on the price axis.

export type SeparatorLook = 'line' | 'strong' | 'none'
// Which currencies' economic events a chart shows: the ones of the instrument (and the US dollar), USD only, or all
export type CalendarScope = 'auto' | 'usd' | 'all'
// Lines of the background grid: LWC line styles (0 solid, 1 dotted, 2 dashed, 3 large dashes, 4 sparse dots)
export type GridStyle = 0 | 1 | 2 | 3 | 4
export type LineWidth = 1 | 2 | 3 | 4
export type GridLines = 'both' | 'vert' | 'horz'
// Lowest impact of the economic events marked on the chart (low = everything, bank holidays included)
export type CalendarImpact = 'high' | 'medium' | 'low'

export interface Appearance {
  grid: boolean // the background grid
  gridStyle: GridStyle
  gridLines: GridLines // which lines of the grid are drawn
  gridColor: string // '' = the colour of the theme
  separator: SeparatorLook // the line between the price pane and the indicator panes below
  upColor: string
  downColor: string
  candleBorders: boolean // outline of the candle bodies, in its own colours
  borderUpColor: string
  borderDownColor: string
  hollow: boolean // up candles drawn as an outline only (plain and Heikin Ashi candles)
  hollowDown: boolean // same for the down candles
  byPrevClose: boolean // up or down compared with the close of the bar before, not with the bar's own open
  wicks: boolean // thin lines of the high and the low
  wickUpColor: string // '' = the colour of the body
  wickDownColor: string
  priceLine: boolean // horizontal line at the last price
  priceLineStyle: GridStyle
  priceLineWidth: LineWidth
  prevClose: boolean // horizontal line at the close of the day before (daily and shorter charts)
  prevCloseStyle: GridStyle
  prevCloseWidth: LineWidth
  prevCloseColor: string // '' = the usual grey
  // Status line (top left of the chart): one switch per item, listed in STATUS_ITEMS (AppearanceSection.tsx)
  stLogo: boolean // the logo of the symbol, before its name
  stTitle: boolean // the symbol and its source
  stOhlc: boolean // open, high, low, close of the bar under the cursor
  stChange: boolean // change of that bar from the previous close
  stVolume: boolean // volume of that bar
  // Legend of the indicators: one switch per item (LEGEND_ITEMS, lib/appearanceItems.ts)
  lgTitles: boolean // name of each indicator
  lgInputs: boolean // its input values (when its values are unfolded)
  lgValues: boolean // the values of its plots (when unfolded)
  lgBackground: boolean // the backdrop behind the legend lines (status line included)
  lgOpacity: number // opacity of that backdrop, 0..100 %
  crossLabelColor: string // its labels on the two axes, '' = the usual dark
  volUpColor: string // volume bars, '' = the colour of the candles
  volDownColor: string
  daySeparators: boolean // vertical line where each day starts (intraday charts)
  crossStyle: GridStyle // the two lines of the crosshair
  crossWidth: LineWidth
  crossColor: string // '' = the usual grey
  watermark: boolean // the ticker and the timeframe written large behind the candles
  axisIndicators: boolean // last value of each indicator on the price axis
  axisHighLow: boolean // the high and the low of what is on screen
  axisPrice: boolean // the last price
  axisDrawings: boolean // prices and dates of the drawings (one drawing can decide otherwise)
  countdown: boolean // time left before the current bar closes, next to the price
  evDividends: boolean // event labels under the bars: dividends (D)
  evSplits: boolean // ... splits (S)
  evEarnings: boolean // ... reported results (E)
  axisDecimals: number // decimals of the price axis: -1 = from the price (auto), else 0..8
  axisNoOverlap: boolean // labels of the price axis pushed apart so they never cover each other
  axisFont: number // text size of the two axes, px (AXIS_FONT_MIN..AXIS_FONT_MAX)
  marginTop: number // empty space above the highest bar, % of the price pane (0..40)
  marginBottom: number // ... below the lowest bar
  marginRight: number // empty space right of the last bar when the view is placed, % of the width (0..50)
  calendar: boolean // economic calendar marks (C) on daily and shorter charts
  calImpact: CalendarImpact
  calScope: CalendarScope
}

export const DEFAULT_APPEARANCE: Appearance = {
  grid: false,
  gridStyle: 0,
  gridLines: 'both',
  gridColor: '',
  separator: 'line',
  upColor: '#26a69a',
  downColor: '#ef5350',
  candleBorders: false,
  borderUpColor: '#1b7a70',
  borderDownColor: '#b23a38',
  hollow: false,
  hollowDown: false,
  byPrevClose: false,
  wicks: true,
  wickUpColor: '',
  wickDownColor: '',
  priceLine: true,
  priceLineStyle: 2,
  priceLineWidth: 1,
  prevClose: false,
  prevCloseStyle: 1,
  prevCloseWidth: 1,
  prevCloseColor: '',
  stLogo: true,
  stTitle: true,
  stOhlc: true,
  stChange: true,
  stVolume: false,
  lgTitles: true,
  lgInputs: false,
  lgValues: true,
  lgBackground: true,
  lgOpacity: 65,
  crossLabelColor: '',
  volUpColor: '',
  volDownColor: '',
  daySeparators: false,
  crossStyle: 3,
  crossWidth: 1,
  crossColor: '',
  watermark: false,
  axisIndicators: false,
  axisHighLow: true,
  axisPrice: true,
  axisDrawings: true,
  countdown: true,
  evDividends: true,
  evSplits: true,
  evEarnings: true,
  axisDecimals: -1,
  axisNoOverlap: true,
  axisFont: 12,
  marginTop: 10,
  marginBottom: 8,
  marginRight: 11,
  calendar: true,
  calImpact: 'high',
  calScope: 'auto'
}

// Decimals that read well for this price: 2 for a stock, 5 for a pair like ETHBTC (a fixed choice overrides it)
export function autoDecimals(price: number): number {
  const a = Math.abs(price)
  if (!Number.isFinite(a) || a === 0) return 2
  if (a >= 10) return 2
  if (a >= 1) return 3
  if (a >= 0.1) return 4
  if (a >= 0.01) return 5
  if (a >= 0.001) return 6
  return smallDecimals(a) ?? 8
}

// Decimals of the price axis of a chart whose last price is this one. A fixed number that would leave less than two
// figures of a price under 1 (0.0000 all along the axis) gives way to the automatic one.
export const axisDigits = (a: Appearance, lastPrice: number): number => {
  const price = Math.abs(lastPrice)
  const readable = price === 0 || price >= 1 || price * 10 ** a.axisDecimals >= 10
  return a.axisDecimals >= 0 && readable ? a.axisDecimals : autoDecimals(lastPrice)
}

const LINE_STYLES = [0, 1, 2, 3, 4] as const
export const LINE_WIDTHS = [1, 2, 3, 4] as const
export const AXIS_FONT_MIN = 9
export const AXIS_FONT_MAX = 18
export const PREV_CLOSE_COLOR = '#787b86'
export const CROSSHAIR_LABEL = '#131722' // likewise for its labels
export const CROSSHAIR_COLOR = '#9598a1' // when no colour is chosen

const listeners = new Set<() => void>()
let current: Appearance = DEFAULT_APPEARANCE

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)
const color = (v: unknown, fallback: string): string =>
  typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : fallback

const int = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(max, Math.max(min, Math.round(v)))
    : fallback
const oneOf = <T>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback

// Before the Event labels section each impact had its own switch: the lowest one ticked becomes the level
function calendarOf(x: Record<string, unknown>): Pick<Appearance, 'calendar' | 'calImpact'> {
  if (typeof x.calendar === 'boolean')
    return {
      calendar: x.calendar,
      calImpact: oneOf(x.calImpact, ['high', 'medium', 'low'] as const, 'high')
    }
  const old = (k: string, fallback: boolean): boolean => bool(x[k], fallback)
  const low = old('calLow', false)
  const medium = old('calMedium', false)
  const high = old('calHigh', true)
  return {
    calendar: high || medium || low,
    calImpact: low ? 'low' : medium ? 'medium' : 'high'
  }
}

export function sanitizeAppearance(raw: unknown): Appearance {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return {
    grid: bool(x.grid, DEFAULT_APPEARANCE.grid),
    gridStyle: oneOf(x.gridStyle, LINE_STYLES, DEFAULT_APPEARANCE.gridStyle),
    gridLines: oneOf(x.gridLines, ['both', 'vert', 'horz'] as const, DEFAULT_APPEARANCE.gridLines),
    gridColor: x.gridColor === '' ? '' : color(x.gridColor, DEFAULT_APPEARANCE.gridColor),
    separator: x.separator === 'strong' || x.separator === 'none' ? x.separator : 'line',
    upColor: color(x.upColor, DEFAULT_APPEARANCE.upColor),
    downColor: color(x.downColor, DEFAULT_APPEARANCE.downColor),
    candleBorders: bool(x.candleBorders, DEFAULT_APPEARANCE.candleBorders),
    borderUpColor: color(x.borderUpColor, DEFAULT_APPEARANCE.borderUpColor),
    borderDownColor: color(x.borderDownColor, DEFAULT_APPEARANCE.borderDownColor),
    hollow: bool(x.hollow, DEFAULT_APPEARANCE.hollow),
    hollowDown: bool(x.hollowDown, DEFAULT_APPEARANCE.hollowDown),
    byPrevClose: bool(x.byPrevClose, DEFAULT_APPEARANCE.byPrevClose),
    wicks: bool(x.wicks, DEFAULT_APPEARANCE.wicks),
    wickUpColor: x.wickUpColor === '' ? '' : color(x.wickUpColor, DEFAULT_APPEARANCE.wickUpColor),
    wickDownColor:
      x.wickDownColor === '' ? '' : color(x.wickDownColor, DEFAULT_APPEARANCE.wickDownColor),
    // the line used to come and go with the label of the last price
    priceLine: bool(x.priceLine, bool(x.axisPrice, DEFAULT_APPEARANCE.priceLine)),
    priceLineStyle: oneOf(x.priceLineStyle, LINE_STYLES, DEFAULT_APPEARANCE.priceLineStyle),
    priceLineWidth: oneOf(x.priceLineWidth, LINE_WIDTHS, DEFAULT_APPEARANCE.priceLineWidth),
    prevClose: bool(x.prevClose, DEFAULT_APPEARANCE.prevClose),
    prevCloseStyle: oneOf(x.prevCloseStyle, LINE_STYLES, DEFAULT_APPEARANCE.prevCloseStyle),
    prevCloseWidth: oneOf(x.prevCloseWidth, LINE_WIDTHS, DEFAULT_APPEARANCE.prevCloseWidth),
    prevCloseColor:
      x.prevCloseColor === '' ? '' : color(x.prevCloseColor, DEFAULT_APPEARANCE.prevCloseColor),
    stLogo: bool(x.stLogo, DEFAULT_APPEARANCE.stLogo),
    stTitle: bool(x.stTitle, DEFAULT_APPEARANCE.stTitle),
    stOhlc: bool(x.stOhlc, DEFAULT_APPEARANCE.stOhlc),
    stChange: bool(x.stChange, DEFAULT_APPEARANCE.stChange),
    stVolume: bool(x.stVolume, DEFAULT_APPEARANCE.stVolume),
    lgTitles: bool(x.lgTitles, DEFAULT_APPEARANCE.lgTitles),
    lgInputs: bool(x.lgInputs, DEFAULT_APPEARANCE.lgInputs),
    lgValues: bool(x.lgValues, DEFAULT_APPEARANCE.lgValues),
    lgBackground: bool(x.lgBackground, DEFAULT_APPEARANCE.lgBackground),
    lgOpacity: int(x.lgOpacity, 0, 100, DEFAULT_APPEARANCE.lgOpacity),
    crossLabelColor:
      x.crossLabelColor === '' ? '' : color(x.crossLabelColor, DEFAULT_APPEARANCE.crossLabelColor),
    volUpColor: x.volUpColor === '' ? '' : color(x.volUpColor, DEFAULT_APPEARANCE.volUpColor),
    volDownColor:
      x.volDownColor === '' ? '' : color(x.volDownColor, DEFAULT_APPEARANCE.volDownColor),
    daySeparators: bool(x.daySeparators, DEFAULT_APPEARANCE.daySeparators),
    crossStyle: oneOf(x.crossStyle, LINE_STYLES, DEFAULT_APPEARANCE.crossStyle),
    crossWidth: oneOf(x.crossWidth, LINE_WIDTHS, DEFAULT_APPEARANCE.crossWidth),
    crossColor: x.crossColor === '' ? '' : color(x.crossColor, DEFAULT_APPEARANCE.crossColor),
    watermark: bool(x.watermark, DEFAULT_APPEARANCE.watermark),
    axisIndicators: bool(x.axisIndicators, DEFAULT_APPEARANCE.axisIndicators),
    axisHighLow: bool(x.axisHighLow, DEFAULT_APPEARANCE.axisHighLow),
    axisPrice: bool(x.axisPrice, DEFAULT_APPEARANCE.axisPrice),
    axisDrawings: bool(x.axisDrawings, DEFAULT_APPEARANCE.axisDrawings),
    countdown: bool(x.countdown, DEFAULT_APPEARANCE.countdown),
    // before the split, one switch (events) drove the three
    evDividends: bool(x.evDividends, bool(x.events, DEFAULT_APPEARANCE.evDividends)),
    evSplits: bool(x.evSplits, bool(x.events, DEFAULT_APPEARANCE.evSplits)),
    evEarnings: bool(x.evEarnings, bool(x.events, DEFAULT_APPEARANCE.evEarnings)),
    axisDecimals:
      typeof x.axisDecimals === 'number' &&
      Number.isInteger(x.axisDecimals) &&
      x.axisDecimals >= -1 &&
      x.axisDecimals <= 8
        ? x.axisDecimals
        : DEFAULT_APPEARANCE.axisDecimals,
    axisNoOverlap: bool(x.axisNoOverlap, DEFAULT_APPEARANCE.axisNoOverlap),
    axisFont: int(x.axisFont, AXIS_FONT_MIN, AXIS_FONT_MAX, DEFAULT_APPEARANCE.axisFont),
    marginTop: int(x.marginTop, 0, 40, DEFAULT_APPEARANCE.marginTop),
    marginBottom: int(x.marginBottom, 0, 40, DEFAULT_APPEARANCE.marginBottom),
    marginRight: int(x.marginRight, 0, 50, DEFAULT_APPEARANCE.marginRight),
    ...calendarOf(x),
    calScope: x.calScope === 'usd' || x.calScope === 'all' ? x.calScope : 'auto'
  }
}

// The profile keeps the whole object as soon as one option differs from the defaults, so an option nobody touched is
// saved with the default of that day. A copy without the mark dates from before the legend defaults changed (inputs
// shown, backdrop at 85 %): those two values are then the old defaults, not a choice, and take the new ones.
const SAVED_VERSION = 2
const OLD_DEFAULTS: Partial<Appearance> = { lgInputs: true, lgOpacity: 85 }
export function loadAppearance(raw: unknown): Appearance {
  const x = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  if (x.v === SAVED_VERSION) return sanitizeAppearance(x)
  return sanitizeAppearance(
    Object.fromEntries(
      Object.entries(x).filter(([k, v]) => OLD_DEFAULTS[k as keyof Appearance] !== v)
    )
  )
}

// Right margin as a share of the bars shown: m % of the width is empty when gap / (1 + gap) = m / 100
export const rightGap = (marginRight: number): number =>
  Math.min(marginRight, 95) / (100 - Math.min(marginRight, 95))

// Half-transparent version of a colour, for the volume bars
const fade = (hex: string, alpha: number): string => {
  const h = hex.replace('#', '')
  const full =
    h.length === 3
      ? h
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : h.slice(0, 6)
  const n = parseInt(full, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

// The colours live in one shared object because the series builders read them while they draw
function pushColors(a: Appearance): void {
  MARKET_COLORS.up = a.upColor
  MARKET_COLORS.down = a.downColor
  MARKET_COLORS.volumeUp = fade(a.volUpColor || a.upColor, 0.4)
  MARKET_COLORS.volumeDown = fade(a.volDownColor || a.downColor, 0.4)
  CANDLE_LOOK.borderUp = a.candleBorders ? a.borderUpColor : ''
  CANDLE_LOOK.borderDown = a.candleBorders ? a.borderDownColor : ''
  CANDLE_LOOK.hollow = a.hollow
  CANDLE_LOOK.hollowDown = a.hollowDown
  CANDLE_LOOK.byPrevClose = a.byPrevClose
  CANDLE_LOOK.wicks = a.wicks
  CANDLE_LOOK.wickUp = a.wickUpColor
  CANDLE_LOOK.wickDown = a.wickDownColor
  VIEW_LOOK.rightGap = rightGap(a.marginRight)
}

export function setAppearance(next: Appearance): void {
  current = next
  pushColors(next)
  listeners.forEach((l) => l())
}

export function getAppearance(): Appearance {
  return current
}

// Changes one setting and saves it in the profile (settings window, right-click menu on the axis)
export function applyAppearance(patch: Partial<Appearance>): void {
  const next = sanitizeAppearance({ ...current, ...patch })
  setAppearance(next)
  const isDefault = (Object.keys(next) as (keyof Appearance)[]).every(
    (k) => next[k] === DEFAULT_APPEARANCE[k]
  )
  void window.api.prefs.set({
    key: 'appearance',
    value: isDefault ? undefined : { ...next, v: SAVED_VERSION }
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, getAppearance)
}
