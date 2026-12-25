import { Candles, Fig, Level, Line, Mark, Pane, Zone, type Tone } from '../kit/Svg'
import { columns, type Box } from '../kit/layout'
import { walk, type Pt } from '../kit/series'

// Elliott waves: schematic counts. Every impulse drawn as valid respects the three rules.

interface Wave {
  at: Pt
  name: string
  t?: Tone
}

const waves = (names: string, pts: readonly Pt[], t?: Tone): Wave[] =>
  names.split(' ').map((name, i) => ({ at: pts[i], name, t }))

// Names above the highs and below the lows
function WaveNames({ list, from }: { list: readonly Wave[]; from: number }): React.JSX.Element {
  return (
    <>
      {list.map(({ at, name, t }, i) => {
        const before = i === 0 ? from : list[i - 1].at[1]
        return (
          <Mark
            key={name + at[0]}
            x={at[0]}
            y={at[1]}
            text={name}
            t={t ?? 'accent'}
            pos={at[1] > before ? 'above' : 'below'}
            strong
          />
        )
      })}
    </>
  )
}

function Count({
  box,
  title,
  mark,
  pts,
  names,
  y = [0, 100],
  children
}: {
  box: Box
  title: string
  mark?: 'good' | 'bad'
  pts: readonly Pt[] // the start, then the end of each wave
  names: string
  y?: readonly [number, number]
  children?: React.ReactNode
}): React.JSX.Element {
  const last = pts[pts.length - 1][0]
  return (
    <Pane box={box} x={[-1, last + 1]} y={y} title={title} mark={mark}>
      {children}
      <Line pts={pts} t="text" thick />
      <WaveNames list={waves(names, pts.slice(1))} from={pts[0][1]} />
    </Pane>
  )
}

export function ElliottCycle(): React.JSX.Element {
  const up: Pt[] = [
    [8, 34],
    [13, 22],
    [27, 70],
    [33, 54],
    [43, 86]
  ]
  const down: Pt[] = [
    [49, 64],
    [54, 76],
    [63, 44]
  ]
  return (
    <Fig h={215} label="Five waves up, numbered 1 to 5, then three waves down, A, B and C">
      <Pane x={[-1, 65]} y={[-4, 112]}>
        <Zone x={[0, 43]} t="up" label="Impulse: five waves" at="middle" place="top" />
        <Zone x={[43, 65]} t="down" label="Correction: three" at="middle" place="top" />
        <Candles bars={walk([[0, 10], ...up, ...down], { seed: 23, noise: 0.35 })} />
        <WaveNames list={waves('1 2 3 4 5', up)} from={10} />
        <WaveNames list={waves('A B C', down, 'warn')} from={86} />
      </Pane>
    </Fig>
  )
}

export function ElliottRules(): React.JSX.Element {
  const [a, b, c] = columns(3, 165)
  return (
    <Fig h={165} label="Three invalid counts, one for each hard rule">
      <Count
        box={a}
        title="Wave 2 too deep"
        mark="bad"
        names="1 2 3"
        pts={[
          [0, 34],
          [5, 58],
          [10, 20],
          [18, 84]
        ]}
      >
        <Level y={34} t="down" label="Start" at="left" place="below" />
      </Count>
      <Count
        box={b}
        title="Wave 3 shortest"
        mark="bad"
        names="1 2 3 4 5"
        pts={[
          [0, 12],
          [6, 48],
          [9, 34],
          [13, 58],
          [16, 50],
          [23, 86]
        ]}
      />
      <Count
        box={c}
        title="Wave 4 overlaps 1"
        mark="bad"
        names="1 2 3 4 5"
        pts={[
          [0, 14],
          [5, 42],
          [9, 26],
          [15, 74],
          [19, 34],
          [25, 86]
        ]}
      >
        <Level y={42} t="down" />
      </Count>
    </Fig>
  )
}

export function ElliottVariants(): React.JSX.Element {
  const [a, b, c] = columns(3, 175)
  return (
    <Fig h={175} label="An extended third wave, a truncated fifth wave and an ending diagonal">
      <Count
        box={a}
        title="Extended wave 3"
        names="1 2 3 4 5"
        pts={[
          [0, 10],
          [4, 24],
          [7, 16],
          [18, 74],
          [21, 64],
          [26, 86]
        ]}
      />
      <Count
        box={b}
        title="Truncated wave 5"
        names="1 2 3 4 5"
        pts={[
          [0, 10],
          [5, 34],
          [9, 20],
          [17, 80],
          [21, 54],
          [26, 72]
        ]}
      >
        <Level y={80} t="muted" at="right" />
      </Count>
      <Count
        box={c}
        title="Ending diagonal"
        names="1 2 3 4 5"
        pts={[
          [0, 12],
          [7, 58],
          [11, 34],
          [17, 72],
          [20, 52],
          [25, 80]
        ]}
      >
        <Line
          pts={[
            [6, 56],
            [26, 82]
          ]}
          t="accent"
          dash
        />
        <Line
          pts={[
            [10, 32],
            [26, 64]
          ]}
          t="accent"
          dash
        />
      </Count>
    </Fig>
  )
}

export function ElliottCorrections(): React.JSX.Element {
  const [a, b] = columns(2, 152)
  const under = (box: Box): Box => [box[0], box[1] + 152, box[2], box[3] + 152]
  return (
    <Fig h={304} label="A zigzag, a flat, a triangle and a double combination after a rise">
      <Count
        box={a}
        title="Zigzag"
        names="A B C"
        pts={[
          [0, 88],
          [6, 48],
          [11, 68],
          [19, 16]
        ]}
      />
      <Count
        box={b}
        title="Flat"
        names="A B C"
        pts={[
          [0, 78],
          [6, 30],
          [13, 76],
          [20, 24]
        ]}
      />
      <Count
        box={under(a)}
        title="Triangle"
        names="A B C D E"
        pts={[
          [0, 86],
          [5, 20],
          [10, 74],
          [14, 32],
          [18, 64],
          [21, 42]
        ]}
      >
        <Line
          pts={[
            [0, 86],
            [22, 58]
          ]}
          t="accent"
          dash
        />
        <Line
          pts={[
            [4, 18],
            [22, 43]
          ]}
          t="accent"
          dash
        />
      </Count>
      <Pane box={under(b)} x={[-1, 27]} y={[0, 100]} title="Double combination">
        <Line
          pts={[
            [0, 84],
            [3, 58],
            [6, 72],
            [9, 40],
            [14, 74],
            [18, 42],
            [22, 72],
            [26, 26]
          ]}
          t="text"
          thick
        />
        <Mark x={9} y={40} text="W" t="accent" pos="below" strong />
        <Mark x={14} y={74} text="X" t="accent" strong />
        <Mark x={26} y={26} text="Y" t="accent" pos="below" strong />
      </Pane>
    </Fig>
  )
}

// 2 = 0.618 of wave 1, 3 = 1.618 × wave 1, 4 = 0.382 of wave 3, 5 = wave 1
export function ElliottFib(): React.JSX.Element {
  const one = 26
  const start = 10
  const p1 = start + one
  const p2 = p1 - 0.618 * one
  const p3 = p2 + 1.618 * one
  const p4 = p3 - 0.382 * (p3 - p2)
  const p5 = p4 + one
  const pts: Pt[] = [
    [8, p1],
    [13, p2],
    [27, p3],
    [33, p4],
    [42, p5]
  ]
  return (
    <Fig h={215} label="An impulse whose waves respect the usual Fibonacci ratios">
      <Pane x={[-1, 62]} y={[0, 88]}>
        <Candles bars={walk([[0, start], ...pts], { seed: 29, noise: 0.3 })} />
        <WaveNames list={waves('1 2 3 4 5', pts)} from={start} />
        <Level x={[13, 61]} y={p2} t="muted" label="2 = 0.618 of wave 1" />
        <Level x={[27, 61]} y={p3} t="muted" label="3 = 1.618 × wave 1" place="below" />
        <Level x={[33, 61]} y={p4} t="muted" label="4 = 0.382 of wave 3" place="below" />
        <Level x={[42, 61]} y={p5} t="muted" label="5 = wave 1" />
      </Pane>
    </Fig>
  )
}
