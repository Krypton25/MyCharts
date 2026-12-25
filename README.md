# MyCharts

A crypto-first charting app for Windows 11, built to feel like a full charting platform while keeping everything on your own
computer. No account, no cloud, no telemetry: market data comes from free sources, is cached locally, and the app keeps
working offline with what it has. Coins first, and US stocks, indices, metals and energy too. Free software (AGPL-3.0), without ads.

macOS and Linux versions are **experimental**: they are built from the same code but have not been tried on real machines yet.

![A daily bitcoin chart with its indicators, and a watchlist](docs/images/chart.png)

| Bitcoin | Rates and the economy | Screener |
| --- | --- | --- |
| ![Bitcoin panel](docs/images/bitcoin.png) | ![Macro panel](docs/images/macro.png) | ![Screener](docs/images/screener.png) |

## What it is not

- **Not a broker, and no real orders.** MyCharts never sends an order anywhere. Paper trading, backtests and option
  strategies are simulations.
- **Not financial advice.** Indicators, signals, scores, patterns and backtests are tools to study a chart. They can be
  wrong, late or incomplete, and past results say nothing certain about the next ones. Decisions and their consequences are yours.
- **Not a real-time terminal.** There is no tick-by-tick feed: Live mode asks the sources again at regular times. Without a
  key, the daily candles of US stocks come during the next night.
- **Not guaranteed to keep every source.** The app depends on free public services, which can change their terms or stop.
- **Not an online service.** Nobody runs a server for you, and nobody can recover your data: from time to time, export
  your profile (Settings > System > Profile) or copy the whole data folder (see _Install_). The backup of Settings > Database covers the market data only.

## What makes it different

- **Works out of the box, without any key.** Coins, spot and perpetual contracts, with their full history; contracts that follow
  US stocks, indices, metals and energy, live and at any hour; daily candles of thousands of US stocks and funds since
  September 2022. With a free key of your own, Alpaca and Twelve Data add more history and shorter timeframes. See
  [Data and terms](#data-and-terms).
- **Pine Script, JavaScript and TypeScript.** Indicators are written in Pine Script and run as is (PineTS), no translation step into
  another language. They can also be written in JavaScript or TypeScript with the same functions (`ta.sma`, `plot`, `input.int`,
  `label.new`...). Both share the editor (highlighting, completion), versions, the library of built-in scripts and the console.
  Scripts run in a separate process, without access to your files or the internet.
- **A screener that reads any indicator, yours included.** Beyond the usual filters (price, change, volume, RSI, MACD,
  divergences, chart patterns), a scan can look for the signal of **any script of the library, built-in or written by you**,
  with no code to add: a line that is drawn or not (an active gap, a supertrend side), a line above, below or crossing a level,
  the close or another line, an `alertcondition()` that fired, or **the background colour the indicator paints**, picked by
  colour as seen on the chart (a red zone that appears, a green zone that ends), all within the last N bars. Results fill in
  while the scan runs and can be saved as screens.
- **A strategy tester with automatic parameter optimization.** Backtest a Pine Script strategy, or build one **without code**
  from entry and exit conditions (price against a moving average or a breakout level, RSI, MACD, the signal of any indicator),
  each on its own timeframe: enter on daily bars, exit on weekly ones. The report covers net profit, drawdown, win rate,
  profit factor, Sharpe and the trades marked on the chart. The **Optimize** tab then runs every combination of one or two
  settings and shows the results as a heatmap, so the best settings are easy to spot. One click applies them.
- **Auto drawings on the chart.** One button draws what the app finds by itself: Fibonacci levels, harmonic patterns, gaps and
  chart patterns (head and shoulders, tops and bottoms, triangles, wedges, flags, cup and handle) and divergences.
- **A backtest for the patterns themselves.** Harmonics, chart patterns, candles, gaps, Fibonacci levels and divergences are
  tested on the symbol and timeframes you choose, with your own stops and targets, to see how each one really did. A **Seasonality** tab shows how a symbol did by month,
  quarter and period of the year, next to other tickers.
- **Alerts on a whole watchlist.** One alert can follow every ticker of a list, on several timeframes: indicator lines,
  signals, patterns. Each ticker fires on its own.
- **Bar replay.** Go back in time and play the chart bar by bar; indicators and auto drawings only see the bars played.
- **Watchlists, yours and ready-made.** Your own lists with sections, colours and columns (market cap and fully diluted value of the
  coins and of the US companies included), next to built-in lists: sectors, funds, world markets, coins by narrative.
- **US stocks without a key.** The gainers, losers and most active of the last session, a screener over every one of them, market
  value, P/E, dividend, ten years of results and the documents each company filed with the SEC.
- **Calendar and official news.** The coming US and euro area releases, central bank decisions and expected results of your
  stocks, and the press releases of nine public bodies, first-hand.
- **The whole market at a glance.** The Market overview has one tab for crypto and one each for the United States, Canada, Europe, Asia,
  commodities and currencies, with heat maps, ratios and the strength of the currencies.
- **Crypto market caps.** TOTAL, TOTAL2, TOTAL3, the dominances (BTC.D, ETH.D, stablecoins) and the alt season index, built by the
  app from the 200 biggest coins and charted like any symbol.
- **A trading course inside the app.** The Trading Education panel goes from market basics to macro, with short lessons,
  drawings, two levels and a glossary.
- **One simple workspace, kept your way.** A single window (chart, toolbars, side panels) that splits into a grid when you want
  several charts. Profiles keep separate setups, and templates save indicators, grids, drawing styles and the whole
  look of the charts. Several sets of tabs can be kept and switched.
- **Runs at the pace you choose.** The refresh rate is adjustable, from live to once a day, and a performance mode lightens the
  work on slower computers.
- **The same app on your phone or another computer.** The PC can serve the full interface to a web browser over your home
  network or Tailscale, with a token: charts, indicators, drawings (with a finger too) and watchlists, with a phone layout on
  small screens. See [docs/remote-access.md](docs/remote-access.md). Anyone holding the token can run scripts on the PC, so
  keep it private.
- **Bitcoin from the inside.** A panel with more than forty series of the network and of the holders since 2010 (realized price, MVRV,
  profit and loss, hashrate, fees), cycle models, leverage, funding, order books, stablecoins and coins on the exchanges, with a few words on how to read each.
- **Rates and the economy.** The Macro panel draws the yield curves of five regions on the dates you choose, the next decisions of
  their central banks, recession signals and the liquidity series, straight from the central banks and treasuries.

It also has drawings (lines, channels, Fibonacci, patterns, positions, shapes, stamps, images...),
paper trading and a screener.

## Install

Installers are attached to the releases of this repository. They are **not code signed** (a certificate costs money every
year), so each system warns you the first time. Only download them from this repository's releases page.

- **Windows 11** (`MyCharts-…-setup.exe`): SmartScreen says « Windows protected your PC ». Press _More info_, then _Run
  anyway_. No administrator rights are needed.
- **macOS** (`.dmg`, Apple silicon and Intel, _experimental_): the first launch is refused. Open System Settings →
  _Privacy & Security_ and press _Open Anyway_, or run `xattr -cr /Applications/MyCharts-public.app`.
- **Linux** (`AppImage`, `deb`, `tar.gz`, _experimental_): make the AppImage executable
  (`chmod +x MyCharts-*.AppImage`). If it does not start, try the `deb` or the `tar.gz`. Without a system keyring, API keys and the
  server token are stored in plain text in the data folder.

On Windows, the uninstaller asks whether to erase your data too, and keeps it unless you say yes. To remove it yourself,
delete the data folder after uninstalling: `%APPDATA%\MyCharts-public` on Windows,
`~/Library/Application Support/MyCharts-public` on macOS, `~/.config/MyCharts-public` on Linux.

## Run from source

Requirements: Node.js 24, npm 11 (Windows 11, macOS or Linux).

```bash
npm install
npm run dev          # development app
npm run build:win    # Windows installer (on Windows)
npm run build:mac    # macOS dmg, Apple silicon and Intel (on a Mac)
npm run build:linux  # Linux AppImage, deb and tar.gz (on Linux)
```

Each system builds its own installers. From Windows, `npm run build:linux:onwin` also makes a Linux `tar.gz`, but
Windows cannot store the Unix "executable" mark: after extracting it on Linux, run
`chmod +x mycharts chrome_crashpad_handler`, then start it with `./mycharts --no-sandbox`.

**All three at once**: pushing a version tag (`git tag v3.96`, `git push origin v3.96`) makes GitHub Actions build the
Windows, macOS and Linux installers on its own machines and attach them to a draft release
(`.github/workflows/release.yml`); the _Run workflow_ button of the Actions tab builds them without a release.

How the installers behave on a first launch: see _Install_ above.

Contributions: [CONTRIBUTING.md](CONTRIBUTING.md). A security problem: [SECURITY.md](SECURITY.md), never a public issue.

## Licence

MyCharts is free software under the [GNU AGPL-3.0](LICENSE) (it runs scripts with [PineTS](https://github.com/LuxAlgo/PineTS),
AGPL-3.0). Charts by [TradingView Lightweight Charts™](https://www.tradingview.com/) (Apache-2.0), editor by Monaco (MIT).
The licences of every shipped library are in `resources/third-party-licenses.txt`, written by
`node tools/third-party-licenses.mjs` (run it again after adding or updating a dependency). The included scripts of the
NS suite are under the [Mozilla Public License 2.0](https://mozilla.org/MPL/2.0/), as their first lines say. The name of the app is
written in Lexend (SIL Open Font License, `resources/fonts/OFL.txt`).

## Trademarks

MyCharts is an independent project. It can run scripts written in Pine Script® and uses the open-source Lightweight Charts™
library, but it is not affiliated with, endorsed by, or sponsored by TradingView, Inc. TradingView®, Pine Script® and
Lightweight Charts™ are trademarks of TradingView, Inc. All other trademarks belong to their respective owners.

## Data and terms

The licence of the code does not cover the data. Each source has its own terms, shown with its limits in Settings > Market
data and credited in Settings > About. The app only reads public or free endpoints, **from your own computer and for your own use**:

- coins and contracts: the public market data of [Binance](https://www.binance.com/) (CC BY-NC-SA 4.0: non-commercial) and of
  [Hyperliquid](https://hyperliquid.xyz/). A contract on a stock, an index or a metal follows its price: it is not the share itself;
- US stocks and funds, daily: Data provided for free by IEX. By accessing or using IEX Historical Data, you agree to the
  [IEX Historical Data Terms of Use](https://www.iex.io/legal/hist-data-terms). These are the trades of one exchange, a few
  percent of the volume. They are prepared in [mycharts-data](https://github.com/Krypton25/mycharts-data); the days before
  December 18, 2026 were computed by [vibistic-iex-data](https://github.com/vibistic-hq/vibistic-iex-data). Splits are found by
  a program, so a mistake is possible;
- bitcoin network and holders: [Bitview](https://bitview.space/), and the sentiment index of [alternative.me](https://alternative.me/),
  both CC BY 4.0; bitcoin in dollars since 2011: the public market data of [Bitstamp](https://www.bitstamp.net/);
- market caps, stablecoins and coins on the exchanges: community data of [Coin Metrics](https://coinmetrics.io/) (CC BY-NC 4.0:
  non-commercial). The indices (TOTAL, BTC.D...) are calculated by the app;
- figures of the US companies: [SEC EDGAR](https://www.sec.gov/), public. Market values, P/E and P/S are calculated by the app;
- calendar and news: schedules and press releases of the public bodies that publish them (BLS, BEA, Census Bureau, Eurostat,
  Federal Reserve, SEC, CFTC, Statistics Canada, Banks of Canada, England and Japan, ECB); each headline opens the page of its author;
- rates and macro series: US Treasury, Federal Reserve, New York Fed, BLS, ECB, Deutsche Bundesbank, Eurostat, Bank of England,
  Bank of Japan, Japan Ministry of Finance, Bank of Canada and OECD, each named next to its figures. Spreads, net liquidity,
  global M2 and the recession signals are calculated by the app and are not official figures;
- Alpaca and Twelve Data: only with your own key, under the terms you accepted there;
- selling the data or using it in a business may need the agreement of its source;
- logos stay the trademarks of their owners and only identify a symbol.

MyCharts is not affiliated with, endorsed by or sponsored by any of these services. The privacy notice is in [TERMS.md](TERMS.md).
