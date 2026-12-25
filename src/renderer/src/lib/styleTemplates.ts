import { t, type TextKey } from '../i18n'
import { sanitizeAppearance, type Appearance, type GridStyle } from './appearance'
import {
  AXIS_ITEMS,
  CAL_IMPACTS,
  CAL_SCOPES,
  EVENT_ITEMS,
  GRID_LINES,
  GRID_STYLES,
  LEGEND_ITEMS,
  SCALES,
  SEPARATORS,
  STATUS_ITEMS,
  THEMES,
  type CheckItem
} from './appearanceItems'
import type { ThemeName } from './chartTheme'
import { isPriceScaleKind, type PriceScaleKind } from './priceScale'
import { sanitizeScale, type UiScale } from './uiScale'
import { asRecord } from '../../../shared/values'

// Style templates: everything Settings > Appearance offers, saved under a name. The Appearance object is kept whole
// and read through its own sanitizer, so an option added there is saved and restored with nothing to change here.
export interface StyleLook {
  theme: ThemeName
  scale: UiScale // interface size
  scaleMode: PriceScaleKind
  invert: boolean
  appearance: Appearance
}

export interface StyleTemplate {
  id: string
  name: string
  look: StyleLook
}

const MAX_TEMPLATES = 30

export function sanitizeLook(raw: unknown): StyleLook {
  const x = asRecord(raw)
  return {
    theme: THEMES.find((o) => o.value === x.theme)?.value ?? 'dark',
    scale: sanitizeScale(x.scale),
    scaleMode: isPriceScaleKind(x.scaleMode) ? x.scaleMode : 'log',
    invert: x.invert === true,
    appearance: sanitizeAppearance(x.appearance)
  }
}

export const sanitizeStyleTemplates = (raw: unknown): StyleTemplate[] =>
  (Array.isArray(raw) ? raw : [])
    .map(asRecord)
    .flatMap((x) =>
      typeof x.id === 'string' && typeof x.name === 'string' && x.name.trim()
        ? [{ id: x.id, name: x.name.slice(0, 40), look: sanitizeLook(x.look) }]
        : []
    )
    .slice(0, MAX_TEMPLATES)

// Both go through the sanitizer, which writes the options in one fixed order: the texts can be compared
export const sameLook = (a: StyleLook, b: StyleLook): boolean =>
  JSON.stringify(sanitizeLook(a)) === JSON.stringify(sanitizeLook(b))

const labelOf = <T>(list: { value: T; label: TextKey }[], value: T): string => {
  const found = list.find((o) => o.value === value)
  return found ? t(found.label) : ''
}
const ticked = (items: CheckItem[], a: Appearance): string[] =>
  items.filter((i) => a[i.key]).map((i) => t(i.label))
const list = (parts: string[]): string => (parts.length > 0 ? parts.join(', ') : t('stlNone'))

// Style and width of a line, in words
const lineText = (style: GridStyle, width: number): string =>
  `${labelOf(GRID_STYLES, style)}, ${width} px`

export interface StyleRow {
  label: string
  value: string
  colors?: string[] // swatches drawn before the text
}

// What a template holds, in words (card shown when the mouse is over its preview)
export function styleRows({
  theme,
  scale,
  scaleMode,
  invert,
  appearance: a
}: StyleLook): StyleRow[] {
  const legend = LEGEND_ITEMS.filter((i) => i.key !== 'lgBackground')
  return [
    { label: t('settingsTheme'), value: labelOf(THEMES, theme) },
    {
      label: t('scaleTitle'),
      value: [
        `${t('scaleBars')} ${scale.bars}%`,
        `${t('scalePanels')} ${scale.panels}%`,
        `${t('scaleLegend')} ${scale.legend}%`
      ].join(', ')
    },
    {
      label: t('stlCandles'),
      value: [
        ...(a.hollow ? [t('apHollow')] : []),
        ...(a.hollowDown ? [t('apHollowDown')] : []),
        ...(a.hollow || a.hollowDown ? [] : [t('stlFilled')]),
        ...(a.byPrevClose ? [t('stlFromPrevClose')] : [])
      ].join(', '),
      colors: [a.upColor, a.downColor]
    },
    {
      label: t('apWicks'),
      value: !a.wicks ? t('stlNone') : a.wickUpColor || a.wickDownColor ? '' : t('apWickBody'),
      colors:
        a.wicks && (a.wickUpColor || a.wickDownColor)
          ? [a.wickUpColor || a.upColor, a.wickDownColor || a.downColor]
          : undefined
    },
    {
      label: t('apVolume'),
      value: a.volUpColor || a.volDownColor ? '' : t('apCandleColors'),
      colors:
        a.volUpColor || a.volDownColor
          ? [a.volUpColor || a.upColor, a.volDownColor || a.downColor]
          : undefined
    },
    a.candleBorders
      ? { label: t('apBorders'), value: '', colors: [a.borderUpColor, a.borderDownColor] }
      : { label: t('apBorders'), value: t('stlNone') },
    a.grid
      ? {
          label: t('apGrid'),
          value: `${labelOf(GRID_STYLES, a.gridStyle)}, ${labelOf(GRID_LINES, a.gridLines).toLowerCase()}`,
          colors: a.gridColor ? [a.gridColor] : undefined
        }
      : { label: t('apGrid'), value: t('stlNone') },
    {
      label: t('apCrosshair'),
      value: lineText(a.crossStyle, a.crossWidth),
      colors: a.crossColor ? [a.crossColor] : undefined
    },
    {
      label: t('apCrossLabels'),
      value: a.crossLabelColor ? '' : t('apLineUsualColor'),
      colors: a.crossLabelColor ? [a.crossLabelColor] : undefined
    },
    { label: t('stlDaySeparators'), value: a.daySeparators ? t('stlShown') : t('stlNone') },
    { label: t('stlWatermark'), value: a.watermark ? t('stlShown') : t('stlNone') },
    { label: t('apSeparator'), value: labelOf(SEPARATORS, a.separator) },
    { label: t('apStatusLine'), value: list(ticked(STATUS_ITEMS, a)) },
    {
      label: t('apLegend'),
      value: list([
        ...ticked(legend, a),
        ...(a.lgBackground ? [`${t('apLgBackground')} ${a.lgOpacity}%`] : [])
      ])
    },
    {
      label: t('apAxisGroup'),
      value: labelOf(SCALES, scaleMode) + (invert ? `, ${t('stlInverted')}` : '')
    },
    {
      label: t('apPriceLine'),
      value: a.priceLine ? lineText(a.priceLineStyle, a.priceLineWidth) : t('stlNone')
    },
    {
      label: t('apPrevClose'),
      value: a.prevClose ? lineText(a.prevCloseStyle, a.prevCloseWidth) : t('stlNone'),
      colors: a.prevClose && a.prevCloseColor ? [a.prevCloseColor] : undefined
    },
    { label: t('stlAxisLabels'), value: list(ticked(AXIS_ITEMS, a)) },
    {
      label: t('apDecimals'),
      value: a.axisDecimals < 0 ? t('apDecimalsAuto') : String(a.axisDecimals)
    },
    { label: t('apAxisFont'), value: `${a.axisFont} px` },
    {
      label: t('apMargins'),
      value: [
        `${t('apMarginTop')} ${a.marginTop}%`,
        `${t('apMarginBottom')} ${a.marginBottom}%`,
        `${t('apMarginRight')} ${a.marginRight}%`
      ].join(', ')
    },
    { label: t('apEventLabels'), value: list(ticked(EVENT_ITEMS, a)) },
    ...(a.calendar
      ? [
          {
            label: t('stlCalendar'),
            value: `${labelOf(CAL_IMPACTS, a.calImpact)}, ${t('apCalScope').toLowerCase()}: ${labelOf(CAL_SCOPES, a.calScope)}`
          }
        ]
      : [])
  ]
}
