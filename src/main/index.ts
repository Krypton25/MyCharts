import {
  app,
  dialog,
  shell,
  session,
  BrowserWindow,
  ipcMain,
  Menu,
  Tray,
  nativeImage
} from 'electron'
import { join } from 'path'
import icon from '../../resources/icon.png?asset'
import { registerIpc } from './ipc'
import { setMainWindow, setOpener, setStarting, showMainWindow } from './window'
import { getAppSettings, HIDDEN_START_ARG } from './appSettings'
import { installNetGate, setOnline } from './netGate'
import { EDITION } from '../shared/edition'
import { showWithSplash } from './splash'
import { logUncaughtErrors } from './errorLog'
import { sanitizeBarHeight, TAB_BAR_H } from '../shared/titleBar'

const isWebUrl = (url: string): boolean => /^https?:\/\//i.test(url)

const isMac = process.platform === 'darwin'
const ALLOWED = new Set(['clipboard-sanitized-write', 'clipboard-read', 'fullscreen'])

// The window has no system title bar: the tab bar of the page takes its place. Windows and Linux draw their buttons
// over its right end (Window Controls Overlay, coloured like the theme); macOS keeps its traffic lights at the left,
// centred in the bar (the page leaves room for them: env(titlebar-area-x) in panels.css).
const trafficLights = (height: number): Electron.Point => ({
  x: 12,
  y: Math.round((height - 14) / 2)
})
const titleBarOptions = (): Electron.BrowserWindowConstructorOptions =>
  isMac
    ? {
        titleBarStyle: 'hidden',
        titleBarOverlay: { height: TAB_BAR_H },
        trafficLightPosition: trafficLights(TAB_BAR_H)
      }
    : {
        titleBarStyle: 'hidden',
        titleBarOverlay: { color: '#0f1115', symbolColor: '#d1d4dc', height: TAB_BAR_H }
      }

// Windows / Linux: no application menu (the hidden default one took Alt+F / Alt+E... before the page saw them).
// macOS needs one: without an Edit menu, Cmd+C / Cmd+V / Cmd+X / Cmd+A do nothing in text fields, and Cmd+Q / Cmd+H
// live in the app menu. Undo / redo are left out: Cmd+Z is the app's own undo (drawings), App.tsx sends it to a text
// field when one has the focus.
function applicationMenu(): Menu | null {
  if (!isMac) return null
  return Menu.buildFromTemplate([
    { role: 'appMenu' },
    {
      label: 'Edit',
      submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }]
    },
    // not the 'windowMenu' role: its Close item takes Cmd+W, which closes a chart tab here (App.tsx)
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'togglefullscreen' }]
    }
  ])
}

// Optional tray mode: closing the window hides it and the app keeps running (alerts keep being checked).
// Off by default. The tray icon exists only while the mode is on.
let tray: Tray | null = null
let quitting = false
let hiddenStart = false // started with the session (Settings > System)

function syncTray(): void {
  const wanted = getAppSettings().trayMode
  if (wanted && !tray) {
    tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 16, height: 16 }))
    tray.setToolTip(EDITION.name)
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: `Open ${EDITION.name}`, click: showMainWindow },
        { type: 'separator' },
        { label: 'Quit', click: () => app.quit() }
      ])
    )
    if (!isMac) tray.on('click', showMainWindow) // macOS opens the menu at a click
  } else if (!wanted && tray) {
    tray.destroy()
    tray = null
  }
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1400, // size when the window is restored from maximized
    height: 900,
    minWidth: 800,
    minHeight: 500,
    show: false,
    autoHideMenuBar: true,
    icon, // taskbar / Linux window icon (the installed app also gets build/icon.ico, the macOS one build/icon.png)
    ...titleBarOptions(),
    backgroundColor: '#0f1115',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true
    }
  })
  setMainWindow(mainWindow)

  // No application menu: the hidden default menu (File, Edit, View, Window, Help) took Alt+F / Alt+E / Alt+V / Alt+W /
  // Alt+H as menu keys before the page saw them. What it gave that we still want is put back here.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    const key = input.key.toLowerCase()
    const devTools = (input.control || input.meta) && input.shift && key === 'i'
    if (devTools || (!app.isPackaged && key === 'f12')) {
      mainWindow.webContents.toggleDevTools()
      event.preventDefault()
    } else if (key === 'f11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen())
      event.preventDefault()
    }
  })

  mainWindow.on('close', (e) => {
    if (getAppSettings().trayMode && !quitting) {
      e.preventDefault()
      mainWindow.hide()
    }
  })

  // Opens maximized (taskbar still visible; F11 is full screen), once the page is drawn: the splash screen until then
  // Started with the session and tray mode on: the window stays hidden (maximize() would show it), the tray icon
  // brings it up
  if (!(hiddenStart && getAppSettings().trayMode)) {
    setStarting(true)
    showWithSplash(mainWindow, () => {
      setStarting(false)
      mainWindow.maximize()
      mainWindow.show()
    })
  } else mainWindow.once('show', () => mainWindow.maximize())
  // the buttons of the system over the tab bar: colours of the theme (App.tsx), height of the bar (TabBar.tsx). Each
  // message holds one of the two: the other one is kept
  const overlay: Electron.TitleBarOverlay = { height: TAB_BAR_H }
  const onTitleBar = (
    e: Electron.IpcMainEvent,
    c: { color?: unknown; symbolColor?: unknown; height?: unknown }
  ): void => {
    const hex = (v: unknown): string | undefined =>
      typeof v === 'string' && /^#[0-9a-f]{3,8}$|^rgba?\([\d\s.,%]+\)$/i.test(v.trim())
        ? v.trim()
        : undefined
    if (e.sender !== mainWindow.webContents || mainWindow.isDestroyed()) return
    overlay.color = hex(c?.color) ?? overlay.color
    overlay.symbolColor = hex(c?.symbolColor) ?? overlay.symbolColor
    overlay.height = sanitizeBarHeight(c?.height) ?? overlay.height
    // macOS keeps its own traffic lights: there is no overlay to colour, they are only centred again
    if (isMac) mainWindow.setWindowButtonPosition(trafficLights(overlay.height ?? TAB_BAR_H))
    else mainWindow.setTitleBarOverlay(overlay)
  }
  ipcMain.on('app:titleBar', onTitleBar)
  mainWindow.on('closed', () => ipcMain.removeListener('app:titleBar', onTitleBar))

  // Links open in the browser, web addresses only: a file:// or another protocol handler of Windows given to
  // openExternal can start a program (a link in a news item or a script must never do that)
  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (isWebUrl(details.url)) void shell.openExternal(details.url)
    return { action: 'deny' }
  })
  // The window never leaves the app's own page: another page would get window.api (the preload) with it
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const page = (u: string): string => u.split(/[?#]/)[0]
    const here = new URL(mainWindow.webContents.getURL()).origin
    if (page(url) === page(mainWindow.webContents.getURL())) return // a reload
    if (here !== 'null' && new URL(url).origin === here) return // the dev server (file:// pages have no origin)
    event.preventDefault()
    if (isWebUrl(url)) void shell.openExternal(url)
  })

  // The process of the page ended (out of memory, a driver): the page is loaded again; when that does not hold, the
  // person decides
  let lastCrash = 0
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit' || quitting) return
    console.error('[window] the page stopped:', details.reason, details.exitCode)
    const again = Date.now() - lastCrash < 30_000
    lastCrash = Date.now()
    if (!again) return mainWindow.webContents.reload()
    void dialog
      .showMessageBox(mainWindow, {
        type: 'error',
        message: 'The page of MyCharts stopped twice in a row.',
        detail: `Reason: ${details.reason}`,
        buttons: ['Reload', 'Quit']
      })
      .then(({ response }) => (response === 0 ? mainWindow.webContents.reload() : app.quit()))
  })

  hiddenStart = false // a window opened later in the session is asked for by the person

  // electron-vite's dev server in development, the built page otherwise
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// Same data folder in dev (package name) and packaged (productName): %APPDATA%\MyCharts on Windows,
// ~/Library/Application Support/MyCharts on macOS, ~/.config/MyCharts on Linux.
// MYCHARTS_DATA_DIR: another folder (a test instance next to the real app, without touching its profiles or cache).
app.setPath(
  'userData',
  process.env.MYCHARTS_DATA_DIR || join(app.getPath('appData'), EDITION.dataFolder)
)

// One app per data folder: two would write over each other's preferences. A second start brings the first one up.
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', showMainWindow)
  void app.whenReady().then(start)
} else {
  console.info('MyCharts is already running on this data folder.')
  app.quit()
}

function start(): void {
  // macOS gives no argument to a login item, it says how the app was opened
  hiddenStart =
    process.argv.includes(HIDDEN_START_ARG) ||
    (isMac && app.getLoginItemSettings().wasOpenedAtLogin)
  installNetGate()
  setOnline(getAppSettings().online)
  registerIpc()
  Menu.setApplicationMenu(applicationMenu()) // see before-input-event in createWindow
  // Windows only: groups the notifications and the taskbar entry under the app (= appId of electron-builder.yml)
  if (process.platform === 'win32')
    app.setAppUserModelId(app.isPackaged ? EDITION.appId : process.execPath)
  // The page asks for nothing else (camera, location...)
  session.defaultSession.setPermissionRequestHandler((_contents, permission, answer) =>
    answer(ALLOWED.has(permission))
  )
  session.defaultSession.setPermissionCheckHandler((_contents, permission) =>
    ALLOWED.has(permission)
  )

  app.on('before-quit', () => {
    quitting = true
  })
  syncTray()
  // the setting is changed from the window: show or remove the tray icon at once
  ipcMain.on('app:syncTray', syncTray)

  setOpener(createWindow)
  createWindow()
  logUncaughtErrors() // from here on: an error before the window is still shown, or the app would just not open
  app.on('activate', showMainWindow) // macOS: click on the dock icon
}

// macOS: the app and its menu bar stay until Cmd + Q
app.on('window-all-closed', () => {
  if (!isMac) app.quit()
})
