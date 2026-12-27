import { createHash, randomBytes } from 'node:crypto'
import { SIGN_IN_MINUTES, VIEW_PREFIX, type BrowserView } from '../../shared/server'
import { asRecord } from '../../shared/values'

// Codes that sign one more browser in without showing the server's token (Settings > System of the web client): each
// works once, for a few minutes. Kept in memory only, by their hash: a restart forgets them. A browser that goes from the
// http address to the https one leaves its view (tabs, layout, alert settings) with the code and finds it there.

const MAX_CODES = 5 // waiting at once: the oldest goes
const MAX_VIEW = 3_000_000 // characters
const LIFE_MS = SIGN_IN_MINUTES * 60_000

const codes = new Map<string, { end: number; view?: BrowserView }>() // by the hash of the code
const digest = (code: string): string => createHash('sha256').update(code).digest('hex')

function viewOf(value: unknown): BrowserView | undefined {
  const entries = Object.entries(asRecord(value)).filter(
    (e): e is [string, string] => e[0].startsWith(VIEW_PREFIX) && typeof e[1] === 'string'
  )
  const size = entries.reduce((n, [k, v]) => n + k.length + v.length, 0)
  return entries.length > 0 && size <= MAX_VIEW ? Object.fromEntries(entries) : undefined
}

export function newSignInCode(view?: unknown): string {
  const code = randomBytes(16).toString('hex')
  codes.set(digest(code), { end: Date.now() + LIFE_MS, view: viewOf(view) })
  while (codes.size > MAX_CODES) codes.delete(codes.keys().next().value as string)
  return code
}

// null: unknown, already used or too old
export function takeSignInCode(code: unknown): { view?: BrowserView } | null {
  if (typeof code !== 'string') return null
  const key = digest(code)
  const kept = codes.get(key)
  codes.delete(key)
  return kept && Date.now() < kept.end ? { view: kept.view } : null
}

export const forgetSignInCodes = (): void => codes.clear()
