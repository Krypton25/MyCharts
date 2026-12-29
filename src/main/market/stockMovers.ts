import type { MoverRow, MoversRequest } from '../../shared/screener'
import { iexCompanies, lastSessions } from '../providers/iex'
import { hasKeys } from '../providers/keys'
import { ecb } from '../providers/ecb'
import { alpacaMovers } from './alpacaMarket'
import { sharesOf } from './shares'

// Rankings of the US stocks. With the user's own Alpaca key: the day under way. Without a key: every stock of the last
// session, from the trades made on IEX, with the market values worked out from the SEC reports.

const SESSIONS = 22 // a month: the average volume
const MIN_TRADED_USD = 50_000 // a day on IEX; under it a single trade moves the price
const TTL_MS = 10 * 60_000
// A fifth letter on the Nasdaq: warrants, rights and units, not shares
const NOT_A_SHARE = /^[A-Z]{4}[WRU]$/
// The rankings leave the tiny companies to the screener: their jumps would fill every list
const ranked = ({ last, volume, marketCap }: MoverRow): boolean =>
  last !== null && last >= 1 && (marketCap ?? Infinity) >= 300e6 && last * (volume ?? 0) >= 250_000
interface Session {
  day?: number // of the bars (s, midnight UTC)
  rows: MoverRow[]
}
let kept: { at: number; session: Promise<Session> } | null = null

async function everyStock(): Promise<Session> {
  const [sessions, companies] = await Promise.all([lastSessions(SESSIONS), iexCompanies()])
  const shares = await sharesOf(companies.map((c) => c.symbol)).catch(
    () => new Map<string, number>()
  )
  let day: number | undefined
  const rows = companies.flatMap(({ symbol, name, exchange }): MoverRow[] => {
    const bars = sessions.flatMap((bar) => bar(symbol) ?? [])
    const last = sessions.at(-1)?.(symbol)
    const before = bars.at(-2)
    if (NOT_A_SHARE.test(symbol) || !last || !before || last.close * last.volume < MIN_TRADED_USD)
      return []
    day = last.time
    const month = bars.slice(0, -1)
    const average = month.reduce((sum, b) => sum + b.volume, 0) / month.length
    const held = shares.get(symbol)
    return [
      {
        providerId: 'iex',
        symbol,
        name,
        exchange,
        currency: 'USD',
        last: last.close,
        change: last.close - before.close,
        changePct: (last.close / before.close - 1) * 100,
        volume: last.volume,
        volumePct30: month.length >= 5 && average > 0 ? (last.volume / average) * 100 : null,
        avgVolume: average,
        marketCap: held === undefined ? null : held * last.close
      }
    ]
  })
  return { day, rows }
}
function lastSession(): Promise<Session> {
  if (!kept || Date.now() - kept.at > TTL_MS) {
    const session = everyStock()
    kept = { at: Date.now(), session }
    session.catch(() => (kept = null))
  }
  return kept.session
}

// Main currencies against the dollar and the euro, from the reference rates of the ECB (one a day)
const PAIRS =
  'EURUSD GBPUSD AUDUSD NZDUSD USDJPY USDCHF USDCAD USDSEK USDNOK USDMXN USDBRL USDCNY USDINR USDKRW USDZAR USDTRY USDPLN USDSGD USDHKD EURGBP EURJPY EURCHF EURCAD EURSEK EURNOK EURAUD'.split(
    ' '
  )
async function currencies(): Promise<Session> {
  let day: number | undefined
  const rows = await Promise.all(
    PAIRS.map(async (symbol): Promise<MoverRow[]> => {
      const { candles, info } = await ecb.getCandles(symbol, '1d', { maxCandles: 2 })
      const [before, last] = candles
      if (!last) return []
      day = last.time
      return [
        {
          providerId: 'ecb',
          symbol,
          name: info?.name,
          exchange: 'ECB',
          last: last.close,
          change: last.close - before.close,
          changePct: (last.close / before.close - 1) * 100,
          volume: null,
          volumePct30: null
        }
      ]
    })
  )
  return { day, rows: rows.flat() }
}

const withKey = (): boolean => hasKeys('alpaca', ['keyId', 'secret'])

export async function stockMovers(req: MoversRequest): Promise<Session & { note?: string }> {
  if (req.assetClass === 'forex')
    return { ...(await currencies()), note: req.list === 'actives' ? 'noVolume' : 'ecbRates' }
  if (req.assetClass !== 'stocks') throw new Error('No source of this app ranks this market')
  // the lists of Alpaca are short and already ranked: the change of volume needs every stock
  if (withKey() && req.list !== 'volumeChange') return { rows: await alpacaMovers(req.list) }
  const { day, rows } = await lastSession()
  return { day, rows: rows.filter(ranked), note: 'lastSession' }
}

export const usStockUniverse = async (): Promise<MoverRow[]> => (await lastSession()).rows
export const wideStockUniverse = async (): Promise<MoverRow[]> => []
