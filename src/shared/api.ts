import type { IexHistory, IexStatus } from './iex'
import { unpackCandles } from './candlePack'
import type { AltSeason, BookSnapshot, EtfFlows, LiqDaily, LiqHeatmap } from './onchain'
import type { OptimizeProgress, OptimizeRequest, OptimizeResponse } from './optimize'
import type {
  PatternsBacktestProgress,
  PatternsBacktestRequest,
  PatternsBacktestResponse
} from './patternsBacktest'
import type { UpdateStatus } from './updates'
import type { SourceHealth } from './sourceHealth'
import type { CurveResponse } from './yields'
import type { RecessionResponse } from './recession'
import type { CapsCheck, CapsStatus } from './caps'
import type { BrowserView, ServerSettingsView, ServerStatus } from './server'
import type {
  CandlesRequest,
  CandlesResponse,
  ProviderInfo,
  ProviderKeysRequest,
  ServiceInfo,
  SymbolSearchRequest,
  SymbolSearchResponse
} from './types'
import type {
  PrefsResponse,
  ProfilesResponse,
  ReadPrefResponse,
  RenameProfileRequest,
  SetPrefRequest,
  SetPrefResponse
} from './profiles'
import type { QuotesRequest, QuotesResponse } from './watchlists'
import type { FundamentalsResponse, NewsResponse } from './fundamentals'
import type { InsidersResponse } from './insiders'
import type { MarketNewsResponse, NewsRegion } from './news'
import type { CoinDetailsResponse } from './coinDetails'
import type {
  EnrichRequest,
  EnrichResponse,
  MoversRequest,
  MoversResponse,
  ScanProgress,
  ScanRequest,
  ScanResponse
} from './screener'
import type { MarketSnapshot, OnchainSeriesResponse, OnchainSnapshot, Treasuries } from './onchain'
import type { ChartEventsResponse, OptionChainResponse } from './marketExtras'
import type { GexResponse } from './gex'
import type { CentralBankId, RateWatchResponse } from './rateWatch'
import type { ValuationsResponse } from './valuations'
import type { AltChecklistResponse, LeverageResponse, NarrativeResponse } from './cryptoBoard'
import type { HeatmapResponse } from './heatmap'
import type { LogoResponse } from './logos'
import type { LiveCandlesRequest } from './live'
import type { HeldScript, IndicatorRunRequest, IndicatorRunResponse } from './indicators'
import type { StrategyChartRequest, StrategyRunResponse } from './strategy'
import type { EarningsResponse, EconomicResponse } from './calendar'
import type { EarningsReleasesResponse } from './earningsMoves'
import type { LocalSearchRequest, LocalSearchResponse, SymbolIndexStatus } from './symbolSearch'
import type { PushDevice, PushState, PushSubscriptionInfo } from './push'
import type { AlertFiredEvent, AlertLogEntry, AlertRuntime } from './alerts'
import type {
  AppSettingsView,
  BackupResponse,
  CleanupResponse,
  ClearSeriesResponse,
  RestoreResponse,
  SeriesKey,
  SeriesListResponse,
  StorageResponse,
  TickerSeriesResponse,
  TickersResponse
} from './storage'

import type { PrefChange } from './sync'
import type {
  AgentCreateRequest,
  AgentCreateResponse,
  AgentStatus,
  AgentUiReply,
  AgentUiRequest,
  ChatEvent,
  ChatMessage,
  ChatProviderId,
  ChatSettings,
  ChatSettingsView
} from './agent'
import type { WebhookState } from './webhook'
import { errorText } from './values'

// window.api: what the renderer may ask the main process. The same object runs in the desktop window (transport = IPC,
// src/preload) and in a browser served by the local server (transport = HTTP + Server-Sent Events,
// renderer/lib/webApi.ts), so the React UI is the same on both.
export interface Transport {
  invoke: (channel: string, ...args: unknown[]) => Promise<unknown>
  send: (channel: string, ...args: unknown[]) => void
  on: (channel: string, cb: (payload: unknown) => void) => () => void
  remote: boolean // a browser (some desktop-only features are hidden)
}
type Invoke = (channel: string, ...args: unknown[]) => Promise<never>

const randomId = (): string =>
  Array.from({ length: 4 }, () => Math.floor(Math.random() * 0x1_0000_0000).toString(16)).join('')

// Preferences with revisions (docs/sync.md). The profile is read once and followed from there (changes pushed by the main
// process, own writes): a chart reads twenty preferences when it opens, and each read used to carry the whole profile.
// Each write says which revision of the key it is based on; a write that would erase someone else's newer change is
// refused and the winner's value is adopted; a value already saved is not sent again (this is what stops a pushed
// change from bouncing between two screens).
export interface PrefsApi {
  get: () => Promise<PrefsResponse>
  read: (key: string) => Promise<ReadPrefResponse> // one value: only that one is copied to the page
  set: (req: SetPrefRequest) => Promise<SetPrefResponse> // never rejects: { ok: false, error }
  onChanged: (cb: (key: string, value: unknown) => void) => () => void // a change made elsewhere, or a refused write's winner
  onError: (cb: (key: string, error: string) => void) => () => void // a change that could not be saved
}
interface KnownPref {
  rev: number
  value: unknown
  json: string | undefined
}
function prefsApi(t: Transport, inv: Invoke): PrefsApi {
  const client = randomId()
  const known = new Map<string, KnownPref>()
  let epoch: string | undefined // of the profile read: a write meant for another one is refused
  let reading: Promise<PrefsResponse> | null = null
  let unread: string | null = null // the profile could not be read: what is on screen must not replace it
  const writing = new Map<string, Promise<unknown>>()
  const listeners = new Set<(key: string, value: unknown) => void>()
  const failures = new Set<(key: string, error: string) => void>()
  const learn = (key: string, value: unknown, rev: number): void => {
    known.set(key, { rev, value, json: JSON.stringify(value) })
  }
  const adopt = (key: string, value: unknown, rev: number): void => {
    learn(key, value, rev)
    listeners.forEach((l) => l(key, value))
  }

  const missed = (error: string): PrefsResponse => {
    unread = error
    reading = null
    return { ok: false, error }
  }
  const load = (): Promise<PrefsResponse> => {
    if (reading) return reading
    const mine: Promise<PrefsResponse> = inv('prefs:get').then(
      (answer: PrefsResponse) => {
        if (reading !== mine) return load() // the profile changed meanwhile
        if (!answer.ok) return missed(answer.error)
        epoch = answer.epoch
        const revs = answer.revs ?? {}
        for (const key of new Set([...Object.keys(answer.prefs), ...Object.keys(revs)])) {
          const rev = revs[key] ?? 0
          if ((known.get(key)?.rev ?? -1) < rev) learn(key, answer.prefs[key], rev)
        }
        return answer
      },
      (e: unknown) => {
        if (reading !== mine) return load()
        return missed(errorText(e))
      }
    )
    reading = mine
    return mine
  }

  t.on('prefs:changed', (p) => {
    const c = p as PrefChange
    const k = known.get(c.key)
    if (k && k.rev > c.rev) return // older than what we know
    if (c.client !== client) adopt(c.key, c.value, c.rev)
    else if (k) k.rev = c.rev // our own write: the value here may already be a newer one
  })
  // another profile became the active one
  t.on('prefs:reset', () => {
    known.clear()
    unread = null
    reading = null
  })

  const send = async (
    key: string,
    mine: KnownPref,
    before?: KnownPref
  ): Promise<SetPrefResponse> => {
    if (known.get(key) !== mine) return { ok: true } // replaced by a newer write while it waited for its turn
    const res = await (
      inv('prefs:set', {
        key,
        value: mine.value,
        baseRev: mine.rev,
        client,
        epoch
      }) as Promise<SetPrefResponse>
    ).catch((e: unknown) => ({
      ok: false as const,
      error: errorText(e)
    }))
    const now = known.get(key)
    if (res.ok) {
      if (now && res.rev !== undefined) now.rev = Math.max(now.rev, res.rev)
    } else if ('conflict' in res && res.conflict) adopt(key, res.value, res.rev ?? 0)
    else {
      if (now === mine) {
        if (before)
          known.set(key, before) // not saved: the same value may be tried again
        else known.delete(key)
      }
      failures.forEach((l) => l(key, res.error))
    }
    return res
  }

  return {
    get: async (): Promise<PrefsResponse> => {
      const res = await load()
      if (!res.ok) return res
      const saved = [...known].filter(([, k]) => k.value !== undefined)
      return { ok: true, prefs: Object.fromEntries(saved.map(([key, k]) => [key, k.value])) }
    },
    read: async (key: string): Promise<ReadPrefResponse> => {
      const res = await load()
      return res.ok ? { ok: true, value: known.get(key)?.value } : res
    },
    set: async ({ key, value }: SetPrefRequest): Promise<SetPrefResponse> => {
      if (unread === null) await load()
      if (unread !== null) {
        const error = unread
        failures.forEach((l) => l(key, error))
        return { ok: false, error }
      }
      const before = known.get(key)
      const json = JSON.stringify(value)
      if (before?.json === json) return { ok: true, rev: before?.rev }
      const mine: KnownPref = { rev: before?.rev ?? 0, value, json }
      known.set(key, mine)
      if (!t.remote) return send(key, mine, before)
      // a browser sends its calls on several connections: the writes of a key wait for each other, or the older one
      // could arrive last
      const turn = (writing.get(key) ?? Promise.resolve()).then(() => send(key, mine, before))
      writing.set(key, turn)
      return turn
    },
    onChanged: (cb: (key: string, value: unknown) => void): (() => void) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    onError: (cb: (key: string, error: string) => void): (() => void) => {
      failures.add(cb)
      return () => failures.delete(cb)
    }
  }
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- its inferred type is window.api (Api)
export function createApi(t: Transport) {
  const inv: Invoke = (channel, ...args) => t.invoke(channel, ...args) as Promise<never>
  return {
    remote: t.remote,
    getCandles: (req: CandlesRequest): Promise<CandlesResponse> => inv('candles:get', req),
    listProviders: (): Promise<ProviderInfo[]> => inv('providers:list'),
    setProviderKeys: (req: ProviderKeysRequest): Promise<ProviderInfo[]> =>
      inv('providers:setKeys', req),
    clearProviderKeys: (providerId: string): Promise<ProviderInfo[]> =>
      inv('providers:clearKeys', providerId),
    services: {
      list: (): Promise<ServiceInfo[]> => inv('services:list'),
      setKeys: (req: ProviderKeysRequest): Promise<ServiceInfo[]> => inv('services:setKeys', req),
      clearKeys: (id: string): Promise<ServiceInfo[]> => inv('services:clearKeys', id),
      test: (id: string): Promise<{ ok: boolean; message: string }> => inv('services:test', id)
    },
    searchSymbols: (req: SymbolSearchRequest): Promise<SymbolSearchResponse> =>
      inv('symbols:search', req),
    // Local symbol index: what it holds for a text (no request), and its management
    searchSymbolsLocal: (req: LocalSearchRequest): Promise<LocalSearchResponse> =>
      inv('symbols:searchLocal', req),
    // free US stocks: how much history is kept on the computer (desktop window only)
    iex: {
      status: (): Promise<IexStatus> => inv('iex:status'),
      setHistory: (history: IexHistory): Promise<IexStatus> => inv('iex:setHistory', history)
    },
    symbolIndex: {
      status: (): Promise<SymbolIndexStatus> => inv('symbols:indexStatus'),
      build: (): Promise<SymbolIndexStatus> => inv('symbols:indexBuild'),
      remove: (): Promise<SymbolIndexStatus> => inv('symbols:indexDelete')
    },
    getQuotes: (req: QuotesRequest): Promise<QuotesResponse> => inv('quotes:get', req),
    cancelQuotes: (batch: string): Promise<void> => inv('quotes:cancel', batch),
    getLiveCandles: (req: LiveCandlesRequest): Promise<CandlesResponse> => inv('candles:live', req),
    // a browser sends JSON: packed candles go back to a list there
    runIndicator: (req: IndicatorRunRequest): Promise<IndicatorRunResponse> =>
      inv(
        'indicators:run',
        t.remote && req.packed
          ? { ...req, candles: unpackCandles(req.packed), packed: undefined }
          : req
      ),
    releaseIndicators: (sessions: string[]): void => t.send('indicators:release', sessions),
    trustScripts: (codes: string[]): void => t.send('scripts:trust', codes),
    // scripts whose first run waits for a yes (desktop window only)
    heldScripts: {
      list: (): Promise<HeldScript[]> => inv('scripts:heldList'),
      answer: (id: string, ok: boolean): void => t.send('scripts:heldAnswer', { id, ok }),
      onAsk: (cb: () => void): (() => void) => t.on('scripts:held', () => cb())
    },
    calendar: {
      // cachedOnly: the stored copy at once, whatever its age, without asking the sources
      economic: (months?: number, cachedOnly?: boolean): Promise<EconomicResponse> =>
        inv('calendar:economic', months, cachedOnly),
      earnings: (symbols: string[], cachedOnly?: boolean): Promise<EarningsResponse> =>
        inv('calendar:earnings', symbols, cachedOnly),
      // when a US company published its last results (SEC filings)
      releases: (symbol: string): Promise<EarningsReleasesResponse> =>
        inv('calendar:releases', symbol)
    },
    alerts: {
      runtime: (): Promise<Record<string, AlertRuntime>> => inv('alerts:runtime'),
      test: (): Promise<void> => inv('alerts:test'),
      onFired: (cb: (e: AlertFiredEvent) => void): (() => void) =>
        t.on('alerts:fired', (p) => cb(p as AlertFiredEvent)),
      onOpen: (cb: (e: AlertLogEntry) => void): (() => void) =>
        t.on('alerts:open', (p) => cb(p as AlertLogEntry))
    },
    // Webhook of the alerts (main/alerts/webhook.ts): desktop window only
    webhook: {
      state: (): Promise<WebhookState> => inv('webhook:state'),
      setUrl: (url: string): Promise<WebhookState> => inv('webhook:url', url),
      newSecret: (): Promise<string> => inv('webhook:secret'),
      test: (): Promise<WebhookState> => inv('webhook:test')
    },
    // Notifications of the alerts with the page closed (main/push/push.ts)
    push: {
      state: (endpoint: string | null): Promise<PushState> => inv('push:state', endpoint),
      subscribe: (sub: PushSubscriptionInfo, name: string): Promise<void> =>
        inv('push:subscribe', sub, name),
      unsubscribe: (endpoint: string): Promise<void> => inv('push:unsubscribe', endpoint),
      test: (endpoint: string): Promise<void> => inv('push:test', endpoint),
      // desktop window only
      devices: (): Promise<PushDevice[]> => inv('push:devices'),
      forget: (id: string): Promise<PushDevice[]> => inv('push:forget', id)
    },
    caps: {
      check: (): Promise<CapsCheck> => inv('caps:check'),
      rebuild: (): Promise<CapsStatus> => inv('caps:rebuild'),
      recompute: (): Promise<CapsStatus> => inv('caps:recompute'),
      status: (): Promise<CapsStatus> => inv('caps:status')
    },
    // Updates of the app (main/updates.ts): desktop window only
    updates: {
      status: (): Promise<UpdateStatus> => inv('updates:status'),
      check: (): Promise<UpdateStatus> => inv('updates:check'),
      download: (): Promise<UpdateStatus> => inv('updates:download'),
      cancel: (): Promise<void> => inv('updates:cancel'),
      install: (): Promise<UpdateStatus> => inv('updates:install'),
      setAuto: (on: boolean): Promise<UpdateStatus> => inv('updates:auto', on),
      onChanged: (cb: (s: UpdateStatus) => void): (() => void) =>
        t.on('updates:changed', (p) => cb(p as UpdateStatus))
    },
    server: {
      status: (): Promise<ServerStatus> => inv('server:status'),
      set: (patch: Partial<ServerSettingsView>): Promise<ServerStatus> => inv('server:set', patch),
      token: (): Promise<string> => inv('server:token'),
      newToken: (): Promise<string> => inv('server:newToken'),
      // one use, a few minutes; `view`: goes along to the other address
      signInCode: (view?: BrowserView): Promise<string> => inv('server:signInCode', view),
      detect: (): Promise<ServerStatus> => inv('server:detect'),
      installTailscale: (): Promise<{ ok: boolean; message: string }> =>
        inv('server:installTailscale'),
      tailscaleCmd: (): Promise<string> => inv('server:tailscaleCmd'),
      // private https address through Tailscale: the exact command, then on / off
      httpsCmd: (): Promise<string> => inv('server:httpsCmd'),
      setHttps: (on: boolean): Promise<{ ok: boolean; message: string }> => inv('server:https', on),
      onStatus: (cb: (s: ServerStatus) => void): (() => void) =>
        t.on('server:status', (p) => cb(p as ServerStatus))
    },
    app: {
      getSettings: (): Promise<AppSettingsView> => inv('app:getSettings'),
      setSettings: (patch: Partial<AppSettingsView>): Promise<AppSettingsView> =>
        inv('app:setSettings', patch),
      // window only: the app is drawn (ends the splash screen), colours or height of the title bar buttons
      ready: (): void => t.send('app:ready'),
      titleBar: (c: { color: string; symbolColor: string } | { height: number }): void =>
        t.send('app:titleBar', c)
    },
    fundamentals: (req: {
      providerId: string
      symbol: string
      force?: boolean
    }): Promise<FundamentalsResponse> => inv('fundamentals:get', req),
    insiders: (symbol: string): Promise<InsidersResponse> => inv('insiders:get', { symbol }),
    news: (req: { symbol: string; limit?: number; providerId?: string }): Promise<NewsResponse> =>
      inv('news:get', req),
    coinDetails: (req: { providerId: string; symbol: string }): Promise<CoinDetailsResponse> =>
      inv('crypto:coin', req),
    marketNews: (region: NewsRegion): Promise<MarketNewsResponse> => inv('news:market', { region }),
    movers: (req: MoversRequest): Promise<MoversResponse> => inv('movers:get', req),
    chartEvents: (symbol: string): Promise<ChartEventsResponse> => inv('events:get', { symbol }),
    optionChain: (symbol: string, expiration?: number): Promise<OptionChainResponse> =>
      inv('options:get', { symbol, expiration }),
    gexProfile: (symbol: string): Promise<GexResponse> => inv('options:gex', { symbol }),
    rateWatch: (bank: CentralBankId): Promise<RateWatchResponse> => inv('rates:watch', { bank }),
    marketValuations: (): Promise<ValuationsResponse> => inv('market:valuations'),
    cryptoNarratives: (): Promise<NarrativeResponse> => inv('crypto:narratives'),
    cryptoLeverage: (): Promise<LeverageResponse> => inv('crypto:leverage'),
    cryptoAltChecklist: (): Promise<AltChecklistResponse> => inv('crypto:altChecklist'),
    heatmapQuotes: (symbols: string[]): Promise<HeatmapResponse> =>
      inv('heatmap:quotes', { symbols }),
    logo: (providerId: string, symbol: string): Promise<LogoResponse> =>
      inv('logos:get', { providerId, symbol }),
    enrichVolume: (req: EnrichRequest): Promise<EnrichResponse> => inv('movers:enrich', req),
    screenerScan: (req: ScanRequest): Promise<ScanResponse> => inv('screener:scan', req),
    screenerCancel: (): Promise<void> => inv('screener:cancel'),
    onCapsUpdated: (cb: () => void): (() => void) => t.on('caps:updated', () => cb()),
    onScreenerProgress: (cb: (p: ScanProgress) => void): (() => void) =>
      t.on('screener:progress', (p) => cb(p as ScanProgress)),
    runStrategy: (req: StrategyChartRequest): Promise<StrategyRunResponse> =>
      inv('strategy:run', req),
    optimizeStrategy: (req: OptimizeRequest): Promise<OptimizeResponse> =>
      inv('strategy:optimize', req),
    stopOptimize: (): Promise<void> => inv('strategy:optimizeStop'),
    onOptimizeProgress: (cb: (p: OptimizeProgress) => void): (() => void) =>
      t.on('strategy:optProgress', (p) => cb(p as OptimizeProgress)),
    patternsBacktest: (req: PatternsBacktestRequest): Promise<PatternsBacktestResponse> =>
      inv('patterns:backtest', req),
    patternsStop: (): Promise<void> => inv('patterns:stop'),
    onPatternsProgress: (cb: (p: PatternsBacktestProgress) => void): (() => void) =>
      t.on('patterns:progress', (p) => cb(p as PatternsBacktestProgress)),
    onchain: {
      snapshot: (force = false): Promise<OnchainSnapshot> => inv('onchain:snapshot', force),
      market: (force = false): Promise<MarketSnapshot> => inv('onchain:market', force),
      // have: `tag` of the points already held, so that they come back only if they changed
      series: (
        metric: string,
        days: number,
        cachedOnly = false,
        have?: string
      ): Promise<OnchainSeriesResponse> =>
        inv('onchain:series', { metric, days, cachedOnly, have }),
      etf: (force = false): Promise<EtfFlows> => inv('onchain:etf', force),
      treasuries: (force = false): Promise<Treasuries> => inv('onchain:treasuries', force),
      bdStatus: (): Promise<{ used: number; cap: number; waiting: number }> =>
        inv('onchain:bdStatus'),
      liqDaily: (force = false): Promise<LiqDaily> => inv('onchain:liqDaily', force),
      liqHeat: (force = false): Promise<LiqHeatmap> => inv('onchain:liqHeat', force),
      book: (force = false): Promise<BookSnapshot> => inv('onchain:book', force),
      altSeason: (): Promise<AltSeason> => inv('caps:altseason')
    },
    sourcesHealth: (): Promise<SourceHealth[]> => inv('sources:health'),
    yields: {
      curve: (req: { country: string; fromYear?: number }): Promise<CurveResponse> =>
        inv('yields:curve', req)
    },
    recession: {
      table: (req: { country: string; cachedOnly?: boolean }): Promise<RecessionResponse> =>
        inv('recession:table', req)
    },
    cache: {
      stats: (): Promise<StorageResponse> => inv('cache:stats'),
      cleanup: (): Promise<CleanupResponse> => inv('cache:cleanup'),
      reset: (): Promise<CleanupResponse> => inv('cache:reset'),
      series: (): Promise<SeriesListResponse> => inv('cache:series'),
      tickers: (): Promise<TickersResponse> => inv('cache:tickers'),
      tickerSeries: (symbol: string): Promise<TickerSeriesResponse> =>
        inv('cache:tickerSeries', symbol),
      clearSeries: (keys: SeriesKey[]): Promise<ClearSeriesResponse> =>
        inv('cache:clearSeries', keys),
      onCleared: (cb: (keys: SeriesKey[]) => void): (() => void) =>
        t.on('cache:cleared', (keys) => cb(keys as SeriesKey[])),
      keep: (req: {
        providerId: string
        symbol: string
        timeframe: string
        kept: boolean
      }): Promise<{ ok: boolean; error?: string }> => inv('cache:keep', req),
      backup: (): Promise<BackupResponse> => inv('cache:backup'),
      restore: (): Promise<RestoreResponse> => inv('cache:restore')
    },
    profiles: {
      list: (): Promise<ProfilesResponse> => inv('profiles:list'),
      create: (name: string, starter: boolean): Promise<ProfilesResponse> =>
        inv('profiles:create', name, starter),
      rename: (req: RenameProfileRequest): Promise<ProfilesResponse> => inv('profiles:rename', req),
      remove: (id: string): Promise<ProfilesResponse> => inv('profiles:delete', id),
      switchTo: (id: string): Promise<ProfilesResponse> => inv('profiles:switch', id),
      saveCopy: (name: string, overwrite = false): Promise<ProfilesResponse> =>
        inv('profiles:saveCopy', name, overwrite),
      // desktop window only: both open a file dialog on the PC
      exportFile: (): Promise<ProfilesResponse> => inv('profiles:export'),
      importFile: (): Promise<ProfilesResponse> => inv('profiles:import')
    },
    prefs: prefsApi(t, inv),
    // AI agents (main/agent): desktop window only, none of these channels is reachable from a browser
    agent: {
      status: (): Promise<AgentStatus> => inv('agent:status'),
      create: (req: AgentCreateRequest): Promise<AgentCreateResponse> => inv('agent:create', req),
      revoke: (id: string): Promise<void> => inv('agent:revoke', id),
      setPaused: (paused: boolean): Promise<void> => inv('agent:setPaused', paused),
      clearLog: (): Promise<void> => inv('agent:clearLog'),
      clearRemoteLog: (): Promise<void> => inv('agent:clearRemoteLog'),
      proposalDone: (id: string, accepted: boolean): Promise<void> =>
        inv('agent:proposalDone', { id, accepted }),
      onChanged: (cb: () => void): (() => void) => t.on('agent:changed', () => cb()),
      onUiRequest: (cb: (req: AgentUiRequest) => void): (() => void) =>
        t.on('agent:uiRequest', (p) => cb(p as AgentUiRequest)),
      uiReply: (reply: AgentUiReply): void => t.send('agent:uiReply', reply),
      chat: {
        settings: (): Promise<ChatSettingsView> => inv('agent:chatSettings'),
        setSettings: (patch: Partial<ChatSettings>): Promise<ChatSettingsView> =>
          inv('agent:setChatSettings', patch),
        setKey: (provider: ChatProviderId, key: string): Promise<ChatSettingsView> =>
          inv('agent:setChatKey', { provider, key }),
        models: (): Promise<{ ok: true; models: string[] } | { ok: false; error: string }> =>
          inv('agent:models'),
        history: (): Promise<{ messages: ChatMessage[]; busy: boolean }> =>
          inv('agent:chatHistory'),
        send: (text: string): Promise<void> => inv('agent:chatSend', text),
        stop: (): Promise<void> => inv('agent:chatStop'),
        clear: (): Promise<void> => inv('agent:chatClear'),
        onEvent: (cb: (e: ChatEvent) => void): (() => void) =>
          t.on('agent:chatEvent', (p) => cb(p as ChatEvent))
      }
    }
  }
}

export type Api = ReturnType<typeof createApi>
