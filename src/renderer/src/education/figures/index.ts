import type { ComponentType } from 'react'
import * as candles from './candles'
import * as elliott from './elliott'
import * as execution from './execution'
import * as indicators from './indicators'
import * as macro from './macro'
import * as market from './market'
import * as mechanics from './mechanics'
import * as options from './options'
import * as oscillators from './oscillators'
import * as overlays from './overlays'
import * as priceAction from './priceAction'
import * as psychology from './psychology'
import * as risk from './risk'
import * as strategy from './strategy'

// Every drawing of the panel, by the name of its component. The content (content/*.ts) refers to them by this name.
const ALL = {
  ...market,
  ...elliott,
  ...mechanics,
  ...priceAction,
  ...candles,
  ...indicators,
  ...overlays,
  ...oscillators,
  ...strategy,
  ...risk,
  ...execution,
  ...psychology,
  ...macro,
  ...options
}

export type FigureId = keyof typeof ALL
export const FIGURES: Record<FigureId, ComponentType> = ALL
