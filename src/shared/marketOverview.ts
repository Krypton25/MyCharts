import { EDITION, kept } from './edition'
import { ALL_TABS } from './overviewTabs'

// Market overview (left pane): tabs of tiles, each one an instrument with its last day and last 30 days.
// The tiles of each edition: overviewTabs.ts. `about` is the one-line tooltip of the tile.

export interface OverviewTile {
  symbol: string
  providerId?: string // default 'equities'
  name: string
  about: string
}

// (the rates of each region are in the Macro analysis panel since v3.79)
export type OverviewTabId =
  'us' | 'canada' | 'europe' | 'asia' | 'crypto' | 'commodities' | 'currencies'

export interface OverviewTab {
  id: OverviewTabId
  label: string
  tiles: OverviewTile[]
}

export const OVERVIEW_TABS = ALL_TABS.filter((x) => kept(EDITION.overviewTabs, x.id))
