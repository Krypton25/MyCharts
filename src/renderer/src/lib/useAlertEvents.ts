import { useEffect, useRef, useState } from 'react'
import type { AlertLogEntry } from '../../../shared/alerts'
import { playAlertSound, unlockAlertSound, useAlertVolume } from './alertSound'

const TOAST_MS = 9000

// Alerts fired by the main process: sound and a banner in the app (the Windows notification comes from the main process).
// Also reacts to a click on that notification (opens the symbol on the chart).
export function useAlertEvents(openSymbol: (providerId: string, symbol: string) => void): {
  toasts: AlertLogEntry[]
  dismiss: (id: string) => void
} {
  const [toasts, setToasts] = useState<AlertLogEntry[]>([])
  const [volume] = useAlertVolume()
  const volumeRef = useRef(volume)
  const openRef = useRef(openSymbol)
  useEffect(() => {
    volumeRef.current = volume
    openRef.current = openSymbol
  })

  useEffect(() => {
    if (!window.api.remote) return
    window.addEventListener('touchend', unlockAlertSound, { capture: true, passive: true })
    window.addEventListener('click', unlockAlertSound, true)
    return () => {
      window.removeEventListener('touchend', unlockAlertSound, true)
      window.removeEventListener('click', unlockAlertSound, true)
    }
  }, [])

  useEffect(() => {
    const offFired = window.api.alerts.onFired((e) => {
      if (e.sound) playAlertSound(volumeRef.current)
      setToasts((list) => [e.entry, ...list.filter((x) => x.id !== e.entry.id)].slice(0, 4))
      window.setTimeout(
        () => setToasts((list) => list.filter((x) => x.id !== e.entry.id)),
        TOAST_MS
      )
    })
    const offOpen = window.api.alerts.onOpen((entry) => {
      if (entry.providerId && entry.symbol) openRef.current(entry.providerId, entry.symbol)
    })
    return () => {
      offFired()
      offOpen()
    }
  }, [])

  return { toasts, dismiss: (id) => setToasts((list) => list.filter((x) => x.id !== id)) }
}
