import { rsi } from '../../../../shared/ta'
import {
  Candles,
  Columns,
  Fig,
  Level,
  Line,
  Mark,
  Pane,
  Text,
  Volume,
  Zone,
  type Tone
} from '../kit/Svg'
import {
  closes,
  crossings,
  points,
  rng,
  span,
  visible,
  walk,
  type Bar,
  type Pt
} from '../kit/series'
import {
  cci,
  kst,
  moneyFlow,
  stochRsi,
  stochastic,
  ttmSqueeze,
  ultimate,
  volatilityRank,
  williamsR
} from '../kit/studies'

// Indicators with a pane of their own: the real calculations (kit/studies.ts) on made-up bars, warmed up before the
// left edge

type Values = readonly (number | null)[]

// Prices above, indicator below
function Stack({
  h = 225,
  label,
  bars,
  price,
  y,
  cut = 0.57,
  names,
  above,
  children
}: {
  h?: number
  label: string
  bars: readonly Bar[]
  price: readonly [number, number]
  y: readonly [number, number]
  cut?: number // share of the height given to the prices
  names: readonly (readonly [string, Tone])[] // legend of the lower pane
  above?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const seen = visible(bars)
  const x: [number, number] = [-1, seen[seen.length - 1].x + 1]
  const line = Math.round(h * cut)
  const starts = names.map((_, i) =>
    names.slice(0, i).reduce((s, [text]) => s + text.length * 5 + 12, 10)
  )
  return (
    <Fig h={h} label={label}>
      <Pane box={[4, 4, 356, line]} x={x} y={price}>
        <Candles bars={seen} />
        {above}
      </Pane>
      <Pane box={[4, line + 4, 356, h - 4]} x={x} y={y}>
        {children}
        {names.map(([text, t], i) => (
          <Text key={text} x={starts[i]} y={line + 17} text={text} t={t} anchor="start" />
        ))}
      </Pane>
    </Fig>
  )
}

const seenOf = (bars: readonly Bar[], values: Values): Pt[] => visible(points(bars, values))

// A trend, then a range: how each limited oscillator behaves in both
const TREND_RANGE = walk(
  [
    [-40, 34],
    [-30, 24],
    [-20, 36],
    [-10, 26],
    [0, 20],
    [10, 48],
    [13, 42],
    [24, 78],
    [30, 60],
    [36, 78],
    [42, 60],
    [48, 78],
    [54, 60]
  ],
  { seed: 121, noise: 0.35 }
)

export function StochasticRange(): React.JSX.Element {
  return (
    <Stack
      label="The Stochastic stays high in a rise and swings from edge to edge in a range"
      bars={TREND_RANGE}
      price={[10, 100]}
      y={[0, 124]}
      names={[['%K, 14 bars', 'violet']]}
      above={
        <>
          <Mark x={12} y={88} text="Trend: stays near the top" t="muted" pos="on" />
          <Mark x={42} y={90} text="Range: edge to edge" t="muted" pos="on" />
        </>
      }
    >
      <Zone y={[80, 100]} t="warn" />
      <Zone y={[0, 20]} t="accent" />
      <Line pts={seenOf(TREND_RANGE, stochastic(TREND_RANGE))} t="violet" thick />
    </Stack>
  )
}

export function StochRsiLines(): React.JSX.Element {
  const c = closes(TREND_RANGE)
  return (
    <Stack
      label="The Stochastic RSI reaches its limits while the RSI stays in the middle"
      bars={TREND_RANGE}
      price={[14, 86]}
      y={[0, 124]}
      cut={0.45}
      names={[
        ['Stochastic RSI (K)', 'accent'],
        ['RSI', 'violet']
      ]}
    >
      <Zone y={[80, 100]} t="warn" />
      <Zone y={[0, 20]} t="accent" />
      <Line pts={seenOf(TREND_RANGE, rsi(c, 14))} t="violet" thick />
      <Line pts={seenOf(TREND_RANGE, stochRsi(c).k)} t="accent" thick />
    </Stack>
  )
}

export function WilliamsLine(): React.JSX.Element {
  return (
    <Stack
      label="Williams %R between 0 and minus 100, with its two zones"
      bars={TREND_RANGE}
      price={[14, 86]}
      y={[-100, 24]}
      names={[['%R, 14 bars', 'violet']]}
    >
      <Zone y={[-20, 0]} t="warn" label="0 to −20: near the high" at="right" place="above" />
      <Zone y={[-100, -80]} t="accent" />
      <Line pts={seenOf(TREND_RANGE, williamsR(TREND_RANGE))} t="violet" thick />
    </Stack>
  )
}

export function UltimateSignal(): React.JSX.Element {
  const bars = walk(
    [
      [-40, 80],
      [-30, 88],
      [-22, 78],
      [-10, 86],
      [0, 74],
      [12, 38],
      [19, 52],
      [28, 31],
      [40, 66],
      [44, 60],
      [50, 78]
    ],
    { seed: 123, noise: 0.3 }
  )
  const line = seenOf(bars, ultimate(bars))
  const pick = (from: number, to: number, best: (a: number, b: number) => boolean): Pt =>
    line.filter(([x]) => x >= from && x <= to).reduce((a, b) => (best(b[1], a[1]) ? b : a))
  const one = pick(8, 15, (a, b) => a < b)
  const high = pick(16, 23, (a, b) => a > b)
  const two = pick(24, 31, (a, b) => a < b)
  const signal = line.find(([x, y]) => x > two[0] && y > high[1])
  return (
    <Stack
      label="Lower low in price, higher low in the oscillator, then a break of its last high"
      bars={bars}
      price={[18, 88]}
      y={[0, 100]}
      cut={0.5}
      names={[['Ultimate oscillator', 'violet']]}
      above={
        <>
          <Line
            pts={[
              [12, 38],
              [28, 31]
            ]}
            t="up"
            thick
          />
          <Mark x={28} y={31} text="Lower low" t="up" pos="below" />
        </>
      }
    >
      <Level y={30} label="30" at="right" place="below" />
      <Level y={high[1]} x={[high[0], (signal?.[0] ?? 45) + 2]} t="accent" />
      <Line pts={line} t="violet" thick />
      <Line pts={[one, two]} t="up" thick />
      {signal && <Mark x={signal[0]} y={signal[1]} dot t="accent" text="Signal" strong />}
    </Stack>
  )
}

export function CciLine(): React.JSX.Element {
  const line = seenOf(TREND_RANGE, cci(TREND_RANGE))
  return (
    <Stack
      label="The CCI passes plus 100 at the start of the rise and at the top of the range"
      bars={TREND_RANGE}
      price={[14, 86]}
      y={span([...line, [0, -160]], 0.05, 0.3)}
      names={[['CCI, 20 bars', 'violet']]}
    >
      <Level y={100} t="warn" label="+100" />
      <Level y={0} t="muted" />
      <Level y={-100} t="accent" label="−100" place="below" />
      <Line pts={line} t="violet" thick />
    </Stack>
  )
}

export function KstLines(): React.JSX.Element {
  const bars = walk(
    [
      [-62, 60],
      [-46, 48],
      [-30, 62],
      [-14, 52],
      [6, 30],
      [12, 38],
      [17, 32],
      [44, 88],
      [50, 80],
      [56, 92],
      [80, 52]
    ],
    { seed: 125, noise: 0.35 }
  )
  const { line, signal } = kst(closes(bars))
  const a = seenOf(bars, line)
  const b = seenOf(bars, signal)
  return (
    <Stack
      label="The KST follows the large swings and crosses its signal line after each turn"
      bars={bars}
      price={[20, 100]}
      y={span([...a, ...b], 0.08, 0.25)}
      names={[
        ['KST', 'accent'],
        ['Signal', 'warn']
      ]}
    >
      <Level y={0} label="0" />
      <Line pts={b} t="warn" thick />
      <Line pts={a} t="accent" thick />
      {crossings(a, b).map(([x, y, up]) => (
        <Mark key={x} x={x} y={y} dot t={up ? 'up' : 'down'} />
      ))}
    </Stack>
  )
}

export function TtmSqueezePane(): React.JSX.Element {
  const bars = walk(
    [
      [-44, 50],
      [-36, 70],
      [-28, 34],
      [-20, 66],
      [-12, 36],
      [-4, 62],
      [2, 44],
      [7, 56],
      [11, 47],
      [15, 54],
      [19, 48],
      [23, 53],
      [27, 49],
      [42, 100],
      [46, 92],
      [52, 100]
    ],
    { seed: 127, noise: 0.35 }
  )
  const { bands, on, momentum } = ttmSqueeze(bars)
  const hist = seenOf(bars, momentum)
  const [lo, hi] = span([...hist, [0, 0]], 0.1, 0.35)
  return (
    <Stack
      h={245}
      label="Red dots while the Bollinger Bands are inside the Keltner Channel, then green ones"
      bars={bars}
      price={[10, 122]}
      y={[lo, hi]}
      names={[
        ['Dots: squeeze on', 'down'],
        ['released', 'up'],
        ['Columns: momentum', 'muted']
      ]}
      above={
        <>
          <Line pts={seenOf(bars, bands.kcUp)} t="warn" dash />
          <Line pts={seenOf(bars, bands.kcLow)} t="warn" dash />
          <Line pts={seenOf(bars, bands.bbUp)} t="accent" thick />
          <Line pts={seenOf(bars, bands.bbLow)} t="accent" thick />
          <Mark x={11} y={112} text="Bollinger Bands" t="accent" pos="on" />
          <Mark x={11} y={101} text="Keltner Channel (dashed)" t="warn" pos="on" />
        </>
      }
    >
      <Columns data={hist} width={0.6} />
      {bars.map((b, i) =>
        b.x < 0 ? null : <Mark key={b.x} x={b.x} y={0} dot t={on[i] ? 'down' : 'up'} />
      )}
    </Stack>
  )
}

export function HvpRank(): React.JSX.Element {
  // calm, agitated, then calm again: a year of history, then the part drawn
  const rand = rng(131)
  const size = (x: number): number =>
    x < -200 ? 0.012 : x < -120 ? 0.022 : x < 30 ? 0.013 : x < 85 ? 0.006 : 0.028
  const c = Array.from({ length: 460 }).reduce<number[]>(
    (list, _, i) => [
      ...list,
      (list.at(-1) ?? 100) * (1 + (rand() + rand() - 0.99) * size(i - 310) * 1.6)
    ],
    []
  )
  const { hv, hvp } = volatilityRank(c)
  const at = (values: Values): Pt[] =>
    values.flatMap((v, i) => (v === null || i < 310 ? [] : [[i - 310, v] as Pt]))
  const price = at(c)
  const vol = at(hv)
  const rank = at(hvp)
  return (
    <Fig h={250} label="Price, its yearly volatility, and the percentile of that volatility">
      <Pane box={[4, 4, 356, 92]} x={[-1, 151]} y={span(price, 0.1, 0.3)}>
        <Line pts={price} t="text" />
        <Text x={10} y={17} text="Price: calm, then agitated" t="muted" anchor="start" />
      </Pane>
      <Pane box={[4, 96, 356, 160]} x={[-1, 151]} y={span([...vol, [0, 0]], 0, 0.35)}>
        <Line pts={vol} t="warn" thick />
        <Text x={10} y={109} text="Volatility over 30 bars, per year" t="warn" anchor="start" />
      </Pane>
      <Pane box={[4, 164, 356, 246]} x={[-1, 151]} y={[0, 130]}>
        <Zone y={[0, 10]} t="accent" />
        <Zone y={[90, 100]} t="warn" />
        <Line pts={rank} t="violet" thick />
        <Text x={10} y={177} text="HVP: its place in the past year" t="violet" anchor="start" />
      </Pane>
    </Fig>
  )
}

export function MoneyFlow(): React.JSX.Element {
  const bars = walk(
    [
      [-20, 40],
      [-12, 48],
      [-4, 34],
      [4, 40],
      [16, 72],
      [22, 60],
      [32, 82],
      [48, 36]
    ],
    {
      seed: 133,
      noise: 0.35,
      volume: [
        [-20, 0.35],
        [4, 0.6],
        [15, 0.95],
        [20, 0.55],
        [32, 0.2],
        [38, 0.6],
        [48, 0.8]
      ]
    }
  )
  const line = seenOf(
    bars,
    moneyFlow(
      bars,
      bars.map((b) => b.v)
    )
  )
  return (
    <Stack
      label="The second high in price comes with less volume and a lower money flow index"
      bars={bars}
      price={[0, 98]}
      y={[0, 124]}
      names={[['MFI, 14 bars', 'violet']]}
      above={
        <>
          <Volume bars={visible(bars)} share={0.26} />
          <Mark x={33} y={84} text="Higher high, less volume" t="down" />
        </>
      }
    >
      <Zone y={[80, 100]} t="warn" />
      <Zone y={[0, 20]} t="accent" />
      <Line pts={line} t="violet" thick />
    </Stack>
  )
}

export function OpenInterestFlow(): React.JSX.Element {
  const bars = walk(
    [
      [-20, 44],
      [-12, 52],
      [-4, 36],
      [6, 46],
      [18, 76],
      [24, 64],
      [34, 86],
      [50, 44]
    ],
    { seed: 137, noise: 0.35 }
  )
  // open interest: a stock that grows with the rise, then melts
  const contracts = bars.map((b) =>
    b.x < 4 ? 100 : b.x < 34 ? 100 + (b.x - 4) * 1.2 : 136 - (b.x - 34) * 1.8
  )
  const open = visible(bars.map((b, i): Pt => [b.x, contracts[i]]))
  return (
    <Fig h={265} label="Price, open interest, and the money flow index computed with it">
      <Pane box={[4, 4, 356, 112]} x={[-1, 51]} y={[28, 92]}>
        <Candles bars={visible(bars)} />
      </Pane>
      <Pane box={[4, 116, 356, 172]} x={[-1, 51]} y={[90, 152]}>
        <Line pts={open} t="accent" thick fill />
        <Text x={10} y={129} text="Open interest" t="accent" anchor="start" />
      </Pane>
      <Pane box={[4, 176, 356, 261]} x={[-1, 51]} y={[0, 128]}>
        <Zone y={[80, 100]} t="warn" />
        <Zone y={[0, 20]} t="accent" />
        <Line pts={seenOf(bars, moneyFlow(bars, contracts))} t="violet" thick />
        <Text x={10} y={189} text="OIMFI, 14 bars" t="violet" anchor="start" />
      </Pane>
    </Fig>
  )
}
