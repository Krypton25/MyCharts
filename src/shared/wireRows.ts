// Lists of dated rows (candles, points of a plot) as columns, for the answers sent to a browser: a list of objects
// repeats its field names and its times on every row, and an indicator is thousands of rows for each of its lines. The
// JSON is about a third as long and half as heavy once gzipped, and quicker to parse on a phone. Nothing is rounded:
// unpackRows gives back what JSON would have given.

const ROWS_MIN = 32
const ABSENT = '\u0000' // a field the row does not have (null is a value)

type Row = Record<string, unknown>
type Column = [key: string, values: unknown[]] | [key: string, runs: [unknown, number][], runs: 1]
interface Packed {
  $rows: number
  $cols: Column[]
}

const isRow = (x: unknown): x is Row =>
  typeof x === 'object' && x !== null && !Array.isArray(x) && Number.isInteger((x as Row).time)
const isPacked = (x: object): x is Packed => '$rows' in x && '$cols' in x

const sameValueRuns = (values: unknown[]): [unknown, number][] => {
  const runs: [unknown, number][] = []
  let last: [unknown, number] | null = null
  for (const v of values) {
    if (last && last[0] === v) last[1]++
    else runs.push((last = [v, 1]))
  }
  return runs
}

function columnOf(rows: Row[], key: string): Column {
  // times: the step from the row before (the same one over and over for daily bars)
  const values =
    key === 'time'
      ? rows.map((r, i) => (r.time as number) - (i > 0 ? (rows[i - 1].time as number) : 0))
      : rows.map((r) => (r[key] === undefined ? ABSENT : r[key]))
  const runs = sameValueRuns(values)
  return runs.length < values.length / 3 ? [key, runs, 1] : [key, values]
}

export function packRows(v: unknown): unknown {
  if (Array.isArray(v)) {
    if (v.length < ROWS_MIN || !v.every(isRow)) return v.map(packRows)
    const keys = new Set<string>()
    for (const r of v) for (const k in r) keys.add(k)
    const cols = [...keys].map((k) => columnOf(v, k))
    return { $rows: v.length, $cols: cols } satisfies Packed
  }
  if (typeof v !== 'object' || v === null) return v
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, packRows(x)]))
}

export function unpackRows(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(unpackRows)
  if (typeof v !== 'object' || v === null) return v
  if (!isPacked(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unpackRows(x)]))
  const rows: Row[] = Array.from({ length: v.$rows }, () => ({}))
  for (const [key, list, inRuns] of v.$cols) {
    const values = inRuns
      ? (list as [unknown, number][]).flatMap(([value, count]) => Array<unknown>(count).fill(value))
      : (list as unknown[])
    let time = 0
    rows.forEach((r, i) => {
      if (key === 'time') r.time = time += values[i] as number
      else if (values[i] !== ABSENT) r[key] = values[i]
    })
  }
  return rows
}
