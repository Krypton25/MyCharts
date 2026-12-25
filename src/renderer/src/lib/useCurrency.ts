import { useEffect, useMemo, useState } from 'react'
import { ECB_CURRENCIES } from '../../../shared/ecb'
import { EDITION } from '../../../shared/edition'
import type { Candle } from '../../../shared/types'
import { indexAtOrBefore } from '../../../shared/barAxis'

// Showing a chart in another currency, the way TradingView does it: every bar is converted with the rate of
// that day, not with today's rate, so the shape of the old candles stays true. Everything goes through the US
// dollar: one daily series per side (none when a side is already the dollar).
//
// Equities serves both for free: "CADUSD=X" for a currency, "BTC-USD" for a coin.

export interface CurrencyDef {
  code: string
  name: string
  crypto?: boolean
}

const ALL_CURRENCIES: CurrencyDef[] = [
  { code: 'USD', name: 'US dollar' },
  { code: 'EUR', name: 'Euro' },
  { code: 'CAD', name: 'Canadian dollar' },
  { code: 'AUD', name: 'Australian dollar' },
  { code: 'JPY', name: 'Japanese yen' },
  { code: 'GBP', name: 'Pound sterling' },
  { code: 'CHF', name: 'Swiss franc' },
  { code: 'CNY', name: 'Chinese yuan' },
  { code: 'HKD', name: 'Hong Kong dollar' },
  { code: 'NZD', name: 'New Zealand dollar' },
  { code: 'SEK', name: 'Swedish krona' },
  { code: 'NOK', name: 'Norwegian krone' },
  { code: 'DKK', name: 'Danish krone' },
  { code: 'PLN', name: 'Polish zloty' },
  { code: 'CZK', name: 'Czech koruna' },
  { code: 'HUF', name: 'Hungarian forint' },
  { code: 'RON', name: 'Romanian leu' },
  { code: 'TRY', name: 'Turkish lira' },
  { code: 'RUB', name: 'Russian ruble' },
  { code: 'INR', name: 'Indian rupee' },
  { code: 'SGD', name: 'Singapore dollar' },
  { code: 'KRW', name: 'South Korean won' },
  { code: 'TWD', name: 'Taiwan dollar' },
  { code: 'THB', name: 'Thai baht' },
  { code: 'IDR', name: 'Indonesian rupiah' },
  { code: 'MYR', name: 'Malaysian ringgit' },
  { code: 'PHP', name: 'Philippine peso' },
  { code: 'VND', name: 'Vietnamese dong' },
  { code: 'ILS', name: 'Israeli shekel' },
  { code: 'AED', name: 'UAE dirham' },
  { code: 'SAR', name: 'Saudi riyal' },
  { code: 'QAR', name: 'Qatari riyal' },
  { code: 'ZAR', name: 'South African rand' },
  { code: 'EGP', name: 'Egyptian pound' },
  { code: 'NGN', name: 'Nigerian naira' },
  { code: 'BRL', name: 'Brazilian real' },
  { code: 'MXN', name: 'Mexican peso' },
  { code: 'ARS', name: 'Argentine peso' },
  { code: 'CLP', name: 'Chilean peso' },
  { code: 'COP', name: 'Colombian peso' },
  { code: 'PEN', name: 'Peruvian sol' },
  { code: 'UAH', name: 'Ukrainian hryvnia' },
  { code: 'BTC', name: 'Bitcoin', crypto: true },
  { code: 'ETH', name: 'Ether', crypto: true },
  { code: 'SOL', name: 'Solana', crypto: true }
]

export const CURRENCIES = ALL_CURRENCIES.filter(
  (c) => EDITION.currencyRates !== 'ecb' || c.crypto || c.code in ECB_CURRENCIES
)

export const DEFAULT_FAVORITE_CURRENCIES = ['USD', 'EUR', 'CAD', 'AUD', 'JPY']

const byCode = new Map(CURRENCIES.map((c) => [c.code, c]))

// Stock exchanges that quote in hundredths: London in pence, Johannesburg in cents, Tel Aviv in agorot
const MINOR: Record<string, { code: string; name: string }> = {
  GBp: { code: 'GBP', name: 'Pence sterling' },
  GBX: { code: 'GBP', name: 'Pence sterling' },
  ZAc: { code: 'ZAR', name: 'South African cents' },
  ILA: { code: 'ILS', name: 'Israeli agorot' }
}
export const currencyOf = (code: string): { code: string; unit: number } =>
  MINOR[code] ? { code: MINOR[code].code, unit: 0.01 } : { code, unit: 1 }

export const currencyName = (code: string): string =>
  byCode.get(code)?.name ?? MINOR[code]?.name ?? code

// The currency a symbol is quoted in, when the source did not say: crypto pairs end with their quote asset
export function guessCurrency(symbol: string, fromSource?: string): string {
  if (fromSource && MINOR[fromSource]) return fromSource
  if (fromSource && fromSource.length >= 3) return fromSource.toUpperCase()
  const s = symbol.toUpperCase()
  if (s.endsWith('USDT') || s.endsWith('USDC') || s.endsWith('BUSD')) return 'USD'
  const quoted = CURRENCIES.find((c) => s.length > c.code.length && s.endsWith(c.code))
  if (quoted) return quoted.code
  return 'USD'
}

// Daily series giving how many dollars one unit of `code` is worth
const usdSeries = (code: string): { providerId: string; symbol: string } | null => {
  if (code === 'USD') return null
  const crypto = byCode.get(code)?.crypto === true
  if (EDITION.currencyRates === 'ecb')
    return crypto
      ? { providerId: 'binance', symbol: `${code}USDT` }
      : { providerId: 'ecb', symbol: `${code}USD` }
  return { providerId: 'equities', symbol: crypto ? `${code}-USD` : `${code}USD=X` }
}

type Rates = { time: number; rate: number }[]

// Last known rate at or before a time (the series is daily, the chart can be any timeframe); before it starts, its
// oldest one
const rateAt = (rates: Rates, time: number): number =>
  rates.length === 0 ? 1 : rates[Math.max(0, indexAtOrBefore(rates, time))].rate

async function loadRates(code: string): Promise<Rates | null> {
  const series = usdSeries(code)
  if (series === null) return [] // the dollar needs no series
  const res = await window.api.getCandles({ ...series, timeframe: '1d' })
  if (!res.ok || res.candles.length === 0) return null
  return res.candles.map((c) => ({ time: c.time, rate: c.close })).filter((r) => r.rate > 0)
}

export type Convert = (c: Candle) => Candle
// Every price of a bar multiplied: another currency, a market cap
export const scaleBar = (c: Candle, k: number): Candle => ({
  ...c,
  open: c.open * k,
  high: c.high * k,
  low: c.low * k,
  close: c.close * k
})

export interface CurrencyState {
  candles: Candle[] // converted, or the originals when there is nothing to do
  convert: Convert | null // for the bars that come Live (null: nothing to do)
  busy: boolean
  failed: string | null // the currency whose rate was not found: the bars are the originals
}

// Converts the bars into `target`. `base` is the currency the source quotes the symbol in.
export function useCurrency(candles: Candle[], base: string, target: string | null): CurrencyState {
  const [rates, setRates] = useState<{ key: string; from: Rates; to: Rates } | null>(null)
  const [failure, setFailure] = useState<{ key: string; code: string } | null>(null)
  const key = target === null || target === base ? '' : `${base}>${target}`
  useEffect(() => {
    if (key === '' || target === null) return
    let cancelled = false // another choice was made meanwhile
    const from = currencyOf(base).code
    setFailure(null)
    void Promise.all([loadRates(from), loadRates(target)]).then(([a, b]) => {
      if (cancelled) return
      if (a && b) setRates({ key, from: a, to: b })
      else setFailure({ key, code: a ? target : from })
    })
    return () => {
      cancelled = true
    }
  }, [key, base, target])

  const convert = useMemo((): Convert | null => {
    if (key === '' || rates?.key !== key) return null
    const { unit } = currencyOf(base)
    return (c) => {
      const k = (unit * rateAt(rates.from, c.time)) / rateAt(rates.to, c.time)
      return {
        ...scaleBar(c, k),
        ...(c.quoteVolume === undefined ? {} : { quoteVolume: c.quoteVolume * k })
      }
    }
  }, [key, rates, base])
  const converted = useMemo(() => (convert ? candles.map(convert) : candles), [candles, convert])
  const failed = failure !== null && failure.key === key ? failure.code : null
  return { candles: converted, convert, busy: key !== '' && !convert && !failed, failed }
}
