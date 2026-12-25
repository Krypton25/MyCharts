import type { Drawing, DrawingPoint } from '../../../shared/drawings'
import { copyText } from './clipboard'
import { newId } from '../../../shared/newId'

// Copy / paste of drawings (Ctrl+C, Ctrl+X, Ctrl+V), between charts and symbols. The drawings stay in memory; the
// system clipboard only receives a marker, so copying a text or a picture elsewhere afterwards takes over the paste.

const MARKER = 'mycharts-drawings:'

let held: { stamp: string; ticker: string; drawings: Drawing[] } | null = null

export function copyDrawings(drawings: Drawing[], ticker: string): void {
  if (drawings.length === 0) return
  const stamp = `${MARKER}${newId()}`
  held = { stamp, ticker, drawings: structuredClone(drawings) }
  void copyText(stamp).catch(() => undefined)
}

// The copied drawings when the clipboard still holds their marker, else null
export const heldDrawings = (
  clipboardText: string
): { ticker: string; drawings: Drawing[] } | null =>
  held && clipboardText.trim() === held.stamp ? held : null

// Fresh copies (new ids, unlocked, shown) moved so their earliest point lands on `to`.
// scale: the same moves in % (another symbol, a log axis) instead of the same distances in price
// inFolder: they stay in the folder of the original (same ticker)
export function placeCopies(
  drawings: Drawing[],
  to: DrawingPoint,
  { scale = false, inFolder = false } = {}
): Drawing[] {
  const points = drawings.flatMap((d) => d.points)
  if (points.length === 0) return []
  const anchor = points.reduce((a, p) => (p.time < a.time ? p : a))
  const dt = to.time - anchor.time
  const k =
    scale && to.price > 0 && points.every((p) => p.price > 0) ? to.price / anchor.price : null
  const priceOf = (p: number): number => (k === null ? p + to.price - anchor.price : p * k)
  return drawings.map((d) => ({
    ...structuredClone(d),
    id: newId(),
    locked: false,
    hidden: false,
    folder: inFolder ? d.folder : undefined, // the folders belong to a ticker, and a hidden one would hide the copy
    points: d.points.map((p) => ({ time: p.time + dt, price: priceOf(p.price) }))
  }))
}
