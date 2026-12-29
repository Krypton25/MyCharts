import { handle } from '../rpc'
import { getProvider } from '../providers'
import { setCalcReader } from '../providers/calc'
import { cleanResponse } from '../providers/util'
import { iexStatus, setIexHistory } from '../providers/iex'
import { isIexHistory, type IexHistory, type IexStatus } from '../../shared/iex'
import { getCandlesWithCache, passthrough } from '../cache/cachedCandles'
import type { CandleCache } from '../cache/candleCache'
import { getAppSettings } from '../appSettings'
import { dated } from '../oldCopy'
import { getLiveCandles } from '../market/live'
import {
  buildIndex,
  checkOld,
  deleteIndex,
  indexStatus,
  rememberResults,
  searchComplete,
  searchIndex,
  searchLocal
} from '../market/symbolIndex'
import { mergeBars, planCustom } from '../../shared/timeframes'
import { withQuoteUnits } from '../../shared/quoteVolume'
import { errorText } from '../../shared/values'
import { hasExtendedBars } from '../../shared/usMarket'
import type { LiveCandlesRequest } from '../../shared/live'
import type {
  LocalSearchRequest,
  LocalSearchResponse,
  SymbolIndexStatus
} from '../../shared/symbolSearch'
import type {
  CandlesRequest,
  CandlesResponse,
  SymbolMatch,
  SymbolSearchRequest,
  SymbolSearchResponse,
  Timeframe
} from '../../shared/types'

// Candles and symbols: every reader (charts, backtests, server, agents) goes through the two functions made here

export type CandlesFor = (req: CandlesRequest) => Promise<CandlesResponse>
export type SearchFor = (req: SymbolSearchRequest) => Promise<SymbolSearchResponse>

const SEARCH_LIMIT = 15 // results for a typed search
const LIST_LIMIT = 50 // results when only a filter is active (listing)

// Equities serves pre-market and after-hours bars on every intraday timeframe (minutes and hours, built-in or not)
const isIntraday = (tf: Timeframe): boolean => /^\d+[mh]$/.test(tf)

export function registerCandles(cache: CandleCache | null): {
  candlesFor: CandlesFor
  searchFor: SearchFor
} {
  // Every series leaves sorted, one bar per time: a source answer or a merge that repeats a time (an aggregation across a
  // clock change, v3.47) made Lightweight Charts throw and the whole window went blank
  const candlesFor = (req: CandlesRequest): Promise<CandlesResponse> =>
    rawCandlesFor(req).then((res) => withQuoteUnits(req.providerId, req.symbol, cleanResponse(res)))
  const rawCandlesFor = async (req: CandlesRequest): Promise<CandlesResponse> => {
    const provider = getProvider(req.providerId)
    if (!provider) return { ok: false, error: `Unknown provider: ${req.providerId}` }
    // Custom timeframe (7m, 90m, 3d, also 2m / 3m): the base bars come through the normal path, then are merged
    const plan = planCustom(req.timeframe, provider.timeframes)
    if (plan) {
      // older history: stop at the start of the oldest bar already shown, so no merged bar is cut in two
      const before = req.before !== undefined ? plan.startOf(req.before) : undefined
      const bars = req.bars === undefined ? undefined : (req.bars + 1) * plan.factor
      const res = await candlesFor({ ...req, timeframe: plan.base, before, bars })
      if (!res.ok) return res
      // the page starts anywhere in its first merged bar: that one comes whole with the next page
      const merged = mergeBars(res.candles, plan.startOf).slice(res.hasMore ? 1 : 0)
      return { ...res, candles: merged }
    }
    if (!provider.timeframes.includes(req.timeframe)) {
      return { ok: false, error: `${provider.name} does not support timeframe ${req.timeframe}` }
    }
    try {
      // Extended sessions are asked for bar by bar and never written to the cache: the same symbol would end
      // up holding two different series, one with the pre-market bars and one without.
      const extended =
        getAppSettings().extendedHours && hasExtendedBars(provider.id) && isIntraday(req.timeframe)
      if (extended) return await passthrough(provider, req, true)
      const res = await getCandlesWithCache(provider, cache, req)
      // the cache keeps no delay: the one Equities announced for this symbol is added back
      if (res.ok && provider.delayMin)
        return {
          ...res,
          info: { ...res.info, delayMin: provider.delayMin(req.symbol, res.info?.exchangeCode) }
        }
      return res
    } catch (e) {
      return { ok: false, error: errorText(e) }
    }
  }
  setCalcReader(candlesFor)
  handle('candles:get', (_event, req: CandlesRequest): Promise<CandlesResponse> =>
    dated(() => candlesFor(req))
  )
  handle('candles:live', (_event, req: LiveCandlesRequest): Promise<CandlesResponse> =>
    getLiveCandles(req, true)
  )

  const searchFor = async (req: SymbolSearchRequest): Promise<SymbolSearchResponse> => {
    const provider = getProvider(req.providerId)
    if (!provider) return { ok: false, error: `Unknown provider: ${req.providerId}` }
    const query = req.query.trim()
    const filters = req.filters ?? {}
    const hasFilter = Object.values(filters).some((v) => v !== '')
    // A source with few symbols (the on-chain indicators) lists them all when nothing is typed
    if (!query && !hasFilter && !provider.listable) return { ok: true, results: [] }
    const limit = query ? SEARCH_LIMIT : LIST_LIMIT

    let results: SymbolMatch[] = []
    let error: string | null = null
    if (provider.searchSymbols) {
      try {
        const indexed = await searchComplete(provider, query, limit, filters)
        results = indexed ?? (await provider.searchSymbols(query, limit, filters))
        if (!indexed && !provider.symbolList?.complete && !provider.listable) {
          rememberResults(provider.id, results)
          void checkOld(provider)
        }
      } catch (e) {
        error = errorText(e)
      }
    }
    // Offline or source down: the local index, then the symbols already opened before, with the same filters as online
    if (error && query) results = searchIndex(provider, query, limit, filters) ?? []
    if (results.length === 0 && cache && query && (error || !provider.searchSymbols)) {
      results = cache
        .searchSymbols(provider.id, query, 200)
        .filter((m) => provider.matchesFilters?.(m, filters) ?? true)
        .slice(0, limit)
    }
    if (results.length === 0 && error) return { ok: false, error }
    // The same symbol twice in one source (BTC.D is both a ready-made index and "the share of bitcoin") is one result
    const seen = new Set<string>()
    results = results.filter((m) => {
      const k = m.symbol.toUpperCase()
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    return { ok: true, results }
  }
  handle('symbols:search', (_event, req: SymbolSearchRequest): Promise<SymbolSearchResponse> =>
    searchFor(req)
  )
  // Local symbol index: the first step of a search, and its management (Settings > Database, launch offer)
  handle('symbols:searchLocal', (_event, req: LocalSearchRequest): Promise<LocalSearchResponse> =>
    searchLocal(req, { search: SEARCH_LIMIT, list: LIST_LIMIT })
  )
  handle('iex:status', (): Promise<IexStatus> => iexStatus())
  handle('iex:setHistory', (_event, history: IexHistory): Promise<IexStatus> =>
    setIexHistory(isIexHistory(history) ? history : 'demand')
  )
  handle('symbols:indexStatus', (): SymbolIndexStatus => indexStatus())
  handle('symbols:indexBuild', (): Promise<SymbolIndexStatus> => buildIndex())
  handle('symbols:indexDelete', (): SymbolIndexStatus => deleteIndex())
  return { candlesFor, searchFor }
}
