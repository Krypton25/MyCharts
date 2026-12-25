import type { BrowserWindow } from 'electron'

// The desktop window (never the splash screen nor a web client), for whoever has to show it or to tell it something

let win: BrowserWindow | null = null
let open: () => void = () => undefined // makes the window (index.ts)
let starting = false // the splash screen is up

export const setOpener = (fn: () => void): void => {
  open = fn
}
export function setMainWindow(w: BrowserWindow): void {
  win = w
  w.on('closed', () => {
    if (win !== w) return
    win = null
    starting = false
  })
}
export const mainWindow = (): BrowserWindow | null => (win && !win.isDestroyed() ? win : null)

// From the tray icon, the dock, a notification, or a second start of the app
export function showMainWindow(): void {
  const w = mainWindow()
  if (!w) return open() // macOS: the app outlives its window
  if (starting) return // it shows itself once its page is drawn
  if (w.isMinimized()) w.restore()
  w.show()
  w.focus()
}
export const setStarting = (value: boolean): void => {
  starting = value
}

// An event for the desktop window only (the Agent panel, the server, the alerts)
export function sendToWindow(channel: string, payload: unknown): void {
  mainWindow()?.webContents.send(channel, payload)
}
