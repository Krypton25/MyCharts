import { dmi, sma } from '../../../../shared/ta'
import { Candles, Fig, Level, Line, Mark, Pane, Shape, Text, type Tone } from '../kit/Svg'
import {
  asCandles,
  closes,
  crossings,
  points,
  visible,
  walk,
  type Bar,
  type Pt
} from '../kit/series'
import {
  chandelier,
  donchian,
  hull,
  ichimoku,
  parabolicSar,
  reverseRsi,
  supertrend,
  supportBand,
  tdCount,
  type Side
} from '../kit/studies'

// Indicators drawn on the price: the real calculations (kit/studies.ts) on made-up bars, warmed up before the left edge

// A line that changes side: one stroke per stretch
function SideLine({
  bars,
  sides
}: {
  bars: readonly Bar[]
  sides: readonly (Side | null)[]
}): React.JSX.Element {
  const runs = bars.reduce<{ up: boolean; pts: Pt[] }[]>((list, b, i) => {
    const s = sides[i]
    if (!s || b.x < 0) return list
    const last = list.at(-1)
    return last?.up === s.up
      ? [...list.slice(0, -1), { up: s.up, pts: [...last.pts, [b.x, s.value]] }]
      : [...list, { up: s.up, pts: [[b.x, s.value]] }]
  }, [])
  return (
    <>
      {runs.map((r) => (
        <Line key={r.pts[0][0]} pts={r.pts} t={r.up ? 'up' : 'down'} thick />
      ))}
    </>
  )
}

export function HullAverage(): React.JSX.Element {
  const bars = walk(
    [
      [-30, 70],
      [-18, 60],
      [-8, 68],
      [2, 28],
      [16, 80],
      [21, 70],
      [27, 84],
      [44, 34]
    ],
    { seed: 101, noise: 0.35 }
  )
  const c = closes(bars)
  return (
    <Fig h={190} label="A Hull average turns well before a simple average of the same length">
      <Pane x={[-1, 45]} y={[12, 104]}>
        <Candles bars={visible(bars)} dim />
        <Line pts={visible(points(bars, sma(c, 16)))} t="warn" thick />
        <Line pts={visible(points(bars, hull(c, 16)))} t="accent" thick />
        <Mark x={8} y={96} text="Hull, 16 bars" t="accent" pos="on" />
        <Mark x={8} y={87} text="SMA, 16 bars" t="warn" pos="on" />
      </Pane>
    </Fig>
  )
}

export function SupportBand(): React.JSX.Element {
  const bars = walk(
    [
      [-30, 18],
      [-20, 26],
      [-14, 20],
      [0, 34],
      [8, 60],
      [13, 47],
      [23, 80],
      [28, 67],
      [36, 96],
      [46, 58],
      [51, 72],
      [62, 30]
    ],
    { seed: 103, noise: 0.35 }
  )
  const { sma20, ema21 } = supportBand(closes(bars))
  const a = visible(points(bars, sma20))
  const b = visible(points(bars, ema21))
  return (
    <Fig h={205} label="Weekly bars above a rising band, then under it">
      <Pane x={[-1, 63]} y={[14, 108]}>
        <Shape pts={[...a, ...[...b].reverse()]} t="warn" />
        <Candles bars={visible(bars)} />
        <Line pts={a} t="up" thick />
        <Line pts={b} t="warn" thick />
        <Mark x={13} y={99} text="20-week SMA" t="up" pos="on" />
        <Mark x={13} y={90} text="21-week EMA" t="warn" pos="on" />
        <Mark x={28} y={32} text="Pullbacks held" t="up" pos="on" />
        <Mark x={55} y={86} text="Rejected" t="down" pos="on" />
      </Pane>
    </Fig>
  )
}

export function DmiLines(): React.JSX.Element {
  const bars = walk(
    [
      [-24, 60],
      [-16, 70],
      [-8, 58],
      [0, 68],
      [14, 30],
      [18, 38],
      [22, 32],
      [40, 88],
      [44, 80],
      [50, 92]
    ],
    { seed: 105, noise: 0.35 }
  )
  const { plusDi, minusDi, adx } = dmi(asCandles(bars), 10, 10)
  const plus = visible(points(bars, plusDi))
  const minus = visible(points(bars, minusDi))
  return (
    <Fig h={245} label="The DI lines cross when the side changes, the ADX rises in both trends">
      <Pane box={[4, 4, 356, 130]} x={[-1, 51]} y={[20, 100]}>
        <Candles bars={visible(bars)} />
      </Pane>
      <Pane box={[4, 134, 356, 241]} x={[-1, 51]} y={[0, 78]}>
        <Line pts={visible(points(bars, adx))} t="violet" dash />
        <Line pts={plus} t="up" thick />
        <Line pts={minus} t="down" thick />
        {crossings(plus, minus).map(([x, y, up]) => (
          <Mark key={x} x={x} y={y} dot t={up ? 'up' : 'down'} />
        ))}
        <Text x={10} y={147} text="+DI" t="up" anchor="start" />
        <Text x={34} y={147} text="−DI" t="down" anchor="start" />
        <Text x={58} y={147} text="ADX (dashed)" t="violet" anchor="start" />
      </Pane>
    </Fig>
  )
}

export function SarDots(): React.JSX.Element {
  const bars = walk(
    [
      [-6, 40],
      [0, 24],
      [12, 60],
      [15, 54],
      [26, 90],
      [34, 62],
      [38, 76],
      [42, 60],
      [46, 76],
      [50, 60],
      [54, 74]
    ],
    { seed: 107, noise: 0.35 }
  )
  const sar = parabolicSar(bars)
  return (
    <Fig h={200} label="SAR dots follow the rise closer and closer, then flip often in a range">
      <Pane x={[-1, 55]} y={[8, 104]}>
        <Candles bars={visible(bars)} dim />
        {bars
          .slice(1)
          .map((b, i) =>
            b.x < 0 ? null : (
              <Mark key={b.x} x={b.x} y={sar[i].value} dot t={sar[i].up ? 'up' : 'down'} />
            )
          )}
        <Mark x={24} y={24} text="Trend: a stop that rises" t="up" pos="on" />
        <Mark x={45} y={98} text="Range: false turns" t="down" pos="on" />
      </Pane>
    </Fig>
  )
}

export function SupertrendLine(): React.JSX.Element {
  const bars = walk(
    [
      [-16, 60],
      [-6, 50],
      [2, 22],
      [14, 60],
      [18, 52],
      [30, 92],
      [44, 40],
      [48, 48],
      [56, 26]
    ],
    { seed: 109, noise: 0.35 }
  )
  return (
    <Fig h={200} label="The Supertrend line under a rise, then above a fall">
      <Pane x={[-1, 57]} y={[6, 112]}>
        <Candles bars={visible(bars)} dim />
        <SideLine bars={bars} sides={supertrend(bars, 3, 10)} />
        <Mark x={27} y={42} text="Up: below price" t="up" pos="on" />
        <Mark x={48} y={96} text="Down: above price" t="down" pos="on" />
      </Pane>
    </Fig>
  )
}

export function ChandelierStop(): React.JSX.Element {
  const bars = walk(
    [
      [-26, 30],
      [-20, 38],
      [-12, 28],
      [-2, 26],
      [12, 60],
      [16, 53],
      [28, 88],
      [32, 81],
      [36, 90],
      [46, 58]
    ],
    { seed: 111, noise: 0.35 }
  )
  const stops = chandelier(bars, 22, 3)
  const exit = bars.findIndex((b, i) => b.x > 30 && stops[i]?.up === false)
  const until = bars.slice(0, exit)
  const last = stops[exit - 1]?.value ?? 0
  return (
    <Fig h={200} label="A stop three ATR below the highest close, until a close passes under it">
      <Pane x={[-1, 53]} y={[4, 104]}>
        <Candles bars={visible(bars)} dim />
        <SideLine bars={until} sides={stops} />
        <Mark x={bars[exit].x} y={bars[exit].c} dot t="down" text="Exit" pos="right" strong />
        <Mark x={32} y={last - 22} text="Rises, never falls back" t="up" pos="below" />
        <Mark x={36} y={91} text="Highest close" t="muted" />
      </Pane>
    </Fig>
  )
}

export function DonchianBreakout(): React.JSX.Element {
  const bars = walk(
    [
      [-22, 50],
      [-16, 62],
      [-10, 38],
      [-4, 60],
      [2, 40],
      [8, 60],
      [14, 42],
      [19, 57],
      [22, 50],
      [36, 92],
      [40, 84],
      [48, 100]
    ],
    { seed: 113, noise: 0.35 }
  )
  const { up, low } = donchian(bars, 20)
  const high = visible(points(bars, up))
  const base = visible(points(bars, low))
  const first = bars.find((b, i) => b.x > 14 && b.c > (up[i - 1] ?? Infinity))
  return (
    <Fig h={200} label="A close above the previous Donchian channel starts a run along its top">
      <Pane x={[-1, 49]} y={[22, 112]}>
        <Shape pts={[...high, ...[...base].reverse()]} t="accent" />
        <Candles bars={visible(bars)} />
        <Line pts={high} t="accent" thick />
        <Line pts={base} t="accent" thick />
        {first && (
          <>
            <Mark x={first.x} y={first.c} dot t="up" />
            <Mark x={first.x - 9} y={82} text="First close beyond" t="up" pos="on" strong />
          </>
        )}
        <Mark x={36} y={30} text="Lowest low of 20 bars" t="accent" pos="on" />
        <Mark x={30} y={100} text="Highest high of 20 bars" t="accent" pos="left" />
      </Pane>
    </Fig>
  )
}

export function IchimokuCloud(): React.JSX.Element {
  const bars = walk(
    [
      [-80, 66],
      [-66, 78],
      [-50, 56],
      [-40, 66],
      [-24, 38],
      [-14, 48],
      [-4, 30],
      [12, 58],
      [18, 50],
      [34, 86],
      [40, 74],
      [48, 92]
    ],
    { seed: 115, noise: 0.35 }
  )
  const { tenkan, kijun, a, b } = ichimoku(bars)
  const ahead = (values: readonly (number | null)[]): Pt[] =>
    visible(points(bars, values).map(([x, y]): Pt => [x + 25, y]))
  const one = ahead(a)
  const two = ahead(b)
  // one polygon per stretch, coloured by the span on top
  const cloud = one.slice(1).map((p, i): { pts: Pt[]; t: Tone } => ({
    pts: [one[i], p, two[i + 1], two[i]],
    t: p[1] > two[i + 1][1] ? 'up' : 'down'
  }))
  return (
    <Fig h={235} label="Price climbs through the Ichimoku cloud, which is drawn ahead of it">
      <Pane x={[-1, 74]} y={[18, 106]}>
        {cloud.map(({ pts, t }) => (
          <Shape key={pts[0][0]} pts={pts} t={t} />
        ))}
        <Line pts={one} t="up" />
        <Line pts={two} t="down" />
        <Candles bars={visible(bars)} dim />
        <Line pts={visible(points(bars, tenkan))} t="accent" thick />
        <Line pts={visible(points(bars, kijun))} t="warn" thick />
        <Mark x={11} y={99} text="Tenkan (9)" t="accent" pos="on" />
        <Mark x={11} y={91} text="Kijun (26)" t="warn" pos="on" />
        <Mark x={62} y={44} text={'Cloud drawn\nahead of price'} t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

export function ReverseRsiLines(): React.JSX.Element {
  const bars = walk(
    [
      [-20, 50],
      [-14, 58],
      [-6, 44],
      [2, 54],
      [8, 42],
      [22, 82],
      [27, 72],
      [36, 42],
      [44, 56]
    ],
    { seed: 117, noise: 0.35 }
  )
  const c = closes(bars)
  // the level known at the end of a bar is a price for the next one
  const at = (level: number): Pt[] =>
    visible(points(bars, reverseRsi(c, level)).map(([x, y]): Pt => [x + 1, y]))
  const names: readonly [number, Tone, string][] = [
    [70, 'down', 'Close for an RSI of 70'],
    [50, 'muted', '50'],
    [30, 'up', 'Close for an RSI of 30']
  ]
  return (
    <Fig
      h={215}
      label="Three lines on the price: the closes that would bring the RSI to 70, 50, 30"
    >
      <Pane x={[-1, 46]} y={[-20, 136]}>
        <Candles bars={visible(bars)} />
        {names.map(([level, t]) => (
          <Line key={level} pts={at(level)} t={t} thick={level !== 50} dash={level === 50} />
        ))}
        <Mark x={9} y={124} text={names[0][2]} t="down" pos="on" />
        <Mark x={33} y={8} text={names[2][2]} t="up" pos="on" />
      </Pane>
    </Fig>
  )
}

export function TdCount(): React.JSX.Element {
  const bars = walk(
    [
      [-6, 76],
      [0, 80],
      [4, 88],
      [8, 74],
      [15, 34],
      [21, 56],
      [25, 48],
      [32, 70]
    ],
    { seed: 119, noise: 0.25 }
  )
  const counts = tdCount(closes(bars))
  const shown = visible(bars)
  const first = bars.length - shown.length
  const nine = shown.find((_, i) => counts[first + i] === -9)
  return (
    <Fig h={205} label="Nine closes in a row under the close four bars earlier, then a rebound">
      <Pane x={[-1, 33]} y={[14, 100]}>
        <Candles bars={shown} />
        {shown.map((b, i) => {
          const n = -counts[first + i]
          return n >= 1 && n <= 9 && b.x <= (nine?.x ?? 0) && b.x > (nine?.x ?? 0) - 9 ? (
            <Mark
              key={b.x}
              x={b.x}
              y={b.l}
              text={String(n)}
              t={n === 9 ? 'up' : 'muted'}
              pos="below"
              strong={n === 9}
            />
          ) : null
        })}
        <Mark x={25} y={88} text={'Each close is below the\nclose four bars earlier'} t="muted" />
        {nine && <Level y={nine.l} x={[nine.x, 33]} t="up" />}
      </Pane>
    </Fig>
  )
}
