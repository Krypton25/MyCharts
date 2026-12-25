import { makeTurns } from '../turns'
import { getMovers } from './movers'
import { usStockUniverse, wideStockUniverse } from './stockMovers'
import { getQuotes } from './quotes'
import { getProvider } from '../providers'
import { getCandlesWithCache } from '../cache/cachedCandles'
import { hasDivergence, measureSeries } from '../indicators/scalars'
import { recentPattern } from '../indicators/patterns'
import { runIndicator } from '../indicators/runner'
import { scriptMatches } from './screenerSignals'
import { pineTimeframeOf, tfSeconds } from '../../shared/alerts'
import {
  MEASURE_LABEL,
  SCAN_DEFAULT_DEPTH,
  SCAN_MAX_ROWS,
  SCAN_MAX_SYMBOLS,
  type ScanProgress,
  isScanTimeframe,
  isTimed,
  isTrend,
  scanTimeframes,
  passes,
  type MoverRow,
  type PatternKind,
  type ScanRequest,
  type ScanResponse,
  type ScreenerFilter,
  type ScriptFilter,
  isDrawnOp,
  isLabelOp,
  measureHasLength,
  sanitizeScreener
} from '../../shared/screener'
import { analyzeTf, overallScore, sanitizeMtfPrefs, type TfAnalysis } from '../../shared/mtf'
import type { IndicatorRunResponse } from '../../shared/indicators'
import type { CandleCache } from '../cache/candleCache'
import type { Candle, Timeframe } from '../../shared/types'
import { errorText } from '../../shared/values'

// The screener in two steps: the figures of the quote come free with the market list (for US stocks, every listed
// stock above a liquidity floor, a few thousand names), then the filters that need candles are checked symbol by
// symbol on what the quote filters left, each on its own timeframe or the scan's (from the cache when it is there).
// Every filter must match. Only SCAN_MAX_SYMBOLS symbols are examined, and as many series downloaded, per part; the slow
// mode examines them all, after a confirmation in the window.

const WATCHLIST_MAX = 500 // symbols of a watchlist read as quotes
const MOST_ACTIVES = 500
const CONCURRENCY = 4

type Series = (number | null)[]

// Last value of a series, and the one before it (for the crossings)
const tail = (s: Series): { last: number | null; prev: number | null } => {
  let last: number | null = null
  let prev: number | null = null
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i] === null) continue
    if (last === null) last = s[i]
    else {
      prev = s[i]
      break
    }
  }
  return { last, prev }
}

function matches(
  f: ScreenerFilter,
  candles: Candle[]
): { ok: boolean; value: number | null; pattern?: PatternKind } {
  if (f.kind === 'quote' || f.kind === 'script' || f.kind === 'trend')
    return { ok: true, value: null }
  if (f.kind === 'pattern') {
    const found = recentPattern(candles, f.pattern, f.lookback)
    return { ok: found !== null, value: null, pattern: found ?? undefined }
  }
  if (f.kind === 'divergence') {
    const series = measureSeries(candles, f.measure, f.length)
    return { ok: hasDivergence(candles, series, f.dir, f.lookback), value: tail(series).last }
  }
  const series = measureSeries(candles, f.measure, f.length)
  const { last, prev } = tail(series)
  if (last === null) return { ok: false, value: null }
  if (f.op === '>') return { ok: last > f.value, value: last }
  if (f.op === '<') return { ok: last < f.value, value: last }
  if (prev === null) return { ok: false, value: last }
  return f.op === 'crossUp'
    ? { ok: prev <= f.value && last > f.value, value: last }
    : { ok: prev >= f.value && last < f.value, value: last }
}

// Where the scan looks: the most active names of the market, or the symbols of a watchlist read as quotes.
async function universeOf(
  cache: CandleCache | null,
  req: ScanRequest
): Promise<
  { ok: true; rows: MoverRow[]; universe: number; asOf: number } | { ok: false; error: string }
> {
  const items = Array.isArray(req.symbols) ? req.symbols.slice(0, WATCHLIST_MAX) : []
  if (items.length === 0) {
    // Stocks: Equities's custom screener, page by page (every US stock above a liquidity floor); else its predefined
    // lists put together (several hundred names); else the most actives. Crypto and the others: the source
    // already ranks the whole market.
    if (req.assetClass === 'stocks' && req.wide !== false) {
      for (const load of [usStockUniverse, wideStockUniverse]) {
        try {
          const rows = await load()
          if (rows.length > 0) return { ok: true, rows, universe: rows.length, asOf: Date.now() }
        } catch {
          // the next, smaller universe
        }
      }
    }
    const list = await getMovers(cache, {
      assetClass: req.assetClass,
      list: 'actives',
      limit: MOST_ACTIVES
    })
    return list.ok ? { ok: true, rows: list.rows, universe: list.universe, asOf: list.asOf } : list
  }
  const quotes = await getQuotes(cache, {
    items: items.map((i) => ({ providerId: i.providerId, symbol: i.symbol }))
  })
  if (!quotes.ok) return quotes
  const rows: MoverRow[] = []
  for (const q of quotes.quotes) {
    if (!q.ok) continue
    rows.push({
      providerId: q.providerId,
      symbol: q.symbol,
      name: q.name,
      exchange: q.exchange,
      currency: q.currency,
      last: q.last,
      change: q.change,
      changePct: q.changePct,
      volume: q.volume,
      volumePct30: q.volumePct30
    })
  }
  return { ok: true, rows, universe: items.length, asOf: Date.now() }
}

const SCRIPT_BARS = 800 // bars a script runs on, like the indicator alerts
const TREND_BARS = 1000 // bars of the trend score: its averages (200 at most) no longer change with more

type SeriesKey = { providerId: string; symbol: string; timeframe: Timeframe }
// Symbols are kept in capitals in the cache
const keyOf = (r: MoverRow): Omit<SeriesKey, 'timeframe'> => ({
  providerId: r.providerId,
  symbol: r.symbol.toUpperCase()
})
// A cached series is reused while younger than one bar (an hour at most)
const maxAgeOf = (tf: Timeframe): number =>
  Math.min(3600, Math.max(60, tfSeconds(pineTimeframeOf(tf)) ?? 3600))
const isFresh = (cache: CandleCache | null, key: SeriesKey, maxAgeSec: number): boolean => {
  const cov = cache?.getCoverage(key)
  return cov != null && Date.now() / 1000 - cov.updatedAt <= maxAgeSec
}
const uniqueSymbols = (rows: MoverRow[]): MoverRow[] => [
  ...new Map(rows.map((r) => [`${r.providerId}|${r.symbol}`, r])).values()
]

const scans = makeTurns()
export const cancelScans = scans.cancel

export async function scanScreener(
  cache: CandleCache | null,
  req: ScanRequest,
  onProgress?: (p: ScanProgress) => void,
  owner = 'window'
): Promise<ScanResponse> {
  const { filters } = sanitizeScreener(req) // a saved screen may hold anything
  const heavy = filters.filter(isTimed)
  // The trend score reads several timeframes per symbol: last, on what every other filter left
  const trendFilters = filters.filter(isTrend)
  const wantTrend = trendFilters.length > 0 || req.trendScore === true
  const mtf = sanitizeMtfPrefs(req.mtf)
  const readsCandles = heavy.length > 0 || wantTrend
  // one candle scan at a time per caller; reading the universe or an estimate leaves a running scan alone
  const stopped = readsCandles && !req.estimate ? scans.start(owner) : (): boolean => false
  const list = await universeOf(cache, req)
  if (!list.ok) return list
  const quoteOk = uniqueSymbols(list.rows).filter((r) => passes(r, filters))
  // without candle filters the answer is the universe itself, which the window filters as the user types
  const limit = Math.max(1, Math.min(SCAN_MAX_ROWS, Math.round(req.limit ?? 50)))
  // nothing to download without candle filters: an estimate says so instead of having no answer
  if (!readsCandles && req.estimate)
    return {
      ok: true,
      rows: [],
      scanned: 0,
      universe: list.universe,
      asOf: list.asOf,
      truncated: false,
      estimate: { candidates: 0, series: 0, stored: 0 }
    }
  if (!readsCandles)
    return {
      ok: true,
      rows: quoteOk.slice(0, limit),
      scanned: 0,
      universe: list.universe,
      asOf: list.asOf,
      truncated: false
    }

  const scanTf: Timeframe = isScanTimeframe(req.timeframe) ? req.timeframe : '1d'
  const tfOf = (f: (typeof heavy)[number]): Timeframe =>
    isScanTimeframe(f.timeframe) ? f.timeframe : scanTf
  const depth = Math.max(
    10,
    Math.min(SCAN_MAX_SYMBOLS, Math.round(Number(req.maxSymbols) || SCAN_DEFAULT_DEPTH))
  )
  const offset = Math.max(0, Math.round(Number(req.offset) || 0))
  const candidates = quoteOk.slice(offset, req.slow ? undefined : offset + depth)
  if (req.estimate) {
    const tfs = [
      ...new Set([...scanTimeframes(heavy, scanTf), ...(wantTrend ? mtf.timeframes : [])])
    ]
    return {
      ok: true,
      rows: [],
      scanned: 0,
      universe: list.universe,
      asOf: list.asOf,
      truncated: false,
      estimate: {
        candidates: candidates.length,
        series: candidates.length * tfs.length,
        stored: cache
          ? candidates
              .flatMap((r) => tfs.map((timeframe) => ({ ...keyOf(r), timeframe })))
              .filter((key) => cache.readLatest(key, 1).length > 0).length
          : 0
      }
    }
  }
  let lastReport = 0
  let sent = 0 // rows of `kept` already sent with a progress report
  const report = (force = false): void => {
    const now = Date.now()
    if (!onProgress || (!force && now - lastReport < 250)) return
    lastReport = now
    const found = kept.slice(sent)
    sent = kept.length
    onProgress({
      done: Math.min(next, candidates.length),
      total: candidates.length,
      kept: kept.length,
      ...(found.length > 0 ? { found } : {})
    })
  }
  // Header of each filter's value column. A pattern filter has no number: its column shows the pattern's name,
  // translated by the renderer
  const labelOf = (f: (typeof heavy)[number]): string | undefined =>
    f.kind === 'pattern'
      ? undefined
      : f.kind === 'script'
        ? f.op === 'alert' || isDrawnOp(f.op)
          ? undefined
          : f.op === 'value' || f.op === 'noValue'
            ? `${f.plot} vs close %`
            : f.plot
        : f.kind === 'divergence'
          ? `${MEASURE_LABEL[f.measure]} div`
          : `${MEASURE_LABEL[f.measure]}${measureHasLength(f.measure) ? ` (${f.length})` : ''}`
  // a filter on its own timeframe says which one
  const labels = heavy.map((f) => {
    const label = labelOf(f)
    return label && tfOf(f) !== scanTf
      ? `${label} ${tfOf(f).replace(/^1([dwM])$/, (_, u: string) => u.toUpperCase())}`
      : label
  })
  const scripts = req.scripts ?? {}
  const missing = heavy.find((f) => f.kind === 'script' && typeof scripts[f.scriptId] !== 'string')
  if (missing && missing.kind === 'script')
    return { ok: false, error: `Script not found: ${missing.name || missing.scriptId}` }
  const kept: MoverRow[] = []
  let next = 0
  const examined: number[] = [] // places in the list of the symbols whose candles were read
  let resume = Infinity // first symbol left without its trend score by a stop: the next part starts there
  // what could not be read does not match: said, or « 0 / 500 » reads as « nothing fits »
  let failed = 0
  let firstError: string | undefined
  const fail = (error: string): void => {
    failed++
    firstError ??= error
  }
  let requests = 0 // series the cache could not serve: SCAN_MAX_SYMBOLS per part at most, slow mode aside
  const worker = async (): Promise<void> => {
    while (next < candidates.length && !stopped() && (req.slow || requests < SCAN_MAX_SYMBOLS)) {
      const index = next++
      const row = candidates[index]
      try {
        const provider = getProvider(row.providerId)
        if (!provider) continue
        // each timeframe is read once per symbol, and only when a filter gets to it: null = the source failed
        const series = new Map<Timeframe, Candle[] | null>()
        const candlesOf = async (timeframe: Timeframe): Promise<Candle[] | null> => {
          const known = series.get(timeframe)
          if (known !== undefined) return known
          if (series.size === 0) examined.push(index)
          series.set(timeframe, null)
          const maxAgeSec = maxAgeOf(timeframe)
          if (!isFresh(cache, { ...keyOf(row), timeframe }, maxAgeSec)) requests++
          try {
            const res = await getCandlesWithCache(provider, cache, {
              providerId: row.providerId,
              symbol: row.symbol,
              timeframe,
              maxAgeSec
            })
            const old = res.ok && res.warnings?.some((w) => w.code === 'offline')
            if (res.ok) series.set(timeframe, res.candles)
            if (!res.ok || old) fail(res.ok ? 'Not up to date (source unreachable)' : res.error)
          } catch (e) {
            fail(errorText(e))
          }
          return series.get(timeframe) ?? null
        }
        // Same score as the panel: a timeframe the source does not serve, or with too few bars, does not count. One
        // that failed to load would change the score without saying so: no score then.
        const trendOf = async (): Promise<number | null> => {
          const list: TfAnalysis[] = []
          for (const tf of mtf.timeframes) {
            if (stopped()) return null
            if (!provider.timeframes.includes(tf)) continue
            const candles = await candlesOf(tf)
            if (!candles) return null
            const analysis = analyzeTf(tf, candles.slice(-TREND_BARS), mtf.trend)
            if (analysis) list.push(analysis)
          }
          return overallScore(list)
        }
        let ok = true
        const metrics: (number | null)[] = []
        let pattern: PatternKind | undefined
        // each script runs once per symbol, timeframe and set of settings, whatever the number of its filters
        const runs = new Map<string, Promise<IndicatorRunResponse>>()
        const wants = (f: ScriptFilter, op: (o: ScriptFilter['op']) => boolean): boolean =>
          heavy.some((g) => g.kind === 'script' && g.scriptId === f.scriptId && op(g.op))
        const runOf = (
          f: ScriptFilter,
          timeframe: Timeframe,
          recent: Candle[]
        ): Promise<IndicatorRunResponse> => {
          const key = `${timeframe}|${f.scriptId}|${JSON.stringify(f.inputs ?? {})}`
          const known = runs.get(key)
          if (known) return known
          const run = runIndicator(
            {
              code: scripts[f.scriptId],
              inputs: f.inputs,
              candles: recent,
              timeframe: pineTimeframeOf(timeframe),
              feed: { providerId: row.providerId, symbol: row.symbol },
              wantAlerts: wants(f, (op) => op === 'alert'),
              wantLabelEvents: wants(f, isLabelOp)
            },
            true
          ) // a scan may use the whole worker pool
          runs.set(key, run)
          return run
        }
        for (const [k, f] of heavy.entries()) {
          const timeframe = tfOf(f)
          const candles = provider.timeframes.includes(timeframe)
            ? await candlesOf(timeframe)
            : null
          let m: { ok: boolean; value: number | null; pattern?: PatternKind }
          if (!candles || candles.length < 60) m = { ok: false, value: null }
          else if (f.kind === 'script') {
            const recent = candles.slice(-SCRIPT_BARS)
            const run = await runOf(f, timeframe, recent)
            if (!run.ok) fail(run.error)
            m = run.ok ? scriptMatches(f, run, recent) : { ok: false, value: null }
          } else m = matches(f, candles)
          metrics.push(m.value)
          if (k === 0) pattern = m.pattern
          if (!m.ok) {
            ok = false
            break
          }
        }
        if (ok && wantTrend) {
          const score = await trendOf()
          if (stopped()) {
            resume = Math.min(resume, index)
            continue
          }
          ok = trendFilters.every(
            (f) => score !== null && (f.op === '>' ? score > f.value : score < f.value)
          )
          if (ok) kept.push({ ...row, metrics, metricLabels: labels, pattern, trendScore: score })
        } else if (ok && !wantTrend) kept.push({ ...row, metrics, metricLabels: labels, pattern })
      } catch {
        // a source that refuses leaves the symbol out rather than stopping the scan
      }
      report()
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, candidates.length) }, () => worker())
  )
  report(true)
  // stopped: "Scan the next" goes on from the first symbol not examined
  const done = offset + Math.min(next, resume, candidates.length)
  return {
    ok: true,
    rows: kept.slice(0, limit),
    scanned: examined.filter((i) => i < resume).length, // the others are read again by the next part
    universe: list.universe,
    asOf: list.asOf,
    truncated: quoteOk.length > done,
    nextOffset: done,
    remaining: Math.max(0, quoteOk.length - done),
    ...(failed > 0 ? { failed, firstError } : {}),
    ...(stopped() ? { stopped: true } : {})
  }
}
