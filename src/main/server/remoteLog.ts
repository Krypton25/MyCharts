import { app } from 'electron'
import { readJson, writeJson } from '../jsonFile'
import { asRecord } from '../../shared/values'
import type { RemoteCall } from '../../shared/server'

// What the other devices ask of the local server (server.ts), for the Activity tab of the Agent panel. A phone with a
// Live chart asks several times a second: the same call from the same address on the same day is one line, counted.

const FILE = 'remote-log.json'
const MAX_CALLS = 200
const SAVE_MS = 30_000
const TELL_MS = 3000

let calls: RemoteCall[] | null = null
let saveTimer: NodeJS.Timeout | null = null
let tellTimer: NodeJS.Timeout | null = null
let tell: () => void = () => undefined
export const onRemoteLog = (cb: () => void): void => {
  tell = cb
}

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
const day = (time: number): string => new Date(time).toDateString()

function load(): RemoteCall[] {
  const raw = calls ?? readJson(FILE)
  calls ??= (Array.isArray(raw) ? raw : [])
    .map(asRecord)
    .filter((e) => typeof e.last === 'number' && typeof e.count === 'number')
    .map((e) => ({
      client: text(e.client, 64),
      call: text(e.call, 80),
      ok: e.ok !== false,
      ...(typeof e.error === 'string' ? { error: text(e.error, 200) } : {}),
      count: e.count as number,
      last: e.last as number
    }))
    .slice(0, MAX_CALLS)
  return calls
}

function changed(): void {
  saveTimer ??= setTimeout(() => {
    saveTimer = null
    writeJson(FILE, load())
  }, SAVE_MS)
  tellTimer ??= setTimeout(() => {
    tellTimer = null
    tell()
  }, TELL_MS)
}

app.on('will-quit', () => saveTimer && writeJson(FILE, load()))

export function addRemoteCall(client: string, call: string, error?: string): void {
  const now = Date.now()
  const ok = error === undefined
  const same = (e: RemoteCall): boolean =>
    e.client === client && e.call === call && e.ok === ok && day(e.last) === day(now)
  const known = load().find(same)
  const entry: RemoteCall = {
    client: client.slice(0, 64),
    call: call.slice(0, 80),
    ok,
    ...(error === undefined ? {} : { error: error.slice(0, 200) }),
    count: (known?.count ?? 0) + 1,
    last: now
  }
  calls = [entry, ...load().filter((e) => e !== known)].slice(0, MAX_CALLS)
  changed()
}
export const listRemoteCalls = (): RemoteCall[] => load()
export function clearRemoteCalls(): void {
  calls = []
  writeJson(FILE, calls)
  tell()
}
