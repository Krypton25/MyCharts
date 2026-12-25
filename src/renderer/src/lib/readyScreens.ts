import type { TextKey } from '../i18n'
import type { ScreenerFilter } from '../../../shared/screener'

// Scans that come with the screener: run in one click on the market shown, in a tab of their own that is not saved.
// They are never written among the user's screens: a copy is, when asked for. Each filter names its timeframe, so
// they mean the same thing whatever the timeframe of the scan.
export interface ReadyScreen {
  id: string // starts with READY_PREFIX: never the id of a saved screen
  name: TextKey
  about: TextKey
  filters: ScreenerFilter[]
}
const READY_PREFIX = 'ready:'
export const isReadyId = (id: string): boolean => id.startsWith(READY_PREFIX)

export const READY_SCREENS: ReadyScreen[] = [
  {
    id: `${READY_PREFIX}oversold-uptrend`,
    name: 'scrReadyOversold',
    about: 'scrReadyOversoldAbout',
    filters: [
      { kind: 'measure', measure: 'pctFromSma', length: 200, op: '>', value: 0, timeframe: '1d' },
      { kind: 'measure', measure: 'rsi', length: 14, op: '<', value: 35, timeframe: '1d' }
    ]
  },
  {
    id: `${READY_PREFIX}dip-4h`,
    name: 'scrReadyDip',
    about: 'scrReadyDipAbout',
    filters: [
      { kind: 'measure', measure: 'pctFromEma', length: 50, op: '>', value: 0, timeframe: '1d' },
      { kind: 'measure', measure: 'rsi', length: 14, op: '<', value: 35, timeframe: '4h' }
    ]
  },
  {
    id: `${READY_PREFIX}volume-breakout`,
    name: 'scrReadyBreakout',
    about: 'scrReadyBreakoutAbout',
    filters: [
      { kind: 'quote', field: 'changePct', op: '>', value: 2 },
      { kind: 'measure', measure: 'volRatio', length: 30, op: '>', value: 200, timeframe: '1d' },
      // the close in the top tenth of its 20-day range
      { kind: 'measure', measure: 'stoch', length: 20, op: '>', value: 90, timeframe: '1d' }
    ]
  },
  {
    id: `${READY_PREFIX}bull-divergence`,
    name: 'scrReadyDivergence',
    about: 'scrReadyDivergenceAbout',
    filters: [
      { kind: 'divergence', measure: 'rsi', length: 14, dir: 'bull', lookback: 25, timeframe: '1d' }
    ]
  },
  {
    id: `${READY_PREFIX}high-52w`,
    name: 'scrReadyHigh',
    about: 'scrReadyHighAbout',
    // the close in the top 5 % of its 52-week range
    filters: [
      { kind: 'measure', measure: 'stoch', length: 52, op: '>', value: 95, timeframe: '1w' }
    ]
  },
  {
    id: `${READY_PREFIX}aligned`,
    name: 'scrReadyAligned',
    about: 'scrReadyAlignedAbout',
    filters: [
      { kind: 'measure', measure: 'pctFromEma', length: 21, op: '>', value: 0, timeframe: '1d' },
      { kind: 'measure', measure: 'pctFromEma', length: 21, op: '>', value: 0, timeframe: '1w' },
      { kind: 'measure', measure: 'pctFromEma', length: 21, op: '>', value: 0, timeframe: '4h' }
    ]
  },
  {
    id: `${READY_PREFIX}trend-score`,
    name: 'scrReadyScore',
    about: 'scrReadyScoreAbout',
    filters: [
      // read first, it spares the other timeframes of the symbols below their average
      { kind: 'measure', measure: 'pctFromEma', length: 21, op: '>', value: 0, timeframe: '1d' },
      { kind: 'trend', op: '>', value: 50 }
    ]
  },
  {
    id: `${READY_PREFIX}macd-turn`,
    name: 'scrReadyMacd',
    about: 'scrReadyMacdAbout',
    filters: [
      { kind: 'measure', measure: 'pctFromSma', length: 200, op: '>', value: 0, timeframe: '1d' },
      { kind: 'measure', measure: 'macdHist', length: 12, op: 'crossUp', value: 0, timeframe: '1d' }
    ]
  }
]
