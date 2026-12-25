import { createHash } from 'node:crypto'
import { handle, listen } from '../rpc'
import { getProvider } from '../providers'
import { runOptimization, startOptimization, stopOptimization } from '../strategy/optimize'
import { runPatternsBacktest, stopPatternsBacktest } from '../strategy/patternsBacktest'
import {
  releaseIndicatorSessions,
  runIndicator,
  runStrategy,
  setSeriesReader
} from '../indicators/runner'
import { runRuleStrategy, type RuleFrame, type RuleRunners } from '../strategy/ruleStrategy'
import { registerScriptHolds } from '../indicators/scriptHolds'
import { trustCodes } from '../indicators/scriptTrust'
import type { CandlesFor } from './candles'
import { scanOwner } from './owner'
import { firstCandleTime } from '../../shared/candlePack'
import { appTimeframeOf, pineTimeframeOf, tfSeconds } from '../../shared/alerts'
import { CALC_PROVIDER } from '../../shared/expr'
import { ruleTimeframes, sanitizeRuleSet } from '../../shared/ruleStrategy'
import { withWorstExcursion } from '../../shared/strategyStats'
import {
  REQUEST_CALL,
  type IndicatorRunRequest,
  type IndicatorRunResponse,
  type InputValue
} from '../../shared/indicators'
import type { OptimizeRequest, OptimizeResponse } from '../../shared/optimize'
import type {
  PatternsBacktestRequest,
  PatternsBacktestResponse
} from '../../shared/patternsBacktest'
import {
  MAX_BACKTEST_BARS,
  backtestRange,
  sanitizeSettings as sanitizeStrategySettings,
  withBuyHold,
  type StrategyChartRequest,
  type StrategyRunResponse,
  type StrategySettings
} from '../../shared/strategy'
import type { Candle, Timeframe } from '../../shared/types'

// Scripts: the indicators of the charts, the backtests, the optimizations

const LOWER_FRAME_PAGES = 8 // request.security on a lower timeframe: older pages loaded at most to cover the chart
const SERIES_PAGES = 12 // daily history of another symbol a script reads: older pages loaded at most
// The lower-timeframe history loaded for an indicator, kept between runs: Live runs the script again at every
// refresh (every second on Binance), and paging the whole history out of the cache each time is wasted work.
// A run that the kept history covers only asks for the latest page and joins it on.
const LOWER_FRAME_KEPT = 24
const LOWER_ASKED_KEPT = 200 // scripts whose lower timeframes asked are remembered
// from: first bar of the chart it was paged for. Reused while the chart starts there or later, whatever stopped the
// paging (covered, start of history: a 4h series opens hours after the first daily bar, or the page limit)
const lowerFrameKept = new Map<string, { candles: Candle[]; from: number }>()

// Candles of a ticker were deleted: those held here go too
export const forgetLowerFrames = (): void => lowerFrameKept.clear()

export function registerScripts(candlesFor: CandlesFor): {
  runChartIndicator: (req: IndicatorRunRequest) => Promise<IndicatorRunResponse>
} {
  // The daily candles of a series a script names, from `from` on: older pages until they reach it
  setSeriesReader(async ({ providerId, symbol }, from) => {
    const feed = { providerId, symbol, timeframe: '1d' as const }
    const page = await candlesFor(feed)
    if (!page.ok) return page
    let { candles } = page
    let more = page.hasMore !== false
    for (let i = 0; i < SERIES_PAGES && more && candles.length > 0 && candles[0].time > from; i++) {
      const older = await candlesFor({ ...feed, before: candles[0].time })
      if (!older.ok) return older // half a history would give other averages
      const head = older.candles.filter((c) => c.time < candles[0].time)
      if (head.length === 0) break
      candles = [...head, ...candles]
      more = older.hasMore !== false
    }
    return { ok: true, candles }
  })
  // Timeframes a script may ask for, guessed from its text: its string literals and the text inputs chosen by the
  // user (backtests; a chart's indicators load only what the engine really asked for, see runChartIndicator)
  const guessLowerWords = (req: {
    code: string
    inputs?: Record<string, InputValue>
  }): string[] => [
    ...[...req.code.matchAll(/["']([0-9]{0,4}[A-Za-z]?)["']/g)].map((m) => m[1]),
    ...Object.values(req.inputs ?? {}).filter((v): v is string => typeof v === 'string')
  ]
  // request.security() on another timeframe than the chart's (a daily average on a weekly chart, a monthly level
  // on a daily one): the candles of those timeframes (`words`, in Pine's notation) are loaded here, far enough back
  // to cover the chart, and passed along with the request. A higher timeframe built from the chart's bars is not
  // the real one (a week straddling two months goes whole to the first), see chartProvider in indicators/worker
  const withLowerFrames = async (
    req: IndicatorRunRequest,
    words: string[]
  ): Promise<IndicatorRunRequest> => {
    const feed = req.feed
    const chartSec = tfSeconds(req.timeframe ?? '')
    const first = firstCandleTime(req)
    const provider = feed ? getProvider(feed.providerId) : undefined
    if (!feed || !provider || chartSec === null || first === undefined) return req
    if (feed.providerId === CALC_PROVIDER || !REQUEST_CALL.test(req.code)) return req
    const wanted = new Map<string, Timeframe>()
    for (const w of words) {
      const sec = tfSeconds(w)
      const tf = appTimeframeOf(w)
      if (sec !== null && sec !== chartSec && tf && provider.timeframes.includes(tf))
        wanted.set(pineTimeframeOf(tf), tf)
    }
    if (wanted.size === 0) return req
    const extra: Record<string, Candle[]> = {}
    for (const [pineTf, tf] of wanted) {
      const page = await candlesFor({
        providerId: feed.providerId,
        symbol: feed.symbol,
        timeframe: tf,
        ...(req.freshLower ? { maxAgeSec: 0 } : {})
      })
      if (!page.ok) continue
      const key = `${feed.providerId}|${feed.symbol}|${tf}`
      const kept = lowerFrameKept.get(key)
      const head = page.candles[0]?.time
      if (
        kept &&
        kept.candles.length > 0 &&
        head !== undefined &&
        kept.from <= first &&
        kept.candles[kept.candles.length - 1].time >= head
      ) {
        const joined = [...kept.candles.filter((c) => c.time < head), ...page.candles]
        lowerFrameKept.delete(key) // re-inserted last: the map drops the least recently used first
        lowerFrameKept.set(key, { candles: joined, from: kept.from })
        extra[pineTf] = joined
        continue
      }
      let candles = page.candles
      let more = page.hasMore !== false
      for (
        let i = 0;
        i < LOWER_FRAME_PAGES && more && candles.length > 0 && candles[0].time > first;
        i++
      ) {
        const older = await candlesFor({
          providerId: feed.providerId,
          symbol: feed.symbol,
          timeframe: tf,
          before: candles[0].time
        })
        if (!older.ok || older.candles.length === 0) break
        candles = [...older.candles.filter((c) => c.time < candles[0].time), ...candles]
        more = older.hasMore !== false
      }
      extra[pineTf] = candles
      lowerFrameKept.delete(key)
      lowerFrameKept.set(key, { candles, from: first })
      if (lowerFrameKept.size > LOWER_FRAME_KEPT)
        lowerFrameKept.delete(lowerFrameKept.keys().next().value as string)
    }
    return { ...req, extra }
  }
  // Other timeframes each script of a chart asked for (by code, inputs, timeframe and feed). A script seen for the
  // first time says which ones it reads (`askFirst`: on the last bars only), they are loaded, then it runs. One it only
  // reaches further back in the history shows in the answer (`lowerAsked`): loaded too, and the script runs again.
  // Guessing from the code's literals loaded 21,000 1m candles at every run for a '1' used to format a label.
  const lowerAsked = new Map<string, string[]>()
  // Last run the person waited for, by session: an older one that was loading candles meanwhile stops there
  const turns = new Map<string, number>()
  let turn = 0
  const runChartIndicator = async (req: IndicatorRunRequest): Promise<IndicatorRunResponse> => {
    if (!req.feed || typeof req.code !== 'string' || !REQUEST_CALL.test(req.code))
      return runIndicator(req)
    const key = createHash('sha1')
      .update(JSON.stringify([req.code, req.inputs ?? {}, req.timeframe ?? '', req.feed]))
      .digest('base64')
    const remember = (words: string[]): void => {
      lowerAsked.delete(key) // re-inserted last: the map drops the least recently used first
      lowerAsked.set(key, words)
      if (lowerAsked.size > LOWER_ASKED_KEPT)
        lowerAsked.delete(lowerAsked.keys().next().value as string)
    }
    const load = (words: string[]): Promise<IndicatorRunRequest> =>
      words.length === 0 ? Promise.resolve(req) : withLowerFrames(req, words).catch(() => req)
    if (req.session && req.waited) turns.set(req.session, ++turn)
    const mine = req.session ? turns.get(req.session) : undefined
    const replaced = (): boolean => !!req.session && turns.get(req.session) !== mine
    const asked = lowerAsked.has(key) ? null : await runIndicator({ ...req, askFirst: true })
    const needs = asked && !asked.ok ? asked.needs : undefined
    if (needs) remember(needs)
    const known = lowerAsked.get(key) ?? []
    const ready = asked && !needs ? null : await load(known)
    if (ready && replaced()) return { ok: false, error: 'Replaced by a newer run' }
    const res = ready ? await runIndicator(ready) : (asked as IndicatorRunResponse)
    const missing = res.ok ? (res.lowerAsked ?? []).filter((tf) => !known.includes(tf)) : []
    if (missing.length === 0) {
      if (res.ok && !needs) remember(known)
      return res
    }
    const words = [...known, ...missing]
    remember(words)
    const whole = await load(words)
    return replaced() ? res : runIndicator(whole)
  }
  handle('indicators:run', (_event, req: IndicatorRunRequest) => runChartIndicator(req))
  listen('indicators:release', (_event, keys: string[]) => {
    if (Array.isArray(keys)) keys.forEach((key) => turns.delete(key))
    releaseIndicatorSessions(keys)
  })
  // The desktop window gives the code of the included scripts: a remote client may run them (never callable remotely)
  listen('scripts:trust', (_event, codes: string[]) => trustCodes(codes))
  registerScriptHolds()

  // Backtest: the candles of the chart (older pages fetched back to the start date, or the whole history when there is
  // none, MAX_BACKTEST_BARS at most), cut to the period, then the script through the broker emulator of the engine.
  // The script starts on the first bar of the period: its indicators warm up inside it, as on a chart starting there.
  const backtestCandles = async (
    req: StrategyChartRequest,
    stopped = (): boolean => false
  ): Promise<
    | { ok: true; candles: Candle[]; settings: StrategySettings; short: string[] }
    | { ok: false; error: string }
  > => {
    const feed = { providerId: req.providerId, symbol: req.symbol, timeframe: req.timeframe }
    const res = await candlesFor(feed)
    if (!res.ok) return { ok: false, error: res.error }
    const settings = sanitizeStrategySettings(req.settings)
    const { from, to } = backtestRange(settings)
    let candles = res.candles
    let more = res.hasMore !== false
    let failed: string | undefined
    while (
      more &&
      !stopped() &&
      candles.length > 0 &&
      candles.length < MAX_BACKTEST_BARS &&
      (from === null || candles[0].time > from)
    ) {
      const older = await candlesFor({ ...feed, before: candles[0].time })
      if (!older.ok) failed = older.error
      if (!older.ok || older.candles.length === 0) break
      const head = older.candles.filter((c) => c.time < candles[0].time)
      if (head.length === 0) break
      candles = [...head, ...candles]
      more = older.hasMore !== false
    }
    const inRange = candles.filter(
      (c) => (from === null || c.time >= from) && (to === null || c.time < to)
    )
    if (inRange.length === 0) return { ok: false, error: 'No candles in the chosen period' }
    const start = new Date(inRange[0].time * 1000).toISOString().slice(0, 10)
    const full = candles.length >= MAX_BACKTEST_BARS && (from === null || candles[0].time > from)
    const short = failed
      ? [`Starts on ${start}: the older bars could not be loaded (${failed})`]
      : full && more
        ? [`Starts on ${start}: ${MAX_BACKTEST_BARS.toLocaleString('en-US')} bars at most`]
        : []
    return { ok: true, candles: inRange, settings, short }
  }
  // The candles of the other timeframes the conditions of a rule strategy pick (enter on daily bars, exit on weekly
  // ones), over the same period
  const ruleFrames = async (
    req: StrategyChartRequest,
    stopped = (): boolean => false
  ): Promise<{ ok: true; frames: Record<string, RuleFrame> } | { ok: false; error: string }> => {
    const tfs =
      req.rules === undefined
        ? []
        : ruleTimeframes(sanitizeRuleSet(req.rules)).filter((tf) => tf !== req.timeframe)
    const frames: Record<string, RuleFrame> = {}
    for (const tf of tfs) {
      const got = await backtestCandles({ ...req, timeframe: tf }, stopped)
      if (!got.ok) return { ok: false, error: `${tf}: ${got.error}` }
      frames[tf] = { candles: got.candles, timeframe: pineTimeframeOf(tf) }
    }
    return { ok: true, frames }
  }
  // The runners of a backtest with request.security() on a LOWER timeframe than the backtest's: those candles are
  // loaded like for an indicator of the chart (withLowerFrames). Without them the engine got the backtest's own bars
  // back, silently. Once per script and text inputs (an optimization runs the same script thousands of times).
  // `wide`: an optimization grid, which may use the whole worker pool
  const lowerFrameRunners = (
    feed: { providerId: string; symbol: string },
    wide = false
  ): RuleRunners => {
    const memo = new Map<string, Promise<Record<string, Candle[]> | undefined>>()
    const extraFor = (
      code: string,
      inputs: Record<string, InputValue> | undefined,
      timeframe: string | undefined,
      candles: Candle[]
    ): Promise<Record<string, Candle[]> | undefined> => {
      const words = Object.values(inputs ?? {}).filter((v) => typeof v === 'string')
      const key = JSON.stringify([code, words, timeframe, candles[0]?.time])
      const hit = memo.get(key)
      if (hit) return hit
      const req = { code, inputs, timeframe, candles, feed }
      const p = withLowerFrames(req, guessLowerWords(req))
        .then((r) => r.extra)
        .catch(() => undefined)
      memo.set(key, p)
      return p
    }
    return {
      runIndicator: async (r) =>
        runIndicator(
          {
            ...r,
            feed,
            extra: r.extra ?? (await extraFor(r.code, r.inputs, r.timeframe, r.candles))
          },
          wide
        ),
      runStrategy: async (r) =>
        runStrategy(
          { ...r, feed, extra: await extraFor(r.code, r.inputs, r.timeframe, r.candles) },
          wide
        )
    }
  }
  handle(
    'strategy:run',
    async (_event, req: StrategyChartRequest): Promise<StrategyRunResponse> => {
      const got = await backtestCandles(req)
      if (!got.ok) return got
      const { candles: inRange, settings } = got
      const withNotes = (res: StrategyRunResponse): StrategyRunResponse =>
        res.ok && got.short.length > 0
          ? { ...res, report: { ...res.report, warnings: [...got.short, ...res.report.warnings] } }
          : res
      const runners = lowerFrameRunners({ providerId: req.providerId, symbol: req.symbol })
      // a strategy built from rules: the main process writes its Pine code (main/strategy/ruleStrategy.ts)
      if (req.rules !== undefined) {
        const extra = await ruleFrames(req)
        if (!extra.ok) return extra
        const res = await runRuleStrategy(
          {
            rules: sanitizeRuleSet(req.rules),
            scripts: req.scripts ?? {},
            candles: inRange,
            timeframe: pineTimeframeOf(req.timeframe),
            settings,
            frames: extra.frames
          },
          runners
        )
        return withNotes(withWorstExcursion(withBuyHold(res, inRange, settings), inRange, settings))
      }
      const res = await runners.runStrategy({
        code: req.code,
        inputs: req.inputs,
        candles: inRange,
        timeframe: pineTimeframeOf(req.timeframe),
        settings
      })
      return withNotes(withWorstExcursion(withBuyHold(res, inRange, settings), inRange, settings))
    }
  )
  // Optimization: the same candles, then the backtest of every combination of the chosen settings (main/strategy/optimize.ts)
  handle('strategy:optimize', async (event, req: OptimizeRequest): Promise<OptimizeResponse> => {
    const stopped = startOptimization(scanOwner(event.sender)) // Stop also works while the candles load
    const got = await backtestCandles(req, stopped)
    if (!got.ok) return got
    const extra = await ruleFrames(req, stopped)
    if (!extra.ok) return extra
    return runOptimization(
      req,
      got.candles,
      extra.frames,
      pineTimeframeOf(req.timeframe),
      got.settings,
      lowerFrameRunners({ providerId: req.providerId, symbol: req.symbol }, true),
      stopped,
      (p) => {
        if (!event.sender.isDestroyed()) event.sender.send('strategy:optProgress', p)
      }
    )
  })
  handle('strategy:optimizeStop', (event) => stopOptimization(scanOwner(event.sender)))
  // Patterns backtest panel: harmonics or chart pattern trades over several timeframes (main/strategy/patternsBacktest.ts)
  handle(
    'patterns:backtest',
    (event, req: PatternsBacktestRequest): Promise<PatternsBacktestResponse> =>
      runPatternsBacktest(
        req,
        getProvider(String(req?.providerId))?.timeframes ?? null,
        candlesFor,
        scanOwner(event.sender),
        (p) => {
          if (!event.sender.isDestroyed()) event.sender.send('patterns:progress', p)
        }
      )
  )
  handle('patterns:stop', (event) => stopPatternsBacktest(scanOwner(event.sender)))
  return { runChartIndicator }
}
