import { BrowserWindow, ipcMain } from 'electron'
import splashPage from '../../resources/splash.html?asset'
import icon from '../../resources/icon.png?asset'

// Splash screen: the logo and the name, shown at once while the main window loads hidden behind it. The window
// appears when its page says the profile is applied and drawn ('app:ready'), and not before MIN_MS, so the splash
// does not just flash by. If the page never says it (an error), the window appears after MAX_MS anyway.
const MIN_MS = 1500
const MAX_MS = 10000

export function showWithSplash(main: BrowserWindow, show: () => void): void {
  const started = Date.now()
  const splash = new BrowserWindow({
    width: 360,
    height: 260,
    frame: false,
    resizable: false,
    movable: false,
    show: false,
    center: true,
    skipTaskbar: true,
    backgroundColor: '#0b111e',
    icon,
    webPreferences: { sandbox: true }
  })
  splash.once('ready-to-show', () => {
    if (!splash.isDestroyed() && !main.isVisible()) splash.show()
  })
  void splash.loadFile(splashPage)

  let done = false
  const finish = (): void => {
    if (done) return
    done = true
    ipcMain.removeListener('app:ready', onReady)
    clearTimeout(fallback)
    setTimeout(
      () => {
        if (!main.isDestroyed()) show()
        if (!splash.isDestroyed()) splash.destroy()
      },
      Math.max(0, MIN_MS - (Date.now() - started))
    )
  }
  const onReady = (e: Electron.IpcMainEvent): void => {
    if (e.sender === main.webContents) finish()
  }
  ipcMain.on('app:ready', onReady)
  const fallback = setTimeout(finish, MAX_MS)
  main.once('closed', () => {
    if (!splash.isDestroyed()) splash.destroy()
  })
}
