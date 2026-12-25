// A line of an indicator, cut where the script has no value.
//
// Pine has two kinds of line: plot.style_line joins the points on both sides of an `na` (that is also what
// Lightweight Charts does with whitespace, since a series holds no row there), while plot.style_linebr stops the
// line at the hole. Lightweight Charts has no second kind, so a broken line is drawn as one series per run of values.

export const MAX_LINE_RUNS = 500 // beyond that only the most recent runs are drawn (a series each costs)
export const MAX_BREAK_LINES = 80 // runs actually drawn as lines: each one is a series of its own

// Consecutive points that have a value. `points` holds one entry per bar; `hasValue` tells the holes apart.
export function valueRuns<T>(
  points: readonly T[],
  hasValue: (point: T) => boolean,
  max = MAX_LINE_RUNS
): T[][] {
  const runs: T[][] = []
  let run: T[] | null = null
  for (const pt of points) {
    if (!hasValue(pt)) {
      run = null
      continue
    }
    if (run) run.push(pt)
    else {
      run = [pt]
      runs.push(run)
    }
  }
  return runs.length > max ? runs.slice(runs.length - max) : runs
}

// Pine colors a line segment with the color of the bar where it ends; Lightweight Charts with the color of the
// point where it starts. Each point with a value takes the color of the next point with a value, so the segment
// between them shows the color Pine gives it. The last point keeps its own (it only colors the price label).
// Without this, `plot(pivot ? osc : na, color = divergence ? c : na)` drew the colored segment after the pivot
// that completes the divergence instead of before it: labels without their line.
export function endColors<T extends { value?: number; color?: string }>(rows: readonly T[]): T[] {
  if (!rows.some((row) => row.color !== undefined)) return rows as T[]
  // Index of the next row with a value, for every row
  const next = new Array<number>(rows.length)
  let after = -1
  for (let i = rows.length - 1; i >= 0; i--) {
    next[i] = after
    if (rows[i].value !== undefined) after = i
  }
  return rows.map((row, i) => {
    if (row.value === undefined || next[i] < 0) return row
    const color = rows[next[i]].color
    if (color === row.color) return row
    const { color: _own, ...rest } = row
    return (color === undefined ? rest : { ...rest, color }) as T
  })
}
