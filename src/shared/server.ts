import { EDITION } from './edition'
// Local server: the app's data for the other devices of the same person. See main/server/server.ts and docs/server.md.

export type ServerBind = 'lan' | 'local' // lan: every network card of the PC (home network, Tailscale); local: this PC only (a tunnel)

export interface ServerSettingsView {
  enabled: boolean // started with the app
  port: number
  bind: ServerBind
  remoteScripts: boolean // off: the other devices cannot run any script (indicators, backtests, script filters)
  tunnel: 'none' | 'cloudflare' // a Cloudflare quick tunnel started with the server (Tailscale needs nothing here)
}

// A call of another device (main/server/remoteLog.ts): the same one on the same day is one line, counted
export interface RemoteCall {
  client: string // address
  call: string // channel, route, or the agent's name
  ok: boolean
  error?: string // why it was refused, or failed
  count: number
  last: number // ms
}

export interface ServerAddress {
  label: string // "Wi-Fi", "Ethernet", "Tailscale", "This computer"…
  url: string
}

export const SIGN_IN_MINUTES = 5 // life of a link that signs another browser in (main/server/signInCodes.ts)
// What a browser keeps for itself (docs/sync.md): its localStorage under this prefix
export const VIEW_PREFIX = 'mycharts.view.'
export type BrowserView = Record<string, string>

// The https address of this PC on the tailnet (tailscale serve): browsers only allow notifications there.
// needsAccount: « HTTPS Certificates » is still off in the Tailscale account; taken: something else is served there
export type TailscaleHttps = 'on' | 'off' | 'needsAccount' | 'taken'

export interface TunnelState {
  installed: boolean
  path?: string // where the program was found
  running?: boolean
  url?: string // public address (Cloudflare) or the name on the tailnet (Tailscale)
  https?: TailscaleHttps // Tailscale only: the private https address
  ip?: string // Tailscale address of this PC (100.x.y.z)
  error?: string
}

export interface ServerStatus {
  settings: ServerSettingsView
  running: boolean
  error?: string // could not listen (port taken…)
  addresses: ServerAddress[]
  clientCount: number // distinct addresses seen in the last 10 minutes
  requests: number // since the server started
  tailscale: TunnelState
  cloudflare: TunnelState
}

export const SERVER_DEFAULT_PORT = EDITION.serverPort
