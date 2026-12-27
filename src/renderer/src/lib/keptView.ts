import { useEffect, useRef } from 'react'
import { VIEW_PREFIX } from '../../../shared/server'
import { asRecord } from '../../../shared/values'

// Web client: what is on screen but is no preference (zoom, price axis, enlarged pane, what is hidden for now...), written
// when the page goes out of sight and put back when it loads again. A phone that sleeps for a few seconds loses its line
// to the PC, and the page reloads (docs/sync.md). The window never calls startKeptView: nothing is kept there.

let storageKey: string | null = null
let found: Record<string, unknown> | null = null // what the last page left, until the charts have taken it
const keepers = new Map<string, () => unknown>()

// Not while the page is still loading: it would write the view of an empty app over the one to put back
export function writeKeptView(): void {
  if (storageKey === null || found !== null) return
  const view = Object.fromEntries([...keepers].map(([slot, read]) => [slot, read()]))
  try {
    localStorage.setItem(storageKey, JSON.stringify(view))
  } catch {
    // storage full: the next load starts from the usual view
  }
}

export function startKeptView(profileId: string): void {
  storageKey = `${VIEW_PREFIX}kept.${profileId}`
  try {
    found = asRecord(JSON.parse(localStorage.getItem(storageKey) ?? '{}'))
  } catch {
    found = {}
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) writeKeptView()
  })
  window.addEventListener('pagehide', writeKeptView)
}

// Called by App once its first charts have taken their part: a tab opened later starts from the usual view
export function forgetKeptView(): void {
  found = null
}

// `restore` gets what this part of the screen had left, once, when the app is ready; `read` says what to write
export function useKeptView(
  slot: string,
  ready: boolean,
  read: () => unknown,
  restore: (kept: Record<string, unknown>) => void
): void {
  const latest = useRef({ read, restore })
  useEffect(() => {
    latest.current = { read, restore }
  })
  const done = useRef(false)
  useEffect(() => {
    if (!ready) return
    if (!done.current && found !== null && slot in found)
      latest.current.restore(asRecord(found[slot]))
    done.current = true
    const mine = (): unknown => latest.current.read()
    keepers.set(slot, mine)
    return () => {
      if (keepers.get(slot) === mine) keepers.delete(slot)
    }
  }, [slot, ready])
}

// ---------- The view of a chart ----------

export interface KeptChart {
  series: string // source, symbol and timeframe: for another one the view means nothing
  width: number // in bars
  gap: number | null // space right of the last bar, in bars; null: the last bar was out of view
  end: number // date of the bar at the right edge (seconds), when the last one was out of view
  shift: number // from the middle of that bar to the edge, in bars
  start: number // date of the first bar shown: the history is loaded back to it
  price: { min: number; max: number } | null // price axis in Manual
  maxPane: string | null // enlarged pane: its indicator, or PRICE_PANE
  focusPane: string | null
  openValues: string[]
}

export const PRICE_PANE = 'price'

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const text = (v: unknown): string | null => (typeof v === 'string' ? v : null)

export function sanitizeKeptChart(raw: Record<string, unknown>): KeptChart | null {
  const series = text(raw.series)
  const width = num(raw.width)
  const end = num(raw.end)
  const start = num(raw.start)
  if (series === null || width === null || width <= 0 || end === null || start === null) return null
  const { min, max } = asRecord(raw.price)
  const [low, high] = [num(min), num(max)]
  return {
    series,
    width,
    gap: num(raw.gap),
    end,
    shift: num(raw.shift) ?? 0,
    start,
    price: low !== null && high !== null && low < high ? { min: low, max: high } : null,
    maxPane: text(raw.maxPane),
    focusPane: text(raw.focusPane),
    openValues: Array.isArray(raw.openValues)
      ? raw.openValues.filter((v): v is string => typeof v === 'string')
      : []
  }
}
