import { createContext, useCallback, useContext, useEffect, useRef } from 'react'

// Requests only while the window can be seen. document.hidden is true when the window is minimised or closed to
// the tray, and on Windows / macOS also when other windows cover it entirely; a window on another screen, even
// without the focus, counts as shown. The alerts and the pending paper orders run in the main process: never paused.

const RESUME_STEP_MS = 400 // the refreshes waiting for the window are spread by this much when it comes back
const RESUME_WINDOW_MS = 3_000

let resumeStart = 0
let resumeCount = 0

// Delay before the next refresh that waited for the window: 0, 400, 800 ms... within one return, so the sources
// with a small quota (DEX pools, Twelve Data) do not get every request at once
export function nextResumeDelay(now: number = Date.now()): number {
  if (now - resumeStart > RESUME_WINDOW_MS) {
    resumeStart = now
    resumeCount = 0
  }
  return resumeCount++ * RESUME_STEP_MS
}

export const isShown = (): boolean => !document.hidden

// A side panel stays mounted while another one is shown (components/SidePane.tsx): false while its panel is hidden.
// Outside a side panel it is always true.
export const PanelShownContext = createContext(true)

// A check for timers: true while the window is shown and the panel this runs in is on screen. Stable across renders.
export function usePanelShown(): () => boolean {
  const panelShown = useContext(PanelShownContext)
  const ref = useRef(panelShown)
  useEffect(() => {
    ref.current = panelShown
  }, [panelShown])
  return useCallback(() => ref.current && !document.hidden, [])
}

// Runs `fn` now, then every `ms` while the window (and the side panel it runs in) is shown; skipped while hidden, and
// run once (in its turn, see nextResumeDelay) when the window or the panel is shown again. Runs again from the start when `fn`, `ms` or `deps` change.
export function useVisibleInterval(
  fn: () => unknown,
  ms: number,
  deps: readonly unknown[] = []
): void {
  const panelShown = useContext(PanelShownContext)
  const shownRef = useRef(panelShown)
  const missedRef = useRef(false)
  const resumeRef = useRef<() => void>(() => undefined)
  useEffect(() => {
    shownRef.current = panelShown
    if (panelShown) resumeRef.current()
  }, [panelShown])
  useEffect(() => {
    missedRef.current = false
    let resume: number | null = null
    const run = (): void => {
      if (document.hidden || !shownRef.current) {
        missedRef.current = true
        return
      }
      void fn()
    }
    const onVisibility = (): void => {
      if (document.hidden || !shownRef.current || !missedRef.current) return
      missedRef.current = false
      if (resume !== null) window.clearTimeout(resume)
      resume = window.setTimeout(run, nextResumeDelay())
    }
    resumeRef.current = onVisibility
    run()
    const id = window.setInterval(run, ms)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(id)
      if (resume !== null) window.clearTimeout(resume)
      document.removeEventListener('visibilitychange', onVisibility)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fn, ms, ...deps])
}
