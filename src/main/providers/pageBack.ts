import type { Candle } from '../../shared/types'
import type { CandleBatch } from './types'

export interface PageRange {
  end?: number // bars that open at or before this time (seconds); absent: the latest ones
  start?: number // sources asked by window: bars that open from this time on
  limit: number
}

interface PageBack {
  page: (range: PageRange) => Promise<Candle[]> // oldest first
  sizeOf: (latest: boolean) => number // candles of a page
  max: number // stops once it has that many
  before?: number // only candles older than this time
  since?: number // stops once this time is reached
  windowSec?: number // sources asked by time window: length of a full page
}

const EMPTY_WINDOWS = 4 // in a row: the history starts there

// Pages a history backwards from `before` (or now) until `max` candles, `since`, or the start of the history (a page
// shorter than asked; for a source asked by window, several empty ones: a quiet night without a trade is not the start)
export async function pageBack(o: PageBack): Promise<CandleBatch> {
  const { max, since = -Infinity, windowSec } = o
  let all: Candle[] = []
  let end = o.before === undefined ? undefined : o.before - 1
  let empty = 0
  while (all.length < max && !(all.length > 0 && all[0].time <= since)) {
    const size = o.sizeOf(end === undefined)
    const limit = windowSec === undefined ? Math.min(size, max - all.length) : size
    const start =
      windowSec === undefined
        ? undefined
        : Math.max(0, (end ?? Math.floor(Date.now() / 1000)) - windowSec)
    let got: Candle[]
    try {
      got = await o.page({ end, start, limit })
    } catch (e) {
      // the pages already here are worth showing; the rest is asked again when the chart scrolls back
      if (all.length === 0 || o.since !== undefined) throw e
      return { candles: all, hasMore: true }
    }
    const page = all.length === 0 ? got : got.filter((c) => c.time < all[0].time)
    if (page.length > 0) {
      all = [...page, ...all]
      end = page[0].time - 1
      empty = 0
      if (start === undefined && got.length < limit) return { candles: all, hasMore: false }
    } else if (start && start > since && ++empty < EMPTY_WINDOWS) {
      end = start - 1
    } else return { candles: all, hasMore: false }
  }
  return { candles: all, hasMore: true }
}
