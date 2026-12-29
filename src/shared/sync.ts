// Sync between the desktop window and the web clients (docs/sync.md). The main process is the only source of truth for
// the profile's preferences; every write gets a revision and is pushed to every client.

// A preference changed (pushed to every client). `client` = the id of the api that wrote it; none = the main process
export interface PrefChange {
  key: string
  value: unknown
  rev: number
  client?: string
}

// Events the server forwards to the web clients (Server-Sent Events on /api/events)
export const WEB_EVENTS = [
  'hello', // { epoch }: first message of a stream
  'prefs:changed',
  'prefs:reset', // profile switched on the desktop
  'alerts:fired',
  'caps:updated',
  'cache:cleared', // candles of a ticker deleted: the charts showing it load them again
  'screener:progress', // only to the client whose scan it is
  'strategy:optProgress', // only to the client whose optimization it is
  'patterns:progress' // only to the client whose harmonics backtest it is
] as const

// Preferences that belong to one screen (its view), not to the profile: a browser keeps its own copy in localStorage,
// starting from the profile's value until it changes one (docs/sync.md, « What is shared »)
const DEVICE_EXACT = new Set([
  'workspace',
  'tabBarHeight',
  'tabBars', // goes with `workspace`: it says which bar those tabs belong to
  'layout',
  'providerId',
  'lastSymbols',
  'timeframe',
  'chartType',
  'scaleMode',
  'logScale',
  'invertScale',
  'theme',
  'uiScale',
  'activePanel',
  'paneWidth',
  'watchlistTab',
  'marketOverview',
  'watchlistColWidths',
  'watchlistTouchReorder', // padlock of the rows, touch screens only
  'alertVolume', // with `alertDevice`: a phone rings, vibrates or stays quiet by itself
  'alertDevice',
  'legendCollapsed',
  'legendValuesAll',
  'moWidth',
  'moHeatmapOpen'
])
const DEVICE_PER_CELL = ['indicatorsActive', 'volumeSettings', 'compare', 'capMode'] // the first chart, then ":<cell>"
const DEVICE_PREFIXES = ['ocDetail.', 'wlDetails', 'drawFavBar']

export function isDeviceKey(key: string): boolean {
  return (
    DEVICE_EXACT.has(key) ||
    DEVICE_PER_CELL.some((p) => key === p || key.startsWith(p + ':')) ||
    DEVICE_PREFIXES.some((p) => key.startsWith(p))
  )
}
