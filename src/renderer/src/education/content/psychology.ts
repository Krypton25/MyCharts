import type { EduTab } from '../types'

export const psychology: EduTab = {
  id: 'psychology',
  title: 'Psychology',
  topics: [
    {
      id: 'emotions',
      title: 'Emotions',
      concepts: [
        {
          id: 'cycle',
          title: 'The emotional cycle of a market',
          difficulty: 'Beginner',
          definition:
            'The crowd is most confident near the top and most discouraged near the bottom.',
          figures: ['EmotionCycle'],
          points: [
            'Greed comes with rising prices, fear with falling ones: both arrive late.',
            'FOMO, the fear of missing out, peaks when the move is already well advanced.',
            'The cycle is only clear afterwards. Nobody knows the exact stage while it is happening.'
          ],
          takeaway: 'When a trade feels obvious and easy, check the risk twice.',
          mistake: 'Using this drawing to call a top. Euphoria can last a long time.',
          terms: ['fomo', 'regime']
        },
        {
          id: 'fomo',
          title: 'Planned entry or FOMO',
          difficulty: 'Beginner',
          definition:
            'FOMO is the fear of missing out: buying because the price is rising, not because the plan says so.',
          figures: ['PlannedVsFomo'],
          points: [
            'Same market, same move. The planned trade risks little for a lot; the FOMO trade does the reverse.'
          ],
          takeaway: 'A missed trade costs nothing. Another one will come.',
          mistake:
            'Entering late with the usual size, although the logical stop is three times farther away.',
          terms: ['fomo', 'setup']
        },
        {
          id: 'revenge',
          title: 'Revenge trading',
          difficulty: 'Beginner',
          definition:
            'Revenge trading is an attempt to win back a loss at once, usually with more size and less thought.',
          figures: ['RevengeSpiral'],
          points: [
            'Set a daily loss limit, for instance 2R or 3R, that ends the day.',
            'After a loss that stings, leave the screen before the next decision.'
          ],
          takeaway: 'The market does not know that you lost. It owes you nothing.',
          mistake: 'Doubling the size "just this once".',
          terms: ['revenge', 'overtrading']
        }
      ]
    },
    {
      id: 'biases',
      title: 'Cognitive biases',
      concepts: [
        {
          id: 'disposition',
          title: 'The disposition effect',
          difficulty: 'Beginner',
          definition:
            'We tend to sell winners too early, to lock in a pleasure, and to keep losers too long, to avoid admitting a loss.',
          figures: ['Disposition'],
          takeaway: 'Ask: "Without this position, would I open it now?" If not, why keep it?',
          mistake: 'Calling a losing trade a "long-term investment".',
          terms: ['disposition', 'invalidation']
        },
        {
          id: 'lossAversion',
          title: 'Loss aversion',
          difficulty: 'Advanced',
          definition: 'A loss is felt more strongly than a gain of the same size.',
          figures: ['LossAversion'],
          depth: [
            'The curve is the value function of prospect theory (Kahneman and Tversky) with the parameters they estimated in 1992. The strength of the effect varies with people and situations.',
            'It explains the moved stop: a certain loss now feels worse than a gamble on a larger one.'
          ],
          takeaway:
            'Accept the loss before the entry: once the size is computed, it is already spent.',
          terms: ['disposition']
        },
        {
          id: 'list',
          title: 'Biases that cost money',
          difficulty: 'Intermediate',
          definition:
            'These shortcuts of the mind help in daily life and hurt in front of a chart.',
          table: {
            head: ['Bias', 'In trading', 'Antidote'],
            rows: [
              [
                'Confirmation bias',
                'Reading only the opinions that agree',
                'Write the case against the trade'
              ],
              ['Recency', 'Trusting the last three trades', 'Look at the last hundred'],
              ['Anchoring', '"I sell when it is back at my price"', "Judge from today's chart"],
              ['Overconfidence', 'Larger size after a good run', 'Same risk every time'],
              ['Hindsight', '"It was obvious"', 'Reread the notes made before']
            ]
          },
          takeaway: 'Biases do not go away by knowing them. Written rules limit the damage.',
          terms: ['confirmation', 'journal']
        },
        {
          id: 'overconfidence',
          title: 'Overconfidence',
          difficulty: 'Intermediate',
          definition:
            'After a series of gains, skill gets the credit that belongs partly to luck or to the market.',
          points: [
            'In a strong rise, almost every purchase wins. That says little about the method.'
          ],
          takeaway: 'The most dangerous moment often comes after the best month.',
          mistake: 'Raising the risk per trade because "it is working".',
          terms: ['fixedFractional', 'regime']
        },
        {
          id: 'gambler',
          title: "The gambler's fallacy",
          difficulty: 'Beginner',
          definition:
            'It is the belief that a win becomes more likely after several losses. Independent results have no memory.',
          figures: ['GamblerFallacy'],
          depth: [
            'Real trades are not perfectly independent: a poor regime can produce several losses in a row. That is a reason to reduce the risk, never to increase it.'
          ],
          takeaway: 'Each trade keeps the same odds and deserves the same risk.',
          mistake:
            'Doubling after each loss (martingale). From 1%, seven losses in a row cost 1 + 2 + 4 + 8 + 16 + 32 + 64 = 127% of the capital.',
          terms: ['ruin', 'expectancy']
        }
      ]
    },
    {
      id: 'habits',
      title: 'Discipline & plan',
      concepts: [
        {
          id: 'overtrading',
          title: 'Overtrading',
          difficulty: 'Beginner',
          definition:
            'Overtrading is taking trades outside the plan, from boredom, excitement or frustration.',
          figures: ['Overtrading'],
          points: ['Good setups are limited in number, while each extra trade pays its costs.'],
          takeaway: 'Set a maximum number of trades per day or per week.',
          mistake: 'Confusing activity with work: waiting is part of the job.',
          terms: ['overtrading', 'spread']
        },
        {
          id: 'plan',
          title: 'The trading plan',
          difficulty: 'Beginner',
          definition:
            'A plan is a page of rules written with a clear head, to be followed when the head is less clear.',
          table: {
            head: ['Section', 'Example'],
            rows: [
              ['Markets and hours', 'Two currency pairs, London morning'],
              ['Setups', 'Pullback in a trend, retest of a break'],
              ['Risk', '1% per trade, 3% open at most'],
              ['Limits', 'Stop the day at −3R'],
              ['Management', 'One third at 2R, then trailing stop'],
              ['Review', 'Every weekend, with the journal']
            ]
          },
          takeaway: 'Discipline is easier with few rules, all of them written.',
          mistake: 'Changing the plan during a trade. Changes are made at the review.',
          terms: ['setup', 'fixedFractional']
        },
        {
          id: 'journal',
          title: 'The journal',
          difficulty: 'Beginner',
          definition:
            'A trading journal records what was planned, what was done and what was felt. It separates bad luck from bad decisions.',
          table: {
            head: ['', 'Winning trade', 'Losing trade'],
            rows: [
              ['Plan followed', 'Good trade', 'Good trade, normal cost'],
              ['Plan broken', 'Dangerous: luck gets rewarded', 'A lesson to write down']
            ]
          },
          points: [
            'Note the setup, a screenshot, the risk, the result in R and one sentence on your state of mind.'
          ],
          takeaway: 'Grade the decision, not the result.',
          mistake: 'Writing down only the winning trades.',
          terms: ['journal', 'rMultiple']
        }
      ]
    },
    {
      id: 'routines',
      title: 'Routines',
      concepts: [
        {
          id: 'pre',
          title: 'Before the trade',
          difficulty: 'Beginner',
          definition: 'A short, always identical checklist filters most impulsive trades.',
          steps: [
            'Is this setup in my plan?',
            'What are the regime and the trend of the higher timeframe?',
            'Where is the idea wrong? The stop goes there.',
            'What is my size for the planned risk?',
            'Is the reward worth it, with a free path to the target?',
            'Is important news due soon?',
            'Am I calm, rested, and ready to lose this amount?'
          ],
          takeaway: 'One "no" is enough to pass.',
          terms: ['setup', 'invalidation']
        },
        {
          id: 'post',
          title: 'After the trade',
          difficulty: 'Beginner',
          definition:
            'The minutes that follow the exit are the best ones for learning, and the worst for trading again.',
          steps: [
            'Record the result in R and take a screenshot.',
            'Did I follow the plan? Yes or no.',
            'What would I do in the same way? Differently?',
            'Take a break, longer after a strong emotion.',
            'Once a week, look for the mistake that comes back most often, and work on that one only.'
          ],
          takeaway: 'Correct one mistake at a time.',
          terms: ['journal', 'revenge']
        }
      ]
    }
  ]
}
