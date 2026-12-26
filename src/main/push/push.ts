import { handle } from '../rpc'
import { readJson, writeJson } from '../jsonFile'
import { decrypt, encrypt } from '../secret'
import { newId } from '../../shared/newId'
import { asArray, asNumber, asRecord, errorText } from '../../shared/values'
import type { AlertFiredEvent } from '../../shared/alerts'
import {
  isPushEndpoint,
  type PushDevice,
  type PushMessage,
  type PushState,
  type PushSubscriptionInfo
} from '../../shared/push'
import {
  encryptPush,
  MAX_PLAIN,
  newVapidKeys,
  subscriptionIsValid,
  vapidHeader,
  type VapidKeys
} from './webPush'

// Notifications of the alerts on the devices that asked for them, page closed included. A device subscribes from its own
// browser (Alerts panel); nothing leaves the PC before. The message goes through the push service of that browser
// (Google, Mozilla, Apple, Microsoft), encrypted for the device.

const FILE = 'push.json'
const MAX_DEVICES = 10
const TTL_SEC = 4 * 3600 // a phone switched off: an older signal is no news any more
const TIMEOUT_MS = 15_000
const RETRY_MS = [5_000, 60_000]
const TEST_AFTER_MS = 6_000 // the time to lock the phone
const MAX_BODY_TEXT = 400

type Device = PushDevice & PushSubscriptionInfo
interface Saved {
  publicKey: string
  privateKey: string // encrypted (main/secret.ts)
  devices: Device[]
}

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
function subscriptionOf(v: unknown): PushSubscriptionInfo | null {
  const r = asRecord(v)
  const s = {
    endpoint: typeof r.endpoint === 'string' ? r.endpoint : '',
    p256dh: text(r.p256dh, 200),
    auth: text(r.auth, 100)
  }
  return isPushEndpoint(s.endpoint) && subscriptionIsValid(s) ? s : null
}

let saved: Saved | null = null
function store(): Saved {
  if (saved) return saved
  const file = asRecord(readJson(FILE))
  const devices = asArray(file.devices).flatMap((d): Device[] => {
    const s = subscriptionOf(d)
    const r = asRecord(d)
    return s && typeof r.id === 'string'
      ? [{ ...s, id: r.id, name: text(r.name, 60), addedAt: asNumber(r.addedAt) ?? 0 }]
      : []
  })
  return (saved = {
    publicKey: text(file.publicKey, 200),
    privateKey: text(file.privateKey, 2000),
    devices
  })
}

function save(patch: Partial<Saved>): void {
  saved = { ...store(), ...patch }
  writeJson(FILE, saved)
}

const pushDevices = (): PushDevice[] =>
  store().devices.map(({ id, name, addedAt, error }) => ({
    id,
    name,
    addedAt,
    ...(error ? { error } : {})
  }))

// The keys of this PC, made at the first subscription. If the system no longer gives the private one back, new keys: the
// devices were subscribed with the old ones and must do it again.
function keys(): VapidKeys {
  const { publicKey, privateKey } = store()
  const known = publicKey && privateKey ? decrypt(privateKey) : null
  if (known) return { publicKey, privateKey: known }
  const made = newVapidKeys()
  save({ publicKey: made.publicKey, privateKey: encrypt(made.privateKey), devices: [] })
  return made
}

const wait = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms))
const isGone = (status: number): boolean => status === 404 || status === 410
const mayPass = (status: number): boolean => status === 0 || status === 429 || status >= 500

async function post(to: Device, message: PushMessage): Promise<{ status: number; why: string }> {
  try {
    const res = await fetch(to.endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Authorization: vapidHeader(to.endpoint, keys()),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(TTL_SEC),
        Urgency: 'high'
      },
      body: new Uint8Array(encryptPush(JSON.stringify(message).slice(0, MAX_PLAIN), to))
    })
    await res.body?.cancel()
    return { status: res.status, why: `HTTP ${res.status}` }
  } catch (e) {
    return { status: 0, why: errorText(e) }
  }
}

const isKept = (id: string): boolean => store().devices.some((d) => d.id === id)

// Tried again when the network or the service fails; a device that left is forgotten
async function deliver(to: Device, message: PushMessage): Promise<string | undefined> {
  let last = await post(to, message)
  for (const ms of RETRY_MS) {
    if (!mayPass(last.status)) break
    await wait(ms)
    if (!isKept(to.id)) return undefined
    last = await post(to, message)
  }
  const error = last.status >= 200 && last.status < 300 ? undefined : last.why
  const { devices } = store()
  const kept = devices.find((d) => d.id === to.id)
  if (isGone(last.status)) save({ devices: devices.filter((d) => d.id !== to.id) })
  else if (kept && kept.error !== error)
    save({ devices: devices.map((d) => (d.id === to.id ? { ...d, error } : d)) })
  return error
}

export function pushAlert({ entry, sound }: AlertFiredEvent): void {
  const message: PushMessage = {
    title: `${entry.name} · ${entry.symbol}`.slice(0, 120),
    body: entry.message.slice(0, MAX_BODY_TEXT),
    tag: entry.id,
    silent: !sound,
    ...(entry.providerId && entry.symbol
      ? { open: { providerId: entry.providerId, symbol: entry.symbol } }
      : {})
  }
  for (const d of store().devices) void deliver(d, message)
}

const forgetDevice = (id: string): void =>
  save({ devices: store().devices.filter((d) => d.id !== id) })

// A new token of the server cuts every device off: their notifications too
export const forgetDevices = (): void => {
  if (store().devices.length > 0) save({ devices: [] })
}

const byEndpoint = (endpoint: unknown): Device | undefined =>
  store().devices.find((d) => d.endpoint === endpoint)

export function registerPush(httpsAddress: () => string | undefined): void {
  // reachable from a browser (rpcAllow.ts): a device only ever speaks of its own address
  handle('push:state', (_event, endpoint: unknown): PushState => ({
    key: keys().publicKey,
    known: byEndpoint(endpoint) !== undefined,
    https: httpsAddress()
  }))
  handle('push:subscribe', (_event, sub: unknown, name: unknown): void => {
    const s = subscriptionOf(sub)
    if (!s) throw new Error('This browser gave an address that cannot be used')
    const others = store().devices.filter((d) => d.endpoint !== s.endpoint)
    if (others.length >= MAX_DEVICES)
      throw new Error(`${MAX_DEVICES} devices at most: remove one on the PC (Server button)`)
    const device: Device = {
      ...s,
      id: newId(),
      name: text(name, 60) || 'Browser',
      addedAt: Date.now()
    }
    save({ devices: [...others, device] })
  })
  handle('push:unsubscribe', (_event, endpoint: unknown): void => {
    const d = byEndpoint(endpoint)
    if (d) forgetDevice(d.id)
  })
  handle('push:test', async (_event, endpoint: unknown): Promise<void> => {
    const d = byEndpoint(endpoint)
    if (!d) throw new Error('This device is no longer registered on the PC')
    await wait(TEST_AFTER_MS)
    const error = await deliver(d, {
      title: 'MyCharts',
      body: 'Test: the alerts of your PC reach this device',
      tag: 'test',
      silent: false,
      test: true
    })
    if (error) throw new Error(error)
  })
  // the window only
  handle('push:devices', (): PushDevice[] => pushDevices())
  handle('push:forget', (_event, id: unknown): PushDevice[] => {
    if (typeof id === 'string') forgetDevice(id)
    return pushDevices()
  })
}
