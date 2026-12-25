import { createHmac, randomBytes } from 'node:crypto'
import { handle } from '../rpc'
import { readJson, writeJson } from '../jsonFile'
import { decrypt, encrypt } from '../secret'
import { newId } from '../../shared/newId'
import { asArray, asNumber, asRecord, errorText } from '../../shared/values'
import { webhookUrlProblem, type WebhookMessage, type WebhookState } from '../../shared/webhook'

// Sends the alerts that ask for it to the address of the person (shared/webhook.ts), one after the other, the oldest
// first. What is not delivered waits in the file, restarts included, and is tried again for a day. Each request carries
// its time and a signature: HMAC-SHA256, with the shared secret, of "<time>.<body>".

const FILE = 'webhook.json'
const RETRY_MS = [30_000, 120_000, 600_000, 1_800_000] // then every 30 minutes
const GIVE_UP_MS = 24 * 3600_000 // a signal of yesterday is not one any more
const TIMEOUT_MS = 10_000
const MAX_WAITING = 50
// The message was read and refused: the same one would be refused again. Any other answer (wrong secret, wrong path,
// program not ready) can be put right within the day.
const FINAL = new Set([400, 409, 410, 422])

interface Waiting {
  message: WebhookMessage
  tries: number
}
interface Saved {
  url: string
  secret: string // encrypted (main/secret.ts), '' = none
  waiting: Waiting[]
  last?: WebhookState['last']
}

let saved: Saved | null = null
function store(): Saved {
  if (saved) return saved
  const raw = asRecord(readJson(FILE))
  const url = typeof raw.url === 'string' && webhookUrlProblem(raw.url) === null ? raw.url : ''
  const waiting = asArray(raw.waiting).flatMap((w): Waiting[] => {
    const { message, tries } = asRecord(w)
    const m = asRecord(message)
    return typeof m.id === 'string' && typeof m.time === 'number'
      ? [{ message: m as unknown as WebhookMessage, tries: asNumber(tries) ?? 0 }]
      : []
  })
  return (saved = { url, secret: typeof raw.secret === 'string' ? raw.secret : '', waiting })
}
function save(patch: Partial<Saved>): void {
  saved = { ...store(), ...patch }
  writeJson(FILE, saved)
}

const state = (): WebhookState => {
  const { url, secret, waiting, last } = store()
  return { url, hasSecret: secret !== '', waiting: waiting.length, ...(last ? { last } : {}) }
}

// The answer of the program: the `text` of a JSON one, else its first words
function wordsOf(answer: string): string {
  try {
    const { text } = asRecord(JSON.parse(answer) as unknown)
    if (typeof text === 'string') return text.slice(0, 120)
  } catch {
    // plain text
  }
  return answer.slice(0, 120)
}

// delivered: done with it, accepted or refused for good
async function deliver(
  message: WebhookMessage
): Promise<{ delivered: boolean; ok: boolean; text: string }> {
  const { url, secret } = store()
  const key = decrypt(secret)
  if (!url || !key) return { delivered: false, ok: false, text: 'No address or no secret' }
  const body = JSON.stringify(message)
  const time = String(Date.now())
  try {
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'Content-Type': 'application/json',
        'X-Signal-Time': time,
        'X-Signal-Signature': `sha256=${createHmac('sha256', key).update(`${time}.${body}`).digest('hex')}`
      },
      body
    })
    const text = [`HTTP ${res.status}`, wordsOf(await res.text().catch(() => ''))]
    return {
      delivered: res.ok || FINAL.has(res.status),
      ok: res.ok,
      text: text.filter(Boolean).join(' · ')
    }
  } catch (e) {
    const cause = asRecord(asRecord(e).cause).code
    return { delivered: false, ok: false, text: typeof cause === 'string' ? cause : errorText(e) }
  }
}

let timer: NodeJS.Timeout | undefined
let sending = false
async function flush(): Promise<void> {
  if (sending) return
  sending = true
  clearTimeout(timer)
  try {
    for (;;) {
      const fresh = store().waiting.filter((w) => Date.now() - w.message.time < GIVE_UP_MS)
      if (fresh.length !== store().waiting.length) save({ waiting: fresh })
      const [first] = fresh
      if (!first) return
      const { delivered, ok, text } = await deliver(first.message)
      const last = { at: Date.now(), ok, text }
      const others = store().waiting.filter((w) => w.message.id !== first.message.id)
      if (delivered) {
        save({ waiting: others, last })
        continue
      }
      save({ waiting: [{ ...first, tries: first.tries + 1 }, ...others], last })
      timer = setTimeout(() => void flush(), RETRY_MS[Math.min(first.tries, RETRY_MS.length - 1)])
      return
    }
  } finally {
    sending = false
  }
}

export function sendWebhook(message: WebhookMessage): void {
  if (!store().url) return
  save({ waiting: [...store().waiting, { message, tries: 0 }].slice(-MAX_WAITING) })
  void flush()
}

export function registerWebhook(): void {
  handle('webhook:state', () => state())
  handle('webhook:url', (_event, raw: unknown): WebhookState => {
    const url = String(raw ?? '').trim()
    if (url !== '' && webhookUrlProblem(url)) throw new Error('This address cannot be used')
    save({ url, last: undefined, ...(url === '' ? { waiting: [] } : {}) })
    return state()
  })
  // Shown once, to be copied in the program that receives the messages
  handle('webhook:secret', (): string => {
    const secret = randomBytes(32).toString('base64url')
    save({ secret: encrypt(secret), last: undefined })
    return secret
  })
  handle('webhook:test', async (): Promise<WebhookState> => {
    const { ok, text } = await deliver({
      id: newId(),
      test: true,
      alert: 'Test',
      source: '',
      symbol: '',
      timeframe: '',
      time: Date.now(),
      message: 'Test message'
    })
    save({ last: { at: Date.now(), ok, text } })
    return state()
  })
  if (store().waiting.length > 0) timer = setTimeout(() => void flush(), 5000)
}
