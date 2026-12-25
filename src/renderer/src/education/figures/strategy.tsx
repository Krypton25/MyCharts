import { sma, stdev } from '../../../../shared/ta'
import {
  Arrow,
  Candles,
  Columns,
  Fig,
  Level,
  Line,
  Mark,
  Pane,
  Shape,
  Text,
  Trade,
  VLine,
  Zone
} from '../kit/Svg'
import { columns, type Box } from '../kit/layout'
import { closes, points, rng, sample, walk, type Pt } from '../kit/series'

// ---------- Types of strategies ----------

const grid = (h: number): Box[] => {
  const [a, b] = columns(2, 10)
  const mid = h / 2
  return [
    [a[0], 20, a[2], mid - 2],
    [b[0], 20, b[2], mid - 2],
    [a[0], mid + 20, a[2], h - 4],
    [b[0], mid + 20, b[2], h - 4]
  ]
}

export function StrategyTypes(): React.JSX.Element {
  const [a, b, c, d] = grid(290)
  const trend = walk(
    [
      [0, 16],
      [7, 40],
      [11, 30],
      [18, 62],
      [22, 50],
      [30, 88]
    ],
    { seed: 3 }
  )
  const revert = walk(
    [
      [-12, 50],
      [-7, 62],
      [-2, 40],
      [4, 60],
      [10, 40],
      [16, 72],
      [23, 46],
      [30, 52]
    ],
    { seed: 8 }
  )
  const c0 = closes(revert)
  const mid = sma(c0, 10)
  const dev = stdev(c0, 10)
  const band = (k: number): Pt[] =>
    points(
      revert,
      mid.map((m, i) => {
        const w = dev[i]
        return m === null || w === null ? null : m + k * w
      })
    ).filter((p) => p[0] >= 0)
  return (
    <Fig h={290} label="Trend following, mean reversion, breakout and momentum">
      <Pane box={a} x={[-1, 31]} y={[2, 96]} title="Trend following">
        <Candles bars={trend} />
        <Mark x={11} y={27} text="Buy the pullback" t="up" pos="below" />
        <Mark x={22} y={47} text="Again" t="up" pos="below" />
      </Pane>
      <Pane box={b} x={[-1, 31]} y={[24, 92]} title="Mean reversion">
        <Candles bars={revert.filter((x) => x.x >= 0)} />
        <Line pts={band(1.8)} t="accent" />
        <Line pts={band(-1.8)} t="accent" />
        <Line pts={band(0)} t="muted" dash />
        <Mark x={16} y={80} text="Sell the excess" t="down" />
        <Mark x={24} y={36} text="Exit at the average" t="muted" pos="below" />
      </Pane>
      <Pane box={c} x={[-1, 31]} y={[8, 100]} title="Breakout">
        <Zone y={[52, 56]} t="accent" />
        <Candles
          bars={walk(
            [
              [0, 34],
              [4, 54],
              [8, 34],
              [12, 54],
              [16, 42],
              [22, 74],
              [24, 68],
              [30, 92]
            ],
            { seed: 6 }
          )}
        />
        <Mark x={18} y={64} text="Buy the exit" t="up" pos="left" />
      </Pane>
      <Pane box={d} x={[-1, 31]} y={[8, 100]} title="Momentum">
        <Candles
          bars={walk(
            [
              [0, 20],
              [12, 28],
              [22, 74],
              [24, 70],
              [30, 90]
            ],
            { seed: 9 }
          )}
        />
        <Arrow from={[7, 46]} to={[15, 72]} t="up" />
        <Mark x={9} y={80} text="Buy the strength" t="up" pos="on" />
      </Pane>
    </Fig>
  )
}

// ---------- Setup ----------

export function SetupAnatomy(): React.JSX.Element {
  return (
    <Fig h={250} label="Anatomy of a trade: context, setup, trigger, entry, stop and target">
      <Pane x={[-1, 53]} y={[4, 112]}>
        <Zone x={[-1, 14]} t="violet" label="1. Context" at="middle" place="top" />
        <Zone x={[14, 27.5]} t="accent" label="2. Setup" at="middle" place="top" />
        <Zone y={[42, 48]} x={[4, 27.5]} t="up" />
        <Trade
          x={[28, 52]}
          entry={56}
          stop={39}
          targets={[90]}
          names={{ entry: '4. Entry', stop: '5. Invalidation', targets: ['6. Target: 2R'] }}
        />
        <Candles
          bars={walk(
            [
              [0, 14],
              [6, 46],
              [10, 34],
              [18, 76],
              [26, 44],
              [28, 56],
              [31, 52],
              [38, 80],
              [41, 72],
              [46, 92]
            ],
            { seed: 101, noise: 0.35 }
          )}
        />
        <Mark x={7} y={86} text="Uptrend" t="muted" pos="on" />
        <Mark x={21} y={88} text="Pullback to a zone" t="muted" pos="on" />
        <Mark x={25} y={22} text="3. Trigger: strong close" t="up" pos="on" strong />
        <Arrow from={[26, 28]} to={[27.4, 44]} t="up" />
      </Pane>
    </Fig>
  )
}

// ---------- Backtest ----------

export function InOutSample(): React.JSX.Element {
  const good = walk(
    [
      [0, 20],
      [8, 34],
      [12, 28],
      [22, 56],
      [26, 48],
      [35, 76]
    ],
    { seed: 103 }
  )
  return (
    <Fig h={185} label="Rules tuned on past data, then checked once on data kept aside">
      <Pane x={[0, 50]} y={[-6, 104]}>
        <Zone x={[0, 35]} t="accent" label="In-sample: build and tune" at="middle" place="top" />
        <Zone x={[35, 50]} t="warn" label="Out-of-sample" at="middle" place="top" />
        <VLine x={35} t="text" />
        <Line pts={good.map((b) => [b.x, b.c] as Pt)} t="text" thick />
        <Line
          pts={[
            [35, 76],
            [38, 74],
            [41, 80],
            [44, 77],
            [50, 87]
          ]}
          t="up"
          thick
        />
        <Line
          pts={[
            [35, 76],
            [38, 68],
            [41, 70],
            [45, 52],
            [50, 42]
          ]}
          t="down"
          thick
        />
        <Mark x={49} y={63} text="Holds" t="up" pos="left" />
        <Mark x={45} y={36} text="Falls apart" t="down" pos="on" />
        <Mark x={1} y={4} text="Capital of the strategy" t="muted" pos="right" />
      </Pane>
    </Fig>
  )
}

export function WalkForward(): React.JSX.Element {
  return (
    <Fig h={135} label="Walk-forward: several tune and test windows that move through time">
      <Pane x={[0, 100]} y={[0, 100]}>
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <Zone
              x={[i * 15, i * 15 + 38]}
              y={[82 - i * 20, 96 - i * 20]}
              t="accent"
              label="Tune"
              at="middle"
            />
            <Zone
              x={[i * 15 + 38, i * 15 + 53]}
              y={[82 - i * 20, 96 - i * 20]}
              t="warn"
              label="Test"
              at="middle"
            />
          </g>
        ))}
        <Arrow from={[2, 14]} to={[98, 14]} t="muted" />
        <Mark x={50} y={14} text="Time" t="muted" pos="below" />
      </Pane>
    </Fig>
  )
}

// ---------- Metrics ----------

// Exactly `wins` winning trades out of 100, shuffled: the total is the one of the text, only the path is made up
function equity(wins: number, gain: number, seed: number): Pt[] {
  const rand = rng(seed)
  const order = Array.from({ length: 100 }, (_, i) => ({ r: i < wins ? gain : -1, k: rand() }))
    .sort((p, q) => p.k - q.k)
    .map((x) => x.r)
  return order.reduce<Pt[]>((pts, r, i) => [...pts, [i + 1, pts[i][1] + r] as Pt], [[0, 0] as Pt])
}

export function SameExpectancy(): React.JSX.Element {
  const a = equity(60, 1, 5)
  const b = equity(30, 3, 10)
  const all = [...a, ...b].map((p) => p[1])
  const [lo, hi] = [Math.min(...all) - 3, Math.max(...all) + 9]
  return (
    <Fig h={205} label="Two strategies that both make 20R in 100 trades, along different paths">
      <Pane x={[0, 104]} y={[lo, hi]}>
        <Level y={0} label="0" at="left" place="below" />
        <Line pts={b} t="warn" thick />
        <Line pts={a} t="accent" thick />
        <Mark x={100} y={20} text="+20R" dot strong t="up" />
        <Text x={10} y={18} text="A: wins 60%, +1R / −1R" t="accent" anchor="start" />
        <Text x={10} y={30} text="B: wins 30%, +3R / −1R" t="warn" anchor="start" />
      </Pane>
    </Fig>
  )
}

// ---------- Overfitting ----------

const trendAt = (x: number): number => 26 + x * 1.7

// A curve that goes through every point (Catmull-Rom)
function through(p: readonly Pt[]): Pt[] {
  return p.slice(0, -1).flatMap((_, i) => {
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]]
    return Array.from({ length: 9 }, (_x, k) => {
      const t = k / 8
      const f = (j: 0 | 1): number =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)
      return [f(0), f(1)] as Pt
    })
  })
}

export function CurveFitting(): React.JSX.Element {
  const [a, b] = columns(2, 190)
  const cloud = (seed: number): Pt[] => {
    const rand = rng(seed)
    return Array.from({ length: 11 }, (_, i) => {
      const x = 1 + i * 2.8
      return [x, trendAt(x) + (rand() - 0.5) * 34] as Pt
    })
  }
  const past = cloud(4)
  const next = cloud(19)
  const simple = sample(trendAt, 0, 30, 2)
  const fitted = through(past)
  return (
    <Fig
      h={190}
      label="A curve through every past point misses the new ones, a simple rule still works"
    >
      {(
        [
          [a, 'Past data', past],
          [b, 'New data', next]
        ] as const
      ).map(([box, title, dots]) => (
        <Pane key={title} box={box} x={[0, 30]} y={[-6, 104]} title={title}>
          <Line pts={fitted} t="down" />
          <Line pts={simple} t="up" thick />
          {dots.map(([x, y]) => (
            <Mark key={x} x={x} y={y} dot t="text" />
          ))}
        </Pane>
      ))}
      <Text x={12} y={34} text="Simple rule" t="up" anchor="start" />
      <Text x={12} y={180} text="Fits every point" t="down" anchor="start" />
      <Text x={197} y={180} text="The same curve misses" t="down" anchor="start" />
    </Fig>
  )
}

export function Plateau(): React.JSX.Element {
  const [a, b] = columns(2, 150)
  const flat = [12, 22, 34, 42, 46, 47, 45, 43, 36, 24, 14]
  const spike = [4, -6, 8, 3, 10, 58, -4, 7, 2, -8, 5]
  const pts = (list: number[]): Pt[] => list.map((v, i) => [i, v] as Pt)
  return (
    <Fig h={150} label="Results that stay good around the chosen setting, or a lonely spike">
      <Pane box={a} x={[-0.8, 10.8]} y={[-12, 74]} title="Plateau" mark="good">
        <Columns data={pts(flat)} tones={(_, i) => (i === 5 ? 'accent' : 'up')} />
        <Mark x={5} y={52} text="Neighbors agree" t="up" />
      </Pane>
      <Pane box={b} x={[-0.8, 10.8]} y={[-12, 74]} title="Spike" mark="bad">
        <Columns
          data={pts(spike)}
          tones={(p, i) => (i === 5 ? 'accent' : p[1] < 0 ? 'down' : 'up')}
        />
        <Mark x={5} y={61} text="Luck" t="down" />
      </Pane>
    </Fig>
  )
}

export function RDistribution(): React.JSX.Element {
  // 40 trades: 24 × −1R, 4 × 0R, 5 × +1R, 4 × +2R, 2 × +4R, 1 × +8R = +5R
  const data: Pt[] = [
    [-1, 24],
    [0, 4],
    [1, 5],
    [2, 4],
    [3, 0],
    [4, 2],
    [5, 0],
    [6, 0],
    [7, 0],
    [8, 1]
  ]
  return (
    <Fig h={160} label="Distribution of 40 results in R: many small losses, a few large gains">
      <Pane x={[-1.8, 8.8]} y={[-5, 28]}>
        <Columns
          data={data.filter((p) => p[1] > 0)}
          tones={(p) => (p[0] < 0 ? 'down' : p[0] === 0 ? 'muted' : 'up')}
        />
        {data.map(([x, n]) => (
          <g key={x}>
            <Mark
              x={x}
              y={-3}
              text={`${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x)}R`}
              t="muted"
              pos="on"
            />
            {n > 0 && <Mark x={x} y={n} text={String(n)} t="text" />}
          </g>
        ))}
        <Shape
          t="up"
          pts={[
            [3.5, 9],
            [8.6, 9],
            [8.6, 17],
            [3.5, 17]
          ]}
        />
        <Mark x={6} y={12} text="3 trades bring +16R" t="up" pos="on" />
      </Pane>
    </Fig>
  )
}
