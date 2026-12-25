import type {
  IndicatorBox,
  IndicatorLabel,
  IndicatorLine,
  IndicatorPolygon,
  IndicatorTable
} from '../../../shared/indicators'
import { withAlpha } from './drawingPaint'

// What the app's own drawings (autoDrawRun.ts, autoChartRun.ts) are made of: the lines, labels, boxes and tables a
// Pine script would draw, and the small helpers that build them.

export interface Drawn {
  lines: IndicatorLine[]
  labels: IndicatorLabel[]
  boxes: IndicatorBox[]
  polygons?: IndicatorPolygon[]
  tables?: IndicatorTable[]
}

// #rrggbb(aa) with an opacity on top of its own (the slider of the colour picker scales the result)
export const alpha = withAlpha

export const ratioFmt = (r: number): string => String(Math.round(r * 1000) / 1000)

export const line = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  style: IndicatorLine['style'] = 'solid',
  width = 1,
  extend: IndicatorLine['extend'] = 'none'
): IndicatorLine => ({ x1, y1, x2, y2, extend, color, style, width })

export const text = (
  x: number,
  y: number,
  t: string,
  color: string,
  style = 'none',
  size = 'small'
): IndicatorLabel => ({
  x,
  y,
  text: t,
  yloc: 'price',
  style,
  color: style === 'none' ? null : color,
  textColor: style === 'none' ? color : '#ffffff',
  size
})
