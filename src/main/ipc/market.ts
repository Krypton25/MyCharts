import { handle } from '../rpc'
import { broadcast } from '../sync'
import { getEarningsDates, getEconomicCalendar } from '../market/calendar'
import { coinDetails } from '../crypto/coinDetails'
import { leverageBoard } from '../crypto/cryptoBoard'
import { altSeason, capsCheck, capsStatus, onCapsUpdated, rebuildCaps } from '../crypto/cryptocap'
import { altChecklist, coinsBySymbol, narrativeBoard } from '../crypto/cryptoMarket'
import { earningsReleases } from '../market/edgar'
import { getNews } from '../market/fundamentals'
import { insiderTrades } from '../market/insiders'
import { heatmapQuotes } from '../market/heatmap'
import { liqDaily, liqHeatmap, orderBook } from '../crypto/liquidations'
import { getLogo } from '../market/logos'
import { chartEvents, gexProfile, optionChain } from '../market/marketExtras'
import { enrichVolume, getMovers } from '../market/movers'
import { cancelBatch } from '../netGate'
import { coinNews, marketNews } from '../market/news'
import { withTag } from '../crypto/onchain'
import { etfFlows } from '../crypto/onchainServices'
import { rateWatch } from '../macro/rateWatch'
import { recessionTable } from '../macro/recession'
import { cancelScans, scanScreener } from '../market/screenerScan'
import { sourceHealth } from '../market/sourceHealth'
import { marketValuations } from '../macro/valuations'
import { yieldCurve } from '../macro/yields'
import { scanOwner } from './owner'
import type { Stores } from './storage'
import { coinBaseOf } from '../../shared/cryptoSymbol'
import { isNewsRegion, type MarketNewsResponse } from '../../shared/news'
import { asArray } from '../../shared/values'
import { attempt, dated } from '../oldCopy'
import type { CoinDetailsResponse } from '../../shared/coinDetails'
import type {
  AltChecklistResponse,
  LeverageResponse,
  NarrativeResponse
} from '../../shared/cryptoBoard'
import type { FundamentalsResponse, NewsResponse } from '../../shared/fundamentals'
import type { InsidersResponse } from '../../shared/insiders'
import type { GexResponse } from '../../shared/gex'
import type { HeatmapResponse } from '../../shared/heatmap'
import type { LogoResponse } from '../../shared/logos'
import type { ChartEventsResponse, OptionChainResponse } from '../../shared/marketExtras'
import type {
  MarketSnapshot,
  OnchainSeriesResponse,
  OnchainSnapshot,
  Treasuries
} from '../../shared/onchain'
import type { CentralBankId, RateWatchResponse } from '../../shared/rateWatch'
import type {
  EnrichRequest,
  EnrichResponse,
  MoversRequest,
  MoversResponse,
  ScanRequest,
  ScanResponse
} from '../../shared/screener'
import type { ValuationsResponse } from '../../shared/valuations'
import type { QuotesRequest, QuotesResponse } from '../../shared/watchlists'

// Market data of the panels: quotes, screener, companies, crypto, macro. Each source is in its own file (src/main).

const text = (v: unknown): string => String(v ?? '')
const NO_DB = 'The database is not available'

export function registerMarket(
  stores: Stores | null,
  quotesFor: (req: QuotesRequest) => Promise<QuotesResponse>
): void {
  const cache = stores?.cache ?? null
  const onchain = stores?.onchain ?? null

  handle('quotes:get', (_event, req: QuotesRequest): Promise<QuotesResponse> => quotesFor(req))
  handle('quotes:cancel', (_event, batch: string): void => cancelBatch(String(batch)))
  // Hot tickers and screener: one request per market, ranked in the main process
  handle('screener:scan', (event, req: ScanRequest): Promise<ScanResponse> =>
    scanScreener(
      cache,
      req,
      (p) => {
        if (!event.sender.isDestroyed()) event.sender.send('screener:progress', p)
      },
      scanOwner(event.sender)
    )
  )
  handle('screener:cancel', (event) => cancelScans(scanOwner(event.sender)))
  handle('movers:enrich', (_event, req: EnrichRequest): Promise<EnrichResponse> =>
    enrichVolume(cache, Array.isArray(req?.items) ? req.items : [])
  )
  handle('movers:get', (_event, req: MoversRequest): Promise<MoversResponse> =>
    getMovers(cache, req)
  )

  // ---------- One symbol ----------
  // Key figures (kept half a day) and headlines (never kept)
  handle(
    'fundamentals:get',
    (
      _event,
      req: { providerId: string; symbol: string; force?: boolean }
    ): Promise<FundamentalsResponse> =>
      attempt(async () => {
        if (!stores) throw new Error(NO_DB)
        return {
          data: await stores.fundamentals.get(
            text(req?.providerId),
            text(req?.symbol),
            req?.force === true
          )
        }
      })
  )
  // What the insiders of a company bought and sold (SEC, by quarter)
  handle('insiders:get', (_event, req: { symbol: string }): Promise<InsidersResponse> =>
    attempt(() => insiderTrades(text(req?.symbol)))
  )
  // Dividends, splits and reported results drawn under the bars (Equities, kept 6 h in memory)
  handle('events:get', (_event, req: { symbol: string }): Promise<ChartEventsResponse> =>
    attempt(async () => ({
      events: await chartEvents(text(req?.symbol)),
      fetchedAt: Date.now()
    }))
  )
  // One expiry of an options chain (Equities, kept 1 min in memory)
  handle(
    'options:get',
    (_event, req: { symbol: string; expiration?: number }): Promise<OptionChainResponse> =>
      attempt(async () => ({
        chain: await optionChain(text(req?.symbol), Number(req?.expiration) || undefined)
      }))
  )
  // Net gamma exposure by strike, drawn over the chart (Equities chains of the next two months, kept 10 min)
  handle('options:gex', (_event, req: { symbol: string }): Promise<GexResponse> =>
    attempt(async () => ({ profile: await gexProfile(text(req?.symbol)) }))
  )
  // Logo of a symbol (tabs, watchlists, status line), cached in the market data database
  handle(
    'logos:get',
    (_event, req: { providerId: string; symbol: string }): Promise<LogoResponse> =>
      attempt(async () => ({
        src: await getLogo(text(req?.providerId), text(req?.symbol).slice(0, 60))
      }))
  )
  handle(
    'news:get',
    (_event, req: { symbol: string; limit?: number; providerId?: string }): Promise<NewsResponse> =>
      attempt(async () => {
        const symbol = text(req?.symbol)
        const limit = Math.min(8, Math.max(1, Number(req?.limit) || 4))
        const base = coinBaseOf(text(req?.providerId), symbol)
        if (base === null) return { items: await getNews(symbol, limit) }
        // a coin: its Cointelegraph tag feed, else the crypto feeds filtered on its name
        const coin = (await coinsBySymbol().catch(() => null))?.get(base)
        return { items: await coinNews({ base, name: coin?.name, id: coin?.id }, limit) }
      })
  )
  // Detail strip of a coin: supply, FDV, volume, coming unlocks
  handle(
    'crypto:coin',
    (_event, req: { providerId: string; symbol: string }): Promise<CoinDetailsResponse> =>
      attempt(async () => {
        const base = coinBaseOf(text(req?.providerId), text(req?.symbol))
        if (base === null) throw new Error('Not a coin')
        return { data: await coinDetails(base) }
      })
  )

  // ---------- Market overview ----------
  handle('news:market', (_event, req: { region: unknown }): Promise<MarketNewsResponse> =>
    attempt(() => marketNews(isNewsRegion(req?.region) ? req.region : 'all'))
  )
  // Stock heatmap: market value (USD) and day move of each stock
  handle('heatmap:quotes', (_event, req: { symbols: string[] }): Promise<HeatmapResponse> =>
    attempt(async () => ({
      quotes: await heatmapQuotes(
        asArray(req?.symbols)
          .filter((s): s is string => typeof s === 'string')
          .slice(0, 400)
      )
    }))
  )
  // US market valuation gauges (Buffett indicator, CAPE...)
  handle('market:valuations', (): Promise<ValuationsResponse> =>
    attempt(async () => ({ data: await marketValuations() }))
  )
  // Coins by narrative, alt season checklist, leverage of the perpetual futures
  handle('crypto:narratives', (): Promise<NarrativeResponse> =>
    attempt(async () => ({ data: await narrativeBoard() }))
  )
  handle('crypto:altChecklist', (): Promise<AltChecklistResponse> =>
    attempt(async () => ({ data: await altChecklist() }))
  )
  handle('crypto:leverage', (): Promise<LeverageResponse> =>
    attempt(async () => ({ data: await leverageBoard() }))
  )
  // Central bank watch: current rate, coming decisions, and the path an official curve gives
  handle('rates:watch', (_event, req: { bank: CentralBankId }): Promise<RateWatchResponse> =>
    attempt(async () => ({ watch: await rateWatch(req?.bank) }))
  )

  // ---------- Macro panel and calendar ----------
  handle('yields:curve', (_event, req: { country?: string; fromYear?: number }) =>
    dated(() =>
      yieldCurve(
        String(req?.country ?? 'us'),
        Number.isFinite(req?.fromYear) ? Number(req?.fromYear) : new Date().getUTCFullYear() - 25
      )
    )
  )
  handle('recession:table', (_event, req: { country?: string; cachedOnly?: boolean }) =>
    recessionTable(String(req?.country ?? 'us'), req?.cachedOnly === true)
  )
  handle('calendar:economic', (_e, months?: number, cachedOnly?: boolean) =>
    getEconomicCalendar(typeof months === 'number' ? months : 3, cachedOnly === true)
  )
  handle('calendar:earnings', (_event, symbols: string[], cachedOnly?: boolean) =>
    getEarningsDates(Array.isArray(symbols) ? symbols : [], cachedOnly === true)
  )
  handle('calendar:releases', (_event, symbol: string) => earningsReleases(text(symbol)))

  // ---------- Bitcoin network, on-chain indicators, market caps ----------
  handle('onchain:snapshot', (_event, force: boolean): Promise<OnchainSnapshot> =>
    onchain
      ? onchain.snapshot(force === true)
      : Promise.resolve({ asOf: Date.now(), errors: ['storage'] })
  )
  handle('onchain:market', (_event, force: boolean): Promise<MarketSnapshot> =>
    onchain
      ? onchain.market(force === true)
      : Promise.resolve({ asOf: Date.now(), errors: ['storage'] })
  )
  handle(
    'onchain:series',
    async (
      _event,
      req: { metric: string; days: number; cachedOnly?: boolean; have?: string }
    ): Promise<OnchainSeriesResponse> => {
      if (!onchain) return { ok: false, error: NO_DB }
      const res = await onchain.series(
        text(req?.metric),
        Number(req?.days) || 365,
        req?.cachedOnly === true
      )
      return withTag(res, req?.have)
    }
  )
  handle('onchain:treasuries', (_event, force: boolean): Promise<Treasuries> =>
    onchain
      ? onchain.treasuries(force === true)
      : Promise.resolve({ ok: false, error: NO_DB, companies: [] })
  )
  handle('onchain:bdStatus', () => onchain?.bdStatus() ?? { used: 0, cap: 0, waiting: 0 })
  handle('onchain:etf', (_event, force: boolean) => etfFlows(force === true))
  handle('onchain:liqDaily', (_event, force: boolean) => liqDaily(force === true))
  handle('onchain:liqHeat', (_event, force: boolean) => liqHeatmap(force === true))
  handle('onchain:book', (_event, force: boolean) => orderBook(force === true))
  handle('caps:check', () => capsCheck())
  handle('caps:rebuild', () => {
    rebuildCaps()
    return capsStatus()
  })
  handle('caps:status', () => capsStatus())
  handle('caps:altseason', () => altSeason())
  handle('sources:health', () => sourceHealth())
  // The market cap indices were rebuilt with fresh prices: the windows read them again
  onCapsUpdated(() => broadcast('caps:updated'))
}
