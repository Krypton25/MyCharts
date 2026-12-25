import { CANDLE_PATTERNS } from '../../../../shared/autodraw/candleBacktest'
import type { PatternId } from '../candlePatterns'
import type { Concept, Difficulty } from '../types'

// The candlestick patterns of Price action: one card each, grouped by what they suggest. The ids and the names are those
// of the app's own detector, which also says whether a pattern is found automatically.

const NAMES = new Map(CANDLE_PATTERNS.map((p) => [p.id, p.name]))
// Labelled by the script only, which leaves them off by default: they have no direction to test
const INDECISION = ['doji', 'longLegged', 'spinningTop']

type Card = Pick<Concept, 'figures' | 'definition' | 'terms'> & {
  id: PatternId
  title?: string // when the app does not know the pattern
  difficulty: Difficulty
  spot: string
  context: string
  limits: string
}

const card =
  (group: string) =>
  ({ id, title, spot, context, limits, ...rest }: Card): Concept => ({
    ...rest,
    id,
    group,
    title: title ?? NAMES.get(id) ?? id,
    detected: NAMES.has(id) || INDECISION.includes(id),
    traits: { spot, context, limits }
  })

const bullish = (
  [
    {
      id: 'hammer',
      difficulty: 'Beginner',
      figures: ['Hammer'],
      definition:
        'Sellers push price far down during the bar, and buyers bring it back near the top.',
      spot: 'A small body at the top of the range, a lower wick at least twice as long, almost no upper wick. The color matters little.',
      context: 'After a fall, on a support or just after a sweep of the lows.',
      limits:
        'In a strong downtrend many hammers fail. The low of the wick is the natural stop, sometimes a distant one.',
      terms: ['hammer']
    },
    {
      id: 'invHammer',
      difficulty: 'Intermediate',
      figures: ['InvertedHammer'],
      definition:
        'Buyers try to lift price after a fall. They give most of it back, but the attempt is new.',
      spot: 'A small body at the bottom of the range, a long upper wick, almost no lower wick.',
      context: 'After a clear fall, near a support.',
      limits:
        'One of the weaker signals: the bar still closes near its low. It means little until a later close passes its high.',
      terms: ['invHammer']
    },
    {
      id: 'dragonfly',
      difficulty: 'Intermediate',
      figures: ['DragonflyDoji'],
      definition: 'A doji shaped like a T: price falls, then returns exactly to where it opened.',
      spot: 'Open and close at the very top of the range, one long lower wick, no upper wick.',
      context: 'Like the hammer: after a fall, on a level that was visible before.',
      limits: 'On an asset that trades little, the shape often comes from a single odd trade.',
      terms: ['dragonfly', 'doji']
    },
    {
      id: 'bullBelt',
      title: 'Bullish belt hold',
      difficulty: 'Advanced',
      figures: ['BullishBeltHold'],
      definition: 'The bar opens at its low, below the previous close, then rises all along.',
      spot: 'A long rising body with no lower wick, opened below the previous close.',
      context: 'After a fall that has lasted, when the open is a last wave of selling.',
      limits:
        'It needs a market that closes, so that the open can be away from the last close. The stop, under a long body, is far.',
      terms: ['beltHold']
    },
    {
      id: 'bullEngulf',
      difficulty: 'Beginner',
      figures: ['BullishEngulfing'],
      definition: 'A rising candle takes back the whole body of the falling one before it.',
      spot: 'A small falling body, then a longer rising body that covers it from end to end. The wicks do not count.',
      context: 'After a fall, on a support. A close near the high makes it cleaner.',
      limits:
        'When the first body is tiny, covering it proves nothing. After a very long second candle, the entry is late and the stop far.',
      terms: ['engulfing']
    },
    {
      id: 'piercing',
      difficulty: 'Intermediate',
      figures: ['PiercingLine'],
      definition: 'The bar opens lower, then recovers more than half of the previous fall.',
      spot: 'A long falling body, an open at or below its close, then a close above its middle but not above its open.',
      context: 'After a fall, near a support.',
      limits:
        'Weaker than an engulfing: part of the last fall is not recovered. Below the middle, it is not one.',
      terms: ['piercing']
    },
    {
      id: 'bullHarami',
      difficulty: 'Intermediate',
      figures: ['BullishHarami'],
      definition:
        'After a long falling candle, a small rising one stays inside its body: the selling pauses.',
      spot: 'A long falling body, then a small rising body entirely within it.',
      context: 'After a long fall, when the bars were large and suddenly shrink.',
      limits:
        'It shows a pause, not buyers in control. Many end up as a rest before the next fall.',
      terms: ['harami']
    },
    {
      id: 'bullHaramiX',
      difficulty: 'Advanced',
      figures: ['BullishHaramiCross'],
      definition: 'A harami whose second candle is a doji: the fall stops dead.',
      spot: 'A long falling body, then a doji that stays inside it.',
      context: 'The same as the harami, at a level where a reaction was already expected.',
      limits: 'The doji shows hesitation, no more. Wait for the side of the exit.',
      terms: ['haramiCross', 'harami', 'doji']
    },
    {
      id: 'tweezerBottom',
      difficulty: 'Intermediate',
      figures: ['TweezerBottom'],
      definition: 'Two bars in a row stop at the same low: that price was refused twice.',
      spot: 'A falling candle, then a rising one, with lows almost equal.',
      context: 'On a support, or where a sharp fall ends. It is a small double bottom.',
      limits:
        'Equal lows also attract stops, so price may dip under them first. On small timeframes they appear by chance all the time.',
      terms: ['tweezers']
    },
    {
      id: 'bullKicker',
      difficulty: 'Advanced',
      figures: ['BullishKicker'],
      definition:
        'Price jumps above the whole previous candle and never looks back, often after news.',
      spot: 'A long falling candle, then a long rising one that opens above the open of the first.',
      context: 'Results, a takeover, a decision: something changed while the market was closed.',
      limits:
        'Rare, and absent from markets that never close. Much of the move is already done when it can be seen.',
      terms: ['kicker', 'window']
    },
    {
      id: 'morningStar',
      difficulty: 'Beginner',
      figures: ['MorningStar'],
      definition: 'Three steps: a strong fall, a hesitation, a strong recovery.',
      spot: 'A long falling candle, a small body at or below its close, then a rising candle that closes above the middle of the first.',
      context: 'After a fall, on a support of a higher timeframe.',
      limits:
        'The textbook version has gaps around the small body; they are rare in continuous markets. The entry comes late, three bars after the first.',
      terms: ['morningStar']
    },
    {
      id: 'morningDoji',
      difficulty: 'Advanced',
      figures: ['MorningDojiStar'],
      definition:
        'A morning star whose middle candle is a doji: the balance between the two sides is perfect.',
      spot: 'The same three steps, with a doji in the middle.',
      context: 'The same as the morning star.',
      limits: 'The third candle does the work. A doji after a fall, without it, is only a pause.',
      terms: ['dojiStar', 'morningStar', 'doji']
    },
    {
      id: 'bullBaby',
      difficulty: 'Advanced',
      figures: ['BullishAbandonedBaby'],
      definition: 'A doji left alone under two gaps: the last sellers are stuck below.',
      spot: 'A falling candle, a doji whose high is below the low of the first, then a rising candle whose low is above the high of the doji.',
      context: 'The end of a panic, in a market that closes every day.',
      limits: 'Very rare. The gaps must separate the wicks, not only the bodies.',
      terms: ['abandonedBaby', 'morningStar', 'window']
    },
    {
      id: 'insideUp',
      title: 'Three inside up',
      difficulty: 'Advanced',
      figures: ['ThreeInsideUp'],
      definition: 'A bullish harami with its confirmation: a third candle closes higher.',
      spot: 'A long falling candle, a small rising one inside its body, then a rising close above the open of the first.',
      context: 'Where a harami would interest you, for a reader who prefers to wait.',
      limits: 'The confirmation has a price: the entry is higher, so the reward is smaller.',
      terms: ['threeInside', 'harami']
    },
    {
      id: 'outsideUp',
      title: 'Three outside up',
      difficulty: 'Advanced',
      figures: ['ThreeOutsideUp'],
      definition: 'A bullish engulfing with its confirmation: a third candle closes higher still.',
      spot: 'A small falling candle, a rising one that engulfs it, then a higher close.',
      context: 'After a fall, on a support, like the engulfing.',
      limits:
        'After three bars the move may already be close to the next resistance. Check the room left.',
      terms: ['threeOutside', 'engulfing']
    },
    {
      id: 'soldiers',
      difficulty: 'Intermediate',
      figures: ['ThreeWhiteSoldiers'],
      definition: 'Three long rising candles in a row: buyers dominate each bar until its close.',
      spot: 'Three long rising bodies, each opening inside the previous one and closing higher, with short upper wicks.',
      context: 'After a fall or a long base. The app does not check for a fall before it.',
      limits:
        'It is a strong move already made, so the stop is far. Late in a rise, the same three candles may be the last push.',
      terms: ['soldiers']
    }
  ] satisfies Card[]
).map(card('Bullish reversal'))

const bearish = (
  [
    {
      id: 'shootingStar',
      difficulty: 'Beginner',
      figures: ['ShootingStar'],
      definition:
        'Buyers push price far up during the bar, and sellers bring it back near the bottom.',
      spot: 'A small body at the bottom of the range, an upper wick at least twice as long, almost no lower wick. The color matters little.',
      context: 'After a rise, on a resistance or just after a sweep of the highs.',
      limits:
        'In a strong uptrend many are ignored. The same candle after a fall is an inverted hammer, read the other way.',
      terms: ['shootingStar']
    },
    {
      id: 'hangingMan',
      difficulty: 'Intermediate',
      figures: ['HangingMan'],
      definition:
        'The hammer shape after a rise: for the first time, heavy selling shows up inside the bar.',
      spot: 'A small body at the top of the range, a long lower wick, almost no upper wick.',
      context: 'After a long rise, near a resistance.',
      limits:
        'One of the weaker signals: buyers did win the bar back. It means little until a later close passes its low.',
      terms: ['hangingMan', 'hammer']
    },
    {
      id: 'gravestone',
      difficulty: 'Intermediate',
      figures: ['GravestoneDoji'],
      definition: 'An upside-down T: price rises, then returns exactly to where it opened.',
      spot: 'Open and close at the very bottom of the range, one long upper wick, no lower wick.',
      context: 'After a rise, on a resistance that was visible before.',
      limits: 'Common when little is traded. Look at the volume before giving it weight.',
      terms: ['gravestone', 'doji']
    },
    {
      id: 'bearBelt',
      title: 'Bearish belt hold',
      difficulty: 'Advanced',
      figures: ['BearishBeltHold'],
      definition: 'The bar opens at its high, above the previous close, then falls all along.',
      spot: 'A long falling body with no upper wick, opened above the previous close.',
      context: 'After a rise that has lasted, when the open is a last wave of buying.',
      limits: 'It needs a market that closes. Above a long body, the stop is far.',
      terms: ['beltHold']
    },
    {
      id: 'bearEngulf',
      difficulty: 'Beginner',
      figures: ['BearishEngulfing'],
      definition: 'A falling candle erases the whole body of the rising one before it.',
      spot: 'A small rising body, then a longer falling body that covers it from end to end. The wicks do not count.',
      context: 'After a rise, on a resistance. A close near the low makes it cleaner.',
      limits:
        'In markets that never close, a bar opens where the last one closed: engulfings are common there and say less.',
      terms: ['engulfing']
    },
    {
      id: 'darkCloud',
      difficulty: 'Intermediate',
      figures: ['DarkCloudCover'],
      definition: 'The bar opens higher, then gives back more than half of the previous rise.',
      spot: 'A long rising body, an open at or above its close, then a close below its middle but not below its open.',
      context: 'After a rise, near a resistance.',
      limits: 'Weaker than an engulfing: part of the last rise survives.',
      terms: ['darkCloud']
    },
    {
      id: 'bearHarami',
      difficulty: 'Intermediate',
      figures: ['BearishHarami'],
      definition:
        'After a long rising candle, a small falling one stays inside its body: the buying pauses.',
      spot: 'A long rising body, then a small falling body entirely within it.',
      context: 'After a long rise, when the bars were large and suddenly shrink.',
      limits: 'In a healthy trend, it is most often a simple rest.',
      terms: ['harami']
    },
    {
      id: 'bearHaramiX',
      difficulty: 'Advanced',
      figures: ['BearishHaramiCross'],
      definition: 'A harami whose second candle is a doji: the rise stops dead.',
      spot: 'A long rising body, then a doji that stays inside it.',
      context: 'The same as the harami, at a level where a reaction was already expected.',
      limits: 'Hesitation is not a reversal. Wait for the side of the exit.',
      terms: ['haramiCross', 'harami', 'doji']
    },
    {
      id: 'tweezerTop',
      difficulty: 'Intermediate',
      figures: ['TweezerTop'],
      definition: 'Two bars in a row stop at the same high: that price was refused twice.',
      spot: 'A rising candle, then a falling one, with highs almost equal.',
      context: 'On a resistance, or where a sharp rise ends. It is a small double top.',
      limits:
        'Equal highs also attract stops, so price may pass them briefly before turning, or simply break out.',
      terms: ['tweezers']
    },
    {
      id: 'bearKicker',
      difficulty: 'Advanced',
      figures: ['BearishKicker'],
      definition:
        'Price drops below the whole previous candle and keeps falling, often after news.',
      spot: 'A long rising candle, then a long falling one that opens below the open of the first.',
      context: 'Poor results, a warning, a decision published while the market was closed.',
      limits: 'Rare. A stop placed the day before is filled at the open, far below its price.',
      terms: ['kicker', 'window']
    },
    {
      id: 'eveningStar',
      difficulty: 'Beginner',
      figures: ['EveningStar'],
      definition: 'Three steps: a strong rise, a hesitation, a strong fall.',
      spot: 'A long rising candle, a small body at or above its close, then a falling candle that closes below the middle of the first.',
      context: 'After a rise, on a resistance of a higher timeframe.',
      limits:
        'The textbook gaps are rare in continuous markets. The signal comes late, after three bars.',
      terms: ['eveningStar']
    },
    {
      id: 'eveningDoji',
      difficulty: 'Advanced',
      figures: ['EveningDojiStar'],
      definition: 'An evening star whose middle candle is a doji.',
      spot: 'The same three steps, with a doji in the middle.',
      context: 'The same as the evening star.',
      limits: 'The third candle does the work. A doji alone in an uptrend is usually a pause.',
      terms: ['dojiStar', 'eveningStar', 'doji']
    },
    {
      id: 'bearBaby',
      difficulty: 'Advanced',
      figures: ['BearishAbandonedBaby'],
      definition: 'A doji left alone above two gaps: the last buyers are stuck on top.',
      spot: 'A rising candle, a doji whose low is above the high of the first, then a falling candle whose high is below the low of the doji.',
      context: 'The end of a euphoric run, in a market that closes every day.',
      limits: 'Very rare. The gaps must separate the wicks, not only the bodies.',
      terms: ['abandonedBaby', 'eveningStar', 'window']
    },
    {
      id: 'insideDown',
      title: 'Three inside down',
      difficulty: 'Advanced',
      figures: ['ThreeInsideDown'],
      definition: 'A bearish harami with its confirmation: a third candle closes lower.',
      spot: 'A long rising candle, a small falling one inside its body, then a falling close below the open of the first.',
      context: 'Where a harami would interest you, for a reader who prefers to wait.',
      limits: 'The entry is lower, so the reward is smaller.',
      terms: ['threeInside', 'harami']
    },
    {
      id: 'outsideDown',
      title: 'Three outside down',
      difficulty: 'Advanced',
      figures: ['ThreeOutsideDown'],
      definition: 'A bearish engulfing with its confirmation: a third candle closes lower still.',
      spot: 'A small rising candle, a falling one that engulfs it, then a lower close.',
      context: 'After a rise, on a resistance, like the engulfing.',
      limits: 'After three bars the move may already be close to the next support.',
      terms: ['threeOutside', 'engulfing']
    },
    {
      id: 'crows',
      difficulty: 'Intermediate',
      figures: ['ThreeBlackCrows'],
      definition: 'Three long falling candles in a row: sellers dominate each bar until its close.',
      spot: 'Three long falling bodies, each opening inside the previous one and closing lower, with short lower wicks.',
      context: 'After a rise or a long top. The app does not check for a rise before it.',
      limits:
        'Selling after it means selling low, with a distant stop. A rebound often comes before any new fall.',
      terms: ['crows']
    }
  ] satisfies Card[]
).map(card('Bearish reversal'))

const continuation = (
  [
    {
      id: 'whiteMarubozu',
      title: 'White and black marubozu',
      difficulty: 'Intermediate',
      figures: ['Marubozu'],
      definition: 'A long body with almost no wick: one side leads from the open to the close.',
      spot: 'A long candle whose body fills nearly the whole range. White = rising, black = falling, whatever your colors.',
      context: 'At the start of a move or on a break, with the trend.',
      limits:
        'After a long run it may be the last push instead. The other end of the body is a distant stop.',
      terms: ['marubozu']
    },
    {
      id: 'risingThree',
      title: 'Rising and falling three methods',
      difficulty: 'Intermediate',
      figures: ['ThreeMethods'],
      definition:
        'A long candle, three small ones that give little back, then a new long candle: a tiny flag.',
      spot: 'The three small candles stay within the range of the first. The fifth closes beyond the close of the first.',
      context: 'In a trend that is already clear.',
      limits:
        'Five bars rarely line up so well. Two or four small bars tell the same story, but the app looks for exactly three.',
      terms: ['threeMethods']
    },
    {
      id: 'risingWindow',
      title: 'Rising and falling window',
      difficulty: 'Intermediate',
      figures: ['Windows'],
      definition: 'A window is a gap: a range of prices where nothing was traded between two bars.',
      spot: 'Rising: the low is above the previous high. Falling: the high is below the previous low.',
      context:
        'With the trend. The edges of the window often act as support or resistance afterwards.',
      limits:
        'Nothing obliges a gap to be filled, or to hold. Small ones are ordinary in stocks, and crypto has almost none.',
      terms: ['window']
    },
    {
      id: 'upTasuki',
      title: 'Upside and downside tasuki gap',
      difficulty: 'Advanced',
      figures: ['TasukiGap'],
      definition:
        'After a gap with the trend, an opposite candle enters the gap but does not close it.',
      spot: 'Two candles with the trend and a gap between them, then one against it that opens inside the second body and closes inside the gap.',
      context: 'In a strong trend: the gap was tested and it held.',
      limits: 'If the gap closes, the idea is wrong. Rare outside daily charts of stocks.',
      terms: ['tasuki', 'window']
    }
  ] satisfies Card[]
).map(card('Continuation'))

const indecision = (
  [
    {
      id: 'doji',
      title: 'Doji',
      difficulty: 'Beginner',
      figures: ['Doji'],
      definition: 'The bar closes about where it opened: neither side won.',
      spot: 'A body reduced to a line (the app accepts up to 5% of the range), with a wick on each side.',
      context: 'After a long move, on a level: the side in control loses its grip.',
      limits: 'In a quiet range it is noise. A doji alone gives no direction.',
      terms: ['doji', 'longLegged', 'dragonfly', 'gravestone']
    },
    {
      id: 'longLegged',
      title: 'Long-legged doji',
      difficulty: 'Intermediate',
      figures: ['LongLeggedDoji'],
      definition: 'A doji with two very long wicks: a real fight, and no winner.',
      spot: 'The body is a line near the middle of a range much taller than usual.',
      context: 'Around news, or at the end of a fast move.',
      limits: 'Both extremes are far away, so any stop is wide. The app labels it as a plain Doji.',
      terms: ['longLegged', 'doji']
    },
    {
      id: 'spinningTop',
      title: 'Spinning top',
      difficulty: 'Intermediate',
      figures: ['SpinningTop'],
      definition:
        'A small body between two longer wicks: price moved both ways and settled close by.',
      spot: 'A small body, each wick longer than it. Unlike a doji, the body is visible.',
      context: 'After a series of large candles, it shows that the pace is dropping.',
      limits: 'Very common. Without a level or a long move before it, skip it.',
      terms: ['spinningTop']
    },
    {
      id: 'insideBar',
      title: 'Inside bar',
      difficulty: 'Beginner',
      figures: ['InsideBar'],
      definition:
        'A bar that stays within the range of the previous one: the market holds its breath.',
      spot: 'A lower high and a higher low than the bar before. Here the wicks count, unlike in a harami.',
      context:
        'In a trend, or just before an expected break. The larger bar gives the two levels to watch.',
      limits:
        'When the larger bar is itself small, its two levels are close and simple noise can break them.',
      terms: ['insideBar']
    }
  ] satisfies Card[]
).map(card('Indecision'))

export const candlePatterns: readonly Concept[] = [
  ...bullish,
  ...bearish,
  ...continuation,
  ...indecision
]
