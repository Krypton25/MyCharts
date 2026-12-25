import { useSyncExternalStore } from 'react'

// Web client: is the line with the PC working? Set by webApi.ts from the event stream, shown by ConnectionNotice. The
// desktop window has no line to lose: always null there.

let lostSince: number | null = null // time of the last sign of life, while the line is lost
const listeners = new Set<() => void>()

export function setLineLost(since: number | null): void {
  if (lostSince === since) return
  lostSince = since
  document.documentElement.classList.toggle('line-lost', since !== null) // greys the prices (css/phone.css)
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useLineLost = (): number | null => useSyncExternalStore(subscribe, () => lostSince)
