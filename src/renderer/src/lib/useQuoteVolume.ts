import { useEffect, useMemo, useState } from 'react'
import type { Candle, Timeframe } from '../../../shared/types'

// Bars cached before the app kept the quote volume have none: when an indicator shows it (`enabled`), the source is
// asked once for the bars of the chart again (CandlesRequest.quoteVolume) and the missing figures are filled in.
// A source that does not send it changes nothing.
export function useQuoteVolume(
  candles: Candle[],
  providerId: string,
  symbol: string,
  timeframe: Timeframe,
  enabled: boolean
): Candle[] {
  const [found, setFound] = useState<{ key: string; byTime: Map<number, number> } | null>(null)
  const key = `${providerId}|${symbol}|${timeframe}`
  const ask = enabled && candles.some((c) => c.quoteVolume === undefined && c.volume > 0)

  useEffect(() => {
    if (!ask) return
    let cancelled = false
    void window.api.getCandles({ providerId, symbol, timeframe, quoteVolume: true }).then((res) => {
      if (cancelled || !res.ok) return
      const byTime = new Map(
        res.candles.flatMap((c) =>
          c.quoteVolume === undefined ? [] : [[c.time, c.quoteVolume] as const]
        )
      )
      if (byTime.size > 0) setFound({ key, byTime })
    })
    return () => {
      cancelled = true
    }
  }, [ask, key, providerId, symbol, timeframe])

  return useMemo(() => {
    if (!enabled || found === null || found.key !== key) return candles
    return candles.map((c) => {
      const q = c.quoteVolume === undefined ? found.byTime.get(c.time) : undefined
      return q === undefined ? c : { ...c, quoteVolume: q }
    })
  }, [candles, enabled, found, key])
}
