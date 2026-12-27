import { createApi, type Transport } from '../../../shared/api'
import type { PrefChange } from '../../../shared/sync'
import { isDeviceKey } from '../../../shared/sync'
import { blocksOf, candlesKey, KEEP_TAIL, type KeepResponse } from '../../../shared/candleBlocks'
import { VIEW_PREFIX } from '../../../shared/server'
import { codeKey } from '../../../shared/codeKey'
import { unpackRows } from '../../../shared/wireRows'
import type { IndicatorRunRequest } from '../../../shared/indicators'
import type { Candle } from '../../../shared/types'
import type { PrefsResponse, ProfilesResponse, SetPrefRequest } from '../../../shared/profiles'
import { t } from '../i18n'
import { installIosLongPress, isIos } from './iosLongPress'
import { setLineLost } from './connection'
import { asRecord, errorText } from '../../../shared/values'
import { startKeptView } from './keptView'
import { keepToken, keptToken, takeSignInLink } from './webToken'

// The web client: the window's React UI in a browser, served by the app's local server (main/server/server.ts). window.api is
// the same object as in the window (shared/api.ts) over HTTP: calls go to POST /api/rpc, events come from
// GET /api/events (Server-Sent Events). Sync rules: docs/sync.md.

const BUSY_RETRIES = 3
// A call lost on the way (phone changing network) gives no error: each try has a limit, then it is sent again.
// The server answers at once, or says at once that the answer comes later, so this is time on the network only.
const TRIES_MS = [12_000, 25_000, 50_000]
const LEAVE_MS = 30_000
const RETRY_MS = 3000
const FIRST_RETRY_MS = 1000
const SILENT_MS = 50_000 // the server writes to the event stream every 20 s: nothing for this long = the line is dead
const QUIET_MS = 25_000 // one write of the server missed: asks it whether the line still works
const QUIET_TRIES = 2 // questions without an answer before the line is called lost (one can be stuck in a busy network)
const CUT_MS = 2000 // a cut line often comes back at once (phone waking up, app restarted): not announced before
const CHECK_MS = 5000
const WAKE_MS = 3000 // after the page comes back on screen: time for what waited in the network to arrive
const HEALTH_MS = 6000

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

// Channels that answer { ok: false, error } when they fail: a request the network lost, or the server refused, takes the
// same way, so that no panel waits for an answer that will not come
const TOLD_FAILURES = new Set([
  'candles:get',
  'candles:live',
  'symbols:search',
  'symbols:searchLocal',
  'quotes:get',
  'indicators:run',
  'strategy:run',
  'strategy:optimize',
  'patterns:backtest',
  'calendar:economic',
  'calendar:earnings',
  'calendar:releases',
  'fundamentals:get',
  'news:get',
  'news:market',
  'movers:get',
  'movers:enrich',
  'events:get',
  'options:get',
  'options:gex',
  'rates:watch',
  'market:valuations',
  'crypto:narratives',
  'crypto:leverage',
  'crypto:coin',
  'crypto:altChecklist',
  'heatmap:quotes',
  'logos:get',
  'screener:scan',
  'onchain:series',
  'yields:curve',
  'recession:table',
  'cache:stats',
  'cache:series'
])

const ZIP_UPLOAD_MIN = 16 * 1024 // a bigger call is gzipped before it leaves the phone
const KEEP_MIN = 50 // fewer bars than this are just sent
const KEEP_MAX = 64 // candle lists remembered as given
const GIVE_BLOCKS = 4 // about 500 candles, 15 KB once gzipped
const GIVE_AT_ONCE = 3

// Big calls (a chart's candles for an indicator, a long list of drawings) leave the phone gzipped when the browser
// can do it; the server unzips them (main/server/server.ts readBody)
async function zipBody(text: string): Promise<ArrayBuffer | null> {
  if (text.length < ZIP_UPLOAD_MIN || typeof CompressionStream !== 'function') return null
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

// Firefox (seen on Android) fills canvas paths on the GPU, and that breaks on paths made of thousands of small
// circles (the dots of NS TTMsqz, the circles of NS Auto S&R, any plot in points): pieces of those plots flashed at
// random places while zooming. willReadFrequently asks for a canvas drawn by the processor, which has no such bug.
// Must run before the chart creates its canvases.
function preferCpuCanvas(): void {
  if (!/\bFirefox\//.test(navigator.userAgent)) return
  const proto = HTMLCanvasElement.prototype
  const getContext = proto.getContext as (
    this: HTMLCanvasElement,
    type: string,
    options?: unknown
  ) => RenderingContext | null
  proto.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
    const opts = type === '2d' ? { willReadFrequently: true, ...(options as object) } : options
    return getContext.call(this, type, opts)
  } as typeof proto.getContext
}

// The app on the home screen of a phone: its name and icon
function addManifest(): void {
  const link = (rel: string, href: string): void => {
    document.head.append(Object.assign(document.createElement('link'), { rel, href }))
  }
  link('manifest', '/manifest.webmanifest')
  link('apple-touch-icon', '/icon-192.png')
}

// The symbol of a notification that opened the page (public/sw.js): ?open=source|SYMBOL, removed from the address
function takeSymbol(): { providerId: string; symbol: string } | null {
  const url = new URL(location.href)
  const [providerId, symbol] = (url.searchParams.get('open') ?? '').slice(0, 200).split('|')
  if (!url.searchParams.has('open')) return null
  url.searchParams.delete('open')
  history.replaceState(null, '', url.pathname + url.search + url.hash)
  return providerId && symbol ? { providerId, symbol } : null
}

const randomId = (): string =>
  Array.from({ length: 4 }, () => Math.floor(Math.random() * 0x1_0000_0000).toString(16)).join('')

// The token: given once in the address (?token=…, then removed from it) or typed in a small form, then kept here
function takeToken(): string | null {
  const url = new URL(location.href)
  const given = url.searchParams.get('token')
  if (given) {
    keepToken(given.trim())
    url.searchParams.delete('token')
    history.replaceState(null, '', url.pathname + url.search + url.hash)
  }
  return keptToken()
}

function askToken(error: string | null): Promise<string> {
  return new Promise((done) => {
    const root = document.getElementById('root')!
    root.innerHTML = ''
    const form = document.createElement('form')
    form.className = 'web-login'
    const title = document.createElement('h1')
    title.textContent = 'MyCharts'
    const help = document.createElement('p')
    help.textContent = t('webTokenHelp')
    const input = document.createElement('input')
    input.type = 'password'
    input.autocomplete = 'current-password'
    input.placeholder = t('webTokenPlaceholder')
    const button = document.createElement('button')
    button.type = 'submit'
    button.textContent = t('webTokenOpen')
    form.append(title, help, input, button)
    if (error) {
      const err = document.createElement('p')
      err.className = 'web-login-error'
      err.textContent = error
      form.append(err)
    }
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      const token = input.value.trim()
      if (!token) return
      keepToken(token)
      done(token)
    })
    root.append(form)
    input.focus()
  })
}

type Limit = () => AbortSignal | undefined
const isTimeout = (e: unknown): boolean => e instanceof DOMException && e.name === 'TimeoutError'

// Starts the web client: asks for the token if needed, loads the profile, opens the event stream, installs window.api
export async function bootWeb(): Promise<void> {
  preferCpuCanvas()
  if (isIos()) installIosLongPress()
  const client = randomId()
  const signedIn = await takeSignInLink()
  const kept = takeToken()
  let toOpen = takeSymbol()
  addManifest()
  let token = kept ?? (await askToken(signedIn === false ? t('webLinkUsed') : null))

  let heardCall = Date.now() // last answer to a call

  // A slow call gives its connection back (main/server/server.ts, rpcOrLater): the event stream says when its answer is ready
  const ready = new Set<string>() // announced before the call's own reply was read
  const waiting = new Map<string, () => void>()
  const answerReady = (id: string): void => {
    const go = waiting.get(id)
    waiting.delete(id)
    if (go) go()
    else ready.add(id)
  }
  const fetchLater = async (id: string, limit: Limit): Promise<Response> => {
    if (!ready.delete(id)) await new Promise<void>((ok) => waiting.set(id, ok))
    return fetch(`/api/later?id=${id}`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Client': client },
      signal: limit()
    })
  }

  // `limit`: a new time limit for each request
  const call = async (
    channel: string,
    args: unknown[],
    limit: Limit = () => undefined
  ): Promise<unknown> => {
    const text = JSON.stringify({ channel, args })
    const zipped = await zipBody(text).catch(() => null)
    const post = (): Promise<Response> =>
      fetch('/api/rpc', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'X-Client': client,
          'X-Later': '1',
          'X-Rows': '1',
          ...(zipped ? { 'Content-Encoding': 'gzip' } : {})
        },
        body: zipped ?? text,
        signal: limit()
      })
    let first = await post()
    heardCall = Date.now()
    // Over the server's requests per second (many charts and panels at once): nothing was run, ask again a bit later
    for (let i = 1; first.status === 429 && i <= BUSY_RETRIES; i++) {
      await new Promise((ok) => window.setTimeout(ok, i * 400 + Math.random() * 300))
      first = await post()
    }
    const early = first.status === 202 ? ((await first.json()) as { later: string }) : null
    const r = early ? await fetchLater(early.later, limit) : first
    const body = (await r.json().catch((e) => {
      if (isTimeout(e)) throw e
      return {}
    })) as {
      ok?: boolean
      result?: unknown
      rows?: boolean
      error?: string
    }
    if (r.status === 403) {
      // a control of the PC (keys, backup, profiles) shown here by mistake: say it instead of doing nothing
      void import('../components/ConfirmHost').then((m) => m.showNotice(t('webPcOnly')))
    }
    if (!r.ok || !body.ok) throw new HttpError(r.status, body.error ?? `HTTP ${r.status}`)
    return body.rows ? unpackRows(body.result) : body.result
  }

  // For calls that can be made twice: one lost on the way is sent again
  const callSure = async (channel: string, arg: unknown): Promise<unknown> => {
    for (const ms of TRIES_MS) {
      try {
        return await call(channel, [arg], () => AbortSignal.timeout(ms))
      } catch (e) {
        if (!isTimeout(e)) throw e
      }
    }
    throw new Error(t('webRunLost'))
  }

  // Makes sure the PC holds this list of candles (shared/candleBlocks.ts). It sent most of them: only the blocks it does
  // not know are sent, a few at a time, so that a slow network never has to start a long upload over again.
  const giveCandles = async (cs: Candle[], key: string): Promise<void> => {
    const list = blocksOf(cs)
    const blocks = list.map((b) => candlesKey(b))
    const ask = (give?: Candle[][]): Promise<KeepResponse> =>
      callSure('candles:keep', { key, blocks: give ? [] : blocks, give }) as Promise<KeepResponse>
    const { missing } = await ask()
    if (missing.length === 0) return
    for (let i = 0; i < missing.length; i += GIVE_BLOCKS * GIVE_AT_ONCE)
      await Promise.all(
        Array.from({ length: GIVE_AT_ONCE }, (_, k) => {
          const from = i + k * GIVE_BLOCKS
          const part = missing.slice(from, from + GIVE_BLOCKS)
          return part.length > 0 ? ask(part.map((at) => list[at])) : undefined
        })
      )
    if ((await ask()).missing.length > 0) throw new Error(t('webRunLost'))
  }

  const codeKeys = new Map<string, string>() // read once per script
  const keyOfCode = (code: string): string => {
    const key = codeKeys.get(code) ?? codeKey(code)
    codeKeys.set(code, key)
    return key
  }

  // Indicator runs name the script and the candles of the chart, and only carry the last bars. Runs started together
  // share one giveCandles. A server that misses something answers 409: all is given again, once.
  const givenCandles = new Map<string, Promise<void>>() // key -> the PC has that list
  const runIndicator = async (req: IndicatorRunRequest): Promise<unknown> => {
    const n = req.candles.length - KEEP_TAIL
    if (n < KEEP_MIN) return callSure('indicators:run', req)
    const key = candlesKey(req.candles, n)
    const given = (): Promise<void> => {
      const known = givenCandles.get(key)
      if (known) return known
      const giving = giveCandles(req.candles.slice(0, n), key)
      givenCandles.set(key, giving)
      while (givenCandles.size > KEEP_MAX)
        givenCandles.delete(givenCandles.keys().next().value as string)
      giving.catch(() => givenCandles.get(key) === giving && givenCandles.delete(key))
      return giving
    }
    const short = { ...req, candles: req.candles.slice(n), candlesBase: { key, length: n } }
    const named = { ...short, code: '', codeKey: keyOfCode(req.code) }
    const giving = given()
    await giving
    try {
      return await callSure('indicators:run', named)
    } catch (e) {
      if (!(e instanceof HttpError && e.status === 409)) throw e
      if (givenCandles.get(key) === giving) givenCandles.delete(key)
      await given()
      return callSure('indicators:run', short)
    }
  }

  // The token is checked on the first real call; a wrong one brings the form back
  let prefs: PrefsResponse
  let profileId = ''
  for (;;) {
    try {
      const profiles = call('profiles:list', [])
      if (token !== kept) await profiles // typed: a mistake must count as one bad try for the server, not two
      const [prof, saved] = (await Promise.all([profiles, call('prefs:get', [])])) as [
        ProfilesResponse,
        PrefsResponse
      ]
      profileId = prof.ok ? prof.state.activeId : ''
      prefs = saved
      break
    } catch (e) {
      const bad = e instanceof HttpError && (e.status === 401 || e.status === 429)
      token = await askToken(bad ? t('webTokenWrong') : errorText(e))
    }
  }
  const epoch = prefs.ok ? prefs.epoch : undefined

  startKeptView(profileId)

  // This screen's own view (docs/sync.md): kept in localStorage per profile, the profile's value until changed here
  const viewKey = (key: string): string => `${VIEW_PREFIX}${profileId}.${key}`
  const readView = (): Record<string, unknown> => {
    const out: Record<string, unknown> = {}
    const prefix = viewKey('')
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k?.startsWith(prefix)) continue
      try {
        const v = JSON.parse(localStorage.getItem(k) ?? 'null') as { value?: unknown }
        out[k.slice(prefix.length)] = v.value
      } catch {
        // corrupt: ignored
      }
    }
    return out
  }
  const mirror: Record<string, unknown> = prefs.ok ? { ...prefs.prefs, ...readView() } : {}
  const revs: Record<string, number> = prefs.ok ? { ...prefs.revs } : {}

  // Events: one stream; a drop (phone asleep, network change) reloads the page so it never writes from an old copy
  const listeners = new Map<string, Set<(payload: unknown) => void>>()
  const dispatch = (channel: string, payload: unknown): void => {
    if (channel === 'hello') {
      if ((payload as { epoch?: string }).epoch !== epoch) location.reload() // the app restarted
      return
    }
    if (channel === 'rpc:done') return answerReady((payload as { id: string }).id)
    if (channel === 'prefs:reset') return location.reload() // another profile on the desktop
    if (channel === 'prefs:changed') {
      const c = payload as PrefChange
      if (isDeviceKey(c.key)) return // the desktop's view, not ours
      if (c.value === undefined) delete mirror[c.key]
      else mirror[c.key] = c.value
      revs[c.key] = c.rev
    }
    listeners.get(channel)?.forEach((l) => l(payload))
  }
  // A notification was tapped while the page was open
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent) => {
    const { type, providerId, symbol } = asRecord(e.data)
    if (type === 'open') dispatch('alerts:open', { providerId, symbol })
  })
  // A phone that sleeps or changes network can leave the stream open but dead, without an error: calls answered later
  // then never came, nor the changes made elsewhere. A stream silent for too long is closed, which ends in a reload.
  let heard = Date.now()
  let line = new AbortController()
  // Does the server answer? A request sent on a dead network can wait for minutes: given up after a while
  const serverUp = async (): Promise<boolean> => {
    const probe = new AbortController()
    const limit = window.setTimeout(() => probe.abort(), HEALTH_MS)
    const up = await fetch('/api/health', { cache: 'no-store', signal: probe.signal }).then(
      (r) => r.ok,
      () => false
    )
    window.clearTimeout(limit)
    return up
  }
  // The notice "Connection lost" (ConnectionNotice): the stream is cut, or silent while the server does not answer
  let cut = false
  let asking = false
  const announceCut = (): void => {
    if (cut && !document.hidden) setLineLost(Math.max(heard, heardCall))
  }
  const askLine = async (): Promise<void> => {
    if (asking) return
    asking = true
    const from = Date.now()
    let tries = 0
    while (tries < QUIET_TRIES && !(await serverUp())) tries++
    asking = false
    const heardSince = Math.max(heard, heardCall) >= from
    if (tries === QUIET_TRIES && !heardSince && !document.hidden)
      setLineLost(Math.max(heard, heardCall))
    else if (!cut) setLineLost(null)
  }
  const checkLine = (): void => {
    if (document.hidden || cut) return
    const silent = Date.now() - heard
    if (silent > SILENT_MS) line.abort()
    else if (silent > QUIET_MS) void askLine()
  }
  window.setInterval(checkLine, CHECK_MS)
  document.addEventListener('visibilitychange', () => {
    window.setTimeout(checkLine, WAKE_MS)
    window.setTimeout(announceCut, CUT_MS)
  })
  window.addEventListener('offline', () => void askLine()) // no need to wait for the silence
  const openEvents = async (): Promise<void> => {
    let connected = false
    line = new AbortController()
    heard = Date.now()
    try {
      const r = await fetch('/api/events', {
        headers: { Authorization: `Bearer ${token}`, 'X-Client': client },
        signal: line.signal
      })
      if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`)
      connected = true
      cut = false
      setLineLost(null)
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
      let buf = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        heard = Date.now()
        setLineLost(null)
        buf += value
        let end: number
        while ((end = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, end)
          buf = buf.slice(end + 2)
          let event = 'message'
          let data = ''
          for (const line of block.split('\n')) {
            if (line.startsWith('event: ')) event = line.slice(7)
            else if (line.startsWith('data: ')) data += line.slice(6)
          }
          if (data) dispatch(event, JSON.parse(data))
        }
      }
    } catch {
      // dropped or refused
    }
    cut = true
    window.setTimeout(announceCut, CUT_MS)
    if (connected) void reloadWhenBack()
    else window.setTimeout(() => void openEvents(), RETRY_MS)
  }
  // On its way to another address: Firefox cuts the stream at once, and a reload then would cancel the departure
  let leaving = false
  window.addEventListener('beforeunload', () => {
    leaving = true
    window.setTimeout(() => (leaving = false), LEAVE_MS) // still here: the other address did not answer
  })
  // The PC app restarted or the network came back: reload once the server answers again (not on an error page)
  const reloadWhenBack = async (): Promise<void> => {
    for (let wait = FIRST_RETRY_MS; ; wait = RETRY_MS) {
      if (!leaving && (await serverUp()) && !leaving) return location.reload()
      await new Promise((r) => window.setTimeout(r, wait))
    }
  }
  void openEvents()

  const transport: Transport = {
    remote: true,
    invoke: async (channel, ...args) => {
      if (channel === 'prefs:get')
        return { ok: true, prefs: { ...mirror }, revs: { ...revs }, epoch }
      if (channel === 'prefs:set') {
        const req = args[0] as SetPrefRequest
        if (isDeviceKey(req.key)) {
          if (req.value === undefined) {
            localStorage.removeItem(viewKey(req.key))
            delete mirror[req.key]
          } else {
            localStorage.setItem(viewKey(req.key), JSON.stringify({ value: req.value }))
            mirror[req.key] = req.value
          }
          return { ok: true }
        }
        const res = (await call(channel, args)) as {
          ok: boolean
          rev?: number
          conflict?: boolean
          value?: unknown
        }
        const value = res.ok ? req.value : res.conflict ? res.value : mirror[req.key]
        if (value === undefined) delete mirror[req.key]
        else mirror[req.key] = value
        if (res.rev !== undefined) revs[req.key] = res.rev
        return res
      }
      const answer =
        channel === 'indicators:run'
          ? runIndicator(args[0] as IndicatorRunRequest)
          : call(channel, args)
      return TOLD_FAILURES.has(channel)
        ? answer.catch((e: unknown) => ({
            ok: false,
            error: errorText(e)
          }))
        : answer
    },
    send: (channel, ...args) => void call(channel, args).catch(() => undefined),
    on: (channel, cb) => {
      const set = listeners.get(channel) ?? new Set()
      set.add(cb)
      listeners.set(channel, set)
      if (channel === 'alerts:open' && toOpen) {
        const entry = toOpen
        toOpen = null
        window.setTimeout(() => cb(entry))
      }
      return () => set.delete(cb)
    }
  }
  document.documentElement.classList.add('web-client')
  ;(window as unknown as { api: Window['api'] }).api = createApi(transport)
}
