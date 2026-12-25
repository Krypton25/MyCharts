import { BrowserWindow } from 'electron'
import { randomBytes } from 'crypto'
import type { PrefChange } from '../shared/sync'

// Revisions of the active profile's preferences and the push to every client (docs/sync.md). The main process is the
// only source of truth: the window, the browsers and the main process itself all write through ProfileStore.setPref,
// which calls prefWritten() here.

// This opening of the profile: a browser that sees another one reloads, a write that carries another one is refused
const newEpoch = (): string => randomBytes(6).toString('hex')
let epoch = newEpoch()
export const syncEpoch = (): string => epoch

type Sink = (channel: string, payload: unknown) => void
const sinks = new Set<Sink>()

// The local server registers its web clients here
export function addSink(sink: Sink): () => void {
  sinks.add(sink)
  return () => sinks.delete(sink)
}

// An event for every window and every web client
export function broadcast(channel: string, payload?: unknown): void {
  for (const w of BrowserWindow.getAllWindows())
    if (!w.isDestroyed()) w.webContents.send(channel, payload)
  sinks.forEach((s) => s(channel, payload))
}

let rev = 0
const revs = new Map<string, number>()
const writers = new Map<string, string>() // key -> id of the last api that wrote it ('' = the main process)

export const keyRev = (key: string): number => revs.get(key) ?? 0
export const revsSnapshot = (): Record<string, number> => Object.fromEntries(revs)

// A write based on an older revision than the key's, made by someone else meanwhile, would erase their change; one
// that was meant for another profile, or for a copy read before the app restarted, would replace this profile's value
export function isStale(
  key: string,
  baseRev: number | undefined,
  client: string | undefined,
  writerEpoch: string | undefined
): boolean {
  if (writerEpoch !== undefined && writerEpoch !== epoch) return true
  if (typeof baseRev !== 'number') return false
  return keyRev(key) > baseRev && writers.get(key) !== (client ?? '')
}

export function prefWritten(key: string, value: unknown, client?: string): number {
  rev++
  revs.set(key, rev)
  writers.set(key, client ?? '')
  const change: PrefChange = { key, value, rev, client }
  broadcast('prefs:changed', change)
  return rev
}

// Another profile is active: every revision starts over
export function prefsReset(): void {
  epoch = newEpoch()
  revs.clear()
  writers.clear()
  rev++
  broadcast('prefs:reset', { rev })
}
