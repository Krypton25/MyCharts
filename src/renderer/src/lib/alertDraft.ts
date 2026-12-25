// "Add alert" from the chart's right-click menu: the price clicked waits here until the Alerts panel opens and
// takes it as a new price alert (form open, level filled in). App listens to open the panel.

let pending: number | null = null
const listeners = new Set<() => void>()

export function requestPriceAlert(level: number): void {
  pending = Number(level.toPrecision(6))
  listeners.forEach((l) => l())
}

// The waiting level, once: the panel that takes it clears it
export function takePriceAlert(): number | null {
  const v = pending
  pending = null
  return v
}

export function onPriceAlertRequest(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
