# Terms for the data services, and privacy

Last updated: 26 December 2026.

MyCharts is free software: its code is under the GNU AGPL-3.0 ([LICENSE](LICENSE)), and nothing here limits the rights that
licence gives you. This page is about something else: the **data services** the app reads for you, and your **privacy**. By using
the features that read these services, you accept what follows. If you do not, do not use those features (the globe of the top bar
switches the app offline).

« We » means the authors of MyCharts. MyCharts is a volunteer project, given free of charge.

## 1. Market data

The sources are listed in Settings > Market data, with their credits in Settings > About. Each has its own terms, which apply to you when
the app reads it from your computer. If you enter your own API key, your agreement with that service applies as well.

- **Binance**: its market data is under the CC BY-NC-SA 4.0 licence, for non-commercial use.
- **IEX**: Data provided for free by [IEX](https://www.iex.io/legal/hist-data-terms). By accessing or using IEX Historical Data, you agree
  to the IEX Historical Data Terms of Use.
- **European Central Bank**: reference rates, published for information only. The pairs without the euro are calculated by the app.
- **Bitview** and **alternative.me**: bitcoin series and sentiment, under the CC BY 4.0 licence. **Bitstamp**: its public market data.
- **Coin Metrics**: community data (market caps, exchange flows) under the CC BY-NC 4.0 licence, for non-commercial use. The market cap
  indices are calculated by the app from it.
- **SEC EDGAR**: public filings of the US companies and trades of their insiders. Market values and ratios are calculated by the app.
- **Central banks and public bodies** (US Treasury, New York Fed, Federal Reserve Board, BLS, BEA, Census Bureau, CFTC, Statistics Canada, ECB, Deutsche Bundesbank, Eurostat, Bank of
  England, Bank of Japan, Japan Ministry of Finance, Bank of Canada, OECD, US Department of Labor, US Energy Information Administration): their published series, schedules and press releases, with the source shown next to them.
  Spreads, net liquidity, global M2 and the recession signals are calculated by the app from these series; they are not official figures.
- **The GDELT Project** ([gdeltproject.org](https://www.gdeltproject.org/)): titles of the press, with a link to the page of their publisher,
  who keeps every right on the article.

The data is given « as is ». It may be late, incomplete or wrong, and some figures are the app's own calculations. MyCharts is not
affiliated with any of these services, nor endorsed by them. Crypto-assets are very volatile and you can lose everything you put in them.

## 2. No advice, no orders

Nothing in MyCharts is financial, investment, legal or tax advice. The app places no real order. Alerts can fail to fire, and backtests
and paper trading do not predict real results. You alone decide what you do with your money.

As the AGPL-3.0 says (sections 15 and 16), the app comes without warranty and, as far as the law allows, its authors are not liable for damages.

## 3. Privacy

**We collect nothing.** MyCharts has no account, no telemetry, no advertising and no server of ours. We never receive your data, so we cannot
use, sell, share or transfer it.

**What stays on your computer**: preferences, watchlists, drawings, alerts, notes, scripts, cached market data, logs of the local server and of
the agents. It is all in the data folder (`%APPDATA%\MyCharts-public`, `~/Library/Application Support/MyCharts-public` or `~/.config/MyCharts-public`). API keys and tokens
are encrypted by the system; on Linux without a keyring, they are stored in plain text.

**What leaves your computer**, only to make a feature work:

| To whom                                                                           | What                                                                                 | When                                                    |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Data sources (exchanges, GitHub for the US stocks, central banks, logo services…) | the symbols and series asked for, your IP address, and your key when you entered one | when the app loads or refreshes data                    |
| The AI provider you chose                                                         | your messages and what the agent reads in the app                                    | only if you set up the agent with an online provider    |
| The webhook address you entered                                                   | the alerts that ask for it                                                           | only if you set one                                     |
| Your own devices                                                                  | the content of the active profile                                                    | only if you turn on the local server and give its token |
| The notification service of your browser (Google, Mozilla, Apple, Microsoft)      | the alerts, encrypted (it cannot read them), and your IP address                     | only if you turn on Notifications on a device           |
| Cloudflare or Tailscale                                                           | the traffic between your devices                                                     | only if you use one of them                             |

These services handle what they receive under their own privacy policies.

**Deleting your data**: clean the cache in Settings > Database, or delete the data folder. As we hold nothing, there is nothing to ask us to delete.

## 4. Changes

These terms may change with the app. The version that applies is the one that comes with the release you use.
