// Stock heatmap of the Market overview: one quote per stock, its market value in USD (to compare companies listed in
// different currencies) and its move of the day.

export interface HeatmapQuote {
  symbol: string
  price: number | null
  changePct: number | null // move of the day, percent
  capUsd: number | null // market value converted to USD
  traded?: true // no market value known: capUsd is what is traded in a day (public edition, foreign companies)
  currency: string | null
}

export type HeatmapResponse =
  { ok: true; quotes: Record<string, HeatmapQuote> } | { ok: false; error: string }
