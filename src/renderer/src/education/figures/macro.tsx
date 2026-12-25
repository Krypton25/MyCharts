import {
  Candles,
  Card,
  Fig,
  Level,
  Line,
  Mark,
  Pane,
  Text,
  VLine,
  Volume,
  Zone,
  type Tone
} from '../kit/Svg'
import { columns, type Box } from '../kit/layout'
import { lerpAt, sample, walk, type Pt } from '../kit/series'

// Schematic curves: shapes that explain an idea, never a real history

const wavy = (legs: readonly Pt[], k = 2.2, speed = 1.1, phase = 0): Pt[] =>
  sample(
    (x) => lerpAt(legs, x) + k * Math.sin(x * speed + phase) + k * 0.5 * Math.sin(x * speed * 2.3),
    legs[0][0],
    legs[legs.length - 1][0],
    100
  )

export function PolicyCycle(): React.JSX.Element {
  const phases: [string, number, number, Tone][] = [
    ['Tightening', 8, 34, 'down'],
    ['Hold', 34, 50, 'muted'],
    ['Easing', 50, 74, 'up'],
    ['Low rates', 74, 98, 'accent']
  ]
  const rate: Pt[] = [
    [0, 18],
    [8, 18],
    ...(Array.from({ length: 6 }, (_, i) => [
      [10 + i * 4.4, 18 + i * 10],
      [10 + i * 4.4, 28 + i * 10]
    ]).flat() as unknown as Pt[]),
    [50, 78],
    ...(Array.from({ length: 6 }, (_, i) => [
      [51 + i * 4.2, 78 - i * 10],
      [51 + i * 4.2, 68 - i * 10]
    ]).flat() as unknown as Pt[]),
    [98, 18]
  ]
  return (
    <Fig h={190} label="The policy rate rises, holds, falls and stays low, inflation leads it">
      <Pane x={[0, 98]} y={[0, 108]}>
        {phases.map(([name, from, to, t]) => (
          <Zone key={name} x={[from, to]} t={t} label={name} at="middle" place="top" />
        ))}
        <Line
          pts={sample((x) => 26 + 48 * Math.exp(-(((x - 24) / 13) ** 2)), 0, 98)}
          t="warn"
          dash
          thick
        />
        <Line pts={rate} t="text" thick />
        <Mark x={66} y={62} text="Policy rate" t="text" pos="right" />
        <Mark x={9} y={52} text="Inflation" t="warn" pos="on" />
      </Pane>
    </Fig>
  )
}

export function DataRelease(): React.JSX.Element {
  const bars = [
    ...walk(
      [
        [0, 50],
        [4, 55],
        [8, 47],
        [12, 53],
        [15, 50]
      ],
      { seed: 151, noise: 0.35, volume: [[0, 0.2] as Pt, [15, 0.12] as Pt] }
    ),
    { x: 16, o: 50, h: 86, l: 24, c: 38, v: 1 },
    ...walk(
      [
        [17, 40],
        [19, 52],
        [30, 14],
        [33, 22],
        [40, 12]
      ],
      { seed: 153, noise: 0.35, volume: [[17, 0.85] as Pt, [25, 0.5] as Pt, [40, 0.3] as Pt] }
    )
  ]
  return (
    <Fig h={205} label="Quiet before a data release, a spike both ways, then a direction">
      <Pane x={[-1, 41]} y={[-24, 104]}>
        <Zone x={[-1, 15.5]} t="muted" label="Wait: thin volume" at="middle" place="top" />
        <VLine x={15.5} t="accent" />
        <Candles bars={bars} />
        <Volume bars={bars} share={0.2} highlight={[16, 17, 18, 19]} />
        <Mark x={17} y={80} text="Release: spike both ways" t="accent" pos="right" />
        <Mark x={28} y={44} text="Then the direction" t="down" pos="right" />
      </Pane>
    </Fig>
  )
}

export function BalanceSheet(): React.JSX.Element {
  return (
    <Fig
      h={165}
      label="A central bank balance sheet grows during easing and shrinks during tightening"
    >
      <Pane x={[0, 100]} y={[0, 104]}>
        <Zone x={[20, 52]} t="up" label="QE: buys bonds" at="middle" place="top" />
        <Zone x={[66, 98]} t="down" label="QT: lets them mature" at="middle" place="top" />
        <Line
          fill
          thick
          t="accent"
          pts={[
            [0, 18],
            [20, 20],
            [26, 44],
            [40, 62],
            [52, 76],
            [66, 78],
            [82, 62],
            [98, 46]
          ]}
        />
        <Mark x={59} y={30} text="Balance sheet" t="accent" pos="on" />
      </Pane>
    </Fig>
  )
}

export function BondSeesaw(): React.JSX.Element {
  const line = (pts: Pt[], t: Tone, label: string): React.JSX.Element => (
    <>
      <Line pts={pts} t={t} thick />
      <Mark x={pts[1][0]} y={pts[1][1]} text={label} t={t} pos="right" gap={2} />
    </>
  )
  return (
    <Fig h={130} label="When the yield rises the price of the bond falls">
      <Pane x={[0, 100]} y={[0, 100]}>
        {line(
          [
            [8, 78],
            [64, 24]
          ],
          'down',
          'Bond price ↓'
        )}
        {line(
          [
            [8, 24],
            [64, 78]
          ],
          'up',
          'Yield ↑'
        )}
        <Mark x={8} y={78} text="1,000" t="muted" />
        <Mark x={8} y={24} text="4%" t="muted" pos="below" />
        <Mark x={62} y={24} text="800" t="muted" pos="below" />
        <Mark x={60} y={78} text="5%" t="muted" />
      </Pane>
    </Fig>
  )
}

export function YieldCurves(): React.JSX.Element {
  const tenors = ['3M', '2Y', '5Y', '10Y', '30Y']
  const curve = (ys: number[]): Pt[] => ys.map((y, i) => [i, y] as Pt)
  return (
    <Fig h={195} label="Normal, flat and inverted yield curves">
      <Pane x={[-0.3, 5.1]} y={[1, 6]}>
        <Line pts={curve([2.2, 2.8, 3.4, 4, 4.5])} t="up" thick />
        <Line pts={curve([3.9, 3.85, 3.8, 3.8, 3.85])} t="muted" thick />
        <Line pts={curve([5.4, 4.7, 4.1, 3.6, 3.4])} t="down" thick />
        <Mark x={4} y={4.5} text="Normal" t="up" pos="right" />
        <Mark x={4} y={3.88} text="Flat" t="muted" pos="right" />
        <Mark x={4} y={3.32} text="Inverted" t="down" pos="right" />
        <Mark x={0.6} y={5.55} text="Short rates above long ones" t="down" pos="right" />
        {tenors.map((n, i) => (
          <Mark key={n} x={i} y={1.3} text={n} t="muted" pos="on" />
        ))}
      </Pane>
    </Fig>
  )
}

function TwoAssets({
  label,
  first,
  second,
  a,
  b,
  breakAt
}: {
  label: string
  first: string
  second: string
  a: readonly Pt[]
  b: readonly Pt[]
  breakAt: number
}): React.JSX.Element {
  return (
    <Fig h={195} label={label}>
      <Pane x={[0, 60]} y={[-2, 108]}>
        <Zone x={[breakAt, 60]} t="warn" label="The link breaks" at="middle" place="top" />
        <Line pts={wavy(a)} t="violet" thick />
        <Line pts={wavy(b, 2.2, 0.9, 2)} t="warn" thick />
        <Mark x={breakAt / 2} y={101} text="Opposite moves" t="muted" pos="on" />
        <Text x={12} y={176} text={first} t="violet" anchor="start" />
        <Text x={12} y={188} text={second} t="warn" anchor="start" />
      </Pane>
    </Fig>
  )
}

export function RealYieldsGold(): React.JSX.Element {
  return (
    <TwoAssets
      label="Gold and real yields move in opposite directions, then rise together"
      first="Real yields"
      second="Gold"
      breakAt={40}
      a={[
        [0, 68],
        [10, 76],
        [28, 30],
        [38, 34],
        [46, 60],
        [60, 74]
      ]}
      b={[
        [0, 42],
        [10, 34],
        [28, 70],
        [38, 64],
        [46, 70],
        [60, 90]
      ]}
    />
  )
}

export function DxyBtc(): React.JSX.Element {
  return (
    <TwoAssets
      label="Bitcoin and the dollar index move in opposite directions, then rise together"
      first="DXY"
      second="BTC"
      breakAt={42}
      a={[
        [0, 44],
        [12, 28],
        [28, 70],
        [36, 60],
        [42, 46],
        [60, 66]
      ]}
      b={[
        [0, 56],
        [12, 82],
        [28, 30],
        [36, 42],
        [42, 58],
        [60, 88]
      ]}
    />
  )
}

export function RegimeGrid(): React.JSX.Element {
  const cells: [Box, string, string, Tone][] = [
    [[50, 14, 200, 74], 'Goldilocks', 'Stocks, credit\noften do well', 'up'],
    [[206, 14, 356, 74], 'Overheating', 'Commodities, value\nbonds suffer', 'warn'],
    [[50, 80, 200, 140], 'Slowdown, recession', 'Government bonds,\ndefensive stocks', 'accent'],
    [[206, 80, 356, 140], 'Stagflation', 'Gold, cash\nfew places to hide', 'down']
  ]
  return (
    <Fig h={166} label="Four regimes from growth and inflation">
      {cells.map(([box, title, text, t]) => (
        <Card key={title} box={box} title={title} text={text} t={t} />
      ))}
      <Text x={24} y={40} text={'Growth\nup'} t="muted" />
      <Text x={24} y={106} text={'Growth\ndown'} t="muted" />
      <Text x={125} y={156} text="Inflation low or falling" t="muted" />
      <Text x={281} y={156} text="Inflation high or rising" t="muted" />
    </Fig>
  )
}

export function RiskOnOff(): React.JSX.Element {
  const [a, b] = columns(2, 170)
  const up: Pt[] = [
    [0, 30],
    [20, 84]
  ]
  const down: Pt[] = [
    [0, 74],
    [20, 24]
  ]
  return (
    <Fig h={170} label="Risk-on: stocks rise and safe havens lag. Risk-off: the reverse">
      <Pane box={a} x={[0, 20]} y={[0, 100]} title="Risk-on">
        <Line pts={wavy(up)} t="up" thick />
        <Line pts={wavy(down, 1.8, 0.9, 1)} t="accent" thick />
        <Mark x={5} y={12} text="Safe havens" t="accent" pos="on" />
        <Mark x={7} y={90} text="Stocks, credit, crypto" t="up" pos="on" />
      </Pane>
      <Pane box={b} x={[0, 20]} y={[0, 100]} title="Risk-off">
        <Line pts={wavy(down)} t="down" thick />
        <Line pts={wavy(up, 1.8, 0.9, 1)} t="accent" thick />
        <Mark x={6} y={90} text="Dollar, bonds, gold" t="accent" pos="on" />
        <Mark x={6} y={12} text="Risky assets" t="down" pos="on" />
      </Pane>
    </Fig>
  )
}

export function InflationIndex(): React.JSX.Element {
  // yearly inflation 2 %, 8 %, then 3 %: prices keep rising while inflation falls
  const rates = [2, 2, 8, 6, 3, 2]
  const level = rates.reduce<Pt[]>(
    (p, r, i) => [...p, [i + 1, p[i][1] * (1 + r / 100)] as Pt],
    [[0, 100]]
  )
  return (
    <Fig h={190} label="Inflation falls back while the price level keeps rising">
      <Pane box={[4, 4, 356, 94]} x={[-0.3, 6.6]} y={[96, 130]}>
        <Line pts={level} t="warn" thick />
        <Text x={12} y={18} text="Price level: keeps rising" t="warn" anchor="start" />
      </Pane>
      <Pane box={[4, 98, 356, 186]} x={[-0.3, 6.6]} y={[0, 12]}>
        {rates.map((r, i) => (
          <g key={i}>
            <Zone x={[i + 0.65, i + 1.35]} y={[0, r]} t="accent" />
            <Mark x={i + 1} y={r} text={`${r}%`} t="accent" />
          </g>
        ))}
        <Level y={2} t="muted" />
        <Text x={12} y={112} text="Yearly inflation: slows down" t="accent" anchor="start" />
      </Pane>
    </Fig>
  )
}
