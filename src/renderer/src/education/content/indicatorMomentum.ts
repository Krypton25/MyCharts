import type { Topic } from '../types'

const LIMITED = 'Between two limits'
const FREE = 'Without limits'
const COUNT = 'Counting bars'

export const indicatorMomentum: Topic = {
  id: 'momentum',
  title: 'Momentum',
  concepts: [
    {
      id: 'rsi',
      group: LIMITED,
      title: 'RSI in a trend and in a range',
      difficulty: 'Beginner',
      definition:
        'The RSI compares the average gains and the average losses of the last N bars, on a scale from 0 to 100.',
      figures: ['RsiRegimes'],
      points: [
        'Above 70 is called overbought, below 30 oversold: the move was fast, nothing more.',
        'In an uptrend the RSI often stays between about 40 and 90; in a downtrend, between about 10 and 60.'
      ],
      formula: {
        rule: 'RSI = 100 − 100 ÷ (1 + average gain ÷ average loss)',
        example: 'Average gain 2, average loss 1: 100 − 100 ÷ 3 = 66.7.',
        where: [
          [
            'average gain',
            'the average rise of the bars that close higher, over the last N bars (the others count as 0)'
          ],
          ['average loss', 'the same for the bars that close lower, as a positive number'],
          ['N', 'the length, often 14; the usual version smooths both averages']
        ]
      },
      takeaway: 'RSI at 70: strength in an uptrend, possible top in a range.',
      mistake: 'Selling because "it is overbought". It can stay so for weeks.',
      terms: ['rsi', 'regime']
    },
    {
      id: 'stochastic',
      group: LIMITED,
      title: 'Stochastic',
      difficulty: 'Intermediate',
      definition:
        'The Stochastic tells where the close sits within the range of the last N bars, from 0 at the lowest low to 100 at the highest high.',
      figures: ['StochasticRange'],
      points: [
        'Above 80 the close is near the top of the range, below 20 near the bottom.',
        'It suits ranges. In a trend it sticks to one edge, which is a sign of strength.',
        'Usual settings: 14 bars, with a 3-bar average (%D) as the signal line.'
      ],
      formula: {
        rule: '%K = (close − lowest low) ÷ (highest high − lowest low) × 100\n%D = average of the last 3 values of %K',
        example: 'Range 100 to 110 with a close at 108: %K = 80.',
        where: [
          ['%K', 'the main line of the Stochastic'],
          ['lowest low, highest high', 'the extremes of the last N bars'],
          ['N', 'the length, often 14']
        ]
      },
      takeaway: 'It measures the place in the range, not the speed of the move.',
      mistake: 'Selling every reading above 80 in an uptrend.',
      terms: ['stochastic', 'rsi', 'regime']
    },
    {
      id: 'stochRsi',
      group: LIMITED,
      title: 'Stochastic RSI',
      difficulty: 'Intermediate',
      definition:
        'The Stochastic formula applied to the RSI instead of price: where does the RSI sit within its own range of the last 14 bars?',
      figures: ['StochRsiLines'],
      points: [
        'Above 80: the RSI is near its recent top, below 20 near its bottom. The RSI itself may be at 55.',
        'It reaches its limits many times where the RSI hardly moves: a timing tool for pullbacks, with the trend.',
        'Usual settings: RSI 14, range 14, K and D smoothed over 3 bars. Some platforms write it from 0 to 1.'
      ],
      formula: {
        rule: 'StochRSI = (RSI − lowest RSI) ÷ (highest RSI − lowest RSI) × 100\nK = 3-bar average of it, D = 3-bar average of K',
        example: 'RSI between 40 and 60 over 14 bars, now at 55: 15 ÷ 20 × 100 = 75.',
        where: [
          ['RSI', 'the value of the current bar, 14 bars long'],
          ['lowest RSI, highest RSI', 'its extremes over the last 14 bars']
        ]
      },
      depth: [
        'It is an indicator of an indicator, two steps away from price. A move of one point of the RSI can send it from 0 to 100 in a quiet market.'
      ],
      takeaway: 'More signals than the RSI, not better ones. The trend must filter them.',
      mistake:
        'Counting the RSI and the Stochastic RSI as two confirmations. The second is made of the first.',
      terms: ['stochRsi', 'rsi', 'stochastic']
    },
    {
      id: 'williamsR',
      group: LIMITED,
      title: 'Williams %R',
      difficulty: 'Intermediate',
      definition:
        "Larry Williams's %R measures how far the close is from the highest high of the last N bars, from 0 (at the high) to −100 (at the low).",
      figures: ['WilliamsLine'],
      points: [
        'Above −20: near the top of the range. Below −80: near the bottom.',
        'Failure to come back near 0 on a new push: the buyers are losing strength.',
        'Usual settings: 14 bars.'
      ],
      formula: {
        rule: '%R = (highest high − close) ÷ (highest high − lowest low) × −100',
        example: 'Range 100 to 110 with a close at 108: 2 ÷ 10 × −100 = −20.',
        where: [
          ['highest high, lowest low', 'the extremes of the last N bars'],
          ['N', 'the length, often 14']
        ]
      },
      depth: [
        'It is the raw Stochastic minus 100: %K at 80 is %R at −20, on every bar. Only the smoothing usually shown with the Stochastic makes them look different.'
      ],
      takeaway: 'One of the two is enough: %R or the Stochastic, never both.',
      mistake: 'Reading the scale upside down: −10 is a high value, −90 a low one.',
      terms: ['williamsR', 'stochastic']
    },
    {
      id: 'ultimate',
      group: LIMITED,
      title: 'Ultimate oscillator',
      difficulty: 'Advanced',
      definition:
        'Also from Larry Williams (1976): it blends the buying pressure of three lengths, so that one abrupt bar does not decide everything. It goes from 0 to 100.',
      figures: ['UltimateSignal'],
      points: [
        'Above 70: strong push up. Below 30: strong push down. Around 50: balance.',
        'Usual settings: 7, 14 and 28 bars, with weights of 4, 2 and 1.'
      ],
      steps: [
        'Bullish divergence: price makes a lower low, the oscillator a higher one.',
        'The first low of the oscillator was below 30.',
        'The signal of its author comes when the oscillator passes the high made between the two lows. The bearish one is the mirror image, from above 70.'
      ],
      formula: {
        rule: 'BP = close − the lower of (low, previous close)\nTR = the higher of (high, previous close) − the lower of (low, previous close)\nA = Σ BP ÷ Σ TR\nUO = 100 × (4 × A7 + 2 × A14 + A28) ÷ 7',
        example: 'A7 = 0.6, A14 = 0.5, A28 = 0.4: 100 × (2.4 + 1 + 0.4) ÷ 7 = 54.3.',
        where: [
          ['BP', 'buying pressure: how far the close is above the low of the day, gap included'],
          ['TR', 'the true range of the bar'],
          ['A7, A14, A28', 'the ratio of the sums over the last 7, 14 and 28 bars']
        ]
      },
      takeaway:
        'Three lengths in one line: calmer than a short oscillator, faster than a long one.',
      mistake:
        'Using 70 and 30 as orders by themselves. The method needs the divergence and the break.',
      terms: ['ultimate', 'divergence']
    },
    {
      id: 'reverseRsi',
      group: LIMITED,
      title: "Reverse RSI (Cutler's version)",
      difficulty: 'Advanced',
      definition:
        'It turns the question around: which price must the next bar close at for the RSI to reach 30, 50 or 70? The answer is drawn on the price, as three lines.',
      figures: ['ReverseRsiLines'],
      points: [
        'Upper line: the close that would bring the RSI to 70. Lower line: to 30. Middle: to 50.',
        'A close beyond the previous upper line is exactly an RSI above 70, seen on the chart itself.',
        'Use: preparing a level, for an alert or an order, before the bar closes.',
        "Usual settings: 14 bars, levels 70, 50 and 30. Cutler's RSI uses simple averages, so its values differ from those of the ordinary RSI."
      ],
      formula: {
        rule: "Cutler's RSI = 100 × G ÷ (G + L), over N changes\nk = level ÷ (100 − level)\nIf k × L > G: price = close + k × L − G\nElse: price = close − (G ÷ k − L)",
        example:
          'G = 12, L = 8. Level 70: k = 2.33, k × L = 18.67 is above 12, so close + 6.67. Level 30: k = 0.43, G ÷ k = 28, so close − 20.',
        where: [
          ['G, L', 'the sum of the rises and the sum of the falls of the last N − 1 changes'],
          ['N', 'the length, 14: thirteen known changes and the one to come'],
          ['k', 'the ratio of gains to losses that gives the level'],
          ['close', 'the last close, from which the next bar starts']
        ]
      },
      depth: [
        'With the ordinary RSI the result also depends on where the history starts. With simple averages only the last 14 changes count, so the price needed is exact.'
      ],
      takeaway: 'The same information as the RSI, in a form that can be put in an order.',
      mistake: 'Taking the lines for supports and resistances. They follow price and hold nothing.',
      terms: ['reverseRsi', 'rsi']
    },
    {
      id: 'macd',
      group: FREE,
      title: 'MACD',
      difficulty: 'Intermediate',
      definition:
        'The MACD is the gap between a fast and a slow EMA (12 and 26 by default). Its signal line is a 9-bar EMA of that gap.',
      figures: ['MacdParts'],
      points: [
        'Above zero: the fast average is above the slow one, the trend is up.',
        'Shrinking histogram: the move is slowing down, not yet reversing.'
      ],
      depth: [
        'It is measured in price units: a MACD of 5 means nothing without the price. Two markets cannot be compared directly.'
      ],
      takeaway: 'Zero line for the direction, histogram for the pace.',
      mistake: 'Trading every signal cross in a market without a trend.',
      terms: ['macd', 'ma']
    },
    {
      id: 'roc',
      group: FREE,
      title: 'ROC: rate of change',
      difficulty: 'Intermediate',
      definition:
        'The rate of change (ROC) is the price change over N bars, in percent: the simplest measure of momentum.',
      points: [
        'Above zero: price is higher than N bars ago. A ROC that shrinks while price rises shows a slower climb.',
        'It has no limits: compare it with its own past.',
        'Usual settings: 12 bars; 20 or more for slower swings.'
      ],
      formula: {
        rule: 'ROC = (close ÷ close N bars ago − 1) × 100',
        example: 'From 100 to 110: ROC = +10%.',
        where: [['N', 'the length: how many bars back']]
      },
      depth: [
        'It has two ends: a jump that leaves the window after N bars moves the line as much as the one that enters it. A sudden change may come from an old bar.'
      ],
      takeaway: 'How far price has gone in N bars, in percent, whatever its level.',
      terms: ['roc', 'rsi']
    },
    {
      id: 'cci',
      group: FREE,
      title: 'CCI',
      difficulty: 'Intermediate',
      definition:
        'The Commodity Channel Index (Donald Lambert, 1980) counts how many usual deviations separate price from its average. Despite its name it works on any market.',
      figures: ['CciLine'],
      points: [
        'Between −100 and +100: ordinary moves. Beyond: an unusual push.',
        'Two opposite uses: joining the move above +100 (trend), or waiting for the return under it (range). Choose one beforehand.',
        'Usual settings: 20 bars, levels at ±100. Some use ±200 to keep the rarest moves only.'
      ],
      formula: {
        rule: 'CCI = (TP − SMA of TP) ÷ (0.015 × mean deviation)',
        example: 'TP 110, average 100, mean deviation 5: 10 ÷ 0.075 = 133.',
        where: [
          ['TP', 'typical price: (high + low + close) ÷ 3'],
          ['SMA of TP', 'its simple average over N bars, 20 by default'],
          ['mean deviation', 'the average distance between TP and that average over the N bars'],
          ['0.015', 'a constant chosen so that most values fall between −100 and +100']
        ]
      },
      takeaway: 'It has no ceiling: +250 is possible, and does not mean "too high".',
      mistake:
        'Selling at +100 as if it were an RSI of 70. In a trend that is often where the move starts.',
      terms: ['cci', 'regime']
    },
    {
      id: 'kst',
      group: FREE,
      title: 'KST: know sure thing',
      difficulty: 'Advanced',
      definition:
        "Martin Pring's KST adds up four rates of change, from short to long, each one smoothed. The longest counts the most, so the line shows the large swings of momentum.",
      figures: ['KstLines'],
      points: [
        'Above zero: momentum is positive on most horizons. Below: negative.',
        'A cross of its signal line warns of a turn; it is worth more with the trend and away from zero.',
        'Usual settings: changes over 10, 15, 20 and 30 bars, smoothed over 10, 10, 10 and 15, signal line of 9.'
      ],
      formula: {
        rule: 'KST = 1 × R1 + 2 × R2 + 3 × R3 + 4 × R4\nSignal = SMA of 9 values of the KST',
        example: 'R1 to R4 at 1%, 2%, 3% and 4%: 1 + 4 + 9 + 16 = 30.',
        where: [
          ['R1', '10-bar SMA of the 10-bar rate of change, in %'],
          ['R2', '10-bar SMA of the 15-bar one'],
          ['R3', '10-bar SMA of the 20-bar one'],
          ['R4', '15-bar SMA of the 30-bar one']
        ]
      },
      depth: [
        'Its scale depends on the market: 30 is large on an index and ordinary on a crypto. Compare it with its own past only.'
      ],
      takeaway: 'The name is a joke by its author: there is no sure thing, even here.',
      mistake: 'Trading each cross in a range, where the line turns around zero for nothing.',
      terms: ['kst', 'roc']
    },
    {
      id: 'tdSequential',
      group: COUNT,
      title: 'TD Sequential',
      difficulty: 'Advanced',
      definition:
        "Tom DeMark's method counts the bars of a one-way move to spot its exhaustion: 9 closes in a row on the same side of the close four bars earlier make a setup.",
      figures: ['TdCount'],
      points: [
        'Setup of 9 in a fall: the method expects a pause or a rebound of a few bars. In a rise, the reverse.',
        'Countdown to 13: in the full method it starts after the setup and counts closes beyond the extreme of two bars earlier, not necessarily in a row.',
        'Usual settings: a comparison with 4 bars earlier. NS TD Sequential shows the counts from 7 to 13 and marks 9 and 13.'
      ],
      formula: {
        rule: 'Up count = previous count + 1 if close > close 4 bars earlier, else 0\nDown count = previous count + 1 if close < close 4 bars earlier, else 0',
        example:
          'Eight closes in a row above the close four bars earlier, then a ninth: the count is 9. One close below, and it restarts from 0.',
        where: [
          ['count', 'the number shown above or below the bar'],
          ['close 4 bars earlier', 'the point of comparison, which moves with each bar']
        ]
      },
      depth: [
        'The 13 of the app is the same count carried on: 13 closes in a row. It is not the countdown of the original method, which has more conditions. Do not mix up the two when you read about it elsewhere.'
      ],
      takeaway: 'A clock for one-way moves. It says "this has lasted", not "this is over".',
      mistake:
        'Selling a 9 in a strong trend: counts can follow one another while price keeps going.',
      terms: ['tdSequential', 'invalidation']
    }
  ]
}
