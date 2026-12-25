// Makes the pictures of the Windows installer from resources/logo.svg, with Electron itself (no image package):
//   build/installerSidebar.bmp (164x314, finish page) and build/installerHeader.bmp (150x57, other pages).
// NSIS only reads 24-bit BMP. Run from the project folder, app closed: npx electron tools/make-installer-art.mjs
import { app, BrowserWindow } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

const FONT = `@font-face { font-family: 'Lexend'; src: url('Lexend.ttf') format('truetype'); font-weight: 100 900; }
  html, body { margin: 0; overflow: hidden; }
  .name { font-family: 'Lexend', 'Segoe UI', sans-serif; font-weight: 700; letter-spacing: -0.02em; }`

const SIDEBAR = {
  file: 'installerSidebar.bmp',
  width: 164,
  height: 314,
  html: `<style>${FONT}
    body { width: 164px; height: 314px; display: flex; flex-direction: column; align-items: center;
      background: radial-gradient(circle at 50% 32%, #16233a 0%, #0b111e 70%); color: #e6edf3; }
    img { margin-top: 54px; width: 120px; height: 120px; filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.5)); }
    .name { margin-top: 14px; font-size: 25px; }
    .bar { margin-top: 10px; width: 56px; height: 3px; border-radius: 2px; background: linear-gradient(90deg, #00dcff, #27e7a5); }
    .tag { margin-top: 12px; font: 11px 'Segoe UI', sans-serif; color: #8b98ad; text-align: center; line-height: 1.45; }
  </style><img src="logo.svg"><div class="name">MyCharts</div><div class="bar"></div>
  <div class="tag">Local-first charting<br>Free data, no account</div>`
}

const HEADER = {
  file: 'installerHeader.bmp',
  width: 150,
  height: 57,
  html: `<style>${FONT}
    body { width: 150px; height: 57px; display: flex; align-items: center; gap: 8px; padding-left: 8px;
      box-sizing: border-box; background: #ffffff; color: #0b111e; }
    img { width: 40px; height: 40px; }
    .name { font-size: 19px; }
  </style><img src="logo.svg"><div class="name">MyCharts</div>`
}

// A page drawn in a hidden window, as a nativeImage of exactly width x height
async function render({ width, height, html }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mycharts-installer-'))
  fs.copyFileSync(path.join(root, 'resources/logo.svg'), path.join(dir, 'logo.svg'))
  fs.copyFileSync(path.join(root, 'resources/fonts/Lexend.ttf'), path.join(dir, 'Lexend.ttf'))
  const page = path.join(dir, 'page.html')
  fs.writeFileSync(page, `<!doctype html><html><body>${html}</body></html>`)
  const w = new BrowserWindow({
    width,
    height,
    show: false,
    frame: false,
    useContentSize: true,
    webPreferences: { offscreen: true }
  })
  // the first load of an offscreen window sometimes fails with ERR_FAILED: try again
  for (let tries = 3; ; tries--) {
    try {
      await w.loadFile(page)
      break
    } catch (e) {
      if (tries <= 1) throw e
    }
  }
  await w.webContents.executeJavaScript('document.fonts.ready.then(() => true)')
  await new Promise((r) => setTimeout(r, 300))
  const img = await w.webContents.capturePage({ x: 0, y: 0, width, height })
  w.destroy()
  fs.rmSync(dir, { recursive: true, force: true })
  return img.resize({ width, height, quality: 'best' })
}

// 24-bit bottom-up BMP from the BGRA pixels of a nativeImage
function bmp(img) {
  const { width, height } = img.getSize()
  const bgra = img.toBitmap()
  const rowSize = Math.ceil((width * 3) / 4) * 4
  const head = Buffer.alloc(54)
  head.write('BM', 0)
  head.writeUInt32LE(54 + rowSize * height, 2)
  head.writeUInt32LE(54, 10)
  head.writeUInt32LE(40, 14)
  head.writeInt32LE(width, 18)
  head.writeInt32LE(height, 22)
  head.writeUInt16LE(1, 26)
  head.writeUInt16LE(24, 28)
  head.writeUInt32LE(rowSize * height, 34)
  const rows = Array.from({ length: height }, (_, i) => {
    const y = height - 1 - i
    const row = Buffer.alloc(rowSize)
    Array.from({ length: width }, (_, x) => {
      const s = (y * width + x) * 4
      bgra.copy(row, x * 3, s, s + 3)
    })
    return row
  })
  return Buffer.concat([head, ...rows])
}

app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.disableHardwareAcceleration()
// each picture closes its window: stay alive until both are written
app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  try {
    for (const art of [SIDEBAR, HEADER]) {
      fs.writeFileSync(path.join(root, 'build', art.file), bmp(await render(art)))
    }
  } catch (e) {
    process.stderr.write(`Installer pictures failed: ${e}\n`)
    app.exit(1)
    return
  }
  process.stdout.write(
    'Installer pictures written: build/installerSidebar.bmp, build/installerHeader.bmp\n'
  )
  app.quit()
})
