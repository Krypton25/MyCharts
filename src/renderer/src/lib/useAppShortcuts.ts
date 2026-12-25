import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { SIDEBAR_PANELS } from '../panels/registry'
import type { Timeframe } from '../../../shared/types'
import { modalOpen, runAction, typing, type ActionId } from './actions'
import { commandOf, comboOf } from './keymap'
import { addTab, closeTab, type Workspace } from './layoutState'
import { IS_MAC } from './platform'
import type { PriceScaleKind } from './priceScale'
import { indexOfDigit } from './tfQuickKeys'
import { addToActiveWatchlist } from './watchlistStore'

const WHEEL_STEP_PX = 50
const WHEEL_REST_MS = 180

interface AppKeys {
  symbol: string
  providerId: string
  chartCount: number
  activeChart: number
  quickTimeframes: Timeframe[]
  setTimeframe: (tf: Timeframe) => void
  toggleOverview: () => void
  reopenTab: () => void
  pickScale: (change: (m: PriceScaleKind) => PriceScaleKind) => void
  setWorkspace: Dispatch<SetStateAction<Workspace>>
  setActivePanel: Dispatch<SetStateAction<string | null>>
  setPaletteOpen: Dispatch<SetStateAction<boolean>>
  setSettingsOpen: Dispatch<SetStateAction<boolean>>
  setInvertScale: Dispatch<SetStateAction<boolean>>
  setMaximizedCell: Dispatch<SetStateAction<number | null>>
}

// Keyboard shortcuts of the app (the table is in lib/actions.ts and is listed in Settings), and Alt + mouse wheel. The
// drawing tools, the replay and the search box belong to other components: they receive the action through the bus.
export function useAppShortcuts(keys: AppKeys): void {
  const ref = useRef(keys)
  useEffect(() => {
    ref.current = keys
  })
  useEffect(() => {
    // A command of the shortcut table (lib/keymap.ts): true when it was run
    const runCommand = (id: string): boolean => {
      const app = ref.current
      if (id.startsWith('panel:')) app.setActivePanel(id.slice(6))
      else if (id.startsWith('tool:') || id.startsWith('fav:')) runAction(id as ActionId)
      else if (id === 'palette') app.setPaletteOpen((o) => !o)
      else if (id === 'settings') app.setSettingsOpen((o) => !o)
      else if (id === 'tab:close')
        app.setWorkspace((w) => closeTab(w, w.active)) // never the last one
      else if (id === 'tab:reopen') app.reopenTab()
      else if (id === 'tab:new')
        app.setWorkspace((w) => {
          const lay = w.tabs[w.active].layout
          return addTab(w, lay.cells[lay.active]) // same symbol as the active chart
        })
      else if (id === 'replay' || id === 'focusSearch') runAction(id)
      else if (id === 'watchlist:add') void addToActiveWatchlist(app.providerId, app.symbol)
      else if (id === 'overview') app.toggleOverview()
      else if (id === 'scale:log') app.pickScale((m) => (m === 'log' ? 'regular' : 'log'))
      else if (id === 'scale:percent')
        app.pickScale((m) => (m === 'percent' ? 'regular' : 'percent'))
      else if (id === 'scale:invert') app.setInvertScale((v) => !v)
      else if (id === 'enlarge') {
        if (app.chartCount < 2) runAction('enlarge')
        else app.setMaximizedCell((m) => (m === null ? app.activeChart : null))
      } else return false
      return true
    }
    // The side panels one after the other, in the order of the sidebar (none open: the first or the last)
    const stepPanel = (dir: 1 | -1): void => {
      const ids = SIDEBAR_PANELS.map((p) => p.id)
      ref.current.setActivePanel((cur) => {
        const i = cur === null ? -1 : ids.indexOf(cur)
        if (i < 0) return dir > 0 ? ids[0] : ids[ids.length - 1]
        return ids[(i + dir + ids.length) % ids.length]
      })
    }
    // Alt + mouse wheel: same as Alt+↓ / Alt+↑, at most one panel per notch. A notch (100 px) or a touchpad's small
    // steps added up to WHEEL_STEP_PX move one panel; then the wheel rests, so the leftover of a notch and the extra
    // events of a high-resolution wheel never move a second one. Taken before the chart sees it (no zoom meanwhile).
    let wheelSum = 0
    let wheelRestUntil = 0
    const onWheel = (e: WheelEvent): void => {
      if (!e.altKey || e.ctrlKey || e.shiftKey || e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      const now = performance.now()
      if (now < wheelRestUntil) return
      const dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY
      wheelSum = Math.sign(wheelSum) === Math.sign(dy) ? wheelSum + dy : dy // turned the other way: start over
      if (Math.abs(wheelSum) < WHEEL_STEP_PX) return
      stepPanel(wheelSum > 0 ? 1 : -1)
      wheelSum = 0
      wheelRestUntil = now + WHEEL_REST_MS
    }
    const onKey = (e: KeyboardEvent): void => {
      const app = ref.current
      const combo = comboOf(e)
      const command = combo ? commandOf(combo) : undefined
      const inEditor = !!(e.target as HTMLElement | null)?.closest?.('.monaco-editor')
      const behind = modalOpen() // a window covers the app: only what opens and closes windows still answers
      // A key held down must not close the tabs one after the other nor switch the replay on and off
      const run = (id: string): boolean =>
        behind && id !== 'settings' && id !== 'palette' ? false : e.repeat || runCommand(id)
      // A shortcut with Ctrl works from anywhere, a text field included, but the code editor (it has its own Ctrl
      // keys); the settings open even there: the gear button may be out of reach with a big scale
      if (
        command &&
        combo?.startsWith('Ctrl+') &&
        (!inEditor || command === 'settings') &&
        run(command)
      ) {
        e.preventDefault()
        return
      }
      // Ctrl+Tab / Ctrl+Shift+Tab: next / previous chart tab, from anywhere
      if (e.ctrlKey && !e.altKey && e.key === 'Tab') {
        e.preventDefault()
        app.setWorkspace((w) =>
          w.tabs.length < 2
            ? w
            : { ...w, active: (w.active + (e.shiftKey ? w.tabs.length - 1 : 1)) % w.tabs.length }
        )
        return
      }
      if (typing(e)) {
        // a text field keeps its own Ctrl+Z; on macOS the menu has no Undo (Cmd+Z is the app's), so it is done here
        if (IS_MAC && e.metaKey && !e.altKey && e.key.toLowerCase() === 'z' && !inEditor) {
          document.execCommand(e.shiftKey ? 'redo' : 'undo')
          e.preventDefault()
        }
        return
      }
      if (behind) return
      if (command && run(command)) {
        e.preventDefault()
        return
      }
      // Fixed keys (shared/shortcuts.ts RESERVED_COMBOS)
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const k = e.key.toLowerCase()
        if (k === 'z') runAction(e.shiftKey ? 'redo' : 'undo')
        else if (k === 'y') runAction('redo')
        else return
        e.preventDefault()
        return
      }
      // Alt+↓ / Alt+↑: the side panels one after the other (also Alt + mouse wheel, above)
      if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          stepPanel(e.key === 'ArrowDown' ? 1 : -1)
          e.preventDefault()
        }
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      // The timeframes numbered in the menu of the timeframe bar: by the place of the key (the top row of a French
      // keyboard types & é " without Shift)
      const digit = /^Digit([0-9])$/.exec(e.code)?.[1] ?? /^[0-9]$/.exec(e.key)?.[0]
      const tf =
        digit === undefined || e.shiftKey ? undefined : app.quickTimeframes[indexOfDigit(digit)]
      // Moving in time and zooming (Shift + arrow goes faster); + and − come with Shift on some keyboards
      const key = e.key.toLowerCase()
      if (tf) app.setTimeframe(tf)
      else if (key === 'arrowleft') runAction(e.shiftKey ? 'nav:leftFast' : 'nav:left')
      else if (key === 'arrowright') runAction(e.shiftKey ? 'nav:rightFast' : 'nav:right')
      else if (key === 'arrowup' || key === '+' || key === '=') runAction('nav:zoomIn')
      else if (key === 'arrowdown' || key === '-') runAction('nav:zoomOut')
      else if (key === 'home') runAction('nav:reset')
      else if (key === 'escape') {
        app.setMaximizedCell(null)
        runAction('escape')
      } else return
      e.preventDefault()
    }
    window.addEventListener('wheel', onWheel, { passive: false, capture: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('wheel', onWheel, { capture: true })
    }
  }, [])
}
