import { candles, type Bar } from './kit/series'

// Candles of every pattern drawn in Price action > Candlesticks: made-up prices that respect the rules of the app's own
// detector (tools/patterns/candles.pine), whose ids are used here. A bearish pattern is its bullish twin upside down.

type Row = readonly [open: number, high: number, low: number, close: number]

export interface PatternBars {
  before: readonly Bar[] // the trend that leads to it
  pattern: readonly Bar[]
  after: readonly Bar[] // what a confirmation looks like
  gap?: readonly [number, number] // prices skipped inside the pattern
}

const flip = ([o, h, l, c]: Row): Row => [100 - o, 100 - l, 100 - h, 100 - c]

// Four overlapping bars down to 40 (up to 60 for the bearish twins): short, so that the pattern stays large on screen
const FALL: readonly Row[] = [0, 1, 2, 3].map((i) => {
  const o = 62 - 5 * i
  return [o, o + 2, o - 9, o - 7]
})
// Four bars up to 40
const RISE: readonly Row[] = [0, 1, 2, 3].map((i) => {
  const o = 18 + 5 * i
  return [o, o + 9, o - 2, o + 7]
})

const build = (
  before: readonly Row[],
  pattern: readonly Row[],
  after: readonly Row[],
  gap?: readonly [number, number]
): PatternBars => ({
  before: candles(before),
  pattern: candles(pattern, before.length),
  after: candles(after, before.length + pattern.length),
  gap
})

interface Source {
  pattern: readonly Row[]
  after?: readonly Row[]
  gap?: readonly [number, number]
}

const bull = (before: readonly Row[], s: Source): PatternBars =>
  build(before, s.pattern, s.after ?? [], s.gap)
const bear = (before: readonly Row[], s: Source): PatternBars =>
  build(
    before.map(flip),
    s.pattern.map(flip),
    (s.after ?? []).map(flip),
    s.gap && [100 - s.gap[1], 100 - s.gap[0]]
  )

const lowerWick: Source = {
  pattern: [[39, 45, 24, 44]],
  after: [
    [44, 55, 43, 54],
    [54, 64, 52, 62]
  ]
}
const upperWick: Source = {
  pattern: [[37, 57, 36, 42]],
  after: [
    [43, 60, 42, 59],
    [59, 67, 57, 65]
  ]
}
const dojiAtEdge: Source = {
  pattern: [[38, 39, 20, 38.2]],
  after: [
    [38, 50, 37, 49],
    [49, 60, 48, 58]
  ]
}
const beltHold: Source = {
  pattern: [[31, 52, 31, 50]],
  after: [
    [50, 61, 48, 59],
    [59, 67, 57, 65]
  ]
}
const engulfing: Source = {
  pattern: [
    [40, 41, 33, 34],
    [33, 48, 31, 46]
  ],
  after: [
    [46, 56, 44, 54],
    [54, 64, 52, 62]
  ]
}
const piercing: Source = {
  pattern: [
    [40, 41, 25, 26],
    [24, 36, 22, 35]
  ],
  after: [
    [35, 46, 34, 45],
    [45, 55, 43, 53]
  ]
}
const harami: Source = {
  pattern: [
    [40, 41, 22, 24],
    [29, 36, 27, 34]
  ],
  after: [
    [34, 46, 33, 45],
    [45, 55, 43, 53]
  ]
}
const haramiCross: Source = {
  pattern: [
    [40, 41, 22, 24],
    [31, 36, 27, 31.1]
  ],
  after: [
    [32, 45, 31, 44],
    [44, 54, 42, 52]
  ]
}
const tweezer: Source = {
  pattern: [
    [40, 41, 24, 28],
    [28, 39, 24, 37]
  ],
  after: [
    [37, 48, 36, 47],
    [47, 57, 45, 55]
  ]
}
const kicker: Source = {
  pattern: [
    [40, 41, 27, 29],
    [46, 63, 45, 62]
  ],
  after: [
    [62, 71, 60, 69],
    [69, 78, 67, 76]
  ],
  gap: [41, 45]
}
const star: Source = {
  pattern: [
    [40, 41, 24, 26],
    [21, 26, 17, 24],
    [26, 39, 25, 38]
  ],
  after: [
    [38, 50, 37, 49],
    [49, 59, 47, 57]
  ]
}
const dojiStar: Source = {
  pattern: [
    [40, 41, 24, 26],
    [21, 25, 16, 21.1],
    [25, 39, 24, 38]
  ],
  after: [
    [38, 50, 37, 49],
    [49, 59, 47, 57]
  ]
}
const abandonedBaby: Source = {
  pattern: [
    [40, 41, 27, 29],
    [18, 21, 14, 18.1],
    [28, 42, 27, 41]
  ],
  after: [
    [41, 52, 40, 51],
    [51, 61, 49, 59]
  ],
  gap: [21, 27]
}
const threeInside: Source = {
  pattern: [
    [40, 41, 22, 24],
    [29, 36, 27, 34],
    [34, 47, 33, 46]
  ],
  after: [
    [46, 56, 44, 54],
    [54, 63, 52, 61]
  ]
}
const threeOutside: Source = {
  pattern: [
    [40, 41, 33, 34],
    [33, 48, 31, 46],
    [46, 57, 44, 55]
  ],
  after: [
    [55, 65, 53, 63],
    [63, 71, 61, 69]
  ]
}
const threeRows: Source = {
  pattern: [
    [38, 50, 36, 49],
    [44, 59, 43, 58],
    [53, 68, 52, 67]
  ],
  after: [
    [65, 74, 63, 72],
    [72, 80, 70, 78]
  ]
}
const threeMethods: Source = {
  pattern: [
    [40, 57, 39, 56],
    [55, 56, 49.5, 51],
    [51, 53, 46, 48],
    [48, 50, 43, 45],
    [46, 64, 45, 63]
  ],
  after: [[63, 73, 61, 71]]
}
const windowGap: Source = {
  pattern: [
    [40, 49, 39, 48],
    [56, 65, 54, 64]
  ],
  after: [
    [64, 66, 56, 58],
    [58, 72, 57, 70]
  ],
  gap: [49, 54]
}
const tasuki: Source = {
  pattern: [
    [40, 49, 39, 48],
    [56, 65, 54, 64],
    [61, 62, 50, 51]
  ],
  after: [
    [52, 65, 51, 64],
    [64, 74, 62, 72]
  ],
  gap: [49, 54]
}
const marubozu: Source = {
  pattern: [[41, 60, 41, 60]],
  after: [
    [60, 69, 58, 67],
    [67, 75, 65, 73]
  ]
}

export const PATTERN_BARS = {
  hammer: bull(FALL, lowerWick),
  invHammer: bull(FALL, upperWick),
  dragonfly: bull(FALL, dojiAtEdge),
  bullBelt: bull(FALL, beltHold),
  bullEngulf: bull(FALL, engulfing),
  piercing: bull(FALL, piercing),
  bullHarami: bull(FALL, harami),
  bullHaramiX: bull(FALL, haramiCross),
  tweezerBottom: bull(FALL, tweezer),
  bullKicker: bull(FALL, kicker),
  morningStar: bull(FALL, star),
  morningDoji: bull(FALL, dojiStar),
  bullBaby: bull(FALL, abandonedBaby),
  insideUp: bull(FALL, threeInside),
  outsideUp: bull(FALL, threeOutside),
  soldiers: bull(FALL, threeRows),

  shootingStar: bear(FALL, lowerWick),
  hangingMan: bear(FALL, upperWick),
  gravestone: bear(FALL, dojiAtEdge),
  bearBelt: bear(FALL, beltHold),
  bearEngulf: bear(FALL, engulfing),
  darkCloud: bear(FALL, piercing),
  bearHarami: bear(FALL, harami),
  bearHaramiX: bear(FALL, haramiCross),
  tweezerTop: bear(FALL, tweezer),
  bearKicker: bear(FALL, kicker),
  eveningStar: bear(FALL, star),
  eveningDoji: bear(FALL, dojiStar),
  bearBaby: bear(FALL, abandonedBaby),
  insideDown: bear(FALL, threeInside),
  outsideDown: bear(FALL, threeOutside),
  crows: bear(FALL, threeRows),

  risingThree: bull(RISE, threeMethods),
  fallingThree: bear(RISE, threeMethods),
  risingWindow: bull(RISE, windowGap),
  fallingWindow: bear(RISE, windowGap),
  upTasuki: bull(RISE, tasuki),
  downTasuki: bear(RISE, tasuki),
  whiteMarubozu: bull(RISE, marubozu),
  blackMarubozu: bear(RISE, marubozu),

  doji: bull(RISE, { pattern: [[41, 47, 35, 41.2]] }),
  longLegged: bull(RISE, { pattern: [[41, 62, 21, 41.4]] }),
  spinningTop: bull(RISE, { pattern: [[39, 51, 32, 43]] }),
  insideBar: bull(RISE, {
    pattern: [
      [40, 60, 36, 57],
      [46, 55, 43, 51]
    ]
  })
}

export type PatternId = keyof typeof PATTERN_BARS
