import {
  HARMONIC_TABLE,
  harmonicSpec,
  type HarmonicId,
  type Ratio
} from '../../../../shared/autodraw/harmonics'
import {
  Arrow,
  Candles,
  Fig,
  Level,
  Line,
  Mark,
  Pane,
  Shape,
  Trade,
  Volume,
  Zone
} from '../kit/Svg'
import { columns, type Box } from '../kit/layout'
import { candles, walk, type Bar, type Pt } from '../kit/series'

// ---------- Candles ----------

export function CandleAnatomy(): React.JSX.Element {
  return (
    <Fig
      h={190}
      label="A rising and a falling candle with their open, high, low, close, body and wicks"
    >
      <Pane x={[0, 10]} y={[0, 100]}>
        <Candles
          width={34}
          bars={[
            { x: 2.6, o: 32, h: 92, l: 10, c: 70, v: 1 },
            { x: 7.4, o: 70, h: 92, l: 10, c: 32, v: 1 }
          ]}
        />
        {(
          [
            [92, 'High'],
            [10, 'Low']
          ] as const
        ).map(([y, name]) => (
          <g key={name}>
            <Mark x={2.6} y={y} text={name} pos="right" />
            <Mark x={7.4} y={y} text={name} pos="left" />
          </g>
        ))}
        <Mark x={2} y={70} text="Close" pos="left" />
        <Mark x={2} y={32} text="Open" pos="left" />
        <Mark x={8} y={70} text="Open" pos="right" />
        <Mark x={8} y={32} text="Close" pos="right" />
        <Mark x={5} y={50} text="Body" t="muted" pos="on" />
        <Mark x={5} y={81} text="Upper wick" t="muted" pos="on" />
        <Mark x={5} y={21} text="Lower wick" t="muted" pos="on" />
        <Arrow from={[4.5, 51]} to={[3.3, 51]} t="muted" />
        <Arrow from={[5.5, 51]} to={[6.7, 51]} t="muted" />
        <Arrow from={[4.1, 82]} to={[2.8, 82]} t="muted" />
        <Arrow from={[5.9, 82]} to={[7.2, 82]} t="muted" />
        <Arrow from={[4.1, 22]} to={[2.8, 22]} t="muted" />
        <Arrow from={[5.9, 22]} to={[7.2, 22]} t="muted" />
      </Pane>
    </Fig>
  )
}

const fall = candles([
  [84, 87, 72, 74],
  [74, 77, 62, 64],
  [64, 66, 50, 52]
])
const rise = candles([
  [16, 28, 13, 26],
  [26, 38, 23, 36],
  [36, 50, 34, 48]
])

function Example({
  box,
  title,
  bars,
  note,
  up
}: {
  box: Box
  title: string
  bars: readonly Bar[]
  note: string
  up?: boolean // the note goes under the candles
}): React.JSX.Element {
  return (
    <Pane box={box} x={[-0.8, 5.8]} y={[0, 100]} title={title}>
      <Candles bars={bars} />
      <Mark x={2.5} y={up ? 6 : 93} text={note} t="muted" pos="on" />
    </Pane>
  )
}

export function RejectionCandles(): React.JSX.Element {
  const [a, b, c] = columns(3, 170)
  return (
    <Fig h={170} label="A hammer after a fall, a shooting star after a rise, and a doji">
      <Example
        box={a}
        title="Hammer"
        note="After a fall"
        bars={[
          ...fall,
          ...candles(
            [
              [50, 55, 22, 54],
              [54, 68, 52, 66]
            ],
            3
          )
        ]}
      />
      <Example
        box={b}
        title="Shooting star"
        note="After a rise"
        up
        bars={[
          ...rise,
          ...candles(
            [
              [50, 78, 45, 46],
              [46, 48, 32, 34]
            ],
            3
          )
        ]}
      />
      <Example
        box={c}
        title="Doji"
        note="Indecision"
        up
        bars={[
          ...rise,
          ...candles(
            [
              [50, 64, 36, 50.4],
              [50, 53, 38, 40]
            ],
            3
          )
        ]}
      />
    </Fig>
  )
}

// ---------- Breakouts ----------

const base: Pt[] = [
  [0, 34],
  [4, 58],
  [8, 30],
  [12, 58],
  [16, 40]
]

export function BreakoutQuality(): React.JSX.Element {
  const [a, b] = columns(2, 200)
  const good = walk([...base, [20, 74], [22, 66], [27, 96]], {
    seed: 6,
    noise: 0.3,
    volume: [
      [0, 0.45],
      [16, 0.25],
      [19, 0.95],
      [22, 0.35],
      [27, 0.8]
    ]
  })
  const bad = [
    ...walk([...base, [18, 54]], {
      seed: 6,
      noise: 0.3,
      volume: [
        [0, 0.45],
        [18, 0.3]
      ]
    }),
    { x: 19, o: 54, h: 74, l: 52, c: 63, v: 0.4 },
    { x: 20, o: 63, h: 66, l: 50, c: 52, v: 0.5 },
    ...walk(
      [
        [21, 50],
        [24, 34],
        [27, 26]
      ],
      { seed: 3, volume: [[21, 0.6] as Pt, [27, 0.5] as Pt] }
    )
  ]
  return (
    <Fig h={200} label="A breakout with volume and follow-through, a false breakout without">
      <Pane box={a} x={[-1, 28]} y={[-14, 108]} title="Breakout" mark="good">
        <Zone y={[56, 60]} t="accent" />
        <Candles bars={good} />
        <Volume bars={good} share={0.24} highlight={[17, 18, 19, 20]} />
        <Mark x={10} y={88} text="Strong close" t="up" pos="on" />
        <Mark x={10} y={76} text="Volume rises" t="up" pos="on" />
      </Pane>
      <Pane box={b} x={[-1, 28]} y={[-14, 108]} title="False breakout" mark="bad">
        <Zone y={[56, 60]} t="accent" />
        <Candles bars={bad} />
        <Volume bars={bad} share={0.24} highlight={[19, 20]} />
        <Mark x={19} y={76} text="Long wick, weak volume" t="down" />
        <Mark x={23.5} y={47} text="Back in" t="down" pos="on" />
      </Pane>
    </Fig>
  )
}

export function BreakoutEntries(): React.JSX.Element {
  return (
    <Fig h={190} label="Two ways to enter a breakout: on the close, or on the retest">
      <Pane x={[-1, 43]} y={[8, 104]}>
        <Zone y={[52, 57]} t="accent" label="Broken resistance" at="right" place="below" />
        <Candles
          bars={walk(
            [
              [0, 26],
              [5, 54],
              [10, 30],
              [15, 55],
              [18, 44],
              [22, 74],
              [27, 57],
              [34, 88],
              [37, 80],
              [42, 98]
            ],
            { seed: 14, noise: 0.35 }
          )}
        />
        <Mark x={20.6} y={66} text="1. Close above" t="accent" pos="left" strong gap={4} />
        <Mark x={27} y={44} text="2. Retest" t="up" pos="on" strong />
        <Arrow from={[27, 47]} to={[27, 55]} t="up" />
      </Pane>
    </Fig>
  )
}

// ---------- Continuation ----------

export function BullFlag(): React.JSX.Element {
  const bars = walk(
    [
      [0, 14],
      [3, 20],
      [11, 66],
      [14, 57],
      [16, 63],
      [19, 52],
      [21, 58],
      [24, 47],
      [27, 62],
      [30, 58],
      [39, 104]
    ],
    { seed: 33, noise: 0.3 }
  )
  return (
    <Fig
      h={225}
      label="A bull flag with its entry on the break and its invalidation under the flag"
    >
      <Pane x={[-1, 45]} y={[6, 118]}>
        <Trade x={[26, 41]} entry={61} stop={44} targets={[107]} names={{ stop: 'Invalidation' }} />
        <Candles bars={bars} />
        <Line
          t="accent"
          pts={[
            [11, 67.5],
            [27, 57.5]
          ]}
        />
        <Line
          t="accent"
          pts={[
            [13, 55],
            [26, 45]
          ]}
        />
        <Mark x={6} y={46} text="Pole" t="muted" pos="left" gap={3} />
        <Mark x={17} y={42} text="Flag" t="accent" pos="on" />
        <Mark x={13} y={84} text="The pole copied from the break" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

function Bounded({
  box,
  title,
  legs,
  top,
  bottom,
  seed = 5
}: {
  box: Box
  title: string
  legs: readonly Pt[]
  top: readonly [Pt, Pt]
  bottom: readonly [Pt, Pt]
  seed?: number
}): React.JSX.Element {
  return (
    <Pane box={box} x={[-1, 31]} y={[0, 100]} title={title}>
      <Shape pts={[top[0], top[1], bottom[1], bottom[0]]} t="accent" />
      <Line pts={top} t="accent" />
      <Line pts={bottom} t="accent" />
      <Candles bars={walk(legs, { seed, noise: 0.3 })} />
    </Pane>
  )
}

export function Triangles(): React.JSX.Element {
  const [a, b, c] = columns(3, 150)
  return (
    <Fig h={150} label="Ascending, descending and symmetrical triangles">
      <Bounded
        box={a}
        title="Ascending"
        legs={[
          [0, 20],
          [4, 64],
          [9, 28],
          [13, 64],
          [17, 41],
          [20, 64],
          [23, 52],
          [30, 94]
        ]}
        top={[
          [3, 65.5],
          [25, 65.5]
        ]}
        bottom={[
          [3, 9],
          [25, 57]
        ]}
      />
      <Bounded
        box={b}
        title="Descending"
        legs={[
          [0, 80],
          [4, 36],
          [9, 72],
          [13, 36],
          [17, 59],
          [20, 36],
          [23, 48],
          [30, 6]
        ]}
        top={[
          [3, 91],
          [25, 43]
        ]}
        bottom={[
          [3, 34.5],
          [25, 34.5]
        ]}
      />
      <Bounded
        box={c}
        title="Symmetrical"
        legs={[
          [0, 40],
          [4, 78],
          [9, 26],
          [13, 65],
          [17, 38],
          [20, 57],
          [22, 47],
          [30, 90]
        ]}
        top={[
          [3, 81],
          [24, 53]
        ]}
        bottom={[
          [3, 15],
          [24, 50]
        ]}
      />
    </Fig>
  )
}

export function Wedges(): React.JSX.Element {
  const [a, b] = columns(2, 155)
  const rising: Pt[] = [
    [0, 14],
    [4, 48],
    [8, 34],
    [13, 65],
    [17, 55],
    [21, 77],
    [24, 72],
    [30, 34]
  ]
  return (
    <Fig h={155} label="A rising wedge that breaks down, a falling wedge that breaks up">
      <Bounded
        box={a}
        title="Rising wedge"
        legs={rising}
        top={[
          [3, 47],
          [25, 86]
        ]}
        bottom={[
          [3, 21],
          [25, 74]
        ]}
      />
      <Bounded
        box={b}
        title="Falling wedge"
        legs={rising.map(([x, y]) => [x, 100 - y] as Pt)}
        top={[
          [3, 79],
          [25, 26]
        ]}
        bottom={[
          [3, 53],
          [25, 14]
        ]}
      />
    </Fig>
  )
}

// The curve of a scallop: a broken line smooth enough to look round
function Scallop({
  box,
  title,
  before,
  curve,
  after,
  t,
  confirm
}: {
  box: Box
  title: string
  before: readonly Pt[]
  curve: readonly Pt[]
  after: readonly Pt[]
  t: 'up' | 'down'
  confirm: number
}): React.JSX.Element {
  const up = t === 'up'
  return (
    <Pane box={box} x={[-1, 37]} y={[0, 104]} title={title}>
      <Candles bars={walk([...before, ...curve, ...after], { seed: 35, noise: 0.25 })} dim />
      <Line pts={curve} t="accent" thick />
      <Level
        y={confirm}
        x={[curve[0][0], 36]}
        t={t}
        label={up ? 'Close above' : 'Close below'}
        at="left"
        place={up ? 'above' : 'below'}
      />
    </Pane>
  )
}

export function Scallops(): React.JSX.Element {
  const [a, b] = columns(2, 185)
  return (
    <Fig h={185} label="An ascending and a descending scallop: rounded lows, uneven edges">
      <Scallop
        box={a}
        title="Ascending"
        t="up"
        confirm={66}
        before={[[0, 14]]}
        curve={[
          [8, 50],
          [10, 42],
          [13, 36],
          [16, 34],
          [19, 37],
          [22, 45],
          [25, 56],
          [27, 66]
        ]}
        after={[
          [30, 58],
          [36, 94]
        ]}
      />
      <Scallop
        box={b}
        title="Descending"
        t="down"
        confirm={34}
        before={[[0, 70]]}
        curve={[
          [4, 92],
          [7, 70],
          [10, 53],
          [13, 41],
          [16, 35],
          [18, 34],
          [21, 38],
          [24, 45],
          [26, 53]
        ]}
        after={[
          [31, 28],
          [36, 8]
        ]}
      />
    </Fig>
  )
}

export function ScallopsInverted(): React.JSX.Element {
  const [a, b] = columns(2, 185)
  return (
    <Fig h={185} label="An ascending and a descending inverted scallop: rounded tops, uneven sides">
      <Scallop
        box={a}
        title="Inverted, ascending"
        t="up"
        confirm={68}
        before={[[0, 28]]}
        curve={[
          [4, 14],
          [7, 38],
          [10, 55],
          [13, 65],
          [16, 68],
          [19, 64],
          [22, 55],
          [25, 42]
        ]}
        after={[
          [31, 72],
          [36, 94]
        ]}
      />
      <Scallop
        box={b}
        title="Inverted, descending"
        t="down"
        confirm={28}
        before={[[0, 78]]}
        curve={[
          [5, 50],
          [7, 60],
          [10, 67],
          [12, 68],
          [15, 64],
          [18, 55],
          [21, 42],
          [24, 28]
        ]}
        after={[
          [27, 38],
          [36, 6]
        ]}
      />
    </Fig>
  )
}

// ---------- Reversal ----------

export function DoubleTop(): React.JSX.Element {
  return (
    <Fig h={215} label="A double top, its neckline and the projection of its height">
      <Pane x={[-1, 45]} y={[2, 106]}>
        <Zone y={[84, 89]} x={[8, 27]} t="down" />
        <Candles
          bars={walk(
            [
              [0, 22],
              [5, 56],
              [7, 48],
              [12, 88],
              [18, 54],
              [24, 87],
              [31, 44],
              [34, 54],
              [42, 20]
            ],
            { seed: 27, noise: 0.35 }
          )}
        />
        <Level y={54} x={[4, 44]} t="accent" solid label="Neckline" at="right" />
        <Mark x={12} y={89} text="Top 1" t="down" strong />
        <Mark x={24} y={89} text="Top 2" t="down" strong />
        <Arrow from={[18, 88]} to={[18, 55]} t="muted" />
        <Mark x={18} y={74} text="Height" t="muted" pos="right" />
        <Arrow from={[38.5, 54]} to={[38.5, 21]} t="muted" />
        <Level y={20} x={[30, 44]} t="up" />
        <Mark x={37} y={13} text="Projection" t="up" pos="on" />
        <Mark x={30} y={30} text="Retest" t="muted" pos="on" />
        <Arrow from={[31.5, 34]} to={[33.6, 51]} t="muted" />
      </Pane>
    </Fig>
  )
}

export function DoubleBottom(): React.JSX.Element {
  return (
    <Fig h={165} label="A double bottom: two lows at the same level, then a break of the neckline">
      <Pane x={[-1, 45]} y={[4, 100]}>
        <Zone y={[17, 22]} x={[8, 27]} t="up" />
        <Candles
          bars={walk(
            [
              [0, 84],
              [5, 48],
              [7, 56],
              [12, 18],
              [18, 52],
              [24, 19],
              [31, 62],
              [34, 52],
              [43, 90]
            ],
            { seed: 27, noise: 0.35 }
          )}
        />
        <Level y={52} x={[4, 44]} t="accent" solid label="Neckline" at="right" place="below" />
        <Mark x={12} y={17} text="Bottom 1" t="up" strong pos="below" />
        <Mark x={24} y={17} text="Bottom 2" t="up" strong pos="below" />
      </Pane>
    </Fig>
  )
}

export function HeadShoulders(): React.JSX.Element {
  return (
    <Fig h={215} label="Head and shoulders with its neckline and target">
      <Pane x={[-1, 49]} y={[2, 108]}>
        <Candles
          bars={walk(
            [
              [0, 20],
              [6, 70],
              [11, 48],
              [18, 94],
              [25, 50],
              [31, 71],
              [38, 38],
              [41, 49],
              [48, 6]
            ],
            { seed: 39, noise: 0.35 }
          )}
        />
        <Line
          t="accent"
          pts={[
            [5, 46.3],
            [47, 53]
          ]}
        />
        <Mark x={47} y={57} text="Neckline" t="accent" pos="left" gap={-6} />
        <Mark x={6} y={71} text="Left shoulder" t="muted" />
        <Mark x={18} y={95} text="Head" t="down" strong />
        <Mark x={31} y={72} text="Right shoulder" t="muted" />
        <Arrow from={[18, 92]} to={[18, 49.5]} t="muted" />
        <Mark x={35} y={27} text="Break" t="down" pos="on" strong />
        <Arrow from={[35.2, 31]} to={[36.2, 43]} t="down" />
      </Pane>
    </Fig>
  )
}

// ---------- Harmonics (ratios: shared/autodraw/harmonics.ts, the table the app detects with) ----------

const ratio = (r: Ratio): number =>
  typeof r === 'number' ? r : 'or' in r ? r.or[0] : (r[0] + r[1]) / 2

// Bullish pattern drawn from its own ratios: X = 0, A = 1, B from AB / XA, D from its ratio on XA (or XC), and C where
// the leg CD has the right length against BC, kept within the range that C accepts
function xabcd(id: HarmonicId): [number, number, number, number, number] {
  const spec = harmonicSpec(id)
  const { ab, bc, cd, xd } = spec.perfect
  const b = 1 - ratio(ab)
  if (spec.dOfXc) {
    const c = b + ratio(bc) * (1 - b)
    return [0, 1, b, c, c - ratio(xd) * c]
  }
  const d = 1 - ratio(xd)
  const [lo, hi] = Array.isArray(bc) ? (bc as [number, number]) : [ratio(bc), ratio(bc)]
  const free = (ratio(cd) * b - d) / (ratio(cd) - 1)
  const c = Math.min(b + hi * (1 - b), Math.max(b + lo * (1 - b), free))
  return [0, 1, b, c, d]
}

const AT = [0, 3, 5.5, 8, 11.5]
const LETTERS = ['X', 'A', 'B', 'C', 'D']

function Xabcd({ id, box }: { id: HarmonicId; box: Box }): React.JSX.Element {
  const spec = harmonicSpec(id)
  const ys = xabcd(id)
  const p = ys.map((y, i) => [AT[i], y] as Pt)
  const lo = Math.min(...ys)
  const hi = Math.max(...ys)
  const pad = (hi - lo) * 0.17
  const f = (v: number): string => String(Math.round(v * 1000) / 1000)
  return (
    <Pane box={box} x={[-1, 12.5]} y={[lo - pad, hi + pad]} title={spec.name}>
      <Shape pts={[p[0], p[1], p[2]]} t="accent" />
      <Shape pts={[p[2], p[3], p[4]]} t="accent" />
      <Line pts={[p[0], p[2]]} t="muted" dash />
      <Line pts={[p[1], p[3]]} t="muted" dash />
      <Line pts={[p[2], p[4]]} t="muted" dash />
      <Line pts={p} t="accent" thick />
      {p.map(([x, y], i) => (
        <Mark
          key={LETTERS[i]}
          x={x}
          y={y}
          text={LETTERS[i]}
          strong
          t={i === 4 ? 'up' : 'text'}
          pos={i % 2 === 1 ? 'above' : 'below'}
        />
      ))}
      <Mark
        x={5.75}
        y={lo - pad * 0.55}
        text={`D = ${f(ratio(spec.perfect.xd))} ${spec.dOfXc ? 'XC' : 'XA'}`}
        t="up"
        pos="on"
      />
    </Pane>
  )
}

export function HarmonicFamily(): React.JSX.Element {
  const top = columns(3, 150)
  const wide = columns(2, 330).map(([l, , r, b]) => [l, 184, r, b] as Box)
  return (
    <Fig h={330} label="Bullish Gartley, Bat, Butterfly, Crab and Shark drawn to their ratios">
      <Xabcd id="gartley" box={top[0]} />
      <Xabcd id="bat" box={top[1]} />
      <Xabcd id="butterfly" box={top[2]} />
      <Xabcd id="crab" box={wide[0]} />
      <Xabcd id="shark" box={wide[1]} />
    </Fig>
  )
}

export function HarmonicTrade(): React.JSX.Element {
  const [x, a, b, c, d] = xabcd('gartley').map((v) => 16 + v * 74)
  const leg = a - d
  const stop = 16 + (1 - HARMONIC_TABLE[0].sl) * 74 - 3
  return (
    <Fig h={215} label="A bullish Gartley with its reversal zone, stop under X and two targets">
      <Pane x={[-1, 63]} y={[4, 102]}>
        <Zone x={[28, 38]} y={[d - 3, d + 3]} t="warn" label="PRZ" at="left" place="below" />
        <Trade
          x={[36, 62]}
          entry={d + 4}
          stop={stop}
          targets={[d + leg * 0.382, d + leg * 0.618]}
          names={{ stop: 'Stop beyond X', targets: ['0.382 of AD', '0.618 of AD'] }}
        />
        <Candles
          bars={walk(
            [
              [0, x],
              [9, a],
              [17, b],
              [23, c],
              [34, d],
              [42, d + leg * 0.45],
              [45, d + leg * 0.36],
              [51, d + leg * 0.66]
            ],
            { seed: 51, noise: 0.3 }
          )}
        />
        <Mark x={0} y={x} text="X" strong pos="below" />
        <Mark x={9} y={a} text="A" strong />
        <Mark x={17} y={b} text="B" strong pos="below" />
        <Mark x={23} y={c} text="C" strong />
        <Mark x={33.5} y={d + 8} text="D" t="up" strong pos="right" />
      </Pane>
    </Fig>
  )
}
