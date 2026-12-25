// Types shared by main, preload and renderer for watchlists and quotes.

export interface WatchlistItem {
  providerId: string
  symbol: string
}

// A title line that groups the tickers below it, up to the next section (can be collapsed)
export interface WatchlistSection {
  type: 'section'
  id: string
  name: string
  collapsed?: boolean
}

// A list holds tickers and section lines in display order (a ticker has no "type" field)
export type WatchlistEntry = WatchlistItem | WatchlistSection

export function isSection(e: WatchlistEntry): e is WatchlistSection {
  return 'type' in e && e.type === 'section'
}

export interface Watchlist {
  id: string
  name: string
  color?: string // dot shown on the tab
  mark?: string // set on the automatic lists that gather the tickers having this marker symbol
  protect?: boolean // the stored bars of its symbols are kept out of the automatic cleanup (follows the list)
  items: WatchlistEntry[]
}

// Marker symbols a ticker can carry (one per ticker, whatever the list it is shown in)
export const TICKER_MARKS: { id: string; glyph: string; color: string; label: string }[] = [
  { id: 'square', glyph: '■', color: '#2962ff', label: 'Square' },
  { id: 'triangle', glyph: '▲', color: '#26a69a', label: 'Triangle up' },
  { id: 'triangleDown', glyph: '▼', color: '#ef5350', label: 'Triangle down' },
  { id: 'circle', glyph: '●', color: '#ff9800', label: 'Circle' },
  { id: 'diamond', glyph: '◆', color: '#ab47bc', label: 'Diamond' },
  { id: 'star', glyph: '★', color: '#fbc02d', label: 'Star' },
  { id: 'heart', glyph: '♥', color: '#ec407a', label: 'Heart' },
  { id: 'cross', glyph: '✚', color: '#78909c', label: 'Cross' }
]

// Saved in the profile preferences under the key "watchlists"
export interface WatchlistsState {
  lists: Watchlist[]
  activeId: string
  marks?: Record<string, string> // "providerId|symbol" -> marker id
}

export type QuoteResult =
  | {
      ok: true
      providerId: string
      symbol: string
      last: number
      changePct: number | null // vs previous daily close
      volume: number
      volumePct30: number | null // today's volume as % of the average of the previous 30 days
      time: number // time of the last daily candle (seconds, UTC)
      change: number | null // vs previous daily close, in price units
      open: number
      high: number
      low: number
      prevClose: number | null
      name?: string
      exchange?: string
      currency?: string
      delayMin?: number // delay the source announces for this symbol (minutes; absent = unknown)
      marketCap?: number | null // only when the column asks for it, and only where the source publishes it
      fdv?: number | null // fully diluted valuation: price times the total supply (crypto only)
      pct1h?: number | null // crypto only (from the coin table); stocks have no hourly figure in a free quote
      pct7d?: number | null // computed from the daily candles already loaded, for every source
      pct30d?: number | null
      extPct?: number | null // pre-market or after-hours move, in % (Equities)
      extPrice?: number | null // pre-market or after-hours last price (Equities)
      stale?: true // the source did not answer: the last price the cache holds
      extState?: 'pre' | 'post' | 'overnight' | null // which session the figure comes from (overnight: no source yet)
    }
  | { ok: false; providerId: string; symbol: string; error: string }

export interface QuotesRequest {
  items: WatchlistItem[]
  wantMarketCap?: boolean // one extra request for the whole list, only when the column is shown
  wantExtras?: boolean // market cap, FDV, 1h change and the extended session: one batch per source
  maxAgeSec?: number // how old the cached daily candles may be (the refresh rate of the panel)
  batch?: string // name of a batch the renderer may cancel (quotes:cancel), e.g. the launch build
}

export type QuotesResponse = { ok: true; quotes: QuoteResult[] } | { ok: false; error: string }
