import type { EduTab } from '../types'
import { execution } from './execution'
import { indicators } from './indicators'
import { macro } from './macro'
import { market } from './market'
import { options } from './options'
import { priceAction } from './priceAction'
import { psychology } from './psychology'
import { risk } from './risk'
import { strategy } from './strategy'

// The tabs in their order on screen, the main ones (in bold) first
export const TABS: readonly EduTab[] = [
  market,
  priceAction,
  risk,
  execution,
  indicators,
  strategy,
  options,
  psychology,
  macro
]
