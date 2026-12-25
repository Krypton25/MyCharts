import { useCallback, useRef, useState } from 'react'
import type { CompareSeriesDef } from './useCompare'
import { useVisibleInterval } from './visibility'
import type { Candle, Timeframe } from '../../../shared/types'

const REFRESH_MS = 60_000 // through the cache, which only asks the source for the newest bars

// The bars of the symbols compared on a chart, on its timeframe. One that cannot be read leaves the others.
export function useCompareBars(
  list: readonly CompareSeriesDef[],
  timeframe: Timeframe
): Record<string, Candle[]> {
  const [bars, setBars] = useState<{ timeframe: Timeframe; byId: Record<string, Candle[]> }>({
    timeframe,
    byId: {}
  })
  const wanted = JSON.stringify(
    list.filter((c) => c.visible).map((c) => [c.id, c.providerId, c.symbol])
  )
  const turn = useRef(0)
  const load = useCallback((): void => {
    const mine = ++turn.current
    for (const [id, providerId, symbol] of JSON.parse(wanted) as [string, string, string][])
      void window.api.getCandles({ providerId, symbol, timeframe }).then((res) => {
        if (mine !== turn.current || !res.ok) return // the next refresh asks again
        setBars((cur) => ({
          timeframe,
          byId: { ...(cur.timeframe === timeframe ? cur.byId : {}), [id]: res.candles }
        }))
      })
  }, [wanted, timeframe])
  useVisibleInterval(load, REFRESH_MS)
  return bars.timeframe === timeframe ? bars.byId : NONE
}
const NONE: Record<string, Candle[]> = {}
