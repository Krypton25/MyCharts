import { readJson, writeJson } from '../jsonFile'
import { decrypt, encrypt } from '../secret'
import { asRecord } from '../../shared/values'

// API keys of the data sources that need one, encrypted (secret.ts), shared by all profiles. Never sent to the
// renderer: it only learns whether a key is set.

type KeyMap = Record<string, Record<string, string>> // provider id -> field id -> stored value

const FILE = 'provider-keys.json'
const isText = (entry: [string, unknown]): entry is [string, string] => typeof entry[1] === 'string'

let cache: KeyMap | null = null
const load = (): KeyMap =>
  (cache ??= Object.fromEntries(
    Object.entries(asRecord(readJson(FILE))).map(([id, fields]) => [
      id,
      Object.fromEntries(Object.entries(asRecord(fields)).filter(isText))
    ])
  ))

let changes = 0
export const keyChanges = (): number => changes // an answer kept from before a key changed is not used again

function save(next: KeyMap): void {
  if (!writeJson(FILE, next)) throw new Error('The key could not be saved')
  cache = next
  changes++
}

// Decrypted values of a source (null if one of its fields is missing)
export function getKeys(providerId: string, fields: string[]): Record<string, string> | null {
  const stored = load()[providerId]
  if (!stored) return null
  const out: Record<string, string> = {}
  for (const f of fields) {
    const v = stored[f] ? decrypt(stored[f]) : null
    if (!v) return null
    out[f] = v
  }
  return out
}

export function hasKeys(providerId: string, fields: string[]): boolean {
  return getKeys(providerId, fields) !== null
}

export function clearKeys(providerId: string): void {
  save(Object.fromEntries(Object.entries(load()).filter(([id]) => id !== providerId)))
}

export function setKeys(providerId: string, values: Record<string, string>): void {
  const kept = Object.entries(values)
    .map(([k, v]) => [k, String(v ?? '').trim()])
    .filter(([, v]) => v !== '' && v.length <= 300)
    .map(([k, v]) => [k, encrypt(v)])
  if (kept.length === 0) return clearKeys(providerId)
  save({ ...load(), [providerId]: Object.fromEntries(kept) })
}
