import type { EduTab } from '../types'
import { indicatorMomentum } from './indicatorMomentum'
import { indicatorTrend } from './indicatorTrend'
import { indicatorVolatility } from './indicatorVolatility'
import { indicatorVolume } from './indicatorVolume'

export const indicators: EduTab = {
  id: 'indicators',
  title: 'Indicators',
  topics: [
    indicatorTrend,
    indicatorMomentum,
    indicatorVolatility,
    indicatorVolume,
    {
      id: 'divergences',
      title: 'Divergences',
      concepts: [
        {
          id: 'regular',
          title: 'Regular divergence',
          difficulty: 'Intermediate',
          definition:
            'Price makes a new extreme that the oscillator does not confirm. The move is losing momentum, so a reversal becomes possible.',
          figures: ['RegularDivergence'],
          points: [
            'Bullish: lower low in price, higher low in the oscillator.',
            'Bearish: higher high in price, lower high in the oscillator.'
          ],
          takeaway: 'It warns of fatigue. Only a break of structure confirms the turn.',
          mistake: 'Fading a strong trend on its first divergence. Several can follow one another.',
          terms: ['divergence', 'choch']
        },
        {
          id: 'hidden',
          title: 'Hidden divergence',
          difficulty: 'Advanced',
          definition:
            'The oscillator makes a new extreme while price keeps its structure. The pullback was deep in momentum but shallow in price: the trend may resume.',
          figures: ['HiddenDivergence'],
          points: [
            'Hidden bullish: higher low in price, lower low in the oscillator.',
            'Hidden bearish: lower high in price, higher high in the oscillator.'
          ],
          takeaway: 'Regular = possible reversal. Hidden = possible continuation.',
          mistake: 'Comparing swings of different sizes, or swings that are not confirmed yet.',
          terms: ['divergence', 'hh']
        }
      ]
    },
    {
      id: 'combining',
      title: 'Combining indicators',
      concepts: [
        {
          id: 'families',
          title: 'Confluence without duplicates',
          difficulty: 'Beginner',
          definition:
            'Indicators help each other when they measure different things. Three oscillators of the same prices are one opinion repeated three times.',
          table: {
            head: ['Question', 'One tool is enough'],
            rows: [
              ['Which direction?', 'Structure, moving average'],
              ['How fast?', 'RSI, MACD, ROC or Stochastic'],
              ['How far does it move?', 'ATR or bands'],
              ['Who takes part?', 'Volume, OBV, VWAP or profile']
            ]
          },
          takeaway: 'One tool per question, four at most.',
          mistake: 'Adding indicators until one agrees with the trade already wanted.',
          terms: ['confluence', 'confirmation']
        },
        {
          id: 'leading',
          title: 'Leading or lagging',
          difficulty: 'Intermediate',
          definition:
            'Oscillators can turn early but give false alarms. Averages confirm late but filter the noise.',
          figures: ['LeadingLagging'],
          depth: [
            'Both are computed from past prices. "Leading" means that it reacts sooner, never that it knows the future.'
          ],
          takeaway:
            'Early and uncertain, or late and safer: a choice to make, not a problem to solve.',
          terms: ['lagging', 'rsi', 'ma']
        },
        {
          id: 'conflict',
          title: 'When signals disagree',
          difficulty: 'Intermediate',
          definition:
            'A conflict is information: the market is in transition, or the tools look at different horizons.',
          steps: [
            'Go back to the structure of the higher timeframe.',
            'Give priority to the tool made for the present regime.',
            'If the doubt remains, reduce the size or do nothing.'
          ],
          table: {
            head: ['Conflict', 'Likely reading'],
            rows: [
              ['Trend up, RSI above 70', 'Strong trend, late entry'],
              ['New high, OBV falling', 'Fragile high, wait for confirmation'],
              ['MACD up, ADX under 20', 'Small swing in a range']
            ]
          },
          takeaway: 'No trade is a valid answer.',
          terms: ['confluence', 'mtf']
        }
      ]
    }
  ]
}
