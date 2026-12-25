import type { Topic } from '../types'

const AVERAGES = 'Averages'
const SIDE = 'Strength and side'
const STOPS = 'Lines that follow a trend'

export const indicatorTrend: Topic = {
  id: 'trend',
  title: 'Trend',
  concepts: [
    {
      id: 'ma',
      group: AVERAGES,
      title: 'Moving averages',
      difficulty: 'Beginner',
      definition:
        'A moving average draws the average price of the last N bars. It smooths the noise and lags behind price.',
      figures: ['MaTypes'],
      points: [
        'SMA: every bar counts the same. EMA: recent bars count more.',
        'Short length: close to price, many signals. Long length: calm, late.'
      ],
      formula: {
        rule: 'EMA = previous EMA + α × (close − previous EMA)\nα = 2 ÷ (N + 1)',
        example: 'N = 9 gives α = 0.2. EMA at 100, close at 110: 100 + 0.2 × 10 = 102.',
        where: [
          ['N', 'the length: the number of bars of the average'],
          ['α (alpha)', 'the weight of the newest bar, between 0 and 1'],
          ['close', 'the closing price of the current bar'],
          ['previous EMA', 'its value one bar earlier']
        ]
      },
      takeaway: 'Its slope and the side price is on describe the trend. It predicts nothing.',
      mistake: 'Treating an average as a precise wall. It is a moving zone at best.',
      terms: ['ma', 'lagging']
    },
    {
      id: 'cross',
      group: AVERAGES,
      title: 'Crossovers: trend or sideways?',
      difficulty: 'Beginner',
      definition:
        'A fast average that crosses a slow one signals a change of direction, always late.',
      figures: ['MaCross'],
      points: [
        'In a trend, one crossover can capture a large part of the move.',
        'In a sideways market, each crossover arrives when the swing is over.'
      ],
      takeaway:
        'Few large wins must pay for many small losses: this is the nature of the method, not a fault of the settings.',
      mistake: 'Changing the lengths after each losing series.',
      terms: ['ma', 'regime']
    },
    {
      id: 'maWeights',
      group: AVERAGES,
      title: 'RMA and WMA: other weights',
      difficulty: 'Advanced',
      definition:
        'Every average of N bars answers one question: how much does each bar count? The WMA favours recent bars in a straight line; the RMA forgets old bars very slowly.',
      figures: ['MaWeights'],
      points: [
        'WMA (weighted): the newest bar counts N times, the one before N − 1 times, down to once. Quick to turn, and a bar older than N no longer counts at all.',
        'RMA (Wilder, also called SMMA): an EMA with a smaller α, 1 ÷ N. At the same length it is the calmest and the latest of the four.'
      ],
      table: {
        head: ['Length 14', 'Weights', 'Half of a jump covered in'],
        rows: [
          ['WMA', 'Straight line down', '5 bars'],
          ['EMA', 'Fading curve, α = 2 ÷ 15', '5 bars'],
          ['SMA', 'All equal', '7 bars'],
          ['RMA', 'Slow fading curve, α = 1 ÷ 14', '10 bars']
        ]
      },
      formula: {
        rule: 'WMA = (N × close + (N − 1) × previous close + … + 1 × oldest close) ÷ (N × (N + 1) ÷ 2)\nRMA = (previous RMA × (N − 1) + close) ÷ N',
        example:
          'WMA of 10, 11, 13 (N = 3): (3 × 13 + 2 × 11 + 1 × 10) ÷ 6 = 11.83; their SMA is 11.33. RMA with N = 14, at 100, close at 114: (100 × 13 + 114) ÷ 14 = 101.',
        where: [
          ['N', 'the length: the number of bars of the average'],
          ['close', 'the closing price of the current bar'],
          ['oldest close', 'the close N − 1 bars before the current one'],
          ['previous RMA', 'its value one bar earlier']
        ]
      },
      depth: [
        'An RMA of N is exactly an EMA of 2N − 1: RMA 14 = EMA 27. Compare lengths with that in mind.',
        'The RMA is inside the RSI, the ATR and the ADX in their original versions. Computing them with an EMA or an SMA gives other values, which explains many gaps between two platforms.',
        'The WMA is the brick of the Hull average, which combines three of them to cut the delay, at the price of overshooting sharp turns.'
      ],
      takeaway:
        'WMA to react, RMA to smooth. The type changes the delay just as the length does: neither one predicts more.',
      mistake: 'Comparing an RMA 14 and an EMA 14 as if they were the same speed.',
      terms: ['ma', 'lagging', 'rsi', 'atr', 'adx']
    },
    {
      id: 'hull',
      group: AVERAGES,
      title: 'Hull moving average',
      difficulty: 'Intermediate',
      definition:
        'The Hull average (HMA, Alan Hull, 2005) combines three weighted averages to stay smooth and lag much less than an SMA or an EMA of the same length.',
      figures: ['HullAverage'],
      points: [
        'Reading: its slope. It turns up or down within a few bars of price.',
        'Usual settings: 9 to 21 for swings, 55 or more for a trend. The Hull MA of the app starts at 21, NS Hull Suite at 55 and colors the band by comparing the average with its value two bars earlier.'
      ],
      formula: {
        rule: 'HMA = WMA over √N bars of (2 × WMA of N ÷ 2 bars − WMA of N bars)',
        example:
          'N = 16: the 8-bar WMA is at 106, the 16-bar one at 102. 2 × 106 − 102 = 110, then a 4-bar WMA of this series smooths it.',
        where: [
          ['N', 'the length'],
          ['WMA', 'the weighted average: the newest bar counts the most'],
          ['√N', 'the square root of the length, rounded']
        ]
      },
      depth: [
        'The subtraction adds back the distance that the slow average lost. After a sharp turn that correction is too large for a few bars: the line can run past price.'
      ],
      takeaway: 'Less delay, not more foresight. It gives its false signals sooner too.',
      mistake:
        'Using it as a support: it follows price so closely that it is crossed all the time.',
      terms: ['hma', 'ma', 'lagging']
    },
    {
      id: 'bmsb',
      group: AVERAGES,
      title: 'Bull market support band (BMSB)',
      difficulty: 'Intermediate',
      definition:
        'The zone between two weekly averages, the 20-week SMA and the 21-week EMA. It is mostly used on Bitcoin, to tell a pullback in a bull market from the end of it.',
      figures: ['SupportBand'],
      points: [
        'Price above the band, and the band rising: the long-term trend is up. Pullbacks often come near it.',
        'Several weekly closes below it, then a rebound that fails at the band: the trend has probably changed.',
        'Usual settings: 20 and 21 weeks. NS Bull Market Support Band keeps the weekly values on any timeframe.'
      ],
      formula: {
        rule: 'Line 1 = SMA of the last 20 weekly closes\nLine 2 = EMA of 21 weekly closes',
        example: 'SMA at 60,000 and EMA at 62,000: the band goes from 60,000 to 62,000.',
        where: [
          ['SMA', 'the simple average: every week counts the same'],
          ['EMA', 'the exponential average: recent weeks count more']
        ]
      },
      depth: [
        'The current week is not over, so its values still move. Judge the band on weekly closes.',
        'It is known from a handful of Bitcoin cycles. That is a very small sample, chosen after the fact.'
      ],
      takeaway: 'A slow trend filter with a catchy name. Nothing forces price to respect it.',
      mistake: 'Buying each touch of the band. In a bear market the same band acts as a ceiling.',
      terms: ['bmsb', 'ma', 'regime']
    },
    {
      id: 'adx',
      group: SIDE,
      title: 'ADX and DMI: strength and side',
      difficulty: 'Intermediate',
      definition:
        'The DMI is a set of two lines, +DI and −DI, that measure the push of the rises and of the falls. The ADX measures how far apart they are: the strength of the trend, from 0 to 100, whatever its side.',
      figures: ['AdxStrength', 'DmiLines'],
      points: [
        '+DI above −DI: buyers push further. Below: sellers do. A cross of the two is a change of side.',
        'ADX, common reading: under 20, no trend; above 25, a trend. These limits are habits, not laws.',
        'The two together: a DI cross with an ADX that rises from a low level is worth more than a cross under a flat ADX.',
        'Usual settings: 14 for both. NS DMI + ADX colors the ADX by steps (13, 25, 35, 50) and marks the bars where it fades.'
      ],
      formula: {
        rule: '+DM = high − previous high, if positive and larger than the fall of the low, else 0\n−DM = previous low − low, if positive and larger than the rise of the high, else 0\n+DI = 100 × RMA(+DM) ÷ RMA(true range), the same for −DI\nDX = 100 × |+DI − −DI| ÷ (+DI + −DI)\nADX = RMA(DX)',
        example: '+DI 30, −DI 10: DX = 100 × 20 ÷ 40 = 50. The ADX moves slowly towards it.',
        where: [
          ['+DM, −DM', 'directional movement: how far the bar went beyond the one before'],
          ['true range', 'the size of the bar, gaps included, as in the ATR'],
          ['RMA', 'the slow average of Wilder, over 14 bars'],
          ['| |', 'the distance without its sign']
        ]
      },
      depth: [
        'The ADX is smoothed twice, so it turns late: it can still rise when the trend has already ended.',
        'In a range the DI lines cross again and again. Without the ADX as a filter, each cross would be a signal.'
      ],
      takeaway:
        'DI lines for the side, ADX for the strength: trend tools when it is high, range tools when it is low.',
      mistake: 'Reading a rising ADX as bullish. It also rises in a crash.',
      terms: ['adx', 'dmi', 'regime', 'atr']
    },
    {
      id: 'ichimoku',
      group: SIDE,
      title: 'Ichimoku cloud',
      difficulty: 'Advanced',
      definition:
        'Five lines made from the middles of past ranges. Two of them, drawn ahead of price, enclose the cloud: a zone of support or resistance that also gives the trend.',
      figures: ['IchimokuCloud'],
      table: {
        head: ['Line', 'What it is', 'Reading'],
        rows: [
          ['Tenkan', 'Middle of 9 bars', 'Short-term balance'],
          ['Kijun', 'Middle of 26 bars', 'Medium-term balance, often retested'],
          ['Senkou A', 'Mean of Tenkan and Kijun', 'One edge of the cloud, drawn ahead'],
          ['Senkou B', 'Middle of 52 bars', 'The other edge, slower and flatter'],
          ['Chikou', 'The close, drawn 26 bars back', 'Compares price with the past']
        ]
      },
      points: [
        'Price above the cloud: uptrend. Below: downtrend. Inside: no clear side.',
        'Tenkan crossing above Kijun is bullish, more so above the cloud. The reverse is bearish.',
        'A thick cloud comes from a wide past range and is read as a stronger zone, a thin one as a weak one.',
        'Usual settings: 9, 26, 52, with a shift of 26 bars.'
      ],
      formula: {
        rule: 'Middle of N bars = (highest high + lowest low) ÷ 2\nSenkou A = (Tenkan + Kijun) ÷ 2, Senkou B = middle of 52 bars',
        example: '9-bar range from 98 to 106: Tenkan = 102. Kijun at 100: Senkou A = 101.',
        where: [
          ['highest high, lowest low', 'the extremes of the last N bars, the current one included'],
          [
            'shift',
            'both Senkou lines are drawn 26 bars ahead, the current bar counted as the first'
          ]
        ]
      },
      depth: [
        "The cloud ahead of price is not a forecast: it is today's balance, drawn further right. The cloud under the current bar was computed 26 bars ago.",
        '26 bars were about a month when Japanese markets also opened on Saturdays. Most people keep the numbers by habit.'
      ],
      takeaway: 'Start with the cloud alone: above, below or inside. The rest is detail.',
      mistake: 'Waiting for the five lines to agree: by then a good part of the move is done.',
      terms: ['ichimoku', 'support', 'lagging']
    },
    {
      id: 'supertrend',
      group: STOPS,
      title: 'Supertrend',
      difficulty: 'Intermediate',
      definition:
        'A line placed a few ATR away from the middle of the bars, on one side of price. It can only come closer to price, and changes side when a close crosses it.',
      figures: ['SupertrendLine'],
      points: [
        'Line below price: uptrend, and the line is a possible stop. Above: downtrend.',
        'Flat stretches of the line show where the move no longer progresses.',
        'Usual settings: ATR 10, factor 3. NS SuperTrend draws three at once: 21 and 1, 14 and 2, 10 and 3.'
      ],
      formula: {
        rule: 'Lower line = (high + low) ÷ 2 − factor × ATR\nUpper line = (high + low) ÷ 2 + factor × ATR',
        example: 'Middle of the bar 100, ATR 2, factor 3: lower line 94, upper line 106.',
        where: [
          ['factor', 'the number of ATR; a larger one gives fewer changes of side, and later ones'],
          ['ATR', 'the average true range of the last bars, often 10'],
          [
            'in an uptrend',
            'the lower line is drawn; it keeps its highest value until a close below it'
          ],
          [
            'in a downtrend',
            'the upper line is drawn; it keeps its lowest value until a close above it'
          ]
        ]
      },
      takeaway: 'One line gives a side and a stop. It says nothing about the odds of the trade.',
      mistake:
        'Tuning the factor until past trades look perfect. In a range every setting changes side for nothing.',
      terms: ['supertrend', 'atr', 'trailing']
    },
    {
      id: 'chandelier',
      group: STOPS,
      title: 'Chandelier exit (chandelier stop)',
      difficulty: 'Intermediate',
      definition:
        'A stop hung a few ATR below the highest point of the last bars, like a lamp from a ceiling. It rises with new highs and gives each market room in proportion to its volatility.',
      figures: ['ChandelierStop'],
      points: [
        'Long position: leave when a bar closes below the line. Short position: the same, upside down.',
        'Usual settings: 22 bars (about a month of trading days) and 3 ATR.'
      ],
      formula: {
        rule: 'Long stop = highest price of N bars − factor × ATR\nShort stop = lowest price of N bars + factor × ATR',
        example: 'Highest 120, ATR 2, factor 3: 120 − 6 = 114.',
        where: [
          ['N', 'the number of bars looked back, 22 by default, also the length of the ATR'],
          [
            'highest price',
            'the original takes the highs; the Chandelier Exit of the app takes the closes unless you untick it'
          ],
          ['factor', 'the number of ATR, 3 by default']
        ]
      },
      depth: [
        'Two versions are included. Chandelier Exit never lets the stop move back while its side holds. NS Chandelier-SAR Stop (ATR 10, 20 bars, 3) looks at the highs since the last change of side and does not lock the stop: it can step back when the ATR grows.',
        'Against the Supertrend: that one starts from the middle of each bar, this one from the extreme of the whole move.'
      ],
      takeaway: 'It answers one question: when does this trend stop being worth holding?',
      mistake:
        'Moving the stop by hand below the line "to give it a chance". Then it is no longer a rule.',
      terms: ['chandelier', 'atr', 'trailing']
    },
    {
      id: 'sar',
      group: STOPS,
      title: 'Parabolic SAR',
      difficulty: 'Intermediate',
      definition:
        'A dot on each bar marks a stop that follows the trend and speeds up as new extremes are made. When price touches it, the dots jump to the other side: stop and reverse.',
      figures: ['SarDots'],
      points: [
        'Dots below price: uptrend. Above: downtrend. The dot of the current bar is the stop.',
        'Usual settings: 0.02 at the start, 0.02 per new extreme, 0.2 at most. A smaller step gives more room.'
      ],
      formula: {
        rule: 'Next SAR = SAR + AF × (EP − SAR)',
        example: 'SAR 100, extreme 110, AF 0.06: 100 + 0.06 × 10 = 100.60.',
        where: [
          ['SAR', 'the value of the current bar'],
          [
            'EP',
            'extreme point: the highest high of the current uptrend, or the lowest low of the downtrend'
          ],
          [
            'AF',
            'acceleration factor: 0.02 when the trend starts, plus 0.02 at each new extreme, up to 0.2'
          ],
          [
            'limit',
            'in an uptrend the SAR is never above the lows of the last two bars, and the reverse'
          ]
        ]
      },
      depth: [
        'Time works against the position: even if price stops, the dot goes on getting closer. The method assumes that a trend that no longer advances is over.'
      ],
      takeaway: 'A trailing exit for clean trends. In a range it reverses at the worst places.',
      mistake:
        'Reversing the position at each jump. Many use it to leave only, and another tool to enter.',
      terms: ['sar', 'trailing', 'regime']
    }
  ]
}
