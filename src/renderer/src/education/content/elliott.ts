import type { Topic } from '../types'

export const elliott: Topic = {
  id: 'elliott',
  title: 'Elliott waves',
  concepts: [
    {
      id: 'elliottIdea',
      title: 'Elliott waves: five steps, then three',
      difficulty: 'Advanced',
      definition:
        'Ralph Nelson Elliott proposed in the 1930s that markets advance in five waves and correct in three, again and again, at every scale.',
      figures: ['ElliottCycle'],
      points: [
        'Impulse wave: 1, 3 and 5 go with the trend, 2 and 4 are pauses.',
        'Corrective wave: A, B and C go against the trend of the impulse. In a fall, everything is upside down.',
        'Each wave is made of smaller ones: wave 3 of a daily chart is itself five waves on an hourly chart.'
      ],
      depth: [
        'Like the Wyckoff method, this is a map of the whole cycle, not a chart pattern with an entry and a stop. One reading depends on the wave that contains it and on those inside it.'
      ],
      takeaway: 'The count tells where in the cycle price may be. It is a scenario, not a fact.',
      mistake: 'Starting to count in the middle of a move, from any low that suits the idea.',
      terms: ['elliott', 'impulseWave', 'correctiveWave']
    },
    {
      id: 'elliottRules',
      title: 'The three hard rules',
      difficulty: 'Advanced',
      definition:
        'An impulse that breaks one of these three rules is not an impulse: the count is wrong and must be redone.',
      figures: ['ElliottRules'],
      steps: [
        'Wave 2 never goes back past the start of wave 1.',
        'Wave 3 is never the shortest of waves 1, 3 and 5. It does not have to be the longest.',
        'Wave 4 does not enter the price area of wave 1, except in a diagonal: a wedge in which the two usually overlap.'
      ],
      depth: [
        'Some authors accept a brief overlap on leveraged markets. Decide before you count: a rule that bends when it hurts no longer rules anything out.'
      ],
      takeaway:
        'The rules are the useful part: each one gives a price at which the scenario is dead.',
      mistake: 'Keeping the count and moving the labels when a rule is broken.',
      terms: ['impulseWave', 'invalidation']
    },
    {
      id: 'elliottImpulse',
      title: 'Inside the impulse',
      difficulty: 'Advanced',
      definition:
        'Each wave has a usual character. These are tendencies that help to choose between two counts, not conditions.',
      figures: ['ElliottVariants'],
      table: {
        head: ['Wave', 'Usual character'],
        rows: [
          ['1', 'Looks like a mere rebound in the old trend'],
          ['2', 'Deep pullback: the old trend seems to be back'],
          ['3', 'Often the longest and the strongest, on high volume'],
          ['4', 'Shallow, slow, sideways'],
          ['5', 'New extreme with less momentum: a divergence is common']
        ]
      },
      points: [
        'Extension: one of the three waves with the trend, often the third, is much longer and shows its own five waves.',
        'Alternation: if wave 2 is sharp, wave 4 tends to be sideways, and the reverse.',
        'Truncation: wave 5 fails to pass the end of wave 3. Rare, and mostly named afterwards.',
        'Diagonal: a wedge at the end (wave 5 or C) or at the start (wave 1 or A) of a move.'
      ],
      takeaway: 'Rules eliminate counts, guidelines rank those that are left.',
      mistake: 'Calling every wedge a diagonal and every weak high a truncation to save a count.',
      terms: ['impulseWave', 'divergence']
    },
    {
      id: 'elliottCorrections',
      title: 'Corrective waves',
      difficulty: 'Advanced',
      definition:
        'Corrections take many forms, which makes them the hardest part to count. The column Legs gives the number of smaller waves in each leg.',
      figures: ['ElliottCorrections'],
      table: {
        head: ['Form', 'Legs', 'How it looks'],
        rows: [
          ['Zigzag (A-B-C)', '5-3-5', 'Sharp; B gives back only a part of A'],
          ['Flat (A-B-C)', '3-3-5', 'Sideways; B returns near the start of A, or beyond'],
          ['Triangle (A to E)', '3-3-3-3-3', 'Tightens; in wave 4 or B, before the last push'],
          ['Combination (W-X-Y)', 'varies', 'Two or three corrections joined by X waves']
        ]
      },
      takeaway: 'While a correction is under way, several forms fit. Expect to be wrong on it.',
      mistake: 'Trading each leg of a correction as if its form were already known.',
      terms: ['correctiveWave']
    },
    {
      id: 'elliottFib',
      title: 'Usual ratios between waves',
      difficulty: 'Advanced',
      definition:
        'Practitioners measure waves against one another with Fibonacci ratios, to mark zones where a wave could end.',
      figures: ['ElliottFib'],
      table: {
        head: ['Wave', 'Measured on', 'Usual zone'],
        rows: [
          ['2', 'Wave 1, given back', '0.5 to 0.618'],
          ['3', 'Wave 1, from the end of 2', '1.618, sometimes 2.618'],
          ['4', 'Wave 3, given back', '0.236 to 0.382'],
          ['5', 'Wave 1, from the end of 4', '1, or 0.618'],
          ['C', 'Wave A, from the end of B', '1, or 1.618']
        ]
      },
      formula: {
        rule: 'Rising wave 3 = end of 2 + 1.618 × (end of 1 − start of 1)',
        example:
          'Wave 1 from 100 to 120, wave 2 back to 108: 108 + 1.618 × 20 = 140.36. The start of wave 1, 100, is the invalidation.',
        where: [
          ['end of 2', 'the price where wave 2 stops'],
          ['end of 1 − start of 1', 'the length of the first wave'],
          ['1.618', 'the ratio of the table; the other waves are projected the same way']
        ]
      },
      depth: [
        'With this many ratios, some level always lies near a turning point. A study of the Dow (Batchelor and Ramyar, 2005) found the usual Fibonacci ratios no more often than chance would give them.'
      ],
      takeaway: 'Guidelines only: a wave that misses its ratio breaks no rule.',
      mistake: 'Placing an order on a ratio alone, without a reaction of price there.',
      terms: ['fib', 'elliott']
    },
    {
      id: 'elliottTool',
      title: 'Drawing a count in the app',
      difficulty: 'Advanced',
      definition:
        'The drawing toolbar has five Elliott tools, under Patterns & cycles > Elliott waves. They write the labels; the count and its rules stay yours to check.',
      steps: [
        'Pick Elliott impulse wave and click the start of the move: this first point has no label.',
        'Click the end of each wave, 1 to 5. The magnet helps to land on the highs and the lows.',
        'Check the three rules by eye, then the ratios with the Fib retracement and the trend-based Fib extension.',
        'Add a horizontal line at the price that would cancel the count, with an alert on it.'
      ],
      table: {
        head: ['Tool', 'Labels', 'Clicks'],
        rows: [
          ['Impulse wave', '1-2-3-4-5', '6'],
          ['Correction wave', 'A-B-C', '4'],
          ['Triangle wave', 'A-B-C-D-E', '6'],
          ['Double combo', 'W-X-Y', '4'],
          ['Triple combo', 'W-X-Y-X-Z', '6']
        ]
      },
      takeaway: 'Draw the second-best count too: where the two differ is the price to watch.',
      mistake: 'Taking a drawing without a warning for a valid count. The tool does not test it.',
      terms: ['impulseWave', 'correctiveWave', 'fib']
    },
    {
      id: 'elliottLimits',
      title: 'What the waves are worth',
      difficulty: 'Advanced',
      definition:
        'The method is popular and hard to prove. Two experienced readers often count the same chart in two ways, and both can respect the rules.',
      points: [
        'Hindsight: past charts are easy to label. The last wave, the only one that can be traded, is always uncertain.',
        'Hard to test: with extensions, truncations and combinations, nearly any path has a count, so little can prove the method wrong.',
        'Weak evidence: the independent tests are few and do not show a dependable power of prediction.',
        'Choice of scale: a count changes with the timeframe, the starting point and sometimes the price scale.'
      ],
      depth: [
        'Critics include the mathematician Benoit Mandelbrot, who doubted its forecasts, and David Aronson, who called it a story more than a theory because it cannot be refuted.'
      ],
      takeaway:
        'Use it to write scenarios with an invalidation price. Let the structure and the risk decide the trade.',
      mistake: 'Holding a losing trade because the count says that wave 5 is still to come.',
      terms: ['elliott', 'confirmation', 'invalidation']
    }
  ]
}
