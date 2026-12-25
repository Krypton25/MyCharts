import { greeks, intrinsic, payoff, type PayoffLeg } from '../calc'
import {
  Arrow,
  Columns,
  Fig,
  Level,
  Line,
  Mark,
  Pane,
  Shape,
  VLine,
  Zone,
  type Tone
} from '../kit/Svg'
import { columns, type Box } from '../kit/layout'
import { sample, type Pt } from '../kit/series'

// Options tab. The curves come from the calculators' own formulas (calc.ts), on the option of the worked examples:
// price 100, 30 days, implied volatility 30%, interest rate 4%.

const RATE = 0.04
const at = (
  spot: number,
  strike: number,
  days: number,
  iv = 0.3,
  call = true
): NonNullable<ReturnType<typeof greeks>> =>
  greeks({ spot, strike, years: days / 365, iv, rate: RATE, call }) ?? {
    price: intrinsic(spot, strike, call),
    delta: 0,
    gamma: 0,
    theta: 0,
    vega: 0,
    rho: 0,
    vanna: 0,
    charm: 0
  }

const SHARES: PayoffLeg = { count: 1, paid: 100 }
const call = (strike: number, paid: number, count = 1): PayoffLeg => ({
  count,
  paid,
  strike,
  call: true
})
const put = (strike: number, paid: number, count = 1): PayoffLeg => ({
  count,
  paid,
  strike,
  call: false
})

// Result against the price: gains shaded one way, losses the other
function Curve({
  f,
  from,
  to,
  t = 'accent'
}: {
  f: (price: number) => number
  from: number
  to: number
  t?: Tone
}): React.JSX.Element {
  const pts = sample(f, from, to, 240)
  const side = (keep: (v: number) => number): Pt[] => [
    [from, 0],
    ...pts.map(([x, y]) => [x, keep(y)] as Pt),
    [to, 0]
  ]
  return (
    <g>
      <Shape t="up" pts={side((v) => Math.max(0, v))} />
      <Shape t="down" pts={side((v) => Math.min(0, v))} />
      <Level y={0} />
      <Line pts={pts} t={t} thick />
    </g>
  )
}

const Payoff = ({
  legs,
  from,
  to
}: {
  legs: readonly PayoffLeg[]
  from: number
  to: number
}): React.JSX.Element => <Curve f={(p) => payoff(legs, p)} from={from} to={to} />

// Words along the bottom of a pane
const Ticks = ({ y, list }: { y: number; list: readonly number[] }): React.JSX.Element => (
  <g>
    {list.map((x) => (
      <Mark key={x} x={x} y={y} text={String(x)} t="muted" pos="on" />
    ))}
  </g>
)

// ---------- Basics ----------

export function OptionSides(): React.JSX.Element {
  const boxes: Box[] = [
    [4, 20, 175, 104],
    [185, 20, 356, 104],
    [4, 128, 175, 212],
    [185, 128, 356, 212]
  ]
  const list: [string, PayoffLeg, string][] = [
    ['Buy a call', call(100, 3.59), 'Gains when price rises'],
    ['Buy a put', put(100, 3.26), 'Gains when price falls'],
    ['Sell a call', call(100, 3.59, -1), 'Keeps the premium below'],
    ['Sell a put', put(100, 3.26, -1), 'Keeps the premium above']
  ]
  return (
    <Fig
      h={216}
      label="Result at expiry of the four basic positions: calls and puts, bought and sold"
    >
      {list.map(([title, leg, note], i) => (
        <Pane key={title} box={boxes[i]} x={[84, 116]} y={[-17, 17]} title={title}>
          <Payoff legs={[leg]} from={84} to={116} />
          <Mark x={100} y={i < 2 ? -12 : 12} text={note} t="muted" pos="on" />
        </Pane>
      ))}
    </Fig>
  )
}

export function PremiumParts(): React.JSX.Element {
  const value = sample((s) => at(s, 100, 30).price, 85, 115)
  const floor = sample((s) => intrinsic(s, 100, true), 85, 115)
  return (
    <Fig
      h={190}
      label="Premium of a call against the price: intrinsic value, and time value above it"
    >
      <Pane x={[84, 116]} y={[-2.6, 17]}>
        <Shape t="muted" pts={[...floor, [115, 0]]} />
        <Shape t="accent" pts={[...value, ...[...floor].reverse()]} />
        <Line pts={floor} t="muted" />
        <Line pts={value} t="accent" thick />
        <VLine x={100} />
        <Mark x={100} y={-1.6} text="Strike 100" t="muted" pos="on" />
        <Mark x={97} y={8} text="Premium, 30 days left" t="accent" pos="left" strong />
        <Arrow from={[97.2, 7.4]} to={[102.4, 5.4]} t="accent" />
        <Mark x={89.5} y={3} text="Time value" t="accent" pos="on" />
        <Arrow from={[92, 2.7]} to={[98.4, 1.3]} t="accent" />
        <Mark x={110.6} y={3} text="Intrinsic value" t="text" pos="on" />
      </Pane>
    </Fig>
  )
}

export function Moneyness(): React.JSX.Element {
  const row = (y: number, name: string, left: boolean): React.JSX.Element => (
    <g key={name}>
      <Zone
        x={[80, 97]}
        y={[y - 0.55, y + 0.55]}
        t={left ? 'up' : 'muted'}
        label={left ? 'In the money' : 'Out of the money'}
        at="middle"
      />
      <Zone x={[97, 103]} y={[y - 0.55, y + 0.55]} t="accent" label="At" at="middle" />
      <Zone
        x={[103, 120]}
        y={[y - 0.55, y + 0.55]}
        t={left ? 'muted' : 'up'}
        label={left ? 'Out of the money' : 'In the money'}
        at="middle"
      />
      <Mark x={78.6} y={y} text={name} t="text" pos="left" gap={-6} strong />
    </g>
  )
  return (
    <Fig h={120} label="Strikes in, at and out of the money for a call and a put, price at 100">
      <Pane x={[73, 121]} y={[-1, 4]}>
        {row(3, 'Call', true)}
        {row(1.4, 'Put', false)}
        <Ticks y={-0.3} list={[80, 90, 100, 110, 120]} />
        <Mark x={78.6} y={-0.3} text="Strike" t="muted" pos="left" gap={-6} />
      </Pane>
    </Fig>
  )
}

export function CallPayoff(): React.JSX.Element {
  return (
    <Fig h={200} label="Result of a bought call at expiry and today, against the price">
      <Pane x={[84, 116]} y={[-8.5, 13]}>
        <Payoff legs={[call(100, 3.59)]} from={85} to={115} />
        <Line pts={sample((s) => at(s, 100, 30).price - 3.59, 85, 115)} t="warn" dash />
        <Mark x={103.59} y={0} t="up" dot />
        <Arrow from={[106.5, -3.4]} to={[104, -0.6]} t="up" />
        <Mark x={106.4} y={-4.4} text="Breakeven 103.59" t="up" pos="right" gap={-8} />
        <Mark x={92} y={-5.2} text="Max loss 3.59" t="down" pos="on" />
        <Mark x={97} y={5.5} text="Today (dashed)" t="warn" pos="left" gap={-4} />
        <Mark x={97} y={8.3} text="Last day (solid)" t="accent" pos="left" gap={-4} />
        <Ticks y={-7.4} list={[90, 100, 110]} />
      </Pane>
    </Fig>
  )
}

// ---------- Volatility ----------

export function ExpectedMoveCone(): React.JSX.Element {
  const band = (d: number, k: number): number => 100 + k * 100 * 0.3 * Math.sqrt(d / 365)
  const cone = (k: number): Pt[] => [
    ...sample((d) => band(d, k), 0, 30),
    ...sample((d) => band(d, -k), 0, 30).reverse()
  ]
  return (
    <Fig
      h={190}
      label="Range of one and two standard deviations that widens with the square root of time"
    >
      <Pane x={[-1, 40]} y={[76, 122]}>
        <Shape t="accent" pts={cone(2)} />
        <Shape t="accent" pts={cone(1)} />
        <Line pts={sample((d) => band(d, 1), 0, 30)} t="accent" />
        <Line pts={sample((d) => band(d, -1), 0, 30)} t="accent" />
        <Level y={100} x={[0, 30]} />
        <Mark x={30} y={108.6} text="+8.60" t="accent" dot pos="right" strong />
        <Mark x={30} y={91.4} text="−8.60" t="accent" dot pos="right" strong />
        <Mark x={30} y={100} text="Price 100" t="muted" pos="right" />
        <Mark x={7.5} y={104.3} t="accent" dot />
        <Mark x={9} y={115} text="+4.30 at a quarter of the time" t="accent" pos="on" />
        <Mark x={0} y={79} text="Today" t="muted" pos="right" gap={-6} />
        <Mark x={30} y={79} text="30 days" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

export function IvRank(): React.JSX.Element {
  const iv: Pt[] = [
    [0, 26],
    [4, 22],
    [8, 20],
    [12, 25],
    [15, 23],
    [18, 38],
    [20, 60],
    [23, 44],
    [27, 34],
    [31, 37],
    [35, 28],
    [39, 25],
    [43, 30],
    [47, 28],
    [52, 35]
  ]
  return (
    <Fig h={180} label="Implied volatility over a year with its lowest, highest and current value">
      <Pane x={[-1, 66]} y={[10, 70]}>
        <Line pts={iv} t="violet" thick />
        <Level y={60} x={[0, 54]} label="Highest 60%" at="left" />
        <Level y={20} x={[0, 54]} label="Lowest 20%" at="right" place="below" />
        <Mark x={52} y={35} t="violet" dot />
        <Zone x={[56, 59]} y={[20, 60]} t="muted" />
        <Zone x={[56, 59]} y={[20, 35]} t="violet" />
        <Mark x={49.5} y={41} text="Now 35%" t="violet" pos="on" />
        <Mark x={62.8} y={51} text={'IV rank\n37.5'} t="violet" pos="on" strong />
        <Mark x={26} y={13.5} text="52 weeks" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

export function IvCrush(): React.JSX.Element {
  const before = sample((d) => 32 + 48 * Math.exp((d - 20) / 5), 0, 20)
  return (
    <Fig h={175} label="Implied volatility that climbs before results and drops right after">
      <Pane x={[-1, 34]} y={[14, 92]}>
        <VLine x={20.5} t="warn" />
        <Line pts={[...before, [21, 35], [24, 33], [28, 32], [33, 31]]} t="violet" thick />
        <Mark x={20} y={80} t="violet" dot text="80%" pos="left" />
        <Mark x={21} y={35} t="violet" dot />
        <Mark x={21.5} y={43} text="35% the next day" t="violet" pos="right" />
        <Mark x={20.5} y={20} text="Results" t="warn" pos="right" />
        <Mark x={7} y={48} text="Uncertainty is priced in" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

export function SkewCurve(): React.JSX.Element {
  const skew = (k: number): number => 27 - 0.42 * (k - 100) + 0.011 * (k - 100) ** 2
  return (
    <Fig
      h={185}
      label="Implied volatility by strike: higher for low strikes on an index, a smile elsewhere"
    >
      <Pane x={[78, 122]} y={[13, 45]}>
        <Line pts={sample(skew, 80, 120)} t="accent" thick />
        <Line pts={sample((k) => 29 + 0.024 * (k - 100) ** 2, 80, 120)} t="violet" dash />
        <VLine x={100} />
        <Mark x={92} y={skew(92)} t="down" dot />
        <Mark x={91.4} y={skew(92) - 3.6} text="25Δ put 31%" t="down" pos="left" gap={-2} />
        <Mark x={109} y={skew(109)} t="up" dot />
        <Mark x={109} y={skew(109) - 1} text="25Δ call 24%" t="up" pos="below" />
        <Mark x={101} y={42} text="Smile (dashed)" t="violet" pos="right" />
        <Mark x={90} y={38} text="Index skew" t="accent" pos="on" strong />
        <Ticks y={15} list={[80, 90, 100, 110, 120]} />
      </Pane>
    </Fig>
  )
}

export function IvTerm(): React.JSX.Element {
  return (
    <Fig
      h={180}
      label="Implied volatility by expiry: rising in calm times, inverted under stress, with an event bump"
    >
      <Pane x={[-0.4, 7.6]} y={[10, 54]}>
        <Line pts={sample((x) => 50 - 13 * (1 - Math.exp(-x / 2)), 0, 6)} t="down" thick />
        <Line pts={sample((x) => 18 + 7 * (1 - Math.exp(-x / 2.5)), 0, 6)} t="up" thick />
        <Line
          pts={[
            [1, 20.3],
            [2, 29],
            [3, 24.6]
          ]}
          t="warn"
          dash
        />
        <Mark x={2} y={29} t="warn" dot />
        <Mark x={2.1} y={30.2} text="An event before this expiry" t="warn" pos="right" gap={-2} />
        <Mark x={2.2} y={47} text="Stress: the near one is the highest" t="down" pos="right" />
        <Mark x={4.4} y={19} text="Calm: it rises with time" t="up" pos="on" />
        {['1w', '2w', '1m', '2m', '3m', '6m', '1y'].map((name, i) => (
          <Mark key={name} x={i} y={13} text={name} t="muted" pos="on" />
        ))}
      </Pane>
    </Fig>
  )
}

// ---------- Greeks ----------

export function DeltaCurves(): React.JSX.Element {
  return (
    <Fig
      h={205}
      label="Delta of a call and of a put against the price, with 30 days and 2 days left"
    >
      <Pane x={[78, 122]} y={[-1.28, 1.15]}>
        <Level y={0} />
        <Line pts={sample((s) => at(s, 100, 30).delta, 80, 120)} t="up" thick />
        <Line pts={sample((s) => at(s, 100, 2).delta, 80, 120, 160)} t="up" dash />
        <Line pts={sample((s) => at(s, 100, 30, 0.3, false).delta, 80, 120)} t="down" thick />
        <Line pts={sample((s) => at(s, 100, 2, 0.3, false).delta, 80, 120, 160)} t="down" dash />
        <Mark x={100} y={at(100, 100, 30).delta} t="up" dot />
        <Mark x={99} y={0.62} text="0.53 at the strike" t="up" pos="left" gap={2} />
        <Mark x={113} y={0.72} text="Call" t="up" pos="right" strong />
        <Mark x={87} y={-0.72} text="Put" t="down" pos="left" strong />
        <Mark
          x={106}
          y={-0.55}
          text={'Solid: 30 days left\nDashed: 2 days left'}
          t="muted"
          pos="right"
        />
        <Ticks y={-1.17} list={[80, 90, 100, 110, 120]} />
      </Pane>
    </Fig>
  )
}

export function GammaCurves(): React.JSX.Element {
  const list: [number, Tone][] = [
    [30, 'accent'],
    [7, 'warn'],
    [2, 'down']
  ]
  return (
    <Fig h={190} label="Gamma against the price: higher and narrower as the expiry comes">
      <Pane x={[82, 118]} y={[-0.024, 0.2]}>
        {list.map(([d, t]) => (
          <Line key={d} pts={sample((s) => at(s, 100, d).gamma, 83, 117, 160)} t={t} thick />
        ))}
        <Mark x={102.2} y={0.16} text="2 days left: 0.18" t="down" pos="right" />
        <Mark x={103.4} y={0.08} text="7 days: 0.10" t="warn" pos="right" />
        <Mark x={95} y={0.048} text="30 days: 0.05" t="accent" pos="left" gap={6} />
        <Ticks y={-0.014} list={[90, 100, 110]} />
      </Pane>
    </Fig>
  )
}

export function ThetaDecay(): React.JSX.Element {
  const worth =
    (strike: number) =>
    (left: number): number =>
      at(100, strike, Math.max(0.02, -left)).price - intrinsic(100, strike, true)
  return (
    <Fig
      h={190}
      label="Time value that melts as days pass, faster at the end for an option at the money"
    >
      <Pane x={[-62, 9]} y={[-0.75, 6]}>
        <Line pts={sample(worth(100), -60, 0, 160)} t="accent" thick fill />
        <Line pts={sample(worth(110), -60, 0, 160)} t="violet" thick />
        <Mark x={-60} y={5.17} text="5.17" t="accent" dot />
        <Mark x={-30} y={3.59} text="3.59" t="accent" dot />
        <Mark x={-7} y={1.7} text="1.70" t="accent" dot pos="right" />
        <Mark x={-24} y={5} text="At the money" t="accent" pos="right" strong />
        <Mark x={-43} y={0.75} text="Strike 110" t="violet" pos="on" strong />
        {[60, 30, 0].map((d) => (
          <Mark key={d} x={-d} y={-0.42} text={d ? `${d} days` : 'Expiry'} t="muted" pos="on" />
        ))}
      </Pane>
    </Fig>
  )
}

export function VegaCurves(): React.JSX.Element {
  const list: [number, Tone, string][] = [
    [90, 'violet', '90 days: 0.20'],
    [30, 'accent', '30 days: 0.11'],
    [7, 'warn', '7 days: 0.06']
  ]
  return (
    <Fig h={185} label="Vega against the price: higher and wider with more time left">
      <Pane x={[72, 140]} y={[-0.026, 0.235]}>
        {list.map(([d, t, name]) => (
          <g key={d}>
            <Line pts={sample((s) => at(s, 100, d).vega, 73, 127, 120)} t={t} thick />
            <Mark x={100} y={at(100, 100, d).vega} text={name} t={t} />
          </g>
        ))}
        <Ticks y={-0.015} list={[80, 90, 100, 110, 120]} />
      </Pane>
    </Fig>
  )
}

export function RhoColumns(): React.JSX.Element {
  const list: [number, string][] = [
    [30, '1 month'],
    [90, '3 months'],
    [180, '6 months'],
    [365, '1 year'],
    [730, '2 years']
  ]
  return (
    <Fig h={165} label="Rho of a call at the money for each time left">
      <Pane x={[-0.6, 4.6]} y={[-0.11, 1.06]}>
        <Columns data={list.map(([d], i) => [i, at(100, 100, d).rho] as Pt)} width={0.55} />
        {list.map(([d, name], i) => (
          <g key={d}>
            <Mark
              x={i}
              y={at(100, 100, d).rho}
              text={at(100, 100, d).rho.toFixed(2)}
              t="up"
              strong
            />
            <Mark x={i} y={-0.06} text={name} t="muted" pos="on" />
          </g>
        ))}
        <Mark
          x={1.1}
          y={0.75}
          text={'Change of the premium for\none point of interest rate'}
          t="muted"
          pos="on"
        />
      </Pane>
    </Fig>
  )
}

export function VannaCurves(): React.JSX.Element {
  const [low, high] = [0.2, 0.45]
  return (
    <Fig
      h={195}
      label="Delta of a call by strike with low and high volatility: high volatility pulls it toward 0.5"
    >
      <Pane x={[78, 122]} y={[-0.15, 1.1]}>
        <Line pts={sample((k) => at(100, k, 30, low).delta, 80, 120)} t="accent" thick />
        <Line pts={sample((k) => at(100, k, 30, high).delta, 80, 120)} t="warn" thick />
        <Arrow
          from={[110, at(100, 110, 30, low).delta + 0.02]}
          to={[110, at(100, 110, 30, high).delta - 0.03]}
          t="up"
        />
        <Arrow
          from={[90, at(100, 90, 30, low).delta - 0.02]}
          to={[90, at(100, 90, 30, high).delta + 0.03]}
          t="down"
        />
        <Mark x={110.6} y={0.36} text="Vanna above 0" t="up" pos="right" />
        <Mark x={89} y={0.7} text="Vanna below 0" t="down" pos="left" gap={0} />
        <Mark x={102} y={0.9} text="IV 20%" t="accent" pos="right" gap={0} />
        <Mark x={102} y={0.77} text="IV 45%" t="warn" pos="right" gap={0} />
        <Mark x={80} y={0.1} text="Delta of the call, by strike" t="muted" pos="right" gap={-6} />
        <Ticks y={-0.09} list={[80, 90, 100, 110, 120]} />
      </Pane>
    </Fig>
  )
}

export function CharmCurves(): React.JSX.Element {
  const list: [number, Tone, string][] = [
    [95, 'up', 'Strike 95: to 1'],
    [100, 'accent', 'Strike 100: near 0.5'],
    [105, 'down', 'Strike 105: to 0']
  ]
  return (
    <Fig h={190} label="Delta of three calls as days pass, the price staying at 100">
      <Pane x={[-31, 1]} y={[-0.14, 1.14]}>
        {list.map(([k, t]) => (
          <Line
            key={k}
            pts={sample((d) => at(100, k, Math.max(0.05, -d)).delta, -30, 0, 160)}
            t={t}
            thick
          />
        ))}
        <Mark x={-21} y={0.89} text={list[0][2]} t="up" pos="on" />
        <Mark x={-21} y={0.6} text={list[1][2]} t="accent" pos="on" />
        <Mark x={-21} y={0.15} text={list[2][2]} t="down" pos="on" />
        <Mark x={-30} y={-0.07} text="30 days left" t="muted" pos="right" gap={-6} />
        <Mark x={-15} y={-0.07} text="15" t="muted" pos="on" />
        <Mark x={0} y={-0.07} text="Expiry" t="muted" pos="left" gap={-6} />
      </Pane>
    </Fig>
  )
}

// ---------- Pricing ----------

export function ParityPayoff(): React.JSX.Element {
  const [a, b] = columns(2, 170)
  return (
    <Fig
      h={170}
      label="A bought call and a sold put add up to a straight line, like the underlying"
    >
      <Pane box={a} x={[84, 116]} y={[-17, 17]} title="Call bought, put sold">
        <Level y={0} />
        <Line
          pts={[
            [85, 0],
            [100, 0],
            [115, 15]
          ]}
          t="up"
          thick
        />
        <Line
          pts={[
            [85, -15],
            [100, 0],
            [115, 0]
          ]}
          t="warn"
          thick
        />
        <Mark x={101} y={10} text="Call" t="up" pos="on" />
        <Mark x={99.5} y={-10} text="Sold put" t="warn" pos="on" />
      </Pane>
      <Pane box={b} x={[84, 116]} y={[-17, 17]} title="Together">
        <Level y={0} />
        <Line
          pts={[
            [85, -15],
            [115, 15]
          ]}
          t="accent"
          thick
        />
        <Mark x={95} y={10} text={'Price − strike,\nlike the shares'} t="accent" pos="on" />
        <Mark x={106} y={-11} text="Strike 100" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

// ---------- Strategies ----------

export function CoveredCallPayoff(): React.JSX.Element {
  return (
    <Fig
      h={190}
      label="Covered call at expiry: gain capped above the strike, loss below the breakeven"
    >
      <Pane x={[84, 119]} y={[-19, 17]}>
        <Payoff legs={[SHARES, call(105, 1.66, -1)]} from={85} to={118} />
        <Line
          pts={[
            [85, -15],
            [116, 16]
          ]}
          t="muted"
          dash
        />
        <Mark x={105} y={6.66} t="up" dot />
        <Mark x={112} y={3.4} text="Max gain 6.66" t="up" pos="on" />
        <Mark x={98.34} y={0} t="accent" dot />
        <Mark x={99} y={-3.4} text="Breakeven 98.34" t="accent" pos="right" />
        <Mark x={109} y={13.6} text="Shares alone" t="muted" pos="left" />
        <Ticks y={-16.8} list={[90, 100, 105, 110]} />
      </Pane>
    </Fig>
  )
}

export function ProtectivePutPayoff(): React.JSX.Element {
  return (
    <Fig h={190} label="Shares with a protective put at expiry: loss limited below the strike">
      <Pane x={[81, 117]} y={[-21, 17]}>
        <Payoff legs={[SHARES, put(95, 1.33)]} from={82} to={115} />
        <Line
          pts={[
            [82, -18],
            [115, 15]
          ]}
          t="muted"
          dash
        />
        <Mark x={95} y={-6.33} t="down" dot />
        <Mark x={96} y={-7.6} text="Max loss 6.33" t="down" pos="right" />
        <Mark x={101.33} y={0} t="accent" dot />
        <Mark x={102} y={-2.8} text="Breakeven 101.33" t="accent" pos="right" />
        <Mark x={88.6} y={-14} text="Shares alone" t="muted" pos="right" />
        <Ticks y={-18.8} list={[90, 95, 100, 110]} />
      </Pane>
    </Fig>
  )
}

export function VerticalPayoffs(): React.JSX.Element {
  const [a, b] = columns(2, 185)
  return (
    <Fig h={185} label="A call debit spread and a put credit spread at expiry">
      <Pane box={a} x={[93, 117]} y={[-8, 11]} title="Call debit spread">
        <Payoff legs={[call(100, 3.59), call(110, 0.66, -1)]} from={94} to={116} />
        <Mark x={112.6} y={7.07} text="+7.07" t="up" strong />
        <Mark x={97} y={-2.93} text="−2.93" t="down" pos="below" strong />
        <Mark x={102.93} y={0} t="accent" dot />
        <Mark x={104} y={-2} text="102.93" t="accent" pos="right" gap={-4} />
        <Ticks y={-6.9} list={[100, 110]} />
      </Pane>
      <Pane box={b} x={[85, 101]} y={[-8, 11]} title="Put credit spread">
        <Payoff legs={[put(95, 1.33, -1), put(90, 0.4)]} from={86} to={100} />
        <Mark x={97.6} y={0.93} text="+0.93" t="up" strong />
        <Mark x={88} y={-4.07} text="−4.07" t="down" pos="below" strong />
        <Mark x={94.07} y={0} t="accent" dot />
        <Mark x={94.4} y={-2} text="94.07" t="accent" pos="right" gap={-4} />
        <Ticks y={-6.9} list={[90, 95]} />
      </Pane>
    </Fig>
  )
}

export function StraddleStrangle(): React.JSX.Element {
  return (
    <Fig h={200} label="Straddle and strangle at expiry: a V, and a wider and shallower one">
      <Pane x={[81, 119]} y={[-11.5, 13]}>
        <Payoff legs={[call(100, 3.59), put(100, 3.26)]} from={82} to={118} />
        <Line
          pts={sample((p) => payoff([call(105, 1.66), put(95, 1.33)], p), 82, 118, 180)}
          t="violet"
          thick
        />
        <Mark x={100} y={-6.85} text="−6.85" t="accent" dot pos="below" />
        <Mark x={100} y={-2.99} text="−2.99" t="violet" />
        <Mark x={93.15} y={0} t="accent" dot />
        <Mark x={106.85} y={0} t="accent" dot />
        <Mark x={92.01} y={0} t="violet" dot />
        <Mark x={107.99} y={0} t="violet" dot />
        <Mark x={100} y={11} text="Straddle 100" t="accent" pos="on" strong />
        <Mark x={100} y={8} text="Strangle 95 / 105" t="violet" pos="on" strong />
        <Ticks y={-10.3} list={[85, 95, 105, 115]} />
      </Pane>
    </Fig>
  )
}

export function IronCondorPayoff(): React.JSX.Element {
  return (
    <Fig
      h={180}
      label="Iron condor at expiry: a gain between the sold strikes, a limited loss outside"
    >
      <Pane x={[84, 116]} y={[-5.8, 4]}>
        <Payoff
          legs={[put(90, 0.4), put(95, 1.33, -1), call(105, 1.66, -1), call(110, 0.66)]}
          from={85}
          to={115}
        />
        <Mark x={100} y={1.93} text="Max gain 1.93" t="up" strong />
        <Mark x={100} y={-3.07} text="Max loss 3.07 on either side" t="down" pos="on" />
        <Mark x={93.07} y={0} t="accent" dot />
        <Mark x={93.8} y={-0.8} text="93.07" t="accent" pos="right" gap={-2} />
        <Mark x={106.93} y={0} t="accent" dot />
        <Mark x={106.2} y={-0.8} text="106.93" t="accent" pos="left" gap={-2} />
        <Ticks y={-5.1} list={[90, 95, 105, 110]} />
      </Pane>
    </Fig>
  )
}

export function CalendarPayoff(): React.JSX.Element {
  const f = (p: number): number => at(p, 100, 30).price - intrinsic(p, 100, true) - (5.17 - 3.59)
  return (
    <Fig h={180} label="Calendar spread when the near option expires: a tent centred on the strike">
      <Pane x={[81, 119]} y={[-2.9, 3.2]}>
        <Curve f={f} from={82} to={118} />
        <Mark x={100} y={2.01} text="Max gain about 2.01" t="up" dot />
        <Mark x={95.2} y={0} t="accent" dot />
        <Mark x={94.6} y={0.45} text="95.2" t="accent" pos="left" gap={-2} />
        <Mark x={105.9} y={0} t="accent" dot />
        <Mark x={106.5} y={0.45} text="105.9" t="accent" pos="right" gap={-2} />
        <Mark x={100} y={-1.5} text="Loss of 1.58 at most" t="down" pos="on" />
        <Ticks y={-2.5} list={[85, 100, 115]} />
      </Pane>
    </Fig>
  )
}

// ---------- Open interest ----------

export function MaxPain(): React.JSX.Element {
  const book: [strike: number, calls: number, puts: number][] = [
    [95, 100, 500],
    [100, 300, 400],
    [105, 600, 100]
  ]
  const due = (price: number): number =>
    book.reduce(
      (sum, [k, c, p]) => sum + c * intrinsic(price, k, true) + p * intrinsic(price, k, false),
      0
    )
  return (
    <Fig
      h={170}
      label="Total payout of the options for three closing prices: the smallest is max pain"
    >
      <Pane x={[-0.7, 2.7]} y={[-460, 3700]}>
        <Columns
          data={book.map(([k], i) => [i, due(k)] as Pt)}
          tones={(v) => (v[1] === 1000 ? 'accent' : 'muted')}
          width={0.5}
        />
        {book.map(([k], i) => (
          <g key={k}>
            <Mark
              x={i}
              y={due(k)}
              text={due(k).toLocaleString('en-US')}
              t={k === 100 ? 'accent' : 'text'}
              strong
            />
            <Mark x={i} y={-250} text={`Close at ${k}`} t="muted" pos="on" />
          </g>
        ))}
        <Mark x={1} y={1650} text="Max pain" t="accent" pos="on" strong />
      </Pane>
    </Fig>
  )
}

// ---------- Risks ----------

export function SellerResults(): React.JSX.Element {
  // one credit spread a month: +0.93 when it expires worthless, −4.07 at worst
  const results = [1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0].map((win) => (win ? 0.93 : -4.07))
  const total = results.map((_, i) => results.slice(0, i + 1).reduce((a, v) => a + v, 0))
  return (
    <Fig
      h={185}
      label="Twelve monthly trades of a seller: nine small gains, three large losses, a negative total"
    >
      <Pane x={[-0.8, 14.4]} y={[-6.4, 6.2]}>
        <Level y={0} />
        <Columns data={results.map((v, i) => [i, v] as Pt)} width={0.55} />
        <Line pts={total.map((v, i) => [i, v] as Pt)} t="accent" thick />
        <Mark
          x={11}
          y={total[11]}
          text={`Total ${total[11].toFixed(2).replace('-', '−')}`}
          t="accent"
          dot
          pos="right"
        />
        <Mark x={5.5} y={5.3} text="9 wins of 0.93, 3 losses of 4.07" t="text" pos="on" strong />
        <Mark x={5.5} y={-5.7} text="12 trades, 75% of them won" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}
