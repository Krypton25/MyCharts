import { app, ipcMain } from 'electron'
import { handle } from '../rpc'
import { getAppSettings, HIDDEN_START_ARG, setAppSettings, type AppSettings } from '../appSettings'
import { testFredKey } from '../macro/fred'
import { setOnline } from '../netGate'
import { getProvider, listProviders } from '../providers'
import { EDITION, kept } from '../../shared/edition'
import { clearKeys, hasKeys, setKeys } from '../providers/keys'
import {
  detectTunnels,
  installTailscale,
  setTailscaleHttps,
  tailscaleHttpsCmd,
  onServerStatus,
  regenerateToken,
  serverStatus,
  serverToken,
  setServerSettings,
  TAILSCALE_INSTALL_CMD
} from '../server/server'
import { newSignInCode } from '../server/signInCodes'
import { FRED_SERVICE, SERVICES, SERVICE_KEY_FIELDS } from '../providers/services'
import { sendToWindow } from '../window'
import type { ServerSettingsView, ServerStatus } from '../../shared/server'
import type { AppSettingsView } from '../../shared/storage'
import type { ProviderInfo, ProviderKeysRequest, ServiceInfo } from '../../shared/types'

// Settings of the app: login item, tray, limits; keys of the sources; the server for the other devices

export function registerSettings(): void {
  // "Start with the system" lives in the OS login items, not in our settings file: read back from there each time
  const startAtLogin = (): boolean => {
    try {
      return app.getLoginItemSettings({ args: [HIDDEN_START_ARG] }).openAtLogin
    } catch {
      return false
    }
  }
  const settingsView = (s: AppSettings): AppSettingsView => ({ ...s, startAtLogin: startAtLogin() })
  handle('app:getSettings', (): AppSettingsView => settingsView(getAppSettings()))
  handle('app:setSettings', (_event, patch: Partial<AppSettingsView>): AppSettingsView => {
    const { startAtLogin: login, ...rest } = patch ?? {}
    if (typeof login === 'boolean')
      app.setLoginItemSettings({ openAtLogin: login, args: [HIDDEN_START_ARG] })
    const next = setAppSettings(rest)
    setOnline(next.online)
    ipcMain.emit('app:syncTray')
    return settingsView(next)
  })

  handle('providers:list', (): ProviderInfo[] => listProviders())
  // API keys: the renderer sends them, never reads them back (it only sees whether a source is available)
  handle('providers:setKeys', (_event, req: ProviderKeysRequest): ProviderInfo[] => {
    const p = getProvider(String(req?.providerId))
    if (p?.keyFields) setKeys(p.id, req.values ?? {})
    return listProviders()
  })
  handle('providers:clearKeys', (_event, providerId: string): ProviderInfo[] => {
    if (getProvider(String(providerId))?.keyFields) clearKeys(String(providerId))
    return listProviders()
  })

  // Services that only need a key (no symbols): Coinalyze, for the liquidations
  const serviceInfo = (): ServiceInfo[] =>
    SERVICES.filter((d) => kept(EDITION.services, d.id)).map((d) => ({
      id: d.id,
      name: d.name,
      available: hasKeys(d.id, SERVICE_KEY_FIELDS),
      keyFields: d.fields
    }))
  handle('services:list', (): ServiceInfo[] => serviceInfo())
  handle('services:setKeys', (_event, req: ProviderKeysRequest): ServiceInfo[] => {
    if (SERVICES.some((d) => d.id === req?.providerId)) setKeys(req.providerId, req.values ?? {})
    return serviceInfo()
  })
  handle('services:test', async (_event, id: string): Promise<{ ok: boolean; message: string }> => {
    if (id === FRED_SERVICE) return testFredKey()
    return { ok: false, message: 'This service has no test.' }
  })
  handle('services:clearKeys', (_event, id: string): ServiceInfo[] => {
    if (SERVICES.some((d) => d.id === id)) clearKeys(id)
    return serviceInfo()
  })
  // Local server (main/server/server.ts)
  onServerStatus(() => sendToWindow('server:status', serverStatus()))
  handle('server:status', (): ServerStatus => serverStatus())
  handle('server:set', (_event, patch: Partial<ServerSettingsView>): ServerStatus =>
    setServerSettings(patch ?? {})
  )
  handle('server:token', (): string => serverToken(true))
  handle('server:newToken', (): string => regenerateToken())
  handle('server:signInCode', (_event, view: unknown): string => newSignInCode(view))
  handle('server:installTailscale', async () => installTailscale())
  handle('server:tailscaleCmd', () => TAILSCALE_INSTALL_CMD)
  handle('server:httpsCmd', () => tailscaleHttpsCmd())
  handle('server:https', (_event, on: unknown) => setTailscaleHttps(on === true))
  handle('server:detect', async (): Promise<ServerStatus> => {
    await detectTunnels()
    return serverStatus()
  })
}
