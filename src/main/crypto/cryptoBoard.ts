import { median } from '../../shared/stats'
import { OTHER_PERPS, otherPerps } from './otherPerps'
import { liqDaily } from './liquidations'
import { getJson } from '../providers/util'
import { servedOld } from '../oldCopy'
import type { LeverageBoard, LeverageRow } from '../../shared/cryptoBoard'
import { asNumber, asRecord, errorText } from '../../shared/values'

// Crypto tab of the Market overview (the narratives: cryptoMarket.ts).
// Leverage: Binance USDⓈ-M futures (premiumIndex: funding of every perpetual in one call; openInterestHist: daily
// open interest of the last 8 days, 3 calls) and the other perpetuals (otherPerps.ts). Kept 5 minutes. BTC liquidations come from the Coinalyze daily series of the ₿ panel (key needed).

const LEV_TTL_MS = 290_000 // a little less than the refresh of the tile (5 min)
const MAJORS = ['BTC', 'ETH', 'SOL']
const ALTS = 30 // the other perpetuals with the most open interest in otherPerps.ts, for the ALTS row

const medianOf = (xs: number[]): number | null => (xs.length > 0 ? median(xs) : null)
const mean = (xs: (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => x !== null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

// Funding per symbol (BTCUSDT...), annualised %
async function binanceFunding(): Promise<Map<string, number>> {
  const list = await getJson('https://fapi.binance.com/fapi/v1/premiumIndex')
  const out = new Map<string, number>()
  for (const x of (Array.isArray(list) ? list : []).map(asRecord)) {
    const r = asNumber(x.lastFundingRate)
    // Binance funds every 8 h on most perpetuals (a few every 4 h: read as 8 h here)
    if (typeof x.symbol === 'string' && r !== null) out.set(x.symbol, r * 3 * 365 * 100)
  }
  return out
}

// Binance open interest in USD: today's and 7 days ago (daily snapshots)
async function binanceOi(symbol: string): Promise<{ now: number; change7d: number | null }> {
  const list = await getJson(
    `https://fapi.binance.com/futures/data/openInterestHist?symbol=${symbol}&period=1d&limit=8`
  )
  const pts = (Array.isArray(list) ? list : [])
    .map(asRecord)
    .map((x) => asNumber(x.sumOpenInterestValue))
    .filter((v): v is number => v !== null)
  if (pts.length === 0) throw new Error(`no open interest for ${symbol}`)
  const now = pts[pts.length - 1]
  return { now, change7d: pts.length >= 8 ? (now / pts[0] - 1) * 100 : null }
}

async function computeLeverage(): Promise<LeverageBoard> {
  const errors: string[] = []
  const settle = async <T>(what: string, run: () => Promise<T>): Promise<T | null> => {
    try {
      return await run()
    } catch (e) {
      errors.push(`${what}: ${errorText(e).slice(0, 140)}`)
      return null
    }
  }
  const [bin, others, liq, ...ois] = await Promise.all([
    settle('Binance funding', binanceFunding),
    settle(OTHER_PERPS, otherPerps),
    settle('Coinalyze', () => liqDaily()),
    ...MAJORS.map((s) => settle(`Binance OI ${s}`, () => binanceOi(`${s}USDT`)))
  ])
  if (!bin && !others) throw new Error(errors.join(' · '))
  const rows: LeverageRow[] = MAJORS.map((s, i) => {
    const pair = `${s}USDT`
    const b = others?.get(pair)
    const oi = ois[i]
    const parts = [oi?.now ?? null, b?.oiUsd ?? null].filter((v): v is number => v !== null)
    return {
      symbol: s,
      fundingApr: mean([bin?.get(pair) ?? null, b?.fundingApr ?? null]),
      oiUsd: parts.length ? parts.reduce((a, c) => a + c, 0) : null,
      oiChange7d: oi?.change7d ?? null
    }
  })
  if (others) {
    const alts = [...others.entries()]
      .filter(([sym]) => !MAJORS.includes(sym.replace(/USDT$/, '')) && !sym.startsWith('USDC'))
      .sort((a, b) => (b[1].oiUsd ?? 0) - (a[1].oiUsd ?? 0))
      .slice(0, ALTS)
    rows.push({
      symbol: 'ALTS',
      fundingApr: medianOf(
        alts
          .map(([sym, x]) => mean([bin?.get(sym) ?? null, x.fundingApr]))
          .filter((v): v is number => v !== null)
      ),
      oiUsd: alts.reduce((s, [, x]) => s + (x.oiUsd ?? 0), 0) || null,
      oiChange7d: null
    })
  }
  const lastDay = liq?.ok ? liq.days[liq.days.length - 1] : undefined
  return {
    at: Date.now(),
    rows,
    liq24h: lastDay ? { long: lastDay.long, short: lastDay.short, date: lastDay.date } : null,
    errors
  }
}

let levCache: LeverageBoard | null = null
let levInflight: Promise<LeverageBoard> | null = null

export async function leverageBoard(): Promise<LeverageBoard> {
  const board = await readLeverage()
  if (Date.now() - board.at >= LEV_TTL_MS) servedOld(board.at)
  return board
}
async function readLeverage(): Promise<LeverageBoard> {
  if (levCache && Date.now() - levCache.at < LEV_TTL_MS) return levCache
  if (levInflight) return levInflight
  levInflight = computeLeverage()
    .then((v) => (levCache = v))
    .catch((e) => {
      if (levCache) return levCache
      throw e
    })
    .finally(() => {
      levInflight = null
    })
  return levInflight
}
