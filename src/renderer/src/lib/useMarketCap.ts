import { useEffect, useMemo, useState } from 'react'
import type { Candle } from '../../../shared/types'
import { keepQuote } from '../../../shared/quoteVolume'
import { scaleBar, type Convert } from './useCurrency'

// The choice of a chart, by the id of its cell
export const capModePrefKey = (cell: string): string => (cell ? `capMode:${cell}` : 'capMode')

// "Show market cap instead of price", for stocks and for coins alike (TradingView's CRYPTOCAP:BTC style).
// The cap of a day is the price of that day times the shares (or coins) in circulation TODAY: the quote gives the
// current capitalisation and the last price, their ratio is the supply, and every bar is multiplied by it. Free
// sources publish no history of the share count, so after a big buyback, an issue or a split the old levels are
// approximate — the same limit as the CRYPTOCAP series built in main/crypto/cryptocap.ts.
export function useMarketCap(
  candles: Candle[],
  providerId: string,
  symbol: string,
  enabled: boolean
): {
  candles: Candle[]
  error: string | null
  convert: Convert | null // for the bars that come Live
} {
  const [factor, setFactor] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setFactor(null)
    setError(null)
    if (!enabled || symbol === '') return
    let cancelled = false
    void window.api
      .getQuotes({ items: [{ providerId, symbol }], wantExtras: true, maxAgeSec: 300 })
      .then((res) => {
        if (cancelled) return
        const q = res.ok ? res.quotes[0] : undefined
        if (q && q.ok && typeof q.marketCap === 'number' && q.marketCap > 0 && q.last > 0)
          setFactor(q.marketCap / q.last)
        else setError('none')
      })
    return () => {
      cancelled = true
    }
  }, [enabled, providerId, symbol])

  const convert = useMemo(
    (): Convert | null => (factor === null ? null : (c) => scaleBar(keepQuote(c), factor)),
    [factor]
  )
  const out = useMemo(() => (convert ? candles.map(convert) : candles), [candles, convert])
  return { candles: out, error, convert }
}
