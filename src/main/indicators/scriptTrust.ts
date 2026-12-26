import { createHash } from 'node:crypto'
import { codeKey } from '../../shared/codeKey'

// Scripts (indicators, strategies, alerts, screener filters) run isolated (indicators/sandbox.ts), and still: a remote
// client (browser through the local server) may only run code that is already on the PC: the scripts included with the
// app (sent by the desktop window at start-up, scripts:trust) and the ones saved in the profile. It can neither run new
// code nor save some through prefs:set. docs/server.md, « Scripts from a remote client ».

const trusted = new Set<string>()
const named = new Map<string, string>() // the same codes by their short name (shared/codeKey.ts), oldest first
const NAMED_MAX = 1000
const hash = (code: string): string => createHash('sha256').update(code).digest('base64')

let readPrefs: (() => Record<string, unknown>) | null = null
export const setTrustPrefsReader = (fn: () => Record<string, unknown>): void => {
  readPrefs = fn
}

export const trustCodes = (codes: unknown): void => {
  if (Array.isArray(codes))
    codes
      .filter((c): c is string => typeof c === 'string')
      .forEach((c) => {
        const h = hash(c)
        if (trusted.has(h)) return
        trusted.add(h)
        named.set(codeKey(c), c)
        if (named.size > NAMED_MAX) named.delete(named.keys().next().value as string)
      })
}
export const codeNamed = (key: string): string | undefined => named.get(key)

// Every script source held in a value: `code` and `original` (included script edited in place) fields, at any depth
const codesIn = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(codesIn)
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([k, v]) =>
    (k === 'code' || k === 'original') && typeof v === 'string' ? [v] : codesIn(v)
  )
}

// Known code, or saved in the profile (read again only when a code is not known yet)
export function isTrustedCode(code: string): boolean {
  const h = hash(code)
  if (trusted.has(h)) return true
  try {
    trustCodes(codesIn(readPrefs?.() ?? {}))
  } catch {
    return false
  }
  return trusted.has(h)
}

// « Other devices can run scripts » of the Server popover (main/server/server.ts)
let scriptsAllowed: () => boolean = () => true
export const setRemoteScriptsReader = (fn: () => boolean): void => {
  scriptsAllowed = fn
}

const CODE_CHANNELS: Record<string, (arg: Record<string, unknown>) => unknown[]> = {
  'indicators:run': (a) => [a.code],
  // a rule strategy has no code of its own (written by the main process): only the scripts its conditions name
  'strategy:run': (a) => [
    ...(a.rules === undefined ? [a.code] : []),
    ...Object.values((a.scripts as Record<string, unknown> | undefined) ?? {})
  ],
  'strategy:optimize': (a) => [
    ...(a.rules === undefined ? [a.code] : []),
    ...Object.values((a.scripts as Record<string, unknown> | undefined) ?? {})
  ],
  'screener:scan': (a) => Object.values((a.scripts as Record<string, unknown> | undefined) ?? {}),
  'prefs:set': (a) => codesIn(a.value)
}

// Throws when a remote call carries script code that is not on the PC
export function checkRemoteCode(channel: string, args: unknown[]): void {
  const pick = CODE_CHANNELS[channel]
  const arg = args[0]
  if (!pick || arg === null || typeof arg !== 'object') return
  const codes = pick(arg as Record<string, unknown>)
  if (channel !== 'prefs:set' && codes.length > 0 && !scriptsAllowed())
    throw new Error('Scripts are switched off for the other devices (Server menu, on the PC)')
  if (codes.some((c) => typeof c !== 'string' || !isTrustedCode(c)))
    throw new Error(
      'Only scripts saved on the PC can run from a remote client: save this script in the app on the PC first'
    )
}
