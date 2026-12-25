import { useEffect, useState } from 'react'
import {
  dayInfo,
  sessionAt,
  type Market,
  type UsDayInfo,
  type UsSession
} from '../../../shared/usMarket'

export interface MarketClock {
  session: UsSession
  day: UsDayInfo | null
}
export type MarketClocks = Record<Market, MarketClock>

const MARKETS: Market[] = ['us', 'tsx']
const read = (): MarketClocks => {
  const now = Date.now() / 1000
  return Object.fromEntries(
    MARKETS.map((m) => [m, { session: sessionAt(m, now), day: dayInfo(m, now) }])
  ) as MarketClocks
}
const same = (a: MarketClocks, b: MarketClocks): boolean =>
  MARKETS.every((m) => a[m].session === b[m].session && a[m].day?.name === b[m].day?.name)

// The US and Toronto market clocks, read again every 30 seconds (watchlist dots, holiday marks)
export function useMarketClocks(): MarketClocks {
  const [state, setState] = useState(read)
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = read()
      setState((cur) => (same(cur, next) ? cur : next))
    }, 30_000)
    return () => window.clearInterval(id)
  }, [])
  return state
}
