// Lightweight Charts refuses any value beyond ±MAX_SAFE_INTEGER / 100 (it throws an assertion, the chart then fails).
// Volumes of tiny-priced coins (SHIB: about 1e14 a day) go past it.
export const LWC_MAX_VALUE = 90071992547409.91

// A value a series accepts: beyond the limit it is held at the limit (only absurd indicator values get there)
export const lwcSafe = (v: number): number => Math.max(-LWC_MAX_VALUE, Math.min(LWC_MAX_VALUE, v))

// Divider of the volume bars, a power of ten: 1 for ordinary volumes. The bars only show heights relative to each
// other (their scale has no labels, the legend reads the candles), so dividing them all changes nothing on screen.
// Room is left for a live bar ten times the largest one seen.
export function volumeDivider(volumes: Iterable<number>): number {
  let max = 0
  for (const v of volumes) if (v > max) max = v
  const room = (max * 10) / LWC_MAX_VALUE
  return room <= 1 ? 1 : 10 ** Math.ceil(Math.log10(room))
}
