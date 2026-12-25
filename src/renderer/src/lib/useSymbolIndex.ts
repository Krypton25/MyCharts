import { useCallback, useEffect, useState } from 'react'
import type { SymbolIndexStatus } from '../../../shared/symbolSearch'

const POLL_MS = 400

// State of the local symbol index, followed while it is being built (by a window, or by itself after the start)
export function useSymbolIndex(): {
  status: SymbolIndexStatus | null
  build: () => Promise<void>
  remove: () => Promise<void>
  setOn: (on: boolean) => Promise<void>
} {
  const [status, setStatus] = useState<SymbolIndexStatus | null>(null)
  const refresh = useCallback(async (): Promise<void> => {
    setStatus(await window.api.symbolIndex.status())
  }, [])
  useEffect(() => {
    void refresh()
  }, [refresh])
  const building = status?.building != null
  useEffect(() => {
    if (!building) return
    const id = window.setInterval(() => void refresh(), POLL_MS)
    return () => window.clearInterval(id)
  }, [building, refresh])

  const build = useCallback(async (): Promise<void> => {
    const job = window.api.symbolIndex.build()
    await refresh() // shows the progress, then follows it
    setStatus(await job)
  }, [refresh])
  const remove = useCallback(async (): Promise<void> => {
    setStatus(await window.api.symbolIndex.remove())
  }, [])
  const setOn = useCallback(
    async (on: boolean): Promise<void> => {
      await window.api.app.setSettings({ symbolIndex: on ? 'on' : 'off' })
      await refresh()
    },
    [refresh]
  )
  return { status, build, remove, setOn }
}
