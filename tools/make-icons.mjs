// Makes the app icons from resources/logo.svg, with Electron itself (no image package needed):
//   resources/icon.png (window, tray), build/icon.png and build/icon.ico (installer, exe, shortcuts).
// Run from the project folder, app closed: npx electron tools/make-icons.mjs
import { app, BrowserWindow } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]

// The logo drawn at 512 px in a hidden window, as a nativeImage
async function render(svgPath, size) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mycharts-icon-'))
  fs.copyFileSync(svgPath, path.join(dir, 'logo.svg'))
  const page = path.join(dir, 'page.html')
  fs.writeFileSync(
    page,
    `<html><body style="margin:0;overflow:hidden;background:transparent">` +
      `<img src="logo.svg" width="${size}" height="${size}" style="display:block"></body></html>`
  )
  const w = new BrowserWindow({
    width: size,
    height: size,
    show: false,
    frame: false,
    transparent: true,
    useContentSize: true,
    webPreferences: { offscreen: true }
  })
  await w.loadFile(page)
  await new Promise((r) => setTimeout(r, 300))
  const img = await w.webContents.capturePage({ x: 0, y: 0, width: size, height: size })
  w.destroy()
  fs.rmSync(dir, { recursive: true, force: true })
  return img
}

// An .ico file holding one PNG per size
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length)
  head.writeUInt16LE(0, 0)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(pngs.length, 4)
  let offset = head.length
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i
    head.writeUInt8(size >= 256 ? 0 : size, e)
    head.writeUInt8(size >= 256 ? 0 : size, e + 1)
    head.writeUInt16LE(1, e + 4)
    head.writeUInt16LE(32, e + 6)
    head.writeUInt32LE(data.length, e + 8)
    head.writeUInt32LE(offset, e + 12)
    offset += data.length
  })
  return Buffer.concat([head, ...pngs.map((p) => p.data)])
}

app.disableHardwareAcceleration()
app.whenReady().then(async () => {
  const master = await render(path.join(root, 'resources/logo.svg'), 512)
  const png512 = master.resize({ width: 512, height: 512, quality: 'best' }).toPNG()
  fs.writeFileSync(path.join(root, 'resources/icon.png'), png512)
  fs.writeFileSync(path.join(root, 'build/icon.png'), png512)
  const pngs = ICO_SIZES.map((size) => ({
    size,
    data: master.resize({ width: size, height: size, quality: 'best' }).toPNG()
  }))
  fs.writeFileSync(path.join(root, 'build/icon.ico'), ico(pngs))
  process.stdout.write('Icons written: resources/icon.png, build/icon.png, build/icon.ico\n')
  app.quit()
})
