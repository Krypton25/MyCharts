import { app } from 'electron'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'http'
import { createHash, randomBytes, timingSafeEqual } from 'crypto'
import { execFile, spawn, type ChildProcess } from 'child_process'
import { existsSync } from 'fs'
import { readdir, readFile } from 'fs/promises'
import { request as httpRequest } from 'http'
import { isIP } from 'net'
import { networkInterfaces } from 'os'
import { extname, join, resolve } from 'path'
import { promisify } from 'util'
import { createGunzip, createGzip, gzip } from 'zlib'
import { readJson, writeJson } from '../jsonFile'
import { decrypt, encrypt } from '../secret'
import { callRemote } from '../rpc'
import { addRemoteCall } from './remoteLog'
import { setRemoteScriptsReader } from '../indicators/scriptTrust'
import { agentOf } from '../agent/state'
import { handleMcp } from '../agent/mcp'
import { llmsText } from '../agent/llms'
import { addSink, syncEpoch } from '../sync'
import { WEB_EVENTS } from '../../shared/sync'
import { isTimeframeName } from '../../shared/timeframes'
import { forgetSignInCodes, takeSignInCode } from './signInCodes'
import { NotKept, keepCandles, rememberCandles, wholeRun } from './keptCandles'
import { packRows } from '../../shared/wireRows'
import type { IndicatorRunRequest } from '../../shared/indicators'
import type {
  CandlesRequest,
  CandlesResponse,
  ProviderInfo,
  SymbolSearchRequest,
  SymbolSearchResponse
} from '../../shared/types'
import type { QuotesRequest, QuotesResponse } from '../../shared/watchlists'
import {
  SERVER_DEFAULT_PORT,
  type ServerAddress,
  type ServerBind,
  type ServerSettingsView,
  type ServerStatus,
  type TailscaleHttps,
  type TunnelState
} from '../../shared/server'
import { asRecord, errorText } from '../../shared/values'
import { forgetDevices } from '../push/push'

// Local server: the same data the window reads, as JSON over HTTP, for the other devices of the same person.
//
//   · `/` serves the web client: the window's own React UI, whose window.api talks to POST /api/rpc (the same
//     handlers as the window's IPC, allow list in rpcAllow.ts) and listens to GET /api/events (Server-Sent Events).
//     Writes to the profile follow docs/sync.md (revisions, stale writes refused, changes pushed to everyone).
//   · The GET routes below stay for light clients (a widget, a script).
//   · Every /api/ route except /api/health needs the token: `Authorization: Bearer <token>` (or ?token= for a
//     quick test in a browser). 256 random bits, kept encrypted by the system like the API keys (safeStorage:
//     DPAPI on Windows, Keychain on macOS, the keyring on Linux).
//   · Off by default. "lan" listens on every network card (home network, and Tailscale when it runs: its
//     100.x address is a network card too); "local" only on this PC, for a tunnel (cloudflared) that comes in
//     through 127.0.0.1. No port is ever opened on the router by the app.
//   · Every request goes through the same cache as the window, so a phone does not cost extra Equities / Binance
//     calls beyond what a chart would.
//
// The routes are described in docs/server.md.

export interface ServerDeps {
  providers: () => ProviderInfo[]
  candles: (req: CandlesRequest) => Promise<CandlesResponse>
  search: (req: SymbolSearchRequest) => Promise<SymbolSearchResponse>
  quotes: (req: QuotesRequest) => Promise<QuotesResponse>
  prefs: () => Record<string, unknown> // preferences of the active profile
  profileName: () => string | null
}

const MAX_QUOTES = 100
const RATE_PER_SEC = 60 // per client address (the web client opens with a burst: quotes, candles, indicators…)
const MAX_BODY = 4 * 1024 * 1024 // POST /api/rpc (a preference is at most 2 million characters)
const MAX_DRAINED = 4 * MAX_BODY // a body too large is read to its end, up to here, so that the answer gets through
const MAX_UNSENT = 4 * 1024 * 1024 // events waiting for a page that no longer reads: its stream is closed
const PING_MS = 20_000 // keeps the event streams open through proxies and phones
const FAIL_LIMIT = 10 // bad tokens from one address within FAIL_WINDOW_MS: that address waits
const FAIL_WINDOW_MS = 10 * 60_000
const TOO_MANY_BAD = 'Too many bad tokens: wait a few minutes'

// ---------- Settings (server-settings.json next to the profiles) ----------
interface Stored extends ServerSettingsView {
  token: string // encrypted (secret.ts); '' until one is needed
}
const DEFAULTS: ServerSettingsView = {
  enabled: false,
  port: SERVER_DEFAULT_PORT,
  bind: 'lan',
  remoteScripts: true,
  tunnel: 'none'
}
let stored: Stored | null = null
const FILE = 'server-settings.json'
const isPort = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1024 && v <= 65535

function load(): Stored {
  if (stored) return stored
  const raw = asRecord(readJson(FILE))
  stored = {
    enabled: raw.enabled === true,
    port: isPort(raw.port) ? raw.port : DEFAULTS.port,
    bind: raw.bind === 'local' ? 'local' : 'lan',
    remoteScripts: raw.remoteScripts !== false,
    tunnel: raw.tunnel === 'cloudflare' ? 'cloudflare' : 'none',
    token: typeof raw.token === 'string' ? raw.token : ''
  }
  return stored
}
const save = (): boolean => writeJson(FILE, load())
const view = (s: Stored): ServerSettingsView => ({
  enabled: s.enabled,
  port: s.port,
  bind: s.bind,
  remoteScripts: s.remoteScripts,
  tunnel: s.tunnel
})

// The token, read once: the system keyring may ask the person something. One it refuses to give back is never replaced
// on its own, every device would be disconnected without a word.
let token: string | null = null
let tokenError: string | undefined
export function serverToken(retry = false): string {
  if (token !== null || (tokenError && !retry)) return token ?? ''
  const kept = load().token
  if (!kept) return regenerateToken()
  token = decrypt(kept)
  tokenError =
    token === null
      ? 'The system did not give the token back: the other devices are refused. New makes another one.'
      : undefined
  return token ?? ''
}

// ---------- State ----------
let deps: ServerDeps | null = null
let server: Server | null = null
let listenError: string | undefined
let requests = 0
const seen = new Map<string, number>() // client address -> last good request
const CLIENT_RECENT_MS = 10 * 60_000
const isRecent = (at: number | undefined): boolean =>
  at !== undefined && Date.now() - at < CLIENT_RECENT_MS
const buckets = new Map<string, { tokens: number; at: number }>()
const failures = new Map<string, number[]>()
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())
export function onServerStatus(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

// ---------- Tunnels ----------
let cloudflared: ChildProcess | null = null
let cloudflare: TunnelState = { installed: false }
let tailscale: TunnelState = { installed: false }

// Usual install places, tried when the program is not on the PATH (an app started from the Finder or a desktop
// launcher does not get the PATH of a terminal: Homebrew's folders are missing on macOS)
const UNIX_BINS = ['/usr/local/bin', '/opt/homebrew/bin', '/usr/bin', '/snap/bin']
const KNOWN_PATHS: Partial<Record<NodeJS.Platform, Record<string, string[]>>> = {
  win32: {
    tailscale: ['C:\\Program Files\\Tailscale\\tailscale.exe'],
    cloudflared: [
      'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
      'C:\\Program Files\\cloudflared\\cloudflared.exe'
    ]
  },
  darwin: {
    tailscale: [
      '/Applications/Tailscale.app/Contents/MacOS/Tailscale',
      ...UNIX_BINS.map((d) => `${d}/tailscale`)
    ],
    cloudflared: UNIX_BINS.map((d) => `${d}/cloudflared`)
  },
  linux: {
    tailscale: UNIX_BINS.map((d) => `${d}/tailscale`),
    cloudflared: UNIX_BINS.map((d) => `${d}/cloudflared`)
  }
}
function run(cmd: string, args: string[], timeout = 4000): Promise<{ ok: boolean; out: string }> {
  return new Promise((resolve) => {
    try {
      execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout, stderr) =>
        resolve({ ok: !err, out: `${stdout}${stderr}` })
      )
    } catch {
      resolve({ ok: false, out: '' })
    }
  })
}
// The program as typed (it is on the PATH) or at its usual install place on this system
async function locate(name: string, probe: string[]): Promise<string | null> {
  for (const cmd of [name, ...(KNOWN_PATHS[process.platform]?.[name] ?? [])]) {
    if (cmd !== name && !existsSync(cmd)) continue
    const r = await run(cmd, probe)
    if (r.ok || r.out.length > 0) return cmd
  }
  return null
}

// Installs Tailscale with winget (Windows). The command is fixed: nothing typed by the user is ever added to it.
export const TAILSCALE_INSTALL_CMD =
  'winget install --id Tailscale.Tailscale -e --silent --accept-package-agreements --accept-source-agreements'
export async function installTailscale(): Promise<{ ok: boolean; message: string }> {
  if (process.platform !== 'win32')
    return { ok: false, message: 'Automatic install is only offered on Windows (winget).' }
  const r = await run('winget', TAILSCALE_INSTALL_CMD.split(' ').slice(1), 5 * 60_000)
  await detectTunnels()
  const lines = r.out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^[-\\|/\s]+$/.test(l))
  return {
    ok: r.ok && tailscale.installed,
    message: (lines[lines.length - 1] ?? (r.ok ? 'Done' : 'winget did not answer')).slice(0, 200)
  }
}

// Private https address: `tailscale serve` gives the page a certificate and passes it to this server, for the devices of
// the tailnet only. Set up on request (Server popover), never over something else already served there.
// Tailscale only takes the encryption off and passes the connection on (`--tls-terminated-tcp`). Its full web server, used
// by v3.176, talks HTTP/2: the browser then keeps one connection for everything, and Firefox held on to it once dead (a
// phone changing network) until it was restarted. With separate connections a new one is opened after a few seconds.
const HTTPS_PORT = 443
const servedHere = (port: number): string => `127.0.0.1:${port}`
const serveArgs = (port: number): string[] => [
  'serve',
  '--bg',
  `--tls-terminated-tcp=${HTTPS_PORT}`,
  `tcp://${servedHere(port)}`
]
let httpsOldWay = false // the address of v3.176, changed at start-up

async function httpsState(ts: string, hasCertificates: boolean): Promise<TailscaleHttps> {
  const r = await run(ts, ['serve', 'status', '--json'])
  const here = servedHere(load().port)
  let taken = false
  let ours = false
  httpsOldWay = false
  try {
    const { TCP, Web } = asRecord(JSON.parse(r.out) as unknown)
    const port = asRecord(asRecord(TCP)[HTTPS_PORT])
    const site = Object.entries(asRecord(Web)).find(([at]) => at.endsWith(`:${HTTPS_PORT}`))
    const pages = Object.entries(asRecord(asRecord(site?.[1]).Handlers))
    httpsOldWay =
      pages.length === 1 && pages[0][0] === '/' && asRecord(pages[0][1]).Proxy === `http://${here}`
    ours = httpsOldWay || (port.TCPForward === here && typeof port.TerminateTLS === 'string')
    taken = Object.keys(port).length > 0 || pages.length > 0
  } catch {
    // nothing served, or a version that says it otherwise
  }
  if (ours) return hasCertificates ? 'on' : 'needsAccount'
  if (taken) return 'taken'
  return hasCertificates ? 'off' : 'needsAccount'
}

export const tailscaleHttpsUrl = (): string | undefined =>
  tailscale.running && tailscale.https === 'on' && tailscale.url
    ? `https://${tailscale.url}`
    : undefined

export const tailscaleHttpsCmd = (): string => `tailscale ${serveArgs(load().port).join(' ')}`

export async function setTailscaleHttps(on: boolean): Promise<{ ok: boolean; message: string }> {
  await detectTunnels()
  const { path, https } = tailscale
  if (!path || https !== (on ? 'off' : 'on'))
    return { ok: https === (on ? 'on' : 'off'), message: '' }
  // --bg: kept by Tailscale itself, restarts included
  const args = on
    ? serveArgs(load().port)
    : ['serve', `--${httpsOldWay ? 'https' : 'tls-terminated-tcp'}=${HTTPS_PORT}`, 'off']
  const r = await run(path, args, 20_000)
  await detectTunnels()
  const ok = tailscale.https === (on ? 'on' : 'off')
  return { ok, message: ok ? '' : r.out.trim().slice(0, 300) || 'Tailscale did not answer' }
}

// The port of the server changed, or the address is still served the old way
async function moveHttps(): Promise<void> {
  const { path } = tailscale
  if (path) {
    if (httpsOldWay) await run(path, ['serve', `--https=${HTTPS_PORT}`, 'off'], 20_000)
    await run(path, serveArgs(load().port), 20_000)
  }
  await detectTunnels()
}

export async function detectTunnels(): Promise<void> {
  const ts = await locate('tailscale', ['version'])
  if (!ts) tailscale = { installed: false }
  else {
    const st = await run(ts, ['status', '--json'])
    try {
      const j = JSON.parse(st.out) as {
        BackendState?: string
        Self?: { DNSName?: string; TailscaleIPs?: string[] }
        CertDomains?: string[] | null
      }
      const ip = j.Self?.TailscaleIPs?.find((a) => a.includes('.'))
      tailscale = {
        installed: true,
        path: ts,
        running: j.BackendState === 'Running',
        ip,
        https: await httpsState(ts, (j.CertDomains ?? []).length > 0),
        url: j.Self?.DNSName ? j.Self.DNSName.replace(/\.$/, '') : undefined
      }
    } catch {
      tailscale = {
        installed: true,
        path: ts,
        running: false,
        error: st.out.trim().split('\n')[0]?.slice(0, 160)
      }
    }
  }
  const cf = await locate('cloudflared', ['--version'])
  cloudflare = cf ? { ...cloudflare, installed: true, path: cf } : { installed: false }
  // at start-up the server listens before the program is found
  if (server?.listening && load().tunnel === 'cloudflare') startCloudflare(load().port)
  emit()
}

function startCloudflare(port: number): void {
  const path = cloudflare.path
  if (cloudflared || !cloudflare.installed || !path) return
  cloudflare = { ...cloudflare, running: true, url: undefined, error: undefined }
  // Quick tunnel: a random https://….trycloudflare.com address, no account, gone when it stops
  const child = spawn(path, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], {
    windowsHide: true
  })
  cloudflared = child
  const read = (buf: Buffer): void => {
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(buf.toString())
    if (m && cloudflare.url !== m[0]) {
      cloudflare = { ...cloudflare, url: m[0] }
      emit()
    }
  }
  child.stdout?.on('data', read)
  child.stderr?.on('data', read)
  // a tunnel already replaced (port changed, off and on again) says nothing about the one that runs now
  child.on('error', (e) => {
    if (cloudflared !== child) return
    cloudflare = { ...cloudflare, running: false, error: e.message }
    cloudflared = null
    emit()
  })
  child.on('exit', (code) => {
    if (cloudflared !== child) return
    cloudflare = {
      ...cloudflare,
      running: false,
      url: undefined,
      error: code ? `cloudflared stopped (${code})` : undefined
    }
    cloudflared = null
    emit()
  })
  emit()
}
function stopCloudflare(): void {
  if (!cloudflared) return
  try {
    cloudflared.kill()
  } catch {
    // already gone
  }
  cloudflared = null
  cloudflare = { ...cloudflare, running: false, url: undefined }
}

// ---------- HTTP ----------
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, JSON_HEADERS)
  res.end(JSON.stringify(body))
}

// Gzip: a phone on mobile data / Tailscale is far slower than the PC. Plain http, so browsers offer gzip (not br).
const gzipAsync = promisify(gzip)
const GZIP_MIN = 1024 // smaller answers go as they are
const acceptsGzip = (req: IncomingMessage): boolean =>
  /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))

// The answers of the API (candles, indicator plots…): gzipped when the client accepts it (JSON shrinks 5–10×)
async function sendJson(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  body: unknown
): Promise<void> {
  const text = JSON.stringify(body)
  if (text.length < GZIP_MIN || !acceptsGzip(req)) {
    res.writeHead(status, JSON_HEADERS)
    res.end(text)
    return
  }
  const zipped = await gzipAsync(text)
  res.writeHead(status, { ...JSON_HEADERS, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' })
  res.end(zipped)
}

// ---------- Web client: static files (built app) or the dev server (npm run dev) ----------
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8'
}
const WEB_ROOT = resolve(join(__dirname, '../renderer'))
const COMPRESSIBLE = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.svg',
  '.map',
  '.wasm',
  '.ttf'
])
const zippedFiles = new Map<string, Buffer>() // the built files do not change while the app runs: gzipped once

// The built files, by their exact address: nothing else of the disk can be asked for, and on Windows "App.JS" is not a
// second file to keep in memory
let builtFiles: Promise<Set<string>> | undefined
const listFiles = async (dir: string, base = ''): Promise<string[]> =>
  (
    await Promise.all(
      (await readdir(dir, { withFileTypes: true })).map((e) =>
        e.isDirectory() ? listFiles(join(dir, e.name), `${base}${e.name}/`) : [base + e.name]
      )
    )
  ).flat()
const isBuilt = async (name: string): Promise<boolean> => {
  builtFiles ??= listFiles(WEB_ROOT).then((names) => new Set(names))
  return (await builtFiles).has(name)
}

// The page signs in and reads the profile before it asks for the app's main script (main.tsx), the heaviest file: on a
// slow network one waited for the other. The page names it from the start, so both come together. The browser only: the
// desktop window reads the same page from the disk.
let mainScript: Promise<string | undefined> | undefined
async function pageForBrowser(html: Buffer): Promise<Buffer> {
  mainScript ??= readdir(join(WEB_ROOT, 'assets')).then(
    (names) => names.find((n) => /^App-[\w-]+\.js$/.test(n)),
    () => undefined
  )
  const name = await mainScript
  if (!name) return html
  const link = `<link rel="modulepreload" crossorigin href="./assets/${name}" />`
  return Buffer.from(html.toString('utf8').replace('</head>', `${link}</head>`), 'utf8')
}

async function serveStatic(url: URL, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const dev = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && dev) return proxyDev(dev, url, req, res)
  let rel = '/'
  try {
    rel = decodeURIComponent(url.pathname)
  } catch {
    // malformed: the page itself
  }
  const name = extname(rel) ? rel.slice(1) : 'index.html' // the app has a single page
  const file = join(WEB_ROOT, name)
  try {
    if (!(await isBuilt(name))) return send(res, 404, { ok: false, error: 'Not found' })
    const ext = extname(file).toLowerCase()
    const zip = COMPRESSIBLE.has(ext) && acceptsGzip(req)
    let body = zip ? zippedFiles.get(file) : undefined
    if (!body) {
      body = await readFile(file)
      if (ext === '.html') body = await pageForBrowser(body)
      if (zip) {
        body = await gzipAsync(body)
        zippedFiles.set(file, body)
      }
    }
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Cache-Control': name.startsWith('assets/') ? 'max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY', // no other site may show the app in a frame (clickjacking)
      'Referrer-Policy': 'no-referrer', // the address may still hold ?token= on the first visit
      ...(COMPRESSIBLE.has(ext) ? { Vary: 'Accept-Encoding' } : {}),
      ...(zip ? { 'Content-Encoding': 'gzip' } : {})
    })
    res.end(body)
  } catch {
    send(res, 404, { ok: false, error: 'Not found' })
  }
}

// npm run dev: the page comes from Vite's dev server (hot reload does not reach the browser: reload by hand). It is
// hundreds of separate modules: the validators go through so that a reload gets "304 not modified" for the unchanged
// ones, and the text is gzipped on the way.
const FORWARDED_HEADERS = ['accept', 'if-none-match', 'if-modified-since']
function proxyDev(base: string, url: URL, req: IncomingMessage, res: ServerResponse): void {
  const target = new URL(base)
  target.pathname = url.pathname // set apart: joined as text, "//other.host/x" would leave for another host
  target.search = url.search
  const headers: Record<string, string> = {}
  for (const h of FORWARDED_HEADERS) {
    const v = req.headers[h]
    if (typeof v === 'string') headers[h] = v
  }
  const up = httpRequest(target, { method: 'GET', headers }, (r) => {
    const type = String(r.headers['content-type'] ?? '')
    const zip =
      r.statusCode === 200 &&
      acceptsGzip(req) &&
      !r.headers['content-encoding'] &&
      /javascript|css|html|json|svg/.test(type)
    if (!zip) {
      res.writeHead(r.statusCode ?? 502, r.headers)
      r.pipe(res)
      return
    }
    const out = { ...r.headers, 'content-encoding': 'gzip', vary: 'Accept-Encoding' }
    delete out['content-length']
    res.writeHead(200, out)
    r.pipe(createGzip()).pipe(res)
  })
  up.on('error', (e) => send(res, 502, { ok: false, error: `Dev server: ${e.message}` }))
  up.end()
}

// ---------- Web client: calls and pushed events ----------
const streams = new Map<ServerResponse, string>() // open event streams -> id of the client's api
const FORWARDED = new Set<string>(WEB_EVENTS)

function sse(res: ServerResponse, channel: string, payload: unknown): void {
  if (res.writableLength > MAX_UNSENT) return void res.destroy() // a frozen page: it reads everything again later
  res.write(`event: ${channel}\ndata: ${JSON.stringify(payload ?? null)}\n\n`)
}
addSink((channel, payload) => {
  if (
    !FORWARDED.has(channel) ||
    channel === 'screener:progress' ||
    channel === 'strategy:optProgress'
  )
    return
  for (const res of streams.keys()) sse(res, channel, payload)
})

function openStream(req: IncomingMessage, res: ServerResponse, client: string): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  })
  streams.set(res, client)
  sse(res, 'hello', { epoch: syncEpoch() })
  const ping = setInterval(() => res.write(': ping\n\n'), PING_MS)
  const end = (): void => {
    clearInterval(ping)
    streams.delete(res)
  }
  req.on('close', end)
  res.on('error', end)
}

// What a handler sends back to its caller (scan progress) goes to that client's streams only
const replyTo =
  (client: string) =>
  (channel: string, payload: unknown): void => {
    if (!client || !FORWARDED.has(channel)) return
    for (const [res, id] of streams) if (id === client) sse(res, channel, payload)
  }

// A big call from the web client comes gzipped (Content-Encoding: gzip); the limit applies to the unzipped size
class TooLarge extends Error {}
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((ok, fail) => {
    const zipped = /\bgzip\b/.test(String(req.headers['content-encoding'] ?? ''))
    const gunzip = zipped ? createGunzip() : null
    const src: NodeJS.ReadableStream = gunzip ? req.pipe(gunzip) : req
    let chunks: Buffer[] = []
    let size = 0
    if (zipped) src.on('error', fail)
    src.on('data', (c: Buffer) => {
      size += c.length
      if (size <= MAX_BODY) return void chunks.push(c)
      chunks = []
      fail(new TooLarge('Request too large'))
      if (size <= MAX_DRAINED) return
      gunzip?.destroy()
      req.destroy()
    })
    src.on('end', () => ok(Buffer.concat(chunks).toString('utf8')))
    req.on('error', fail)
  })
}
const bodyStatus = (e: unknown): number => (e instanceof TooLarge ? 413 : 400)

// Long answers made of dated rows, sent as columns to a client that can read them (X-Rows: 1)
const CANDLE_CHANNELS = new Set(['candles:get', 'candles:live'])
const ROW_CHANNELS = new Set(['indicators:run', 'candles:get'])

const errorOf = (body: unknown): string =>
  String((body as { error?: unknown } | null)?.error ?? 'Refused')

async function rpc(
  req: IncomingMessage,
  client: string,
  address: string
): Promise<{ status: number; body: unknown }> {
  let msg: { channel?: unknown; args?: unknown }
  try {
    msg = JSON.parse(await readBody(req)) as { channel?: unknown; args?: unknown }
  } catch (e) {
    return { status: bodyStatus(e), body: { ok: false, error: errorText(e) } }
  }
  const channel = typeof msg.channel === 'string' ? msg.channel : ''
  let args = Array.isArray(msg.args) ? msg.args : []
  try {
    if (channel === 'indicators:run' && args[0] && typeof args[0] === 'object')
      args = [wholeRun(args[0] as IndicatorRunRequest), ...args.slice(1)]
    if (channel === 'candles:keep')
      return { status: 200, body: { ok: true, result: keepCandles(args[0]) } }
  } catch (e) {
    if (!(e instanceof NotKept)) return { status: 400, body: { ok: false, error: errorText(e) } }
    return { status: 409, body: { ok: false, error: 'Not kept: send it all' } }
  }
  try {
    const result = await callRemote(channel, args, replyTo(client))
    addRemoteCall(address, channel)
    if (CANDLE_CHANNELS.has(channel)) rememberCandles(asRecord(result).candles)
    if (req.headers['x-rows'] === '1' && ROW_CHANNELS.has(channel))
      return { status: 200, body: { ok: true, rows: true, result: packRows(result ?? null) } }
    return { status: 200, body: { ok: true, result: result ?? null } }
  } catch (e) {
    const error = errorText(e)
    addRemoteCall(address, channel, error)
    return {
      status: error.startsWith('Not available remotely') ? 403 : 500,
      body: { ok: false, error }
    }
  }
}

// A browser opens six connections at most to one server: a few slow calls (prices fetched from the network) held them
// all, and everything else waited, even a panel's own code. A call that lasts gives its connection back (202 + an id);
// the client's event stream says when the answer is ready, and GET /api/later takes it, once.
type RpcAnswer = Awaited<ReturnType<typeof rpc>>
const LATER_AFTER_MS = 300
const LATER_KEPT_MS = 5 * 60_000
const later = new Map<string, { client: string; answer: RpcAnswer }>()

async function rpcOrLater(
  req: IncomingMessage,
  client: string,
  address: string
): Promise<RpcAnswer> {
  const answer = rpc(req, client, address)
  const hasStream = (): boolean => [...streams.values()].includes(client)
  if (req.headers['x-later'] !== '1' || !client) return answer
  let timer: NodeJS.Timeout | undefined
  const waited = new Promise<null>((ok) => {
    timer = setTimeout(() => ok(null), LATER_AFTER_MS)
  })
  const first = await Promise.race([answer, waited])
  clearTimeout(timer)
  if (first || !hasStream()) return first ?? answer
  const id = randomBytes(12).toString('hex')
  void answer.then((a) => {
    if (!hasStream()) return // the page is gone
    later.set(id, { client, answer: a })
    setTimeout(() => later.delete(id), LATER_KEPT_MS).unref()
    for (const [res, c] of streams) if (c === client) sse(res, 'rpc:done', { id })
  })
  return { status: 202, body: { ok: true, later: id } }
}

function takeLater(id: string, client: string): RpcAnswer {
  const kept = later.get(id)
  if (!kept || kept.client !== client)
    return { status: 404, body: { ok: false, error: 'Answer no longer kept' } }
  later.delete(id)
  return kept.answer
}

// Address of the client: behind cloudflared or tailscale serve every request comes from 127.0.0.1, the real one is in a header
function clientOf(req: IncomingMessage): string {
  const ip = req.socket.remoteAddress ?? '?'
  const loop = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1'
  if (!loop) return ip
  const cf = req.headers['cf-connecting-ip']
  if (typeof cf === 'string') return cf
  // tailscale serve does not say which device it is (one name for all of them)
  if (tailscale.url && req.headers.host === tailscale.url) return 'https'
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
  return isIP(forwarded) ? forwarded : ip
}

function allowed(client: string): boolean {
  const now = Date.now()
  if (buckets.size > 1000) buckets.clear() // a public tunnel sees every address of the internet
  const b = buckets.get(client) ?? { tokens: RATE_PER_SEC, at: now }
  b.tokens = Math.min(RATE_PER_SEC, b.tokens + ((now - b.at) / 1000) * RATE_PER_SEC)
  b.at = now
  if (b.tokens < 1) {
    buckets.set(client, b)
    return false
  }
  b.tokens -= 1
  buckets.set(client, b)
  return true
}

const digest = (text: string): Buffer => createHash('sha256').update(text).digest()
// In the header only: an address ends up in histories and logs
function tokenOk(req: IncomingMessage): boolean {
  const auth = req.headers.authorization
  const given = typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  const want = serverToken()
  return want !== '' && timingSafeEqual(digest(given), digest(want))
}

function blocked(client: string): boolean {
  const now = Date.now()
  const list = (failures.get(client) ?? []).filter((t) => now - t < FAIL_WINDOW_MS)
  if (list.length > 0) failures.set(client, list)
  else failures.delete(client)
  return list.length >= FAIL_LIMIT
}

// A right token always gets in, even from an address that gave wrong ones (an old tab, a page that wants to lock the
// person out): 256 random bits are not guessed. The limit is for the wrong ones, which then get 429.
function badToken(client: string, call: string, error: string): boolean {
  if (blocked(client)) return true
  if (failures.size > 1000) failures.clear() // like the buckets
  failures.set(client, [...(failures.get(client) ?? []), Date.now()])
  addRemoteCall(client, call, error)
  return false
}

// A request made by a page of another site (the browser says so): refused, whatever it asks. The web client is served
// by this server, so its own calls have the same host; programs send neither header. Following a link is allowed.
function fromOtherSite(req: IncomingMessage): boolean {
  const { origin, host } = req.headers
  if (origin !== undefined)
    return !URL.canParse(origin) || new URL(origin).host !== String(host ?? '').toLowerCase()
  return (
    req.headers['sec-fetch-site'] === 'cross-site' && req.headers['sec-fetch-mode'] !== 'navigate'
  )
}

const str = (url: URL, k: string): string => (url.searchParams.get(k) ?? '').trim()

async function route(url: URL): Promise<{ status: number; body: unknown }> {
  const d = deps
  if (!d) return { status: 503, body: { ok: false, error: 'Not ready' } }
  const p = url.pathname.replace(/\/+$/, '')
  if (p === '/api/providers') return { status: 200, body: { ok: true, providers: d.providers() } }
  if (p === '/api/search') {
    const providerId = str(url, 'provider')
    return { status: 200, body: await d.search({ providerId, query: str(url, 'q') }) }
  }
  if (p === '/api/candles') {
    const tf = str(url, 'timeframe')
    if (!isTimeframeName(tf))
      return {
        status: 400,
        body: { ok: false, error: 'timeframe: 1m 5m 15m 1h 4h 1d 1w 1M…, or 7m, 3h, 2d' }
      }
    const before = Number(str(url, 'before'))
    const req: CandlesRequest = {
      providerId: str(url, 'provider'),
      symbol: str(url, 'symbol'),
      timeframe: tf
    }
    if (Number.isFinite(before) && before > 0) req.before = before
    return { status: 200, body: await d.candles(req) }
  }
  if (p === '/api/quotes') {
    const items = str(url, 'symbols')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, MAX_QUOTES)
      .map((s) => {
        const i = s.indexOf(':')
        return i > 0 ? { providerId: s.slice(0, i), symbol: s.slice(i + 1) } : null
      })
      .filter((x): x is { providerId: string; symbol: string } => x !== null)
    if (items.length === 0)
      return { status: 400, body: { ok: false, error: 'symbols=source:SYMBOL,source:SYMBOL…' } }
    return { status: 200, body: await d.quotes({ items }) }
  }
  const prefs = d.prefs()
  if (p === '/api/profile') return { status: 200, body: { ok: true, name: d.profileName() } }
  if (p === '/api/watchlists')
    return { status: 200, body: { ok: true, watchlists: prefs.watchlists ?? null } }
  if (p === '/api/layout')
    return { status: 200, body: { ok: true, workspace: prefs.workspace ?? prefs.layout ?? null } }
  if (p === '/api/alerts')
    return {
      status: 200,
      body: { ok: true, alerts: prefs.alerts ?? [], log: prefs.alertLog ?? [] }
    }
  if (p === '/api/drawings') {
    const key = `drawings:${str(url, 'provider')}|${str(url, 'symbol')}`
    return { status: 200, body: { ok: true, drawings: prefs[key] ?? [] } }
  }
  if (p === '/api/indicators') {
    // which indicators each chart shows (scripts live in the window; a client recomputes them later)
    const active: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(prefs))
      if (k === 'indicatorsActive' || k.startsWith('indicatorsActive:')) active[k] = v
    return { status: 200, body: { ok: true, active } }
  }
  return { status: 404, body: { ok: false, error: 'Unknown route (see docs/server.md)' } }
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const client = clientOf(req)
  if (fromOtherSite(req)) return send(res, 403, { ok: false, error: 'Not from another site' })
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (url.pathname === '/mcp') return mcp(req, res, client)
  if (url.pathname === '/llms.txt' && req.method === 'GET') {
    if (!allowed(client)) return send(res, 429, { ok: false, error: 'Too many requests' })
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    })
    res.end(llmsText(`http://${String(req.headers.host ?? `127.0.0.1:${load().port}`)}`))
    return
  }
  const isRpc = url.pathname === '/api/rpc'
  const isSignIn = url.pathname === '/api/signin'
  if (req.method !== (isSignIn ? 'POST' : 'GET') && !(isRpc && req.method === 'POST'))
    return send(res, 405, { ok: false, error: 'GET, or POST /api/rpc' })
  // the web client's files hold no data, and npm run dev serves them as hundreds of modules: not counted
  if (!url.pathname.startsWith('/api')) return serveStatic(url, req, res)
  // taking an answer is the end of a call already counted
  if (url.pathname !== '/api/later' && !allowed(client))
    return send(res, 429, { ok: false, error: 'Too many requests' })
  if (url.pathname === '/api/health' || url.pathname === '/api') {
    return send(res, 200, {
      ok: true,
      app: 'MyCharts',
      version: app.getVersion(),
      time: Date.now(),
      auth: 'Bearer token'
    })
  }
  if (!url.pathname.startsWith('/api/'))
    return send(res, 404, { ok: false, error: 'Unknown route' })
  if (isSignIn) return signIn(req, res, client)
  if (!tokenOk(req)) {
    const error = 'Missing or wrong token'
    return badToken(client, url.pathname, error)
      ? send(res, 429, { ok: false, error: TOO_MANY_BAD })
      : send(res, 401, { ok: false, error })
  }
  requests++
  const known = isRecent(seen.get(client))
  seen.set(client, Date.now())
  if (!known) emit() // one more device in the popover
  const apiId = String(req.headers['x-client'] ?? url.searchParams.get('client') ?? '').slice(0, 64)
  if (url.pathname === '/api/events') return openStream(req, res, apiId)
  if (url.pathname === '/api/later') {
    const r = takeLater(url.searchParams.get('id') ?? '', apiId)
    return sendJson(req, res, r.status, r.body)
  }
  try {
    const r = isRpc ? await rpcOrLater(req, apiId, client) : await route(url)
    if (!isRpc) addRemoteCall(client, url.pathname, r.status < 400 ? undefined : errorOf(r.body))
    await sendJson(req, res, r.status, r.body)
  } catch (e) {
    send(res, 500, { ok: false, error: errorText(e) })
  }
}

// A link made by a browser already signed in (signInCodes.ts): its code is exchanged for the token, once. A wrong code
// counts as a wrong token.
async function signIn(req: IncomingMessage, res: ServerResponse, client: string): Promise<void> {
  if (blocked(client)) return send(res, 429, { ok: false, error: TOO_MANY_BAD })
  let code: unknown
  try {
    code = asRecord(JSON.parse(await readBody(req))).code
  } catch (e) {
    return send(res, bodyStatus(e), { ok: false, error: errorText(e) })
  }
  const taken = takeSignInCode(code)
  if (!taken) {
    badToken(client, '/api/signin', 'Sign-in link already used or too old')
    return send(res, 401, { ok: false, error: 'Link already used or too old' })
  }
  addRemoteCall(client, '/api/signin')
  await sendJson(req, res, 200, { ok: true, token: serverToken(), view: taken.view })
}

// AI agents (main/agent/mcp.ts): their own tokens with permissions, never the server token. POST only: the answers
// are plain JSON, there is no event stream to open (GET) nor session to end (DELETE).
async function mcp(req: IncomingMessage, res: ServerResponse, client: string): Promise<void> {
  const rpcError = (status: number, message: string): void =>
    send(res, status, { jsonrpc: '2.0', id: null, error: { code: -32000, message } })
  if (!allowed(client)) return rpcError(429, 'Too many requests')
  const auth = req.headers.authorization
  const token = typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  const agent = agentOf(token)
  if (!agent) {
    const error = 'Missing, wrong or revoked agent token'
    return badToken(client, '/mcp', error)
      ? rpcError(429, TOO_MANY_BAD)
      : rpcError(401, `${error} (or agents are stopped in MyCharts)`)
  }
  if (req.method !== 'POST') return rpcError(405, 'POST only')
  let body: unknown
  try {
    body = JSON.parse(await readBody(req))
  } catch (e) {
    return rpcError(bodyStatus(e), errorText(e))
  }
  requests++
  try {
    addRemoteCall(client, `/mcp: ${agent.name}`)
    await handleMcp(req, res, agent, body)
  } catch (e) {
    if (!res.headersSent) rpcError(500, errorText(e))
  }
}

function start(): void {
  const s = load()
  if (server) return
  listenError = undefined
  serverToken() // the first request must not wait for the keyring
  const srv = createServer((req, res) => {
    handle(req, res).catch((e: unknown) => {
      console.error('[server] request failed:', errorText(e)) // never the address: it may hold a token
      if (res.headersSent) res.destroy()
      else send(res, 400, { ok: false, error: 'Bad request' })
    })
  })
  srv.on('error', (e: NodeJS.ErrnoException) => {
    listenError =
      e.code === 'EADDRINUSE' ? `Port ${s.port} is already used by another program` : e.message
    server = null
    emit()
  })
  srv.listen(s.port, s.bind === 'local' ? '127.0.0.1' : '0.0.0.0', () => {
    console.info(`[server] listening on ${s.bind === 'local' ? '127.0.0.1' : '0.0.0.0'}:${s.port}`)
    if (s.tunnel === 'cloudflare') startCloudflare(s.port)
    emit()
  })
  server = srv
  requests = 0
}
function stop(): void {
  stopCloudflare()
  listenError = undefined
  if (!server) return
  server.close()
  server.closeAllConnections?.()
  server = null
  seen.clear()
  emit()
}

// ---------- What the window sees and changes ----------
function addresses(s: Stored): ServerAddress[] {
  const out: ServerAddress[] = []
  if (s.bind === 'local') out.push({ label: 'This computer', url: `http://127.0.0.1:${s.port}` })
  for (const [name, list] of s.bind === 'lan' ? Object.entries(networkInterfaces()) : []) {
    for (const a of list ?? []) {
      if (a.family !== 'IPv4' || a.internal) continue
      const ts =
        a.address.startsWith('100.') &&
        (name.toLowerCase().includes('tailscale') || a.address === tailscale.ip)
      out.push({ label: ts ? 'Tailscale' : name, url: `http://${a.address}:${s.port}` })
    }
  }
  const https = tailscaleHttpsUrl()
  if (https) out.push({ label: 'Tailscale https', url: https })
  if (s.bind === 'lan' && tailscale.url && tailscale.running)
    out.push({ label: 'Tailscale name', url: `http://${tailscale.url}:${s.port}` })
  return out
}

export function serverStatus(): ServerStatus {
  const s = load()
  return {
    settings: view(s),
    running: server !== null && server.listening,
    error: listenError ?? tokenError,
    addresses: addresses(s),
    clientCount: [...seen.values()].filter(isRecent).length,
    requests,
    tailscale,
    cloudflare
  }
}

export function setServerSettings(patch: Partial<ServerSettingsView>): ServerStatus {
  const s = load()
  const was = { ...s }
  const hadHttps = tailscale.https === 'on'
  if (typeof patch.enabled === 'boolean') s.enabled = patch.enabled
  if (isPort(patch.port)) s.port = patch.port
  if (patch.bind === 'lan' || patch.bind === 'local') s.bind = patch.bind as ServerBind
  if (typeof patch.remoteScripts === 'boolean') s.remoteScripts = patch.remoteScripts
  if (patch.tunnel === 'none' || patch.tunnel === 'cloudflare') s.tunnel = patch.tunnel
  save()
  const restart = s.port !== was.port || s.bind !== was.bind
  if (s.port !== was.port && hadHttps) void moveHttps()
  if (!s.enabled) stop()
  else if (!server) start()
  else if (restart) {
    stop()
    start()
  } else if (s.tunnel !== was.tunnel) {
    if (s.tunnel === 'cloudflare') startCloudflare(s.port)
    else stopCloudflare()
  }
  emit()
  return serverStatus()
}

// A new token: every client has to be given it again. The pages open with the old one stop receiving at once, and the
// addresses refused meanwhile may try again.
export function regenerateToken(): string {
  forgetSignInCodes()
  token = randomBytes(32).toString('hex')
  tokenError = undefined
  load().token = encrypt(token)
  save()
  for (const res of streams.keys()) res.end()
  later.clear()
  failures.clear()
  forgetDevices()
  emit()
  return token
}

export function initServer(d: ServerDeps): void {
  setRemoteScriptsReader(() => load().remoteScripts)
  deps = d
  app.on('before-quit', stop)
  void detectTunnels().then(() => {
    if (httpsOldWay && load().enabled) void moveHttps()
  })
  if (load().enabled) start()
}
