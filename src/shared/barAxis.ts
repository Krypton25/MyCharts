// The time axis of a chart: bars are equally spaced on it, whatever the gaps in time (nights, weekends)

type Bars = ArrayLike<{ time: number }>

// Index of the last candle whose time is <= t (-1 when t is before the first one)
export function indexAtOrBefore(bars: Bars, t: number): number {
  let lo = 0
  let hi = bars.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (bars[mid].time <= t) lo = mid + 1
    else hi = mid
  }
  return lo - 1
}

// Beyond the bars there is no time to read: the pace of the bars is repeated, so nights, weekends and sessions count.
// With the last gap alone, a point drawn in the future moved every Monday and every morning.
const WEEK_SEC = 7 * 86_400
const WEEKS = 8 // looked at
const WEEK_BARS = 5 // at least: one week of bars is a pace of its own
const SLOW_BARS = 12 // longer bars: this many are repeated, or four weeks of them
const DST_SEC = 3_700 // a week with a clock change ends one hour off

interface Pace {
  a: number // the bars repeated, from a to b
  b: number
  span: number // their duration
  from: number // the bar they are repeated from: the last one, or the first one towards the past
}

// The fullest of the weeks nearest to that end, so that a holiday of last week is not expected again every week: a point
// placed after one fell on a Saturday, then moved by a day or more the next morning.
function pace(bars: Bars, right: boolean): Pace {
  const end = bars.length - 1
  const from = right ? end : 0
  const way = right ? -1 : 1
  const cut = (weeks: number): number => {
    const time = bars[from].time + way * weeks * WEEK_SEC
    const i = Math.max(0, indexAtOrBefore(bars, time + DST_SEC))
    return Math.abs(bars[i].time - time) <= DST_SEC ? i : -1
  }
  const cuts = Array.from({ length: WEEKS + 1 }, (_, weeks) => cut(weeks))
  const best = cuts.slice(1).reduce(
    (top, i, k) => {
      const [a, b] = right ? [i, cuts[k]] : [cuts[k], i]
      return a >= 0 && b - a > top.b - top.a ? { a, b } : top
    },
    { a: 0, b: 0 }
  )
  const slow = (): { a: number; b: number } => {
    const month = Math.max(0, indexAtOrBefore(bars, bars[from].time + way * 4 * WEEK_SEC))
    return right
      ? { a: Math.max(0, Math.min(month, end - SLOW_BARS)), b: end }
      : { a: 0, b: Math.min(end, Math.max(month, SLOW_BARS)) }
  }
  const { a, b } = best.b - best.a >= WEEK_BARS ? best : slow()
  return { a, b, span: bars[b].time - bars[a].time || 1, from }
}

// Position of a time among the bars, between two of them when it falls there. null: no bars.
export function timeToLogical(bars: Bars, time: number): number | null {
  const n = bars.length
  if (n < 2) return n === 0 ? null : 0
  if (time < bars[0].time || time > bars[n - 1].time) {
    const { a, b, span, from } = pace(bars, time > bars[0].time)
    const past = time - bars[from].time
    const turns = Math.floor(past / span)
    return from + turns * (b - a) + between(bars, bars[a].time + past - turns * span) - a
  }
  return between(bars, time)
}
function between(bars: Bars, time: number): number {
  const i = Math.min(bars.length - 2, Math.max(0, indexAtOrBefore(bars, time)))
  return i + (time - bars[i].time) / (bars[i + 1].time - bars[i].time || 1)
}

// The other way round. null: fewer than two bars.
export function logicalToTime(bars: Bars, logical: number): number | null {
  const n = bars.length
  if (n < 2) return null
  if (logical >= 0 && logical <= n - 1) return at(bars, logical)
  const { a, b, span, from } = pace(bars, logical > 0)
  const turns = Math.floor((logical - from) / (b - a))
  return (
    bars[from].time + turns * span + at(bars, a + logical - from - turns * (b - a)) - bars[a].time
  )
}
function at(bars: Bars, logical: number): number {
  const i = Math.min(bars.length - 2, Math.floor(logical))
  return bars[i].time + (logical - i) * (bars[i + 1].time - bars[i].time)
}
