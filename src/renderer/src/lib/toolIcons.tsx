import type { ReactNode } from 'react'
import { svg } from './harmonicIcons'

// Toolbar icons drawn as the shape the tool draws: Elliott waves, chart patterns, fib / Gann fans and channels,
// curves, the measure menu. A dot on each pivot; the connecting X waves of the combinations hollow; guides dashed.
type P = [number, number]
const pts = (p: P[]): string => p.map((q) => q.join(',')).join(' ')
const line = (p: P[], w?: number): ReactNode => <polyline points={pts(p)} strokeWidth={w} />
const dots = (p: P[], r = 1.1): ReactNode =>
  p.map(([x, y]) => (
    <circle key={`${x},${y}`} cx={x} cy={y} r={r} fill="currentColor" stroke="none" />
  ))
const hollow = (p: P[]): ReactNode =>
  p.map(([x, y]) => (
    <circle key={`h${x},${y}`} cx={x} cy={y} r="1.6" fill="var(--bg-panel)" strokeWidth="1.1" />
  ))
const dashed = (d: string): ReactNode => <path d={d} strokeDasharray="1.5 1.5" strokeWidth="0.8" />
const fill = (p: P[]): ReactNode => (
  <polygon points={pts(p)} fill="currentColor" fillOpacity="0.22" stroke="none" />
)
// "×2" / "×3" in the empty corner of a combination
const badge = (n: number): ReactNode => (
  <text
    x="19.5"
    y="7"
    textAnchor="end"
    fontSize="7"
    fontWeight="700"
    fill="currentColor"
    stroke="none"
  >
    ×{n}
  </text>
)

const IMPULSE: P[] = [
  [1.5, 17.5],
  [5, 10.5],
  [7.5, 13.5],
  [12.5, 3.5],
  [14.5, 8],
  [18.5, 2.5]
]
const CORRECTION: P[] = [
  [1.5, 2.5],
  [7, 12.5],
  [10.5, 7.5],
  [18.5, 17.5]
]
const TRIANGLE: P[] = [
  [1.5, 2.5],
  [5, 17],
  [8.5, 5.5],
  [11.5, 14],
  [14.5, 8],
  [18, 11.5]
]
// combinations: W and Y (and Z) one straight wave each, the X between them hollow
const DOUBLE: P[] = [
  [1.5, 3],
  [7.5, 12],
  [10.5, 8.5],
  [18.5, 18]
]
const TRIPLE: P[] = [
  [1.5, 2.5],
  [5.5, 8.5],
  [8, 6],
  [12, 12.5],
  [14.5, 10],
  [18.5, 18]
]
const DRIVES: P[] = [
  [0.8, 19.2],
  [5.5, 11.5],
  [7.8, 14.5],
  [12, 6.8],
  [14.3, 9.8],
  [18.3, 1.2],
  [19.4, 6]
]
const XABCD: P[] = [
  [1.5, 16.5],
  [5.5, 3.5],
  [9.5, 11],
  [13, 5.5],
  [18.5, 16.5]
]
const CYPHER: P[] = [
  [1.5, 17.5],
  [6, 8.5],
  [9, 12.5],
  [14, 2.5],
  [18.5, 12]
]
const ABCD: P[] = [
  [1.5, 17],
  [7, 6],
  [11, 11.5],
  [18.5, 1.5]
]
// a short stroke across the middle of a leg (equal legs)
const tick = ([ax, ay]: P, [bx, by]: P): string => {
  const [mx, my, dx, dy] = [(ax + bx) / 2, (ay + by) / 2, bx - ax, by - ay]
  const k = 2 / Math.hypot(dx, dy)
  return `M${mx - dy * k} ${my + dx * k} L${mx + dy * k} ${my - dx * k}`
}

export const TOOL_ICONS = {
  elliott: svg(
    <>
      {line(IMPULSE)}
      {dots(IMPULSE.slice(1))}
    </>
  ), // 1-2-3-4-5
  elliottCorrection: svg(
    <>
      {line(CORRECTION)}
      {dots(CORRECTION.slice(1))}
    </>
  ), // A-B-C
  elliottTriangle: svg(
    <>
      {dashed('M1.5 2.5 L18.5 10.5 M5 17 L18.5 12')}
      {line(TRIANGLE)}
      {dots(TRIANGLE.slice(1))}
    </>
  ), // A-B-C-D-E between converging lines
  elliottDouble: svg(
    <>
      {line(DOUBLE, 1.5)}
      {dots([DOUBLE[1], DOUBLE[3]], 1.3)}
      {hollow([DOUBLE[2]])}
      {badge(2)}
    </>
  ), // W-X-Y
  elliottTriple: svg(
    <>
      {line(TRIPLE, 1.5)}
      {dots([TRIPLE[1], TRIPLE[3], TRIPLE[5]], 1.3)}
      {hollow([TRIPLE[2], TRIPLE[4]])}
      {badge(3)}
    </>
  ), // W-X-Y-X-Z
  // three pushes, their tops on a dashed line, then the reversal
  threeDrives: svg(
    <>
      {dashed('M5.5 11.5 L18.3 1.2')}
      {line(DRIVES, 1.6)}
      {dots([DRIVES[1], DRIVES[3], DRIVES[5]], 1.4)}
    </>
  ),
  // XABCD: the two triangles XAB and BCD shaded
  xabcd: svg(
    <>
      {fill(XABCD.slice(0, 3))}
      {fill(XABCD.slice(2))}
      {line(XABCD)}
      {dashed('M1.5 16.5 L9.5 11 L18.5 16.5')}
    </>
  ),
  // cypher: C goes beyond A, D comes back down
  cypher: svg(
    <>
      {fill(CYPHER.slice(0, 3))}
      {fill(CYPHER.slice(2))}
      {line(CYPHER)}
      {dashed('M6 8.5 L14 2.5')}
      {dots([CYPHER[3]])}
    </>
  ),
  // AB = CD: the two legs marked equal, A-C and B-D dashed
  abcd: svg(
    <>
      {dashed('M1.5 17 L11 11.5 M7 6 L18.5 1.5')}
      {line(ABCD)}
      <path d={`${tick(ABCD[0], ABCD[1])} ${tick(ABCD[2], ABCD[3])}`} strokeWidth="1.1" />
    </>
  ),
  // fib channel: parallel oblique lines at the fib spacing
  fibChannel: svg(
    <>
      <path d="M1.5 10 L18.5 2 M1.5 18 L18.5 10" />
      <path d="M1.5 13 L18.5 5 M1.5 15 L18.5 7" strokeWidth="0.8" />
    </>
  ),
  // curve: one asymmetric arc through its three points; double curve: an S
  curve: svg(
    <>
      <path d="M1.5 17 Q 5.5 0 18.5 12" />
      {dots([
        [1.5, 17],
        [18.5, 12]
      ])}
    </>
  ),
  doubleCurve: svg(
    <>
      <path d="M1.5 15 C 6 -1, 12 21, 18.5 5" />
      {dots([
        [1.5, 15],
        [18.5, 5]
      ])}
    </>
  ),
  // trend-based fib time: the trend before it (dashed), then the time lines further and further apart
  trendFibTime: svg(
    <>
      {dashed('M1.5 16 L5.5 5')}
      <path d="M7 3 V18 M9 3 V18 M11.5 3 V18 M16 3 V18" />
    </>
  ),
  // fib speed fan: three rays from the corner, inside the box of the move
  speedFan: svg(
    <>
      <rect x="2" y="2" width="16" height="16" strokeDasharray="1.5 1.5" strokeWidth="0.8" />
      <path d="M2 18 L18 2 M2 18 L18 8 M2 18 L18 12" />
    </>
  ),
  // Gann fan: rays from the corner to both edges, the 1x1 thicker
  gannFan: svg(
    <>
      <path d="M2 18 L6 2 M2 18 L10 2 M2 18 L18 10 M2 18 L18 14" strokeWidth="0.9" />
      <path d="M2 18 L18 2" strokeWidth="1.7" />
    </>
  ),
  // Date & price range, and the Measure menu: a ruler
  ruler: svg(
    <>
      <path d="M2 14 L14 2 L18 6 L6 18 Z" />
      <path d="M5 11 L7 13 M8 8 L9.5 9.5 M11 5 L13 7" strokeWidth="1" />
    </>
  )
} satisfies Record<string, ReactNode>
