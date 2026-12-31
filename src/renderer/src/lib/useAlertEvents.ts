import { useEffect, useRef, useState } from 'react'
import type { AlertLogEntry } from '../../../shared/alerts'
import { useAlertDevice, vibrate } from './alertDevice'
import { playAlertSound, unlockAlertSound, useAlertVolume } from './alertSound'

const TOAST_MS = 9000

// Alerts fired by the main process: sound and a banner in the app (the Windows notification comes from the main process).
// Also reacts to a click on that notification (opens the symbol on the chart). `ready`: the saved tabs and panel are there;
// a symbol asked before that waits, they would replace it.
export function useAlertEvents(
  openSymbol: (providerId: string, symbol: string) => void,
  ready: boolean
): {
  toasts: AlertLogEntry[]
  dismiss: (id: string) => void
} {
  const [toasts, setToasts] = useState<AlertLogEntry[]>([])
  const [volume] = useAlertVolume()
  const [device] = useAlertDevice()
  const reactionRef = useRef({ volume, device })
  const openRef = useRef(openSymbol)
  const readyRef = useRef(ready)
  const waiting = useRef<{ providerId: string; symbol: string } | null>(null)
  useEffect(() => {
    reactionRef.current = { volume, device }
    openRef.current = openSymbol
    readyRef.current = ready
  })

  useEffect(() => {
    if (!ready || !waiting.current) return
    openRef.current(waiting.current.providerId, waiting.current.symbol)
    waiting.current = null
  }, [ready])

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
      const { volume, device } = reactionRef.current
      if (e.sound && device.sound) playAlertSound(volume)
      if (e.sound && device.vibrate) vibrate()
      if (!device.banner) return
      setToasts((list) => [e.entry, ...list.filter((x) => x.id !== e.entry.id)].slice(0, 4))
      window.setTimeout(
        () => setToasts((list) => list.filter((x) => x.id !== e.entry.id)),
        TOAST_MS
      )
    })
    const offOpen = window.api.alerts.onOpen((entry) => {
      if (!entry.providerId || !entry.symbol) return
      if (readyRef.current) openRef.current(entry.providerId, entry.symbol)
      else waiting.current = entry
    })
    return () => {
      offFired()
      offOpen()
    }
  }, [])

  return { toasts, dismiss: (id) => setToasts((list) => list.filter((x) => x.id !== id)) }
}
