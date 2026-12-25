import type { ComponentType } from 'react'
import type { PatternId } from '../candlePatterns'
import { Pattern, type Way } from '../kit/Pattern'
import { columns } from '../kit/layout'
import { Fig } from '../kit/Svg'

// Price action > Candlesticks: one drawing per pattern (its candles: candlePatterns.ts)

const single = (id: PatternId, way: Way, label: string): ComponentType =>
  function PatternFigure() {
    return (
      <Fig h={140} label={label}>
        <Pattern id={id} way={way} />
      </Fig>
    )
  }

const pair = (
  up: PatternId,
  down: PatternId,
  titles: readonly [string, string],
  label: string
): ComponentType =>
  function PatternPairFigure() {
    const [a, b] = columns(2, 160)
    return (
      <Fig h={160} label={label}>
        <Pattern id={up} way="up" box={a} title={titles[0]} />
        <Pattern id={down} way="down" box={b} title={titles[1]} />
      </Fig>
    )
  }

export const Hammer = single('hammer', 'up', 'A hammer after a fall')
export const InvertedHammer = single('invHammer', 'up', 'An inverted hammer after a fall')
export const DragonflyDoji = single('dragonfly', 'up', 'A dragonfly doji after a fall')
export const BullishBeltHold = single('bullBelt', 'up', 'A bullish belt hold after a fall')
export const BullishEngulfing = single('bullEngulf', 'up', 'A bullish engulfing after a fall')
export const PiercingLine = single('piercing', 'up', 'A piercing line after a fall')
export const BullishHarami = single('bullHarami', 'up', 'A bullish harami after a fall')
export const BullishHaramiCross = single('bullHaramiX', 'up', 'A bullish harami cross')
export const TweezerBottom = single('tweezerBottom', 'up', 'Two candles with the same low')
export const BullishKicker = single('bullKicker', 'up', 'A bullish kicker with its gap')
export const MorningStar = single('morningStar', 'up', 'A morning star after a fall')
export const MorningDojiStar = single('morningDoji', 'up', 'A morning doji star after a fall')
export const BullishAbandonedBaby = single('bullBaby', 'up', 'A doji alone below two gaps')
export const ThreeInsideUp = single('insideUp', 'up', 'A harami, then a higher close')
export const ThreeOutsideUp = single('outsideUp', 'up', 'An engulfing, then a higher close')
export const ThreeWhiteSoldiers = single('soldiers', 'up', 'Three long rising candles')

export const ShootingStar = single('shootingStar', 'down', 'A shooting star after a rise')
export const HangingMan = single('hangingMan', 'down', 'A hanging man after a rise')
export const GravestoneDoji = single('gravestone', 'down', 'A gravestone doji after a rise')
export const BearishBeltHold = single('bearBelt', 'down', 'A bearish belt hold after a rise')
export const BearishEngulfing = single('bearEngulf', 'down', 'A bearish engulfing after a rise')
export const DarkCloudCover = single('darkCloud', 'down', 'A dark cloud cover after a rise')
export const BearishHarami = single('bearHarami', 'down', 'A bearish harami after a rise')
export const BearishHaramiCross = single('bearHaramiX', 'down', 'A bearish harami cross')
export const TweezerTop = single('tweezerTop', 'down', 'Two candles with the same high')
export const BearishKicker = single('bearKicker', 'down', 'A bearish kicker with its gap')
export const EveningStar = single('eveningStar', 'down', 'An evening star after a rise')
export const EveningDojiStar = single('eveningDoji', 'down', 'An evening doji star after a rise')
export const BearishAbandonedBaby = single('bearBaby', 'down', 'A doji alone above two gaps')
export const ThreeInsideDown = single('insideDown', 'down', 'A harami, then a lower close')
export const ThreeOutsideDown = single('outsideDown', 'down', 'An engulfing, then a lower close')
export const ThreeBlackCrows = single('crows', 'down', 'Three long falling candles')

export const Marubozu = pair(
  'whiteMarubozu',
  'blackMarubozu',
  ['White marubozu', 'Black marubozu'],
  'A rising and a falling marubozu: a long body without wicks'
)
export const ThreeMethods = pair(
  'risingThree',
  'fallingThree',
  ['Rising three methods', 'Falling three methods'],
  'Three small candles held inside a long one, then a new long one'
)
export const Windows = pair(
  'risingWindow',
  'fallingWindow',
  ['Rising window', 'Falling window'],
  'A gap up in a rise and a gap down in a fall'
)
export const TasukiGap = pair(
  'upTasuki',
  'downTasuki',
  ['Upside tasuki gap', 'Downside tasuki gap'],
  'A gap that the third candle enters without closing it'
)

export const Doji = single('doji', 'both', 'A doji after a rise')
export const LongLeggedDoji = single('longLegged', 'both', 'A doji with two very long wicks')
export const SpinningTop = single('spinningTop', 'both', 'A small body between two longer wicks')
export const InsideBar = single('insideBar', 'both', 'A bar inside the range of the previous one')
