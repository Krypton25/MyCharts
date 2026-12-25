// Crypto tab of the Market overview: coins grouped by narrative (heatmap, rotation tile) and the leverage of the
// perpetual futures markets (leverage tile).

export interface NarrativeCoin {
  id: string // one of NARRATIVES
  symbol: string
  name: string
  price: number
  size: number // USD, weight on the map: market cap (public edition: volume of the day)
  pct24h: number | null
  pct7d: number | null
  pct30d: number | null
}

export interface NarrativeBoard {
  at: number // ms
  coins: NarrativeCoin[] // the coins of NARRATIVES found in the coin table, plus bitcoin and ethereum
  btcShare: number | null // bitcoin / market cap of the biggest coins without stablecoins and wrapped coins, %
}

export interface LeverageRow {
  symbol: string // BTC, ETH, SOL, or ALTS (median of the other big perpetuals)
  fundingApr: number | null // funding of the last period, annualised, % (average of the exchanges read)
  oiUsd: number | null // open interest, USD, the exchanges read added up
  oiChange7d: number | null // Binance open interest against 7 days ago, %
}

export interface LeverageBoard {
  at: number
  rows: LeverageRow[]
  liq24h: { long: number; short: number; date: string } | null // BTC liquidations of the last day (Coinalyze key)
  errors: string[]
}

// Figures of the alt season checklist that come from the coin table (bitcoin dominance and the fear and
// greed index come from the market snapshot of the crypto panel)
export interface AltChecklistData {
  at: number
  ethBtc: number | null // ether price / bitcoin price
  btcRoi30d: number | null // bitcoin over 30 days, %
  top10VsBtc30d: number | null // mean 30-day move against bitcoin of the ten biggest altcoins (no stablecoins), %
  altVolumeShare: number | null // altcoins' share of the 24 h volume of bitcoin + altcoins (no stablecoins), %
}
export type AltChecklistResponse =
  { ok: true; data: AltChecklistData } | { ok: false; error: string }

export type NarrativeResponse = { ok: true; data: NarrativeBoard } | { ok: false; error: string }
export type LeverageResponse = { ok: true; data: LeverageBoard } | { ok: false; error: string }

// Narratives, each with the ids of its coins. A coin goes to the first narrative that lists it.
// Bitcoin is the yardstick (rotation against it) and stays out of the map; stablecoins are not a narrative.
export const NARRATIVES: { id: string; name: string; coins: string[] }[] = [
  {
    id: 'l1',
    name: 'Layer 1',
    coins: [
      'ethereum',
      'solana',
      'cardano',
      'tron',
      'avalanche-2',
      'sui',
      'the-open-network',
      'near',
      'aptos',
      'internet-computer',
      'hedera-hashgraph',
      'polkadot',
      'cosmos',
      'algorand',
      'sei-network',
      'kaspa',
      'tezos',
      'multiversx',
      'berachain-bera',
      'injective-protocol',
      'flow',
      'eos',
      'iota',
      'canton-network',
      'pi-network',
      'flare-networks',
      'vechain',
      'monad',
      'terra-luna',
      'midnight-3',
      'neo'
    ]
  },
  {
    id: 'pay',
    name: 'Payments & PoW',
    coins: [
      'ripple',
      'stellar',
      'litecoin',
      'bitcoin-cash',
      'monero',
      'ethereum-classic',
      'zcash',
      'dash',
      'beldex',
      'bitcoin-cash-sv',
      'xdce-crowd-sale'
    ]
  },
  {
    id: 'l2',
    name: 'Layer 2 & modular',
    coins: [
      'mantle',
      'arbitrum',
      'optimism',
      'polygon-ecosystem-token',
      'matic-network',
      'starknet',
      'stacks',
      'zksync',
      'blockstack',
      'celestia',
      'blast',
      'metis-token',
      'celo',
      'skale',
      'loopring'
    ]
  },
  {
    id: 'defi',
    name: 'DeFi',
    coins: [
      'hyperliquid',
      'uniswap',
      'aave',
      'maker',
      'sky',
      'lido-dao',
      'jupiter-exchange-solana',
      'pendle',
      'curve-dao-token',
      'ethena',
      'raydium',
      'compound-governance-token',
      '1inch',
      'thorchain',
      'morpho',
      'aerodrome-finance',
      'dydx-chain',
      'gmx',
      'aster-2',
      'lighter',
      'just',
      'sun-token',
      'olympus',
      'derive',
      'aero',
      'jito-governance-token',
      'pancakeswap-token',
      'sushi',
      'convex-finance',
      'rocket-pool',
      'synthetix-network-token',
      'balancer',
      'frax-share',
      'ether-fi'
    ]
  },
  {
    id: 'infra',
    name: 'Oracles & infra',
    coins: [
      'chainlink',
      'the-graph',
      'pyth-network',
      'quant-network',
      'ethereum-name-service',
      'wormhole',
      'layerzero',
      'axelar',
      'api3',
      'gnosis',
      'band-protocol'
    ]
  },
  {
    id: 'ai',
    name: 'AI',
    coins: [
      'bittensor',
      'render-token',
      'fetch-ai',
      'artificial-superintelligence-alliance',
      'virtual-protocol',
      'ai16z',
      'worldcoin-wld',
      'io',
      'arkham',
      'venice-token',
      'ocean-protocol',
      'singularitynet',
      'aixbt',
      'kaito'
    ]
  },
  {
    id: 'depin',
    name: 'DePIN & storage',
    coins: [
      'filecoin',
      'helium',
      'arweave',
      'theta-token',
      'iotex',
      'akash-network',
      'grass',
      'hivemapper',
      'storj',
      'bittorrent',
      'livepeer',
      'jasmycoin'
    ]
  },
  {
    id: 'rwa',
    name: 'RWA',
    coins: [
      'ondo-finance',
      'mantra-dao',
      'centrifuge',
      'plume',
      'polymesh',
      'pax-gold',
      'tether-gold',
      'kinesis-gold',
      'maple',
      'goldfinch',
      'realio-network'
    ]
  },
  {
    id: 'meme',
    name: 'Memes',
    coins: [
      'dogecoin',
      'shiba-inu',
      'pepe',
      'official-trump',
      'bonk',
      'dogwifcoin',
      'floki',
      'pudgy-penguins',
      'fartcoin',
      'pump-fun',
      'memecore',
      'based-brett',
      'popcat',
      'mog-coin',
      'spx6900',
      'cat-in-a-dogs-world',
      'book-of-meme',
      'turbo',
      'memecoin-2',
      'peanut-the-squirrel'
    ]
  },
  {
    id: 'game',
    name: 'Gaming & metaverse',
    coins: [
      'immutable-x',
      'the-sandbox',
      'decentraland',
      'axie-infinity',
      'gala',
      'beam-2',
      'illuvium',
      'apecoin',
      'enjincoin',
      'ronin',
      'echelon-prime',
      'superverse',
      'yield-guild-games'
    ]
  },
  {
    id: 'cex',
    name: 'Exchange tokens',
    coins: [
      'binancecoin',
      'leo-token',
      'okb',
      'nexo',
      'btse-token',
      'crypto-com-chain',
      'kucoin-shares',
      'gatechain-token',
      'bitget-token',
      'whitebit',
      'htx-dao',
      'mx-token'
    ]
  }
]

// coin id -> narrative id (first listing wins)
export const NARRATIVE_OF: ReadonlyMap<string, string> = new Map(
  [...NARRATIVES].reverse().flatMap((n) => n.coins.map((c) => [c, n.id] as const))
)
