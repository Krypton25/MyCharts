import type { Topic } from '../types'

const AMOUNT = 'How much is traded'
const PRICES = 'At which price'
const FLOW = 'On which side'

export const indicatorVolume: Topic = {
  id: 'volume',
  title: 'Volume',
  concepts: [
    {
      id: 'basics',
      group: AMOUNT,
      title: 'Volume',
      difficulty: 'Beginner',
      definition:
        'Volume is the quantity traded during a bar. Each trade has one buyer and one seller.',
      points: [
        'Compare it with its own recent average, not with a fixed number.',
        'A breakout on high volume shows interest; on low volume it is more fragile.'
      ],
      takeaway: 'Volume measures participation, not direction.',
      mistake: 'Saying "more buyers than sellers". What differs is who is in a hurry.',
      terms: ['liquidity', 'absorption']
    },
    {
      id: 'vwap',
      group: PRICES,
      title: 'VWAP',
      difficulty: 'Intermediate',
      definition: 'The VWAP is the average price of a session weighted by volume.',
      figures: ['VwapSession'],
      formula: {
        rule: 'VWAP = Σ (typical price × volume) ÷ Σ volume',
        example: '10 units at 100 and 30 units at 102: (1,000 + 3,060) ÷ 40 = 101.50.',
        where: [
          ['Σ (sigma)', 'the sum over all the bars since the start of the session'],
          ['typical price', '(high + low + close) ÷ 3 of each bar'],
          ['volume', 'the volume of each bar']
        ]
      },
      points: [
        'Above it, the average buyer of the session is in profit.',
        'It restarts with each session, so it is an intraday tool. An anchored VWAP starts at an event of your choice.'
      ],
      takeaway: 'Large participants use it as a benchmark: a fair price of the day, not a signal.',
      terms: ['vwap', 'ma']
    },
    {
      id: 'profile',
      group: PRICES,
      title: 'Volume profile',
      difficulty: 'Advanced',
      definition: 'The profile shows the volume traded at each price instead of at each moment.',
      figures: ['VolumeProfile'],
      points: [
        'POC: the price with the most volume. Value area: the zone around it that holds a chosen share of the volume, usually 70%.',
        'High-volume areas slow price down, low-volume areas are often crossed quickly.',
        'Usual settings: the day, the week, a move of your choice or the bars on screen. Fewer rows give a coarser and more stable shape.',
        'In the app: the visible range profile follows the screen, and its value area starts at 30%, to change in its settings; NS Multi-FRVP does the day, the week and the month at 70%.'
      ],
      formula: {
        rule: 'Volume of a row = Σ volume of the bar × part of the bar inside the row\nValue area = POC, then the busier neighbor, again and again, until the share is reached',
        example:
          'A bar of 1,000 units from 100 to 104, rows of 1: each of the four rows receives 250.',
        where: [
          ['row', 'a small slice of prices'],
          ['Σ (sigma)', 'the sum over the bars of the period'],
          ['part of the bar inside the row', 'the height they share ÷ the height of the bar']
        ]
      },
      depth: [
        'The result depends on the period chosen and on how the volume of each bar is spread over its range: it is an estimate unless built from every trade.'
      ],
      takeaway: 'It shows where the market agreed on a price.',
      mistake:
        'Comparing two profiles of different periods, or trusting a POC that moves as you scroll.',
      terms: ['volumeProfile', 'poc', 'support']
    },
    {
      id: 'obv',
      group: FLOW,
      title: 'OBV',
      difficulty: 'Intermediate',
      definition:
        'On-balance volume adds the volume of each bar that closes higher and subtracts that of each bar that closes lower.',
      figures: ['ObvLead'],
      formula: {
        rule: 'OBV = previous OBV ± volume',
        example: 'A rising bar with 500, then a falling bar with 200: +500 − 200 = +300.',
        where: [
          ['volume', 'the volume of the bar'],
          [
            '±',
            'added if the bar closes above the previous close, subtracted if below, nothing if equal'
          ],
          ['previous OBV', 'the running total one bar earlier']
        ]
      },
      takeaway: 'Only its shape matters. Its value depends on where the history starts.',
      mistake: 'Expecting OBV to lead every breakout. Often it simply follows price.',
      terms: ['obv', 'divergence']
    },
    {
      id: 'cmf',
      group: FLOW,
      title: 'CMF',
      difficulty: 'Advanced',
      definition:
        'Chaikin money flow weighs volume by the place of the close within the bar, then averages it over N bars. It goes from −1 to +1.',
      formula: {
        rule: 'Multiplier = ((close − low) − (high − close)) ÷ (high − low)\nCMF = Σ (multiplier × volume) ÷ Σ volume',
        example: 'High 10, low 6, close 9: (3 − 1) ÷ 4 = +0.5.',
        where: [
          [
            'multiplier',
            'the place of the close in the bar: +1 at the high, 0 in the middle, −1 at the low'
          ],
          ['Σ (sigma)', 'the sum over the last N bars, often 20'],
          ['volume', 'the volume of each bar']
        ]
      },
      points: ['Above zero: closes near the highs, on volume. Below zero: the opposite.'],
      takeaway: 'It reads pressure inside the bars, which OBV ignores.',
      mistake: 'Taking a value near zero for a signal. It is the absence of one.',
      terms: ['cmf', 'obv']
    },
    {
      id: 'mfi',
      group: FLOW,
      title: 'MFI and OIMFI',
      difficulty: 'Advanced',
      definition:
        'The Money Flow Index (MFI) is an RSI weighted by volume, from 0 to 100. The OIMFI is the same calculation with the open interest of a futures market in place of the volume.',
      figures: ['MoneyFlow', 'OpenInterestFlow'],
      points: [
        'MFI above 80: nearly all the money of the last bars traded on rising prices. Below 20: on falling ones.',
        'A divergence between price and the MFI says that the last push drew less volume.',
        'OIMFI: rises count more when many contracts are open. It needs a market with open interest (futures, perpetuals).',
        'Usual settings: 14 bars, levels 80 and 20. The app includes the MFI, not the OIMFI.'
      ],
      formula: {
        rule: 'Flow = TP × volume (MFI) or TP × open interest (OIMFI)\nIndex = 100 − 100 ÷ (1 + Σ flow of the bars where TP rises ÷ Σ flow of those where it falls)',
        example: 'Rising flows 300, falling flows 100: 100 − 100 ÷ 4 = 75.',
        where: [
          ['TP', 'typical price: (high + low + close) ÷ 3'],
          ['Σ (sigma)', 'the sum over the last N bars, 14 by default'],
          ['open interest', 'the number of contracts open at the end of the bar']
        ]
      },
      depth: [
        'Volume starts from zero at each bar, open interest is a stock that changes by a few percent. Every bar of an OIMFI therefore weighs about the same: it is close to the share of rising bars, and says little about new money.',
        'Versions of the OIMFI differ, and some use the change of the open interest instead. Read the code before comparing two of them.'
      ],
      takeaway:
        'MFI: is the volume on the side of the move? OIMFI: a rarer variant, to read with more care.',
      mistake:
        'Reading more open interest as more buyers. Each contract has one buyer and one seller.',
      terms: ['mfi', 'oimfi', 'openInterest', 'rsi']
    }
  ]
}
