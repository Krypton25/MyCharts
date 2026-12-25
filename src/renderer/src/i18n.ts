// UI texts (English), one file per area under i18n/. A new key goes in the file of its area. Keys must stay unique
// across the files: a key repeated in a later file would silently win (checked by tools/check-i18n.mjs).
import { bitcoin } from './i18n/bitcoin'
import { macro } from './i18n/macro'
import { watchlist } from './i18n/watchlist'
import { trading } from './i18n/trading'
import { settings } from './i18n/settings'
import { chart } from './i18n/chart'
import { mtf } from './i18n/mtf'
import { agent } from './i18n/agent'
import { patterns } from './i18n/patterns'
import { options } from './i18n/options'
import { cycles } from './i18n/cycles'
import { education } from './i18n/education'
import { seasonality } from './i18n/seasonality'
import { appearance } from './i18n/appearance'
import { tabs } from './i18n/tabs'
import { journal } from './i18n/journal'
import { planCheck } from './i18n/planCheck'
import { sources } from './i18n/sources'
import { keys } from './i18n/keys'
import { keysFor } from './lib/platform'

const en = {
  ...bitcoin,
  ...macro,
  ...watchlist,
  ...trading,
  ...settings,
  ...chart,
  ...mtf,
  ...agent,
  ...patterns,
  ...options,
  ...cycles,
  ...education,
  ...seasonality,
  ...appearance,
  ...tabs,
  ...journal,
  ...planCheck,
  ...sources,
  ...keys
}

export type TextKey = keyof typeof en

// texts naming a shortcut read Cmd / Option on macOS
const shown: Partial<Record<TextKey, string>> = {}
export function t(key: TextKey): string {
  return (shown[key] ??= keysFor(en[key]))
}
