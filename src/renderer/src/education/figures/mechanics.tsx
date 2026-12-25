import {
  Arrow,
  Candles,
  Card,
  Columns,
  Fig,
  Level,
  Line,
  Mark,
  Pane,
  VLine,
  Volume,
  Zone
} from '../kit/Svg'
import { columns, type Box } from '../kit/layout'
import { sample, walk, type Pt } from '../kit/series'

// Market > Market mechanics: order book, market makers, option hedging, short selling

// ---------- Liquidity ----------

const ASKS: Pt[] = [
  [51, 3],
  [52, 5],
  [53, 4],
  [54, 7]
]
const BIDS: Pt[] = [
  [49, 4],
  [48, 3],
  [47, 6],
  [46, 8]
]

export function OrderBookSides(): React.JSX.Element {
  return (
    <Fig
      h={180}
      label="An order book: sellers waiting above, buyers waiting below, the spread between"
    >
      <Pane x={[0, 20]} y={[45.3, 54.7]}>
        {ASKS.map(([p, size]) => (
          <Zone key={p} x={[3, 3 + size]} y={[p - 0.38, p + 0.38]} t="down" />
        ))}
        {BIDS.map(([p, size]) => (
          <Zone key={p} x={[3, 3 + size]} y={[p - 0.38, p + 0.38]} t="up" />
        ))}
        {[...ASKS, ...BIDS].map(([p]) => (
          <Mark key={p} x={2.7} y={p} text={`${p}`} t="muted" pos="left" gap={-4} />
        ))}
        <Mark x={12.2} y={53} text="Asks: sellers who wait" t="down" pos="right" gap={-4} />
        <Mark x={12.2} y={47} text="Bids: buyers who wait" t="up" pos="right" gap={-4} />
        <Mark x={3} y={50} text="Spread" t="warn" pos="right" gap={-4} strong />
        <Arrow from={[11.8, 51]} to={[6.4, 51]} t="accent" />
        <Mark x={12.2} y={51} text="A market buy takes the ask" t="accent" pos="right" gap={-4} />
        <Arrow from={[11.8, 49]} to={[7.4, 49]} t="accent" />
        <Mark x={12.2} y={49} text="A market sell takes the bid" t="accent" pos="right" gap={-4} />
      </Pane>
    </Fig>
  )
}

const stairs = (values: readonly number[], shift: number): Pt[] =>
  values.flatMap((v, i) => [[i, v + shift] as Pt, [i + 1, v + shift] as Pt])

function Quotes({ mids, half }: { mids: readonly number[]; half: number }): React.JSX.Element {
  return (
    <>
      <Line pts={stairs(mids, half)} t="down" />
      <Line pts={stairs(mids, -half)} t="up" />
    </>
  )
}

export function MakerSpread(): React.JSX.Element {
  const [a, b] = columns(2, 170)
  const flat = Array.from({ length: 8 }, () => 60)
  const fall = [72, 72, 66, 60, 53, 46, 39, 32]
  return (
    <Fig
      h={170}
      label="A market maker earns the spread when both sides come, and loses when only sellers come"
    >
      <Pane box={a} x={[-0.3, 8.3]} y={[10, 100]} title="Both sides come" mark="good">
        <Quotes mids={flat} half={8} />
        {flat.map((m, i) => (
          <Mark key={i} x={i + 0.5} y={i % 2 ? m + 8 : m - 8} t={i % 2 ? 'down' : 'up'} dot />
        ))}
        <Mark x={4} y={76} text="Sells at the ask" t="down" pos="on" />
        <Mark x={4} y={40} text="Buys at the bid" t="up" pos="on" />
        <Mark x={4} y={18} text="Earns the spread each time" t="muted" pos="on" />
      </Pane>
      <Pane box={b} x={[-0.3, 8.3]} y={[10, 100]} title="Only sellers come" mark="bad">
        <Quotes mids={fall} half={8} />
        {fall.map((m, i) => (
          <Mark key={i} x={i + 0.5} y={m - 8} t="up" dot />
        ))}
        <Mark x={5.4} y={88} text="Buys all the way down" t="up" pos="on" />
        <Mark x={2.7} y={18} text="Holds a losing stock" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

export function InventorySkew(): React.JSX.Element {
  const mids = [70, 70, 70, 62, 58, 58, 64, 70, 70]
  const held = [0, 0, 2, 5, 6, 5, 2, 0, 0]
  return (
    <Fig h={190} label="Quotes that move down while the market maker holds too many shares">
      <Pane x={[-0.3, 12]} y={[0, 100]} box={[4, 4, 356, 128]}>
        <Level y={70} x={[0, 9]} t="muted" />
        <Quotes mids={mids} half={14} />
        <Mark x={9} y={86} text="Ask" t="down" pos="right" />
        <Mark x={9} y={70} text="Fair value" t="muted" pos="right" />
        <Mark x={9} y={54} text="Bid" t="up" pos="right" />
        <Mark
          x={4.6}
          y={24}
          text="Both quotes lower: attracts buyers, discourages sellers"
          pos="on"
        />
      </Pane>
      <Pane x={[-0.3, 12]} y={[0, 7]} box={[4, 134, 356, 186]}>
        <Columns data={held.map((v, i) => [i + 0.5, v] as Pt)} tones={() => 'violet'} />
        <Mark x={9} y={3.5} text="Shares held" t="violet" pos="right" />
      </Pane>
    </Fig>
  )
}

// ---------- Stops ----------

export function StopRun(): React.JSX.Element {
  const bars = walk(
    [
      [0, 78],
      [5, 45],
      [10, 68],
      [15, 45],
      [19, 60],
      [23, 30]
    ],
    { seed: 21, noise: 0.3 }
  )
  return (
    <Fig h={195} label="Stops triggered below two equal lows, then two possible follow-ups">
      <Pane x={[-1, 42]} y={[-2, 90]}>
        <Zone x={[4, 40]} y={[33, 43]} t="warn" label="Stops of the buyers" at="right" />
        <Level x={[4, 40]} y={45} t="muted" label="Equal lows" />
        <Candles bars={bars} />
        <Line
          pts={[
            [23, 31],
            [27, 47],
            [30, 56],
            [35, 80]
          ]}
          t="up"
          dash
        />
        <Line
          pts={[
            [23, 31],
            [27, 21],
            [30, 24],
            [35, 5]
          ]}
          t="down"
          dash
        />
        <Mark x={33.5} y={76} text="Buyers absorb: a sweep" t="up" pos="left" />
        <Mark x={32} y={5} text="More stops below: a cascade" t="down" pos="left" />
      </Pane>
    </Fig>
  )
}

// ---------- Option hedging ----------

const callDelta = (price: number): number => 1 / (1 + Math.exp(-(price - 101.34) * 0.1212))

export function DeltaHedge(): React.JSX.Element {
  return (
    <Fig h={190} label="The delta of a call rises with the price, so the hedge must grow">
      <Pane x={[78, 126]} y={[-0.08, 1.08]}>
        <Line pts={sample(callDelta, 79, 125)} t="accent" thick />
        <Level y={1} t="muted" label="Delta 1: moves like the share" at="left" place="below" />
        <Mark x={98} y={0.4} t="up" dot />
        <Mark x={97.5} y={0.52} text="Price 98, delta 0.40: 400 shares" t="up" pos="left" />
        <Mark x={103} y={0.55} text="Price 103, delta 0.55: 550 shares" t="up" dot pos="right" />
        <Arrow from={[103, 0.4]} to={[103, 0.52]} t="up" />
        <Mark x={103} y={0.33} text="Buy 150 more" t="up" pos="right" gap={-4} strong />
        <Mark x={124} y={0.02} text="10 calls sold, 100 shares each" t="muted" pos="left" />
      </Pane>
    </Fig>
  )
}

export function GammaSigns(): React.JSX.Element {
  const [a, b] = columns(2, 180)
  return (
    <Fig
      h={180}
      label="Calm swings when dealers are long gamma, wide swings when they are short gamma"
    >
      <Pane box={a} x={[-1, 31]} y={[0, 100]} title="Dealers long gamma">
        <Level y={52} t="accent" />
        <Candles
          bars={walk(
            [
              [0, 50],
              [4, 58],
              [9, 46],
              [14, 57],
              [19, 47],
              [24, 56],
              [30, 51]
            ],
            { seed: 9, noise: 0.35 }
          )}
        />
        <Mark x={15} y={84} text="They sell the rises" t="down" pos="on" />
        <Mark x={15} y={18} text="They buy the dips" t="up" pos="on" />
      </Pane>
      <Pane box={b} x={[-1, 31]} y={[0, 100]} title="Dealers short gamma">
        <Candles
          bars={walk(
            [
              [0, 50],
              [4, 68],
              [10, 30],
              [16, 76],
              [24, 20],
              [30, 38]
            ],
            { seed: 9, noise: 0.35 }
          )}
        />
        <Mark x={9} y={92} text="They buy the rises" t="up" pos="on" />
        <Mark x={12} y={8} text="They sell the dips" t="down" pos="on" />
      </Pane>
    </Fig>
  )
}

export function ExpiryPin(): React.JSX.Element {
  return (
    <Fig h={165} label="Price that swings less and less around a strike as expiry comes">
      <Pane x={[-1, 46]} y={[8, 92]}>
        <Level y={50} t="accent" label="Busy strike" at="left" place="below" />
        <VLine x={39} t="warn" />
        <Candles
          bars={walk(
            [
              [0, 84],
              [6, 62],
              [10, 74],
              [16, 38],
              [22, 60],
              [27, 45],
              [31, 54],
              [35, 48],
              [39, 50]
            ],
            { seed: 12, noise: 0.3 }
          )}
        />
        <Mark x={39} y={84} text="Expiry" t="warn" pos="right" />
      </Pane>
    </Fig>
  )
}

interface Step {
  title: string
  text: string
}

function Loop({
  steps,
  label
}: {
  steps: readonly [Step, Step, Step, Step]
  label: string
}): React.JSX.Element {
  const boxes: Box[] = [
    [6, 8, 162, 62],
    [198, 8, 354, 62],
    [198, 98, 354, 152],
    [6, 98, 162, 152]
  ]
  return (
    <Fig h={160} label={label}>
      {steps.map((s, i) => (
        <Card
          key={s.title}
          box={boxes[i]}
          title={`${i + 1}. ${s.title}`}
          text={s.text}
          t="accent"
        />
      ))}
      <Arrow pixels from={[166, 35]} to={[194, 35]} t="muted" />
      <Arrow pixels from={[276, 66]} to={[276, 94]} t="muted" />
      <Arrow pixels from={[194, 125]} to={[166, 125]} t="muted" />
      <Arrow pixels from={[84, 94]} to={[84, 66]} t="muted" />
    </Fig>
  )
}

export function GammaSqueezeLoop(): React.JSX.Element {
  return (
    <Loop
      label="The loop of a gamma squeeze"
      steps={[
        { title: 'Many calls are bought', text: 'short-dated,\nstrikes above the price' },
        { title: 'Dealers sold them', text: 'so they are\nshort gamma' },
        { title: 'They buy shares', text: 'to stay hedged' },
        { title: 'Price rises', text: 'the delta of the calls\nrises with it' }
      ]}
    />
  )
}

export function GexMap(): React.JSX.Element {
  const bands: { y: [number, number]; t: 'up' | 'down' }[] = [
    { y: [80, 86], t: 'up' },
    { y: [80, 86], t: 'up' },
    { y: [80, 86], t: 'up' },
    { y: [69, 74], t: 'up' },
    { y: [69, 74], t: 'up' },
    { y: [58, 62], t: 'up' },
    { y: [34, 38], t: 'down' },
    { y: [22, 27], t: 'down' },
    { y: [22, 27], t: 'down' },
    { y: [10, 16], t: 'down' },
    { y: [10, 16], t: 'down' },
    { y: [10, 16], t: 'down' }
  ]
  return (
    <Fig
      h={200}
      label="A gamma exposure map: positive bands above, negative bands below, the walls and the zero line"
    >
      <Pane x={[-1, 46]} y={[4, 98]}>
        {bands.map((b, i) => (
          <Zone key={i} y={b.y} t={b.t} />
        ))}
        <Level y={48} t="warn" label="Zero gamma" />
        <Candles
          bars={walk(
            [
              [0, 60],
              [5, 78],
              [10, 66],
              [15, 80],
              [21, 58],
              [24, 64],
              [30, 18],
              [33, 34]
            ],
            { seed: 17, noise: 0.35 }
          )}
        />
        <Mark x={45.6} y={83} text="Call wall" t="up" pos="left" gap={-4} strong />
        <Mark x={45.6} y={13} text="Put wall" t="down" pos="left" gap={-4} strong />
        <Mark x={45.6} y={65.5} text="Moves damped" t="muted" pos="left" gap={-4} />
        <Mark x={45.6} y={30.5} text="Moves amplified" t="muted" pos="left" gap={-4} />
      </Pane>
    </Fig>
  )
}

// ---------- Short selling ----------

export function ShortSqueeze(): React.JSX.Element {
  const bars = walk(
    [
      [0, 30],
      [6, 18],
      [11, 26],
      [14, 20],
      [18, 40],
      [20, 36],
      [25, 90],
      [28, 72],
      [30, 80],
      [38, 40]
    ],
    {
      seed: 8,
      noise: 0.3,
      volume: [
        [0, 0.2],
        [14, 0.2],
        [18, 0.6],
        [25, 1],
        [30, 0.6],
        [38, 0.25]
      ]
    }
  )
  return (
    <Fig h={200} label="A short squeeze: a rise that forces short sellers to buy, then a fall">
      <Pane x={[-1, 40]} y={[-14, 104]}>
        <Candles bars={bars} />
        <Volume bars={bars} share={0.2} highlight={[21, 22, 23, 24, 25]} />
        <Mark x={7} y={52} text="Many shares sold short" t="muted" pos="on" />
        <Mark x={16.5} y={62} text="First losses" t="warn" pos="left" gap={-10} />
        <Mark x={21.5} y={82} text="Forced buying" t="up" pos="left" strong />
        <Mark x={33} y={92} text="No one left to cover" t="down" pos="on" />
      </Pane>
    </Fig>
  )
}

export function ShortDataDelay(): React.JSX.Element {
  const days: { x: number; name: string; text: string; low?: boolean }[] = [
    { x: 0, name: 'Nov 13', text: 'positions\ncounted' },
    { x: 11, name: 'Nov 24', text: 'figure\npublished' },
    { x: 17, name: 'Nov 30', text: 'counted\nagain' },
    { x: 26, name: 'Dec 9', text: 'next figure\npublished' }
  ]
  return (
    <Fig
      h={150}
      label="Short interest counted on November 13 is published on November 24 and stays the latest until December 9"
    >
      <Pane x={[-3, 29]} y={[0, 100]}>
        <Line
          pts={[
            [-2, 50],
            [28, 50]
          ]}
          t="muted"
        />
        <Zone x={[0, 11]} y={[44, 56]} t="warn" />
        <Zone x={[11, 26]} y={[44, 56]} t="accent" />
        {days.map((d) => (
          <g key={d.name}>
            <Mark x={d.x} y={50} dot t="text" />
            <Mark x={d.x} y={60} text={d.name} strong />
            <Mark x={d.x} y={40} text={d.text} t="muted" pos="below" />
          </g>
        ))}
        <Mark x={5.5} y={84} text="Not public yet" t="warn" pos="on" />
        <Mark x={18.5} y={84} text="Latest known: 11 to 25 days old" t="accent" pos="on" />
      </Pane>
    </Fig>
  )
}
