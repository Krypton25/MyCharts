import { atr, sma, stdev } from '../../../../shared/ta'
import {
  Arrow,
  Candles,
  Card,
  Fig,
  Level,
  Line,
  Mark,
  Pane,
  Shape,
  Text,
  VLine,
  Volume,
  Zone,
  type Tone
} from '../kit/Svg'
import { columns } from '../kit/layout'
import { asCandles, closes, points, sample, walk, type Pt } from '../kit/series'

// ---------- Structure ----------

const upLegs: Pt[] = [
  [0, 10],
  [6, 34],
  [10, 22],
  [16, 52],
  [20, 38],
  [26, 72],
  [30, 58]
]
const downLegs = upLegs.map(([x, y]) => [x, 82 - y] as Pt)

export function StructureUpDown(): React.JSX.Element {
  const [a, b] = columns(2, 170)
  return (
    <Fig h={170} label="An uptrend makes higher highs and higher lows, a downtrend the reverse">
      <Pane box={a} x={[-1, 31]} y={[-2, 86]} title="Uptrend">
        <Candles bars={walk(upLegs, { seed: 3 })} />
        <Mark x={6} y={34} text="HH" t="up" strong />
        <Mark x={16} y={52} text="HH" t="up" strong />
        <Mark x={26} y={72} text="HH" t="up" strong />
        <Mark x={10} y={22} text="HL" t="up" pos="below" />
        <Mark x={20} y={38} text="HL" t="up" pos="below" />
      </Pane>
      <Pane box={b} x={[-1, 31]} y={[-4, 84]} title="Downtrend">
        <Candles bars={walk(downLegs, { seed: 3 })} />
        <Mark x={6} y={48} text="LL" t="down" strong pos="below" />
        <Mark x={16} y={30} text="LL" t="down" strong pos="below" />
        <Mark x={26} y={10} text="LL" t="down" strong pos="below" />
        <Mark x={10} y={60} text="LH" t="down" />
        <Mark x={20} y={44} text="LH" t="down" />
      </Pane>
    </Fig>
  )
}

const rangeLegs: Pt[] = [
  [0, 30],
  [4, 60],
  [9, 20],
  [14, 60],
  [19, 20],
  [24, 60],
  [28, 32]
]

export function Regimes(): React.JSX.Element {
  const [a, b, c] = columns(3, 150)
  return (
    <Fig h={150} label="Trend, range and regime change side by side">
      <Pane box={a} x={[-1, 31]} y={[0, 84]} title="Trend">
        <Candles bars={walk(upLegs, { seed: 5 })} />
      </Pane>
      <Pane box={b} x={[-1, 29]} y={[0, 84]} title="Range">
        <Zone y={[57, 63]} t="down" />
        <Zone y={[17, 23]} t="up" />
        <Candles bars={walk(rangeLegs, { seed: 5 })} />
      </Pane>
      <Pane box={c} x={[-1, 33]} y={[0, 84]} title="Regime change">
        <Candles
          bars={walk(
            [
              [0, 12],
              [6, 42],
              [9, 30],
              [15, 68],
              [19, 50],
              [23, 62],
              [28, 28],
              [32, 38]
            ],
            { seed: 5 }
          )}
        />
        <Level y={50} x={[19, 32]} t="down" />
        <Mark x={23} y={62} text="LH" t="down" />
      </Pane>
    </Fig>
  )
}

export function BosChoch(): React.JSX.Element {
  return (
    <Fig h={200} label="Breaks of structure in an uptrend, then a change of character">
      <Pane x={[-1, 45]} y={[0, 100]}>
        <Candles
          bars={walk(
            [
              [0, 12],
              [6, 38],
              [10, 24],
              [17, 62],
              [22, 46],
              [29, 86],
              [34, 60],
              [37, 70],
              [44, 26]
            ],
            { seed: 11 }
          )}
        />
        <Level y={38} x={[6, 14]} t="up" />
        <Mark x={14} y={38} text="BOS" t="up" pos="right" strong gap={2} />
        <Level y={62} x={[17, 26]} t="up" />
        <Mark x={26} y={62} text="BOS" t="up" pos="right" strong gap={2} />
        <Level y={46} x={[22, 42]} t="down" />
        <Mark x={32} y={46} text="CHoCH" t="down" pos="below" strong />
        <Mark x={29} y={86} text="Last HH" t="muted" />
        <Mark x={22} y={46} text="Last HL" t="muted" pos="below" />
        <Mark x={37} y={70} text="LH" t="down" />
      </Pane>
    </Fig>
  )
}

export function FalseBreak(): React.JSX.Element {
  return (
    <Fig h={170} label="Price leaves the range for two bars and closes back inside">
      <Pane x={[-1, 41]} y={[0, 90]}>
        <Zone y={[58, 63]} t="down" label="Range high" at="left" place="above" />
        <Zone y={[17, 22]} t="up" label="Range low" at="left" place="below" />
        <Candles
          bars={walk(
            [
              [0, 34],
              [5, 60],
              [11, 20],
              [17, 60],
              [23, 21],
              [29, 58],
              [31, 76],
              [33, 54],
              [40, 24]
            ],
            { seed: 9, noise: 0.35 }
          )}
        />
        <Mark x={31} y={76} text="Close back inside: failed" t="down" />
      </Pane>
    </Fig>
  )
}

const squeezeBars = walk(
  [
    [0, 50],
    [4, 72],
    [9, 32],
    [13, 64],
    [17, 40],
    [21, 57],
    [25, 45],
    [28, 53],
    [31, 48],
    [35, 74],
    [38, 68],
    [44, 98]
  ],
  { seed: 21, noise: 0.3 }
)

export function Compression(): React.JSX.Element {
  return (
    <Fig h={165} label="Swings get smaller and smaller, then price expands">
      <Pane x={[-1, 45]} y={[20, 104]}>
        <Zone x={[21, 32]} t="accent" label="Compression" at="middle" place="top" />
        <Candles bars={squeezeBars} />
        <Line
          pts={[
            [4, 74],
            [30, 53]
          ]}
          t="accent"
          dash
        />
        <Line
          pts={[
            [9, 30],
            [30, 47]
          ]}
          t="accent"
          dash
        />
        <Mark x={39} y={36} text="Expansion" t="up" pos="on" strong />
        <Arrow from={[39, 41]} to={[39, 62]} t="up" />
      </Pane>
    </Fig>
  )
}

// ---------- Liquidity ----------

export function LiquidityPools(): React.JSX.Element {
  return (
    <Fig h={190} label="Resting stops gather above equal highs and below equal lows">
      <Pane x={[-1, 37]} y={[0, 100]}>
        <Zone y={[76, 86]} t="down" label="Buy-side liquidity: stops of shorts, buy stops" />
        <Zone y={[14, 24]} t="up" label="Sell-side liquidity: stops of longs, sell stops" />
        <Candles
          bars={walk(
            [
              [0, 46],
              [6, 74],
              [12, 26],
              [18, 74],
              [25, 26],
              [31, 66],
              [36, 50]
            ],
            { seed: 13 }
          )}
        />
        <Mark x={12} y={74} text="Equal highs" t="muted" pos="on" />
        <Mark x={18.5} y={28} text="Equal lows" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

export function SweepReversal(): React.JSX.Element {
  return (
    <Fig h={180} label="A wick takes the stops under the lows, then price reverses">
      <Pane x={[-1, 37]} y={[0, 100]}>
        <Level y={30} x={[6, 27]} t="muted" label="Equal lows" at="left" place="below" />
        <Candles
          bars={[
            ...walk(
              [
                [0, 62],
                [6, 30],
                [11, 58],
                [17, 30],
                [21, 50],
                [24, 34]
              ],
              { seed: 17 }
            ),
            { x: 25, o: 33, h: 40, l: 12, c: 38, v: 1 },
            ...walk(
              [
                [26, 40],
                [30, 62],
                [32, 55],
                [36, 88]
              ],
              { seed: 4 }
            )
          ]}
        />
        <Mark x={25} y={12} text="Sweep: stops taken" t="down" pos="left" strong />
        <Mark x={29} y={36} text="Close back above" t="up" pos="right" />
        <Level y={58} x={[11, 31]} t="up" label="Structure breaks up" at="left" />
      </Pane>
    </Fig>
  )
}

export function BreakoutVsSweep(): React.JSX.Element {
  const [a, b] = columns(2, 175)
  const start: Pt[] = [
    [0, 40],
    [4, 60],
    [8, 34],
    [13, 60],
    [17, 44]
  ]
  return (
    <Fig h={175} label="A breakout closes beyond the level and holds it, a sweep closes back">
      <Pane box={a} x={[-1, 29]} y={[14, 100]} title="Breakout">
        <Level y={60} />
        <Candles bars={walk([...start, [20, 72], [23, 62], [28, 92]], { seed: 6, noise: 0.3 })} />
        <Mark x={20} y={72} text="Closes above" t="up" />
        <Mark x={22.5} y={58} text="Holds" t="up" pos="below" />
      </Pane>
      <Pane box={b} x={[-1, 29]} y={[14, 100]} title="Sweep">
        <Level y={60} />
        <Candles
          bars={[
            ...walk([...start, [18, 54]], { seed: 6, noise: 0.3 }),
            { x: 19, o: 54, h: 80, l: 50, c: 52, v: 1 },
            ...walk(
              [
                [20, 50],
                [23, 36],
                [25, 41],
                [28, 22]
              ],
              { seed: 8 }
            )
          ]}
        />
        <Mark x={19} y={80} text="Wick only" t="down" />
        <Mark x={21} y={66} text="Back inside" t="down" pos="right" />
      </Pane>
    </Fig>
  )
}

// ---------- Support and resistance ----------

export function ZoneVsLine(): React.JSX.Element {
  const [a, b] = columns(2, 160)
  const bars = walk(
    [
      [0, 80],
      [6, 33],
      [11, 66],
      [16, 27],
      [21, 60],
      [25, 30],
      [30, 72]
    ],
    { seed: 15 }
  )
  return (
    <Fig h={160} label="A single line misses the reactions that a zone holds">
      <Pane box={a} x={[-1, 31]} y={[8, 88]} title="One exact line" mark="bad">
        <Level y={33} t="down" />
        <Candles bars={bars} />
        <Mark x={16} y={27} text="Broken?" t="down" pos="below" />
      </Pane>
      <Pane box={b} x={[-1, 31]} y={[8, 88]} title="A zone" mark="good">
        <Zone y={[26, 35]} t="up" />
        <Candles bars={bars} />
        <Mark x={16} y={25} text="Three reactions" t="up" pos="below" />
      </Pane>
    </Fig>
  )
}

export function FlipZone(): React.JSX.Element {
  return (
    <Fig h={185} label="A broken support is retested from below and becomes resistance">
      <Pane x={[-1, 43]} y={[0, 100]}>
        <Zone y={[52, 58]} t="accent" />
        <Candles
          bars={walk(
            [
              [0, 86],
              [5, 56],
              [10, 82],
              [15, 55],
              [19, 74],
              [26, 34],
              [31, 55],
              [36, 26],
              [38, 34],
              [42, 12]
            ],
            { seed: 19 }
          )}
        />
        <Mark x={5} y={52} text="Support" t="up" pos="below" strong />
        <Mark x={15} y={52} text="Support" t="up" pos="below" strong />
        <Mark x={31} y={58} text="Retest: now resistance" t="down" strong />
        <Mark x={24} y={40} text="Break" t="muted" pos="left" gap={4} />
      </Pane>
    </Fig>
  )
}

export function DynamicSr(): React.JSX.Element {
  const bars = walk(
    [
      [-12, 4],
      [0, 14],
      [7, 40],
      [11, 31],
      [19, 62],
      [24, 51],
      [32, 84],
      [37, 72],
      [41, 86]
    ],
    { seed: 23 }
  )
  const ma = points(bars, sma(closes(bars), 9)).filter((p) => p[0] >= 0)
  return (
    <Fig h={170} label="A rising moving average catches the pullbacks of a trend">
      <Pane x={[-1, 43]} y={[0, 96]}>
        <Candles bars={bars.filter((b) => b.x >= 0)} />
        <Line pts={ma} t="accent" thick label="Moving average" labelPos="below" />
        <Mark x={11} y={27} text="Bounce" t="up" pos="below" />
        <Mark x={24} y={46} text="Bounce" t="up" pos="below" />
      </Pane>
    </Fig>
  )
}

export function MultipleZones(): React.JSX.Element {
  return (
    <Fig h={200} label="Several zones, the strongest is the one with the most reactions">
      <Pane x={[-1, 57]} y={[0, 104]}>
        <Zone y={[86, 92]} t="down" label="Major resistance" at="left" place="above" />
        <Zone y={[60, 64]} t="accent" />
        <Zone y={[36, 40]} t="accent" />
        <Zone y={[10, 16]} t="up" label="Major support" at="left" place="below" />
        <Candles
          bars={walk(
            [
              [0, 50],
              [5, 88],
              [10, 62],
              [14, 88],
              [21, 38],
              [25, 62],
              [31, 14],
              [35, 38],
              [38, 14],
              [45, 62],
              [48, 40],
              [54, 82]
            ],
            { seed: 29, noise: 0.35 }
          )}
        />
        <Mark x={56} y={66.5} text="Minor zone" t="accent" pos="left" gap={-6} />
        <Mark x={56} y={33} text="Minor zone" t="accent" pos="left" gap={-6} />
      </Pane>
    </Fig>
  )
}

// ---------- Volatility ----------

export function VolatilityGauges(): React.JSX.Element {
  // calm, then a wide move: the two gauges are computed from these very bars
  const bars = walk(
    [
      [-20, 40],
      [-15, 66],
      [-10, 36],
      [-5, 62],
      [0, 42],
      [4, 58],
      [8, 45],
      [12, 54],
      [16, 48],
      [20, 52],
      [24, 49],
      [27, 51],
      [31, 72],
      [33, 64],
      [39, 98],
      [42, 86],
      [45, 94]
    ],
    { seed: 31, noise: 0.4 }
  )
  const c = closes(bars)
  const mid = sma(c, 10)
  const dev = stdev(c, 10)
  const width = mid.map((m, i) => {
    const d = dev[i]
    return m === null || d === null ? null : (4 * d) / m
  })
  const seen = (p: Pt): boolean => p[0] >= 0
  const atrPts = points(bars, atr(asCandles(bars), 7)).filter(seen)
  const widthPts = points(bars, width).filter(seen)
  const span = (pts: Pt[]): [number, number] => {
    const ys = pts.map((p) => p[1])
    const lo = Math.min(...ys)
    const hi = Math.max(...ys)
    return [lo - (hi - lo) * 0.1, hi + (hi - lo) * 0.45]
  }
  return (
    <Fig h={250} label="ATR and Bollinger Band width fall during the compression and rise after">
      <Pane box={[4, 4, 356, 130]} x={[-1, 46]} y={[34, 104]}>
        <Zone x={[12, 28]} t="accent" label="Contraction" at="middle" place="top" />
        <Zone x={[28, 41]} t="warn" label="Expansion" at="middle" place="top" />
        <Candles bars={bars.filter((b) => b.x >= 0)} />
      </Pane>
      <Pane box={[4, 134, 356, 190]} x={[-1, 46]} y={span(atrPts)}>
        <Line pts={atrPts} t="violet" thick />
        <Text x={10} y={147} text="ATR: average size of a bar" t="violet" anchor="start" />
      </Pane>
      <Pane box={[4, 194, 356, 246]} x={[-1, 46]} y={span(widthPts)}>
        <Line pts={widthPts} t="accent" thick />
        <Text x={10} y={207} text="BB width: spread of the closes" t="accent" anchor="start" />
      </Pane>
    </Fig>
  )
}

// ---------- Timeframes and sessions ----------

export function SameStructure(): React.JSX.Element {
  const [a, b, c] = columns(3, 160)
  return (
    <Fig h={160} label="A pullback on the daily chart is a full downtrend on the 15 minute chart">
      <Pane box={a} x={[-1, 27]} y={[0, 90]} title="Daily: uptrend">
        <Zone x={[18, 23]} y={[48, 78]} t="accent" />
        <Candles
          bars={walk(
            [
              [0, 10],
              [6, 40],
              [10, 26],
              [18, 76],
              [23, 50],
              [26, 60]
            ],
            { seed: 2 }
          )}
        />
      </Pane>
      <Pane box={b} x={[-1, 27]} y={[0, 90]} title="4h: pullback">
        <Zone x={[8, 18]} y={[30, 66]} t="accent" />
        <Candles
          bars={walk(
            [
              [0, 62],
              [4, 80],
              [8, 62],
              [11, 66],
              [18, 32],
              [22, 24],
              [26, 42]
            ],
            { seed: 12 }
          )}
        />
      </Pane>
      <Pane box={c} x={[-1, 27]} y={[0, 90]} title="15m: downtrend">
        <Candles
          bars={walk(
            [
              [0, 80],
              [5, 56],
              [8, 66],
              [14, 36],
              [17, 46],
              [23, 12],
              [26, 20]
            ],
            { seed: 22 }
          )}
        />
        <Mark x={8} y={66} text="LH" t="down" />
        <Mark x={17} y={46} text="LH" t="down" />
      </Pane>
    </Fig>
  )
}

export function TopDown(): React.JSX.Element {
  const rows: [string, string, Tone][] = [
    ['Weekly / Daily', 'Context: trend and major zones', 'violet'],
    ['4h / 1h', 'Setup: price reaches a zone', 'accent'],
    ['15m / 5m', 'Timing: trigger and stop', 'up']
  ]
  return (
    <Fig h={170} label="Top-down analysis: context, then setup, then timing">
      {rows.map(([title, text, t], i) => (
        <g key={title}>
          <Card
            box={[40 + i * 25, 6 + i * 57, 320 - i * 25, 44 + i * 57]}
            title={title}
            text={text}
            t={t}
          />
          {i < 2 && <Arrow pixels from={[180, 46 + i * 57]} to={[180, 60 + i * 57]} t="muted" />}
        </g>
      ))}
    </Fig>
  )
}

export function Sessions(): React.JSX.Element {
  // winter hours, UTC; the bar over the day = 0 to 24
  const rows: [string, number, number, Tone][] = [
    ['Asia (Tokyo)', 0, 9, 'violet'],
    ['London', 8, 17, 'accent'],
    ['New York', 13, 22, 'warn']
  ]
  return (
    <Fig h={150} label="Trading sessions over the day in UTC, London and New York overlap">
      <Pane box={[4, 4, 356, 146]} x={[0, 24]} y={[0, 100]}>
        <Zone x={[13, 17]} t="up" label="Overlap" at="middle" place="top" />
        {rows.map(([name, from, to, t], i) => (
          <Zone
            key={name}
            x={[from, to]}
            y={[66 - i * 20, 80 - i * 20]}
            t={t}
            label={name}
            at="middle"
          />
        ))}
        {[0, 4, 8, 12, 16, 20, 24].map((h) => (
          <Mark key={h} x={h} y={6} text={`${String(h).padStart(2, '0')}h`} t="muted" pos="on" />
        ))}
      </Pane>
    </Fig>
  )
}

export function OpeningRange(): React.JSX.Element {
  return (
    <Fig h={170} label="The first bars of a session set a range, price then leaves it">
      <Pane x={[-1, 41]} y={[0, 100]}>
        <Zone x={[8, 14]} y={[34, 56]} t="accent" label="Opening range" at="left" place="below" />
        <VLine x={7.5} />
        <Mark x={7.5} y={93} text="Session opens" t="muted" pos="right" />
        <Level y={56} x={[14, 40]} t="up" label="Range high" at="right" place="below" />
        <Level y={34} x={[14, 40]} t="down" label="Range low" at="right" place="below" />
        <Candles
          bars={walk(
            [
              [0, 46],
              [3, 42],
              [7, 45],
              [9, 56],
              [12, 34],
              [15, 52],
              [18, 46],
              [22, 68],
              [25, 58],
              [32, 88],
              [35, 78],
              [40, 90]
            ],
            { seed: 37 }
          )}
        />
        <Mark x={24} y={56} text="Retest" t="up" pos="below" />
      </Pane>
    </Fig>
  )
}

// ---------- Wyckoff ----------

export function EffortResult(): React.JSX.Element {
  const [a, b] = columns(2, 170)
  const bars = (big: boolean): ReturnType<typeof walk> =>
    walk(
      big
        ? [
            [0, 40],
            [4, 50],
            [6, 46],
            [12, 90]
          ]
        : [
            [0, 40],
            [4, 62],
            [6, 60],
            [12, 66]
          ],
      {
        seed: 5,
        noise: 0.3,
        volume: [
          [0, 0.3],
          [6, 0.3],
          [8, 0.9],
          [12, 0.95]
        ]
      }
    )
  return (
    <Fig h={170} label="High volume with a large move, and high volume with no progress">
      <Pane box={a} x={[-1, 13]} y={[-10, 100]} title="In harmony">
        <Candles bars={bars(true)} />
        <Volume bars={bars(true)} share={0.32} highlight={[8, 9, 10, 11, 12]} />
        <Mark x={4} y={86} text="Effort = result" t="up" pos="on" />
      </Pane>
      <Pane box={b} x={[-1, 13]} y={[-10, 100]} title="Divergence">
        <Candles bars={bars(false)} />
        <Volume bars={bars(false)} share={0.32} highlight={[8, 9, 10, 11, 12]} />
        <Mark x={6} y={86} text="Effort, no result" t="warn" pos="on" />
      </Pane>
    </Fig>
  )
}

export function MarketCycle(): React.JSX.Element {
  return (
    <Fig h={190} label="The market cycle: accumulation, markup, distribution, markdown">
      <Pane x={[-1, 91]} y={[0, 104]}>
        <Zone x={[10, 30]} t="up" label="Accumulation" at="middle" place="top" />
        <Zone x={[48, 68]} t="down" label="Distribution" at="middle" place="top" />
        <Candles
          bars={walk(
            [
              [0, 52],
              [11, 14],
              [15, 30],
              [19, 14],
              [23, 28],
              [26, 10],
              [31, 32],
              [36, 50],
              [39, 43],
              [50, 82],
              [54, 66],
              [58, 82],
              [62, 67],
              [65, 87],
              [69, 64],
              [75, 44],
              [78, 52],
              [90, 16]
            ],
            { seed: 41, noise: 0.35 }
          )}
        />
        <Mark x={38} y={26} text="Markup" t="up" strong pos="on" />
        <Mark x={81} y={62} text="Markdown" t="down" strong pos="on" />
      </Pane>
    </Fig>
  )
}

const PHASES: [string, number, number][] = [
  ['A', 6, 22],
  ['B', 22, 40],
  ['C', 40, 48],
  ['D', 48, 62],
  ['E', 62, 74]
]

function PhaseMarks({ y }: { y?: number }): React.JSX.Element {
  return (
    <>
      {PHASES.map(([name, from, to]) => (
        <g key={name}>
          <VLine x={from} />
          {y !== undefined && (
            <Mark x={(from + to) / 2} y={y} text={name} t="violet" strong pos="on" />
          )}
        </g>
      ))}
    </>
  )
}

// key point of the schematic: bar, price, name, label side, tone
type Event = [number, number, string, 'above' | 'below', Tone]

const accumulation: Event[] = [
  [7, 44, 'PS', 'below', 'muted'],
  [12, 20, 'SC', 'below', 'down'],
  [17, 60, 'AR', 'above', 'up'],
  [22, 26, 'ST', 'below', 'muted'],
  [44, 10, 'Spring', 'below', 'warn'],
  [48, 28, 'Test', 'below', 'muted'],
  [54, 68, 'SOS', 'above', 'up'],
  [59, 58, 'LPS', 'below', 'up']
]
const accumulationLegs: Pt[] = [
  [0, 88],
  [7, 44],
  [9, 52],
  [12, 20],
  [17, 60],
  [22, 26],
  [28, 54],
  [33, 28],
  [38, 50],
  [44, 10],
  [46, 34],
  [48, 28],
  [54, 68],
  [59, 58],
  [67, 88],
  [70, 82],
  [74, 98]
]

function Schematic({
  legs,
  events,
  range,
  volume,
  label
}: {
  legs: readonly Pt[]
  events: readonly Event[]
  range: readonly [number, number]
  volume: readonly Pt[]
  label: string
}): React.JSX.Element {
  const bars = walk(legs, { seed: 43, noise: 0.3, volume })
  return (
    <Fig h={290} label={label}>
      <Pane box={[4, 4, 356, 226]} x={[-1, 75]} y={[-6, 116]}>
        <PhaseMarks y={111} />
        <Level y={range[1]} x={[12, 62]} />
        <Level y={range[0]} x={[12, 62]} />
        <Candles bars={bars} />
        {events.map(([x, y, name, pos, t]) => (
          <Mark key={name} x={x} y={y} text={name} t={t} pos={pos} strong />
        ))}
      </Pane>
      <Pane box={[4, 230, 356, 286]} x={[-1, 75]} y={[0, 1]}>
        <PhaseMarks />
        <Volume bars={bars} share={0.9} highlight={events.map((e) => e[0])} />
        <Text x={10} y={242} text="Volume" t="muted" anchor="start" />
      </Pane>
    </Fig>
  )
}

export function WyckoffAccumulation(): React.JSX.Element {
  return (
    <Schematic
      label="Accumulation schematic with its phases A to E, key events and volume"
      legs={accumulationLegs}
      events={accumulation}
      range={[20, 60]}
      volume={[
        [0, 0.35],
        [7, 0.65],
        [12, 1],
        [17, 0.5],
        [22, 0.45],
        [38, 0.25],
        [44, 0.6],
        [48, 0.2],
        [54, 0.9],
        [59, 0.25],
        [67, 0.75],
        [74, 0.55]
      ]}
    />
  )
}

const distribution: Event[] = [
  [7, 62, 'PSY', 'above', 'muted'],
  [12, 86, 'BC', 'above', 'up'],
  [17, 46, 'AR', 'below', 'down'],
  [22, 80, 'ST', 'above', 'muted'],
  [33, 38, 'SOW', 'below', 'down'],
  [44, 96, 'UTAD', 'above', 'warn'],
  [54, 36, 'SOW 2', 'below', 'down'],
  [59, 50, 'LPSY', 'above', 'down']
]

export function WyckoffDistribution(): React.JSX.Element {
  return (
    <Schematic
      label="Distribution schematic with its phases A to E, key events and volume"
      legs={[
        [0, 18],
        [7, 62],
        [9, 54],
        [12, 86],
        [17, 46],
        [22, 80],
        [27, 54],
        [30, 68],
        [33, 38],
        [38, 66],
        [40, 60],
        [44, 96],
        [54, 36],
        [59, 50],
        [67, 18],
        [70, 24],
        [74, 6]
      ]}
      events={distribution}
      range={[46, 86]}
      volume={[
        [0, 0.35],
        [7, 0.6],
        [12, 1],
        [17, 0.6],
        [22, 0.45],
        [33, 0.7],
        [40, 0.3],
        [44, 0.65],
        [54, 0.9],
        [59, 0.25],
        [67, 0.8],
        [74, 0.6]
      ]}
    />
  )
}

export function SpringSos(): React.JSX.Element {
  const bars = walk(
    [
      [0, 52],
      [4, 30],
      [8, 50],
      [12, 31],
      [15, 42],
      [18, 12],
      [21, 38],
      [24, 26],
      [31, 78],
      [35, 64],
      [40, 92]
    ],
    {
      seed: 47,
      noise: 0.3,
      volume: [
        [0, 0.4],
        [15, 0.3],
        [18, 0.65],
        [21, 0.45],
        [24, 0.15],
        [29, 0.95],
        [31, 0.9],
        [35, 0.25],
        [40, 0.6]
      ]
    }
  )
  return (
    <Fig h={210} label="A spring under support, a quiet test, then a sign of strength on volume">
      <Pane x={[-1, 42]} y={[-26, 102]}>
        <Zone y={[28, 32]} t="up" label="Support" at="right" place="below" />
        <Level y={52} label="Range high" at="left" />
        <Candles bars={bars} />
        <Volume bars={bars} share={0.2} highlight={[18, 24, 28, 29, 30, 31]} />
        <Mark x={18} y={12} text="Spring" t="warn" pos="left" strong gap={4} />
        <Mark x={24} y={24} text="Test: low volume" t="muted" pos="below" />
        <Mark x={30} y={80} text="SOS: high volume" t="up" pos="left" strong />
        <Mark x={35} y={62} text="LPS" t="up" pos="below" strong />
      </Pane>
    </Fig>
  )
}

export function UtadSow(): React.JSX.Element {
  const bars = walk(
    [
      [0, 48],
      [4, 70],
      [8, 50],
      [12, 69],
      [15, 58],
      [18, 90],
      [21, 60],
      [24, 70],
      [31, 24],
      [35, 40],
      [40, 8]
    ],
    {
      seed: 47,
      noise: 0.3,
      volume: [
        [0, 0.4],
        [15, 0.3],
        [18, 0.7],
        [21, 0.55],
        [24, 0.2],
        [29, 0.95],
        [31, 0.9],
        [35, 0.25],
        [40, 0.7]
      ]
    }
  )
  return (
    <Fig h={210} label="An upthrust above resistance, then a sign of weakness on volume">
      <Pane x={[-1, 42]} y={[-26, 102]}>
        <Zone y={[68, 72]} t="down" label="Resistance" at="right" place="above" />
        <Level y={48} label="Range low" at="left" place="below" />
        <Candles bars={bars} />
        <Volume bars={bars} share={0.18} highlight={[18, 28, 29, 30, 31]} />
        <Mark x={18} y={90} text="UTAD" t="warn" pos="left" strong gap={4} />
        <Mark x={30} y={22} text="SOW: high volume" t="down" pos="left" strong />
        <Mark x={35} y={40} text="LPSY" t="down" strong />
      </Pane>
    </Fig>
  )
}

export function VolumeReading(): React.JSX.Element {
  const [a, b, c] = columns(3, 175)
  const base = { noise: 0.3, seed: 3 }
  const absorption = walk(
    [
      [0, 80],
      [4, 40],
      [6, 48],
      [8, 39],
      [10, 47],
      [12, 40]
    ],
    {
      ...base,
      volume: [
        [0, 0.4],
        [4, 0.9],
        [12, 1]
      ]
    }
  )
  const weakness = walk(
    [
      [0, 30],
      [3, 54],
      [5, 46],
      [8, 66],
      [9, 62],
      [12, 74]
    ],
    {
      ...base,
      volume: [
        [0, 0.95],
        [6, 0.5],
        [12, 0.15]
      ]
    }
  )
  const strength = walk(
    [
      [0, 32],
      [2, 40],
      [4, 34],
      [6, 42],
      [12, 86]
    ],
    {
      ...base,
      volume: [
        [0, 0.3],
        [6, 0.35],
        [8, 0.8],
        [12, 1]
      ]
    }
  )
  return (
    <Fig h={175} label="Reading volume: absorption, weakness and strength">
      {(
        [
          [a, 'Absorption', absorption, 'High volume,\nno new low', 'accent'],
          [b, 'Weakness', weakness, 'New highs,\nfading volume', 'down'],
          [c, 'Strength', strength, 'Rally on\nrising volume', 'up']
        ] as const
      ).map(([box, title, bars, note, t]) => (
        <Pane key={title} box={box} x={[-1, 13]} y={[-12, 118]} title={title}>
          <Candles bars={bars} />
          <Volume bars={bars} share={0.3} highlight={bars.map((x) => x.x)} />
          <Text x={(box[0] + box[2]) / 2} y={box[1] + 13} text={note} t={t} />
        </Pane>
      ))}
    </Fig>
  )
}

export function SupplyDemand(): React.JSX.Element {
  return (
    <Fig h={150} label="Demand above supply lifts price, supply above demand lowers it">
      <Pane x={[0, 100]} y={[0, 100]}>
        <Shape
          t="up"
          pts={[
            ...sample((x) => 30 + 26 * Math.sin(x / 16), 0, 50),
            ...sample((x) => 30 - 14 * Math.sin(x / 16), 0, 50).reverse()
          ]}
        />
        <Line pts={sample((x) => 30 + 26 * Math.sin(x / 16), 0, 100)} t="up" thick />
        <Line pts={sample((x) => 30 - 14 * Math.sin(x / 16), 0, 100)} t="down" thick />
        <Line pts={sample((x) => 72 - 18 * Math.cos(x / 16), 0, 100)} t="text" thick />
        <Mark x={25} y={34} text="Demand > supply" t="up" pos="on" />
        <Mark x={76} y={25} text="Supply > demand" t="down" pos="on" />
        <Mark x={50} y={92} text="Price" t="text" strong />
      </Pane>
    </Fig>
  )
}
