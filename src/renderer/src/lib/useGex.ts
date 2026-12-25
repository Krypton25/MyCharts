import { useEffect, useMemo, useState } from 'react'
import { t } from '../i18n'
import { gexSymbolOf, type GexProfile, type GexStyle } from '../../../shared/gex'
import type { GexDraw } from './GexPrimitive'
import { isShown } from './visibility'
import { useMissingKeys } from './keyFeatures'
import { EDITION } from '../../../shared/edition'
import { sessionAt } from '../../../shared/usMarket'
import { errorText } from '../../../shared/values'
import type { Candle } from '../../../shared/types'

const REFRESH_MS = 10 * 60_000 // the main process keeps the profile 10 min: asking sooner gives the same one

// Close of the chart at the time the index price is from: now while New York is open, else the end of its last session
function closeWith(candles: readonly Candle[], fetchedAt: number): number | undefined {
  const known = candles.filter((c) => c.time <= fetchedAt)
  const open = sessionAt('us', fetchedAt) === 'regular'
  const daily =
    known.length > 1 && known[known.length - 1].time - known[known.length - 2].time >= 86_400
  const at =
    open || daily ? known.at(-1) : known.findLast((c) => sessionAt('us', c.time) === 'regular')
  return (at ?? known.at(-1))?.close
}

export interface GexState {
  supported: boolean // Equities symbol (options are read from Equities)
  draw: GexDraw | null // what the chart paints, null when off or not loaded
  busy: boolean
  error: string | null
  profile: GexProfile | null
}

// Net GEX of the chart's symbol while the GEX button is on. A future takes the options of its index; its strikes are
// then moved by the basis: the price of the future when the index was at the price used, not its price of now (the levels
// would follow the price, which could never reach them).
export function useGex(
  providerId: string,
  symbol: string,
  on: boolean,
  candles: readonly Candle[],
  style: GexStyle
): GexState {
  const supported = EDITION.companySources.includes(providerId)
  const off = useMissingKeys('options') !== null
  const source = gexSymbolOf(symbol)
  const [profile, setProfile] = useState<GexProfile | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setProfile(null)
    setError(null)
    if (!on || !supported || off) return
    let cancelled = false
    const load = (): void => {
      setBusy(true)
      void window.api
        .gexProfile(source)
        .catch((e: unknown) => ({ ok: false as const, error: errorText(e) }))
        .then((res) => {
          if (cancelled) return
          setBusy(false)
          if (res.ok) setProfile(res.profile) // a failed refresh keeps the levels it has
          setError(res.ok ? null : res.error)
        })
    }
    load()
    const id = window.setInterval(() => isShown() && load(), REFRESH_MS) // not while the window is hidden
    return () => {
      cancelled = true
      window.clearInterval(id)
      setBusy(false)
    }
  }, [on, supported, off, source])

  const scale = useMemo(() => {
    if (!profile || source === symbol) return 1
    const close = closeWith(candles, profile.fetchedAt / 1000)
    return close ? close / profile.spot : 1
  }, [profile, source, symbol, candles])
  const draw = useMemo<GexDraw | null>(
    () =>
      on && profile
        ? {
            profile,
            scale,
            style,
            labels: {
              callWall: t('gexCallWall'),
              putWall: t('gexPutWall'),
              flip: t('gexFlip')
            }
          }
        : null,
    [on, profile, scale, style]
  )
  return { supported, draw, busy, error, profile }
}
