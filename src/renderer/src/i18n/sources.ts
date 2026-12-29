// Every text that names a source of data (the same keys as the file it replaces)
export const sources = {
  // appearance
  apEventLabelsHint:
    'Letters on one line just above the volume: S for a split of the shares, E for the day a company published its results (US stocks, SEC filings), C for economic calendar events (daily and shorter timeframes). Click a letter for the details.',
  // bitcoin
  bookAttribution:
    'Spot book of Binance (USDT), public data. Depth beyond what the exchange publishes is missing from the sums.',
  capDisclaimer: 'Worked out here from the 200 biggest coins: realistic, but home-made figures.',
  capSubTotals: 'Capitalization in dollars of a slice of the market, daily since June 2019',
  capSubDominance: 'Share of TOTAL in %, daily since June 2019',
  capSubRatios: 'One slice divided by another: who is leading, daily since June 2019',
  capAbout:
    'Built here from the 200 biggest coins of today: the market cap Coin Metrics publishes for each day (coinmetrics.io, data under CC BY-NC 4.0), and for today its supply times the live price on Binance. History from June 2019. An aggregate is the sum of its members: big coins of the past that are gone today are missing from the old levels, which are indicative. One value a day, so the wicks are only the open and the close. Add .D for a share of TOTAL, or BTC to measure in bitcoin.',
  ocCycleHelp:
    'Each line is one four-year cycle, drawn from its halving (day 0) to the next one (day 1460), all on the same scale so they overlay. The vertical marks are years 1, 2 and 3. A line that only covers part of the box is a cycle the source has no older data for.',
  ocDomInfo: 'Share of the 200 biggest coins, the ones of the Caps tab.',
  ocQuotaTip: 'The series come from sources without a strict limit.',
  ocSourcesTip:
    'Sources, free and without a key: Bitview (bitview.space, data under CC BY 4.0: price, valuation, holders, mining, fees, state of the network), Coin Metrics (coinmetrics.io, data under CC BY-NC 4.0: market caps, stablecoins, coins on the exchanges), Binance (futures, funding, spot, ETHBTC), Bitstamp (dollar premium) and alternative.me (Crypto Fear & Greed Index).',
  ocPriceInfo: 'Live price, read at the time shown at the top of the panel.',
  capFilling: 'Updating… market caps from Coin Metrics {done}/{total}',
  capCheckTip: 'The totals of the moment, and the button to rebuild them',
  capCheckTitle: 'The totals',
  capCheckAbout1: 'The total sums the 200 biggest coins, without the wrapped and staked copies.',
  capCoverage: 'The total covers {pct}% of the market.',
  altChkTip:
    'Six classic conditions of an altcoin season. All six together = altcoin season; four or five = getting close. Sources: Coin Metrics (market caps), Binance (prices, moves and volumes of the day) and alternative.me (fear and greed). Stablecoins and wrapped or staked copies are not counted as altcoins.',
  altChkBtcDomTip: "Bitcoin's share of the market cap of the 200 biggest coins.",
  ocQuotaLine: 'Requests: {used}/{cap} today · {n} series waiting',
  ocQuotaWait: 'Waiting for the source',
  ocExchNetflowTip:
    'Coins sent to exchanges minus coins withdrawn on the last complete day (Coin Metrics). Green = net outflow.',
  ocDtOnchainValInfo:
    'Realized price, holder prices, CVDD and balanced price: Bitview (bitview.space, data under CC BY 4.0, creativecommons.org/licenses/by/4.0), back to 2010.',
  ocDtSupplyInfo:
    'Long and short-term holder supply, and their change over 30 days in the lower pane. Source: Bitview (bitview.space, data under CC BY 4.0, creativecommons.org/licenses/by/4.0).',
  ocDtExchangeInfo:
    'Coins held on the exchanges and the daily netflow (in − out) in the lower pane; inflow and outflow can be shown. Source: Coin Metrics (coinmetrics.io, data under CC BY-NC 4.0).',
  ocDtHashInfo:
    'Hashrate (right axis) and difficulty (left axis), full history; the lower pane is the average block time of each difficulty period (10 min line).',
  ocDtMempoolInfo:
    'Size of the waiting transactions, fee rates of the blocks and fees per block in the lower pane.',
  ocDtStablesInfo:
    'USD stablecoins among the 200 biggest coins and their 30-day net issuance in the lower pane; the stablecoin supply ratio can be shown there too. Source: Coin Metrics (coinmetrics.io, data under CC BY-NC 4.0), since June 2019.',
  // chart
  gexTip: 'Net gamma exposure, from the option chains of US stocks and funds.',
  gexUnsupported: 'GEX: only US stocks and funds have option chains.',
  gexAbout: 'Gamma exposure: where option dealers must buy or sell to stay hedged.',
  curNote:
    'Reference rates of the European Central Bank (one a day, crossed through the US dollar by the app); coins at their Binance price. Drawings and alerts keep the prices of the original currency.',
  rfTip:
    'Refresh rate. “Live” uses the fastest rate the source allows (for example 1 s for Binance). Performance mode ⚡ slows Live down (Settings > System > Performance). Open/close refreshes at the market open and close (stocks 9:30 and 16:00 New York, crypto 00:00 UTC).',
  rfDailyOnly: 'This list has one set of figures a day: the intraday rates are off.',
  rfStockNote: 'Slower on this source, to limit requests',
  rfStockNoteChart: 'Slower on this source, to limit requests',
  extBtnTip: 'Extended session: pre-market and after-hours bars',
  // cycles
  cyDtProfitLossInfo:
    'Share of all the bitcoins whose last move was at a lower (profit) or higher (loss) price than today; the price is in log on the left. The two lines cross at 50%: in the bear markets that crossing came near the bottoms, while a share in profit of 95% and more goes with new records. Coins lost for good count as in profit, so the loss side is understated. Source: Bitview (bitview.space, data under CC BY 4.0, creativecommons.org/licenses/by/4.0).',
  // macro
  calEconomicTip:
    'Economic releases and central bank decisions, on the dates their publishers give. Can be shown together with the earnings.',
  calWeeks:
    'From the schedules of the publishers: US Bureau of Labor Statistics, Bureau of Economic Analysis, Census Bureau, Eurostat and five central banks. Dates and hours only, without forecasts or released values.',
  calEarningsHint:
    'Next results of the US stocks in your watchlists, and of the one on the chart: expected a year after those of the same quarter (SEC filings), the company announces the exact day itself.',
  calNoStock: 'No US stock in your watchlists yet.',
  // settings
  termsNotice:
    'Prices and data come from outside services: exchanges, central banks, public bodies. Each has its own terms and may stop. By using this data you accept them.',
  sixInfo:
    'The list of symbols of your sources, kept on this computer, downloaded by itself in the background after the first launch. The search answers from it as you type, then adds what the sources find online. The results you have already seen are remembered.',
  setPerformanceHint:
    'Lighter on older computers: “Live” goes slower in each place (table below), indicators recomputed on the whole history take a smaller share of the processor, and the charts check their axis and labels less often. Refresh rates slower than Live are never changed. A source never goes faster than its limit. Also the ⚡ button at the top.',
  setExtended: 'Pre-market and after-hours',
  setExtendedHint:
    'Pre-market and after-hours bars on intraday timeframes, for the sources that give them.',
  aboutSources:
    'Binance, Hyperliquid, IEX, the European Central Bank and others, with their limits listed in Market data.',
  fredNote: 'Not used by this app.',
  srcFredKey: 'The public files of this source did not answer: try again later.',
  stAutoProtectTip:
    'On: the automatic cleanup never deletes a series holding bars older than what its source still sends, since they could not be downloaded again. Off: they are trimmed like the others. Reset and deleting by hand still remove them.',
  stCapsInfo:
    'Some series are computed in the app from other data: market cap indices (from the cap of each coin), macro composites and the formula symbols. If one looks wrong, recompute them: their stored bars are dropped and worked out again from the raw data. The market cap histories are downloaded again from Coin Metrics, which takes about half a minute.',
  keysExplain5:
    'Without any key everything else works: Binance, Hyperliquid, IEX and the other free sources need none.',
  // tabs
  logoCreditCoins: 'Bitcoin data: Bitview (CC BY 4.0) · Market caps: Coin Metrics (CC BY-NC 4.0)',
  // trading
  alSymbolsTip:
    'A watchlist: every ticker in it is examined (as it is at each check, so tickers added later count too), each on every chosen timeframe. Each ticker fires on its own. 300 ticker × timeframe pairs at most per alert. On sources with tight free limits (Twelve Data), a list of more than 20 pairs is checked more slowly.',
  alHintLive:
    'Refresh rate: one request per check for each such alert. A source never goes below its own free limit (Twelve Data 1 min); the alert loop itself looks every 5 s.',
  alEarningsHint:
    'Fires once for each results date of this stock when it comes within that many days (expected dates, a year after the same quarter). Checked every hour.',
  alMetricTip:
    'The same figures as the watchlist columns: the day, the hour (crypto only), 7 and 30 days. Market cap is in dollars (1.5T, 800B, 250M are understood). Checked about once a minute; the first check only remembers the value.',
  // watchlist
  scrSourceTip:
    'For US stocks, every one traded at the last session on IEX (price, volume and market value from the SEC reports). For crypto the source ranks the whole market. A watchlist can be scanned too, through its quotes.',
  optSource: 'Alpaca, with your own free key.',
  tdOnlyStock: 'Results are only published for US companies.',
  tdEpsAdjusted: 'Adjusted',
  tdIncSourceStock: 'Other',
  tdShortTip:
    'Short interest is reported twice a month (FINRA), about 10 days after the settlement date.',
  tdCoinCapTip: 'Market cap: live price × supply (Coin Metrics, the day before).',
  tdCoinVolumeTip: 'Traded over the last 24 hours against USDT on Binance.',
  tdCoinMaxTip:
    'The most tokens that can ever exist, for the main coins whose rules set one. Unknown for the others.',
  tdCoinSource: 'Prices: Binance · Market caps: Coin Metrics (CC BY-NC 4.0)',
  hotTip:
    'One request per market: Binance returns every pair at once, the US stocks are those of the last session on IEX, the currencies the reference rates of the European Central Bank. Nothing is downloaded symbol by symbol. The same list is asked again at most every 20 s.',
  hotRegionTip: 'Market of the international stocks',
  autoFailedFredTip:
    'The publisher of these series (US Treasury, New York Fed, Federal Reserve Board) did not answer. They come back by themselves at a later refresh.',
  scrSlowConfirm:
    'Slow mode: {n} symbols will go through the indicator filters, {downloads} candle series downloaded at most ({stored} are already stored). Roughly {min} min.\n\nNarrow the quote filters (average volume, price) first when you can.',
  mnSource:
    'Releases of the public bodies themselves, the first to publish: Federal Reserve, SEC, BEA, CFTC, Bank of Canada, Statistics Canada, European Central Bank, Bank of England, Bank of Japan. The titles of the press are found by the GDELT Project. Click a title to read it on the site of its publisher.',
  valSource:
    'Bar: cheap → expensive against its own history. Source: financial accounts of the Federal Reserve (Z.1), carried to today with the S&P 500 fund SPY.',
  cbOddsInfo: 'What traders bet: the price of each outcome read as a probability.',
  ratSource: 'Computed by the app; click opens the ratio on the chart.',
  fxNoData: 'No currency data (the source did not answer).',
  dxySumTip: 'Sum of the contributions: the move of the index rebuilt from its six currencies.',
  dxySource:
    'Basket: EUR 57.6%, JPY 13.6%, GBP 11.9%, CAD 9.1%, SEK 4.2%, CHF 3.6%. Worked out by the app from the reference rates of the European Central Bank, one a day.',
  rotBtcShareTip:
    'Bitcoin market cap / the coins of the table without stablecoins and wrapped coins.',
  rotSource:
    "Market-cap weighted move of each narrative against bitcoin's. Sources: Binance (prices), Coin Metrics (market caps).",
  levFundingTip:
    'Funding rate of the last period, annualized (Binance). Positive: longs pay shorts. About 10%/yr is the usual base; far above, longs are crowded.',
  levOiTip: 'Open interest in USD, Binance.',
  levSource:
    'Binance public API; ALTS = median funding and total open interest of the 20 other perpetuals most traded over 24 hours.',
  hmCoinSize: 'Market value',
  hmCryptoLegend: 'Size: √ market cap · Color: move',
  ocTop10: 'Top 10',
  ocIntroMarket:
    'The whole crypto market: size, dominance, sentiment and the 10 largest coins traded on Binance (stablecoins left out).',
  ocCoinRank: '{name} ({symbol}) against Tether on Binance. Rank by market cap (Coin Metrics).',
  capCheckRef: 'Reference',
  hmCap: 'Market value',
  hmLegend: 'Size: market value · Color: last session',
  hmTraded: 'Traded a day on IEX',
  hmTradedLegend: 'Size: √ value traded on IEX · Color: last session',
  hmNoData: 'No figures for these stocks right now.',
  dxyTitle: 'US dollar against six currencies',
  moToggle: 'Market overview: stocks, crypto, commodities and currencies'
}
