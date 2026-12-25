import { binanceJson } from '../providers/binance'
import { asArray, asNumber, asRecord } from '../../shared/values'
import { NOT_COINS, STABLES } from '../../shared/cryptoSymbol'
import { assetCaps, type AssetCap } from './coinMetrics'
import { MAX_SUPPLY, NO_MAXIMUM } from './maxSupply'
import type { AltChecklistData, NarrativeBoard } from '../../shared/cryptoBoard'

// The coins of this edition. Binance's public API gives the price, move and volume of the day of every pair in one request,
// then the hour of each coin 7 and 30 days ago for its moves; Coin Metrics the market cap of the day before, hence the
// supply: the market cap shown is that supply times the live price.

// Coins of NARRATIVES that trade against USDT on Binance, with their ticker there
const TICKERS: Record<string, string> = {
  ethereum: 'ETH',
  solana: 'SOL',
  cardano: 'ADA',
  tron: 'TRX',
  'avalanche-2': 'AVAX',
  sui: 'SUI',
  'the-open-network': 'GRAM',
  near: 'NEAR',
  aptos: 'APT',
  'internet-computer': 'ICP',
  'hedera-hashgraph': 'HBAR',
  polkadot: 'DOT',
  cosmos: 'ATOM',
  algorand: 'ALGO',
  'sei-network': 'SEI',
  tezos: 'XTZ',
  multiversx: 'EGLD',
  'berachain-bera': 'BERA',
  'injective-protocol': 'INJ',
  flow: 'FLOW',
  eos: 'A',
  iota: 'IOTA',
  vechain: 'VET',
  monad: 'MON',
  'terra-luna': 'LUNC',
  'midnight-3': 'NIGHT',
  neo: 'NEO',
  ripple: 'XRP',
  stellar: 'XLM',
  litecoin: 'LTC',
  'bitcoin-cash': 'BCH',
  'ethereum-classic': 'ETC',
  zcash: 'ZEC',
  dash: 'DASH',
  arbitrum: 'ARB',
  optimism: 'OP',
  'polygon-ecosystem-token': 'POL',
  starknet: 'STRK',
  stacks: 'STX',
  zksync: 'ZK',
  celestia: 'TIA',
  'metis-token': 'METIS',
  celo: 'CELO',
  skale: 'SKL',
  hyperliquid: 'HYPE',
  uniswap: 'UNI',
  aave: 'AAVE',
  maker: 'SKY',
  'lido-dao': 'LDO',
  'jupiter-exchange-solana': 'JUP',
  pendle: 'PENDLE',
  'curve-dao-token': 'CRV',
  ethena: 'ENA',
  raydium: 'RAY',
  'compound-governance-token': 'COMP',
  '1inch': '1INCH',
  thorchain: 'RUNE',
  morpho: 'MORPHO',
  'aerodrome-finance': 'AERO',
  'dydx-chain': 'DYDX',
  gmx: 'GMX',
  'aster-2': 'ASTER',
  just: 'JST',
  'sun-token': 'SUN',
  'jito-governance-token': 'JTO',
  'pancakeswap-token': 'CAKE',
  sushi: 'SUSHI',
  'convex-finance': 'CVX',
  'rocket-pool': 'RPL',
  'synthetix-network-token': 'SNX',
  'frax-share': 'FRAX',
  'ether-fi': 'ETHFI',
  chainlink: 'LINK',
  'the-graph': 'GRT',
  'pyth-network': 'PYTH',
  'quant-network': 'QNT',
  'ethereum-name-service': 'ENS',
  wormhole: 'W',
  layerzero: 'ZRO',
  axelar: 'AXL',
  api3: 'API3',
  gnosis: 'GNO',
  'band-protocol': 'BAND',
  bittensor: 'TAO',
  'render-token': 'RENDER',
  'fetch-ai': 'FET',
  'virtual-protocol': 'VIRTUAL',
  'worldcoin-wld': 'WLD',
  io: 'IO',
  arkham: 'ARKM',
  aixbt: 'AIXBT',
  kaito: 'KAITO',
  filecoin: 'FIL',
  arweave: 'AR',
  'theta-token': 'THETA',
  iotex: 'IOTX',
  livepeer: 'LPT',
  jasmycoin: 'JASMY',
  'ondo-finance': 'ONDO',
  centrifuge: 'CFG',
  plume: 'PLUME',
  'pax-gold': 'PAXG',
  'tether-gold': 'XAUT',
  maple: 'SYRUP',
  dogecoin: 'DOGE',
  'shiba-inu': 'SHIB',
  pepe: 'PEPE',
  'official-trump': 'TRUMP',
  bonk: 'BONK',
  dogwifcoin: 'WIF',
  floki: 'FLOKI',
  'pudgy-penguins': 'PENGU',
  'pump-fun': 'PUMP',
  'book-of-meme': 'BOME',
  turbo: 'TURBO',
  'memecoin-2': 'MEME',
  'immutable-x': 'IMX',
  'the-sandbox': 'SAND',
  decentraland: 'MANA',
  'axie-infinity': 'AXS',
  gala: 'GALA',
  illuvium: 'ILV',
  apecoin: 'APE',
  enjincoin: 'ENJ',
  ronin: 'RONIN',
  superverse: 'SUPER',
  'yield-guild-games': 'YGG',
  binancecoin: 'BNB',
  nexo: 'NEXO'
}

export interface CoinRow {
  id: string // asset id of Coin Metrics
  symbol: string // upper case ticker (BTC)
  name: string
  price: number
  marketCap: number | null
  fdv: number | null
  circulating: number | null
  total: number | null
  max?: number | null // null: no maximum supply; undefined: not known
  volume24h?: number | null // USDT, on Binance
  pct1h: number | null
  pct24h: number | null
  pct7d: number | null
  pct30d: number | null
  rank: number // 1 = biggest market cap
}

export interface DayRow {
  price: number
  pct24h: number | null
  volume: number // USDT
}
const DAY_TTL_MS = 110_000
let day: { at: number; rows: Promise<Map<string, DayRow>> } | null = null
async function fetchDay(): Promise<Map<string, DayRow>> {
  const list = asArray(await binanceJson('/api/v3/ticker/24hr?type=MINI')).map(asRecord)
  const rows = list.flatMap((x): [string, DayRow][] => {
    const symbol = String(x.symbol ?? '')
    const [open, price] = [asNumber(x.openPrice), asNumber(x.lastPrice)]
    if (!symbol.endsWith('USDT') || price === null || price <= 0) return []
    const pct24h = open !== null && open > 0 ? (price / open - 1) * 100 : null
    return [[symbol.slice(0, -4), { price, pct24h, volume: asNumber(x.quoteVolume) ?? 0 }]]
  })
  if (rows.length === 0) throw new Error('Binance: no ticker')
  return new Map(rows)
}
// Every coin against USDT over the last 24 hours, by ticker. A refusal is not kept: the next call asks again.
export async function dayRows(): Promise<Map<string, DayRow>> {
  if (!day || Date.now() - day.at > DAY_TTL_MS) {
    const asked = { at: Date.now(), rows: fetchDay() }
    day = asked
    asked.rows.catch(() => {
      if (day === asked) day = null
    })
  }
  return day.rows
}

const MOVES_TTL_MS = 30 * 60_000
const AT_ONCE = 8
interface Moves {
  at: number
  ago7: number | null
  ago30: number | null
}
const moves = new Map<string, Moves>()
const HOUR_MS = 3600_000
// Price at this hour, `days` days ago; null for a coin listed since
async function priceAgo(ticker: string, days: number): Promise<number | null> {
  const from = Date.now() - days * 24 * HOUR_MS
  const bar = asArray(
    asArray(
      await binanceJson(
        `/api/v3/klines?symbol=${ticker}USDT&interval=1h&limit=1&startTime=${Math.floor(from / HOUR_MS) * HOUR_MS}`
      )
    )[0]
  )
  const opened = asNumber(bar[0])
  return opened !== null && opened <= from ? asNumber(bar[4]) : null
}
async function readMoves(ticker: string): Promise<void> {
  const known = moves.get(ticker)
  if (known && Date.now() - known.at < MOVES_TTL_MS) return
  const [ago7, ago30] = await Promise.all([priceAgo(ticker, 7), priceAgo(ticker, 30)])
  moves.set(ticker, { at: Date.now(), ago7, ago30 })
}
async function readAllMoves(tickers: string[]): Promise<void> {
  const left = [...tickers]
  const worker = async (): Promise<void> => {
    for (let x = left.shift(); x !== undefined; x = left.shift())
      await readMoves(x).catch(() => undefined) // its last known moves, or a dash
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
}

const since = (price: number, then: number | null | undefined): number | null =>
  then ? (price / then - 1) * 100 : null

const title = (id: string): string =>
  id
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')

const NAMES = new Map(
  Object.entries({ bitcoin: 'BTC', ...TICKERS }).map(([id, symbol]) => [symbol, title(id)])
)
export const coinName = (symbol: string): string => NAMES.get(symbol) ?? symbol

// ---------- Table of the coins by market cap ----------
// The pair of the ticker is this coin: traded today, at about the price Coin Metrics had the day before
const SAME_PRICE = 1.6
const isPairOf = (a: AssetCap, pair: DayRow | undefined): pair is DayRow =>
  pair !== undefined &&
  pair.volume > 0 &&
  (a.price === null || (pair.price / a.price < SAME_PRICE && a.price / pair.price < SAME_PRICE))

const HOUR_PAIRS = 100 // the most one request takes
let hour: { at: number; pct: Map<string, number> } | null = null
async function hourMoves(tickers: string[]): Promise<Map<string, number>> {
  if (hour && Date.now() - hour.at < DAY_TTL_MS) return hour.pct
  const symbols = JSON.stringify(tickers.slice(0, HOUR_PAIRS).map((x) => `${x}USDT`))
  const list = asArray(
    await binanceJson(
      `/api/v3/ticker?windowSize=1h&type=MINI&symbols=${encodeURIComponent(symbols)}`
    )
  ).map(asRecord)
  const pct = new Map(
    list.flatMap((x): [string, number][] => {
      const [open, last] = [asNumber(x.openPrice), asNumber(x.lastPrice)]
      return open !== null && open > 0 && last !== null
        ? [[String(x.symbol).slice(0, -4), (last / open - 1) * 100]]
        : []
    })
  )
  hour = { at: Date.now(), pct }
  return pct
}

interface Coins {
  at: number
  rows: CoinRow[]
  other: Set<string> // tickers another coin uses on Binance
}
let coins: Coins | null = null
let coinsJob: Promise<Coins> | null = null
async function buildCoins(): Promise<Coins> {
  const [assets, pairs] = await Promise.all([
    assetCaps(),
    dayRows().catch(() => new Map<string, DayRow>()) // the figures of the day before are enough
  ])
  const paired = assets.filter((a) => isPairOf(a, pairs.get(a.symbol)))
  const hours = await hourMoves(paired.map((a) => a.symbol)).catch(() => new Map<string, number>())
  const rows = assets
    .map((a): CoinRow => {
      const day = pairs.get(a.symbol)
      const pair = isPairOf(a, day) ? day : undefined
      const price = pair?.price ?? a.price ?? 0
      const supply = a.price !== null && a.price > 0 ? a.cap / a.price : null
      const max = NO_MAXIMUM.has(a.symbol) ? null : MAX_SUPPLY[a.symbol]
      const full = max === null ? supply : max
      return {
        id: a.asset,
        symbol: a.symbol,
        name: a.name,
        price,
        marketCap: supply === null ? a.cap : supply * price,
        // a supply above the maximum: one of the two is wrong, no figure
        fdv:
          full === undefined || full === null || supply === null || supply > full * 1.01
            ? null
            : full * price,
        circulating: supply,
        total: null,
        max,
        volume24h: pair?.volume ?? null,
        pct1h: hours.get(a.symbol) ?? null,
        pct24h: pair?.pct24h ?? null,
        pct7d: null,
        pct30d: null,
        rank: 0
      }
    })
    .sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0))
    .map((c, i) => ({ ...c, rank: i + 1 }))
  // tickers another coin uses on Binance: their pair must not get these figures
  const other = new Set(
    assets
      .filter((a) => (pairs.get(a.symbol)?.volume ?? 0) > 0 && !isPairOf(a, pairs.get(a.symbol)))
      .map((a) => a.symbol)
  )
  return { at: Date.now(), rows, other }
}
async function readCoins(): Promise<Coins> {
  if (coins && Date.now() - coins.at < DAY_TTL_MS) return coins
  coinsJob ??= buildCoins()
    .then((x) => (coins = x))
    .finally(() => (coinsJob = null))
  return coinsJob
}
export const coinTable = async (): Promise<CoinRow[]> => (await readCoins()).rows

export async function coinsBySymbol(): Promise<Map<string, CoinRow>> {
  const { rows, other } = await readCoins()
  return new Map(rows.filter((r) => !other.has(r.symbol)).map((r) => [r.symbol, r]))
}

// Without the stablecoins, the wrapped or staked copies and gold
export const realCoins = (rows: CoinRow[]): CoinRow[] =>
  rows.filter((r) => !STABLES.has(r.symbol) && !NOT_COINS.has(r.symbol))

let board: Promise<NarrativeBoard> | null = null
async function readBoard(): Promise<NarrativeBoard> {
  const [rows, caps, table] = await Promise.all([dayRows(), coinsBySymbol(), coinTable()])
  const capOf = (symbol: string): number => caps.get(symbol)?.marketCap ?? 0
  const listed = Object.entries({ bitcoin: 'BTC', ...TICKERS }).filter(
    ([, s]) => rows.has(s) && capOf(s) > 0
  )
  await readAllMoves(listed.map(([, s]) => s))
  const total = realCoins(table).reduce((s, r) => s + (r.marketCap ?? 0), 0)
  return {
    at: Date.now(),
    coins: listed.map(([id, symbol]) => {
      const r = rows.get(symbol) as DayRow
      const m = moves.get(symbol)
      return {
        id,
        symbol,
        name: coinName(symbol),
        price: r.price,
        size: capOf(symbol),
        pct24h: r.pct24h,
        pct7d: since(r.price, m?.ago7),
        pct30d: since(r.price, m?.ago30)
      }
    }),
    btcShare: total > 0 ? (capOf('BTC') / total) * 100 : null
  }
}
export function narrativeBoard(): Promise<NarrativeBoard> {
  board ??= readBoard().finally(() => (board = null))
  return board
}

const TOP_ALTS = 10
const mean = (xs: number[]): number | null =>
  xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : null
// Alt season checklist: the biggest coins that trade on Binance, and the volumes there
export async function altChecklist(): Promise<AltChecklistData> {
  const [table, pairs] = await Promise.all([coinTable(), dayRows()])
  const alts = realCoins(table).filter((r) => r.symbol !== 'BTC' && r.volume24h)
  const top = alts.slice(0, TOP_ALTS)
  await readAllMoves(['BTC', ...top.map((r) => r.symbol)])
  const [btc, eth] = [pairs.get('BTC'), pairs.get('ETH')]
  const month = (symbol: string): number | null => {
    const pair = pairs.get(symbol)
    return pair ? since(pair.price, moves.get(symbol)?.ago30) : null
  }
  const btcMonth = month('BTC')
  const altVolume = alts.reduce((s, r) => s + (r.volume24h ?? 0), 0)
  return {
    at: Date.now(),
    ethBtc: btc && eth ? eth.price / btc.price : null,
    btcRoi30d: btcMonth,
    top10VsBtc30d:
      btcMonth === null
        ? null
        : mean(
            top
              .map((r) => month(r.symbol))
              .filter((x): x is number => x !== null)
              .map((x) => ((1 + x / 100) / (1 + btcMonth / 100) - 1) * 100)
          ),
    altVolumeShare:
      btc && altVolume + btc.volume > 0 ? (altVolume / (altVolume + btc.volume)) * 100 : null
  }
}
