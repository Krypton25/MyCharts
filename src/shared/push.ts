// Notifications of the alerts on a phone or a browser whose page is closed (Web Push). See main/push/push.ts.

export interface PushSubscriptionInfo {
  endpoint: string // address given by the browser's own push service
  p256dh: string // public key of the browser, base64url
  auth: string // secret shared with the browser, base64url
}

// What a device is told: the PC's public key, and whether the PC still sends to it
export interface PushState {
  key: string
  known: boolean
  https?: string // private https address of the PC, for a page opened on another one
}

export interface PushDevice {
  id: string
  name: string // "Firefox, Android"
  addedAt: number // ms
  error?: string // why the last message was not taken
}

// Written by the PC, read by the service worker (renderer/public/sw.js)
export interface PushMessage {
  title: string
  body: string
  tag: string // a second message with the same one replaces the first
  silent: boolean
  test?: boolean // shown even when the page is on screen
  open?: { providerId: string; symbol: string }
}

// The push services of the browsers. The PC writes to no other address, whatever a page asks.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge (Android), Brave, Samsung Internet
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /^([a-z0-9-]+\.)*push\.apple\.com$/, // Safari
  /^([a-z0-9-]+\.)*notify\.windows\.com$/ // Edge (Windows)
]
export function isPushEndpoint(raw: string): boolean {
  if (raw.length > 2000 || !URL.canParse(raw)) return false
  const { protocol, hostname, port, username } = new URL(raw)
  return (
    protocol === 'https:' &&
    port === '' &&
    username === '' &&
    PUSH_HOSTS.some((h) => h.test(hostname))
  )
}
