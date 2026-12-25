// Calendar data: asked of the sources a few symbols at a time, for the panel and for the launch build
import type { EarningsEvent, EarningsResponse } from '../../../shared/calendar'
import type { WatchlistsState } from '../../../shared/watchlists'
import { EDITION } from '../../../shared/edition'
import { isOnline } from './online'
import { itemsOf, sanitize } from './watchlistState'

type Progress = { n: number; total: number; source: string }

export const CALENDAR_MONTHS = 3 // months ahead asked of the economic calendar when it opens
export const CALENDAR_REFRESH_MS = 60_000 // the values released since; the main process limits the downloads
export const MAX_EARNINGS_SYMBOLS = 60
const CHUNK = 6 // one request per symbol, spaced out by the main process: a part of the list every ~2 s

const chunks = <T>(list: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, (i + 1) * size)
  )

// The stocks of the watchlists: the ones earnings dates are looked up for
export const earningsSymbolsOf = (watchlists: WatchlistsState): string[] => [
  ...new Set(
    watchlists.lists.flatMap((l) =>
      itemsOf(l)
        .filter((it) => EDITION.companySources.includes(it.providerId))
        .map((it) => it.symbol)
    )
  )
]

// Earnings dates of `symbols`, `onPart` receiving each group as soon as it is known. Stops at the first refusal of the
// source; the answer is then that error.
export async function loadEarningsDates(
  symbols: string[],
  onPart: (asked: string[], events: EarningsEvent[]) => void,
  stopped: () => boolean = () => false
): Promise<EarningsResponse> {
  let errors = 0
  for (const part of chunks(symbols.slice(0, MAX_EARNINGS_SYMBOLS), CHUNK)) {
    if (stopped()) break
    const res = await window.api.calendar.earnings(part)
    if (!res.ok) return res
    errors += res.errors
    onPart(part, res.events)
    if (errors >= 3) break // the source refuses: the dates known before stay
  }
  return { ok: true, events: [], errors }
}

// Launch build and background refresh of the Calendar panel: the economic calendar, then the earnings dates of the
// watchlists. The main process keeps them on disk, so the panel opens full.
export async function prefetchCalendar(
  opts: { onProgress?: (p: Progress) => void; stopped?: () => boolean } = {}
): Promise<void> {
  const stopped = (): boolean => opts.stopped?.() === true || !isOnline()
  if (stopped()) return
  const prefs = await window.api.prefs.get()
  const symbols = earningsSymbolsOf(sanitize(prefs.ok ? prefs.prefs.watchlists : undefined)).slice(
    0,
    MAX_EARNINGS_SYMBOLS
  )
  const total = symbols.length + 1
  opts.onProgress?.({ n: 0, total, source: '' })
  await window.api.calendar.economic(CALENDAR_MONTHS).catch(() => undefined)
  let n = 1
  opts.onProgress?.({ n, total, source: symbols[0] ?? '' })
  await loadEarningsDates(
    symbols,
    (part) => {
      n += part.length
      opts.onProgress?.({ n, total, source: symbols[n - 1] ?? '' })
    },
    stopped
  ).catch(() => undefined)
}
