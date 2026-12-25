import { useCallback, useEffect, useRef, useState } from 'react'
import { useExtendedHours } from './extendedHours'
import { mergeCandles, type LiveUpdate } from './live'
import { subscribeLive } from './liveHub'
import { useOnline } from './online'
import { isIntraday } from './timeframes'
import { isShown } from './visibility'
import type { RefreshRate } from '../../../shared/refresh'
import { MAX_BACKTEST_BARS } from '../../../shared/strategy'
import { marketOf, sessionAt } from '../../../shared/usMarket'
import type {
  Candle,
  CandlesRequest,
  CandlesResponse,
  SymbolInfo,
  Timeframe,
  Warning
} from '../../../shared/types'

// The bars of a chart: first load, older pages on demand, Live. The bars received Live are kept beside the ones the
// chart was built from (each one would rebuild it): catchUp() hands them over when something else rebuilds it anyway.

interface Options {
  cellId: string // the chart of the tab: its Live rate is its own
  ready: boolean
  active: boolean // the chart being worked on: its requests go first
  shown: boolean // false while another cell of the grid is enlarged: no request (it catches up when shown again)
  providerId: string
  symbol: string
  timeframe: Timeframe
}

export interface CandlesState {
  key: string // the series: source, symbol, timeframe
  candles: Candle[]
  info: SymbolInfo | null
  warnings: Warning[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  live: {
    rate: RefreshRate | null
    setRate: (r: RefreshRate | null) => void
    update: LiveUpdate | null
    error: string | null // the last Live request failed (a source's rate limit...)
  }
  hasMore: () => boolean
  // Older history, requested by the chart when the user scrolls to the left edge. until: loads page after page back to
  // that date, drawn at once (each redraw recomputes the indicators)
  loadMore: (until?: number) => Promise<void>
  catchUp: () => void
  reload: () => void
}

const NO_CANDLES: Candle[] = []
const RETRY_MS = 30_000 // an empty chart whose load failed asks again
const OLDER_RETRY_MS = 15_000 // a page of history that failed

const isSame = (a: Candle, b: Candle | undefined): boolean =>
  b !== undefined &&
  a.time === b.time &&
  a.close === b.close &&
  a.high === b.high &&
  a.low === b.low &&
  a.open === b.open &&
  a.volume === b.volume

export function useCandles({
  cellId,
  ready,
  active,
  shown,
  providerId,
  symbol,
  timeframe
}: Options): CandlesState {
  const online = useOnline()
  const extendedHours = useExtendedHours() // switching it reloads the bars: the series itself changes
  // The bars with the series they belong to: from the very render where the symbol or the timeframe changes, those of
  // the previous one are gone. Handed under the new key for one render, they were enough for the indicators to run on
  // them, and their answers were drawn over the new chart.
  const key = `${providerId}|${symbol}|${timeframe}`
  const ticker = `${providerId}|${symbol}`
  const [loaded, setLoaded] = useState({ key, candles: NO_CANDLES })
  const candles = loaded.key === key ? loaded.candles : NO_CANDLES
  const [known, setKnown] = useState<{ ticker: string; info: SymbolInfo } | null>(null)
  const info = known?.ticker === ticker ? known.info : null
  const [warnings, setWarnings] = useState<Warning[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [turn, setTurn] = useState(0) // another one: loaded again
  const reload = useCallback(() => setTurn((n) => n + 1), [])

  // Bookkeeping (refs: they must not trigger re-renders)
  const latest = useRef<Candle[]>([]) // loaded + Live
  const more = useRef(false)
  const older = useRef({ busy: false, notBefore: 0 })
  const request = useRef(0) // the current series; stale answers are ignored
  const held = useRef('') // the series on screen: loaded again, it stays there until the new bars come

  // Session "Regular": bars of the pre-market / after-hours that a source or the cache still holds are left out
  const kept = useCallback(
    (bars: Candle[]): Candle[] => {
      const market = marketOf(providerId, symbol)
      return extendedHours || market === null || !isIntraday(timeframe)
        ? bars
        : bars.filter((c) => sessionAt(market, c.time) === 'regular')
    },
    [providerId, symbol, timeframe, extendedHours]
  )
  const ask = useCallback(
    (extra: Partial<CandlesRequest> = {}): Promise<CandlesResponse> =>
      window.api.getCandles({ providerId, symbol, timeframe, ...extra }),
    [providerId, symbol, timeframe]
  )

  useEffect(() => {
    if (!ready) return
    const mine = ++request.current
    setLoading(true)
    setLoadingMore(false)
    setWarnings([])
    older.current = { busy: false, notBefore: 0 }
    more.current = false
    const series = `${key}|${extendedHours}`
    if (held.current !== series) {
      held.current = series
      latest.current = []
      setLoaded({ key, candles: NO_CANDLES })
      setError(null)
    }
    void ask().then((res) => {
      if (mine !== request.current) return
      setLoading(false)
      if (!res.ok) return setError(res.error)
      setError(null)
      const bars = kept(res.candles)
      latest.current = bars
      more.current = res.hasMore
      setLoaded({ key, candles: bars })
      setWarnings(res.warnings ?? [])
      if (res.info) setKnown({ ticker, info: res.info })
    })
  }, [ready, key, ticker, ask, kept, extendedHours, turn])

  // Settings > Database deleted stored candles of this symbol: load it again (whatever the timeframe deleted, a custom
  // one is built from another)
  useEffect(
    () =>
      window.api.cache.onCleared((keys) => {
        if (keys.some((k) => k.providerId === providerId && k.symbol === symbol.toUpperCase()))
          reload()
      }),
    [providerId, symbol, reload]
  )

  // An empty chart: asked again from time to time, and as soon as the app is back online
  const failed = ready && shown && error !== null && !loading && candles.length === 0
  useEffect(() => {
    if (!failed || !online) return
    const id = window.setInterval(() => isShown() && reload(), RETRY_MS)
    return () => window.clearInterval(id)
  }, [failed, online, reload])
  useEffect(() => {
    if (online && failed) reload()
    // only when the connection comes back
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online])

  const loadMore = useCallback(
    async (until?: number): Promise<void> => {
      const { busy, notBefore } = older.current
      const first = latest.current[0]
      if (busy || !more.current || !first || Date.now() < notBefore) return
      const mine = request.current
      older.current.busy = true
      setLoadingMore(true)
      const pages: Candle[][] = [] // newest first
      let before = first.time
      let total = latest.current.length
      for (;;) {
        const res = await ask({ before })
        if (mine !== request.current) return
        setError(res.ok ? null : res.error)
        if (!res.ok) {
          older.current.notBefore = Date.now() + OLDER_RETRY_MS
          break
        }
        const page = res.candles.filter((c) => c.time < before)
        more.current = res.hasMore && page.length > 0
        pages.push(kept(page))
        total += page.length
        if (page.length > 0) before = page[0].time
        if (until === undefined || before <= until) break
        if (!more.current || total >= MAX_BACKTEST_BARS) break
      }
      older.current.busy = false
      setLoadingMore(false)
      const bars = pages.reverse().flat()
      if (bars.length === 0) return
      latest.current = [...bars, ...latest.current]
      setLoaded({ key, candles: latest.current })
    },
    [ask, kept, key]
  )

  const catchUp = useCallback(
    (): void =>
      setLoaded((cur) =>
        cur.key === key && latest.current.length > 0 && cur.candles !== latest.current
          ? { key, candles: latest.current }
          : cur
      ),
    [key]
  )

  // Live: at the chosen refresh rate, the latest bars are fetched and handed to the chart. Every chart on screen with a
  // rate takes part, through the shared loop of liveHub.ts (one clock, identical series asked once, two requests at a
  // time, the active chart first).
  const [rates, setRates] = useState<Record<string, RefreshRate | null>>({})
  const rate = rates[cellId] === undefined ? 'live' : rates[cellId] // every chart opens with Live on
  const setRate = useCallback(
    (r: RefreshRate | null): void => setRates((cur) => ({ ...cur, [cellId]: r })),
    [cellId]
  )
  // With the series they belong to: after a symbol change with its market closed, the last bars received were still those
  // of the former symbol, and leaving a bar replay put them on the chart (a bar of BTC at the end of AAPL)
  const drawn = `${key}|${extendedHours}`
  const [update, setUpdate] = useState<{ series: string; live: LiveUpdate } | null>(null)
  const [liveError, setLiveError] = useState<string | null>(null)
  const realtime = info?.delayMin === 0
  const seq = useRef(0)
  useEffect(() => {
    if (!ready || !shown || rate === null) return
    let mine = request.current // taken when a request leaves: a reload in between drops its answer
    return subscribeLive({
      providerId,
      symbol,
      timeframe,
      rate,
      priority: active,
      realtime,
      since: () => {
        mine = request.current
        const bars = latest.current
        return bars.length === 0 ? null : bars[Math.max(0, bars.length - 3)].time
      },
      onCandles: (fresh, gap) => {
        if (mine !== request.current) return
        if (gap) return reload() // too many bars were missed: the hole is filled by the cache
        const end = latest.current.slice(-fresh.length - 3)
        // most answers of a quiet market: nothing to draw again
        if (
          fresh.every((c) =>
            isSame(
              c,
              end.find((x) => x.time === c.time)
            )
          )
        )
          return
        latest.current = mergeCandles(latest.current, fresh)
        setUpdate({ series: drawn, live: { seq: ++seq.current, candles: fresh } })
        setWarnings((w) => (w.some((x) => x.code === 'offline') ? [] : w))
      },
      onError: setLiveError
    })
  }, [ready, shown, active, realtime, rate, providerId, symbol, timeframe, drawn, reload])

  return {
    key,
    candles,
    info,
    warnings,
    loading,
    loadingMore,
    error,
    live: {
      rate,
      setRate,
      update: update?.series === drawn ? update.live : null,
      error: rate === null ? null : liveError
    },
    hasMore: useCallback(() => more.current, []),
    loadMore,
    catchUp,
    reload
  }
}
