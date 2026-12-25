import { getJson } from '../providers/util'
import { asArray, asNumber, asRecord } from '../../shared/values'

// Leverage tile: open interest of the other perpetuals of Binance futures, the most traded of the day. Their funding,
// and bitcoin, ether and solana, are read by cryptoBoard.ts.
export const OTHER_PERPS = 'Binance futures'

const FAPI = 'https://fapi.binance.com'
const COUNT = 20
const OWN_ROW = new Set(['BTCUSDT', 'ETHUSDT', 'SOLUSDT'])

export async function otherPerps(): Promise<
  Map<string, { fundingApr: number | null; oiUsd: number | null }>
> {
  const [tickers, info] = await Promise.all([
    getJson(`${FAPI}/fapi/v1/ticker/24hr`),
    getJson(`${FAPI}/fapi/v1/exchangeInfo`)
  ])
  // contracts on shares and metals trade there too: coins only
  const coins = new Set(
    asArray(asRecord(info).symbols)
      .map(asRecord)
      .filter((s) => s.underlyingType === 'COIN' && s.contractType === 'PERPETUAL')
      .map((s) => String(s.symbol))
  )
  const top = asArray(tickers)
    .map(asRecord)
    .map((x) => ({ symbol: String(x.symbol), volume: asNumber(x.quoteVolume) ?? 0 }))
    .filter((x) => x.symbol.endsWith('USDT') && coins.has(x.symbol) && !OWN_ROW.has(x.symbol))
    .sort((a, b) => b.volume - a.volume)
    .slice(0, COUNT)
  const rows = await Promise.all(
    top.map(async ({ symbol }) => {
      const last = await getJson(
        `${FAPI}/futures/data/openInterestHist?symbol=${symbol}&period=1d&limit=1`
      )
        .then((list) => asNumber(asRecord(asArray(list).at(-1)).sumOpenInterestValue))
        .catch(() => null)
      return [symbol, { fundingApr: null, oiUsd: last }] as const
    })
  )
  return new Map(rows)
}
