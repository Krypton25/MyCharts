import type { EduTab } from '../types'

export const risk: EduTab = {
  id: 'risk',
  title: 'Risk',
  main: true,
  topics: [
    {
      id: 'sizing',
      title: 'Position sizing',
      concepts: [
        {
          id: 'three',
          title: 'Three ideas not to mix up',
          difficulty: 'Beginner',
          definition:
            'Risk per trade is what you lose if the stop is hit, position size is what you hold. Leverage compares that size with your capital.',
          table: {
            head: ['Idea', 'Question', 'Example with 10,000'],
            rows: [
              ['Risk per trade', 'How much can I lose?', '1% = 100'],
              ['Position size', 'How much do I hold?', '50 units at 50 = 2,500'],
              ['Leverage', 'How many times my capital?', '2,500 ÷ 10,000 = 0.25×']
            ]
          },
          takeaway:
            'Decide the risk first. The size follows from the stop, the leverage from the size.',
          mistake:
            'Saying "I risk 2,500" when the position is 2,500 and the stop limits the loss to 100.',
          terms: ['fixedFractional', 'leverage', 'exposure']
        },
        {
          id: 'size',
          title: 'Computing the size',
          difficulty: 'Beginner',
          definition: 'The size is the money at risk divided by the distance to the stop.',
          figures: ['SizeSteps'],
          formula: {
            rule: 'Units = (capital × risk %) ÷ |entry − stop|',
            example:
              '10,000 × 1% = 100. Entry 50, stop 48: 100 ÷ 2 = 50 units, a position of 2,500.',
            where: [
              ['capital', 'the money in the account'],
              ['risk %', 'the share of it you accept to lose on this trade'],
              [
                'entry, stop',
                'the price you buy or sell at, and the price that closes the trade at a loss'
              ],
              ['| |', 'the distance without its sign, so the rule works for longs and shorts']
            ]
          },
          calc: 'size',
          points: [
            'The formula assumes one unit gains 1 when the price gains 1. For futures or lots, divide by the value of a point too.'
          ],
          takeaway: 'Always in this order: stop, risk, size.',
          mistake: 'Choosing the size first, then placing the stop where the loss feels bearable.',
          terms: ['fixedFractional', 'rMultiple']
        },
        {
          id: 'distance',
          title: 'Stop distance and size',
          difficulty: 'Beginner',
          definition:
            'With the same money at risk, a stop four times farther away means a position four times smaller.',
          figures: ['StopVsSize'],
          takeaway: 'A wide stop is not riskier if the size is adapted.',
          mistake:
            'Trading the same number of units every time: the risk then changes with each stop.',
          terms: ['atr', 'fixedFractional']
        },
        {
          id: 'fractional',
          title: 'Fixed fractional',
          difficulty: 'Intermediate',
          definition:
            'Risk the same percentage of the current capital on each trade. The bet shrinks after losses and grows after gains.',
          formula: {
            rule: 'Next risk = current capital × risk %',
            example: 'At 2%: 10,000 risks 200. After that loss, 9,800 risks 196.',
            where: [
              ['current capital', 'the account after the last trade, not the starting amount'],
              ['risk %', 'the share chosen once and kept'],
              ['next risk', 'the money that may be lost on the next trade']
            ]
          },
          depth: [
            'The Kelly formula gives the fraction that grows fastest in theory: win rate − loss rate ÷ (average win ÷ average loss). The two rates are the shares of winning and of losing trades, the two averages the usual size of a gain and of a loss. For 40% of wins at 2R: 0.40 − 0.60 ÷ 2 = 10%.',
            'That figure assumes a perfectly known edge and brings violent drawdowns. Those who use it take a small part of it.'
          ],
          takeaway: 'Many traders stay between 0.5% and 2% per trade.',
          mistake: 'Raising the percentage after a loss to win it back faster.',
          terms: ['fixedFractional', 'drawdown']
        }
      ]
    },
    {
      id: 'reward',
      title: 'Risk/reward',
      concepts: [
        {
          id: 'r',
          title: 'Thinking in R',
          difficulty: 'Beginner',
          definition:
            'R is the amount risked on a trade. Counting a result in R (the R-multiple) makes all trades comparable, whatever their size.',
          figures: ['RMultiples'],
          formula: {
            rule: 'Result in R = (exit − entry) ÷ (entry − stop)',
            example: 'Entry 100, stop 95, exit 110: 10 ÷ 5 = +2R.',
            where: [
              ['entry', 'the price of the purchase'],
              ['exit', 'the price of the sale'],
              ['stop', 'the initial stop; entry − stop is 1R per unit'],
              ['short trade', 'swap both differences: (entry − exit) ÷ (stop − entry)']
            ]
          },
          takeaway: 'Use the initial stop for R, even if the stop moves later.',
          terms: ['rMultiple']
        },
        {
          id: 'breakeven',
          title: 'Breakeven win rate',
          difficulty: 'Beginner',
          definition: 'Each reward/risk ratio has a win rate below which the strategy loses money.',
          figures: ['BreakevenCurve'],
          formula: {
            rule: 'Breakeven win rate = 1 ÷ (1 + reward/risk)',
            example: 'With 2R: 1 ÷ 3 = 33.3%. With 3R: 1 ÷ 4 = 25%.',
            where: [
              ['reward', 'the distance from the entry to the target'],
              ['risk', 'the distance from the entry to the stop'],
              ['win rate', 'the share of trades that reach the target']
            ]
          },
          calc: 'ratio',
          points: ['Costs raise this threshold.'],
          takeaway:
            'A high ratio does not make a good trade: distant targets are reached less often.',
          mistake: 'Moving the target away only to display a better ratio.',
          terms: ['breakeven', 'expectancy']
        }
      ]
    },
    {
      id: 'leverage',
      title: 'Leverage',
      concepts: [
        {
          id: 'margin',
          title: 'Leverage and margin',
          difficulty: 'Beginner',
          definition:
            'Leverage lets a small deposit, the margin, control a larger position. It multiplies gains and losses alike.',
          formula: {
            rule: 'Margin = position value ÷ leverage',
            example:
              'A position of 10,000 at 10×: margin 1,000. A move of 1% makes 100, which is 10% of the margin.',
            where: [
              ['position value', 'units × price: what the position is worth in full'],
              ['leverage', 'how many times the margin the position is worth'],
              ['margin', 'the deposit the platform blocks']
            ]
          },
          points: [
            'With a stop and a computed size, leverage does not change the loss at the stop. It changes the deposit and the liquidation price.'
          ],
          takeaway: 'Leverage is a result of the size, never a starting point.',
          mistake: 'Choosing 20× because the platform offers it.',
          terms: ['leverage', 'margin']
        },
        {
          id: 'liquidation',
          title: 'Liquidation',
          difficulty: 'Intermediate',
          definition:
            'When losses eat the margin down to a required minimum, the platform closes the position by force.',
          figures: ['LiquidationMoves'],
          formula: {
            rule: 'Long: liquidation = entry × (1 − 1 ÷ leverage) ÷ (1 − maintenance margin)',
            example: 'Entry 100, 10×, maintenance 0.5%: 100 × 0.9 ÷ 0.995 = 90.45, or −9.55%.',
            where: [
              ['entry', 'the price the position was opened at'],
              ['leverage', 'position value ÷ margin, so 10 for 10×'],
              [
                'maintenance margin',
                'the smallest margin the platform accepts, as a share of the position (0.5% = 0.005)'
              ],
              ['short position', 'entry × (1 + 1 ÷ leverage) ÷ (1 + maintenance margin)']
            ]
          },
          calc: 'leverage',
          points: [
            'The drawing leaves out the maintenance margin: the real distance is a little shorter.',
            'Simplified model: isolated margin, without fees. Each platform has its own rules.'
          ],
          takeaway: 'The stop must be hit well before the liquidation price.',
          mistake: 'Using the liquidation as a stop: it costs the whole margin, and often a fee.',
          terms: ['liquidation', 'margin']
        }
      ]
    },
    {
      id: 'portfolio',
      title: 'Portfolio risk',
      concepts: [
        {
          id: 'correlation',
          title: 'Correlated or diversified',
          difficulty: 'Intermediate',
          definition: 'Positions that move together are one large position under several names.',
          figures: ['Correlation'],
          points: [
            'Correlation goes from −1 (opposite moves) to +1 (identical moves); 0 means no link.',
            'Exposure is the total value of the positions held, compared with the capital. With a high correlation, all of it is on the same bet.'
          ],
          formula: {
            rule: 'Combined risk = r × √(n + n × (n − 1) × ρ)',
            example: 'Five positions at 1%: ρ = 1 gives 5%, ρ = 0.5 gives 3.9%, ρ = 0 gives 2.2%.',
            where: [
              [
                'combined risk',
                'the usual swing of all the positions together, in % of the capital'
              ],
              ['r', 'the risk of one position, in % of the capital, the same for each'],
              ['n', 'the number of positions'],
              [
                'ρ (rho)',
                'the correlation between two positions, the same for every pair: 1 = they move as one, 0 = no link'
              ],
              ['n × (n − 1)', 'the number of links between positions, each pair counted both ways'],
              ['√', 'the square root']
            ]
          },
          depth: [
            'This formula describes typical variations. If every stop is hit on the same day, the loss is still the full sum: 5%.'
          ],
          takeaway: 'Add up the risks as if everything could fall together.',
          mistake: 'Relying on past correlations in a panic: that is when they rise.',
          terms: ['correlation', 'exposure']
        },
        {
          id: 'limits',
          title: 'Exposure and concentration',
          difficulty: 'Intermediate',
          definition:
            'Exposure is the total value held; concentration is the share of one asset, sector or idea. Limits prevent a single event from doing too much damage.',
          figures: ['ExposureLimits'],
          points: [
            'The figures are an example. What matters is to write yours down.',
            'A price can jump over a stop: a very large position is dangerous even with a close stop.'
          ],
          takeaway: 'Three limits: per trade, per theme, in total.',
          mistake: 'Buying five technology stocks and calling it diversification.',
          terms: ['exposure', 'correlation']
        }
      ]
    },
    {
      id: 'drawdown',
      title: 'Drawdowns',
      concepts: [
        {
          id: 'maximum',
          title: 'Maximum drawdown',
          difficulty: 'Beginner',
          definition:
            'A drawdown is the fall from the highest capital reached. The maximum drawdown is the deepest one.',
          figures: ['DrawdownAnatomy'],
          formula: {
            rule: 'Drawdown = (trough − peak) ÷ peak',
            example: 'From 120 to 90: −30 ÷ 120 = −25%.',
            where: [
              ['peak', 'the highest capital reached so far'],
              ['trough', 'the lowest capital after that peak']
            ]
          },
          takeaway: 'Plan for a drawdown larger than the worst one seen in the backtest.',
          terms: ['drawdown']
        },
        {
          id: 'recovery',
          title: 'Recovering from a loss',
          difficulty: 'Beginner',
          definition:
            'The gain needed to come back is always larger than the loss, and it grows very fast.',
          figures: ['RecoveryChart'],
          formula: {
            rule: 'Gain needed = loss ÷ (1 − loss)',
            example: 'After −50%: 0.5 ÷ 0.5 = +100%. After −20%: 0.2 ÷ 0.8 = +25%.',
            where: [
              ['loss', 'the fall as a fraction of the capital: 0.2 for 20%'],
              ['1 − loss', 'what is left to work with']
            ]
          },
          calc: 'recovery',
          takeaway: 'Below 20% the way back is reasonable. Beyond 50% it is a new career.',
          mistake: 'Believing that +50% makes up for −50%: 100 becomes 50, then 75.',
          terms: ['drawdown']
        }
      ]
    },
    {
      id: 'ruin',
      title: 'Losing streaks & ruin',
      concepts: [
        {
          id: 'streaks',
          title: 'Losing streaks',
          difficulty: 'Beginner',
          definition:
            'Long series of losses happen to good strategies too. The risk per trade decides whether they are survivable.',
          figures: ['LosingStreak'],
          formula: {
            rule: 'Capital left = (1 − risk)ⁿ',
            example: 'Ten losses in a row leave 90.4% at 1% risk, 59.9% at 5% and 34.9% at 10%.',
            where: [
              ['risk', 'the share of the current capital lost on each trade: 0.01 for 1%'],
              ['n', 'the number of losses in a row'],
              ['capital left', 'a share of the starting capital']
            ]
          },
          calc: 'streak',
          points: [
            'With a 50% win rate, a run of 6 losses or more shows up in about 55% of series of 100 trades.'
          ],
          takeaway: 'Do not ask if a losing streak will come, but what will be left after it.',
          mistake: 'Dropping a sound method in the middle of an ordinary streak.',
          terms: ['drawdown', 'fixedFractional']
        },
        {
          id: 'ruin',
          title: 'Risk of ruin',
          difficulty: 'Advanced',
          definition:
            'The risk of ruin is the probability of losing the whole capital, even with a real edge.',
          figures: ['RuinChart'],
          formula: {
            rule: 'Risk of ruin = (loss rate ÷ win rate)ᴺ',
            example:
              'Win rate 55%, bets of 10% of the starting capital, so N = 10: (0.45 ÷ 0.55)¹⁰ = 13%.',
            where: [
              ['win rate', 'the share of trades that win'],
              ['loss rate', 'the share that loses: 1 − win rate'],
              ['N', 'the number of bets the capital can pay: capital ÷ bet'],
              ['bet', 'the fixed amount won or lost on each trade']
            ]
          },
          depth: [
            'This classic formula assumes a fixed bet, gains equal to losses, independent trades and no time limit.',
            'With a fixed percentage of the current capital, zero is never reached in theory. Ruin is then a drawdown from which nobody comes back, for instance −50%.'
          ],
          takeaway: 'An edge does not protect against bets that are too large.',
          mistake:
            'Trusting an edge measured on a few trades: if the true win rate is 50% or less, this formula gives 100%.',
          terms: ['ruin', 'edge']
        }
      ]
    }
  ]
}
