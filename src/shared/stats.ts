// Plain statistics of a list. NaN when there is nothing to work on (stdDev: null under two values).

export const sum = (v: readonly number[]): number => v.reduce((a, x) => a + x, 0)
export const mean = (v: readonly number[]): number => sum(v) / v.length

export function median(v: readonly number[]): number {
  const s = v.toSorted((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

// Deviation of a sample (n - 1); that of Pine's ta.stdev, over the whole population, is in ta.ts
export function stdDev(v: readonly number[]): number | null {
  if (v.length < 2) return null
  const m = mean(v)
  return Math.sqrt(sum(v.map((x) => (x - m) ** 2)) / (v.length - 1))
}
