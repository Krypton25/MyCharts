import { reportFailure, reportOk } from '../market/sourceHealth'
import type { Candle, CandlesResponse } from '../../shared/types'

const DEFAULT_TIMEOUT_MS = 20_000
// Sites that refuse a program without a browser's name
export const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'

// What a refused request says in the window. A quota (429) or a server in trouble (5xx) gets a plain sentence: the
// body is then a page or a raw JSON of no use. The other statuses keep it, some sources explain the refusal there and
// their providers read it. "HTTP <status>" always stays in the text: it is looked for (RATE_LIMITED, shared/live.ts).
function httpErrorText(url: string, status: number, body: string): string {
  const host = new URL(url).hostname.replace(/^(www|api)\./, '')
  if (status === 429)
    return `${host} is limiting requests for now. Try again in a few minutes (HTTP 429).`
  if (status >= 500)
    return `${host} is not available right now. Try again in a few minutes (HTTP ${status}).`
  return `HTTP ${status}${body ? ': ' + body.slice(0, 200) : ''}`
}

// One request: HTTP errors become readable messages, and the health of the source is noted
async function request<T>(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  read: (text: string, body: Buffer) => T
): Promise<T> {
  let res: Response
  let body: Buffer
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
    body = Buffer.from(await res.arrayBuffer())
  } catch (e) {
    reportFailure(url, e) // offline, DNS (the domain is gone), timeout
    throw e
  }
  const text = new TextDecoder().decode(body) // like res.text(): a byte order mark is dropped
  if (!res.ok) {
    const err = new HttpError(res.status, httpErrorText(url, res.status, text))
    // 429 is a quota, not a broken source; 400 is usually a bad parameter of ours (an unknown symbol)
    if (res.status !== 429 && res.status !== 400) reportFailure(url, err, res.status)
    throw err
  }
  try {
    const value = read(text, body)
    reportOk(url)
    return value
  } catch (e) {
    reportFailure(url, e)
    throw e
  }
}

// GET (or POST) that returns the parsed JSON
export const getJson = (
  url: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<unknown> =>
  request(url, init, timeoutMs, (text) => {
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new Error('The answer is not JSON any more (the service may have changed)')
    }
  })

// GET that returns the bytes (spreadsheets)
export const getBytes = (
  url: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Buffer> => request(url, init, timeoutMs, (_, body) => body)

// GET that returns the body as text (CSV sources)
export const getText = (
  url: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<string> =>
  request(url, init, timeoutMs, (text) => {
    if (/^\s*<(!doctype|html)/i.test(text))
      throw new Error('The answer is a web page, not data (the service may have changed)')
    return text
  })

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

// The source says this symbol does not exist (no point retrying)
export class UnknownSymbolError extends Error {}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

// At most one call every `minMs` (sources that ask for a pause between requests)
export class Spacer {
  private next = 0
  constructor(private readonly minMs: number) {}
  async wait(): Promise<void> {
    const now = Date.now()
    const at = Math.max(now, this.next)
    this.next = at + this.minMs
    if (at > now) await sleep(at - now)
  }
}

// `capacity` calls at once, then `capacity` more per `perMs` (free plans with a calls-per-minute limit)
export class TokenBucket {
  private tokens: number
  private last = Date.now()
  constructor(
    private readonly capacity: number,
    private readonly perMs: number
  ) {
    this.tokens = capacity
  }
  async take(): Promise<void> {
    for (;;) {
      const now = Date.now()
      this.tokens = Math.min(
        this.capacity,
        this.tokens + ((now - this.last) / this.perMs) * this.capacity
      )
      this.last = now
      if (this.tokens >= 1) {
        this.tokens -= 1
        return
      }
      await sleep(Math.ceil(((1 - this.tokens) / this.capacity) * this.perMs) + 20)
    }
  }
}

// Results of a symbol search, best first: starts with the query, then shorter names
export function rankByQuery<T>(items: T[], query: string, symbolOf: (x: T) => string): T[] {
  const q = query.trim().toUpperCase()
  if (!q) return items.slice().sort((a, b) => symbolOf(a).localeCompare(symbolOf(b)))
  return items
    .filter((x) => symbolOf(x).toUpperCase().includes(q))
    .sort((a, b) => {
      const sa = symbolOf(a).toUpperCase()
      const sb = symbolOf(b).toUpperCase()
      const prefix = Number(sb.startsWith(q)) - Number(sa.startsWith(q))
      if (prefix !== 0) return prefix
      return sa.length - sb.length || sa.localeCompare(sb)
    })
}

// Sorts oldest first and drops candles with the same time (keeps the last one) and invalid ones
export function cleanCandles(candles: Candle[]): Candle[] {
  const sorted = candles
    .map((c) => (Number.isFinite(c.volume) ? c : { ...c, volume: 0 }))
    .filter(
      (c) =>
        Number.isFinite(c.time) &&
        Number.isFinite(c.open) &&
        Number.isFinite(c.high) &&
        Number.isFinite(c.low) &&
        Number.isFinite(c.close)
    )
    .sort((a, b) => a.time - b.time)
  const out: Candle[] = []
  for (const c of sorted) {
    const last = out[out.length - 1]
    if (last && last.time === c.time) out[out.length - 1] = c
    else out.push(c)
  }
  return out
}

// The same, on a successful answer (the candles a chart receives must be sorted with one bar per time)
export const cleanResponse = (res: CandlesResponse): CandlesResponse =>
  res.ok ? { ...res, candles: cleanCandles(res.candles) } : res
