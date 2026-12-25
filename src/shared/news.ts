import { EDITION, kept } from './edition'

// Market news (Market overview > News): headlines with their first lines, read from free RSS feeds of news sites
// (no key, no account). Grouped by region like the Markets tab; "all" merges every feed.

export type NewsRegion =
  'all' | 'us' | 'canada' | 'europe' | 'asia' | 'crypto' | 'commodities' | 'currencies'

const ALL_REGIONS: { id: NewsRegion; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'us', label: 'US' },
  { id: 'canada', label: 'Canada' },
  { id: 'europe', label: 'Europe' },
  { id: 'asia', label: 'Asia' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'commodities', label: 'Commodities' },
  { id: 'currencies', label: 'Currencies' }
]
export const NEWS_REGIONS = ALL_REGIONS.filter((r) => kept(EDITION.newsRegions, r.id))

export interface MarketNewsItem {
  title: string
  url: string
  summary?: string // the first lines of the article (the feed's description, without markup)
  publisher: string
  time?: number // seconds
  region: Exclude<NewsRegion, 'all'>
}

export type MarketNewsResponse =
  | { ok: true; items: MarketNewsItem[]; failed: string[] } // failed: publishers that did not answer
  | { ok: false; error: string }

export const isNewsRegion = (v: unknown): v is NewsRegion => NEWS_REGIONS.some((r) => r.id === v)
