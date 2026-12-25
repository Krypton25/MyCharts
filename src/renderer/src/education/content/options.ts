import type { EduTab } from '../types'

// Options tab. The worked examples share one option: price 100, strike 100, 30 days, implied volatility 30%, interest
// rate 4%, no dividend, valued by calc.ts (the model of the app's Options panel). Strategies use its rounded premiums.
// Facts checked in December 2026 against: OCC and Options Industry Council (exercise, assignment), Cboe (S&P 500 index
// options), Carr and Wu (Review of Financial Studies, 2009), Bryzgalova, Pavlova and Sikorskaya (Journal of Finance, 2023).

export const options: EduTab = {
  id: 'options',
  title: 'Options',
  topics: [
    {
      id: 'basics',
      title: 'Basics',
      concepts: [
        {
          id: 'contract',
          title: 'Calls and puts',
          difficulty: 'Beginner',
          definition:
            'An option is a contract on something else, the underlying: a share, a fund, an index. A call gives the right to buy it at a fixed price until a fixed date, a put the right to sell it.',
          points: [
            'The fixed price is the strike, the last day is the expiry, the price of the contract is the premium.',
            'A standard US stock option covers 100 shares: a premium quoted 2.50 costs 250.',
            'A call gains when price rises, a put when it falls, all else being equal.'
          ],
          depth: [
            'After a split or a merger, the strike and the number of shares of open contracts can be adjusted. An option with an odd number of shares is one of these, and it trades poorly.'
          ],
          takeaway: 'A right for a limited time: being right on the direction too late is a loss.',
          mistake: 'Reading the premium as the total cost and forgetting to multiply by 100.',
          terms: ['callOption', 'putOption', 'strike', 'premium', 'expiry']
        },
        {
          id: 'sides',
          title: 'Buyer and seller: rights and obligations',
          difficulty: 'Beginner',
          definition:
            'The buyer pays the premium and owns a right. The seller receives the premium and takes on the obligation that goes with it.',
          figures: ['OptionSides'],
          table: {
            head: ['Position', 'Right or duty', 'Most you can gain', 'Most you can lose'],
            rows: [
              ['Buy a call', 'May buy at the strike', 'No limit', 'The premium'],
              ['Sell a call', 'Must sell at the strike if asked', 'The premium', 'No limit'],
              ['Buy a put', 'May sell at the strike', 'Strike − premium', 'The premium'],
              ['Sell a put', 'Must buy at the strike if asked', 'The premium', 'Strike − premium']
            ]
          },
          points: [
            'You can leave before the expiry: the buyer sells the contract, the seller buys it back. Most positions need no exercise at all.'
          ],
          takeaway: 'The buyer risks a known sum. The seller earns a known sum and risks far more.',
          mistake:
            'Believing that selling a put is the same as buying a call because both like a rise.',
          terms: ['callOption', 'putOption', 'premium']
        },
        {
          id: 'premiumParts',
          title: 'Intrinsic value and time value',
          difficulty: 'Beginner',
          definition:
            'The premium has two parts: what the option would be worth if it expired now, and what is paid for the time that remains.',
          figures: ['PremiumParts'],
          formula: {
            rule: 'Premium = intrinsic value + time value\nIntrinsic value of a call = max(0, price − strike)\nIntrinsic value of a put = max(0, strike − price)',
            where: [
              ['price', 'the current price of the underlying'],
              ['strike', 'the fixed price of the contract'],
              ['max(0, …)', 'never below zero: nobody uses a right that costs money'],
              ['time value', 'what is left once the intrinsic value is taken off the premium']
            ],
            example:
              'Price 100, call of strike 95 at 6.65: intrinsic value 5.00, time value 1.65. A call of strike 105 at 1.66 is time value only.'
          },
          points: [
            'Time value is largest when the price is near the strike, and it is zero at the expiry.'
          ],
          takeaway: 'Buying an option means buying time. Ask how much of the premium will melt.',
          mistake: 'Choosing the cheapest option: it is often nothing but time value.',
          terms: ['intrinsicValue', 'timeValue', 'premium']
        },
        {
          id: 'moneyness',
          title: 'In, at or out of the money',
          difficulty: 'Beginner',
          definition:
            'Moneyness compares the price with the strike. In the money (ITM): the option has intrinsic value. Out of the money (OTM): it has none. At the money (ATM): the two are about equal.',
          figures: ['Moneyness'],
          table: {
            head: ['Price 100', 'Call', 'Put'],
            rows: [
              ['Strike 90', 'In the money', 'Out of the money'],
              ['Strike 100', 'At the money', 'At the money'],
              ['Strike 110', 'Out of the money', 'In the money']
            ]
          },
          depth: [
            'Deep in the money, an option moves almost like the underlying. Far out of the money, it is cheap, needs a large move, and expires worthless most of the time.'
          ],
          takeaway: 'The strike sets the character of the option as much as its direction does.',
          mistake:
            'Mixing up "in the money" and "in profit": a call bought at 6.65 can be in the money and still lose.',
          terms: ['moneyness', 'strike', 'intrinsicValue']
        },
        {
          id: 'payoff',
          title: 'Payoff at expiry',
          difficulty: 'Beginner',
          definition:
            'A payoff diagram shows the profit or the loss for every possible price on the last day. It is the map of any option position.',
          figures: ['CallPayoff'],
          formula: {
            rule: 'Bought call: result = max(0, price − strike) − premium\nBreakeven of a call = strike + premium\nBreakeven of a put = strike − premium',
            where: [
              ['price', 'the price of the underlying on the last day'],
              ['strike', 'the fixed price of the contract'],
              ['premium', 'the price paid, per share'],
              ['breakeven', 'the price where the position neither gains nor loses at the expiry']
            ],
            example:
              'Call of strike 100 bought at 3.59. At 110: 10 − 3.59 = +6.41. At 102: 2 − 3.59 = −1.59. Breakeven: 103.59.'
          },
          points: [
            'The straight line is the last day only. Before it, the curve is smooth and also depends on volatility and time.'
          ],
          takeaway: 'Look at the breakeven before the gain: the price has to pass it in time.',
          mistake: 'Expecting a profit as soon as the price passes the strike.',
          terms: ['premium', 'strike', 'expiry']
        },
        {
          id: 'styles',
          title: 'Expiry, American and European styles',
          difficulty: 'Intermediate',
          definition:
            'An American option can be exercised on any day until the expiry, a European one on the last day only. The names have nothing to do with geography.',
          table: {
            head: ['Example', 'Style', 'At the expiry'],
            rows: [
              ['US stocks and ETFs', 'American', 'Shares change hands'],
              ['S&P 500 index (SPX)', 'European', 'The difference is paid in cash'],
              ['Most crypto options', 'European', 'The difference is paid, often in the coin']
            ]
          },
          points: [
            'Expiries come every month (the third Friday in the US), and every week or every day on the busiest products.',
            'Both styles can be bought and sold at any time. The style only limits the exercise.'
          ],
          depth: [
            'Standard monthly S&P 500 options stop trading the day before and settle on the opening prices of the Friday. The weekly ones settle on the close. A gap at the open can change the result of the first kind when nothing can be done anymore.'
          ],
          takeaway: 'Check three things on a new product: style, settlement, last trading time.',
          mistake:
            'Assuming that an index option behaves like the option of the ETF that tracks it.',
          terms: ['expiry', 'exercise']
        },
        {
          id: 'assignment',
          title: 'Exercise and assignment',
          difficulty: 'Intermediate',
          definition:
            'Exercise: the buyer uses the right. Assignment: a seller is designated, at random or by the rule of the broker, to fulfil the obligation.',
          points: [
            'In the US, an option that ends in the money by 0.01 or more is exercised automatically, unless the holder refuses. Your broker may have its own rules and cut-off time.',
            'Exercising a call early throws its remaining time value away: selling the option usually brings more.',
            'The main exception is the dividend. The day before the share trades without it, the holder of a call in the money may exercise to receive it.'
          ],
          formula: {
            rule: 'Early assignment of a sold call is likely when: dividend > time value left',
            where: [
              ['dividend', 'the amount per share about to be detached'],
              ['time value left', 'premium of the call − (price − strike)']
            ],
            example:
              'Price 100, call of strike 90 at 10.15: time value 0.15. With a dividend of 0.60 tomorrow, expect to be assigned today.'
          },
          depth: [
            'Without a dividend, exercising an American call early is never the best choice in theory. For a put it can be: deep in the money, the interest earned on the strike can be worth more than the time left.',
            'After the close of the last day, a price near the strike leaves the seller unsure of the outcome until the next day. This is pin risk, one more reason to close before the end.'
          ],
          takeaway: 'If you sold an American option, assignment can come on any day.',
          mistake:
            'Letting a spread go to its expiry with the price between the strikes: one leg is exercised, the other is not, and you wake up with a stock position.',
          terms: ['exercise', 'assignment', 'timeValue', 'pinning']
        }
      ]
    },
    {
      id: 'volatility',
      title: 'Volatility',
      concepts: [
        {
          id: 'impliedHistorical',
          title: 'Implied and historical volatility',
          difficulty: 'Intermediate',
          definition:
            'Historical volatility measures how much price has moved. Implied volatility (IV) is the volatility that, put into a pricing model, gives the premium seen on the market.',
          formula: {
            rule: 'Historical volatility = standard deviation of the daily returns × √252',
            where: [
              ['daily return', 'ln(close ÷ previous close), over 20 or 30 days for instance'],
              ['standard deviation', 'the usual distance between a return and the average return'],
              ['√252', 'turns a daily figure into a yearly one: about 252 sessions in a year']
            ],
            example:
              'Standard deviation of 1.2% a day: 1.2 × 15.87 = 19% a year. An IV of 30% says that the options price in larger moves than those.'
          },
          points: [
            'IV looks forward and has no direction. High IV = expensive options, for calls and puts alike.',
            'IV rises with fear and before known events, and falls when nothing happens.'
          ],
          depth: [
            'Measured on US indexes: the variance priced by options was on average well above the one that followed (Carr and Wu, 2009). It is the reward of the sellers for a risk that shows up in crashes, not free money.'
          ],
          takeaway: 'An option trade is also a trade on volatility, wanted or not.',
          mistake: 'Calling an option cheap because its premium is small. Compare its IV instead.',
          terms: ['impliedVolatility', 'historicalVolatility', 'volatility']
        },
        {
          id: 'expectedMove',
          title: 'From IV to an expected move',
          difficulty: 'Intermediate',
          definition:
            'IV is a yearly figure. Scaled to the days that remain, it gives the usual size of the move that the options price in.',
          figures: ['ExpectedMoveCone'],
          formula: {
            rule: 'Move of one standard deviation = price × IV × √(days ÷ 365)',
            where: [
              ['price', 'the current price of the underlying'],
              ['IV', 'the implied volatility as a fraction: 0.30 for 30%'],
              ['days', 'the calendar days left until the expiry'],
              ['√', 'the square root: four times the time is only twice the move']
            ],
            example: '100 × 0.30 × √(30 ÷ 365) = ±8.60 in 30 days.'
          },
          points: [
            'In the model, price ends within one standard deviation about 68% of the time, so outside it about one time in three.',
            'The Options panel shows another version: the price of the call plus the put at the money. It is about 0.8 of the figure above: here 3.59 + 3.26 = ±6.85.'
          ],
          takeaway:
            'Compare your target with the expected move: an ordinary move is already paid for.',
          mistake: 'Treating the expected move as a boundary. Real markets exceed it more often.',
          terms: ['expectedMove', 'impliedVolatility', 'straddle']
        },
        {
          id: 'ivRank',
          title: 'IV rank and IV percentile',
          difficulty: 'Intermediate',
          definition:
            'An IV of 40% is low for one stock and huge for another. IV rank places the current value between the lowest and the highest of the past year.',
          figures: ['IvRank'],
          formula: {
            rule: 'IV rank = (IV now − lowest IV) ÷ (highest IV − lowest IV) × 100\nIV percentile = days with a lower IV ÷ days counted × 100',
            where: [
              ['IV now', 'the current implied volatility'],
              ['lowest, highest IV', 'the extremes of the last 52 weeks'],
              ['days counted', 'the sessions of the same period, about 252']
            ],
            example: 'Now 35%, lowest 20%, highest 60%: 15 ÷ 40 = an IV rank of 37.5.'
          },
          points: [
            'One panic is enough to crush the rank for a year. The percentile is less sensitive to a single extreme.',
            'Some platforms swap the two names: check the definition. The Options panel shows neither.'
          ],
          takeaway:
            'Rank tells if options are expensive for this stock, not if they are overpriced.',
          mistake:
            'Selling options only because the rank is high. It is often high for a good reason, such as results next week.',
          terms: ['ivRank', 'impliedVolatility']
        },
        {
          id: 'crush',
          title: 'Volatility crush',
          difficulty: 'Intermediate',
          definition:
            'IV climbs before a known event, then drops at once when the result is out: the uncertainty is gone, and so is what was paid for it.',
          figures: ['IvCrush'],
          table: {
            head: ['Call of strike 100', 'Evening before', 'Next day'],
            rows: [
              ['Price', '100', '103'],
              ['Days left', '7', '6'],
              ['Implied volatility', '80%', '35%'],
              ['Premium', '4.45', '3.75']
            ]
          },
          points: [
            'The stock gained 3%, the call lost 16%. The loss of volatility weighed more than the rise.',
            'To win, the move must exceed what the options had priced in, not just go the right way.'
          ],
          depth: [
            'The short expiries carry the largest increase, because the event is a big part of their life. The expiries that come later fall less.'
          ],
          takeaway: 'Before results, compare the price of the straddle with the past reactions.',
          mistake: 'Buying a call the evening before the results because "they will be good".',
          terms: ['ivCrush', 'impliedVolatility', 'vega']
        },
        {
          id: 'skew',
          title: 'Skew and smile',
          difficulty: 'Advanced',
          definition:
            'Options with the same expiry do not share the same IV. Its curve across strikes is the skew, or the smile when both ends are raised.',
          figures: ['SkewCurve'],
          formula: {
            rule: '25-delta risk reversal = IV of the 25-delta call − IV of the 25-delta put',
            where: [
              [
                '25-delta call',
                'the call above the price whose delta is 0.25: a moderate distance out of the money'
              ],
              ['25-delta put', 'the put below the price whose delta is −0.25'],
              ['result', 'in points of volatility: negative when puts are the more expensive']
            ],
            example: 'Call at 24%, put at 31%: −7 points. The market pays more for protection.'
          },
          points: [
            'On stock indexes, puts below the price are usually more expensive: investors buy insurance and falls are faster than rises.',
            'The tile "25Δ risk reversal" of the Options panel shows this figure for the nearest expiry.'
          ],
          depth: [
            'The skew of index options became marked after the crash of October 1987. The basic model, with one volatility for all strikes, cannot produce it.',
            'On some commodities, and on stocks in the middle of a craze, calls can be the more expensive side.'
          ],
          takeaway:
            'Skew shows which side the market pays to be protected from, not what will happen.',
          mistake:
            'Reading a deep skew as a forecast of a fall. On an index it is the normal state.',
          terms: ['skew', 'impliedVolatility', 'delta']
        },
        {
          id: 'termStructure',
          title: 'Term structure',
          difficulty: 'Advanced',
          definition:
            'The term structure lines up the IV at the money of each expiry. It usually rises with time, and it inverts when the worry is about now.',
          figures: ['IvTerm'],
          points: [
            'A bump on one expiry points to an event before that date: results, a court ruling, a central bank.',
            'The Volatility view of the Options panel lists it for the next two months.'
          ],
          formula: {
            rule: 'IV between two expiries = √((IV₂² × T₂ − IV₁² × T₁) ÷ (T₂ − T₁))',
            where: [
              ['IV₁, T₁', 'the volatility and the time of the nearer expiry'],
              ['IV₂, T₂', 'those of the farther expiry; T in days or years, the same for both'],
              ['result', 'the volatility priced for the period between the two']
            ],
            example:
              '30 days at 30%, 60 days at 34%: √((0.1156 × 60 − 0.09 × 30) ÷ 30) = 37.6% for the second month.'
          },
          takeaway: 'Before choosing an expiry, look at what its neighbors cost.',
          mistake:
            'Comparing the IV of a weekly option with that of a yearly one as if they measured the same period.',
          terms: ['ivTerm', 'impliedVolatility']
        }
      ]
    },
    {
      id: 'greeks',
      title: 'Greeks',
      concepts: [
        {
          id: 'overview',
          title: 'What the greeks are',
          difficulty: 'Beginner',
          definition:
            'The greeks tell how much the premium should change when one thing moves and the rest stays still: price, time, volatility, interest rate.',
          table: {
            head: ['Greek', 'What moves', 'Bought call', 'Bought put'],
            rows: [
              ['Delta', 'Price, by 1', '+', '−'],
              ['Gamma', 'Price, by 1: effect on the delta', '+', '+'],
              ['Theta', 'Time, by 1 day', '−', '− (rare exceptions)'],
              ['Vega', 'IV, by 1 point', '+', '+'],
              ['Rho', 'Interest rate, by 1 point', '+', '−']
            ]
          },
          calc: 'greeks',
          points: [
            'For a sold option, every sign is reversed.',
            'The greeks of several options add up, each multiplied by its number of contracts and by 100.'
          ],
          depth: [
            'The calculator uses the same model as the Options panel: European option, no dividend. Theta counts one calendar day.'
          ],
          takeaway: 'The greeks answer one question: what am I really betting on?',
          mistake: 'Watching the delta only. Time and volatility are part of every option trade.',
          terms: ['delta', 'gamma', 'theta', 'vega', 'rho']
        },
        {
          id: 'delta',
          title: 'Delta: sensitivity to price',
          difficulty: 'Intermediate',
          definition:
            'Delta is the change of the premium when the underlying moves by 1. It goes from 0 to 1 for a call and from −1 to 0 for a put.',
          figures: ['DeltaCurves'],
          formula: {
            rule: 'Change of the premium ≈ delta × move\nShares equivalent = contracts × 100 × delta',
            where: [
              ['delta', 'N(d1) for a call and N(d1) − 1 for a put in the model without dividend'],
              ['move', 'the change of the underlying, small'],
              ['contracts', 'the number of options, negative when sold'],
              ['100', 'the shares in one standard US contract']
            ],
            example: 'Delta 0.53: +1 on the share gives about +0.53. Two calls act like 106 shares.'
          },
          points: [
            'With price: near 0 far out of the money, about 0.5 at the money, near 1 deep in the money.',
            'With time: as the expiry comes, the curve turns into a step. Either in or out.'
          ],
          depth: [
            'Delta is often used as a rough chance to end in the money. It is a little too high for a call: the model gives N(d2), here 0.50 against a delta of 0.53. Both are odds under the assumptions of the model, not a forecast.'
          ],
          takeaway:
            'Delta turns any option into a number of shares: use it to know your real size.',
          mistake: 'Holding ten options with a delta of 0.60 and thinking the position is small.',
          terms: ['delta', 'deltaHedging', 'moneyness']
        },
        {
          id: 'gamma',
          title: 'Gamma: how fast delta changes',
          difficulty: 'Intermediate',
          definition:
            'Gamma is the change of the delta when the underlying moves by 1. It is the curve in the payoff: positive for the buyer, negative for the seller.',
          figures: ['GammaCurves'],
          formula: {
            rule: 'New delta ≈ delta + gamma × move\nChange of the premium ≈ delta × move + ½ × gamma × move²',
            where: [
              ['delta, gamma', 'their values before the move'],
              ['move', 'the change of the underlying'],
              ['½ × gamma × move²', 'the bonus of the curve: always positive for a bought option']
            ],
            example:
              'Delta 0.532, gamma 0.046, move +1: delta 0.578, premium +0.532 + 0.023 = +0.555 (from 3.59 to 4.15).'
          },
          points: [
            'With price: highest near the strike, and low on both sides.',
            'With time: at the money it explodes near the expiry (0.05 at 30 days, 0.25 at one day). Away from the strike it fades to zero.'
          ],
          depth: [
            'Long gamma and short theta come together: the buyer pays each day for the right to profit from large moves. For the example, a move of about 1.6 in one day pays for that day.'
          ],
          takeaway: 'Gamma is why a sold option that was calm on Monday can be wild on Friday.',
          mistake:
            'Selling options that expire today because the premium looks easy. The gamma there is at its highest.',
          terms: ['gamma', 'delta', 'gex']
        },
        {
          id: 'theta',
          title: 'Theta: the cost of time',
          difficulty: 'Intermediate',
          definition:
            'Theta is what the option loses in one day if nothing else changes. The buyer pays it, the seller receives it.',
          figures: ['ThetaDecay'],
          formula: {
            rule: 'Loss over a few days ≈ theta × days',
            where: [
              ['theta', 'per calendar day, negative for a bought option'],
              ['days', 'a small number: theta itself changes as time passes']
            ],
            example:
              'Theta −0.062 on a premium of 3.59: about 6 per contract and per day. With one day left, the same option loses 0.32 a day.'
          },
          points: [
            'With price: strongest at the money, where the time value is.',
            'With time: at the money, the decay speeds up toward the end. Out of the money, most of it happens earlier, since little is left to lose.'
          ],
          depth: [
            'Weekends count in the calendar, but market makers lower their quotes ahead of them: there is no free money in selling on Friday to buy back on Monday.',
            'A deep in the money European put can have a positive theta: its holder waits to receive the strike, and each day brings that closer.'
          ],
          takeaway: 'Theta is not income. It is the payment for carrying the gamma risk.',
          mistake: 'Buying an option with a few days left for a move expected "some time soon".',
          terms: ['theta', 'timeValue', 'gamma']
        },
        {
          id: 'vega',
          title: 'Vega: sensitivity to volatility',
          difficulty: 'Intermediate',
          definition:
            'Vega is the change of the premium when implied volatility moves by one point, for example from 30% to 31%.',
          figures: ['VegaCurves'],
          formula: {
            rule: 'Change of the premium ≈ vega × change of IV',
            where: [
              ['vega', 'per point of volatility, positive for calls and puts that are bought'],
              ['change of IV', 'in points: from 30% to 25% is −5']
            ],
            example: 'Vega 0.114 and IV down 5 points: −0.57 on a premium of 3.59, or −16%.'
          },
          points: [
            'With price: highest near the strike.',
            'With time: it grows with the time left (0.11 at 30 days, 0.16 at 60, 0.38 at one year). Close to the expiry, it hardly matters.'
          ],
          depth: [
            'Vega is not a Greek letter, but the name stuck. The IV of short expiries moves more than that of long ones, so the vegas of different expiries should not simply be added up.'
          ],
          takeaway: 'Short expiries are a bet on the move (gamma), long ones on volatility (vega).',
          mistake:
            'Buying a long-dated option at the top of a panic, right on direction and wrong on IV.',
          terms: ['vega', 'impliedVolatility', 'ivCrush']
        },
        {
          id: 'rho',
          title: 'Rho: sensitivity to interest rates',
          difficulty: 'Advanced',
          definition:
            'Rho is the change of the premium when the interest rate moves by one point. Calls gain when rates rise, puts lose.',
          figures: ['RhoColumns'],
          points: [
            'The buyer of a call delays paying the strike: the higher the rate, the more that delay is worth. The buyer of a put waits to receive it: the reverse.',
            'With price: larger in the money. With time: it grows almost in line with the time left.'
          ],
          formula: {
            rule: 'Change of the premium ≈ rho × change of the rate',
            where: [
              ['rho', 'per point of interest rate, positive for a call, negative for a put'],
              ['change of the rate', 'in points: from 4% to 5% is +1']
            ],
            example:
              'At 30 days: 0.04 on a premium of 3.59. At one year: 0.47 on a premium of 13.75.'
          },
          takeaway: 'Negligible under a few months, not on options of a year or more.',
          terms: ['rho', 'policyRate']
        },
        {
          id: 'vanna',
          title: 'Vanna: when volatility moves the delta',
          difficulty: 'Advanced',
          definition:
            'Vanna is the change of the delta when IV moves by one point. It is also the change of the vega when the price moves by 1.',
          figures: ['VannaCurves'],
          formula: {
            rule: 'New delta ≈ delta + vanna × change of IV',
            where: [
              ['vanna', 'per point of IV: the same for a call and a put of the same strike'],
              ['change of IV', 'in points, small']
            ],
            example:
              'Call of strike 105: delta 0.314, vanna +0.0068. IV up 2 points: 0.314 + 0.014 = 0.328.'
          },
          points: [
            'With price: positive when the strike is above the price, negative when it is below, close to zero at the money.',
            'Higher IV pulls every delta toward 0.5: the far strikes become possible, the sure ones less sure.'
          ],
          depth: [
            'Dealers who hedge must also trade when IV changes. When IV falls after an event, those who sold puts below the price buy back part of their short hedge, which can support the market. This is the "vanna flow" of commentators: the mechanism is sound, its size on a given day is an estimate.'
          ],
          takeaway:
            'A hedge that was right this morning can be wrong tonight without any move in price.',
          mistake:
            'Adding up vanna flows from public data as if the positions of dealers were known.',
          terms: ['vanna', 'delta', 'vega', 'deltaHedging']
        },
        {
          id: 'charm',
          title: 'Charm: when time moves the delta',
          difficulty: 'Advanced',
          definition:
            'Charm is the change of the delta in one day, with nothing else moving. It is also called delta decay.',
          figures: ['CharmCurves'],
          formula: {
            rule: 'Delta tomorrow ≈ delta + charm × 1 day',
            where: [
              [
                'charm',
                'per calendar day: the same for a call and a put of the same strike when there is no dividend'
              ],
              ['delta', 'its value today']
            ],
            example:
              'Call of strike 105 with 30 days left: delta 0.314, charm −0.004 a day. With 7 days left: 0.128 and −0.018.'
          },
          points: [
            'With price: negative for calls out of the money (delta fades to 0), positive for calls in the money (delta goes to 1).',
            'With time: weak for weeks, then strong in the last days.'
          ],
          depth: [
            'Before a large expiry, charm makes dealers adjust their hedges day after day, over the weekend too. Attributing a rise on expiry week to it is an interpretation.'
          ],
          takeaway: 'Time alone decides: an option out of the money drops its delta day by day.',
          mistake: 'Leaving a hedge untouched for the last week because the price did not move.',
          terms: ['charm', 'delta', 'theta']
        },
        {
          id: 'together',
          title: 'Putting the greeks together',
          difficulty: 'Advanced',
          definition:
            'The change of a premium is about the sum of the effects of each greek. It explains after the fact where a gain or a loss came from.',
          formula: {
            rule: 'Change ≈ delta × move + ½ × gamma × move² + theta × days + vega × change of IV',
            where: [
              ['move', 'the change of the underlying'],
              ['days', 'the calendar days that passed'],
              ['change of IV', 'in points'],
              ['delta, gamma, theta, vega', 'their values at the start']
            ],
            example:
              'Move +2, 5 days, IV −2 points: 1.065 + 0.092 − 0.312 − 0.228 = +0.62. The model itself gives 4.22 − 3.59 = +0.63.'
          },
          table: {
            head: ['Position', 'Delta', 'Gamma', 'Theta', 'Vega'],
            rows: [
              ['Bought call', '+', '+', '−', '+'],
              ['Bought put', '−', '+', '−', '+'],
              ['Covered call', '+', '−', '+', '−'],
              ['Straddle bought', 'Near 0', '+', '−', '+'],
              ['Iron condor', 'Near 0', '−', '+', '−'],
              ['Calendar at the money', 'Near 0', '−', '+', '+']
            ]
          },
          points: [
            'Signs near the central strikes, when the position is opened. They can flip once price has moved.'
          ],
          takeaway: 'Before a trade, name the greek that should pay and the one that will cost.',
          mistake: 'Using the sum for a large move or many days: the greeks change on the way.',
          terms: ['delta', 'gamma', 'theta', 'vega']
        }
      ]
    },
    {
      id: 'pricing',
      title: 'Pricing',
      concepts: [
        {
          id: 'model',
          title: 'What a pricing model does',
          difficulty: 'Intermediate',
          definition:
            'A model turns five inputs into a premium. Four can be read on a screen: price, strike, time, interest rate. The fifth, volatility, has to be estimated.',
          table: {
            head: ['If this rises', 'Call', 'Put'],
            rows: [
              ['Price', 'Rises', 'Falls'],
              ['Strike', 'Falls', 'Rises'],
              ['Time left', 'Rises', 'Rises, as a rule'],
              ['Volatility', 'Rises', 'Rises'],
              ['Interest rate', 'Rises', 'Falls'],
              ['Expected dividends', 'Falls', 'Rises']
            ]
          },
          points: [
            'In practice it is run backwards: the market gives the premium, the model gives the implied volatility.'
          ],
          takeaway:
            'The model does not say what an option is worth. It translates a price into a volatility.',
          mistake:
            'Buying because "the model says it is undervalued" with a volatility you chose yourself.',
          terms: ['blackScholes', 'impliedVolatility']
        },
        {
          id: 'blackScholes',
          title: 'The Black-Scholes formula and its assumptions',
          difficulty: 'Advanced',
          definition:
            'Published in 1973, the Black-Scholes model prices a European option as the cost of a hedge that is adjusted all the time. Traders still use its language, and know where it is wrong.',
          formula: {
            rule: 'Call = S × N(d1) − K × e^(−rT) × N(d2)\nPut = K × e^(−rT) × N(−d2) − S × N(−d1)\nd1 = (ln(S ÷ K) + (r + σ² ÷ 2) × T) ÷ (σ × √T)\nd2 = d1 − σ × √T',
            where: [
              ['S', 'the price of the underlying'],
              ['K', 'the strike'],
              ['T', 'the time left, in years: 30 days = 0.0822'],
              ['r', 'the yearly interest rate, as a fraction'],
              ['σ', 'the yearly volatility, as a fraction'],
              ['N(x)', 'the chance that a standard normal variable is below x'],
              ['e^(−rT)', 'brings the strike, paid later, back to its value today'],
              ['ln', 'the natural logarithm']
            ],
            example:
              'S = K = 100, 30 days, r = 4%, σ = 30%: d1 = 0.081, d2 = −0.005, call = 3.59, put = 3.26.'
          },
          table: {
            head: ['The model assumes', 'Reality'],
            rows: [
              ['One constant volatility', 'It changes, and differs by strike and expiry'],
              ['Price moves without jumps', 'Gaps, results, crashes'],
              ['Hedging all the time, at no cost', 'Spreads, fees, closed markets'],
              ['No dividend (basic version)', 'Many shares pay one'],
              ['Exercise on the last day only', 'US stock options are American']
            ]
          },
          depth: [
            'American options are valued with other methods, such as a tree of possible prices. Without a dividend, an American call has the same value as the European one.'
          ],
          takeaway: 'A common language more than a truth: skew and term structure are its errata.',
          mistake: 'Trusting the third decimal of a greek when the volatility itself is a guess.',
          terms: ['blackScholes', 'skew', 'ivTerm']
        },
        {
          id: 'parity',
          title: 'Put-call parity',
          difficulty: 'Advanced',
          definition:
            'A call bought and a put sold, with the same strike and expiry, behave exactly like the underlying bought on credit. Their prices are therefore tied together.',
          figures: ['ParityPayoff'],
          formula: {
            rule: 'Call − put = price − strike × e^(−rate × time)',
            where: [
              ['call, put', 'the premiums of two European options, same strike and expiry'],
              ['price', 'the price of the underlying, which pays no dividend until then'],
              ['rate', 'the yearly interest rate, as a fraction'],
              ['time', 'the time left, in years'],
              ['strike × e^(−rate × time)', 'what must be set aside today to pay the strike later']
            ],
            example: '3.59 − 3.26 = 0.33, and 100 − 100 × e^(−0.04 × 0.0822) = 100 − 99.67 = 0.33.'
          },
          points: [
            'Consequence: a call and a put of the same strike share the same IV, the same gamma and the same vega.',
            'Any piece can be rebuilt from the others: shares + put = call + cash.'
          ],
          depth: [
            'An apparent gap usually has an explanation: a dividend, shares that are expensive to borrow, the right of early exercise, or quotes too old to be traded.'
          ],
          takeaway: 'A covered call and a sold put of the same strike are the same bet.',
          mistake: 'Seeing free money in a gap between two last trades that are hours apart.',
          terms: ['putCallParity', 'borrowFee']
        }
      ]
    },
    {
      id: 'strategies',
      title: 'Strategies',
      concepts: [
        {
          id: 'choose',
          title: 'Choosing a structure',
          difficulty: 'Beginner',
          definition:
            'A strategy combines options, or options and shares, to keep the risk you want and give away the rest. Start from the view, never from the name.',
          table: {
            head: ['Your view', 'Options look expensive', 'Options look cheap'],
            rows: [
              ['Rise', 'Put credit spread', 'Call, call debit spread'],
              ['Fall', 'Call credit spread', 'Put, put debit spread'],
              ['Range', 'Iron condor', 'Calendar'],
              ['Large move', 'Often better to wait', 'Straddle, strangle'],
              ['Shares to protect', 'Collar', 'Protective put']
            ]
          },
          points: [
            'All the examples of this page start from a price of 100, 30 days and an IV of 30%. Results are per share: multiply by 100 for a contract, and take off the fees.',
            'The Strategies view of the Options panel builds them from the real quotes of a ticker.'
          ],
          takeaway: 'Three numbers before any order: most you gain, most you lose, breakeven.',
          mistake: 'Collecting structures with many legs. Each leg adds a spread and a fee.',
          terms: ['verticalSpread', 'straddle', 'ironCondor']
        },
        {
          id: 'coveredCall',
          title: 'Covered call',
          difficulty: 'Beginner',
          definition:
            'Hold 100 shares and sell one call above the price. The premium is yours to keep, and the shares are sold at the strike if price goes beyond.',
          figures: ['CoveredCallPayoff'],
          formula: {
            rule: 'Max gain = strike − share price + premium\nMax loss = share price − premium\nBreakeven = share price − premium',
            where: [
              ['share price', 'the price when the position is opened'],
              ['strike', 'that of the call sold'],
              ['premium', 'received for the call, per share'],
              ['max loss', 'if the share falls to zero']
            ],
            example:
              'Shares at 100, call 105 sold at 1.66: max gain 6.66, breakeven 98.34, max loss 98.34.'
          },
          points: ['Suits a flat or slowly rising market, on shares you accept to sell.'],
          depth: [
            'By put-call parity it is the same bet as selling a put at the same strike: a limited gain, and almost all of the fall.'
          ],
          takeaway: 'Extra income paid for with the best days. The fall stays yours.',
          mistake: 'Calling it protection: a premium of 1.66 does little against a fall of 20.',
          terms: ['coveredCall', 'assignment']
        },
        {
          id: 'protectivePut',
          title: 'Protective put',
          difficulty: 'Beginner',
          definition:
            'Hold the shares and buy a put below the price. It is an insurance: a fee, a deductible, and a floor until the expiry.',
          figures: ['ProtectivePutPayoff'],
          formula: {
            rule: 'Max loss = share price − strike + premium\nMax gain = no limit\nBreakeven = share price + premium',
            where: [
              ['share price', 'the price when the position is opened'],
              ['strike', 'that of the put bought'],
              ['premium', 'paid for the put, per share']
            ],
            example: 'Shares at 100, put 95 bought at 1.33: max loss 6.33, breakeven 101.33.'
          },
          points: [
            'A collar also sells a call to pay for the put: a cheaper floor, and a ceiling in exchange.',
            'Unlike a stop, the floor holds through a gap.'
          ],
          depth: [
            'Repeated every month, 1.33% adds up to about 16% a year. Permanent insurance costs a large part of the return, so many use it around a precise risk only.'
          ],
          takeaway: 'You pay to sleep. Decide first if a smaller position would do the same.',
          mistake: 'Buying the put after the fall has started: IV has already made it expensive.',
          terms: ['protectivePut', 'putOption']
        },
        {
          id: 'verticals',
          title: 'Vertical spreads',
          difficulty: 'Intermediate',
          definition:
            'Buy one option and sell another of the same type and expiry, at a different strike. Gain and loss are both limited.',
          figures: ['VerticalPayoffs'],
          formula: {
            rule: 'Debit spread: max loss = cost, max gain = width − cost\nCredit spread: max gain = credit, max loss = width − credit\nBreakeven of the call debit spread = lower strike + cost\nBreakeven of the put credit spread = higher strike − credit',
            where: [
              ['width', 'the distance between the two strikes'],
              ['cost', 'premium paid − premium received'],
              ['credit', 'premium received − premium paid'],
              [
                'lower, higher strike',
                'the call bought in the first case, the put sold in the second'
              ]
            ],
            example:
              'Call 100 bought at 3.59, call 110 sold at 0.66: cost 2.93, max gain 7.07, breakeven 102.93.\nPut 95 sold at 1.33, put 90 bought at 0.40: credit 0.93, max loss 4.07, breakeven 94.07.'
          },
          points: [
            'The option sold pays for part of the time and the volatility of the option bought.',
            'For a bearish view, do the reverse: put debit spread or call credit spread.'
          ],
          depth: [
            'A call debit spread and a put credit spread with the same strikes have the same payoff, by put-call parity. The better choice is the one with the tighter quotes.'
          ],
          takeaway: 'The simplest way to know the worst case before the start.',
          mistake:
            'Being pleased with a win rate of 80% on a credit of 0.93 that risks 4.07: the breakeven rate is 81%.',
          terms: ['verticalSpread', 'breakeven', 'assignment']
        },
        {
          id: 'straddle',
          title: 'Straddle and strangle',
          difficulty: 'Intermediate',
          definition:
            'Buy a call and a put with the same expiry: at the same strike for a straddle, at two strikes out of the money for a strangle. The direction does not matter, the size of the move does.',
          figures: ['StraddleStrangle'],
          formula: {
            rule: 'Max loss = call + put\nMax gain = no limit upwards\nUpper breakeven = call strike + total cost\nLower breakeven = put strike − total cost',
            where: [
              ['call, put', 'the two premiums paid'],
              ['total cost', 'their sum'],
              ['call strike, put strike', 'the same price for a straddle']
            ],
            example:
              'Straddle 100: 3.59 + 3.26 = 6.85, breakevens 93.15 and 106.85.\nStrangle 95 / 105: 1.33 + 1.66 = 2.99, breakevens 92.01 and 107.99.'
          },
          points: [
            'The strangle costs less and needs a larger move.',
            'Sold, both earn the premium in a calm market, and the loss has no limit.'
          ],
          takeaway: 'You win if the market moves more than the options said it would.',
          mistake:
            'Buying it the day before the results at the price everybody pays: see the volatility crush.',
          terms: ['straddle', 'expectedMove', 'ivCrush']
        },
        {
          id: 'ironCondor',
          title: 'Iron condor',
          difficulty: 'Advanced',
          definition:
            'A put credit spread below the price and a call credit spread above it. It wins if price stays between the two sold strikes.',
          figures: ['IronCondorPayoff'],
          formula: {
            rule: 'Max gain = total credit\nMax loss = width of one side − total credit\nBreakevens = sold put − credit, sold call + credit',
            where: [
              ['total credit', 'the premiums received − the premiums paid, over the four options'],
              [
                'width of one side',
                'the distance between two strikes of the same type, the larger one'
              ],
              ['sold put, sold call', 'the two inner strikes']
            ],
            example:
              'Strikes 90 / 95 / 105 / 110: credit 0.93 + 1.00 = 1.93, max loss 3.07, breakevens 93.07 and 106.93.'
          },
          points: [
            'Both sides cannot lose at once, so the margin is often that of a single side.',
            'It gains from time and from falling volatility, and loses on a large move either way.'
          ],
          depth: [
            'Many close it at about half of the credit, or some weeks before the expiry: the last part of the gain carries the largest gamma.'
          ],
          takeaway:
            'Frequent small gains, a few larger losses: the size of the loss decides the result.',
          mistake:
            'Moving the losing side again and again, which adds risk to avoid admitting a loss.',
          terms: ['ironCondor', 'verticalSpread', 'theta']
        },
        {
          id: 'calendar',
          title: 'Calendar spread',
          difficulty: 'Advanced',
          definition:
            'Sell a near expiry and buy a later one at the same strike. The near option loses its time value faster than the far one.',
          figures: ['CalendarPayoff'],
          formula: {
            rule: 'Max loss = cost, about\nMax gain ≈ value of the far option at the strike, when the near one expires − cost',
            where: [
              ['cost', 'premium of the far option − premium of the near one'],
              [
                'value of the far option',
                'an estimate: it depends on the implied volatility on that day'
              ]
            ],
            example:
              'Call 100: 60 days bought at 5.17, 30 days sold at 3.59, cost 1.58. If price is at 100 in 30 days with the same IV: 3.59 − 1.58 = +2.01. Breakevens at about 95.2 and 105.9.'
          },
          points: [
            'Best case: price close to the strike on the first expiry, and IV that holds or rises.',
            'It is long vega: a fall of IV hurts, even with price at the strike.'
          ],
          depth: [
            'The two expiries do not share the same IV: an event that falls between them, or a dividend, changes the whole calculation.'
          ],
          takeaway: 'A bet on calm now and volatility later.',
          mistake: 'Reading its breakevens as fixed. They move with the IV of the far option.',
          terms: ['calendarSpread', 'ivTerm', 'vega']
        }
      ]
    },
    {
      id: 'positioning',
      title: 'Open interest & GEX',
      concepts: [
        {
          id: 'openInterest',
          title: 'Volume and open interest',
          difficulty: 'Beginner',
          definition:
            'Volume counts the contracts traded today. Open interest counts the contracts that exist: opened and not closed, exercised or expired yet.',
          table: {
            head: ['Trade of one contract', 'Volume', 'Open interest'],
            rows: [
              ['Both open a position', '+1', '+1'],
              ['One opens, the other closes', '+1', 'No change'],
              ['Both close', '+1', '−1']
            ]
          },
          points: [
            'Open interest is updated once a day, before the next session.',
            'Every contract has a buyer and a seller: open interest does not show who is bullish.'
          ],
          takeaway: 'Use both to find liquid strikes first, and to guess intentions much later.',
          mistake:
            'Seeing 10,000 calls and concluding that someone bets on a rise. Someone also sold them.',
          terms: ['openInterest', 'liquidity']
        },
        {
          id: 'putCallRatio',
          title: 'Put/call ratio',
          difficulty: 'Intermediate',
          definition:
            'The number of puts divided by the number of calls, by open interest or by volume. Above 1, there are more puts.',
          formula: {
            rule: 'P/C ratio = puts ÷ calls',
            where: [
              ['puts', 'the open interest (or the volume) of all puts'],
              ['calls', 'the same for all calls']
            ],
            example: '180,000 puts and 150,000 calls: 1.2.'
          },
          points: [
            'The Options panel shows it for the expiries of the next two months.',
            'On indexes it is often above 1, because large investors insure their portfolios.'
          ],
          takeaway: 'Compare it with its own past on the same symbol.',
          mistake: 'Taking puts for bets on a fall. Many are insurance, or were sold.',
          terms: ['putCallRatio', 'openInterest']
        },
        {
          id: 'maxPain',
          title: 'Max pain',
          difficulty: 'Intermediate',
          definition:
            'Max pain is the closing price at which all the options of an expiry would pay the least to their holders.',
          figures: ['MaxPain'],
          formula: {
            rule: 'Payout at price P = Σ call OI × max(0, P − strike) + Σ put OI × max(0, strike − P)',
            where: [
              ['P', 'a possible closing price: each listed strike is tried'],
              ['OI', 'the open interest of the contract'],
              ['Σ', 'the sum over all strikes'],
              ['max pain', 'the P with the smallest payout']
            ],
            example:
              'Calls 95, 100, 105: 100, 300, 600 open. Puts: 500, 400, 100. Payout 3,000 at 95, 1,000 at 100, 2,500 at 105 (× 100 shares): max pain is 100.'
          },
          points: ['The Options panel does not show this figure.'],
          depth: [
            'What is documented is a small clustering of prices at the strikes on expiry days, linked to hedging. That is not the same as a price led to the point that hurts buyers most.',
            'It assumes that holders are all buyers who hold to the end, and forgets the hedges that go with their options.'
          ],
          takeaway: 'A curiosity to know, not a target.',
          mistake: 'Entering a trade on Wednesday because max pain is 3% away.',
          terms: ['maxPain', 'pinning', 'openInterest']
        },
        {
          id: 'panel',
          title: 'GEX and the Options panel',
          difficulty: 'Advanced',
          definition:
            'GEX estimates how many dollars of the underlying dealers would have to trade for a move of 1%. The Options panel sums it up in a few tiles.',
          formula: {
            rule: 'GEX of a strike = gamma × open interest × 100 × price² × 0.01',
            where: [
              ['gamma', 'computed from the implied volatility of the contract'],
              ['open interest', 'counted + for calls and − for puts'],
              ['100', 'the shares in one contract'],
              ['price² × 0.01', 'turns shares per point into dollars for a move of 1%']
            ],
            example:
              'Gamma 0.0462, 1,000 calls open, price 100: 0.0462 × 1,000 × 100 × 10,000 × 0.01 = 462,000 dollars.'
          },
          table: {
            head: ['Tile', 'How to read it'],
            rows: [
              ['Expected move', 'Price of the straddle at the money, nearest expiry'],
              ['Dealer regime', 'Sign of the total GEX: + calmer moves, − larger ones'],
              ['P/C ratio', 'Puts open for each call open'],
              ['25Δ risk reversal', 'Which side costs more, puts or calls'],
              ['Top node, above / below spot', 'Where the gamma is, and on which side of the price']
            ]
          },
          depth: [
            'The + for calls and − for puts is a convention: it supposes that dealers bought the calls and sold the puts. The chapter Market mechanics of the Market tab explains the limits, the walls and the zero gamma line.',
            'Only the expiries of the next two months are counted, and strikes within 25% of the price.'
          ],
          takeaway: 'GEX speaks of how price may move, not where to.',
          mistake: 'Comparing the GEX of two symbols in dollars without looking at their size.',
          terms: ['gex', 'gamma', 'openInterest']
        }
      ]
    },
    {
      id: 'risks',
      title: 'Risks & costs',
      concepts: [
        {
          id: 'liquidity',
          title: 'Liquidity and the spread',
          difficulty: 'Beginner',
          definition:
            'Each stock has hundreds of options, and most hardly trade. The gap between the bid and the ask is often the largest cost.',
          formula: {
            rule: 'Spread in % = (ask − bid) ÷ mid × 100',
            where: [
              ['bid, ask', 'the best prices to sell at and to buy at'],
              ['mid', '(bid + ask) ÷ 2']
            ],
            example:
              'Bid 1.50, ask 1.75: 0.25 ÷ 1.625 = 15%. Buying then selling at once costs 25 per contract, before fees.'
          },
          points: [
            'Use limit orders, start near the middle, and avoid the first minutes of the session.',
            'Prefer busy strikes and monthly expiries. A strategy with four legs pays four spreads.'
          ],
          depth: [
            'A study of US retail trades found that small investors favored cheap weekly options, with an average spread of 12.6%, and lost money on average (Bryzgalova, Pavlova and Sikorskaya, 2023).'
          ],
          takeaway: 'If the spread eats 10% of the premium, the idea must be very good.',
          mistake: 'Sending a market order on an option that trades twice a day.',
          terms: ['spread', 'liquidity', 'limitOrder', 'openInterest']
        },
        {
          id: 'sizing',
          title: 'Position size with options',
          difficulty: 'Beginner',
          definition:
            'For a bought option or a spread, count the maximum loss as the risk of the trade. A premium can go to zero overnight, and a stop does not prevent it.',
          formula: {
            rule: 'Contracts = (capital × risk %) ÷ (max loss per share × 100), rounded down',
            where: [
              ['capital', 'the money in the account'],
              ['risk %', 'the share of it you accept to lose on this trade'],
              ['max loss per share', 'the premium paid, or the max loss of the spread'],
              ['100', 'the shares in one standard contract']
            ],
            example: '50,000 × 1% = 500. Spread that costs 2.93: 500 ÷ 293 = 1.7, so one contract.'
          },
          calc: 'contracts',
          points: [
            'If the answer is zero, the trade is too large for the account. Choose a narrower spread, or pass.',
            'Also look at the exposure: contracts × 100 × delta × price.'
          ],
          takeaway: 'Think in maximum loss, not in number of contracts.',
          mistake: 'Putting in options the sum you would have put in shares.',
          terms: ['fixedFractional', 'premium', 'exposure']
        },
        {
          id: 'selling',
          title: 'The risks of selling options',
          difficulty: 'Intermediate',
          definition:
            'Selling wins often and little, and sometimes loses a lot at once. The win rate looks excellent until the day that erases months.',
          figures: ['SellerResults'],
          points: [
            'A call sold without shares has no maximum loss. A put sold can cost almost the whole strike.',
            'The margin asked by the broker grows when price moves against you and when IV rises: a position can be closed by force before it had time to be right.',
            'Overnight gaps, early assignment and options that nobody quotes anymore all arrive on the same bad day.'
          ],
          depth: [
            'The premium earned over time is the payment for bearing crashes. A few calm years are not proof of skill: the risk simply has not come.'
          ],
          takeaway: 'Sell with a floor: buy a farther option, and size for the worst case.',
          mistake: 'Raising the size after a series of gains, just before the move that matters.',
          terms: ['assignment', 'margin', 'ruin', 'theta']
        },
        {
          id: 'mistakes',
          title: 'Typical mistakes',
          difficulty: 'Beginner',
          definition:
            'Most losses of beginners come from a short list, and all of it can be checked before the order.',
          steps: [
            'Too little time: give the idea more days than you think it needs.',
            'Strike too far: compare the breakeven with the expected move.',
            'Event ignored: check the date of the results and of the dividend.',
            'IV ignored: know whether you buy or sell volatility, and at what level.',
            'No exit: decide in advance the gain, the loss and the date that close the trade.',
            'Expiry day by accident: close or roll before it, unless you want the shares.'
          ],
          takeaway:
            'Right on the direction is one condition out of three. The others are when, and how far.',
          mistake: 'Averaging down on an option that melts: unlike a share, it has an end date.',
          terms: ['timeValue', 'ivCrush', 'expectedMove']
        },
        {
          id: 'taxes',
          title: 'Taxes and rules',
          difficulty: 'Beginner',
          definition:
            'The taxation of options depends on the country, the account and sometimes the product. Check the rules of your country, or ask a professional.',
          points: [
            'Questions to ask: is it a capital gain or income? Can losses be deducted, and from what? What happens to the premium after an assignment?',
            'Some accounts forbid options, or allow only some strategies. Brokers also grant access by level.',
            'Keep a record of each leg: date, premium, fees, exercise.'
          ],
          takeaway: 'Compare strategies after tax and fees, with the rules that apply to you.',
          mistake: 'Copying the tax advice of a video made in another country.',
          terms: ['assignment']
        }
      ]
    }
  ]
}
