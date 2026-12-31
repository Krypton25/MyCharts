# MyCharts

A charting app for your own computer: coins first, US stocks, indices, metals and energy too. Everything runs and stays
on your PC: no account, no cloud, no telemetry, no ads. Free software (AGPL-3.0).

**[Download](https://github.com/Krypton25/MyCharts/releases)** for Windows 11. macOS and Linux builds are
_experimental_: made from the same code, not tried on real machines yet. [How to install](#install)

![A daily chart of SPY with auto drawings, moving averages, RSI and a watchlist](docs/images/chart.png)

**Works without any key**: coins and contracts with their full history, contracts that follow US stocks, metals and oil at
any hour, daily candles of thousands of US stocks and funds since September 2022.

**Opens up with a free key of your own**, pasted once in Settings > Market data:

| Free key | What it adds |
| --- | --- |
| [Alpaca](https://alpaca.markets/) | **Option chains and strategies**, gamma exposure, live US stocks, years of history on every timeframe, today's rankings and headlines |
| [Twelve Data](https://twelvedata.com/) | Markets outside the United States, and another source for US stocks |

## A look inside

### Options strategies and a check of your plan

<table><tr>
<td width="50%" valign="top"><img src="docs/images/options-strategies.png" alt="Options panel: strategies on SPY with their payoff"></td>
<td width="50%" valign="top"><img src="docs/images/plan-check.png" alt="Plan check of a swing trade on SPY, rated B"></td>
</tr><tr>
<td valign="top"><b>Options.</b> Paste a free Alpaca key and the panel opens: chain, volatility, and the classic strategies built from
real strikes, with cost, breakeven, chance of profit and when each one makes sense. Prices are indicative.</td>
<td valign="top"><b>Plan check.</b> Type an entry, a stop and a target: reward against risk, ATR, levels on the way, trend and coming events are
rated, with what would make the plan better.</td>
</tr></table>

### Cycles and seasons

<table><tr>
<td width="50%" valign="top"><img src="docs/images/bitcoin-cycles.png" alt="Bitcoin panel: four-year cycle, market phases and bottom signals"></td>
<td width="50%" valign="top"><img src="docs/images/seasonality.png" alt="Seasonality of SPY by month, quarter and day"></td>
</tr><tr>
<td valign="top"><b>Bitcoin from the inside.</b> Cycles, valuation, holders, network, derivatives and flows: more than forty series since 2010.</td>
<td valign="top"><b>Seasonality.</b> How any symbol did by month, quarter, day or hour, next to other tickers.</td>
</tr></table>

### Test an idea before trusting it

<table><tr>
<td width="50%" valign="top"><img src="docs/images/optimize.png" alt="Heat map of 130 backtests of a moving average cross"></td>
<td width="50%" valign="top"><img src="docs/images/patterns-backtest.png" alt="Backtest of the harmonic patterns on SPY"></td>
</tr><tr>
<td valign="top"><b>Strategy tester.</b> Build a strategy from rules, without code, or in Pine Script. <i>Optimize</i> runs every combination
of two settings and compares them with buy and hold. The best square of the past is not a promise.</td>
<td valign="top"><b>Patterns backtest.</b> Harmonics, chart patterns, candles, gaps, Fibonacci and divergences, tested with your own targets, the losing ones included.</td>
</tr><tr>
<td valign="top"><img src="docs/images/screener.png" alt="Screener looking for a Supertrend signal"></td>
<td valign="top"><img src="docs/images/indicators.png" alt="Bitcoin with Bollinger Bands, SuperTrend and MACD"></td>
</tr><tr>
<td valign="top"><b>A screener that reads any indicator</b>, yours included: a line that crosses, a colour that turns, an alert that fires.</td>
<td valign="top"><b>More than a hundred indicators</b>, and your own in Pine Script, JavaScript or TypeScript. Harmonics, gaps, patterns and
Fibonacci levels draw themselves.</td>
</tr></table>

### The whole market, and the economy

<table><tr>
<td width="40%" valign="top"><img src="docs/images/market-overview.png" alt="Market overview of the United States"></td>
<td width="60%" valign="top"><img src="docs/images/macro-yields.png" alt="Macro panel: rates and yield curves"></td>
</tr><tr>
<td valign="top"><b>Market overview.</b> United States, Canada, Europe, Asia, crypto, commodities and currencies.</td>
<td valign="top"><b>Macro.</b> Yield curves of five regions, next central bank decisions, recession signals and liquidity, from the official sources.</td>
</tr></table>

### A trading course in the app

<table><tr>
<td width="50%" valign="top"><img src="docs/images/education-risk.png" alt="Education panel: position sizing with a calculator"></td>
<td width="50%" valign="top"><img src="docs/images/education-market.png" alt="Education panel: market structure"></td>
</tr><tr>
<td colspan="2">Short illustrated lessons, from the first candle to risk, options and macro, on three levels, with a glossary.</td>
</tr></table>

### On your phone

<img src="docs/images/phone.png" width="60%" alt="The app on a phone: a chart and the alerts">

The PC serves the same app to a browser, at home or through Tailscale.
[How to set it up](docs/remote-access.md). Anyone holding the access token can run scripts on the PC: keep it private.

### On your Android home screen

<img src="docs/images/android-widgets.png" width="70%" alt="Widgets of the Android app: watchlists, alerts, a symbol with its chart and the top movers">

[MyCharts for Android](https://github.com/Krypton25/MyCharts-Android) is a separate, free app: your charts full screen, and
widgets for your watchlists, a symbol, the top movers of a list or a market, and your alerts. It reads everything from your
own PC, which must be on. The APK is on its [releases page](https://github.com/Krypton25/MyCharts-Android/releases).

**Also inside**: alerts on whole watchlists, bar replay, paper trading, a journal, a calendar and official news, US company
figures from the SEC, crypto market caps and dominances, drawings, profiles and templates.

## What it is not

- **Not a broker**: no real order is ever sent. Paper trading, backtests and option strategies are simulations.
- **Not financial advice**: signals, scores and backtests can be wrong, late or incomplete. Your decisions stay yours.
- **Not a real-time terminal**: Live mode asks the sources again at regular times, and free sources can change or stop.
- **Not an online service**: nobody can recover your data. Export your profile from time to time (Settings > System > Profile).

## Install

Installers are attached to the releases of this repository. They are **not code signed** (a certificate costs money every
year), so each system warns you the first time. Only download them from this repository's releases page.

- **Windows 11** (`MyCharts-…-setup.exe`): SmartScreen says « Windows protected your PC ». Press _More info_, then _Run
  anyway_. No administrator rights are needed. Later versions: Settings > System > Updates downloads the new installer,
  compares it with the SHA-256 published by GitHub and runs it. The list of versions is read once a
  day, which the same place turns off.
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
- US stocks and funds, daily, and by 5 minutes for the thousand most traded: Data provided for free by IEX. By accessing or using IEX Historical Data, you agree to the
  [IEX Historical Data Terms of Use](https://www.iex.io/legal/hist-data-terms). These are the trades of one exchange, a few
  percent of the volume. They are prepared in [mycharts-data](https://github.com/Krypton25/mycharts-data); the days before
  December 18, 2026 were computed by [vibistic-iex-data](https://github.com/vibistic-hq/vibistic-iex-data). Splits are found by
  a program, so a mistake is possible;
- bitcoin network and holders: [Bitview](https://bitview.space/), and the sentiment index of [alternative.me](https://alternative.me/),
  both CC BY 4.0; bitcoin in dollars since 2011: the public market data of [Bitstamp](https://www.bitstamp.net/);
- market caps, stablecoins and coins on the exchanges: community data of [Coin Metrics](https://coinmetrics.io/) (CC BY-NC 4.0:
  non-commercial). The indices (TOTAL, BTC.D...) are calculated by the app;
- figures of the US companies: [SEC EDGAR](https://www.sec.gov/), public. Market values, P/E and P/S are calculated by the app.
  The trades of the insiders come from its quarterly data sets;
- calendar and news: schedules and press releases of the public bodies that publish them (BLS, BEA, Census Bureau, Eurostat,
  Federal Reserve, SEC, CFTC, Statistics Canada, Banks of Canada, England and Japan, ECB); each headline opens the page of its author.
  The titles of the press are found by the [GDELT Project](https://www.gdeltproject.org/);
- rates and macro series: US Treasury, Federal Reserve, New York Fed, BLS, ECB, Deutsche Bundesbank, Eurostat, Bank of England,
  Bank of Japan, Japan Ministry of Finance, Bank of Canada, OECD, US Department of Labor (weekly claims) and US Energy
  Information Administration (oil and gas prices), each named next to its figures. Spreads, net liquidity,
  global M2 and the recession signals are calculated by the app and are not official figures;
- Alpaca and Twelve Data: only with your own key, under the terms you accepted there;
- selling the data or using it in a business may need the agreement of its source;
- logos stay the trademarks of their owners and only identify a symbol.

MyCharts is not affiliated with, endorsed by or sponsored by any of these services. The privacy notice is in [TERMS.md](TERMS.md).
