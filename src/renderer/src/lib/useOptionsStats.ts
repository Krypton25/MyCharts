import { useEffect, useState } from 'react'
import type { OptionChain } from '../../../shared/marketExtras'
import { GEX_DAYS, GEX_MAX_CHAINS, type GexProfile } from '../../../shared/gex'
import { secondsToExpiry } from '../../../shared/optionStats'

export interface OptionsStats {
  chains: OptionChain[] // expiries within two months, nearest first
  gex: GexProfile | null
  busy: boolean
}

// Chains of the next two months and the GEX profile of a symbol, for the summary tiles and the Volatility view.
// `expirations` comes from the chain already shown by the panel (its first answer lists them all).
export function useOptionsStats(symbol: string, expirations: number[] | undefined): OptionsStats {
  const [chains, setChains] = useState<OptionChain[]>([])
  const [gex, setGex] = useState<GexProfile | null>(null)
  const [busy, setBusy] = useState(false)
  const key = (expirations ?? []).join(',')

  useEffect(() => {
    setChains([])
    setGex(null)
    const list = key === '' ? [] : key.split(',').map(Number)
    if (!symbol || list.length === 0) return
    let cancelled = false
    const now = Date.now() / 1000
    // the expiries of the GEX: the main process has them in its cache. One that closed today is
    // still listed by Equities until midnight: left out (less than an hour left)
    const wanted = list
      .filter((e) => secondsToExpiry(e, now) > 3600 && e - now < GEX_DAYS * 86400)
      .slice(0, GEX_MAX_CHAINS)
    setBusy(true)
    void (async () => {
      const res = await window.api.gexProfile(symbol)
      if (cancelled) return
      setGex(res.ok ? res.profile : null)
      // one request per expiry, one after the other (already cached by the GEX just above)
      const got: OptionChain[] = []
      for (const e of wanted) {
        const r = await window.api.optionChain(symbol, e)
        if (cancelled) return
        if (r.ok) got.push(r.chain)
      }
      setChains(got)
    })()
      .catch((e: unknown) => console.error('Options figures not loaded:', e))
      .finally(() => !cancelled && setBusy(false))
    return () => {
      cancelled = true
      setBusy(false)
    }
  }, [symbol, key])

  return { chains, gex, busy }
}
