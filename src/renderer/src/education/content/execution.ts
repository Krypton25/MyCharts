import type { EduTab } from '../types'

export const execution: EduTab = {
  id: 'execution',
  title: 'Execution',
  main: true,
  topics: [
    {
      id: 'orders',
      title: 'Order types',
      concepts: [
        {
          id: 'types',
          title: 'Market, limit, stop',
          difficulty: 'Beginner',
          definition:
            'A market order guarantees the execution, not the price. A limit order guarantees the price, not the execution; a stop order waits for a level, then becomes a market order.',
          figures: ['OrderTypes'],
          table: {
            head: ['Order', 'Use it to', 'Drawback'],
            rows: [
              ['Market', 'Act now', 'Pays the spread and the slippage'],
              ['Limit', 'Choose the price', 'May never fill'],
              ['Stop', 'Protect, or buy a break', 'May fill at a worse price'],
              ['Stop-limit', 'Same, with a limit', 'May not fill when it matters']
            ]
          },
          takeaway: 'Each order gives up one thing: the price or the certainty.',
          mistake:
            'Entering by accident with the wrong type: a buy limit above the price fills at once.',
          terms: ['marketOrder', 'limitOrder', 'stopOrder']
        },
        {
          id: 'gap',
          title: 'Stop or stop-limit?',
          difficulty: 'Intermediate',
          definition:
            'When price jumps over the level, a stop order fills at the next price available. A stop-limit order stays in the book, and the position stays open.',
          figures: ['StopLimitGap'],
          takeaway:
            'To protect a position, being out matters more than the price: prefer the plain stop.',
          mistake: 'Believing that a stop guarantees the exact loss. It does not cover gaps.',
          terms: ['stopOrder', 'slippage']
        }
      ]
    },
    {
      id: 'entries',
      title: 'Entries',
      concepts: [
        {
          id: 'timing',
          title: 'At the level or after confirmation',
          difficulty: 'Beginner',
          definition:
            'Entering at the touch gives the best price. Waiting for a confirmation gives more evidence and a worse price.',
          figures: ['EntryTiming'],
          points: [
            'Touch: limit order, close stop, more losing trades.',
            'Confirmation: stop or market order, wider stop or smaller reward, fewer losing trades.'
          ],
          takeaway: 'Both can work. What matters is always using the one you tested.',
          terms: ['trigger', 'limitOrder']
        },
        {
          id: 'scaling',
          title: 'Scaling in',
          difficulty: 'Intermediate',
          definition:
            'Scaling in means building the position in several parts, planned before the first one.',
          figures: ['ScalingIn'],
          formula: {
            rule: 'Average price = Σ (units × price) ÷ Σ units',
            example: '100 units at 50 and 50 units at 56: (5,000 + 2,800) ÷ 150 = 52.',
            where: [
              ['Σ (sigma)', 'the sum over all the parts bought'],
              ['units, price', 'the size and the price of each part']
            ]
          },
          points: [
            'The total risk, all parts included, must stay within the risk per trade.',
            'Scaling out is the reverse: leaving in several parts, to secure some of the gain while the rest runs.'
          ],
          takeaway: 'Add when the market proves you right, not when it proves you wrong.',
          mistake:
            'Averaging down without a plan or a stop: the position is largest when the idea is at its worst.',
          terms: ['scaling', 'fixedFractional']
        }
      ]
    },
    {
      id: 'stops',
      title: 'Stop-loss',
      concepts: [
        {
          id: 'placements',
          title: 'Where to put the stop',
          difficulty: 'Beginner',
          definition:
            'A good stop sits where the idea is wrong, and outside the normal noise of the market.',
          figures: ['StopPlacements'],
          table: {
            head: ['Stop', 'Based on', 'Limit'],
            rows: [
              ['Technical', 'A level, an average, a pattern', 'Often visible to everyone'],
              ['Structural', 'The swing that holds the trend', 'Can be far away'],
              ['Volatility', 'A multiple of the ATR', 'Ignores the levels'],
              ['Time', 'No move after N bars', 'May leave just before the move'],
              ['Percent', 'A fixed distance', 'Ignores the market']
            ]
          },
          depth: [
            'The two best ones work together: beyond the structure, plus a margin of a fraction of the ATR.'
          ],
          takeaway: 'First the place of the stop, then the size.',
          mistake: 'Tightening the stop to be able to buy more.',
          terms: ['invalidation', 'atr']
        },
        {
          id: 'moved',
          title: 'Moving the stop to avoid a loss',
          difficulty: 'Beginner',
          definition:
            'Pushing the stop away when price comes close turns a small planned loss into a large unplanned one.',
          figures: ['MovedStop'],
          points: ['A stop may move in one direction only: toward the profit.'],
          takeaway: 'The stop was set with a clear head. Trust that version of yourself.',
          mistake:
            '"Just a little more room." Four times −1R is the price of four trades for a single one.',
          terms: ['invalidation', 'disposition']
        },
        {
          id: 'time',
          title: 'Time stop',
          difficulty: 'Intermediate',
          definition:
            'If the expected move has not come after a set number of bars, the trade is closed, even without a loss.',
          points: ['Useful for breakouts and momentum: they should work quickly or not at all.'],
          takeaway:
            'Measure how long your winners usually take: beyond that, the reason for the trade has expired.',
          terms: ['invalidation']
        }
      ]
    },
    {
      id: 'targets',
      title: 'Take-profit',
      concepts: [
        {
          id: 'targetTypes',
          title: 'Three ways to set a target',
          difficulty: 'Beginner',
          definition:
            'A target can be a fixed distance, a multiple of the risk, or a level where the opposite side is expected.',
          figures: ['TargetTypes'],
          points: [
            'Fixed: simple, blind to the context.',
            'R-multiple: keeps the reward/risk constant.',
            'Support or resistance: follows the chart, so the ratio varies.'
          ],
          takeaway:
            'Check that the path to the target is free: a 3R target behind a major resistance is a wish.',
          mistake:
            'Taking profits at the first hesitation, then letting the losses run to the end.',
          terms: ['rMultiple', 'resistance']
        }
      ]
    },
    {
      id: 'management',
      title: 'Trade management',
      concepts: [
        {
          id: 'partial',
          title: 'Partial exits and breakeven',
          difficulty: 'Intermediate',
          definition:
            'Part of the position is sold on the way and the stop is raised, while the rest follows the move.',
          figures: ['PartialExits'],
          formula: {
            rule: 'Result = Σ (part × R of each exit)',
            example: '1/3 at 1R, 1/3 at 2R, 1/3 at 3R: (1 + 2 + 3) ÷ 3 = +2R.',
            where: [
              ['Σ (sigma)', 'the sum over all the exits'],
              ['part', 'the share of the position sold at that exit; the shares add up to 1'],
              ['R', 'the amount risked at the start, so an exit at 2R gains twice the risk']
            ]
          },
          points: [
            'Selling a part early raises the win rate and lowers the average win.',
            'A stop at the entry is not free: it also ejects trades that would have worked.'
          ],
          takeaway: 'Partial exits buy comfort. Test what they cost.',
          mistake:
            'Moving to breakeven as soon as the trade is slightly green, inside the normal noise.',
          terms: ['scaling', 'rMultiple']
        },
        {
          id: 'trailing',
          title: 'Trailing stop: fixed or ATR',
          difficulty: 'Intermediate',
          definition:
            'A trailing stop follows the highs of a long trade at a distance. The distance can be fixed or follow the volatility.',
          figures: ['TrailingStops'],
          formula: {
            rule: 'Long stop = the highest of: previous stop, high − k × ATR',
            example:
              'High 80, ATR 3, k = 4: 80 − 12 = 68. If the previous stop was 70, it stays at 70.',
            where: [
              ['previous stop', 'the stop one bar earlier: it never goes down'],
              ['high', 'the high of the current bar'],
              ['ATR', 'the average true range: the usual size of a bar'],
              ['k', 'the number of ATR left between the high and the stop, chosen beforehand']
            ]
          },
          takeaway:
            'Too close, it exits on every pullback. Too far, it gives back most of the gain.',
          mistake: 'Expecting to sell the top. A trailing stop always exits after it.',
          terms: ['trailing', 'atr']
        }
      ]
    },
    {
      id: 'costs',
      title: 'Costs',
      concepts: [
        {
          id: 'spread',
          title: 'Spread, slippage, liquidity',
          difficulty: 'Beginner',
          definition:
            'The spread is the gap between the best ask and the best bid. Slippage is the difference between the price expected and the one obtained.',
          figures: ['BookDepth'],
          formula: {
            rule: 'Average price = Σ (units × price) ÷ units bought',
            example:
              '100 at 100.02, 200 at 100.04 and 100 at 100.07: average 100.0425, or 0.0225 above the best ask.',
            where: [
              ['Σ (sigma)', 'the sum over all the prices the order reaches'],
              ['units, price', 'the size taken at each price'],
              ['units bought', 'the total size of the order']
            ]
          },
          points: ['The larger the order next to the volume waiting, the larger the slippage.'],
          takeaway: 'Both grow at night, on small assets and around news.',
          mistake: 'Sending a large market order on an illiquid asset.',
          terms: ['spread', 'slippage', 'liquidity']
        },
        {
          id: 'total',
          title: 'What a trade really costs',
          difficulty: 'Intermediate',
          definition:
            'Commissions, spread and slippage are paid twice: on the way in and on the way out. Compare them with R, not with the position.',
          formula: {
            rule: 'Cost in R = total costs ÷ money at risk',
            example:
              'Position 10,000: commissions 2 × 10, half the spread 2 × 1, slippage 2 × 4, total 30. With 100 at risk: 0.30R per trade.',
            where: [
              ['total costs', 'commissions, spread and slippage, for the entry and the exit'],
              ['money at risk', 'the loss if the stop is hit: 1R']
            ]
          },
          depth: [
            'The closer the stop, the larger the position for the same risk, and so the heavier the costs in R. This is why very short-term trading is hard.'
          ],
          takeaway: 'An edge of 0.20R disappears with 0.30R of costs.',
          mistake: 'Leaving the costs out of the backtest.',
          terms: ['spread', 'slippage', 'edge']
        }
      ]
    }
  ]
}
