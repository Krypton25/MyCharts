import type { Candle } from './types'
import { median } from './stats'
import { zoneOffset } from './zones'

// What the price did after the past earnings releases of a US company: from the last close before the release to the
// close of the first session that could react to it.

export interface EarningsRelease {
  accepted: number // seconds, when the SEC received the release
  day: string // YYYY-MM-DD, day of the event as the company gives it
}

export type EarningsReleasesResponse =
  { ok: true; releases: EarningsRelease[] } | { ok: false; error: string }

export interface EarningsMove {
  day: number // seconds, midnight UTC of the session that reacted
  pct: number // 0.05 = +5 %
}

export interface MoveStats {
  median: number // size of the move, whatever its side
  largest: number
  beyond: number // how many went past one of the two limits
}

const DAY = 86_400
const OPEN = 9.5 * 3600
const CLOSE = 16 * 3600
const MAX_GAP_DAYS = 7 // more than that between two sessions: candles are missing

// `candles`: daily ones, dated midnight UTC of their session as the app stores them (not the New York open).
// One move per release, oldest first. Left out: a release filed so late that the session that reacted is unsure, and
// a session that is not over.
export function earningsMoves(
  releases: readonly EarningsRelease[],
  candles: readonly Candle[],
  now: number
): EarningsMove[] {
  const offset = zoneOffset('America/New_York', 0)
  const local = (t: number): { day: number; clock: number } => {
    const s = t + offset(t)
    return { day: Math.floor(s / DAY), clock: ((s % DAY) + DAY) % DAY }
  }
  const bars = candles
    .filter((c) => c.close > 0)
    .map((c) => ({ close: c.close, day: Math.floor(c.time / DAY) }))
  const today = local(now)
  const over = (day: number): boolean =>
    day < today.day || (day === today.day && today.clock >= CLOSE)

  const reaction = ({ accepted, day }: EarningsRelease): number => {
    const filed = local(accepted)
    const event = Date.parse(day) / 1000 / DAY
    if (filed.day === event)
      return bars.findIndex((b) => (filed.clock >= CLOSE ? b.day > event : b.day >= event))
    // filed on a later day: sure only when that was before the first session after the event opened
    const i = bars.findIndex((b) => b.day > event)
    const inTime =
      i >= 0 &&
      filed.day > event &&
      (filed.day < bars[i].day || (filed.day === bars[i].day && filed.clock < OPEN))
    return inTime ? i : -1
  }

  const sessions = [...new Set(releases.map(reaction))].filter(
    (i) => i > 0 && over(bars[i].day) && bars[i].day - bars[i - 1].day <= MAX_GAP_DAYS
  )
  return sessions
    .sort((a, b) => a - b)
    .map((i) => ({ day: bars[i].day * DAY, pct: bars[i].close / bars[i - 1].close - 1 }))
}

export function moveStats(
  moves: readonly EarningsMove[],
  down: number,
  up: number
): MoveStats | null {
  if (moves.length === 0) return null
  const sizes = moves.map((m) => Math.abs(m.pct))
  return {
    median: median(sizes),
    largest: Math.max(...sizes),
    beyond: moves.filter((m) => m.pct <= down || m.pct >= up).length
  }
}
