import { isOnline } from '../netGate'
import { getLiveCandles } from '../market/live'
import { showNotification } from '../notify'
import { livePriceVia } from '../../shared/livePrice'
import { barSeen, type BarSeen } from '../../shared/priceMoves'
import { minSeconds } from '../../shared/refresh'
import { smallPrice } from '../../shared/smallPrice'
import { marketOf, sessionAt } from '../../shared/usMarket'
import {
  applyPrices,
  lastTradeAt,
  priceKey,
  sanitizePaper,
  summarize,
  type LivePrices,
  type PaperTrade
} from '../../shared/paper'

// Pending paper orders (limit, stop) and leveraged positions of the active profile, watched in the main process like
// the alerts: orders fill while the window is hidden, minimised or closed to the tray, panel open or not, and an
// account that falls to zero is liquidated, wicks included. Nothing is asked while no order waits and no perpetual is open. The window
// shows the result through the 'paper' preference (broadcast to every window on write).
const TICK_MS = 5_000
const POSITION_SEC = 30 // a position without a waiting order
const CLOSED_SEC = 60 // the market is closed

interface PrefStore {
  getPref: (key: string) => unknown
  setPref: (key: string, value: unknown) => void
}
interface Watched {
  nextAt: number
  checkedAt?: number
  seen?: BarSeen // the last bar of the last check
  last?: number
}
const watched = new Map<string, Watched>() // by price key
let running = false

const fmt = (v: number): string =>
  smallPrice(v) ?? v.toLocaleString('en-US', { maximumFractionDigits: 8 })
const textOf = (t: PaperTrade): string =>
  `${t.side.toUpperCase()} ${fmt(t.qty)} ${t.symbol} at ${fmt(t.price)} (${t.src})`

// Seconds between two requests for a symbol: the pace its source allows, slower when nothing can happen
function paceSec(providerId: string, symbol: string, hasOrder: boolean, now: number): number {
  const market = marketOf(providerId, symbol)
  const closed = market !== null && sessionAt(market, now / 1000) !== 'regular'
  return Math.max(minSeconds(providerId), hasOrder ? 0 : POSITION_SEC, closed ? CLOSED_SEC : 0)
}

async function tick(store: PrefStore): Promise<void> {
  if (running || !isOnline()) return
  running = true
  try {
    const before = sanitizePaper(store.getPref('paper'))
    interface Wanted {
      providerId: string
      symbol: string
      since?: number // the bars wanted: from there on
      hasOrder?: boolean
    }
    const wanted = new Map<string, Wanted>()
    const want = (w: Wanted): void => {
      const k = priceKey(w.providerId, w.symbol)
      const known = wanted.get(k)
      wanted.set(k, {
        ...w,
        since: Math.min(w.since ?? Infinity, known?.since ?? Infinity),
        hasOrder: w.hasOrder || known?.hasOrder
      })
    }
    for (const p of before.portfolios) {
      const { positions } = p.trades.length > 0 ? summarize(p, {}) : { positions: [] }
      // the margin check and the liquidation need the price of every position of the portfolio
      const perp = positions.some((q) => q.kind === 'perp')
      const since = perp ? lastTradeAt(p) : undefined
      if (p.orders.length > 0 || perp)
        for (const { providerId, symbol } of positions) want({ providerId, symbol, since })
      for (const { providerId, symbol, createdAt } of p.orders)
        want({ providerId, symbol, since: createdAt, hasOrder: true })
    }
    for (const k of [...watched.keys()]) if (!wanted.has(k)) watched.delete(k)

    const now = Date.now()
    const fresh: LivePrices = {}
    await Promise.all(
      [...wanted].map(async ([k, { providerId, symbol, since, hasOrder }]) => {
        const w = watched.get(k) ?? { nextAt: 0 }
        watched.set(k, w)
        if (w.nextAt > now) return
        w.nextAt = now + paceSec(providerId, symbol, hasOrder === true, now) * 1000 - 500
        const from = Math.min(now, Math.max(since ?? 0, w.checkedAt ?? 0))
        const r = await livePriceVia(getLiveCandles, providerId, symbol, from)
        if (!r) return
        fresh[k] = { last: r.last, bars: r.bars, seen: w.seen, checkedAt: w.checkedAt }
        w.last = r.last
        w.checkedAt = now
        w.seen = barSeen(r.bars[r.bars.length - 1])
      })
    )
    if (Object.keys(fresh).length === 0) return
    // applied to the state as it is now: the window may have changed it while the prices were asked
    const current = sanitizePaper(store.getPref('paper'))
    const last = Object.fromEntries(
      [...watched].flatMap(([k, w]) => (w.last === undefined ? [] : [[k, w.last]]))
    )
    const { state, filled, rejected, liquidated } = applyPrices(current, fresh, last)
    if (state === current) return
    store.setPref('paper', state)
    for (const t of filled) showNotification('Paper order filled', textOf(t))
    for (const r of rejected) showNotification('Paper order refused', r)
    if (liquidated.length > 0)
      showNotification(
        'Paper positions liquidated',
        liquidated.map(textOf).join('\n').slice(0, 250)
      )
  } catch (e) {
    console.error('[paper] tick failed:', e)
  } finally {
    running = false
  }
}

export function startPaperEngine(store: PrefStore): void {
  setInterval(() => void tick(store), TICK_MS)
}
