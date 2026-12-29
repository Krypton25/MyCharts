import type { SourceDoc } from './providerDocs'

// The sources only this edition describes this way
export const EDITION_DOCS: SourceDoc[] = [
  {
    id: 'edgar',
    name: 'SEC EDGAR',
    gives:
      'Results of the US companies for ten years, from their own filings: earnings per share, revenue, net income, net margin. Options > Strategies: dates and times of the past earnings releases. Shares outstanding, for the market values, P/E and P/S; dividends; list of the documents filed; days of the results on the chart, and the next one expected in the Calendar.',
    limits:
      'Public, no key. Reported (GAAP) figures only, no estimate; companies that file in the United States only. The fourth quarter is the year minus its first three quarters. Earnings per share are adjusted for the splits known to the app. Market value: shares of the last report times the last close; none for the foreign companies that report once a year. The next results are expected a year after those of the same quarter: the company sets the real day.',
    key: 'none',
    group: 'stocks'
  },
  {
    id: 'calendar',
    name: 'Economic calendar and news',
    gives:
      'Dates of the releases: US Bureau of Labor Statistics, Bureau of Economic Analysis, Census Bureau, Eurostat, and the decisions of five central banks. News: releases of the Federal Reserve, SEC, BEA, CFTC, Bank of Canada, Statistics Canada, European Central Bank, Bank of England and Bank of Japan.',
    limits:
      'Public, no key. Dates and hours only: neither forecasts nor released values. The dates of the BLS and of the central banks come with the app, for the year 2027.',
    key: 'none',
    group: 'other'
  },
  {
    id: 'macro',
    name: 'Macro series',
    gives:
      'Money supply, central bank balance sheets, policy rates, yields and yield curves (US, euro area, UK, Japan, Canada), euro area inflation, spot oil and natural gas (WTI, BRENT, NATGAS), global liquidity (GLI, GLOBALM2). Feeds the Macro analysis panel, with the coming decisions of the central banks and the recession risk.',
    limits:
      'From their publishers: US Treasury (with FiscalData), New York Fed, Federal Reserve Board, Bureau of Labor Statistics, ECB data portal, Deutsche Bundesbank, Eurostat, Bank of England, Bank of Japan, Japan Ministry of Finance, Bank of Canada, OECD, US Energy Information Administration (oil and gas), US Department of Labor (weekly claims). Free public files, no key, daily to monthly points, updated with a delay. The federal funds rate starts in 2016. GLI, GLOBALM2, net liquidity, spreads, the Sahm rule and the Buffett indicator (financial accounts Z.1) are calculated by the app. Slow servers: the app waits up to 60 s and tries three times.',
    key: 'none',
    group: 'other'
  },
  {
    id: 'cryptocap',
    name: 'Crypto market caps',
    gives:
      'TOTAL, TOTAL2, TOTAL3, BTC.D… built by the app from the market cap of 200 coins. Also feeds the market cap columns of the watchlists and the alt season index.',
    limits:
      'Coin Metrics community API (coinmetrics.io, data under CC BY-NC 4.0: non-commercial use), no key. One value a day since June 2019, published a day late; the day under way is the supply times the price on Binance. About half a minute the first time. Fully diluted value: only the main coins whose maximum supply is known.',
    key: 'none',
    group: 'crypto'
  },
  {
    id: 'sentiment',
    name: 'Crypto Fear & Greed Index',
    gives: 'Sentiment of the crypto market, one value a day. Source: alternative.me.',
    limits: 'Public, no key.',
    key: 'none',
    group: 'crypto'
  }
]
