import { afterLosses, breakevenRate, recovery, ruinChance } from '../calc'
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
  Shape,
  Trade,
  Zone,
  type Tone
} from '../kit/Svg'
import { columns } from '../kit/layout'
import { sample, walk, type Pt } from '../kit/series'

const pct = (v: number, digits = 0): string => `${(v * 100).toFixed(digits)}%`

// ---------- Sizing ----------

export function SizeSteps(): React.JSX.Element {
  const steps: [string, string, Tone][] = [
    ['Capital 10,000', '× risk 1%', 'accent'],
    ['100 at risk', '÷ stop distance 2.00', 'down'],
    ['50 units', '× entry 50.00', 'up'],
    ['Position 2,500', '= 25% of the capital', 'violet']
  ]
  return (
    <Fig h={150} label="From the capital and the risk to the number of units">
      {steps.map(([title, text, t], i) => {
        const [col, row] = [i % 2, Math.floor(i / 2)]
        return (
          <Card
            key={title}
            box={[6 + col * 190, 8 + row * 74, 164 + col * 190, 62 + row * 74]}
            title={title}
            text={text}
            t={t}
          />
        )
      })}
      <Arrow pixels from={[168, 35]} to={[192, 35]} t="muted" />
      <Arrow pixels from={[275, 64]} to={[90, 80]} t="muted" />
      <Arrow pixels from={[168, 109]} to={[192, 109]} t="muted" />
    </Fig>
  )
}

export function StopVsSize(): React.JSX.Element {
  const [a, b] = columns(2, 190)
  const bars = walk(
    [
      [0, 47.2],
      [4, 51.6],
      [8, 48.6],
      [11, 50.6],
      [14, 49.2],
      [17, 50]
    ],
    { seed: 105, noise: 0.4 }
  )
  return (
    <Fig
      h={190}
      label="A close stop with a large size and a distant stop with a small size risk the same amount"
    >
      {(
        [
          [a, 'Stop 1.00 away', 49, '100 units'],
          [b, 'Stop 4.00 away', 46, '25 units']
        ] as const
      ).map(([box, title, stop, units]) => (
        <Pane key={title} box={box} x={[-1, 29]} y={[44.6, 54.4]} title={title}>
          <Trade x={[18, 28.5]} entry={50} stop={stop} targets={[]} />
          <Candles bars={bars} />
          <Mark x={14} y={53.7} text={units} t="accent" strong pos="on" />
          <Mark x={9} y={45.2} text="Loss at the stop: 100" t="down" pos="on" />
        </Pane>
      ))}
    </Fig>
  )
}

// ---------- Reward ----------

export function RMultiples(): React.JSX.Element {
  return (
    <Fig h={205} label="Profit and loss counted in R, the distance from the entry to the stop">
      <Pane x={[-1, 45]} y={[88, 118]}>
        <Trade
          x={[14, 44]}
          entry={100}
          stop={95}
          targets={[105, 110, 115]}
          names={{
            entry: 'Entry 100',
            stop: 'Stop 95 = −1R',
            targets: ['105 = +1R', '110 = +2R', '115 = +3R']
          }}
        />
        <Candles
          bars={walk(
            [
              [0, 92],
              [5, 99],
              [9, 95.6],
              [14, 100],
              [17, 97.5],
              [23, 106],
              [26, 103],
              [33, 111]
            ],
            { seed: 107 }
          )}
        />
      </Pane>
    </Fig>
  )
}

export function BreakevenCurve(): React.JSX.Element {
  return (
    <Fig h={200} label="Win rate needed to break even for each reward to risk ratio">
      <Pane x={[-0.25, 5.2]} y={[-10, 86]}>
        <Shape
          t="up"
          pts={[[0.3, 86], [5.2, 86], ...sample((x) => breakevenRate(x) * 100, 0.3, 5.2).reverse()]}
        />
        <Line pts={sample((x) => breakevenRate(x) * 100, 0.3, 5.2)} t="accent" thick />
        {[1, 2, 3, 4].map((r) => (
          <g key={r}>
            <Mark
              x={r}
              y={breakevenRate(r) * 100}
              dot
              text={pct(breakevenRate(r), r === 2 ? 1 : 0)}
              t="accent"
            />
            <Mark x={r} y={-6} text={`${r}R`} t="muted" pos="on" />
          </g>
        ))}
        <Mark x={3.3} y={66} text="Profitable above the curve" t="up" pos="on" />
        <Mark x={0.75} y={12} text="Losing below" t="down" pos="on" />
        <Level y={0} />
      </Pane>
    </Fig>
  )
}

// ---------- Leverage ----------

export function LiquidationMoves(): React.JSX.Element {
  const list = [2, 5, 10, 20, 50]
  return (
    <Fig h={165} label="Adverse move that wipes out the margin at each leverage">
      <Pane x={[-0.6, 4.6]} y={[-9, 60]}>
        <Columns data={list.map((l, i) => [i, 100 / l] as Pt)} tones={() => 'down'} width={0.6} />
        {list.map((l, i) => (
          <g key={l}>
            <Mark x={i} y={100 / l} text={`−${100 / l}%`} t="down" strong />
            <Mark x={i} y={-5} text={`${l}×`} t="muted" pos="on" />
          </g>
        ))}
        <Mark
          x={3}
          y={50}
          text={'Move against you that\nuses up the whole margin'}
          t="muted"
          pos="on"
        />
      </Pane>
    </Fig>
  )
}

// ---------- Portfolio ----------

export function Correlation(): React.JSX.Element {
  const [a, b] = columns(2, 185)
  const wave = (x: number): number => 14 * Math.sin(x / 4.2) + 5 * Math.sin(x / 1.7)
  const together: [Tone, (x: number) => number][] = [
    ['accent', (x) => 62 + x * -1.1 + wave(x)],
    ['warn', (x) => 54 + x * -1.1 + wave(x) * 0.85 + 2 * Math.sin(x)],
    ['violet', (x) => 46 + x * -1.1 + wave(x) * 1.1 + 2 * Math.cos(x * 1.3)]
  ]
  const apart: [Tone, (x: number) => number][] = [
    ['accent', (x) => 62 - x * 0.9 + wave(x)],
    ['warn', (x) => 48 + x * 0.5 + 9 * Math.sin(x / 3 + 2.4) + 3 * Math.sin(x)],
    ['violet', (x) => 38 + x * 0.2 - wave(x) * 0.7 + 2 * Math.cos(x * 1.3)]
  ]
  return (
    <Fig
      h={185}
      label="Correlated positions fall together, diversified ones partly offset each other"
    >
      {(
        [
          [a, 'Correlated', together, 'Three positions, one bet', 'bad'],
          [b, 'Diversified', apart, 'Losses partly offset', 'good']
        ] as const
      ).map(([box, title, lines, note, mark]) => (
        <Pane key={title} box={box} x={[0, 30]} y={[-8, 100]} title={title} mark={mark}>
          {lines.map(([t, f]) => (
            <Line key={t} pts={sample(f, 0, 30)} t={t} thick />
          ))}
          <Mark x={15} y={92} text={note} t="muted" pos="on" />
        </Pane>
      ))}
    </Fig>
  )
}

// ---------- Drawdown ----------

export function DrawdownAnatomy(): React.JSX.Element {
  const equity: Pt[] = [
    [0, 80],
    [6, 92],
    [9, 88],
    [16, 120],
    [21, 104],
    [24, 109],
    [31, 90],
    [36, 98],
    [39, 95],
    [48, 120],
    [54, 130]
  ]
  return (
    <Fig h={195} label="Drawdown from the highest capital to the lowest, then the recovery">
      <Pane x={[-1, 56]} y={[74, 138]}>
        <Shape t="down" pts={equity.filter((p) => p[0] >= 16 && p[0] <= 48)} />
        <Line pts={equity} t="accent" thick />
        <Level y={120} x={[16, 48]} t="muted" />
        <Mark x={16} y={120} dot text="Peak 120" t="up" />
        <Mark x={31} y={90} dot text="Trough 90" t="down" pos="below" />
        <Mark x={48} y={120} dot text="Recovered" t="up" pos="right" gap={-2} />
        <Arrow from={[31, 119.5]} to={[31, 91.5]} t="down" />
        <Mark x={31} y={113} text="Drawdown −25%" t="down" pos="right" strong />
        <Mark x={45} y={84} text="+33.3% to come back" t="up" pos="on" />
      </Pane>
    </Fig>
  )
}

export function RecoveryChart(): React.JSX.Element {
  const losses = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]
  return (
    <Fig h={205} label="Gain needed to recover from each loss">
      <Pane x={[-0.6, 6.6]} y={[-95, 268]}>
        <Columns
          data={losses.map((l, i) => [i - 0.18, -l * 100] as Pt)}
          width={0.3}
          tones={() => 'down'}
        />
        <Columns data={losses.map((l, i) => [i + 0.18, recovery(l) * 100] as Pt)} width={0.3} />
        {losses.map((l, i) => (
          <Mark
            key={l}
            x={i + 0.1}
            y={recovery(l) * 100}
            text={`+${pct(recovery(l))}`}
            t="up"
            strong
          />
        ))}
        {losses.map((l, i) => (
          <Mark key={l} x={i - 0.18} y={-l * 100} text={`−${pct(l)}`} t="down" pos="below" />
        ))}
        <Mark
          x={1.4}
          y={220}
          text={'Loss, then the gain\nneeded to come back'}
          t="muted"
          pos="on"
        />
      </Pane>
    </Fig>
  )
}

export function LosingStreak(): React.JSX.Element {
  const list: [number, Tone][] = [
    [0.01, 'up'],
    [0.02, 'accent'],
    [0.05, 'warn'],
    [0.1, 'down']
  ]
  return (
    <Fig h={205} label="Capital left after consecutive losses for four sizes of risk">
      <Pane x={[-0.5, 25.5]} y={[-6, 106]}>
        {list.map(([r, t]) => (
          <g key={r}>
            <Line
              pts={Array.from({ length: 21 }, (_, n) => [n, afterLosses(r, n) * 100] as Pt)}
              t={t}
              thick
            />
            <Mark
              x={20}
              y={afterLosses(r, 20) * 100}
              dot
              text={`${pct(r)}: ${pct(afterLosses(r, 20))}`}
              t={t}
              pos="right"
            />
          </g>
        ))}
        {[0, 5, 10, 15, 20].map((n) => (
          <Mark key={n} x={n} y={-2} text={String(n)} t="muted" pos="on" />
        ))}
        <Mark x={5} y={16} text="Losses in a row" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

export function RuinChart(): React.JSX.Element {
  const list = [2, 5, 10, 20, 25, 50]
  return (
    <Fig h={180} label="Chance of losing everything for each fixed bet, with a 55 percent win rate">
      <Pane x={[-0.6, 5.6]} y={[-9, 84]}>
        <Columns
          data={list.map((r, i) => [i, ruinChance(0.55, 100 / r) * 100] as Pt)}
          tones={() => 'down'}
          width={0.6}
        />
        {list.map((r, i) => {
          const chance = ruinChance(0.55, 100 / r)
          return (
            <g key={r}>
              <Mark
                x={i}
                y={chance * 100}
                text={chance < 0.001 ? '<0.1%' : pct(chance, chance < 0.1 ? 1 : 0)}
                t="down"
                strong
              />
              <Mark x={i} y={-5} text={`${r}%`} t="muted" pos="on" />
            </g>
          )
        })}
        <Mark x={1.6} y={70} text="Same edge, only the bet changes" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

export function ExposureLimits(): React.JSX.Element {
  const rows: [string, number, Tone][] = [
    ['One trade', 1, 'up'],
    ['One theme', 3, 'warn'],
    ['Everything open', 6, 'down']
  ]
  return (
    <Fig h={110} label="Example of limits: risk per trade, per theme and in total">
      <Pane x={[0, 7]} y={[0, 3]}>
        {rows.map(([name, v, t], i) => (
          <Zone
            key={name}
            x={[0.1, v]}
            y={[2.2 - i, 2.9 - i]}
            t={t}
            label={`${name}: ${v}%`}
            at="left"
          />
        ))}
      </Pane>
    </Fig>
  )
}
