import type { WatchlistItem } from '../../../shared/watchlists'
import { EDITION, kept } from '../../../shared/edition'
import { entryHere, sectionTitleHere } from './autoListsEdition'

// Ready-made watchlists of the "Auto" tab. Nothing here is saved in the profile: they are read-only and any ticker can
// be copied to a personal list. Every ticker carries a short description, shown next to it.
export interface AutoEntry extends WatchlistItem {
  name: string
}
export interface AutoSection {
  title: string
  items: AutoEntry[]
  extra?: boolean // available in the "Categories" menu but not shown until it is ticked
  narrative?: string // id of the matching narrative of the rotation tile (NARRATIVES of shared/cryptoBoard.ts)
}
export interface AutoList {
  id: string
  label: string
  about: string
  venues?: boolean // sections are exchanges: the list shows them as a picker at the top
  sections: AutoSection[]
}

const make = (providerId: string, rows: [string, string][]): AutoEntry[] =>
  rows.map(([symbol, name]) => ({ providerId, symbol, name }))
const y = (rows: [string, string][]): AutoEntry[] => make('equities', rows)
// Binance by default; a pair that Binance does not list (or has halted) names another free exchange as a third
// item, in that exchange's own symbol format.
const b = (rows: ([string, string] | [string, string, string])[]): AutoEntry[] =>
  rows.map(([symbol, name, providerId = 'binance']) => ({ providerId, symbol, name }))
const sec = (title: string, items: AutoEntry[]): AutoSection => ({ title, items })
const extra = (title: string, items: AutoEntry[]): AutoSection => ({ title, items, extra: true })
// A section of the crypto narratives list, opened by a click on its narrative in the rotation tile
const nar = (narrative: string, s: AutoSection): AutoSection => ({ ...s, narrative })

const ALL_LISTS: AutoList[] = [
  {
    id: 'sectors',
    label: 'Stocks by sector',
    about: 'The ten or so biggest US companies of each of the eleven GICS sectors.',
    sections: [
      sec(
        'Technology',
        y([
          ['AAPL', 'Apple'],
          ['MSFT', 'Microsoft'],
          ['NVDA', 'Nvidia'],
          ['AVGO', 'Broadcom'],
          ['ORCL', 'Oracle'],
          ['CRM', 'Salesforce'],
          ['AMD', 'AMD'],
          ['ADBE', 'Adobe'],
          ['CSCO', 'Cisco'],
          ['QCOM', 'Qualcomm']
        ])
      ),
      sec(
        'Communication services',
        y([
          ['GOOGL', 'Alphabet A'],
          ['META', 'Meta Platforms'],
          ['NFLX', 'Netflix'],
          ['DIS', 'Disney'],
          ['CMCSA', 'Comcast'],
          ['T', 'AT&T'],
          ['VZ', 'Verizon'],
          ['TMUS', 'T-Mobile US'],
          ['EA', 'Electronic Arts'],
          ['TTWO', 'Take-Two']
        ])
      ),
      sec(
        'Consumer discretionary',
        y([
          ['AMZN', 'Amazon'],
          ['TSLA', 'Tesla'],
          ['HD', 'Home Depot'],
          ['MCD', "McDonald's"],
          ['LOW', "Lowe's"],
          ['NKE', 'Nike'],
          ['SBUX', 'Starbucks'],
          ['BKNG', 'Booking'],
          ['TJX', 'TJX Companies'],
          ['ABNB', 'Airbnb']
        ])
      ),
      sec(
        'Consumer staples',
        y([
          ['WMT', 'Walmart'],
          ['COST', 'Costco'],
          ['PG', 'Procter & Gamble'],
          ['KO', 'Coca-Cola'],
          ['PEP', 'PepsiCo'],
          ['PM', 'Philip Morris'],
          ['MDLZ', 'Mondelez'],
          ['CL', 'Colgate-Palmolive'],
          ['MO', 'Altria'],
          ['TGT', 'Target']
        ])
      ),
      sec(
        'Energy',
        y([
          ['XOM', 'Exxon Mobil'],
          ['CVX', 'Chevron'],
          ['COP', 'ConocoPhillips'],
          ['EOG', 'EOG Resources'],
          ['SLB', 'Schlumberger'],
          ['OXY', 'Occidental'],
          ['PSX', 'Phillips 66'],
          ['MPC', 'Marathon Petroleum'],
          ['VLO', 'Valero'],
          ['WMB', 'Williams']
        ])
      ),
      sec(
        'Financials',
        y([
          ['BRK-B', 'Berkshire Hathaway B'],
          ['JPM', 'JPMorgan Chase'],
          ['V', 'Visa'],
          ['MA', 'Mastercard'],
          ['BAC', 'Bank of America'],
          ['WFC', 'Wells Fargo'],
          ['GS', 'Goldman Sachs'],
          ['MS', 'Morgan Stanley'],
          ['AXP', 'American Express'],
          ['SCHW', 'Charles Schwab']
        ])
      ),
      sec(
        'Health care',
        y([
          ['LLY', 'Eli Lilly'],
          ['UNH', 'UnitedHealth'],
          ['JNJ', 'Johnson & Johnson'],
          ['ABBV', 'AbbVie'],
          ['MRK', 'Merck'],
          ['TMO', 'Thermo Fisher'],
          ['ABT', 'Abbott'],
          ['PFE', 'Pfizer'],
          ['DHR', 'Danaher'],
          ['ISRG', 'Intuitive Surgical']
        ])
      ),
      sec(
        'Industrials',
        y([
          ['GE', 'GE Aerospace'],
          ['CAT', 'Caterpillar'],
          ['RTX', 'RTX'],
          ['HON', 'Honeywell'],
          ['UNP', 'Union Pacific'],
          ['BA', 'Boeing'],
          ['LMT', 'Lockheed Martin'],
          ['DE', 'Deere'],
          ['UPS', 'UPS'],
          ['ETN', 'Eaton']
        ])
      ),
      sec(
        'Materials',
        y([
          ['LIN', 'Linde'],
          ['SHW', 'Sherwin-Williams'],
          ['FCX', 'Freeport-McMoRan'],
          ['ECL', 'Ecolab'],
          ['APD', 'Air Products'],
          ['NEM', 'Newmont'],
          ['NUE', 'Nucor'],
          ['DOW', 'Dow'],
          ['CTVA', 'Corteva'],
          ['DD', 'DuPont']
        ])
      ),
      sec(
        'Real estate',
        y([
          ['PLD', 'Prologis'],
          ['AMT', 'American Tower'],
          ['EQIX', 'Equinix'],
          ['WELL', 'Welltower'],
          ['SPG', 'Simon Property'],
          ['PSA', 'Public Storage'],
          ['O', 'Realty Income'],
          ['CCI', 'Crown Castle'],
          ['DLR', 'Digital Realty'],
          ['CBRE', 'CBRE Group']
        ])
      ),
      sec(
        'Utilities',
        y([
          ['NEE', 'NextEra Energy'],
          ['SO', 'Southern Company'],
          ['DUK', 'Duke Energy'],
          ['CEG', 'Constellation Energy'],
          ['AEP', 'American Electric Power'],
          ['SRE', 'Sempra'],
          ['D', 'Dominion Energy'],
          ['EXC', 'Exelon'],
          ['XEL', 'Xcel Energy'],
          ['PCG', 'PG&E']
        ])
      )
    ]
  },
  {
    id: 'etfs',
    label: 'US ETFs',
    about:
      'Index, sector, factor, bond, commodity, international and thematic ETFs listed in the US.',
    sections: [
      sec(
        'Broad market',
        y([
          ['SPY', 'SPDR S&P 500'],
          ['VOO', 'Vanguard S&P 500'],
          ['QQQ', 'Invesco Nasdaq 100'],
          ['DIA', 'SPDR Dow Jones'],
          ['IWM', 'iShares Russell 2000'],
          ['VTI', 'Vanguard Total Market'],
          ['MDY', 'SPDR S&P MidCap 400'],
          ['RSP', 'Invesco S&P 500 Equal Weight']
        ])
      ),
      sec(
        'Sectors (SPDR)',
        y([
          ['XLK', 'Technology'],
          ['XLF', 'Financials'],
          ['XLE', 'Energy'],
          ['XLV', 'Health care'],
          ['XLY', 'Consumer discretionary'],
          ['XLP', 'Consumer staples'],
          ['XLI', 'Industrials'],
          ['XLB', 'Materials'],
          ['XLU', 'Utilities'],
          ['XLRE', 'Real estate'],
          ['XLC', 'Communication services']
        ])
      ),
      sec(
        'Factors and style',
        y([
          ['MTUM', 'Momentum'],
          ['QUAL', 'Quality'],
          ['USMV', 'Minimum volatility'],
          ['VLUE', 'Value'],
          ['IWF', 'Russell 1000 Growth'],
          ['IWD', 'Russell 1000 Value'],
          ['SCHD', 'Dividend equity'],
          ['VIG', 'Dividend growth']
        ])
      ),
      sec(
        'Bonds',
        y([
          ['TLT', 'Treasuries 20y+'],
          ['IEF', 'Treasuries 7-10y'],
          ['SHY', 'Treasuries 1-3y'],
          ['BIL', 'T-bills 1-3 months'],
          ['TIP', 'TIPS (inflation-protected)'],
          ['AGG', 'US aggregate bond'],
          ['LQD', 'Investment grade corporate'],
          ['HYG', 'High yield corporate'],
          ['EMB', 'Emerging markets bonds'],
          ['MUB', 'Municipal bonds']
        ])
      ),
      sec(
        'Commodities and currencies',
        y([
          ['GLD', 'Gold'],
          ['IAU', 'Gold (iShares)'],
          ['SLV', 'Silver'],
          ['CPER', 'Copper'],
          ['USO', 'WTI crude oil'],
          ['UNG', 'Natural gas'],
          ['DBC', 'Broad commodities'],
          ['DBA', 'Agriculture'],
          ['UUP', 'US dollar index'],
          ['FXE', 'Euro']
        ])
      ),
      sec(
        'International',
        y([
          ['EFA', 'Developed ex-US'],
          ['VEA', 'Developed markets (Vanguard)'],
          ['EEM', 'Emerging markets'],
          ['VWO', 'Emerging markets (Vanguard)'],
          ['FXI', 'China large caps'],
          ['EWJ', 'Japan'],
          ['EWZ', 'Brazil'],
          ['INDA', 'India'],
          ['EWC', 'Canada'],
          ['EWG', 'Germany']
        ])
      ),
      sec(
        'Themes',
        y([
          ['SMH', 'Semiconductors'],
          ['SOXX', 'Semiconductors (iShares)'],
          ['XBI', 'Biotech'],
          ['ARKK', 'ARK Innovation'],
          ['ITA', 'Aerospace and defence'],
          ['ICLN', 'Clean energy'],
          ['URA', 'Uranium'],
          ['BITO', 'Bitcoin futures'],
          ['IBIT', 'Bitcoin spot (iShares)'],
          ['ETHA', 'Ether spot (iShares)'],
          ['KRE', 'Regional banks'],
          ['XHB', 'Homebuilders']
        ])
      ),
      extra(
        'Leveraged and inverse',
        y([
          ['TQQQ', 'Nasdaq 100 3x'],
          ['SQQQ', 'Nasdaq 100 -3x'],
          ['UPRO', 'S&P 500 3x'],
          ['SPXU', 'S&P 500 -3x'],
          ['SOXL', 'Semiconductors 3x'],
          ['TMF', 'Treasuries 20y+ 3x'],
          ['UVXY', 'VIX futures 1.5x'],
          ['SH', 'S&P 500 -1x']
        ])
      ),
      extra(
        'Dividend and income',
        y([
          ['SCHD', 'Dividend equity'],
          ['VYM', 'High dividend yield'],
          ['DVY', 'Select dividend'],
          ['JEPI', 'Equity premium income'],
          ['JEPQ', 'Nasdaq premium income'],
          ['QYLD', 'Nasdaq covered call'],
          ['NOBL', 'Dividend aristocrats'],
          ['SPYD', 'S&P 500 high dividend']
        ])
      ),
      extra(
        'Crypto and blockchain equities',
        y([
          ['BITQ', 'Crypto industry'],
          ['BLOK', 'Blockchain'],
          ['WGMI', 'Bitcoin miners'],
          ['MSTR', 'Strategy (MicroStrategy)'],
          ['COIN', 'Coinbase Global'],
          ['MARA', 'Marathon Digital'],
          ['RIOT', 'Riot Platforms'],
          ['CLSK', 'CleanSpark']
        ])
      )
    ]
  },
  {
    id: 'narratives',
    label: 'Crypto narratives',
    about:
      'The main coins of each narrative, priced in USDT on Binance (a few pairs Binance does not list come from another exchange).',
    sections: [
      sec(
        'Majors',
        b([
          ['BTCUSDT', 'Bitcoin'],
          ['ETHUSDT', 'Ether'],
          ['BNBUSDT', 'BNB'],
          ['XRPUSDT', 'XRP'],
          ['SOLUSDT', 'Solana']
        ])
      ),
      nar(
        'l1',
        sec(
          'Layer 1',
          b([
            ['ADAUSDT', 'Cardano'],
            ['AVAXUSDT', 'Avalanche'],
            ['DOTUSDT', 'Polkadot'],
            ['NEARUSDT', 'NEAR Protocol'],
            ['APTUSDT', 'Aptos'],
            ['SUIUSDT', 'Sui'],
            ['ATOMUSDT', 'Cosmos'],
            ['TONUSD', 'Toncoin', 'kraken'],
            ['TRXUSDT', 'TRON'],
            ['ICPUSDT', 'Internet Computer'],
            ['HBARUSDT', 'Hedera'],
            ['ALGOUSDT', 'Algorand'],
            ['VETUSDT', 'VeChain'],
            ['EGLDUSDT', 'MultiversX']
          ])
        )
      ),
      nar(
        'l2',
        sec(
          'Layer 2 and scaling',
          b([
            ['ARBUSDT', 'Arbitrum'],
            ['OPUSDT', 'Optimism'],
            ['POLUSDT', 'Polygon'],
            ['STRKUSDT', 'Starknet'],
            ['IMXUSDT', 'Immutable'],
            ['ZKUSDT', 'ZKsync'],
            ['MANTAUSDT', 'Manta'],
            ['METISUSDT', 'Metis']
          ])
        )
      ),
      nar(
        'defi',
        sec(
          'DeFi',
          b([
            ['UNIUSDT', 'Uniswap'],
            ['AAVEUSDT', 'Aave'],
            ['SKYUSDT', 'Sky (ex-Maker)'],
            ['LDOUSDT', 'Lido'],
            ['CRVUSDT', 'Curve'],
            ['SNXUSDT', 'Synthetix'],
            ['COMPUSDT', 'Compound'],
            ['PENDLEUSDT', 'Pendle'],
            ['JUPUSDT', 'Jupiter'],
            ['RUNEUSDT', 'THORChain'],
            ['ENAUSDT', 'Ethena']
          ])
        )
      ),
      nar(
        'ai',
        sec(
          'AI and data',
          b([
            ['FETUSDT', 'Artificial Superintelligence Alliance'],
            ['RENDERUSDT', 'Render'],
            ['TAOUSDT', 'Bittensor'],
            ['VIRTUALUSDT', 'Virtuals Protocol'],
            ['WLDUSDT', 'Worldcoin'],
            ['IOUSDT', 'io.net'],
            ['ARKMUSDT', 'Arkham'],
            ['KAITOUSDT', 'Kaito']
          ])
        )
      ),
      nar(
        'meme',
        sec(
          'Memecoins',
          b([
            ['DOGEUSDT', 'Dogecoin'],
            ['SHIBUSDT', 'Shiba Inu'],
            ['PEPEUSDT', 'Pepe'],
            ['WIFUSDT', 'dogwifhat'],
            ['BONKUSDT', 'Bonk'],
            ['FLOKIUSDT', 'Floki'],
            ['TRUMPUSDT', 'Official Trump'],
            ['PENGUUSDT', 'Pudgy Penguins']
          ])
        )
      ),
      nar(
        'game',
        sec(
          'Gaming and metaverse',
          b([
            ['AXSUSDT', 'Axie Infinity'],
            ['SANDUSDT', 'The Sandbox'],
            ['MANAUSDT', 'Decentraland'],
            ['GALAUSDT', 'Gala'],
            ['APEUSDT', 'ApeCoin'],
            ['ENJUSDT', 'Enjin'],
            ['PIXELUSDT', 'Pixels']
          ])
        )
      ),
      nar(
        'rwa',
        sec(
          'Real-world assets',
          b([
            ['ONDOUSDT', 'Ondo'],
            ['PLUMEUSDT', 'Plume'],
            ['CFGUSDT', 'Centrifuge'],
            ['POLYXUSDT', 'Polymesh'],
            ['SYRUPUSDT', 'Maple'],
            ['PAXGUSDT', 'PAX Gold']
          ])
        )
      ),
      nar(
        'infra',
        sec(
          'Oracles and interoperability',
          b([
            ['LINKUSDT', 'Chainlink'],
            ['GRTUSDT', 'The Graph'],
            ['PYTHUSDT', 'Pyth Network'],
            ['QNTUSDT', 'Quant'],
            ['ENSUSDT', 'Ethereum Name Service'],
            ['WUSDT', 'Wormhole'],
            ['ZROUSDT', 'LayerZero'],
            ['AXLUSDT', 'Axelar'],
            ['API3USDT', 'API3'],
            ['BANDUSDT', 'Band Protocol']
          ])
        )
      ),
      nar(
        'depin',
        sec(
          'DePIN and storage',
          b([
            ['FILUSDT', 'Filecoin'],
            ['ARUSDT', 'Arweave'],
            ['THETAUSDT', 'Theta Network'],
            ['IOTXUSDT', 'IoTeX'],
            ['AKT_USDT', 'Akash', 'gate'],
            ['LPTUSDT', 'Livepeer'],
            ['JASMYUSDT', 'JasmyCoin'],
            ['BTTCUSDT', 'BitTorrent']
          ])
        )
      ),
      nar(
        'pay',
        sec(
          'Payments and old guard',
          b([
            ['LTCUSDT', 'Litecoin'],
            ['BCHUSDT', 'Bitcoin Cash'],
            ['XLMUSDT', 'Stellar'],
            ['ETCUSDT', 'Ethereum Classic'],
            ['XMRUSD', 'Monero', 'kraken'],
            ['ZECUSDT', 'Zcash'],
            ['DASHUSDT', 'Dash']
          ])
        )
      ),
      nar(
        'cex',
        extra(
          'Exchange tokens',
          b([
            ['BNBUSDT', 'BNB'],
            ['OKB-USDT', 'OKB', 'okx'],
            ['CRO_USDT', 'Cronos', 'gate'],
            ['GT_USDT', 'GateToken', 'gate'],
            ['KCSUSDT', 'KuCoin Token', 'mexc']
          ])
        )
      ),
      extra(
        'Liquid staking and restaking',
        b([
          ['LDOUSDT', 'Lido'],
          ['EIGENUSDT', 'EigenLayer'],
          ['ETHFIUSDT', 'Ether.fi'],
          ['RPLUSDT', 'Rocket Pool'],
          ['SSVUSDT', 'SSV Network'],
          ['JTOUSDT', 'Jito']
        ])
      ),
      extra(
        'Derivatives and perps DEX',
        b([
          ['DYDXUSDT', 'dYdX'],
          ['GMXUSDT', 'GMX'],
          ['HYPEUSDT', 'Hyperliquid'],
          ['APEXUSDT', 'ApeX', 'mexc'],
          ['GNS_USDT', 'Gains Network', 'gate']
        ])
      ),
      extra(
        'Bitcoin ecosystem',
        b([
          ['STXUSDT', 'Stacks'],
          ['ORDIUSDT', 'ORDI'],
          ['1000SATSUSDT', '1000SATS'],
          ['RUNEUSDT', 'THORChain'],
          ['BBUSDT', 'BounceBit']
        ])
      )
    ]
  },
  {
    id: 'cryptoIndexes',
    label: 'Crypto indexes',
    about:
      'Market capitalisation indices computed by the app (source "Market caps", daily), plus ETH/BTC.',
    sections: [
      sec(
        'Total market',
        make('cryptocap', [
          ['TOTAL', 'Whole crypto market'],
          ['TOTAL2', 'Without bitcoin'],
          ['TOTAL3', 'Without bitcoin and ether'],
          ['OTHERS', 'Outside the ten biggest coins'],
          ['TOTALES', 'Without stablecoins'],
          ['TOTAL2ES', 'Without bitcoin and stablecoins'],
          ['TOTAL3ES', 'Without bitcoin, ether and stablecoins'],
          ['STABLE.C', 'Stablecoins']
        ])
      ),
      sec(
        'Dominance',
        make('cryptocap', [
          ['BTC.D', 'Bitcoin dominance (%)'],
          ['ETH.D', 'Ether dominance (%)'],
          ['SOL.D', 'Solana dominance (%)'],
          ['STABLE.C.D', 'Stablecoin dominance (%)'],
          ['OTHERS.D', 'Small caps dominance (%)'],
          ['TOTAL3ES.D', 'TOTAL3ES share of TOTAL (%)']
        ])
      ),
      sec(
        'Ratios',
        make('cryptocap', [
          ['ETHBTC', 'Ether in bitcoin'],
          ['TOTAL3ESBTC', 'TOTAL3ES in bitcoin caps'],
          ['OTHERSBTC', 'OTHERS in bitcoin caps']
        ])
      )
    ]
  },
  {
    id: 'macro',
    label: 'Macro',
    about: 'Rates, yield curve, liquidity, dollar, volatility and commodities.',
    sections: [
      sec(
        'US yields',
        make('macro', [
          ['US03M', '3-month Treasury'],
          ['US02Y', '2-year Treasury'],
          ['US05Y', '5-year Treasury'],
          ['US10Y', '10-year Treasury'],
          ['US30Y', '30-year Treasury'],
          ['US10Y02Y', '10y minus 2y spread'],
          ['USFFR', 'Fed funds rate']
        ])
      ),
      sec(
        'Liquidity',
        make('macro', [
          ['USM2', 'US M2'],
          ['USCBBS', 'Fed balance sheet'],
          ['USTGA', 'Treasury General Account'],
          ['USRRP', 'Reverse repo'],
          ['USNETLIQ', 'Fed net liquidity'],
          ['GLOBALM2', 'Global M2'],
          ['GLI', 'Global liquidity index'],
          ['EUM2', 'Euro area M2'],
          ['CAM2', 'Canada M2']
        ])
      ),
      sec(
        'Energy, spot prices',
        make('macro', [
          ['WTI', 'WTI crude oil'],
          ['BRENT', 'Brent crude oil'],
          ['NATGAS', 'Natural gas (Henry Hub)']
        ])
      ),
      sec(
        'Canada and euro area',
        make('macro', [
          ['CA02Y', 'Canada 2-year'],
          ['CA05Y', 'Canada 5-year'],
          ['CA10Y', 'Canada 10-year'],
          ['CA30Y', 'Canada long-term']
        ])
      ),
      extra(
        'Credit and risk appetite',
        y([
          ['HYG', 'High yield corporate'],
          ['LQD', 'Investment grade corporate'],
          ['JNK', 'High yield (SPDR)'],
          ['BKLN', 'Senior loans'],
          ['^SKEW', 'CBOE SKEW'],
          ['^VIX9D', 'VIX 9 days']
        ])
      ),
      extra(
        'More currencies',
        y([
          ['AUDUSD=X', 'AUD/USD'],
          ['USDCHF=X', 'USD/CHF'],
          ['USDCNY=X', 'USD/CNY'],
          ['USDMXN=X', 'USD/MXN'],
          ['USDBRL=X', 'USD/BRL'],
          ['NZDUSD=X', 'NZD/USD']
        ])
      ),
      extra(
        'Crypto benchmarks (Equities)',
        y([
          ['BTC-USD', 'Bitcoin'],
          ['ETH-USD', 'Ether'],
          ['IBIT', 'Bitcoin ETF (iShares)'],
          ['ETHA', 'Ether ETF (iShares)']
        ])
      ),
      sec(
        'Bond and rate markets (Equities)',
        y([
          ['^IRX', '13-week T-bill yield'],
          ['^FVX', '5-year yield'],
          ['^TNX', '10-year yield'],
          ['^TYX', '30-year yield'],
          ['ZN=F', '10-year note future'],
          ['ZB=F', '30-year bond future'],
          ['^MOVE', 'MOVE bond volatility index']
        ])
      ),
      sec(
        'Dollar and volatility',
        y([
          ['DX-Y.NYB', 'US dollar index (DXY)'],
          ['^VIX', 'VIX'],
          ['^VVIX', 'VIX of VIX'],
          ['^VIX3M', 'VIX 3 months'],
          ['EURUSD=X', 'EUR/USD'],
          ['USDJPY=X', 'USD/JPY'],
          ['USDCAD=X', 'USD/CAD'],
          ['GBPUSD=X', 'GBP/USD']
        ])
      ),
      sec(
        'Commodities',
        y([
          ['GC=F', 'Gold'],
          ['SI=F', 'Silver'],
          ['HG=F', 'Copper'],
          ['CL=F', 'WTI crude'],
          ['BZ=F', 'Brent crude'],
          ['NG=F', 'Natural gas'],
          ['ZW=F', 'Wheat'],
          ['ZC=F', 'Corn']
        ])
      )
    ]
  },
  {
    id: 'indices',
    label: 'World indices',
    about: 'Main stock indices around the world.',
    sections: [
      sec(
        'Americas',
        y([
          ['^GSPC', 'S&P 500'],
          ['^IXIC', 'Nasdaq Composite'],
          ['^NDX', 'Nasdaq 100'],
          ['^DJI', 'Dow Jones'],
          ['^RUT', 'Russell 2000'],
          ['^GSPTSE', 'S&P/TSX Composite'],
          ['^BVSP', 'Bovespa']
        ])
      ),
      sec(
        'Europe',
        y([
          ['^STOXX50E', 'Euro Stoxx 50'],
          ['^GDAXI', 'DAX'],
          ['^FCHI', 'CAC 40'],
          ['^FTSE', 'FTSE 100'],
          ['^IBEX', 'IBEX 35'],
          ['^SSMI', 'SMI']
        ])
      ),
      sec(
        'Asia-Pacific',
        y([
          ['^N225', 'Nikkei 225'],
          ['^HSI', 'Hang Seng'],
          ['000001.SS', 'Shanghai Composite'],
          ['^KS11', 'KOSPI'],
          ['^AXJO', 'ASX 200'],
          ['^BSESN', 'BSE Sensex']
        ])
      ),
      extra(
        'Europe, more',
        y([
          ['^AEX', 'AEX'],
          ['^BFX', 'BEL 20'],
          ['^OMXS30', 'OMX Stockholm 30'],
          ['^ATX', 'ATX'],
          ['^OSEAX', 'Oslo All-Share']
        ])
      ),
      extra(
        'Asia, more',
        y([
          ['^TWII', 'Taiwan Weighted'],
          ['^NSEI', 'Nifty 50'],
          ['^JKSE', 'Jakarta Composite'],
          ['^STI', 'Straits Times'],
          ['^NZ50', 'NZX 50']
        ])
      ),
      extra(
        'Middle East',
        y([
          ['^TA125.TA', 'Tel Aviv 125'],
          ['^TASI.SR', 'Tadawul All Share']
        ])
      )
    ]
  },
  {
    id: 'mega',
    label: 'Mega caps',
    about:
      'The largest listed companies: the Magnificent 7, the other US giants and the biggest foreign companies listed in the US.',
    sections: [
      sec(
        'Magnificent 7',
        y([
          ['AAPL', 'Apple'],
          ['MSFT', 'Microsoft'],
          ['NVDA', 'Nvidia'],
          ['GOOGL', 'Alphabet'],
          ['AMZN', 'Amazon'],
          ['META', 'Meta Platforms'],
          ['TSLA', 'Tesla']
        ])
      ),
      sec(
        'Other US mega caps',
        y([
          ['BRK-B', 'Berkshire Hathaway B'],
          ['AVGO', 'Broadcom'],
          ['LLY', 'Eli Lilly'],
          ['JPM', 'JPMorgan Chase'],
          ['V', 'Visa'],
          ['WMT', 'Walmart'],
          ['ORCL', 'Oracle'],
          ['NFLX', 'Netflix'],
          ['MA', 'Mastercard'],
          ['XOM', 'Exxon Mobil'],
          ['COST', 'Costco'],
          ['UNH', 'UnitedHealth'],
          ['JNJ', 'Johnson & Johnson'],
          ['HD', 'Home Depot'],
          ['PG', 'Procter & Gamble'],
          ['BAC', 'Bank of America']
        ])
      ),
      sec(
        'Foreign giants (US listing)',
        y([
          ['TSM', 'TSMC'],
          ['ASML', 'ASML'],
          ['NVO', 'Novo Nordisk'],
          ['SAP', 'SAP'],
          ['TM', 'Toyota'],
          ['AZN', 'AstraZeneca'],
          ['NVS', 'Novartis'],
          ['SHEL', 'Shell'],
          ['HSBC', 'HSBC'],
          ['BABA', 'Alibaba'],
          ['SONY', 'Sony'],
          ['SHOP', 'Shopify']
        ])
      ),
      extra(
        'Crypto-era giants',
        y([
          ['COIN', 'Coinbase Global'],
          ['MSTR', 'Strategy (MicroStrategy)'],
          ['HOOD', 'Robinhood'],
          ['PLTR', 'Palantir'],
          ['UBER', 'Uber'],
          ['ARM', 'Arm Holdings']
        ])
      )
    ]
  },
  {
    id: 'venues',
    label: 'Venues',
    about: 'Heavyweights of other exchanges (Equities symbols). Tick the venues you want.',
    venues: true,
    sections: [
      sec(
        'Toronto (TSX)',
        y([
          ['RY.TO', 'Royal Bank of Canada'],
          ['TD.TO', 'Toronto-Dominion'],
          ['SHOP.TO', 'Shopify'],
          ['ENB.TO', 'Enbridge'],
          ['CNQ.TO', 'Canadian Natural Resources'],
          ['CP.TO', 'Canadian Pacific Kansas City'],
          ['BN.TO', 'Brookfield'],
          ['BMO.TO', 'Bank of Montreal'],
          ['TRP.TO', 'TC Energy'],
          ['ATD.TO', 'Couche-Tard']
        ])
      ),
      extra(
        'London (LSE)',
        y([
          ['SHEL.L', 'Shell'],
          ['AZN.L', 'AstraZeneca'],
          ['HSBA.L', 'HSBC'],
          ['ULVR.L', 'Unilever'],
          ['BP.L', 'BP'],
          ['GSK.L', 'GSK'],
          ['RIO.L', 'Rio Tinto'],
          ['DGE.L', 'Diageo'],
          ['BATS.L', 'British American Tobacco'],
          ['LSEG.L', 'London Stock Exchange Group']
        ])
      ),
      extra(
        'Paris and Amsterdam (Euronext)',
        y([
          ['MC.PA', 'LVMH'],
          ['OR.PA', "L'Oréal"],
          ['TTE.PA', 'TotalEnergies'],
          ['SAN.PA', 'Sanofi'],
          ['AIR.PA', 'Airbus'],
          ['RMS.PA', 'Hermès'],
          ['ASML.AS', 'ASML'],
          ['INGA.AS', 'ING'],
          ['HEIA.AS', 'Heineken'],
          ['PRX.AS', 'Prosus']
        ])
      ),
      extra(
        'Frankfurt (Xetra)',
        y([
          ['SAP.DE', 'SAP'],
          ['SIE.DE', 'Siemens'],
          ['ALV.DE', 'Allianz'],
          ['DTE.DE', 'Deutsche Telekom'],
          ['MBG.DE', 'Mercedes-Benz'],
          ['BMW.DE', 'BMW'],
          ['BAS.DE', 'BASF'],
          ['ADS.DE', 'Adidas'],
          ['IFX.DE', 'Infineon'],
          ['MUV2.DE', 'Munich Re']
        ])
      ),
      extra(
        'Zurich (SIX)',
        y([
          ['NESN.SW', 'Nestlé'],
          ['ROP.SW', 'Roche'],
          ['NOVN.SW', 'Novartis'],
          ['UBSG.SW', 'UBS'],
          ['ZURN.SW', 'Zurich Insurance'],
          ['ABBN.SW', 'ABB'],
          ['SREN.SW', 'Swiss Re'],
          ['LONN.SW', 'Lonza']
        ])
      ),
      extra(
        'Tokyo (TSE)',
        y([
          ['7203.T', 'Toyota'],
          ['6758.T', 'Sony'],
          ['9984.T', 'SoftBank Group'],
          ['8306.T', 'Mitsubishi UFJ'],
          ['6861.T', 'Keyence'],
          ['9983.T', 'Fast Retailing'],
          ['6098.T', 'Recruit'],
          ['8035.T', 'Tokyo Electron'],
          ['7974.T', 'Nintendo'],
          ['6501.T', 'Hitachi']
        ])
      ),
      extra(
        'Hong Kong (HKEX)',
        y([
          ['0700.HK', 'Tencent'],
          ['9988.HK', 'Alibaba'],
          ['1299.HK', 'AIA'],
          ['0941.HK', 'China Mobile'],
          ['3690.HK', 'Meituan'],
          ['0005.HK', 'HSBC'],
          ['1810.HK', 'Xiaomi'],
          ['0939.HK', 'China Construction Bank'],
          ['2318.HK', 'Ping An'],
          ['9618.HK', 'JD.com']
        ])
      ),
      extra(
        'Sydney (ASX)',
        y([
          ['BHP.AX', 'BHP'],
          ['CBA.AX', 'Commonwealth Bank'],
          ['CSL.AX', 'CSL'],
          ['NAB.AX', 'National Australia Bank'],
          ['WBC.AX', 'Westpac'],
          ['ANZ.AX', 'ANZ'],
          ['FMG.AX', 'Fortescue'],
          ['WES.AX', 'Wesfarmers'],
          ['MQG.AX', 'Macquarie'],
          ['WDS.AX', 'Woodside']
        ])
      ),
      extra(
        'India (NSE)',
        y([
          ['RELIANCE.NS', 'Reliance Industries'],
          ['TCS.NS', 'Tata Consultancy'],
          ['HDFCBANK.NS', 'HDFC Bank'],
          ['INFY.NS', 'Infosys'],
          ['ICICIBANK.NS', 'ICICI Bank'],
          ['BHARTIARTL.NS', 'Bharti Airtel'],
          ['ITC.NS', 'ITC'],
          ['SBIN.NS', 'State Bank of India'],
          ['LT.NS', 'Larsen & Toubro'],
          ['HINDUNILVR.NS', 'Hindustan Unilever']
        ])
      ),
      extra(
        'Brazil (B3)',
        y([
          ['PETR4.SA', 'Petrobras'],
          ['VALE3.SA', 'Vale'],
          ['ITUB4.SA', 'Itaú Unibanco'],
          ['BBDC4.SA', 'Bradesco'],
          ['ABEV3.SA', 'Ambev'],
          ['B3SA3.SA', 'B3'],
          ['WEGE3.SA', 'WEG'],
          ['BBAS3.SA', 'Banco do Brasil'],
          ['RENT3.SA', 'Localiza'],
          ['SUZB3.SA', 'Suzano']
        ])
      ),
      extra(
        'Seoul (KRX)',
        y([
          ['005930.KS', 'Samsung Electronics'],
          ['000660.KS', 'SK Hynix'],
          ['373220.KS', 'LG Energy Solution'],
          ['207940.KS', 'Samsung Biologics'],
          ['005380.KS', 'Hyundai Motor'],
          ['000270.KS', 'Kia'],
          ['035420.KS', 'Naver'],
          ['051910.KS', 'LG Chem']
        ])
      )
    ]
  }
]

// The lists of this edition, without the tickers of a source it does not have
export const AUTO_LISTS = ALL_LISTS.filter((l) => kept(EDITION.autoLists, l.id)).map((l) => ({
  ...l,
  sections: l.sections
    .map((s) => ({
      ...s,
      title: sectionTitleHere(s.title),
      items: s.items.flatMap((it) => entryHere(it) ?? [])
    }))
    .filter((s) => s.items.length > 0)
}))

// Key of a category in the profile (pref 'autoSections': true = shown, false = hidden; absent = its default)
export const sectionKey = (list: AutoList, s: AutoSection): string => `${list.id}/${s.title}`
export const isSectionShown = (
  list: AutoList,
  s: AutoSection,
  prefs: Record<string, boolean>
): boolean => prefs[sectionKey(list, s)] ?? !s.extra
