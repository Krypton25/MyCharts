import { atr } from '../../../../shared/ta'
import {
  Arrow,
  Candles,
  Fig,
  Level,
  Line,
  Mark,
  Pane,
  Text,
  Trade,
  Zone,
  type Tone
} from '../kit/Svg'
import { columns } from '../kit/layout'
import { asCandles, walk, type Bar, type Pt } from '../kit/series'

// ---------- Orders ----------

export function OrderTypes(): React.JSX.Element {
  return (
    <Fig h={215} label="Where limit and stop orders wait around the current price">
      <Pane x={[-1, 45]} y={[4, 100]}>
        <Candles
          bars={walk(
            [
              [0, 44],
              [5, 62],
              [10, 40],
              [15, 58],
              [20, 50]
            ],
            { seed: 111 }
          )}
        />
        <Level
          y={50}
          t="text"
          solid
          x={[20, 44]}
          label="Price now: a market order fills here"
          at="right"
        />
        <Level y={86} t="up" x={[20, 44]} label="Buy stop: buy the break" at="right" />
        <Level y={74} t="down" x={[20, 44]} label="Sell limit: sell higher" at="right" />
        <Level y={28} t="up" x={[20, 44]} label="Buy limit: buy lower" at="right" />
        <Level y={16} t="down" x={[20, 44]} label="Sell stop: get out if it falls" at="right" />
      </Pane>
    </Fig>
  )
}

export function StopLimitGap(): React.JSX.Element {
  const [a, b] = columns(2, 175)
  const before = walk(
    [
      [0, 84],
      [4, 72],
      [7, 78],
      [10, 66]
    ],
    { seed: 113 }
  )
  const after = walk(
    [
      [11, 38],
      [14, 30],
      [16, 35],
      [20, 18]
    ],
    { seed: 115 }
  )
  return (
    <Fig
      h={175}
      label="Price jumps over the stop: the stop order fills lower, the stop-limit order does not fill"
    >
      {(
        [
          [a, 'Stop order', 'Filled, lower than planned', 'up'],
          [b, 'Stop-limit order', 'Not filled: still in', 'down']
        ] as const
      ).map(([box, title, note, t]) => (
        <Pane key={title} box={box} x={[-1, 21]} y={[4, 100]} title={title}>
          <Level y={58} t="down" label="Stop" at="right" />
          {t === 'down' && <Level y={53} t="warn" label="Limit" at="right" place="below" />}
          <Candles bars={[...before, ...after]} />
          {t === 'up' && <Mark x={11} y={38} text="Fill" dot t="accent" pos="left" />}
          <Mark x={10} y={10} text={note} t={t} pos="on" />
        </Pane>
      ))}
    </Fig>
  )
}

// ---------- Entries ----------

export function EntryTiming(): React.JSX.Element {
  return (
    <Fig h={195} label="Entering at the touch of the support or after the confirmation">
      <Pane x={[-1, 39]} y={[4, 100]}>
        <Zone y={[30, 36]} t="up" label="Support" at="left" place="below" />
        <Candles
          bars={walk(
            [
              [0, 60],
              [4, 32],
              [10, 74],
              [18, 31],
              [23, 54],
              [26, 47],
              [32, 80],
              [34, 74],
              [38, 90]
            ],
            { seed: 117, noise: 0.35 }
          )}
        />
        <Mark x={18} y={32} dot t="warn" />
        <Mark
          x={38}
          y={22}
          text="1. At the touch: better price, less proof"
          t="warn"
          pos="left"
          gap={-6}
        />
        <Level y={55} x={[23, 38]} t="accent" />
        <Mark x={38} y={51} text="2. Confirmed" t="accent" pos="left" gap={-6} />
      </Pane>
    </Fig>
  )
}

export function ScalingIn(): React.JSX.Element {
  const [a, b] = columns(2, 185)
  return (
    <Fig h={185} label="Adding to a winning position, or adding to a losing one">
      <Pane box={a} x={[-1, 31]} y={[2, 100]} title="Adding as it works" mark="good">
        <Candles
          bars={walk(
            [
              [0, 24],
              [5, 44],
              [9, 36],
              [16, 64],
              [20, 54],
              [30, 90]
            ],
            { seed: 119 }
          )}
        />
        <Mark x={11} y={33} text="+ half" t="up" pos="below" strong />
        <Mark x={22} y={52} text="+ half" t="up" pos="below" strong />
        <Mark x={17} y={10} text="Planned, stop raised" t="muted" pos="on" />
      </Pane>
      <Pane box={b} x={[-1, 31]} y={[2, 100]} title="Averaging down" mark="bad">
        <Candles
          bars={walk(
            [
              [0, 84],
              [6, 60],
              [9, 70],
              [16, 42],
              [19, 50],
              [30, 14]
            ],
            { seed: 121 }
          )}
        />
        <Mark x={8} y={74} text="+1" t="down" strong />
        <Mark x={18} y={54} text="+2" t="down" strong />
        <Mark x={26} y={33} text="+4" t="down" strong pos="right" />
        <Mark x={19} y={92} text="Larger as it fails" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

// ---------- Stops ----------

const stopBars = walk(
  [
    [0, 58],
    [5, 84],
    [12, 50],
    [18, 78],
    [24, 62],
    [27, 70]
  ],
  { seed: 123, noise: 0.4 }
)

export function StopPlacements(): React.JSX.Element {
  const entry = 70
  const range = atr(asCandles(stopBars), 14)
  const last = range[range.length - 1] ?? 6
  const stops: [number, string, Tone][] = [
    [entry * 0.96, 'Percent: 4%, inside the noise', 'warn'],
    [entry - 2 * last, 'Volatility: 2 × ATR', 'accent'],
    [47.5, 'Structure: under the swing low', 'up']
  ]
  return (
    <Fig h={215} label="Three stops for the same entry: percent, volatility and structure">
      <Pane x={[-1, 53]} y={[34, 92]}>
        <Candles bars={stopBars} />
        <Level y={entry} x={[27, 52]} t="text" solid label="Entry" />
        {stops.map(([y, label, t]) => (
          <Level key={label} y={y} x={[27, 52]} t={t} solid label={label} place="below" />
        ))}
        <Level y={50} x={[12, 27]} t="muted" />
        <Mark x={12} y={50} text="Swing low" t="muted" pos="below" />
      </Pane>
    </Fig>
  )
}

export function MovedStop(): React.JSX.Element {
  const [a, b] = columns(2, 200)
  const bars = walk(
    [
      [0, 78],
      [4, 88],
      [8, 80],
      [13, 62],
      [16, 68],
      [22, 44],
      [25, 50],
      [30, 24]
    ],
    { seed: 125, noise: 0.35 }
  )
  const exit = bars.find((x) => x.x > 8 && x.l <= 68)?.x ?? 12
  return (
    <Fig h={200} label="A stop left in place loses 1R, a stop moved twice loses 4R">
      <Pane box={a} x={[-1, 31]} y={[8, 100]} title="Stop respected" mark="good">
        <Candles bars={bars} />
        <Level y={80} x={[8, 30]} t="accent" solid label="Entry" />
        <Level y={68} x={[8, 30]} t="down" solid label="Stop" />
        <Mark x={exit} y={68} dot t="down" />
        <Mark x={9} y={22} text="Loss: −1R" t="up" strong pos="on" />
      </Pane>
      <Pane box={b} x={[-1, 31]} y={[8, 100]} title="Stop moved" mark="bad">
        <Candles bars={bars} />
        <Level y={80} x={[8, 30]} t="accent" solid label="Entry" />
        <Level y={68} x={[8, 13]} t="down" solid />
        <Level y={56} x={[13, 19]} t="down" solid />
        <Level y={32} x={[19, 30]} t="down" solid />
        <Arrow from={[13, 67]} to={[13, 57.5]} t="down" />
        <Arrow from={[19, 55]} to={[19, 33.5]} t="down" />
        <Mark x={9} y={22} text="Loss: −4R" t="down" strong pos="on" />
      </Pane>
    </Fig>
  )
}

// ---------- Targets ----------

export function TargetTypes(): React.JSX.Element {
  return (
    <Fig h={205} label="Targets from a multiple of the risk and from a resistance">
      <Pane x={[-1, 53]} y={[14, 104]}>
        <Zone y={[84, 90]} t="down" label="Resistance" at="left" place="above" />
        <Trade
          x={[24, 52]}
          entry={50}
          stop={36}
          targets={[78, 83]}
          names={{ stop: 'Stop: −1R', targets: ['', 'Just before the resistance: 2.4R'] }}
        />
        <Mark x={52} y={74} text="Fixed multiple: 2R" t="up" pos="left" gap={-2} />
        <Candles
          bars={walk(
            [
              [0, 62],
              [5, 87],
              [11, 52],
              [15, 66],
              [21, 40],
              [24, 50],
              [28, 46],
              [36, 72],
              [39, 64],
              [46, 86]
            ],
            { seed: 127 }
          )}
        />
      </Pane>
    </Fig>
  )
}

// ---------- Management ----------

// Stop that follows the highs at a distance and never comes down; stops at the bar that touches it
function trail(
  bars: readonly Bar[],
  distance: (i: number) => number
): { pts: Pt[]; exit: Pt | null } {
  const pts: Pt[] = []
  let stop = -Infinity
  for (let i = 0; i < bars.length; i++) {
    if (bars[i].l <= stop) return { pts: [...pts, [bars[i].x, stop]], exit: [bars[i].x, stop] }
    stop = Math.max(stop, bars[i].h - distance(i))
    pts.push([bars[i].x, stop])
  }
  return { pts, exit: null }
}

export function TrailingStops(): React.JSX.Element {
  const all = walk(
    [
      [-14, 22],
      [-9, 12],
      [-4, 22],
      [0, 18],
      [6, 38],
      [9, 29],
      [17, 62],
      [21, 48],
      [31, 92],
      [36, 74],
      [40, 82],
      [48, 40]
    ],
    { seed: 129, noise: 0.45 }
  )
  const range = atr(asCandles(all), 10)
  const from = all.findIndex((x) => x.x === 0)
  const bars = all.slice(from)
  const fixed = trail(bars, () => 7)
  const wide = trail(bars, (i) => 4 * (range[from + i] ?? 5))
  return (
    <Fig
      h={230}
      label="A tight fixed trailing stop exits on the first pullback, an ATR one stays longer"
    >
      <Pane x={[-1, 49]} y={[0, 104]}>
        <Candles bars={bars} dim />
        <Line pts={fixed.pts} t="warn" thick />
        <Line pts={wide.pts} t="accent" thick />
        {fixed.exit && (
          <Mark
            x={fixed.exit[0]}
            y={fixed.exit[1]}
            dot
            t="warn"
            text="Fixed: out early"
            pos="above"
            gap={34}
          />
        )}
        {wide.exit && (
          <Mark
            x={wide.exit[0]}
            y={wide.exit[1]}
            dot
            t="accent"
            text="4 × ATR: out here"
            pos="below"
            gap={6}
          />
        )}
      </Pane>
    </Fig>
  )
}

export function PartialExits(): React.JSX.Element {
  return (
    <Fig h={225} label="Two partial exits, with the stop raised to the entry then higher">
      <Pane x={[-1, 53]} y={[26, 108]}>
        <Trade
          x={[10, 52]}
          entry={50}
          stop={38}
          targets={[62, 74]}
          names={{ stop: 'Initial stop', targets: ['TP1 at 1R: sell 1/3', 'TP2 at 2R: sell 1/3'] }}
        />
        <Candles
          bars={walk(
            [
              [0, 34],
              [5, 48],
              [8, 42],
              [10, 50],
              [15, 64],
              [19, 55],
              [26, 77],
              [30, 68],
              [37, 98],
              [41, 84]
            ],
            { seed: 131 }
          )}
        />
        <Line
          t="down"
          thick
          pts={[
            [10, 38],
            [15, 38],
            [15, 50],
            [26, 50],
            [26, 64],
            [33, 64],
            [33, 86],
            [41, 86]
          ]}
        />
        <Mark x={41} y={86} dot t="accent" text="Last 1/3: trailed" pos="right" gap={3} />
        <Mark x={15} y={32} text="Stop raised step by step" t="down" pos="right" />
      </Pane>
    </Fig>
  )
}

// ---------- Costs ----------

export function BookDepth(): React.JSX.Element {
  const asks: [number, number][] = [
    [100.02, 100],
    [100.04, 200],
    [100.07, 300]
  ]
  const bids: [number, number][] = [
    [99.98, 150],
    [99.95, 250],
    [99.93, 300]
  ]
  const row = 16
  return (
    <Fig h={150} label="An order book: a market buy of 400 units takes three price levels">
      <Pane x={[0, 360]} y={[0, 150]} frame={false}>
        {[...asks].reverse().map(([price, n], i) => (
          <g key={price}>
            <rect
              className="edu-zone edu-t-down"
              x={90}
              y={12 + i * row}
              width={n * 0.55}
              height={row - 3}
            />
            <Text x={84} y={22 + i * row} text={price.toFixed(2)} t="down" anchor="end" />
            <Text x={95} y={22 + i * row} text={String(n)} t="text" anchor="start" />
          </g>
        ))}
        <Text x={84} y={75} text="Spread 0.04" t="muted" anchor="end" />
        {bids.map(([price, n], i) => (
          <g key={price}>
            <rect
              className="edu-zone edu-t-up"
              x={90}
              y={84 + i * row}
              width={n * 0.55}
              height={row - 3}
            />
            <Text x={84} y={94 + i * row} text={price.toFixed(2)} t="up" anchor="end" />
            <Text x={95} y={94 + i * row} text={String(n)} t="text" anchor="start" />
          </g>
        ))}
        <Text x={270} y={22} text="Asks: sellers" t="down" anchor="start" />
        <Text x={270} y={126} text="Bids: buyers" t="up" anchor="start" />
        <Text
          x={270}
          y={66}
          text={'Buy 400 at market:\naverage 100.0425'}
          t="accent"
          anchor="start"
        />
      </Pane>
    </Fig>
  )
}
