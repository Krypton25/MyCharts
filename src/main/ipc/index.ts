import { handle } from '../rpc'
import { broadcast } from '../sync'
import { sendToWindow, showMainWindow } from '../window'
import { registerAgentIpc } from '../agent/ipc'
import { alertRuntime, startAlertEngine } from '../alerts/engine'
import { EDITION } from '../../shared/edition'
import { registerUpdates } from '../updates'
import { registerWebhook } from '../alerts/webhook'
import { pushAlert, registerPush } from '../push/push'
import { showNotification } from '../notify'
import { startPaperEngine } from '../strategy/paperEngine'
import { registerProfileIpc } from '../profiles/profileIpc'
import { listProviders } from '../providers'
import { getQuotes } from '../market/quotes'
import { initServer, tailscaleHttpsUrl } from '../server/server'
import { registerCandles } from './candles'
import { registerMarket } from './market'
import { registerScripts } from './scripts'
import { registerSettings } from './settings'
import { openStores, registerStorage } from './storage'
import type { AlertFiredEvent, AlertRuntime } from '../../shared/alerts'
import type { QuotesRequest, QuotesResponse } from '../../shared/watchlists'

// Every channel of the window, by subject (the files beside this one), and what runs on its own: alerts, paper orders,
// server. A new channel: docs/architecture.md, « Nouveau canal IPC ».

export function registerIpc(): void {
  const stores = openStores()
  const profileStore = registerProfileIpc()
  const quotesFor = (req: QuotesRequest): Promise<QuotesResponse> =>
    getQuotes(
      stores?.cache ?? null,
      req,
      stores ? (s, age) => stores.fundamentals.quoteExtras(s, age) : undefined
    )
  registerStorage(stores, profileStore)
  registerMarket(stores, quotesFor)
  registerSettings()
  if (EDITION.updates) registerUpdates()
  const { candlesFor, searchFor } = registerCandles(stores?.cache ?? null)
  const { runChartIndicator } = registerScripts(candlesFor)
  registerWebhook()
  registerPush(tailscaleHttpsUrl)
  registerAgentIpc() // AI agents: tokens, log, Agent panel (main/agent)

  // Alerts: checked here (the window may be hidden in the system tray); the window plays the sound and shows the journal
  const announce = (e: AlertFiredEvent): void => {
    broadcast('alerts:fired', e) // the windows and the browsers (sound, banner)
    pushAlert(e) // the phones that asked for it, page closed included
    showNotification(`${e.entry.name} · ${e.entry.symbol}`, e.entry.message, () => {
      showMainWindow()
      sendToWindow('alerts:open', e.entry)
    })
  }
  if (profileStore) {
    startAlertEngine(
      profileStore,
      {
        candlesFor,
        runIndicator: runChartIndicator,
        // the figures of the watchlist columns (7d, 30d, 1h, pre/post-market): the same quotes
        metrics: async (providerId, symbol) => {
          const res = await quotesFor({
            items: [{ providerId, symbol }],
            wantExtras: true,
            wantMarketCap: true,
            maxAgeSec: 0
          })
          const q = res.ok ? res.quotes[0] : undefined
          return q?.ok ? q : undefined
        }
      },
      announce
    )
    startPaperEngine(profileStore) // pending paper orders fill here, window shown or not
  }
  handle('alerts:runtime', (): Record<string, AlertRuntime> => alertRuntime())
  handle('alerts:test', (): void => {
    announce({
      entry: {
        id: 'test',
        alertId: 'test',
        name: 'Test alert',
        providerId: '',
        symbol: 'TEST',
        timeframe: '1d',
        time: Date.now(),
        message: 'Notification and sound are working'
      },
      sound: true
    })
  })

  // The same functions for the other devices
  initServer({
    providers: listProviders,
    candles: candlesFor,
    search: (req) => searchFor({ ...req, query: String(req.query ?? '') }),
    quotes: quotesFor,
    prefs: () => profileStore?.getPrefs() ?? {},
    profileName: () => {
      const st = profileStore?.getState()
      return st?.profiles.find((p) => p.id === st.activeId)?.name ?? null
    }
  })
}
