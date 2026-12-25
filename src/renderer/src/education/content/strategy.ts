import type { EduTab } from '../types'

export const strategy: EduTab = {
  id: 'strategy',
  title: 'Strategy',
  topics: [
    {
      id: 'types',
      title: 'Strategy types',
      concepts: [
        {
          id: 'families',
          title: 'Four families',
          difficulty: 'Beginner',
          definition:
            'Most strategies follow a trend, bet on a return to the average, trade the exit of a range, or buy what is already strong.',
          figures: ['StrategyTypes'],
          table: {
            head: ['Type', 'Works in', 'Usual profile'],
            rows: [
              ['Trend following', 'Long directional moves', 'Low win rate, large wins'],
              ['Mean reversion', 'Ranges', 'High win rate, rare large losses'],
              ['Breakout', 'The end of a calm period', 'Many false starts, some large wins'],
              ['Momentum', 'Strong, persistent moves', 'Good runs, brutal reversals']
            ]
          },
          takeaway:
            'Each type has its market. Losing in the wrong regime is normal; ignoring the regime is not.',
          mistake: 'Changing families after every losing series, and always arriving late.',
          terms: ['regime', 'edge']
        }
      ]
    },
    {
      id: 'setup',
      title: 'Building a setup',
      concepts: [
        {
          id: 'anatomy',
          title: 'Anatomy of a trade',
          difficulty: 'Beginner',
          definition:
            'A complete trade answers, before the entry, why, when, where it is wrong, and where it ends.',
          figures: ['SetupAnatomy'],
          table: {
            head: ['Element', 'Question', 'Example'],
            rows: [
              ['Context', 'Which market?', 'Daily uptrend'],
              ['Setup', 'What am I waiting for?', 'Pullback to a support'],
              ['Trigger', 'What makes me act?', 'Strong close above the last bar'],
              ['Invalidation', 'What proves me wrong?', 'A close below the support'],
              ['Target', 'Where do I get out?', 'The previous high, or 2R']
            ]
          },
          takeaway: 'If one of the lines is empty, there is no trade yet.',
          mistake:
            'Confusing the setup with the trigger: price at the support is a reason to watch, not to buy.',
          terms: ['setup', 'trigger', 'invalidation']
        },
        {
          id: 'confluence',
          title: 'Confluence',
          difficulty: 'Intermediate',
          definition:
            'Confluence is several independent reasons for the same trade, at the same place.',
          points: [
            'Good: higher-timeframe trend + support zone + volume.',
            'False: RSI + Stochastic + ROC. All three measure the same momentum.'
          ],
          depth: [
            'Each extra condition removes trades. With too many, the sample is too small to prove anything: this is a road to overfitting.'
          ],
          takeaway: 'Two or three independent reasons are enough.',
          mistake: 'Counting the reasons for, never those against.',
          terms: ['confluence', 'confirmation']
        },
        {
          id: 'confirmation',
          title: 'Confirmation has a price',
          difficulty: 'Intermediate',
          definition:
            'Waiting for a confirmation removes bad trades, but worsens the entry price of the good ones.',
          formula: {
            rule: 'Reward / risk = (target − entry) ÷ (entry − stop)',
            example:
              'Stop 95, target 115. Entry 100: 15 ÷ 5 = 3. Entry 105 after confirmation: 10 ÷ 10 = 1.',
            where: [
              ['entry', 'the price of the purchase'],
              ['target', 'the price where the gain is taken'],
              ['stop', 'the price that closes the trade at a loss']
            ]
          },
          takeaway: 'Confirm enough to raise the win rate more than the lower reward costs you.',
          terms: ['trigger', 'rMultiple']
        }
      ]
    },
    {
      id: 'backtest',
      title: 'Backtesting',
      concepts: [
        {
          id: 'what',
          title: 'Testing on past data',
          difficulty: 'Beginner',
          definition:
            'A backtest applies fixed rules to past data. It shows whether an idea would have worked, not whether it will.',
          steps: [
            'Write rules that leave no room for interpretation.',
            'Test them over several market regimes.',
            'Include spread, slippage and commissions.',
            'Check the number of trades before looking at the profit.'
          ],
          takeaway: 'A bad backtest rules an idea out. A good one only allows the next test.',
          mistake:
            'Using information that was not known at the time, such as the final high of the day.',
          terms: ['backtest', 'slippage']
        },
        {
          id: 'inOut',
          title: 'In-sample and out-of-sample',
          difficulty: 'Intermediate',
          definition:
            'Tune the strategy on one part of the data, then check it once on a part it has never seen.',
          figures: ['InOutSample'],
          points: [
            'A common split: 70% to build, 30% to check.',
            'Some decline out-of-sample is normal. A collapse is a verdict.'
          ],
          takeaway: 'Out-of-sample data can be used once. After that, it has become in-sample.',
          mistake:
            'Adjusting the rules after seeing the check, then checking again on the same data.',
          terms: ['oos', 'overfitting']
        },
        {
          id: 'walkForward',
          title: 'Walk-forward',
          difficulty: 'Advanced',
          definition:
            'The tune and test windows move forward in time, so that the strategy is judged on several unseen periods.',
          figures: ['WalkForward'],
          takeaway: 'Only the test windows, joined together, count as the result.',
          terms: ['oos', 'backtest']
        }
      ]
    },
    {
      id: 'metrics',
      title: 'Metrics',
      concepts: [
        {
          id: 'expectancy',
          title: 'Expectancy',
          difficulty: 'Beginner',
          definition:
            'Expectancy is the average result of a trade. When it is positive after costs, the strategy has an edge.',
          formula: {
            rule: 'Expectancy = win rate × average win − loss rate × average loss',
            example:
              '40% of wins at +2R, 60% of losses at −1R: 0.40 × 2 − 0.60 × 1 = +0.20R per trade.',
            where: [
              ['win rate', 'the share of trades that win'],
              ['loss rate', 'the share that loses: 1 − win rate'],
              [
                'average win, average loss',
                'the usual gain and the usual loss, both as positive numbers, in R or in money'
              ]
            ]
          },
          calc: 'expectancy',
          takeaway:
            'At +0.20R per trade, 100 trades bring about +20R. A single trade says nothing.',
          mistake: 'Judging a strategy on its last five trades.',
          terms: ['expectancy', 'edge', 'rMultiple']
        },
        {
          id: 'winRate',
          title: 'Win rate alone says nothing',
          difficulty: 'Beginner',
          definition: 'Two strategies can win at very different rates and earn the same amount.',
          figures: ['SameExpectancy'],
          points: [
            'A: 60% × 1R − 40% × 1R = +0.20R.',
            'B: 30% × 3R − 70% × 1R = +0.20R.',
            'Same expectancy, but in this drawing B loses 10 times in a row and falls by 15R, A by only 5R.'
          ],
          takeaway:
            'Choose the profile you can live with: the best strategy is one you keep following.',
          mistake: 'Refusing a strategy because it loses more often than it wins.',
          terms: ['expectancy', 'breakeven']
        },
        {
          id: 'others',
          title: 'Profit factor, average R, Sharpe',
          difficulty: 'Intermediate',
          definition: 'No single number describes a strategy. Read a few of them together.',
          table: {
            head: ['Metric', 'Says', 'Watch out for'],
            rows: [
              ['Profit factor', 'Gains ÷ losses', 'One huge win can carry it'],
              ['Average R', 'Result per unit of risk', 'Needs a stop on every trade'],
              ['Sharpe ratio', 'Return per unit of variation', 'Punishes large gains too'],
              ['Max drawdown', 'Worst fall', 'The next one can be worse'],
              ['Number of trades', 'How far to trust the rest', 'Under 30, almost nothing']
            ]
          },
          formula: {
            rule: 'Profit factor = total gains ÷ total losses\nSharpe = (average return − risk-free rate) ÷ standard deviation, × √252 for daily returns',
            example:
              'Gains 90, losses 60: profit factor 1.5. Average daily excess return 0.05%, deviation 1%: 0.05 × 15.87 = 0.79 a year.',
            where: [
              [
                'total gains, total losses',
                'the sum of the winning trades and that of the losing ones, both positive'
              ],
              ['average return', 'the average gain of a period, here a day, in %'],
              ['risk-free rate', 'what a safe short-term investment pays over the same period'],
              ['standard deviation', 'how much the returns usually stray from their average'],
              [
                '√252',
                'turns a daily figure into a yearly one: about 252 trading days in a year (365 for crypto)'
              ]
            ]
          },
          takeaway: 'Look at the drawdown and the number of trades before the profit.',
          terms: ['profitFactor', 'sharpe', 'drawdown']
        },
        {
          id: 'distribution',
          title: 'The shape of the results',
          difficulty: 'Advanced',
          definition: 'The distribution of the results in R shows what the average hides.',
          figures: ['RDistribution'],
          points: [
            '40 trades, +5R in total, so an average of +0.125R.',
            'Without the three best trades, the total would be −11R.'
          ],
          depth: [
            'The win rate measured on N trades is uncertain by about ±2 × √(p × (1 − p) ÷ N), where p is that win rate as a fraction and √ the square root. For 50% on 100 trades: ±10 points.'
          ],
          takeaway:
            'Know where the profit comes from. Cutting the large wins would kill this strategy.',
          terms: ['expectancy', 'rMultiple']
        }
      ]
    },
    {
      id: 'robustness',
      title: 'Overfitting & robustness',
      concepts: [
        {
          id: 'curve',
          title: 'Curve fitting',
          difficulty: 'Intermediate',
          definition:
            'Overfitting: past data hold a signal and a lot of chance, and the strategy has learned the chance, which will not come back.',
          figures: ['CurveFitting'],
          points: [
            'Warning signs: many parameters, very precise values, exceptions added for a few bad trades.'
          ],
          depth: [
            'Testing many variants creates winners by luck: among 20 useless ideas that each have a 5% chance of looking good, at least one does in 64% of cases (1 − 0.95²⁰).'
          ],
          takeaway:
            'A simple rule that is right on average beats a complex one that is right in the past.',
          mistake: 'Adding a filter to erase each past loss.',
          terms: ['overfitting', 'oos']
        },
        {
          id: 'plateau',
          title: 'Plateau or spike',
          difficulty: 'Advanced',
          definition:
            'A robust setting has neighbors that work too. A lonely spike is probably luck.',
          figures: ['Plateau'],
          steps: [
            'Vary each parameter around its value: results should change slowly.',
            'Test on other markets of the same kind.',
            'Raise the costs and delay the entries by one bar.',
            'Shuffle the order of the trades to see how bad the drawdown can get.'
          ],
          takeaway: 'Choose the middle of the plateau, not the highest bar.',
          terms: ['overfitting', 'backtest']
        }
      ]
    }
  ]
}
