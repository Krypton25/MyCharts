import { HALVINGS } from '../../../shared/onchain'

// One colour per four-year cycle, named after the halving that opens it
const CYCLE_COLORS = ['#7a7f93', '#6b8cff', '#f0b90b', '#26a69a', 'var(--accent)']
export interface BtcCycle {
  from: number
  to: number
  year: number
  color: string
  current: boolean
}
export const CYCLES: BtcCycle[] = HALVINGS.slice(0, -1).map((from, i) => ({
  from,
  to: HALVINGS[i + 1],
  year: new Date(from * 1000).getUTCFullYear(),
  color: CYCLE_COLORS[i] ?? 'var(--accent)',
  current: i === HALVINGS.length - 2
}))

export const CYCLE_DAYS = 1460

// The points of one cycle, as [day since its halving, value]
export const cyclePoints = (
  points: { t: number; v: number }[],
  c: BtcCycle
): { d: number; v: number }[] =>
  points
    .filter((p) => p.t >= c.from && p.t < c.to)
    .map((p) => ({ d: (p.t - c.from) / 86400, v: p.v }))
