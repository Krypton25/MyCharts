// Addresses of the logo of a coin, best first. Only sets published under an open licence, read from their
// repository on GitHub (jsDelivr refuses repositories of more than 50 MB, at times only):
//  - web3icons (MIT), pinned to one commit: the pictures cannot change under the app. To follow newer coins, raise it;
//  - MetaMask contract-metadata (ISC) and the Cosmos chain registry (CC BY 4.0), pinned too, for the coins listed below:
//    each picture was looked at and its name compared with the one the exchange gives the coin;
//  - cryptocurrency-icons (CC0), older, for the few the others lack.
// The logos of the coin table's source are not used: its terms do not allow an app to show or keep them.

const WEB3 =
  'https://raw.githubusercontent.com/0xa3k5/web3icons/4087af940ce828302449f6c560e3704a065d40ef/packages/core/src/svgs/'
const METAMASK =
  'https://raw.githubusercontent.com/MetaMask/contract-metadata/dbbcf177ba4d1f35f3ab275fda042df52aea79a5/icons/'
const COSMOS =
  'https://raw.githubusercontent.com/cosmos/chain-registry/e2b6258ff67b92aa127d0f10284fddad5a5a6cd6/'
const CC0 = 'https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/svg/color/'

// Tickers of the exchanges that the set files elsewhere (checked against its list of coins)
const PLACES: Record<string, string> = {
  AEVO: 'exchanges/background/aevo',
  ASTR: 'networks/background/astar',
  BB: 'networks/background/bouncebit',
  BEAMX: 'tokens/background/BEAM',
  FRAX: 'tokens/background/FXS',
  GUN: 'networks/background/gunz',
  HEMI: 'networks/background/hemi',
  HYPE: 'networks/background/hyper-evm',
  INJ: 'networks/background/injective',
  KAIA: 'networks/background/kaia',
  LINEA: 'networks/background/linea',
  LUMIA: 'networks/background/lumia',
  MAGIC: 'networks/background/treasure',
  MANTA: 'networks/background/manta-pacific',
  MEGA: 'networks/background/mega-eth',
  MON: 'networks/background/monad',
  PLUME: 'networks/background/plume',
  RENDER: 'tokens/background/RNDR', // the same coin, renamed
  RONIN: 'networks/background/ronin',
  S: 'networks/background/sonic',
  SCR: 'networks/background/scroll',
  TON: 'networks/background/ton',
  VANA: 'networks/background/vana',
  WCT: 'wallets/background/wallet-connect',
  WLD: 'networks/background/world',
  XAI: 'networks/background/xai',
  XPL: 'networks/background/plasma',
  ZK: 'networks/background/zksync'
}
const ETHEREUM = 'eip155:1/erc20:'
const CHILIZ = 'eip155:88888/erc20:' // fan tokens
const IN_METAMASK: Record<string, string> = {
  '0G': 'eip155:16661/slip44:16661.svg',
  ASR: `${CHILIZ}0xa6610b3361c4c0D206Aa3364cd985016c2d89386.png`,
  BABY: 'eip155:60808/erc20:0xe53dCec07d16D88e386AE0710E86d9a400f83c31.svg',
  BAR: `${CHILIZ}0xFD3C73b3B09D418841dd6Aff341b2d6e3abA433b.png`,
  BERA: 'eip155:80094/erc20:0x0000000000000000000000000000000000000000.svg',
  CITY: `${CHILIZ}0x6401b29F40a02578Ae44241560625232A01B3F79.png`,
  ENA: 'eip155:5000/erc20:0x58538e6A46E07434d7E7375Bc268D3cb839C0133.svg',
  FLOKI: 'eip155:5000/erc20:0x6eFFF76AcF1698a6a215eCa7D632991678Ec673b.svg',
  JUV: `${CHILIZ}0x454038003a93cf44766aF352F74bad6B745616D0.png`,
  MORPHO: 'eip155:747474/erc20:0x1e5eFCA3D0dB2c6d5C67a4491845c43253eB9e4e.png',
  NXPC: 'eip155:68414/erc20:0x0000000000000000000000000000000000000000.svg',
  OG: `${CHILIZ}0x19cA0F4aDb29e2130A56b9C9422150B5dc07f294.png`,
  ONDO: `${ETHEREUM}0xfAbA6f8e4a5E8Ab82F62fe7C39859FA577269BE3.png`,
  PENGU: 'eip155:2741/erc20:0x9eBe3A824Ca958e4b3Da772D2065518F009CBa62.png',
  PSG: `${CHILIZ}0xc2661815C69c2B3924D3dd0c2C1358A1E38A3105.png`,
  RLUSD:
    'xrpl:0/token:524C555344000000000000000000000000000000.rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De.png',
  SKY: `${ETHEREUM}0x56072C95FAA701256059aa122697B133aDEd9279.svg`,
  SOMI: 'eip155:5031/slip44:5031.svg',
  STO: 'eip155:56/erc20:0xdaf1695c41327b61b9b9965ac6a5843a3198cf07.png',
  TRUMP: 'eip155:1329/erc20:0xea3910f1C6E687B59835885904A2FD1944B51Ec6.png',
  USD1: 'eip155:143/erc20:0x111111d2bf19e43C34263401e0CAd979eD1cdb61.svg',
  USDS: `${ETHEREUM}0xdC035D45d973E3EC169d2276DDab16f1e407384F.svg`,
  VIRTUAL: 'eip155:4663/erc20:0xc6911796042b15d7Fa4F6CDe69e245DdCd3d9c31.png',
  WOO: `${ETHEREUM}0x4691937a7508860F876c9c0a2a617E7d9E945D4B.svg`,
  YB: `${ETHEREUM}0x01791F726B4103694969820be083196cC7c045fF.svg`
}
const IN_COSMOS: Record<string, string> = {
  ALLO: 'allora/images/allora.svg',
  BONK: '_non-cosmos/solana/images/bonk.png',
  HMSTR: '_non-cosmos/ton/images/hmstr.png',
  INIT: 'initia/images/INIT.svg',
  MANTRA: 'mantrachain/images/OM-Prim-Col.svg',
  NEIRO: '_non-cosmos/ethereum/images/neiro.png',
  NIL: 'nillion/images/nil.svg',
  SAGA: 'saga/images/saga.svg',
  W: '_non-cosmos/solana/images/w.png'
}
// Tickers under which a set holds another coin than the one traded: a wrong logo is worse than none
const NOT_IN_WEB3 = new Set(['MET', 'U', 'GRAM'])
const NOT_IN_CC0 = new Set(['AMP', 'SKY'])

export function coinLogoUrls(base: string): string[] {
  if (IN_METAMASK[base]) return [METAMASK + IN_METAMASK[base]]
  if (IN_COSMOS[base]) return [COSMOS + IN_COSMOS[base]]
  const web3 = NOT_IN_WEB3.has(base)
    ? []
    : [`${WEB3}${PLACES[base] ?? `tokens/background/${base}`}.svg`]
  return NOT_IN_CC0.has(base) ? web3 : [...web3, `${CC0}${base.toLowerCase()}.svg`]
}
