// A panel asks the charts that show a symbol to center a date (the worst moment of a backtest). When no chart shows
// that symbol yet, the request waits for the first one that does: the caller opens the symbol.

export interface ChartFocus {
  providerId: string
  symbol: string
  time: number // seconds
}

const PENDING_MS = 15_000 // a request nobody took is dropped

const takers = new Set<{ key: string; take: (f: ChartFocus) => void }>()
let pending: { focus: ChartFocus; until: number } | null = null

const keyOf = (providerId: string, symbol: string): string =>
  `${providerId}|${symbol.trim().toUpperCase()}`

// True when at least one chart moves; otherwise open the symbol, the request is kept for it
export function focusChart(focus: ChartFocus): boolean {
  const key = keyOf(focus.providerId, focus.symbol)
  const matching = [...takers].filter((x) => x.key === key)
  pending = matching.length > 0 ? null : { focus, until: Date.now() + PENDING_MS }
  matching.forEach((x) => x.take(focus))
  return matching.length > 0
}

export function onChartFocus(
  providerId: string,
  symbol: string,
  take: (f: ChartFocus) => void
): () => void {
  const entry = { key: keyOf(providerId, symbol), take }
  takers.add(entry)
  if (pending && keyOf(pending.focus.providerId, pending.focus.symbol) === entry.key) {
    const { focus, until } = pending
    pending = null
    if (Date.now() < until) take(focus)
  }
  return () => {
    takers.delete(entry)
  }
}
