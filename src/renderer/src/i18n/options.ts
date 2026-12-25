// UI texts: Options panel, Strategies tab
export const options = {
  optViewStrategies: 'Strategies',
  stgIntro:
    'Classic strategies built from the expiry selected above. Study only: no order is ever sent.',
  stgPricesTip:
    'Strikes picked by delta (Black-Scholes, each contract’s own IV). Buys priced at the ask, sells at the bid. When the market is closed: the last trade, and the IV worked out from it. Figures per lot: one contract (100 shares) per option leg, 100 shares for a stock leg. Profit and loss at expiry, before fees and taxes; early assignment is ignored.',
  stgContext: 'Spot {spot} · {date} ({left}) · expected move ±{em} · ATM IV {iv}',
  stgPick45: '≈45 days',
  stgPick45Tip:
    'Select the expiry nearest to 45 days: time decay is steady there, and the standard monthly expiries carry the most open interest',
  optExpiryAll: 'All',
  stgNextW: 'next W',
  stgNextWTip: 'Next weekly expiry (Friday, or the day before when that Friday is a holiday)',
  stgNextM: 'next M',
  stgNextMTip: 'Next monthly expiry (third Friday of the month)',
  stgNextQ: 'next Q',
  stgNextQTip:
    'Next quarterly expiry: last business day of the quarter, or the third Friday of its last month (quad witching), whichever comes first',
  stgNextNone: 'This ticker has no such expiry',
  stgNone: 'No strategy can be built from this expiry (quotes missing or stale).',
  stgShort:
    'Expiry very close: premiums are tiny and the figures swing fast. A later expiry reads better.',
  stgGroupIncome: 'Income & hedging',
  stgGroupDirectional: 'Directional',
  stgGroupVolatility: 'Volatility & range',
  stgGroupUnusual: 'Unusual',
  stgUnusual: 'Unusual',
  stgUnusualTip: 'Rarely taught as such: a cheap bet that loses most of the time',
  stgUnofficial: 'Unofficial',
  stgUnofficialTip:
    'Not a textbook name: retail trading forums use a slang name for it. The textbook term is legging into a vertical spread.',
  stgLastTrades:
    'No live quote (market closed): prices are the last trades, some may be old, and the IV is worked out from them.',
  stgBuy: 'Buy',
  stgSell: 'Sell',
  stgShares: '100 shares',
  stgCall: 'call',
  stgPut: 'put',
  stgNetCredit: 'Credit',
  stgNetDebit: 'Cost',
  stgMaxProfit: 'Max profit',
  stgMaxLoss: 'Max loss',
  stgBreakeven: 'Breakeven',
  stgCapital: 'Cash set aside',
  stgUnlimited: 'Unlimited',
  stgPop: 'Chance of profit',
  stgPopTip:
    'Estimate of the chance to end above zero at the expiry, held until then, before fees. Method: the price at the expiry is taken as log-normal, with a width set by the at-the-money implied volatility of this expiry (mean of the call and the put) and a 4% interest rate; the weights of the prices where the strategy gains are added up. It is what the options price in, not a forecast: jumps, dividends and the different volatility of far strikes are left out. No figure when that volatility is missing.',
  stgChartLabel: 'Profit and loss at expiry against the price',
  stgChartNow: 'Now {price}',
  stgChartAt: 'At {price}: {result}',
  stgWhen: 'When',
  stgStrikes: 'Strikes',
  stgNameCoveredCall: 'Covered call',
  stgBiasCoveredCall: 'Neutral to mildly bullish',
  stgWhenCoveredCall:
    'You own (or would own) the shares and expect them to drift sideways or rise slowly. The call premium is extra income; the price is capped at the call strike.',
  stgStrikesCoveredCall:
    'Call ≈30Δ above the price: about a 70% chance to keep the shares and the whole premium, while leaving some room to rise.',
  stgNameDiagonalCall: 'Poor man’s covered call',
  stgBiasDiagonalCall: 'Mildly bullish',
  stgWhenDiagonalCall:
    'A covered call without buying the shares: a call deep in the money and far in time moves almost like the stock for a fraction of its price, and a nearer call is sold against it, again at each expiry. It suits a slow rise. Unlike shares, the long call loses time value and can end at zero.',
  stgStrikesDiagonalCall:
    'Buy the ≈80Δ call of an expiry about a year away (little time value to lose), sell the ≈30Δ call of the expiry selected above. The cost should stay below the distance between the strikes, so that a strong rise still ends in a profit.',
  stgEstimated:
    'Estimate: on the near expiry the long call still has time value. It is computed (Black-Scholes, its IV unchanged); the real result depends on the IV that day.',
  stgCostAboveWidth:
    'The cost is at least the distance between the strikes: a strong rise can end in a loss, once the time value of the long call has gone.',
  stgNoFar:
    'Poor man’s covered call: no expiry far enough after the one selected (at least 28 days).',
  stgNameCashSecuredPut: 'Cash-secured put',
  stgBiasCashSecuredPut: 'Neutral to bullish',
  stgWhenCashSecuredPut:
    'You would gladly buy the shares lower. You are paid to wait: either the put expires and you keep the premium, or you buy at the strike minus the premium.',
  stgStrikesCashSecuredPut:
    'Put ≈30Δ below the price: about a 70% chance to expire worthless. The strike × 100 is kept in cash to buy the shares.',
  stgNameMarriedPut: 'Married put',
  stgBiasMarriedPut: 'Bullish, with insurance',
  stgWhenMarriedPut:
    'You want the upside of the shares but fear a sharp drop (earnings, macro event). The put sets a floor; its price is the insurance premium.',
  stgStrikesMarriedPut:
    'Put ≈30Δ just below the price: a floor close enough to matter at a moderate cost. Nearer the price costs more and protects more.',
  stgNameCollar: 'Collar',
  stgBiasCollar: 'Neutral, protected',
  stgWhenCollar:
    'You hold shares with a gain to protect and accept to cap the upside. The call sold pays for most or all of the put bought.',
  stgStrikesCollar:
    'Put and call both ≈25Δ, at about the same distance from the price: the premiums nearly cancel out (a low-cost or zero-cost collar).',
  stgNameCallDebitSpread: 'Call debit spread',
  stgBiasCallDebitSpread: 'Moderately bullish',
  stgWhenCallDebitSpread:
    'You expect a rise up to a target within the expiry. Cheaper than a call alone; the call sold caps the gain at the upper strike.',
  stgStrikesCallDebitSpread:
    'Buy the call at the money (≈50Δ), sell the ≈25Δ call above as the target: gain capped there, cost and time decay cut down.',
  stgNamePutCreditSpread: 'Put credit spread',
  stgBiasPutCreditSpread: 'Neutral to bullish',
  stgWhenPutCreditSpread:
    'You expect the price to stay above a support until the expiry. Paid up front; the put bought caps the loss, unlike a cash-secured put.',
  stgStrikesPutCreditSpread:
    'Sell the ≈30Δ put below the price, buy the ≈15Δ put further down as protection: the width between them is the risk.',
  stgNameIronCondor: 'Iron condor',
  stgBiasIronCondor: 'Neutral, range-bound',
  stgWhenIronCondor:
    'You expect the price to stay in a range and implied volatility to stay put or fall. Paid up front; both wings cap the loss.',
  stgStrikesIronCondor:
    'Short put and call ≈20Δ (the range, often near the expected move), long wings ≈10Δ beyond them to cap the risk.',
  stgNameShortStraddle: 'Short straddle',
  stgBiasShortStraddle: 'Neutral, volatility falling',
  stgWhenShortStraddle:
    'You expect the price to stay pinned near the strike and implied volatility to drop (after an event). Large credit, but the loss is unlimited on a big move.',
  stgStrikesShortStraddle:
    'Call and put at the money, the strike nearest to the price: the most time value to collect. Breakevens are the strike ± the credit.',
  stgNameLongStraddle: 'Long straddle',
  stgBiasLongStraddle: 'Big move, either way',
  stgWhenLongStraddle:
    'You expect a large move but not its direction (earnings, ruling, data) and find implied volatility cheap. Time decay works against you.',
  stgStrikesLongStraddle:
    'Call and put at the money: the price must move past the strike ± the cost by the expiry. Compare that cost with the expected move.',
  stgNameFarStrangle: 'Far strangle around earnings',
  stgBiasFarStrangle: 'Violent move',
  stgWhenFarStrangle:
    'A cheap call and a cheap put, both far from the price, on a stock that jumps on its results. One leg can pay for both after a violent move; if the price then whips back, each leg may have been worth selling at some point, but only by getting out in time. Most of the time both expire worthless: implied volatility falls right after the report, so even a good move may not be enough.',
  stgStrikesFarStrangle:
    'Call and put ≈10Δ: each has roughly one chance in ten to end in the money. The expiry must come after the report; the nearest one after it costs the least.',
  stgReportIn: 'Next report: {date} (expected date, it may change). This expiry includes it.',
  stgReportOut: 'Next report: {date} (expected date, it may change). This expiry comes before it.',
  stgReportUnknown: 'No date known for the next report.',
  stgReportPick: 'Use {date}',
  stgNeeds: 'Breakeven at expiry needs {down} or {up}.',
  stgPricedIn: 'The options price in about ±{em} until then.',
  stgWorthless: 'Estimated chance that both legs expire worthless: {p}.',
  stgPast:
    'After the last {n} reports the price moved {median} (median) by the next close, {largest} at most. {beyond} of {n} went past a breakeven.',
  stgPastTip:
    'From the last close before the results to the close of the first session after them. Dates and times: SEC filings (8-K, item 2.02), three years at most, less for the largest banks (they file too much). Results announced before the open but filed after the close count for the next session. One day only: the breakevens are for the expiry, the price has until then to reach them, or to come back.',
  stgPastNone: 'Past reports: no dates in the SEC filings for this company.',
  stgPastError: 'Past reports could not be read.',
  stgNameSteppedSpread: 'Spread in two steps',
  stgBiasSteppedSpread: 'Bullish, quick move',
  stgWhenSteppedSpread:
    'A call debit spread whose legs are not opened together: first the call alone, then, if the price rises, a call further up is sold for at least what the first one cost. From there the position has cost nothing and can no longer lose at expiry. If the rise does not come, it stays a plain call and its whole cost can be lost. It also works downwards with puts.',
  stgStrikesSteppedSpread:
    'Buy the ≈40Δ call now; the leg to sell later is the call that is ≈20Δ today. The figures above are those of the first step alone.',
  stgLater:
    'Second step: sell the {strike} call for {price} or more. It would be worth that with the price near {trigger} (+{pct}) today; every day that passes moves this level higher. Estimate, IV unchanged.',
  stgLaterThen: 'After it (dashed line): no loss possible at expiry, and at most {max} of profit.'
} as const
