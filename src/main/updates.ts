import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream, existsSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream } from 'node:stream/web'
import { app, net } from 'electron'
import { getAppSettings, setAppSettings } from './appSettings'
import { readJson, writeJson } from './jsonFile'
import { handle } from './rpc'
import { sendToWindow } from './window'
import { SOURCE_URL } from '../shared/project'
import { asRecord } from '../shared/values'
import { compareVersions, type UpdateStatus } from '../shared/updates'

// Updates: the list of the published versions, read once a day (unless turned off) or when the person asks; then, only
// when the person asks, the installer of the newest one, checked against the SHA-256 GitHub gives for it. Windows only: the macOS and Linux files are not signed, or not installed by
// the app, so their page is opened instead. The file comes from this repository and nowhere else.
// Not reachable from a browser (rpcAllow.ts).

const RELEASES = `${SOURCE_URL.replace('https://github.com/', 'https://api.github.com/repos/')}/releases?per_page=30`
const DOWNLOADS = `${SOURCE_URL}/releases/download/`.toLowerCase() // the case of the name differs in what GitHub answers
const PAGES = `${SOURCE_URL}/releases/`.toLowerCase()
const INSTALLER = /^MyCharts-[\d.]+-setup\.exe$/
const DOWNLOAD_TIMEOUT_MS = 30 * 60_000
const FILE = 'updates.json' // the last answer of GitHub: the notice is there at the next start without asking again
const DAY_MS = 24 * 3600_000
const TICK_MS = 3600_000
const FIRST_MS = 15_000 // after the start, which has better to do

interface Installer {
  name: string
  url: string
  size: number
  sha256: string
}
interface Release {
  version: string
  page: string
  installer: Installer | null
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(asRecord) : [])

function installerOf(assets: unknown): Installer | null {
  const found = list(assets)
    .map((a) => ({
      name: text(a.name),
      url: text(a.browser_download_url),
      size: Number(a.size),
      sha256: /^sha256:([0-9a-f]{64})$/.exec(text(a.digest))?.[1] ?? ''
    }))
    .find((a) => INSTALLER.test(a.name))
  return found && found.sha256 && found.size > 0 && found.url.toLowerCase().startsWith(DOWNLOADS)
    ? found
    : null
}

// Pre-releases count: every version is one until 1.0. Drafts are not in the public list
async function newestRelease(): Promise<Release | null> {
  const res = await net.fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' } })
  if (res.status === 403 || res.status === 429)
    throw new Error('GitHub received too many requests from this connection. Try again in an hour.')
  if (!res.ok) throw new Error(`GitHub does not give the list of versions (HTTP ${res.status}).`)
  const releases = list(await res.json())
    .filter((r) => r.draft !== true && text(r.html_url).toLowerCase().startsWith(PAGES))
    .map((r) => ({
      version: text(r.tag_name).replace(/^v/, ''),
      page: text(r.html_url),
      installer: installerOf(r.assets)
    }))
  return releases.sort((a, b) => compareVersions(b.version, a.version))[0] ?? null
}

type State = Omit<UpdateStatus, 'auto' | 'notify'>
const IDLE: State = {
  step: 'idle',
  version: null,
  page: null,
  installable: false,
  size: 0,
  received: 0,
  error: null
}
let status: State = IDLE
let release: Release | null = null
let file: string | null = null // the installer, downloaded and verified
let cancel: AbortController | null = null

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))

const view = (): UpdateStatus => {
  const auto = getAppSettings().updateCheck
  return { ...status, auto, notify: auto && status.version !== null }
}
const setStatus = (next: State): void => {
  status = next
  sendToWindow('updates:changed', view())
}
const busy = (): boolean => ['checking', 'downloading', 'ready'].includes(status.step)

const stateOf = (r: Release | null): State =>
  r && compareVersions(r.version, app.getVersion()) > 0
    ? {
        ...IDLE,
        step: 'found',
        version: r.version,
        page: r.page,
        installable: process.platform === 'win32' && r.installer !== null,
        size: r.installer?.size ?? 0
      }
    : { ...IDLE, step: 'current' }

async function look(): Promise<Release | null> {
  const newest = await newestRelease()
  writeJson(FILE, { checkedAt: Date.now(), release: newest })
  return newest
}

async function check(): Promise<UpdateStatus> {
  if (busy()) return view()
  setStatus({ ...IDLE, step: 'checking' })
  try {
    release = await look()
    setStatus(stateOf(release))
  } catch (e) {
    setStatus({ ...IDLE, error: message(e) })
  }
  return view()
}

// What the last check found, unless this version is that one
function restore(): void {
  const saved = asRecord(asRecord(readJson(FILE)).release)
  const [version, page] = [text(saved.version), text(saved.page)]
  if (compareVersions(version, app.getVersion()) <= 0 || !page.toLowerCase().startsWith(PAGES))
    return
  const kept = asRecord(saved.installer)
  const asset = {
    name: kept.name,
    browser_download_url: kept.url,
    size: kept.size,
    digest: `sha256:${text(kept.sha256)}`
  }
  release = { version, page, installer: installerOf([asset]) }
  status = stateOf(release)
}

// Nothing is said when it fails (no connection, offline): the next hour tries again
async function checkDaily(): Promise<void> {
  const age = Date.now() - Number(asRecord(readJson(FILE)).checkedAt ?? 0)
  if (!getAppSettings().updateCheck || busy() || (age >= 0 && age < DAY_MS)) return
  const newest = await look().catch(() => undefined)
  if (newest === undefined || busy()) return // the person started something meanwhile
  release = newest
  setStatus(stateOf(newest))
}

function setAuto(on: boolean): UpdateStatus {
  setAppSettings({ updateCheck: on })
  sendToWindow('updates:changed', view())
  if (on) void checkDaily()
  return view()
}

async function fetchInstaller(from: Installer, signal: AbortSignal): Promise<string> {
  const folder = join(app.getPath('temp'), `${app.getName()}-update`)
  await rm(folder, { recursive: true, force: true }) // an earlier download
  await mkdir(folder, { recursive: true })
  const res = await net.fetch(from.url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)])
  })
  if (!res.ok || !res.body) throw new Error(`The download was refused (HTTP ${res.status}).`)
  const path = join(folder, from.name)
  const hash = createHash('sha256')
  const count = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      hash.update(chunk)
      status = { ...status, received: status.received + chunk.length }
      done(null, chunk)
    }
  })
  try {
    await pipeline(Readable.fromWeb(res.body as ReadableStream), count, createWriteStream(path), {
      signal
    })
    if (hash.digest('hex') !== from.sha256)
      throw new Error('The downloaded file is not the published one. It was deleted: try again.')
  } catch (e) {
    await rm(folder, { recursive: true, force: true })
    throw e
  }
  return path
}

// Answers at once: the window asks for the progress
function download(): UpdateStatus {
  const installer = release?.installer
  if (status.step !== 'found' || !status.installable || !installer) return view()
  const found = { ...status, received: 0, error: null }
  const abort = new AbortController()
  cancel = abort
  setStatus({ ...found, step: 'downloading' })
  fetchInstaller(installer, abort.signal)
    .then((path) => {
      file = path
      setStatus({ ...status, step: 'ready' })
    })
    .catch((e: unknown) => {
      setStatus({ ...found, error: abort.signal.aborted ? null : message(e) })
    })
  return view()
}

// The installer starts once the app has closed and written everything. "--updated": it keeps the folder of the install,
// asks nothing, and never offers to erase the data; its last page starts the new version.
function install(): UpdateStatus {
  const path = file
  if (status.step !== 'ready' || !path) return view()
  if (!app.isPackaged) {
    setStatus({ ...status, error: 'Only the installed app can update itself.' })
    return view()
  }
  if (!existsSync(path)) {
    setStatus({ ...IDLE, error: 'The downloaded file is gone. Check for updates again.' })
    return view()
  }
  app.once('quit', () => spawn(path, ['--updated'], { detached: true, stdio: 'ignore' }).unref())
  app.quit()
  return view()
}

export function registerUpdates(): void {
  restore()
  setTimeout(() => void checkDaily(), FIRST_MS)
  setInterval(() => void checkDaily(), TICK_MS)
  handle('updates:status', (): UpdateStatus => view())
  handle('updates:check', (): Promise<UpdateStatus> => check())
  handle('updates:download', (): UpdateStatus => download())
  handle('updates:cancel', (): void => cancel?.abort())
  handle('updates:auto', (_event, on: unknown): UpdateStatus => setAuto(on === true))
  handle('updates:install', (): UpdateStatus => install())
}
