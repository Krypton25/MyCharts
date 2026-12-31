import { useEffect, useRef, useState } from 'react'
import { panelById } from '../panels/registry'
import { setPrefShared } from './prefsBus'

const STARTUP_PANEL = 'watchlists' // the window always opens on the Personal watchlists

export const MIN_PANE_WIDTH = 240
const MAX_PANE_WIDTH = 640
export const DEFAULT_PANE_WIDTH = 400 // about five columns of a watchlist
const MIN_CHART_WIDTH = 360 // the pane never takes the chart's last pixels

export function clampPaneWidth(w: number): number {
  const max = Math.min(MAX_PANE_WIDTH, window.innerWidth - MIN_CHART_WIDTH)
  return Math.max(MIN_PANE_WIDTH, Math.min(w, max))
}

function save(key: string, value: unknown): void {
  void window.api.prefs.set({ key, value })
}

// Sidebar state (open panel + pane width), saved in the active profile.
// `ready`: the app finished its startup. `profileId`: changes when the user switches profile.
export function useSidePane(
  ready: boolean,
  profileId: string | null
): {
  activePanel: string | null
  setActivePanel: React.Dispatch<React.SetStateAction<string | null>>
  paneWidth: number
  setPaneWidth: (w: number) => void
  paneReady: boolean // the panel that was open is back
} {
  const [activePanel, setActivePanel] = useState<string | null>(null)
  const [paneWidth, setPaneWidth] = useState(DEFAULT_PANE_WIDTH)
  const [loaded, setLoaded] = useState(false)
  const started = useRef(false)

  // Load this profile's layout at startup and whenever the profile changes
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    setLoaded(false)
    window.api.prefs.get().then((res) => {
      if (cancelled) return
      const prefs = res.ok ? res.prefs : {}
      const rawPanel = prefs.activePanel
      const rawWidth = prefs.paneWidth
      // At startup: the Personal watchlists. On a profile switch, and in a browser (a phone reloads the page each time it
      // wakes up): the panel that was open, or none
      const fresh = !started.current && !window.api.remote
      if (fresh) setPrefShared('watchlistTab', 'personal', {})
      const saved = typeof rawPanel === 'string' && panelById(rawPanel) ? rawPanel : null
      setActivePanel(fresh ? STARTUP_PANEL : saved)
      started.current = true
      setPaneWidth(
        typeof rawWidth === 'number' && Number.isFinite(rawWidth) ? rawWidth : DEFAULT_PANE_WIDTH
      )
      setLoaded(true)
    })
    return () => {
      cancelled = true
    }
  }, [ready, profileId])

  useEffect(() => {
    if (loaded) save('activePanel', activePanel)
  }, [loaded, activePanel])

  // Width changes at every pixel while dragging: save only once the user stops
  useEffect(() => {
    if (!loaded) return
    const timer = window.setTimeout(() => save('paneWidth', paneWidth), 300)
    return () => window.clearTimeout(timer)
  }, [loaded, paneWidth])

  return { activePanel, setActivePanel, paneWidth, setPaneWidth, paneReady: loaded }
}
