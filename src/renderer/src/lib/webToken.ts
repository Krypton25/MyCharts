import { VIEW_PREFIX } from '../../../shared/server'
import { asRecord } from '../../../shared/values'
import { writeKeptView } from './keptView'

// The server's token, kept by the browser for one address of the PC (lib/webApi.ts)
const TOKEN_KEY = 'mycharts.token'

export const keptToken = (): string | null => localStorage.getItem(TOKEN_KEY)
export const keepToken = (token: string): void => localStorage.setItem(TOKEN_KEY, token)

// A link that signs another browser in, once (main/server/signInCodes.ts): the code, never the token. Not after a #: opened
// in a tab already on this page, the browser would load nothing.
export const signInLink = (code: string, address = location.origin): string =>
  `${address}/?code=${code}`

const viewKeys = (): string[] =>
  Object.keys(localStorage).filter((key) => key.startsWith(VIEW_PREFIX))

// Goes to another address of the same PC (http to https), signed in and with this page's view: for a browser they are two
// sites, each with its own storage
export async function moveTo(address: string): Promise<void> {
  writeKeptView()
  const view = Object.fromEntries(viewKeys().map((key) => [key, localStorage.getItem(key) ?? '']))
  location.assign(signInLink(await window.api.server.signInCode(view), address))
}

// The view that came along replaces the one this address had kept
function putView(view: unknown): void {
  const entries = Object.entries(asRecord(view)).filter(([key]) => key.startsWith(VIEW_PREFIX))
  if (entries.length === 0) return
  viewKeys().forEach((key) => localStorage.removeItem(key))
  entries.forEach(([key, value]) => localStorage.setItem(key, String(value)))
}

// The page was opened by such a link: null = it was not, false = the link was already used or too old
export async function takeSignInLink(): Promise<boolean | null> {
  const url = new URL(location.href)
  const code = url.searchParams.get('code')
  if (!code) return null
  url.searchParams.delete('code')
  history.replaceState(null, '', url.pathname + url.search + url.hash)
  const answer = await fetch('/api/signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code })
  })
    .then((r) => r.json() as Promise<{ token?: unknown; view?: unknown }>)
    .catch(() => ({ token: undefined, view: undefined }))
  if (typeof answer.token !== 'string') return false
  keepToken(answer.token)
  putView(answer.view)
  return true
}
