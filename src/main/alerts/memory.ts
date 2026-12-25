import { createHash } from 'crypto'
import type { BarSeen } from '../../shared/priceMoves'
import { asArray, asRecord } from '../../shared/values'

// What an alert remembers from one check to the next (price, last bar examined, side of the level), kept in the
// profile: what happened while the app was closed is told at the next start, and nothing is told twice.

export interface Memory {
  alertId: string
  label?: string // "SYMBOL tf" for a pair of a watchlist or multi-timeframe alert (shown before its errors)
  sig: string // what the alert watches: any change starts the memory over
  nextAt: number
  checkedAt?: number
  error?: string
  lastBar?: number // indicators: start of the newest bar read
  // the rest is saved
  prevClose?: number
  bar?: BarSeen // the last bar of the last check
  levels?: (number | null)[] // where the lines of a drawing were at the last check
  baseline?: number // time of the last closed bar already examined
  firedBar?: number // live mode: bar of the last signal (a forming bar is examined again at each check)
  seen?: string[] // live mode, signals already reported
  events?: number[] // event alerts: dates already announced
  inState?: boolean // above / below alerts: the value was on the watched side at the last check
}

export interface StateStore {
  readState: (key: string) => unknown
  writeState: (key: string, value: unknown) => void
}

const KEY = 'alertMemory'
const SAVE_MS = 60_000 // the price of every check changes: not written each time
const MAX_SAVED = 3000
const FORGET_MS = 7 * 86_400_000 // an app closed for longer starts afresh, not with a week of old signals
const SAVED = [
  'prevClose',
  'bar',
  'levels',
  'baseline',
  'firedBar',
  'seen',
  'events',
  'inState'
] as const

export const signatureOf = (watched: unknown): string =>
  createHash('sha1').update(JSON.stringify(watched)).digest('base64').slice(0, 16)

export const memories = new Map<string, Memory>() // of the profile open now
let savedAt = 0

export function loadMemories(store: StateStore): void {
  memories.clear()
  const oldest = Date.now() - FORGET_MS
  for (const raw of asArray(store.readState(KEY)).map(asRecord)) {
    const { key, alertId, sig, checkedAt } = raw
    if (typeof key !== 'string' || typeof alertId !== 'string' || typeof sig !== 'string') continue
    if (typeof checkedAt !== 'number' || checkedAt < oldest) continue
    const kept = Object.fromEntries(SAVED.filter((k) => k in raw).map((k) => [k, raw[k]]))
    memories.set(key, { alertId, sig, checkedAt, nextAt: 0, ...(kept as Partial<Memory>) })
  }
  savedAt = Date.now()
}

export function saveMemories(store: StateStore, now = false): void {
  if (!now && Date.now() - savedAt < SAVE_MS) return
  savedAt = Date.now()
  const list = [...memories]
    .filter(([, m]) => m.checkedAt !== undefined)
    .slice(0, MAX_SAVED)
    .map(([key, m]) => ({
      key,
      alertId: m.alertId,
      sig: m.sig,
      checkedAt: m.checkedAt,
      ...Object.fromEntries(SAVED.filter((k) => m[k] !== undefined).map((k) => [k, m[k]]))
    }))
  store.writeState(KEY, list)
}
