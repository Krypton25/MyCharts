import { net, session } from 'electron'

// "Main: Online / Offline" (app setting `online`). Offline, no request leaves the app: the Node fetch of the main
// process and Electron's net.fetch are wrapped, and the windows' own requests are cancelled at the session, all
// except the local machine (the dev server, the local API server). Cached data keeps being served.

export class OfflineError extends Error {
  constructor() {
    super('Offline: switch "Main" back to Online to download data')
    this.name = 'OfflineError'
  }
}

let online = true
export const isOnline = (): boolean => online
export function setOnline(value: boolean): void {
  online = value
}

const LOCAL = /^(https?|wss?):\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//i
const urlOf = (input: unknown): string =>
  typeof input === 'string'
    ? input
    : input instanceof URL
      ? input.href
      : ((input as { url?: string })?.url ?? '')
const blocked = (input: unknown): boolean =>
  !online && /^(https?|wss?):/i.test(urlOf(input)) && !LOCAL.test(urlOf(input))

// A request that names no limit of its own gives up after a minute: one that never answers would hold its place in the
// queue of its source, and what waits behind it, until the app restarts
const REQUEST_TIMEOUT_MS = 60_000
const limited = <T extends { signal?: AbortSignal | null }>(init?: T): T =>
  init?.signal ? init : ({ ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) } as T)

// No answer at all: "net::ERR_INTERNET_DISCONNECTED" (Chromium) and "fetch failed" (Node) are shown in the window, so
// they become a sentence. The computer itself (Ollama, a webhook) has its own messages. The cause stays: its code is read.
export class UnreachableError extends Error {}
const UNREACHABLE =
  /^(?:fetch failed|net::(ERR_(?:INTERNET|NAME|NETWORK|PROXY|TUNNEL|ADDRESS|CONNECTION|TIMED_OUT|EMPTY)\w*))$/
function explained(input: unknown, e: unknown): unknown {
  const text = e instanceof Error ? UNREACHABLE.exec(e.message) : null
  if (!text || LOCAL.test(urlOf(input))) return e
  const cause = (e as Error).cause ?? e
  const code = text[1] ?? (cause as { code?: unknown }).code
  return new UnreachableError(
    `The source does not answer. Check the Internet connection${typeof code === 'string' ? ` (${code})` : ''}`,
    { cause }
  )
}
const plainly = <T>(input: unknown, answer: Promise<T>): Promise<T> =>
  answer.catch((e: unknown) => Promise.reject(explained(input, e)))

let installed = false
export function installNetGate(): void {
  if (installed) return
  installed = true
  const nodeFetch = globalThis.fetch
  globalThis.fetch = ((input: Parameters<typeof fetch>[0], init?: RequestInit) =>
    blocked(input)
      ? Promise.reject(new OfflineError())
      : plainly(input, nodeFetch(input, limited(init)))) as typeof fetch
  const electronFetch = net.fetch.bind(net)
  net.fetch = ((input: Parameters<typeof net.fetch>[0], init?: Parameters<typeof net.fetch>[1]) =>
    blocked(input)
      ? Promise.reject(new OfflineError())
      : plainly(input, electronFetch(input, limited(init)))) as typeof net.fetch
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (details, callback) => callback({ cancel: blocked(details.url) })
  )
}

// Batches of quotes the renderer gave up on (the launch build's Stop): what is still queued is dropped
const cancelled = new Map<string, number>()
export function cancelBatch(batch: string): void {
  cancelled.set(batch, Date.now())
}
export const isCancelled = (batch: string | undefined, startedAt: number): boolean =>
  batch !== undefined && (cancelled.get(batch) ?? 0) >= startedAt
