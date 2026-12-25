import { harmonicSpec, ratioText, type HarmonicId } from '../../../../shared/autodraw/harmonics'
import type { EduTab } from '../types'
import { candlePatterns } from './candles'

// The textbook ranges the app itself looks for (Auto Harmonics)
const harmonicRow = (id: HarmonicId): readonly string[] => {
  const { name, fair, dOfXc } = harmonicSpec(id)
  return [
    name,
    ratioText(fair.ab),
    ratioText(fair.bc),
    ratioText(fair.cd),
    `${ratioText(fair.xd)}${dOfXc ? ' of XC' : ''}`
  ]
}

export const priceAction: EduTab = {
  id: 'priceAction',
  title: 'Price action',
  main: true,
  topics: [
    {
      id: 'candles',
      title: 'Candlesticks',
      concepts: [
        {
          id: 'anatomy',
          title: 'Anatomy of a candle',
          difficulty: 'Beginner',
          definition:
            'A candle sums up a period with four prices: open, high, low and close (OHLC). The body joins the open and the close, the wicks reach the extremes.',
          figures: ['CandleAnatomy'],
          points: [
            'Large body near the extremes: one side was in control until the close.',
            'Long wick: prices were visited there, then refused.',
            'Small body: neither side won.'
          ],
          takeaway: 'Look at where the bar closes inside its range. It says more than the color.',
          mistake: 'Reading a candle before it closes: its shape can change until the last second.',
          terms: ['ohlc', 'wick']
        },
        {
          id: 'reading',
          title: 'Using a candlestick pattern',
          difficulty: 'Beginner',
          definition:
            'A pattern is one to five candles that show control passing from one side to the other, or a pause. It is a clue, not a trade.',
          steps: [
            'The place: a level, a trend to join or to end. In the middle of a range the same shape means almost nothing.',
            'The shape: check it once the last candle is closed.',
            'The confirmation: a later close beyond the pattern, in its direction.',
            'The exit: a close beyond the other side cancels the idea.'
          ],
          points: [
            'On the drawings, the band holds the pattern; the faded candles are what came before and one way it can go on.',
            'Gaps need a market that closes. In crypto, patterns built on a gap hardly ever appear.'
          ],
          depth: [
            'The app can label these patterns: Auto drawings in the top bar, then Candlestick patterns. The Candles tab of the Patterns backtest panel shows how they did on your market.',
            'Its rules: the trend is the side of the 50-bar average, a long body is larger than the average of the last bodies, a small one is below it. Indecision patterns are labelled only if you turn them on in its settings.',
            'Books differ on the exact proportions, and so do programs. Two tools can disagree on the same bar.',
            'Names travel too: white means rising and black falling, from the old printed charts.'
          ],
          takeaway: 'Place, shape, confirmation: in that order.',
          mistake:
            'Learning forty names and trading each of them. A few, always read the same way, are enough.',
          terms: ['invalidation']
        },
        {
          id: 'rejection',
          title: 'Rejection: the pin bar',
          difficulty: 'Beginner',
          definition:
            'A pin bar has a small body and one long wick, which shows a rejection. Its name changes with the place: hammer after a fall, shooting star after a rise.',
          figures: ['RejectionCandles'],
          points: [
            'A usual rule: the long wick is at least twice the body, and the other wick is short.',
            'Same candle, different context, different reading: the hammer shape after a rise is a hanging man.'
          ],
          depth: [
            'The extreme of the wick is a natural invalidation. A very long wick therefore means a distant stop.'
          ],
          takeaway: 'Shape + place + confirmation by the next bar.',
          mistake: 'Buying every hammer in a falling market.',
          terms: ['pinBar', 'wick']
        },
        ...candlePatterns
      ]
    },
    {
      id: 'breakouts',
      title: 'Breakouts',
      concepts: [
        {
          id: 'quality',
          title: 'Breakout or false breakout',
          difficulty: 'Beginner',
          definition:
            'A breakout is accepted when price closes beyond the zone and stays there. It is false when price comes back at once.',
          figures: ['BreakoutQuality'],
          points: [
            'Good signs: a tight price before the break, a close near the extreme of the bar, rising volume.',
            'Bad signs: a long wick, thin volume, a break after an already long run.'
          ],
          takeaway: 'The close decides, not the highest point reached.',
          mistake: 'Placing a buy order one tick above the level that everybody is watching.',
          terms: ['breakout', 'sweep']
        },
        {
          id: 'entries',
          title: 'Entering: the close or the retest',
          difficulty: 'Intermediate',
          definition:
            'Entering on the close catches every breakout, the bad ones too. Waiting for the retest gives a better price but misses the moves that never come back.',
          figures: ['BreakoutEntries'],
          points: [
            'Close: stop farther away, smaller size.',
            'Retest: closer stop, but the zone must be seen to hold.'
          ],
          takeaway:
            'Choose one method and test it. Switching after each miss gives the worst of both.',
          mistake:
            'Chasing: missing the close, refusing to wait, and buying the extended bar in between.',
          terms: ['retest', 'fomo']
        }
      ]
    },
    {
      id: 'continuation',
      title: 'Continuation',
      concepts: [
        {
          id: 'flag',
          title: 'Flags',
          difficulty: 'Beginner',
          definition:
            'A flag is a short, orderly pullback after a strong move (the pole). A break in the direction of the pole signals a possible continuation.',
          figures: ['BullFlag'],
          points: [
            'Entry: a close outside the flag.',
            'Invalidation: below the last low of the flag.',
            'Target: the height of the pole copied from the break.'
          ],
          depth: [
            'A healthy flag gives back little, often less than half of the pole, on falling volume. A deep and noisy pullback is something else.'
          ],
          takeaway: 'Strong move, calm pause, break: all three are needed.',
          mistake: 'Calling any pullback a flag, without a strong pole before it.',
          terms: ['flag', 'measuredMove', 'invalidation']
        },
        {
          id: 'triangles',
          title: 'Triangles',
          difficulty: 'Intermediate',
          definition:
            'Swings tighten between two lines that converge. The flat side of an ascending or a descending triangle is the level under pressure.',
          figures: ['Triangles'],
          points: [
            'Ascending: rising lows against a flat top. Descending: falling highs against a flat bottom.',
            'Symmetrical: no side, wait for the break.',
            'Each line needs at least two reactions.'
          ],
          takeaway:
            'The name suggests a side, the break decides it. All three can break either way.',
          mistake: 'Trading inside the last third of the triangle, where there is no room left.',
          terms: ['breakout', 'volatility']
        },
        {
          id: 'wedges',
          title: 'Wedges',
          difficulty: 'Intermediate',
          definition:
            'Both lines slope the same way and converge. A rising wedge often breaks down, a falling wedge often breaks up.',
          figures: ['Wedges'],
          points: [
            'The move still advances, but each swing gains less: momentum is fading.',
            'A wedge against the trend is a pause; at the end of a long trend it may be a reversal.'
          ],
          takeaway: 'A wedge needs convergence. Two parallel lines make a channel.',
          terms: ['breakout', 'divergence']
        },
        {
          id: 'scallops',
          title: 'Scallops: ascending and descending',
          difficulty: 'Advanced',
          definition:
            'A scallop is a rounded dip with one side longer than the other, like the letter J. Ascending: it ends higher than it began. Descending: it ends lower.',
          figures: ['Scallops'],
          points: [
            'Ascending: a gentle fall, a rounded low, then a climb past the left edge. Confirmed by a close above the right edge.',
            'Descending: a long fall, a rounded low, then a rebound that stops well under the left edge. Confirmed by a close below the low.',
            'Several can follow one another in a trend. Late ones, larger and wider, are more fragile.'
          ],
          formula: {
            rule: 'Ascending target = right edge + (right edge − low)\nDescending target = low − (left edge − low)',
            example:
              'Ascending, low 90, right edge 102: 102 + 12 = 114. Descending, left edge 100, low 80: 80 − 20 = 60.',
            where: [
              ['low', 'the lowest price of the curve'],
              ['right edge', 'the high where the climb ends, before the break'],
              ['left edge', 'the high where the pattern begins']
            ]
          },
          depth: [
            'A cup and handle has two edges at about the same height. In a scallop they differ clearly: that is what tells the two apart.',
            'The full height is often too ambitious as a target. Half of it is a more modest first goal.'
          ],
          takeaway: 'The bottom must be round. Two straight legs make a simple V, not a scallop.',
          mistake: 'Buying an ascending scallop at its right edge, before the close above it.',
          terms: ['scallop', 'measuredMove', 'breakout']
        },
        {
          id: 'invertedScallops',
          title: 'Inverted scallops',
          difficulty: 'Advanced',
          definition:
            'An inverted scallop is a rounded top with unequal sides, like an umbrella handle. Ascending: a long rise, then a smaller fall. Descending: a small rise, then a longer fall.',
          figures: ['ScallopsInverted'],
          points: [
            'Ascending: price often gives back about half of the rise while it rounds over. Confirmed by a close above the top.',
            'Descending: the fall goes under the start of the pattern. Confirmed by a close below its low.',
            'Until the confirmation, the ascending one is only a pullback in a rise.'
          ],
          depth: [
            'These four shapes were described mostly by one author, Thomas Bulkowski, from US stocks. Little independent work exists on them, and other markets may differ.'
          ],
          takeaway:
            'Where it ends compared with where it began gives the name; the close gives the signal.',
          mistake:
            'Mixing up the two families: in the plain ones the curve is at the bottom, in the inverted ones it is at the top.',
          terms: ['invertedScallop', 'scallop', 'breakout']
        }
      ]
    },
    {
      id: 'reversal',
      title: 'Reversal',
      concepts: [
        {
          id: 'doubleTop',
          title: 'Double top',
          difficulty: 'Beginner',
          definition:
            'Price fails twice at about the same high. The pattern is complete only when price closes below the low between the two tops, the neckline.',
          figures: ['DoubleTop'],
          formula: {
            rule: 'Projection = neckline − (top − neckline)',
            example: 'Tops at 88, neckline at 54: height 34, projection 54 − 34 = 20.',
            where: [
              ['top', 'the price of the two highs'],
              ['neckline', 'the low between them'],
              ['projection', 'the price reached if the height is copied below the neckline']
            ]
          },
          points: [
            'Measured move: copying the height of the pattern below its neckline gives the projection. It is an estimate: a support on the way may stop the move first.'
          ],
          takeaway: 'No break of the neckline, no double top: before that it is only a range.',
          mistake: 'Selling the second top as if the pattern were already confirmed.',
          terms: ['neckline', 'measuredMove', 'retest']
        },
        {
          id: 'doubleBottom',
          title: 'Double bottom',
          difficulty: 'Beginner',
          definition:
            'The mirror image: two lows at about the same level, confirmed by a close above the neckline.',
          figures: ['DoubleBottom'],
          points: [
            'The second low may go slightly below the first: a sweep of the stops, then a reversal.'
          ],
          takeaway: 'It needs a fall before it. Two lows in the middle of a range reverse nothing.',
          terms: ['neckline', 'sweep']
        },
        {
          id: 'headShoulders',
          title: 'Head and shoulders',
          difficulty: 'Intermediate',
          definition:
            'Three peaks, the middle one highest: the last rally fails to make a new high. The neckline joins the two lows between them.',
          figures: ['HeadShoulders'],
          points: [
            'The right shoulder is the first lower high; the break of the neckline is the confirmation.',
            'Target: the distance from the head to the neckline, copied below the break.',
            'Turned upside down after a fall, the same pattern is a bottom.'
          ],
          depth: [
            'Volume often falls from the left shoulder to the right one, then rises on the break. It helps but it is not required.'
          ],
          takeaway: 'It is a change of structure drawn with three peaks: HH, then LH, then LL.',
          mistake: 'Looking for perfect symmetry, or accepting anything with three bumps.',
          terms: ['neckline', 'choch']
        },
        {
          id: 'which',
          title: 'Continuation or reversal?',
          difficulty: 'Intermediate',
          definition:
            'Patterns are pauses. Whether the trend resumes or turns depends on what came before and on the side of the break.',
          table: {
            head: ['Clue', 'Continuation', 'Reversal'],
            rows: [
              ['Before', 'Young, strong trend', 'Long, slowing trend'],
              ['Size', 'Small next to the trend', 'Large and long'],
              ['Place', 'No major level nearby', 'At a major zone'],
              ['Break', 'With the trend', 'Against the trend']
            ]
          },
          takeaway: 'In a healthy trend, bet on continuation until the structure breaks.',
          terms: ['regime', 'bos']
        }
      ]
    },
    {
      id: 'harmonics',
      title: 'Harmonics',
      concepts: [
        {
          id: 'family',
          title: 'The XABCD patterns',
          difficulty: 'Advanced',
          definition:
            'Harmonic patterns are four legs, X-A-B-C-D, whose lengths respect Fibonacci ratios. Point D marks the potential reversal zone (PRZ).',
          figures: ['HarmonicFamily'],
          points: [
            'Shown here in their bullish form (an M shape). The bearish form is upside down.',
            'Gartley and Bat: D stays inside X-A. Butterfly and Crab: D goes beyond X.',
            'Shark: C goes beyond A, and D is measured on the leg X-C.'
          ],
          takeaway: 'The depth of B tells the candidates, the place of D tells the pattern.',
          mistake: 'Bending the points until a pattern appears. Fix a tolerance and keep it.',
          terms: ['fib', 'prz']
        },
        {
          id: 'ratios',
          title: 'Their ratios',
          difficulty: 'Advanced',
          definition:
            'Each point is measured against the leg before it. These are the ranges the app looks for, before tolerance.',
          table: {
            head: ['Pattern', 'B (AB/XA)', 'C (BC/AB)', 'D (CD/BC)', 'D (AD/XA)'],
            rows: (['gartley', 'bat', 'butterfly', 'crab', 'shark'] as const).map(harmonicRow)
          },
          formula: {
            rule: 'Bullish D = A − ratio × (A − X)',
            example: 'X = 100, A = 150, Gartley 0.786: D = 150 − 0.786 × 50 = 110.70.',
            where: [
              ['X, A, D', 'the prices of these points of the pattern'],
              ['ratio', 'the AD/XA figure of the pattern in the table'],
              ['A − X', 'the length of the first leg'],
              [
                'AB/XA',
                'the length of the leg A-B divided by that of X-A; the others read the same way'
              ]
            ]
          },
          depth: [
            'Several projections land near D: AD/XA, CD/BC, sometimes AB = CD. The closer together they are, the more precise the zone.'
          ],
          takeaway: 'D is a zone, not a price.',
          terms: ['prz', 'fib']
        },
        {
          id: 'trade',
          title: 'Trading the zone',
          difficulty: 'Advanced',
          definition: 'The zone says where to look. A reaction inside it says when.',
          figures: ['HarmonicTrade'],
          steps: [
            'Prepare the zone (PRZ) before price arrives.',
            'Wait for a reaction: a rejection candle, or a small break of structure.',
            'Put the stop beyond the zone: past X for a Gartley, past the next extension for the others.',
            'Take partial profits at 0.382 and 0.618 of the leg A-D.'
          ],
          takeaway: 'Without a reaction there is no trade: price can go straight through the zone.',
          mistake: 'Buying D blindly in a strong downtrend because the ratios are perfect.',
          terms: ['prz', 'invalidation']
        }
      ]
    }
  ]
}
