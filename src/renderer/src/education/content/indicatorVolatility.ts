import type { Topic } from '../types'

const SIZE = 'Size of the moves'
const BANDS = 'Bands and channels'

export const indicatorVolatility: Topic = {
  id: 'volatility',
  title: 'Volatility',
  concepts: [
    {
      id: 'atr',
      group: SIZE,
      title: 'ATR and ATR%',
      difficulty: 'Beginner',
      definition:
        'The ATR is the average true range of the last N bars, in price units. ATR% divides it by the price.',
      figures: ['AtrPercent'],
      formula: {
        rule: 'True range = the largest of: high − low, |high − previous close|, |low − previous close|\nATR% = ATR ÷ close × 100',
        example:
          'High 52, low 50, previous close 48: true range = 52 − 48 = 4. ATR 2 on a price of 50 is 4%; ATR 6 on 200 is 3%.',
        where: [
          ['high, low, close', 'the prices of the current bar'],
          ['previous close', 'the close of the bar before; it counts the gaps'],
          ['| |', 'the distance without its sign'],
          ['ATR', 'the average of the true ranges of the last N bars, often 14']
        ]
      },
      points: ['ATR for stop distances. ATR% to compare two markets, or the same one years apart.'],
      takeaway:
        'A larger ATR does not always mean a more volatile market: the price may simply be higher.',
      mistake: 'Using a fixed stop in points on markets with very different ATRs.',
      terms: ['atr', 'volatility']
    },
    {
      id: 'hvp',
      group: SIZE,
      title: 'Historical volatility percentile (HVP)',
      difficulty: 'Advanced',
      definition:
        'The HVP says how unusual the present volatility is for this market: the share of the days of the past year that were calmer than today.',
      figures: ['HvpRank'],
      points: [
        'HVP 5: only 5% of the past year was calmer. Quiet times do not last, but they can go on for a while.',
        'HVP 95: almost everything was calmer. Moves are large, stops must be wider and sizes smaller.',
        'Usual settings: 30 bars for the volatility, 252 for the year of a stock, 365 for crypto. NS HVP Percentile adds a 30-bar average.'
      ],
      formula: {
        rule: 'r = ln(close ÷ previous close)\nHV = √(Σ (r − its 30-bar average)² ÷ 29) × √252\nHVP = share of the last 252 values of HV that are not above the current one, in %',
        example:
          'HV is 18% today. Of the 252 values before, 63 are at 18% or lower: HVP = 63 ÷ 252 = 25.',
        where: [
          ['r', 'the logarithmic change of a day'],
          ['its 30-bar average', 'the mean of the changes over the 30 bars that end on that day'],
          ['Σ (sigma)', 'the sum over the last 30 bars'],
          ['252', 'the trading days of a year: it scales the volatility and sets the window']
        ]
      },
      depth: [
        'By default the script of the app reads the close of the previous bar, so that the value does not change while the bar forms. It is one bar late on purpose.',
        'This is the past movement of price. The IV percentile of the options ranks the movement expected.'
      ],
      takeaway:
        'It compares a market with itself, so 20 means the same on a bond and on a small crypto.',
      mistake:
        'Reading a low value as a buy signal. It speaks of the size of the moves, never of their side.',
      terms: ['hvp', 'historicalVolatility', 'volatility']
    },
    {
      id: 'bands',
      group: BANDS,
      title: 'Bollinger Bands and Keltner Channel',
      difficulty: 'Intermediate',
      definition:
        'Both draw a band around an average. Bollinger uses the standard deviation of the closes, Keltner uses the ATR.',
      figures: ['BbSqueeze'],
      points: [
        'Squeeze: the Bollinger Bands slip inside the Keltner Channel. Volatility is unusually low.',
        'Expansion: the bands open again. In a strong move price can walk along a band.'
      ],
      depth: [
        'Two standard deviations hold about 95% of the values of a normal distribution. Prices are not normal: the real share is lower and extreme moves are more frequent.'
      ],
      takeaway: 'The squeeze announces movement, not direction.',
      mistake: 'Selling the upper band just because price touched it.',
      terms: ['bb', 'kc', 'volatility']
    },
    {
      id: 'width',
      group: BANDS,
      title: 'BB width',
      difficulty: 'Intermediate',
      definition:
        'BB width turns the distance between the two bands into a single line, relative to the middle one.',
      formula: {
        rule: 'BB width = (upper − lower) ÷ middle',
        example: 'Bands at 105 and 95 around 100: 10 ÷ 100 = 10%.',
        where: [
          ['middle', 'the moving average, often of 20 closes'],
          ['upper, lower', 'the middle plus and minus a number of standard deviations, often 2']
        ]
      },
      points: ['Its lowest level in several months is a simple way to find a squeeze.'],
      takeaway: 'Low width = quiet market. Combine it with the structure to choose a side.',
      terms: ['bb', 'atr']
    },
    {
      id: 'ttm',
      group: BANDS,
      title: 'TTM Squeeze',
      difficulty: 'Intermediate',
      definition:
        'John Carter turned the squeeze into an indicator: dots say whether the Bollinger Bands are inside the Keltner Channel, and a histogram shows the momentum that builds up meanwhile.',
      figures: ['TtmSqueezePane'],
      points: [
        'Red dots: squeeze on, volatility is unusually low. First green dot: it is released.',
        'Histogram above zero when it is released: the push is up. Below: down. Shrinking bars: the push is fading.',
        'Usual settings: 20 bars, 2 standard deviations, 1.5 ATR.'
      ],
      formula: {
        rule: 'Squeeze on = both Bollinger Bands inside the Keltner Channel\nMomentum = end of the line that best fits (close − center) over N bars\ncenter = mean of the middle of the N-bar range and of the SMA',
        example:
          'Average 100, standard deviation 1, ATR 2: Bollinger 98 to 102, Keltner 97 to 103. The first is inside the second: squeeze on.',
        where: [
          ['Bollinger Bands', 'SMA ± 2 standard deviations'],
          ['Keltner Channel', 'the same SMA ± 1.5 ATR'],
          ['N', 'the length of everything, 20 by default']
        ]
      },
      depth: [
        'NS TTM Squeeze / Bollinger / Keltner grades the compression with four channels: yellow at 2 ATR (one band inside is enough), orange at 1.5, red at 1 and fuchsia at 0.85. Its Keltner width is a simple average of the true range, so the dots of the two versions can differ by a bar or two.'
      ],
      takeaway: 'The dots say "soon", the histogram suggests a side, the structure confirms it.',
      mistake: 'Entering while the dots are still red: a squeeze can last for weeks.',
      terms: ['ttm', 'bb', 'kc']
    },
    {
      id: 'donchian',
      group: BANDS,
      title: 'Donchian channel',
      difficulty: 'Intermediate',
      definition:
        'The highest high and the lowest low of the last N bars, with their middle. It is the plainest way to say "a new 20-bar high".',
      figures: ['DonchianBreakout'],
      points: [
        'A close beyond the previous channel is a breakout of N bars, the base of many trend-following systems.',
        'A narrow channel shows a quiet market, a wide one a market that has traveled.',
        'Usual settings: 20 bars. A shorter channel, such as 10, often serves as the exit.'
      ],
      formula: {
        rule: 'Upper = highest high of N bars\nLower = lowest low of N bars\nMiddle = (upper + lower) ÷ 2',
        example: '20 bars between 95 and 105: upper 105, lower 95, middle 100.',
        where: [['N', 'the length, 20 by default; the current bar is included']]
      },
      depth: [
        'The current bar is part of the channel, so a close can never be above the upper line of its own bar. A rule must compare the close with the line of the bar before.'
      ],
      takeaway: 'Few wins, some of them large: breakout systems live on the rare long trends.',
      mistake:
        'Selling the upper line because it looks expensive: it is there because price is at its high.',
      terms: ['donchian', 'breakout', 'volatility']
    }
  ]
}
