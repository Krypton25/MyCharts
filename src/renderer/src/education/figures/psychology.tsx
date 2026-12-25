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
  Trade,
  VLine,
  Zone,
  type Tone
} from '../kit/Svg'
import { columns, type Box } from '../kit/layout'
import { sample, walk, type Pt } from '../kit/series'

export function EmotionCycle(): React.JSX.Element {
  // a smooth line through the stages of the cycle
  const stages: [number, number, string, Tone, 'above' | 'below' | 'left' | 'right'][] = [
    [6, 24, 'Disbelief', 'muted', 'above'],
    [20, 40, 'Hope', 'up', 'left'],
    [32, 66, 'Enthusiasm', 'up', 'left'],
    [44, 92, 'Euphoria', 'up', 'above'],
    [54, 76, 'Denial', 'warn', 'right'],
    [64, 50, 'Fear', 'down', 'right'],
    [74, 22, 'Panic', 'down', 'right'],
    [84, 12, 'Despair', 'down', 'below'],
    [96, 22, 'Disbelief again', 'muted', 'above']
  ]
  const at = (x: number): number => {
    const i = Math.max(
      1,
      stages.findIndex((s) => s[0] >= x)
    )
    const [a, b] = [stages[i - 1], stages[i]]
    const k = (1 - Math.cos((Math.PI * (x - a[0])) / (b[0] - a[0]))) / 2
    // half straight, half eased: smooth without flat steps
    const s = (k + (x - a[0]) / (b[0] - a[0])) / 2
    return a[1] + (b[1] - a[1]) * s
  }
  return (
    <Fig h={215} label="The emotional cycle of a bull market and of the fall that follows">
      <Pane x={[0, 102]} y={[-4, 106]}>
        <Zone x={[34, 50]} t="down" label="Most risk" at="middle" place="top" />
        <Zone x={[76, 92]} t="up" label="Least risk" at="middle" place="top" />
        <Line pts={sample(at, 6, 96, 120)} t="text" thick />
        {stages.map(([x, y, name, t, pos]) => (
          <Mark key={name} x={x} y={y} text={name} t={t} pos={pos} dot />
        ))}
      </Pane>
    </Fig>
  )
}

export function PlannedVsFomo(): React.JSX.Element {
  const [a, b] = columns(2, 215)
  const bars = walk(
    [
      [0, 30],
      [4, 44],
      [9, 32],
      [19, 84],
      [24, 52],
      [27, 58],
      [30, 50]
    ],
    { seed: 141, noise: 0.35 }
  )
  return (
    <Fig
      h={215}
      label="The same move: a planned entry near the support, an emotional entry near the top"
    >
      <Pane box={a} x={[-1, 31]} y={[8, 108]} title="Planned" mark="good">
        <Trade x={[10, 30]} entry={36} stop={26} targets={[66]} names={{ targets: ['3R'] }} />
        <Candles bars={bars} />
        <Mark x={14} y={101} text="Entry at the zone, stop close" t="muted" pos="on" />
      </Pane>
      <Pane box={b} x={[-1, 31]} y={[8, 108]} title="FOMO" mark="bad">
        <Trade x={[18, 30]} entry={80} stop={50} targets={[]} labels={false} />
        <Candles bars={bars} />
        <Mark x={17.5} y={80} text="Buys at last" t="down" pos="left" strong />
        <Mark x={14} y={101} text="Entry far from any support" t="muted" pos="on" />
        <Mark x={20} y={43} text="Sells at the low" t="down" pos="on" />
      </Pane>
    </Fig>
  )
}

export function Disposition(): React.JSX.Element {
  const [a, b] = columns(2, 185)
  const winner: Pt[] = [
    [0, 36],
    [4, 48],
    [6, 43],
    [14, 68],
    [17, 60],
    [28, 92]
  ]
  return (
    <Fig h={185} label="The winner is sold too early, the loser is kept too long">
      <Pane box={a} x={[-1, 31]} y={[4, 104]} title="The winner">
        <Candles bars={walk(winner, { seed: 143 })} />
        <Level y={40} x={[1, 30]} t="accent" label="Entry" at="right" place="below" />
        <Mark x={4} y={49} dot t="warn" text="Sold: +0.7R" pos="above" />
        <Mark x={22} y={22} text="Fear of losing the gain" t="muted" pos="on" />
      </Pane>
      <Pane box={b} x={[-1, 31]} y={[4, 104]} title="The loser">
        <Candles
          bars={walk(
            winner.map(([x, y]) => [x, 108 - y] as Pt),
            { seed: 143 }
          )}
        />
        <Level y={68} x={[1, 30]} t="accent" label="Entry" at="right" />
        <Mark x={28} y={16} dot t="down" text="Still held" pos="left" gap={4} />
        <Mark x={18} y={92} text="Hope of getting back" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

export function LossAversion(): React.JSX.Element {
  // value function of prospect theory, with its classic parameters (exponent 0.88, losses × 2.25)
  const value = (x: number): number => (x >= 0 ? x ** 0.88 : -2.25 * (-x) ** 0.88)
  return (
    <Fig h={190} label="A loss of 10 hurts more than a gain of 10 pleases">
      <Pane x={[-13, 13]} y={[-23, 13]}>
        <Level y={0} solid />
        <VLine x={0} />
        <Line pts={sample(value, 0, 13)} t="up" thick />
        <Line pts={sample(value, -13, 0)} t="down" thick />
        <Mark x={10} y={value(10)} dot t="up" text="Gain of 10" pos="above" />
        <Mark x={-10} y={value(-10)} dot t="down" text="Loss of 10" pos="right" />
        <Line
          t="muted"
          dash
          pts={[
            [-10, 0],
            [-10, value(-10)]
          ]}
        />
        <Line
          t="muted"
          dash
          pts={[
            [10, 0],
            [10, value(10)]
          ]}
        />
        <Mark x={7} y={-12} text={'Felt more than\ntwice as strongly'} t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

export function GamblerFallacy(): React.JSX.Element {
  const runs = 'LLLLL'.split('')
  return (
    <Fig
      h={100}
      label="After five losses in a row, the next independent trade still has the same odds"
    >
      {runs.map((r, i) => (
        <Card key={i} box={[8 + i * 40, 20, 42 + i * 40, 54]} title={r} t="down" />
      ))}
      <Arrow pixels from={[212, 37]} to={[236, 37]} t="muted" />
      <Card box={[242, 14, 352, 60]} title="Next: still 50%" text="It has no memory" t="accent" />
      <Text x={106} y={76} text={'"A win is due" is the fallacy'} t="muted" />
    </Fig>
  )
}

export function RevengeSpiral(): React.JSX.Element {
  const steps: [Box, string, string, Tone][] = [
    [[112, 6, 248, 44], 'A loss', 'normal, planned', 'muted'],
    [[224, 66, 354, 104], '"I must win it back"', 'anger', 'warn'],
    [[112, 126, 248, 164], 'Larger size, no setup', 'the plan is gone', 'down'],
    [[6, 66, 136, 104], 'A larger loss', 'not planned', 'down']
  ]
  return (
    <Fig
      h={172}
      label="The revenge spiral: a loss, the urge to win it back, more size, a larger loss"
    >
      {steps.map(([box, title, text, t]) => (
        <Card key={title} box={box} title={title} text={text} t={t} />
      ))}
      <Arrow pixels from={[252, 34]} to={[282, 62]} t="muted" />
      <Arrow pixels from={[282, 108]} to={[252, 138]} t="muted" />
      <Arrow pixels from={[108, 138]} to={[78, 108]} t="muted" />
      <Arrow pixels from={[78, 62]} to={[108, 34]} t="muted" />
      <Text x={180} y={89} text="Break it: stop" t="up" strong />
    </Fig>
  )
}

export function Overtrading(): React.JSX.Element {
  // average result of the n-th trade of the day: the best setups come first; each trade costs 0.15R
  const gross = (n: number): number => 0.6 * n - 0.03 * n * n
  const net = (n: number): number => gross(n) - 0.15 * n
  const best = 7.5 // where the net curve peaks: 0.45 ÷ 0.06
  return (
    <Fig h={185} label="Past a certain number of trades, each one costs more than it brings">
      <Pane x={[-0.5, 20.5]} y={[-3.4, 4]}>
        <Shape t="down" pts={[...sample(net, 15, 19).map((p) => p), [19, 0], [15, 0]]} />
        <Level y={0} />
        <Line pts={sample(gross, 0, 19)} t="accent" thick />
        <Line pts={sample(net, 0, 19)} t="up" thick />
        <Mark x={best} y={net(best)} dot t="up" text="Best" pos="below" />
        <Mark x={13} y={3.4} text="Before costs" t="accent" pos="on" />
        <Mark x={11} y={0.45} text="After costs" t="up" pos="on" />
        <Arrow from={[1, -2.6]} to={[19, -2.6]} t="muted" />
        <Mark x={10} y={-2.6} text="More trades" t="muted" pos="above" />
      </Pane>
    </Fig>
  )
}
