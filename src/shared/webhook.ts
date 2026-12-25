import { asRecord } from './values'

// Webhook of the alerts (main/alerts/webhook.ts): an alert that fires can also be sent, signed, to one address chosen by
// the person, for a program of their own. The app sends and forgets: it holds no account and places no order.

export interface WebhookMessage {
  id: string // the same at each new try: a message received twice counts once
  test: boolean
  alert: string // name of the alert
  source: string
  symbol: string
  timeframe: string
  time: number // ms since epoch, when the alert fired
  message: string
  data?: Record<string, unknown> // what a script gave between braces at the end of its alert() text
}

export interface WebhookState {
  url: string // '' = none
  hasSecret: boolean
  waiting: number // messages not delivered yet, tried again
  last?: { at: number; ok: boolean; text: string } // how the last try ended
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
// Why this address is refused; null when it can be used. Out of this computer, only encrypted.
export function webhookUrlProblem(url: string): 'invalid' | 'plain' | null {
  const parsed = URL.canParse(url) ? new URL(url) : null
  if (!parsed || !/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password)
    return 'invalid'
  return parsed.protocol === 'https:' || LOCAL_HOSTS.has(parsed.hostname) ? null : 'plain'
}

// alert('Long 0.5 {"target":0.5}'): the words are for the person, the object at the end for the program that receives it
export function splitSignal(raw: string): { text: string; data?: Record<string, unknown> } {
  const at = raw.indexOf('{')
  if (at < 0 || !raw.trimEnd().endsWith('}')) return { text: raw }
  try {
    const data = asRecord(JSON.parse(raw.slice(at)) as unknown)
    return { text: raw.slice(0, at).trim(), data }
  } catch {
    return { text: raw }
  }
}
