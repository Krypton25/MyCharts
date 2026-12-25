import { AUTO_DRAWINGS_KEY, type ActiveIndicator, type AutoDrawingsPref } from './indicators'
import type { PaperState } from './paper'
import { newPortfolio } from './paper'
import { emptyRuleSet, type RuleCondition, type RuleSet } from './ruleStrategy'
import type { FilterOp } from './screener'
import { EXAMPLE_STRATEGY, type SavedStrategy } from './strategy'
import type { WatchlistsState } from './watchlists'
import { EDITION } from './edition'

// What a new user finds at the first start, and in a new profile made with "Start with the example view": a chart
// with a few indicators, a watchlist, and strategies to try in the tester and in paper trading. These are ordinary
// preferences, written once (main/profiles/profileStore.ts): the user changes or deletes them like their own.
// The ids and the setting titles named here are checked against the scripts by tools/check-indicators.mjs.

const { providerId: SOURCE, example: SYMBOL, second: SECOND } = EDITION.start
const YEAR_MS = 365 * 86_400_000
const MAS_ID = 'builtin:ns-mas'
const MAS_NAME = 'NS Multiple Moving Averages'

// The indicators of one chart, under the id of its cell
const indicators = (cell: string): ActiveIndicator[] =>
  ['builtin:ns-ma-cloud', MAS_ID, 'builtin:ns-rsi'].map((scriptId) => ({
    uid: `starter${cell}-${scriptId.replace('builtin:', '')}`,
    scriptId,
    inputs: {},
    visible: true
  }))

// Two tabs of one daily chart each (read by sanitizeWorkspace, lib/layoutState.ts). The first chart of the first tab
// has no id: its settings are saved under the plain keys.
const BTC_CELL = 't1c0'
const tab = (id: string, cell: string, providerId: string, symbol: string): object => ({
  id,
  layout: {
    cols: 1,
    rows: 1,
    active: 0,
    cells: [{ id: cell, providerId, symbol, timeframe: '1d', chartType: 'candles' }]
  }
})
const WORKSPACE = {
  tabs: [
    tab('starter-spy', '', SOURCE, SYMBOL),
    tab('starter-btc', BTC_CELL, SECOND.providerId, SECOND.symbol)
  ],
  active: 0
}

const AUTO_DRAWINGS: AutoDrawingsPref = {
  on: true,
  ids: ['builtin:pat-harmonics', 'builtin:pat-gaps'],
  items: []
}

const tickers = (
  symbols: string[],
  providerId = SOURCE
): { providerId: string; symbol: string }[] => symbols.map((symbol) => ({ providerId, symbol }))

const WATCHLISTS: WatchlistsState = {
  lists: [
    {
      id: 'default',
      name: 'My watchlist',
      items: [
        ...EDITION.start.watchlist.flatMap(({ id, name, symbols, providerId }) => [
          { type: 'section' as const, id, name },
          ...tickers(symbols, providerId)
        ])
      ]
    }
  ],
  activeId: 'default'
}

const longOnly = (enter: RuleCondition, exit: RuleCondition): RuleSet => {
  const empty = emptyRuleSet()
  return {
    ...empty,
    groups: {
      ...empty.groups,
      enterLong: { join: 'and', conditions: [enter] },
      exitLong: { join: 'and', conditions: [exit] }
    }
  }
}

// MA1 (fast) against MA2 (slow): two lines of an included indicator, whose lengths Optimize can change
const smaCross = (op: FilterOp): RuleCondition => ({
  kind: 'script',
  scriptId: MAS_ID,
  name: MAS_NAME,
  op,
  plot: 'MA1',
  vs: 'plot',
  value: 0,
  plot2: 'MA2',
  lookback: 1,
  inputs: { Length: 20, 'Length #2': 50 },
  timeframe: '1d'
})
const priceCross = (event: 'crossUp' | 'crossDown'): RuleCondition => ({
  kind: 'priceVs',
  event,
  ref: 'sma',
  value: 50,
  span: 5,
  lookback: 1,
  scriptId: '',
  name: '',
  plot: '',
  timeframe: '1d'
})

// The tester opens on the first one
const SMA_CROSS: SavedStrategy = {
  id: 'starter-sma-cross',
  name: 'Example: SMA 20 / 50 cross (rules)',
  code: '',
  rules: longOnly(smaCross('crossUp'), smaCross('crossDown'))
}
// Followed in paper trading: several signals a year
const PRICE_CROSS: SavedStrategy = {
  id: 'starter-price-sma',
  name: 'Example: price crosses SMA 50 (rules)',
  code: '',
  rules: longOnly(priceCross('crossUp'), priceCross('crossDown'))
}
const STRATEGIES: SavedStrategy[] = [
  SMA_CROSS,
  PRICE_CROSS,
  { id: 'starter-sma-pine', name: 'Example: SMA 10 / 30 cross (Pine)', code: EXAMPLE_STRATEGY }
]

// A script followed for a year already: the first Refresh brings its trades, instead of an empty list for weeks
const paper = (now: number): PaperState => {
  const example = {
    ...newPortfolio('Example: live script'),
    id: 'starter-example',
    createdAt: now - YEAR_MS
  }
  return {
    portfolios: [
      {
        ...example,
        live: [
          {
            id: 'starter-run',
            strategyId: PRICE_CROSS.id,
            name: PRICE_CROSS.name,
            providerId: SOURCE,
            symbol: SYMBOL,
            timeframe: '1d',
            kind: 'spot',
            sizeUsd: 5000,
            startedAt: now - YEAR_MS,
            lastRefresh: null
          }
        ]
      },
      { ...newPortfolio('My portfolio'), id: 'starter-mine', createdAt: now }
    ],
    active: example.id
  }
}

export const starterPrefs = (now = Date.now()): Record<string, unknown> => ({
  workspace: WORKSPACE,
  lastSymbols: { [SECOND.providerId]: SECOND.symbol, [SOURCE]: SYMBOL },
  indicatorsActive: indicators(''),
  [`indicatorsActive:${BTC_CELL}`]: indicators(BTC_CELL),
  [AUTO_DRAWINGS_KEY]: AUTO_DRAWINGS,
  watchlists: WATCHLISTS,
  activePanel: 'watchlists',
  strategies: STRATEGIES,
  strategyUnfolded: true, // the rules of the first example are on screen
  paper: paper(now)
})
