import { CALC_PROVIDER, collectSymbols, parseExpr } from './expr'

// Exchange time zones: which clock a symbol follows, and the UTC offset of a zone at a given time.

// Tickers of the exchanges outside the US, by suffix
const SUFFIX_ZONES: Record<string, string> = {
  TO: 'America/Toronto',
  V: 'America/Toronto',
  NE: 'America/Toronto',
  CN: 'America/Toronto',
  L: 'Europe/London',
  IR: 'Europe/Dublin',
  PA: 'Europe/Paris',
  DE: 'Europe/Berlin',
  F: 'Europe/Berlin',
  AS: 'Europe/Amsterdam',
  BR: 'Europe/Brussels',
  LS: 'Europe/Lisbon',
  MI: 'Europe/Rome',
  MC: 'Europe/Madrid',
  SW: 'Europe/Zurich',
  VI: 'Europe/Vienna',
  ST: 'Europe/Stockholm',
  CO: 'Europe/Copenhagen',
  OL: 'Europe/Oslo',
  HE: 'Europe/Helsinki',
  WA: 'Europe/Warsaw',
  TA: 'Asia/Jerusalem',
  JO: 'Africa/Johannesburg',
  T: 'Asia/Tokyo',
  HK: 'Asia/Hong_Kong',
  SS: 'Asia/Shanghai',
  SZ: 'Asia/Shanghai',
  TW: 'Asia/Taipei',
  KS: 'Asia/Seoul',
  KQ: 'Asia/Seoul',
  SI: 'Asia/Singapore',
  NS: 'Asia/Kolkata',
  BO: 'Asia/Kolkata',
  AX: 'Australia/Sydney',
  NZ: 'Pacific/Auckland',
  SA: 'America/Sao_Paulo',
  MX: 'America/Mexico_City'
}
const INDEX_ZONES: Record<string, string> = {
  '^GSPTSE': 'America/Toronto',
  '^FTSE': 'Europe/London',
  '^FCHI': 'Europe/Paris',
  '^GDAXI': 'Europe/Berlin',
  '^STOXX50E': 'Europe/Berlin',
  '^STOXX': 'Europe/Berlin',
  '^AEX': 'Europe/Amsterdam',
  '^IBEX': 'Europe/Madrid',
  '^SSMI': 'Europe/Zurich',
  '^N225': 'Asia/Tokyo',
  '^HSI': 'Asia/Hong_Kong',
  '^KS11': 'Asia/Seoul',
  '^TWII': 'Asia/Taipei',
  '^BSESN': 'Asia/Kolkata',
  '^NSEI': 'Asia/Kolkata',
  '^AXJO': 'Australia/Sydney',
  '^BVSP': 'America/Sao_Paulo'
}
const NEW_YORK = 'America/New_York'

function equitiesZone(symbol: string): string {
  const s = symbol.toUpperCase()
  if (INDEX_ZONES[s]) return INDEX_ZONES[s]
  if (s.endsWith('=X')) return 'Europe/London' // currencies: the source's own day
  if (/-(USD[TC]?|EUR|GBP|CAD|JPY|AUD|BTC|ETH)$/.test(s)) return 'UTC' // coins
  const suffix = /\.([A-Z]{1,3})$/.exec(s)?.[1]
  return (suffix && SUFFIX_ZONES[suffix]) || NEW_YORK
}

// The zone that cuts the days and hours of a symbol: its exchange's, UTC for the crypto exchanges and the computed series
export function exchangeZone(providerId: string, symbol: string): string {
  if (providerId === 'equities') return equitiesZone(symbol)
  if (providerId === 'alpaca' || providerId === 'iex') return NEW_YORK
  if (providerId === 'twelvedata') return symbol.includes('/') ? 'UTC' : NEW_YORK
  if (providerId === CALC_PROVIDER) {
    try {
      const zones = new Set(
        collectSymbols(parseExpr(symbol)).map((l) => exchangeZone(l.providerId, l.symbol))
      )
      return zones.size === 1 ? [...zones][0] : 'UTC'
    } catch {
      return 'UTC'
    }
  }
  return 'UTC'
}

// Where the daily candle of a symbol starts: midnight on the clock of `zone`, or `lead` seconds before it when the
// session opens the evening before (its candle carries the date of the next day)
interface DayRule {
  zone: string
  lead: number
  weekdays?: boolean // open around the clock from Sunday evening, which is the start of Monday's candle
}
function dayRule(providerId: string, symbol: string): DayRule {
  if (providerId === CALC_PROVIDER) {
    try {
      const rules = collectSymbols(parseExpr(symbol)).map((l) => dayRule(l.providerId, l.symbol))
      const [first] = rules
      if (first && rules.every((r) => r.zone === first.zone && r.lead === first.lead)) return first
    } catch {
      /* not a formula that can be read: UTC */
    }
    return { zone: 'UTC', lead: 0 }
  }
  // Measured against the source's own daily bars, in summer and in winter
  const zone = exchangeZone(providerId, symbol)
  if (providerId !== 'equities') return { zone, lead: 0 }
  if (/=F$/i.test(symbol)) return { zone: NEW_YORK, lead: 6 * 3600, weekdays: true } // futures: 18:00
  if (/\.NYB$/i.test(symbol)) return { zone: NEW_YORK, lead: 5 * 3600, weekdays: true } // dollar index: 19:00
  return { zone, lead: 0, weekdays: /=X$/i.test(symbol) }
}

// Number of the daily candle a time (seconds) belongs to: it changes where the daily candle of this market starts
export function tradingDayOf(providerId: string, symbol: string): (timeSec: number) => number {
  const { zone, lead, weekdays } = dayRule(providerId, symbol)
  const offset = zoneOffset(zone, 0)
  return (t) => {
    const day = Math.floor((t + offset(t) + lead) / 86_400)
    return weekdays && (day + 4) % 7 === 0 ? day + 1 : day // day 0 is a Thursday
  }
}

// UTC offset (seconds) of an IANA zone at a given time, daylight saving included; `fallback` if the zone is unknown
export function zoneOffset(
  zone: string | undefined,
  fallback: number
): (timeSec: number) => number {
  if (!zone) return () => fallback
  let fmt: Intl.DateTimeFormat
  try {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric'
    })
  } catch {
    return () => fallback
  }
  const byHour = new Map<number, number>()
  return (timeSec) => {
    const hour = Math.floor(timeSec / 3600)
    const hit = byHour.get(hour)
    if (hit !== undefined) return hit
    const p = Object.fromEntries(
      fmt.formatToParts(new Date(hour * 3600_000)).map((x) => [x.type, Number(x.value)])
    )
    const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / 1000 - hour * 3600
    byHour.set(hour, offset)
    return offset
  }
}
