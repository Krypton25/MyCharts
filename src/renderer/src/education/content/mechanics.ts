import type { Topic } from '../types'

// Market > Market mechanics. Facts checked in December 2026 against: SEC staff report on early 2021 (October 2021), FINRA
// short interest pages, CFTC releases 7681 to 7683-18, Osler (New York Fed Staff Report 150, 2002), Ni, Pearson and
// Poteshman (Journal of Financial Economics, 2005), Pearson, Poteshman and White (working paper), Baltussen, Da,
// Lammers and Martens (Journal of Financial Economics, 2021). Caveat card: Second Circuit, SEC v. Citigroup (June 2014),
// deHaan and others (Journal of Accounting and Economics, 2015), FINRA financial reports and use of fine monies (2025).

const LIQUIDITY = 'Liquidity and market makers'
const OPTIONS = 'Option hedging'
const SHORTS = 'Short selling'
const BELIEFS = 'Facts and beliefs'

export const mechanics: Topic = {
  id: 'mechanics',
  title: 'Market mechanics',
  concepts: [
    {
      id: 'orderBook',
      group: LIQUIDITY,
      title: 'The order book',
      difficulty: 'Intermediate',
      definition:
        'The order book lists the limit orders that wait: bids to buy, asks to sell. A trade happens when someone accepts one of them.',
      figures: ['OrderBookSides'],
      points: [
        'A maker posts an order that waits: it adds liquidity. A taker executes against it at once: it removes liquidity.',
        'Price moves when the orders at the best price are used up or cancelled.',
        'Every trade has one buyer and one seller. What counts is which of the two was in a hurry.'
      ],
      depth: [
        'The book shows intentions, not promises: most of it can be cancelled at any time. Hidden orders, and trades made off the exchange, do not appear in it.',
        'Showing orders with the intent to cancel them, to mislead others, is called spoofing. It is illegal on regulated markets.'
      ],
      takeaway: 'Price goes where the waiting orders are too few to stop it.',
      mistake:
        'Treating a large order in the book as a wall. It can vanish before price gets there.',
      terms: ['liquidity', 'spread', 'limitOrder']
    },
    {
      id: 'providers',
      group: LIQUIDITY,
      title: 'Who provides liquidity',
      difficulty: 'Intermediate',
      definition:
        'A market maker quotes a price to buy and a price to sell, all day, for its own account. It is not the only one to provide liquidity.',
      table: {
        head: ['Who', 'What they do'],
        rows: [
          [
            'Market makers',
            'Quote both sides on exchanges. Some have a contract with obligations, many do not'
          ],
          [
            'Wholesalers',
            'Execute the orders of retail brokers off the exchange, often a little better than the public quote'
          ],
          ['Option dealers', 'Quote thousands of contracts and hedge them with the underlying'],
          ['Investors', 'Any limit order that waits provides liquidity, yours too']
        ]
      },
      depth: [
        'Without obligation, a market maker may widen its quotes or leave when risk rises. Liquidity is plentiful when nobody needs it and thin when everybody does.'
      ],
      takeaway: 'A market maker sells time: you trade now, it takes the wait and the risk.',
      mistake:
        'Imagining one single "market maker" behind each chart. Many firms compete on the same quote.',
      terms: ['marketMaker', 'liquidity']
    },
    {
      id: 'income',
      group: LIQUIDITY,
      title: 'How market makers earn money',
      difficulty: 'Advanced',
      definition:
        'They buy at the bid and sell at the ask, a very large number of times for a very small gain. They do not need to know where price is going.',
      figures: ['MakerSpread'],
      formula: {
        rule: 'Result = spread earned + rebates − losses on inventory − hedging costs',
        where: [
          ['spread earned', 'units bought and sold × (ask − bid)'],
          ['rebates', 'the small sum many exchanges pay per share to the order that waited'],
          ['losses on inventory', 'units still held × the move against them'],
          ['hedging costs', 'what it costs to offset the rest with another product']
        ],
        example:
          '1,000 shares bought at 50.00 and sold at 50.01: +10. Rebate of 0.002 on 2,000 shares: +4. If price falls by 0.05 before the sale instead: −50.'
      },
      points: [
        'The danger is the informed trader: someone who sells to the market maker just before a fall. This is called adverse selection.',
        'The spread pays for that risk. It widens when news is near, when volatility rises and on assets that trade little.'
      ],
      depth: [
        'Exchanges that pay the maker and charge the taker are called maker-taker. A few do the reverse.',
        'In the United States, wholesalers often pay retail brokers to receive their orders (payment for order flow). The regulator sees a possible conflict of interest for the broker; the practice is restricted or banned in several countries.'
      ],
      takeaway: 'Their ideal market moves a lot and goes nowhere.',
      mistake:
        'Believing that they win when you lose. They mostly want you to trade, in both directions.',
      terms: ['marketMaker', 'adverseSelection', 'rebate']
    },
    {
      id: 'inventory',
      group: LIQUIDITY,
      title: 'Inventory: why quotes move',
      difficulty: 'Advanced',
      definition:
        'After many sellers, a market maker holds shares it did not want. It lowers both quotes to find buyers and to slow the sellers down.',
      figures: ['InventorySkew'],
      points: [
        'The aim is to come back near zero, not to bet on a direction.',
        'It can also hedge at once: a future, an ETF or another share that moves alike.'
      ],
      takeaway: 'A quote that drops after heavy selling is protection, not necessarily an opinion.',
      terms: ['marketMaker', 'adverseSelection']
    },
    {
      id: 'stopRun',
      group: LIQUIDITY,
      title: 'Stop runs and cascades',
      difficulty: 'Intermediate',
      definition:
        'A sell stop that is reached becomes a market order. Many stops at the same place release many sales at once, which can push price to the next stops.',
      figures: ['StopRun'],
      points: [
        'The stops ask for liquidity at the moment when it leaves: hence the long bars and the slippage.',
        'If large buyers wait there, the sales are absorbed and price comes back: a sweep. Otherwise the fall feeds itself: a cascade.'
      ],
      depth: [
        'Measured: at a large currency dealer, stop orders clustered just beyond round numbers, and rates moved unusually fast once they got there. The effect lasted for hours, not days (Osler, New York Fed, 2002).',
        'Interpretation: saying who wanted the move. The same chart appears with or without intent.'
      ],
      takeaway:
        'Place the stop where the idea is wrong, with a margin beyond the obvious level, and size for it.',
      mistake:
        'Removing the stop because "they will come for it". The rare large loss costs more than all the sweeps.',
      terms: ['sweep', 'stopOrder', 'slippage']
    },
    {
      id: 'deltaHedging',
      group: OPTIONS,
      title: 'Delta hedging',
      difficulty: 'Advanced',
      definition:
        'A dealer who sells you a call does not want to bet against you. It buys shares in proportion to the delta, then adjusts as the delta changes.',
      figures: ['DeltaHedge'],
      formula: {
        rule: 'Shares of the hedge = contracts × 100 × delta',
        where: [
          ['contracts', 'the number of options sold'],
          ['100', 'the shares in one standard US equity option'],
          ['delta', 'how much the option moves when the share moves by 1: from 0 to 1 for a call'],
          ['gamma', 'how much the delta itself changes when the share moves by 1']
        ],
        example:
          '10 calls sold: 400 shares at a delta of 0.40, 550 at 0.55. The dealer buys 150 while price rises.'
      },
      points: [
        'The higher the gamma, the more often the hedge must change. Gamma is highest close to the strike, a short time before expiry.',
        'These purchases and sales are mechanical: they say nothing about the value of the company.'
      ],
      takeaway: 'Options move shares through the hedges of those who sold or bought them.',
      terms: ['deltaHedging', 'delta', 'gamma', 'marketMaker']
    },
    {
      id: 'gammaSign',
      group: OPTIONS,
      title: 'Positive and negative dealer gamma',
      difficulty: 'Advanced',
      definition:
        'Dealers who hold more options than they sold are long gamma: their hedges go against the move. Those who sold more are short gamma: their hedges follow it.',
      figures: ['GammaSigns'],
      table: {
        head: ['Dealers', 'If price rises', 'If price falls', 'Effect'],
        rows: [
          ['Long gamma', 'Sell', 'Buy', 'Damps the moves'],
          ['Short gamma', 'Buy', 'Sell', 'Amplifies the moves']
        ]
      },
      depth: [
        'Measured on US stocks: the more options the hedgers hold, the lower the volatility that follows, and the reverse (Pearson, Poteshman and White).',
        'Measured on the S&P 500: the last half hour tends to extend the move of the day when dealer gamma is negative, and that move fades over the next days (Baltussen and others, 2021).',
        "Interpretation: naming today's sign. Nobody outside the dealers sees their real positions."
      ],
      takeaway: 'The sign of gamma speaks of the size of the moves, never of their direction.',
      mistake: 'Reading negative gamma as "it will fall". It amplifies rises too.',
      terms: ['gamma', 'gex', 'volatility']
    },
    {
      id: 'gexMap',
      group: OPTIONS,
      title: 'Reading the GEX heatmap',
      difficulty: 'Advanced',
      definition:
        'The GEX button of a chart draws an estimate of the dealer gamma at each strike: green where hedging should damp the moves, red where it should amplify them.',
      figures: ['GexMap'],
      points: [
        'Call wall and put wall: the strikes with the most call gamma and the most put gamma. Often watched as a ceiling and a floor.',
        'Zero gamma: the price where the total changes sign.',
        'It needs a symbol with listed options: US stocks, ETFs, the S&P 500 and the Nasdaq 100.'
      ],
      depth: [
        'The calculation assumes that dealers bought the calls and sold the puts. This is the usual convention, not a fact: when the public rushes to buy calls, the real sign is the opposite.',
        'Open interest is updated once a day, so the options opened and closed today are missing.'
      ],
      takeaway: 'A map of places to watch, drawn with an assumption. Price decides.',
      mistake: 'Placing an order on a wall as if it were a guaranteed support.',
      terms: ['gex', 'gamma']
    },
    {
      id: 'pinning',
      group: OPTIONS,
      title: 'Pinning near expiry',
      difficulty: 'Advanced',
      definition:
        'On expiry day, some stocks finish very close to a strike where many options are open, as if they were held there.',
      figures: ['ExpiryPin'],
      points: [
        'Mechanism: when hedgers are long gamma at that strike, they buy just below it and sell just above it.',
        'Once the options have expired, the hold disappears.'
      ],
      depth: [
        'Measured: closing prices of US stocks with options cluster at the strikes on expiry days. The average effect is small, a fraction of a percent. The authors point to the hedges, and also to some manipulation by trading firms (Ni, Pearson and Poteshman, 2005).',
        'Interpretation: "max pain", the idea that price is led to the strike where option buyers lose the most.'
      ],
      takeaway:
        'A slight tendency, visible over many stocks. On a single one, any news outweighs it.',
      mistake: 'Selling options on the assumption that the pin will hold.',
      terms: ['pinning', 'gamma']
    },
    {
      id: 'gammaSqueeze',
      group: OPTIONS,
      title: 'Gamma ramp and gamma squeeze',
      difficulty: 'Advanced',
      definition:
        'Large purchases of calls leave dealers short gamma. They buy shares as price rises, which lifts price and calls for more shares.',
      figures: ['GammaSqueezeLoop'],
      points: [
        'Ramp: many calls open on strikes that follow one another above the price. Each one passed calls for more hedging.',
        'It also works backwards: when the calls are sold or expire, dealers sell their shares.'
      ],
      depth: [
        'It requires that the public buys the calls and that dealers sell them. Heavy option volume alone proves nothing.',
        'GameStop, January 2021, is often given as the model. The staff of the US regulator found no evidence of it: the jump in volume came mostly from puts, and market makers were buying calls, not selling them.'
      ],
      takeaway:
        'The mechanism is real. Proving it on a given day takes data that the public does not have.',
      mistake:
        'Buying short-dated calls after the jump: volatility is already expensive, and time runs against you.',
      terms: ['gammaSqueeze', 'gamma', 'deltaHedging']
    },
    {
      id: 'shortInterest',
      group: SHORTS,
      title: 'Short interest and days to cover',
      difficulty: 'Intermediate',
      definition:
        'A short seller sells borrowed shares and must buy them back one day. Short interest counts the shares sold short and not bought back yet.',
      formula: {
        rule: 'Short % of float = shares short ÷ float × 100\nDays to cover = shares short ÷ average daily volume',
        where: [
          ['shares short', 'the short positions still open on the day of the count'],
          [
            'float',
            'the shares that can really be traded, without those of insiders and locked holders'
          ],
          ['average daily volume', 'the shares traded on a usual day'],
          ['days to cover', 'the days needed to buy everything back if shorts were the only buyers']
        ],
        example:
          '12 million short, float of 60 million, 3 million traded a day: 20% of the float, 4 days to cover.'
      },
      points: [
        'High short interest means two things at once: many informed sellers doubt the company, and many purchases are still to come.',
        'The ticker details of the app show it for US stocks, with the date of the count.'
      ],
      depth: [
        'It can exceed 100%: a borrowed share that was sold can be lent again by its new owner. It reached about 123% of the float for GameStop in January 2021.',
        'Part of it is not a bet on a fall: shorts also hedge convertible bonds, options or an index.'
      ],
      takeaway:
        'Compare it with the past of the same stock and with its volume, not with a fixed number.',
      mistake: 'Buying a stock only because it is heavily shorted. Short sellers are often right.',
      terms: ['shortInterest', 'daysToCover', 'float']
    },
    {
      id: 'borrow',
      group: SHORTS,
      title: 'The cost of borrowing',
      difficulty: 'Intermediate',
      definition:
        'The borrow fee is the yearly rate paid to borrow shares, charged every day. It is tiny for large stocks and can become huge when few shares are left to lend.',
      formula: {
        rule: 'Cost = position value × yearly fee × days ÷ 365',
        where: [
          ['position value', 'shares short × current price: it grows when price rises'],
          ['yearly fee', 'the rate asked by the lender, as a fraction: 0.30 for 30%'],
          ['days', 'the calendar days the position is kept; some brokers count 360 days in a year']
        ],
        example:
          '10,000 short for 30 days at 30%: 10,000 × 0.30 × 30 ÷ 365 = 247, or 2.5% of the position.'
      },
      points: [
        'The fee can change every day, and the lender can ask for the shares back (a recall), which forces a purchase.',
        'The short seller also pays the dividends to the lender.'
      ],
      depth: [
        'For scale, from the US regulator: an average of 1.5% a year between 2007 and 2018; around 25% for GameStop in January 2021, after more than 100% in the spring of 2020.'
      ],
      takeaway:
        'A rising fee shows that shares are getting scarce, sooner than the official short interest does.',
      mistake: 'Forgetting that the loss of a short has no limit, while its gain stops at 100%.',
      terms: ['borrowFee', 'shortInterest']
    },
    {
      id: 'shortSqueeze',
      group: SHORTS,
      title: 'Short squeeze',
      difficulty: 'Intermediate',
      definition:
        'Price rises, short sellers lose, and some must buy to close: by choice, by a margin call or by a recall. Their purchases push price higher.',
      figures: ['ShortSqueeze'],
      points: [
        'Fuel: high short interest, many days to cover, an expensive borrow, a small float.',
        'Spark: a surprise that brings new buyers. Without it, nothing happens, sometimes for years.',
        'The end is often brutal: once the shorts are out, a large and hurried buyer is gone.'
      ],
      depth: [
        "In the GameStop case, the regulator's staff did see large short sellers buying back during the sharpest rises. That was a small part of all purchases, and price stayed high afterwards: it credits the enthusiasm of buyers for the weeks that followed."
      ],
      takeaway: 'The figures show the fuel. They say neither when nor whether it will burn.',
      mistake: 'Joining after several vertical bars, with a stop that a single bar can jump over.',
      terms: ['shortSqueeze', 'daysToCover', 'borrowFee']
    },
    {
      id: 'shortDelay',
      group: SHORTS,
      title: 'Figures that arrive late',
      difficulty: 'Intermediate',
      definition:
        'In the United States, brokers report short positions twice a month. The figure is published on the seventh business day after the count.',
      figures: ['ShortDataDelay'],
      points: [
        'The dates of the drawing are those of late 2026.',
        'During a squeeze, the published figure describes the situation before it.'
      ],
      depth: [
        'The daily "short volume" is something else: the trades of one day marked as short, many of them made by market makers who buy back within minutes. A high share of short volume does not mean that short interest is rising.'
      ],
      takeaway: 'Always read the date of the count next to the figure.',
      mistake: 'Adding up daily short volumes to estimate short interest.',
      terms: ['shortInterest']
    },
    {
      id: 'trustSources',
      group: BELIEFS,
      title: 'Before you read: official does not mean neutral',
      difficulty: 'Intermediate',
      definition:
        'The figures and the rules of this section come from official sources and published studies. Reading them as proof that all is well assumes that markets are fair and well policed. That part is a matter of trust, and it is left to you.',
      points: [
        'Regulators can have conflicts of interest. Staff move between them and the firms they watch (the revolving door), and some are paid by those firms: FINRA, which oversees US brokers, lives on the fees of its members.',
        'A sanction can be small next to the gain or to the size of the firm. It then looks like a cost of doing business more than a deterrent.',
        'Example: in 2011 a large US bank agreed to pay 285 million dollars over a mortgage product: 160 of profit, 30 of interest and a penalty of 95, with nothing admitted or denied. The judge refused the deal at first and called the sum pocket change for such a bank. An appeals court ruled that he had used the wrong standard, and he approved it in 2014.',
        'A case shows what was found and pursued. What was missed, or settled without admission, does not appear in it.'
      ],
      depth: [
        'The evidence is mixed. A 2015 study of lawyers of the US regulator found that the prospect of a private job mostly went with tougher enforcement, with some signs of the opposite in Washington and where defense firms employed many former colleagues.',
        'The other side: FINRA states that its budget counts on no fines and that pay does not depend on them. In 2018 the futures regulator fined two banks for the practices mentioned in the next card: rules are enforced too, not always and not everywhere.',
        'Sources: SEC v. Citigroup Global Markets (settlement of 2011, appeal of June 2014); deHaan, Kedia, Koh and Rajgopal, Journal of Accounting and Economics (2015); FINRA, financial reports and report on the use of fines.'
      ],
      takeaway:
        'Use official data for what it measures, and keep your own judgment on what it means.',
      mistake:
        'Going to either extreme: "it is official, so it is fair" or "they are all corrupt, so nothing is true".',
      terms: ['revolvingDoor', 'marketMaker']
    },
    {
      id: 'factOrBelief',
      group: BELIEFS,
      title: 'Documented or believed?',
      difficulty: 'Intermediate',
      definition:
        'These mechanisms are real, and often used to explain everything afterwards. Here is where the evidence stops.',
      table: {
        head: ['Popular belief', 'What is documented', 'What is not'],
        rows: [
          [
            'Market makers hunt your stops',
            'Stops cluster and speed price up. In 2018 the US futures regulator fined two banks whose traders had, among other things, triggered stops of clients in metals',
            'That it is the usual cause of sweeps, or that a small order is worth a hunt'
          ],
          [
            'They see all my orders',
            'A broker sees the orders of its clients; a large dealer sees part of the flow',
            'That stops kept by your broker are visible to the whole market'
          ],
          [
            'Dealer gamma drives the market',
            'A measurable effect on volatility and on the end of the day',
            'A reliable direction, or exact levels from public data'
          ],
          [
            'Price goes to max pain',
            'A small clustering at strikes on expiry days',
            'A target known in advance'
          ],
          [
            'High short interest means a squeeze',
            'Covering can speed up a rise',
            'A date, or a high probability'
          ]
        ]
      },
      depth: [
        'Sources: Osler, New York Fed Staff Report 150 (2002); CFTC releases 7682-18 and 7683-18 (2018); Pearson, Poteshman and White; Ni, Pearson and Poteshman (2005); Baltussen, Da, Lammers and Martens (2021); SEC staff report on early 2021 (October 2021); FINRA, short interest reporting.'
      ],
      takeaway:
        'You do not need to know who moved price. You need a plan that survives both explanations.',
      mistake:
        'Blaming manipulation for each loss: it removes the only thing you can correct, your own plan.',
      terms: ['sweep', 'gex', 'shortSqueeze']
    }
  ]
}
