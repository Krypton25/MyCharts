// Charts of the grid tell each other what the user does (crosshair, scroll, zoom) through this bus.
// Each chart decides on its own whether it follows (flags of the layout).

export type SyncMessage =
  | { kind: 'crosshair'; source: string; time: number | null; price: number | null }
  | { kind: 'range'; source: string; from: number; to: number } // visible date range (seconds)
  | { kind: 'time'; source: string; time: number; extra: number } // time of the right edge + empty bars beyond the last one

type Listener = (m: SyncMessage) => void
const listeners = new Set<Listener>()

export function emitSync(m: SyncMessage): void {
  listeners.forEach((l) => l(m))
}

export function onSync(l: Listener): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
