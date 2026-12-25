// Keyboard shortcuts: one table says what each key does, and a small bus carries the action to whoever owns it
// (the active chart for a drawing tool, the search box, the app for a panel). Keys follow TradingView where it
// has the same thing. Nothing here fires while a text field has the keyboard.

import type { SettingsBlock } from './settingsBlocks'

export type ActionId =
  | `tool:${string}` // a drawing tool (any kind of lib/drawingKinds.ts), or tool:cursor
  | `fav:${string}` // fav:1 … fav:9, fav:0: a button of the favorites bar, by its place
  | 'replay'
  | 'focusSearch'
  | 'enlarge' // Alt+Enter on a single chart: enlarge the indicator pane under the mouse
  | 'escape'
  | 'undo' // drawings of the active chart
  | 'redo'
  | 'nav:left' // move the active chart in time
  | 'nav:right'
  | 'nav:leftFast'
  | 'nav:rightFast'
  | 'nav:zoomIn'
  | 'nav:zoomOut'
  | 'nav:reset' // last bars, Auto scale
  | 'calculator' // the tools of the ⋯ menu of the top bar
  | 'capture'
  | 'palette' // the command palette (Ctrl+K)
  | 'settings:appearance' // Settings opened at Appearance (chart right-click menu > Style)
  | 'panel:watchlists' // the watchlists panel (lib/autoReveal.ts: a section of the Auto tab)
  | `settings:${SettingsBlock}` // Settings opened at one of their blocks (lib/settingsBlocks.ts)

interface Detail {
  id: ActionId
}
const bus = new EventTarget()

export function runAction(id: ActionId): void {
  bus.dispatchEvent(new CustomEvent<Detail>('action', { detail: { id } }))
}

export function onAction(handler: (id: ActionId) => void): () => void {
  const fn = (e: Event): void => handler((e as CustomEvent<Detail>).detail.id)
  bus.addEventListener('action', fn)
  return () => bus.removeEventListener('action', fn)
}

// Shown in Settings → Shortcuts. `keys`: a fixed key; `command`: a shortcut the person can change (its key comes
// from lib/keymap.ts). The handler lives in App.tsx.
export type ShortcutItem = { keys: string; text: string } | { command: string; text: string }
export interface ShortcutGroup {
  title: string
  items: ShortcutItem[]
}

const FAVORITE_PLACES = [
  'First',
  'Second',
  'Third',
  'Fourth',
  'Fifth',
  'Sixth',
  'Seventh',
  'Eighth',
  'Ninth',
  'Tenth'
]

// Listed in Settings > Shortcuts, one table per group
export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'General',
    items: [
      { command: 'palette', text: 'Command palette: every action of the app, by name' },
      { command: 'settings', text: 'Settings (also works when the gear button is out of sight)' },
      { command: 'focusSearch', text: 'Search a symbol' },
      {
        keys: '1 … 9, 0',
        text: 'Timeframes numbered in the timeframe menu (▾ of the timeframe bar: click the circle next to a timeframe), numbered from the shortest to the longest (0 is the tenth). By default 1m, 5m, 15m, 1h, 4h, 1D, 1W, 1M'
      },
      { command: 'replay', text: 'Bar replay' }
    ]
  },
  {
    title: 'Chart navigation',
    items: [
      { keys: '← / →', text: 'Move the chart back / forward in time (Shift: faster)' },
      { keys: '↑ / ↓  or  + / −', text: 'Zoom in / out (time)' },
      { keys: 'Home', text: 'Back to the last bars, price axis in Auto' },
      { keys: 'Shift+wheel', text: 'Scroll in time instead of zooming (also a sideways wheel)' }
    ]
  },
  {
    title: 'Price scale',
    items: [
      { command: 'scale:log', text: 'Logarithmic price scale' },
      { command: 'scale:percent', text: 'Percent price scale' },
      { command: 'scale:invert', text: 'Invert the price scale' }
    ]
  },
  {
    title: 'Drawing',
    items: [
      { command: 'tool:hline', text: 'Horizontal line' },
      { command: 'tool:hray', text: 'Horizontal ray' },
      { command: 'tool:vline', text: 'Vertical line' },
      { command: 'tool:trend', text: 'Trend line' },
      { command: 'tool:channel', text: 'Parallel channel' },
      { command: 'tool:fib', text: 'Fibonacci retracement' },
      { command: 'tool:fibExt', text: 'Trend-based Fib extension' },
      { command: 'tool:long', text: 'Long position (up)' },
      { command: 'tool:short', text: 'Short position (down)' },
      { command: 'tool:rect', text: 'Rectangle' },
      { command: 'tool:text', text: 'Text note' },
      { command: 'tool:measure', text: 'Measure (saved on the chart)' },
      { command: 'tool:brush', text: 'Brush' },
      { command: 'tool:eraser', text: 'Eraser' },
      {
        keys: 'Right-click / double-click / Enter',
        text: 'Ends a drawing of free points (Path, Ghost feed, Multi-segment forecast)'
      },
      { keys: 'Shift+click', text: 'Quick measure: click again to end it, once more to remove it' },
      { keys: 'Ctrl+Shift+click', text: 'Measure saved on the chart, without picking the tool' },
      { keys: 'Right-click a drawing', text: 'Its quick menu' },
      { keys: 'Double-click a drawing', text: 'Its settings (a text: edit it in place)' },
      { keys: 'Shift+click a drawing', text: 'Add it to the selection, or take it out' },
      {
        keys: 'Shift + selection frame',
        text: 'Selection tool, Shift held when you let go: add the drawings in the frame to the selection instead of replacing it'
      },
      {
        keys: 'Hold Ctrl',
        text: 'While drawing or moving a point: strong magnet on the open, high, low and close of the bars (turns the magnet off when it is on)'
      },
      { keys: 'Hold Shift', text: 'While rotating a drawing: steps of 15°' },
      { command: 'tool:cursor', text: 'Back to the cursor (ends the drawing tool in use)' },
      { keys: 'Esc', text: 'Cursor / put an enlarged chart or pane back' },
      { keys: 'Delete', text: 'Delete the selected drawing' },
      { keys: 'Ctrl+C / Ctrl+X', text: 'Copy / cut the selected drawings' },
      { keys: 'Ctrl+V', text: 'Paste drawings (on any chart, at the mouse), a text or a picture' },
      { keys: 'Ctrl+Z', text: 'Undo the last change to the drawings (60 steps)' },
      { keys: 'Ctrl+Y', text: 'Redo (also Ctrl+Shift+Z)' }
    ]
  },
  {
    title: 'Favorites bar (its first ten buttons, in their order on the bar)',
    items: FAVORITE_PLACES.map((place, i) => ({
      command: `fav:${(i + 1) % 10}`,
      text: `${place} favorite`
    }))
  },
  {
    title: 'Charts and panes',
    items: [
      {
        command: 'enlarge',
        text: 'Enlarge / restore the active chart (grid), the indicator pane under the mouse, or full screen'
      },
      { keys: 'Double-click', text: 'In a pane (price or indicator): enlarge it / put it back' },
      {
        keys: 'Ctrl+double-click',
        text: 'In an indicator pane: focus it among the indicator panes (the price pane stays)'
      },
      { keys: 'Ctrl+Tab', text: 'Next chart tab (Ctrl+Shift+Tab: previous)' },
      { command: 'tab:new', text: 'New chart tab' },
      { command: 'tab:close', text: 'Close the active chart tab' },
      { command: 'tab:reopen', text: 'Reopen the last closed tab' },
      { keys: 'Double-click a tab', text: 'Rename the chart tab' },
      {
        keys: 'Right-click a tab',
        text: 'Copy the chart tab with its indicators, to change only the ticker (on +: copy the active tab)'
      }
    ]
  },
  {
    title: 'Panels',
    items: [
      {
        keys: 'Alt+↓ / ↑ or Alt+wheel',
        text: 'Next / previous side panel (watchlists, alerts…)'
      },
      { command: 'panel:watchlists', text: 'Watchlists panel' },
      { command: 'watchlist:add', text: 'Add the symbol to the active watchlist' },
      { command: 'panel:alerts', text: 'Alerts panel' },
      { command: 'panel:screener', text: 'Screener panel' },
      { command: 'panel:options', text: 'Options panel' },
      { command: 'overview', text: 'Market overview (open / close)' },
      { command: 'panel:hot', text: 'Hot tickers panel' },
      { command: 'panel:calendar', text: 'Calendar panel' },
      { command: 'panel:notes', text: 'Journal panel' },
      { command: 'panel:objectTree', text: 'Object tree (drawings of the chart)' },
      { command: 'panel:pine', text: 'Pine editor' },
      { command: 'panel:paper', text: 'Paper trading panel' },
      { command: 'panel:strategy', text: 'Strategy tester panel' },
      { command: 'panel:bitcoin', text: 'Cryptocurrencies & Bitcoin panel' },
      { command: 'panel:macro', text: 'Macro panel' }
    ]
  },
  {
    title: 'Inside the panels',
    items: [
      { keys: 'Ctrl+Enter', text: 'Strategy tester: run the backtest (also from the code editor)' }
    ]
  }
]

// Inputs that are not typed in: they leave the letters and the digits to the shortcuts
const NOT_TYPED = ['color', 'checkbox', 'radio', 'button', 'range']

// True when the event (a key press, a paste, a right-click) belongs to a text field (or the code editor) rather than to the app
export function typing(e: Event): boolean {
  const el = e.target
  if (!(el instanceof HTMLElement)) return false
  if (el instanceof HTMLInputElement) return !NOT_TYPED.includes(el.type)
  return (
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable ||
    el.closest('.monaco-editor') !== null
  )
}

// A window that covers the app is open: the keys must not act on the charts behind it
export const modalOpen = (): boolean =>
  document.querySelector('.modal-backdrop, .ind-backdrop') !== null
