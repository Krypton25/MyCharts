import type { OverviewTab, OverviewTile } from './marketOverview'

// Tiles of the Market overview, from the sources of this edition. No free source gives the indices themselves: contracts
// that follow a fund (live), or the fund of a country (daily), each said in the tooltip.
const BTC: OverviewTile = {
  symbol: 'BTCUSDT',
  providerId: 'binance',
  name: 'Bitcoin',
  about: 'Bitcoin against Tether (USDT) on Binance, trades around the clock.'
}
const WTI: OverviewTile = {
  symbol: 'CLUSDT',
  providerId: 'binancefutures',
  name: 'WTI crude',
  about:
    'West Texas Intermediate crude oil (USD per barrel): a contract that follows its price, at any hour.'
}
const GOLD: OverviewTile = {
  symbol: 'XAUUSDT',
  providerId: 'binancefutures',
  name: 'Gold',
  about: 'Gold (USD per troy ounce): a contract that follows its price, at any hour.'
}
const GAS: OverviewTile = {
  symbol: 'NATGASUSDT',
  providerId: 'binancefutures',
  name: 'Natural gas',
  about: 'US natural gas (USD per MMBtu): a contract that follows its price, at any hour.'
}
const EURUSD: OverviewTile = {
  symbol: 'EURUSD',
  providerId: 'ecb',
  name: 'EUR/USD',
  about: 'US dollars for one euro. Reference rate of the European Central Bank, one a day.'
}
const USDJPY: OverviewTile = {
  symbol: 'USDJPY',
  providerId: 'ecb',
  name: 'USD/JPY',
  about: 'Japanese yen for one US dollar. Reference rate of the European Central Bank, one a day.'
}
const USDGBP: OverviewTile = {
  symbol: 'USDGBP',
  providerId: 'ecb',
  name: 'USD/GBP',
  about: 'British pounds for one US dollar. Reference rate of the European Central Bank, one a day.'
}

export const ALL_TABS: OverviewTab[] = [
  {
    id: 'us',
    label: 'US',
    tiles: [
      {
        symbol: 'SPYUSDT',
        providerId: 'binancefutures',
        name: 'S&P 500 (SPY)',
        about:
          'The 500 largest US companies, weighted by market value. A contract that follows its price, at any hour, not the fund itself.'
      },
      {
        symbol: 'QQQUSDT',
        providerId: 'binancefutures',
        name: 'Nasdaq 100 (QQQ)',
        about:
          'The 100 largest companies of the Nasdaq, tech heavy. A contract that follows its price, at any hour, not the fund itself.'
      },
      {
        symbol: 'IWMUSDT',
        providerId: 'binancefutures',
        name: 'Russell 2000 (IWM)',
        about:
          '2,000 small US companies: the pulse of the domestic economy. A contract that follows its price, at any hour, not the fund itself.'
      },
      {
        symbol: 'DIA',
        providerId: 'iex',
        name: 'Dow Jones (DIA)',
        about:
          '30 large US blue chips, weighted by share price. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'SMHUSDT',
        providerId: 'binancefutures',
        name: 'Chips (SMH)',
        about:
          'The largest makers of semiconductors. A contract that follows its price, at any hour, not the fund itself.'
      },
      GOLD,
      BTC,
      WTI
    ]
  },
  {
    id: 'canada',
    label: 'Canada',
    tiles: [
      {
        symbol: 'EWC',
        providerId: 'iex',
        name: 'Canada (EWC)',
        about:
          'About 85 large and mid-size Canadian companies. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'BBCA',
        providerId: 'iex',
        name: 'Canada (BBCA)',
        about:
          'Large and mid-size Canadian companies, another index. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'CADUSD',
        providerId: 'ecb',
        name: 'CAD/USD',
        about:
          'US dollars for one Canadian dollar. Reference rate of the European Central Bank, one a day.'
      },
      {
        symbol: 'EURCAD',
        providerId: 'ecb',
        name: 'EUR/CAD',
        about:
          'Canadian dollars for one euro. Reference rate of the European Central Bank, one a day.'
      },
      WTI,
      GOLD
    ]
  },
  {
    id: 'europe',
    label: 'Europe',
    tiles: [
      {
        symbol: 'VGK',
        providerId: 'iex',
        name: 'Europe (VGK)',
        about:
          'About 1,300 companies of the developed European countries. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'FEZ',
        providerId: 'iex',
        name: 'Euro Stoxx 50 (FEZ)',
        about:
          'The 50 largest companies of the euro zone. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'EWU',
        providerId: 'iex',
        name: 'United Kingdom (EWU)',
        about:
          'Large and mid-size companies of the United Kingdom. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'EWG',
        providerId: 'iex',
        name: 'Germany (EWG)',
        about:
          'Large and mid-size German companies. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'EWQ',
        providerId: 'iex',
        name: 'France (EWQ)',
        about:
          'Large and mid-size French companies. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'EWL',
        providerId: 'iex',
        name: 'Switzerland (EWL)',
        about:
          'Large and mid-size Swiss companies. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'EWP',
        providerId: 'iex',
        name: 'Spain (EWP)',
        about:
          'Large and mid-size Spanish companies. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'EWI',
        providerId: 'iex',
        name: 'Italy (EWI)',
        about:
          'Large and mid-size Italian companies. Fund traded in the US, in dollars: daily, the day after.'
      },
      EURUSD,
      USDGBP
    ]
  },
  {
    id: 'asia',
    label: 'Asia',
    tiles: [
      {
        symbol: 'EWJUSDT',
        providerId: 'binancefutures',
        name: 'Japan (EWJ)',
        about:
          'Large and mid-size Japanese companies. A contract that follows its price, at any hour, not the fund itself.'
      },
      {
        symbol: 'EWYUSDT',
        providerId: 'binancefutures',
        name: 'South Korea (EWY)',
        about:
          'Large and mid-size Korean companies. A contract that follows its price, at any hour, not the fund itself.'
      },
      {
        symbol: 'EWTUSDT',
        providerId: 'binancefutures',
        name: 'Taiwan (EWT)',
        about:
          'Large and mid-size companies of Taiwan, chips first. A contract that follows its price, at any hour, not the fund itself.'
      },
      {
        symbol: 'FXI',
        providerId: 'iex',
        name: 'China (FXI)',
        about:
          'The 50 largest Chinese companies listed in Hong Kong. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'INDA',
        providerId: 'iex',
        name: 'India (INDA)',
        about:
          'Large and mid-size Indian companies. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'EWH',
        providerId: 'iex',
        name: 'Hong Kong (EWH)',
        about:
          'Large and mid-size companies of Hong Kong. Fund traded in the US, in dollars: daily, the day after.'
      },
      {
        symbol: 'EWA',
        providerId: 'iex',
        name: 'Australia (EWA)',
        about:
          'Large and mid-size Australian companies. Fund traded in the US, in dollars: daily, the day after.'
      },
      USDJPY
    ]
  },
  { id: 'crypto', label: 'Crypto', tiles: [BTC] },
  {
    id: 'commodities',
    label: 'Commodities',
    tiles: [
      WTI,
      {
        symbol: 'BZUSDT',
        providerId: 'binancefutures',
        name: 'Brent',
        about:
          'Brent crude oil (USD per barrel), the world benchmark: a contract that follows its price, at any hour.'
      },
      GOLD,
      {
        symbol: 'XAGUSDT',
        providerId: 'binancefutures',
        name: 'Silver',
        about: 'Silver (USD per troy ounce): a contract that follows its price, at any hour.'
      },
      {
        symbol: 'COPPERUSDT',
        providerId: 'binancefutures',
        name: 'Copper',
        about:
          'Copper (USD per pound), an economic barometer: a contract that follows its price, at any hour.'
      },
      GAS,
      {
        symbol: 'XPTUSDT',
        providerId: 'binancefutures',
        name: 'Platinum',
        about: 'Platinum (USD per troy ounce): a contract that follows its price, at any hour.'
      },
      {
        symbol: 'XPDUSDT',
        providerId: 'binancefutures',
        name: 'Palladium',
        about: 'Palladium (USD per troy ounce): a contract that follows its price, at any hour.'
      }
    ]
  },
  {
    id: 'currencies',
    label: 'Currencies',
    tiles: [
      EURUSD,
      USDJPY,
      USDGBP,
      {
        symbol: 'USDCAD',
        providerId: 'ecb',
        name: 'USD/CAD',
        about:
          'Canadian dollars for one US dollar. Reference rate of the European Central Bank, one a day.'
      },
      {
        symbol: 'USDAUD',
        providerId: 'ecb',
        name: 'USD/AUD',
        about:
          'Australian dollars for one US dollar. Reference rate of the European Central Bank, one a day.'
      },
      {
        symbol: 'USDCHF',
        providerId: 'ecb',
        name: 'USD/CHF',
        about:
          'Swiss francs for one US dollar. Reference rate of the European Central Bank, one a day.'
      },
      {
        symbol: 'USDCNY',
        providerId: 'ecb',
        name: 'USD/CNY',
        about:
          'Chinese yuan for one US dollar. Reference rate of the European Central Bank, one a day.'
      },
      {
        symbol: 'USDMXN',
        providerId: 'ecb',
        name: 'USD/MXN',
        about:
          'Mexican pesos for one US dollar. Reference rate of the European Central Bank, one a day.'
      }
    ]
  }
]
