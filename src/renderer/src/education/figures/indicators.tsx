import { atr, dmi, ema, macd, rma, rsi, sma, stdev } from '../../../../shared/ta'
import {
  Candles,
  Columns,
  Fig,
  Level,
  Line,
  Mark,
  Pane,
  Shape,
  Text,
  VLine,
  Volume,
  Zone,
  type Tone
} from '../kit/Svg'
import { columns, type Box } from '../kit/layout'
import {
  asCandles,
  closes,
  crossings,
  lerpAt,
  points,
  rng,
  span,
  visible,
  walk,
  type Bar,
  type Pt
} from '../kit/series'

// The indicators of these drawings are the real calculations (shared/ta.ts) on made-up bars. Series start before the
// left edge so that they are already warmed up when the drawing begins.

// ---------- Trend ----------

export function MaTypes(): React.JSX.Element {
  const bars = walk(
    [
      [-14, 30],
      [0, 34],
      [10, 30],
      [14, 34],
      [22, 84],
      [26, 76],
      [34, 82],
      [40, 78]
    ],
    { seed: 61 }
  )
  const c = closes(bars)
  return (
    <Fig h={175} label="After a jump the exponential average reacts before the simple one">
      <Pane x={[-1, 41]} y={[18, 96]}>
        <Candles bars={visible(bars)} dim />
        <Line pts={visible(points(bars, sma(c, 14)))} t="warn" thick />
        <Line pts={visible(points(bars, ema(c, 14)))} t="accent" thick />
        <Mark x={7} y={88} text="EMA: reacts faster" t="accent" pos="on" />
        <Mark x={7} y={78} text="SMA: smoother" t="warn" pos="on" />
      </Pane>
    </Fig>
  )
}

// Left: how much each of the last bars counts. Right: how each average follows a sudden jump.
export function MaWeights(): React.JSX.Element {
  const n = 14
  const [a, b] = columns(2, 190)
  const all = (n * (n + 1)) / 2
  const back = Array.from({ length: 31 }, (_, i) => i) // bars back from the newest one
  const fading = (alpha: number): Pt[] => back.map((k) => [30 - k, 100 * alpha * (1 - alpha) ** k])
  const jump = Array.from({ length: 71 }, (_, i): number => (i <= 40 ? 0 : 100))
  const wma = jump.map((_, i) =>
    i < n - 1 ? null : jump.slice(i - n + 1, i + 1).reduce((s, v, k) => s + v * (k + 1), 0) / all
  )
  const after = (values: readonly (number | null)[]): Pt[] =>
    values.flatMap((v, i) => (v === null || i < 36 ? [] : [[i - 40, v] as Pt]))
  return (
    <Fig h={190} label="Weights of the four averages, and how fast each one follows a jump">
      <Pane box={a} x={[0, 31]} y={[-1, 15]} title="Weight of each bar (%)">
        <Line
          pts={[...back].slice(0, n + 1).map((k) => [30 - k, (100 * (n - k)) / all])}
          t="up"
          thick
        />
        <Line pts={fading(2 / (n + 1))} t="accent" thick />
        <Line
          pts={[
            [30 - n + 1, 0],
            [30 - n + 1, 100 / n],
            [30, 100 / n]
          ]}
          t="warn"
          thick
        />
        <Line pts={fading(1 / n)} t="violet" thick />
        <Mark x={7} y={13} text="WMA" t="up" pos="on" />
        <Mark x={7} y={11.4} text="EMA" t="accent" pos="on" />
        <Mark x={7} y={9.8} text="SMA" t="warn" pos="on" />
        <Mark x={7} y={8.2} text="RMA" t="violet" pos="on" />
      </Pane>
      <Pane box={b} x={[-4, 30]} y={[-6, 108]} title="After a jump">
        <Line
          pts={[
            [-4, 0],
            [0, 0],
            [1, 100],
            [30, 100]
          ]}
          t="muted"
          dash
        />
        <Line pts={after(wma)} t="up" thick />
        <Line pts={after(ema(jump, n))} t="accent" thick />
        <Line pts={after(sma(jump, n))} t="warn" thick />
        <Line pts={after(rma(jump, n))} t="violet" thick />
        <Mark x={22} y={14} text="Price: dashed" t="muted" pos="on" />
      </Pane>
    </Fig>
  )
}

function CrossPane({
  box,
  title,
  legs,
  mark
}: {
  box: Box
  title: string
  legs: readonly Pt[]
  mark: 'good' | 'bad'
}): React.JSX.Element {
  const bars = walk(legs, { seed: 63, noise: 0.35 })
  const c = closes(bars)
  const fast = visible(points(bars, ema(c, 5)))
  const slow = visible(points(bars, ema(c, 14)))
  return (
    <Pane box={box} x={[-1, 45]} y={[4, 100]} title={title} mark={mark}>
      <Candles bars={visible(bars)} dim />
      <Line pts={slow} t="warn" thick />
      <Line pts={fast} t="accent" thick />
      {crossings(fast, slow).map(([x, y, up]) => (
        <Mark key={x} x={x} y={y} dot t={up ? 'up' : 'down'} />
      ))}
    </Pane>
  )
}

export function MaCross(): React.JSX.Element {
  const [a, b] = columns(2, 175)
  return (
    <Fig
      h={175}
      label="Moving average crossovers: one good signal in a trend, many bad ones in a range"
    >
      <CrossPane
        box={a}
        title="Trend"
        mark="good"
        legs={[
          [-16, 52],
          [0, 26],
          [6, 16],
          [16, 44],
          [19, 38],
          [30, 72],
          [33, 66],
          [44, 94]
        ]}
      />
      <CrossPane
        box={b}
        title="Sideways"
        mark="bad"
        legs={[
          [-16, 50],
          [-10, 60],
          [-4, 40],
          [2, 62],
          [8, 38],
          [14, 60],
          [20, 40],
          [26, 62],
          [32, 38],
          [38, 60],
          [44, 42]
        ]}
      />
    </Fig>
  )
}

export function AdxStrength(): React.JSX.Element {
  const bars = walk(
    [
      [-24, 40],
      [-20, 48],
      [-15, 39],
      [-10, 47],
      [-5, 39],
      [0, 46],
      [5, 39],
      [10, 45],
      [14, 41],
      [24, 74],
      [26, 71],
      [36, 100],
      [40, 90],
      [44, 98],
      [48, 91],
      [52, 97]
    ],
    { seed: 65, noise: 0.35 }
  )
  const adx = visible(points(bars, dmi(asCandles(bars), 7, 7).adx))
  return (
    <Fig h={225} label="ADX stays low in the range and climbs during the trend">
      <Pane box={[4, 4, 356, 135]} x={[-1, 53]} y={[32, 108]}>
        <Candles bars={visible(bars)} />
      </Pane>
      <Pane box={[4, 139, 356, 221]} x={[-1, 53]} y={[0, 100]}>
        <Level y={25} label="25" at="right" place="below" />
        <Line pts={adx} t="violet" thick />
        <Text x={10} y={152} text="ADX" t="violet" anchor="start" />
      </Pane>
    </Fig>
  )
}

// ---------- Momentum ----------

function RsiPane({
  box,
  title,
  legs
}: {
  box: Box
  title: string
  legs: readonly Pt[]
}): React.JSX.Element {
  const bars = walk(legs, { seed: 67, noise: 0.35 })
  const line = visible(points(bars, rsi(closes(bars), 9)))
  const [l, t, r, b] = box
  const cut = t + (b - t) * 0.6
  return (
    <>
      <Pane box={[l, t, r, cut]} x={[-1, 45]} y={[0, 104]} title={title}>
        <Candles bars={visible(bars)} />
        {visible(points(bars, rsi(closes(bars), 9)))
          .filter((p, i, all) => i > 0 && p[1] >= 70 && all[i - 1][1] < 70)
          .map(([x]) => (
            <Mark key={x} x={x} y={bars.find((q) => q.x === x)?.h ?? 0} text="70" t="warn" />
          ))}
      </Pane>
      <Pane box={[l, cut + 4, r, b]} x={[-1, 45]} y={[0, 100]}>
        <Zone y={[70, 100]} t="warn" />
        <Zone y={[0, 30]} t="accent" />
        <Line pts={line} t="violet" thick />
        <Text x={l + 5} y={cut + 15} text="RSI" t="violet" anchor="start" />
      </Pane>
    </>
  )
}

export function RsiRegimes(): React.JSX.Element {
  const [a, b] = columns(2, 235)
  return (
    <Fig h={235} label="RSI above 70 lasts in a trend and marks the top of a range">
      <RsiPane
        box={a}
        title="Uptrend: 70 can last"
        legs={[
          [-12, 14],
          [-8, 6],
          [-2, 14],
          [4, 10],
          [16, 46],
          [19, 40],
          [30, 72],
          [33, 66],
          [44, 96]
        ]}
      />
      <RsiPane
        box={b}
        title="Range: 70 near the top"
        legs={[
          [-12, 50],
          [-6, 24],
          [2, 74],
          [10, 24],
          [18, 76],
          [26, 25],
          [34, 75],
          [44, 26]
        ]}
      />
    </Fig>
  )
}

export function MacdParts(): React.JSX.Element {
  const bars = walk(
    [
      [-36, 60],
      [-20, 46],
      [-8, 54],
      [6, 22],
      [10, 28],
      [24, 78],
      [28, 72],
      [36, 88],
      [50, 52]
    ],
    { seed: 71, noise: 0.35 }
  )
  const m = macd(closes(bars))
  const line = visible(points(bars, m.macd))
  const signal = visible(points(bars, m.signal))
  const hist = visible(points(bars, m.hist))
  const [lo, hi] = span([...line, ...signal, ...hist], 0.08, 0.2)
  return (
    <Fig h={235} label="MACD line, signal line and histogram under the price">
      <Pane box={[4, 4, 356, 125]} x={[-1, 51]} y={[14, 98]}>
        <Candles bars={visible(bars)} />
      </Pane>
      <Pane box={[4, 129, 356, 231]} x={[-1, 51]} y={[lo, hi]}>
        <Level y={0} label="0" at="right" />
        <Columns data={hist} width={0.6} />
        <Line pts={line} t="accent" thick />
        <Line pts={signal} t="warn" thick />
        {crossings(line, signal).map(([x, y, up]) => (
          <Mark key={x} x={x} y={y} dot t={up ? 'up' : 'down'} />
        ))}
        <Text x={10} y={142} text="MACD" t="accent" anchor="start" />
        <Text x={42} y={142} text="Signal" t="warn" anchor="start" />
        <Text x={76} y={142} text="Histogram = MACD − signal" t="muted" anchor="start" />
      </Pane>
    </Fig>
  )
}

// ---------- Volatility ----------

export function BbSqueeze(): React.JSX.Element {
  const bars = walk(
    [
      [-24, 50],
      [-20, 68],
      [-14, 34],
      [-8, 66],
      [-2, 36],
      [4, 62],
      [9, 42],
      [13, 56],
      [17, 47],
      [21, 53],
      [25, 48],
      [29, 52],
      [40, 98],
      [44, 88],
      [50, 100]
    ],
    { seed: 73, noise: 0.35 }
  )
  const c = closes(bars)
  const mid = sma(c, 14)
  const dev = stdev(c, 14)
  const range = atr(asCandles(bars), 14)
  const band = (k: number, w: readonly (number | null)[]): Pt[] =>
    visible(
      points(
        bars,
        mid.map((m, i) => {
          const d = w[i]
          return m === null || d === null ? null : m + k * d
        })
      )
    )
  const [bbUp, bbLow] = [band(2, dev), band(-2, dev)]
  const [kcUp, kcLow] = [band(1.5, range), band(-1.5, range)]
  // squeeze = the Bollinger Bands inside the Keltner Channel
  const inside = bbUp.filter((p, i) => p[1] < kcUp[i][1] && bbLow[i][1] > kcLow[i][1])
  return (
    <Fig h={215} label="Bollinger Bands tighten inside the Keltner Channel, then expand">
      <Pane x={[-1, 51]} y={[14, 118]}>
        {inside.length > 0 && (
          <Zone
            x={[inside[0][0] - 0.5, inside[inside.length - 1][0] + 0.5]}
            t="accent"
            label="Squeeze"
            at="middle"
            place="top"
          />
        )}
        <Shape pts={[...bbUp, ...[...bbLow].reverse()]} t="accent" />
        <Candles bars={visible(bars)} />
        <Line pts={bbUp} t="accent" thick />
        <Line pts={bbLow} t="accent" thick />
        <Line pts={kcUp} t="warn" dash />
        <Line pts={kcLow} t="warn" dash />
        <Mark x={49} y={28} text="Bollinger Bands" t="accent" pos="left" gap={-6} />
        <Mark x={49} y={19} text="Keltner Channel" t="warn" pos="left" gap={-6} />
        <Mark x={42} y={110} text="Expansion" t="up" pos="on" />
      </Pane>
    </Fig>
  )
}

export function AtrPercent(): React.JSX.Element {
  // the same percentage moves all along while the price goes from about 50 to 200
  const rand = rng(77)
  const bars = Array.from({ length: 74 }).reduce<Bar[]>((list, _, i) => {
    const x = i - 14
    const o = list.length ? list[list.length - 1].c : 40
    const c = o * (1 + 0.0225 + (rand() - 0.5) * 0.07)
    const wick = (): number => 1 + rand() * 0.015
    return [...list, { x, o, c, h: Math.max(o, c) * wick(), l: Math.min(o, c) / wick(), v: 0.5 }]
  }, [])
  const range = atr(asCandles(bars), 14)
  const abs = visible(points(bars, range))
  const rel = visible(
    points(
      bars,
      range.map((a, i) => (a === null ? null : (a / bars[i].c) * 100))
    )
  )
  const seen = visible(bars)
  const top = Math.max(...seen.map((b) => b.h))
  return (
    <Fig h={245} label="ATR grows with the price while ATR percent stays level">
      <Pane box={[4, 4, 356, 115]} x={[-1, 60]} y={[seen[0].l * 0.8, top]}>
        <Candles bars={seen} />
        <Mark x={12} y={top * 0.8} text="Price × 3 or more, same % moves" t="muted" pos="on" />
      </Pane>
      <Pane box={[4, 119, 356, 180]} x={[-1, 60]} y={[0, Math.max(...abs.map((p) => p[1])) * 1.2]}>
        <Line pts={abs} t="warn" thick />
        <Text x={10} y={132} text="ATR: rises with the price" t="warn" anchor="start" />
      </Pane>
      <Pane box={[4, 184, 356, 241]} x={[-1, 60]} y={[0, Math.max(...rel.map((p) => p[1])) * 1.8]}>
        <Line pts={rel} t="accent" thick />
        <Text x={10} y={197} text="ATR%: the volatility did not change" t="accent" anchor="start" />
      </Pane>
    </Fig>
  )
}

// ---------- Volume ----------

export function ObvLead(): React.JSX.Element {
  const shape = walk(
    [
      [0, 48],
      [5, 62],
      [10, 42],
      [16, 62],
      [21, 43],
      [27, 62],
      [31, 46],
      [36, 66],
      [44, 96]
    ],
    { seed: 79, noise: 0.35 }
  )
  // more volume on the bars that rise
  const bars = shape.map((b) => ({ ...b, v: b.c >= b.o ? 0.75 + b.v * 0.3 : 0.2 + b.v * 0.3 }))
  const obv = bars.reduce<Pt[]>((list, b, i) => {
    const last = list.length ? list[list.length - 1][1] : 0
    const step = i === 0 ? 0 : Math.sign(b.c - bars[i - 1].c) * b.v
    return [...list, [b.x, last + step]]
  }, [])
  return (
    <Fig h={225} label="OBV rises while price is still in its range">
      <Pane box={[4, 4, 356, 145]} x={[-1, 45]} y={[8, 100]}>
        <Zone y={[60, 65]} x={[0, 33]} t="accent" />
        <Candles bars={bars} />
        <Volume bars={bars} share={0.25} />
      </Pane>
      <Pane box={[4, 149, 356, 221]} x={[-1, 45]} y={span(obv, 0.1, 0.35)}>
        <Line pts={obv} t="violet" thick />
        <Text x={10} y={162} text="OBV climbs before the breakout" t="violet" anchor="start" />
      </Pane>
    </Fig>
  )
}

export function VwapSession(): React.JSX.Element {
  const bars = walk(
    [
      [0, 50],
      [6, 70],
      [12, 58],
      [19, 80],
      [24, 67],
      [31, 88],
      [37, 72],
      [44, 82]
    ],
    {
      seed: 83,
      noise: 0.35,
      volume: [
        [0, 1],
        [10, 0.4],
        [30, 0.3],
        [44, 0.8]
      ]
    }
  )
  const line = bars.reduce<{ pv: number; v: number; pts: Pt[] }>(
    (s, b) => {
      const pv = s.pv + ((b.h + b.l + b.c) / 3) * b.v
      const v = s.v + b.v
      return { pv, v, pts: [...s.pts, [b.x, pv / v]] }
    },
    { pv: 0, v: 0, pts: [] }
  ).pts
  return (
    <Fig h={185} label="Session VWAP under a rising price">
      <Pane x={[-1, 45]} y={[20, 96]}>
        <Candles bars={bars} />
        <Volume bars={bars} share={0.22} />
        <Line pts={line} t="accent" thick />
        <Mark x={32} y={51} text="VWAP: average price paid" t="accent" pos="on" />
      </Pane>
    </Fig>
  )
}

export function VolumeProfile(): React.JSX.Element {
  const bars = walk(
    [
      [0, 30],
      [5, 56],
      [10, 46],
      [15, 62],
      [20, 48],
      [25, 60],
      [29, 50],
      [34, 86],
      [37, 78],
      [41, 90]
    ],
    { seed: 87, noise: 0.4, volume: [[0, 0.6] as Pt, [41, 0.6] as Pt] }
  )
  const size = 4
  const rows = Array.from({ length: 18 }, (_, i) => {
    const lo = 24 + i * size
    // the volume of each bar shared evenly over its range
    const v = bars.reduce((s, b) => {
      const overlap = Math.max(0, Math.min(b.h, lo + size) - Math.max(b.l, lo))
      return s + (b.h > b.l ? (b.v * overlap) / (b.h - b.l) : 0)
    }, 0)
    return { lo, v }
  })
  const total = rows.reduce((s, r) => s + r.v, 0)
  const poc = rows.reduce((best, r, i) => (r.v > rows[best].v ? i : best), 0)
  // value area: from the POC, the larger neighbour is added until 70 % of the volume is inside
  let [from, to] = [poc, poc]
  let sum = rows[poc].v
  while (sum < total * 0.7 && (from > 0 || to < rows.length - 1)) {
    const below = rows[from - 1]?.v ?? -1
    const above = rows[to + 1]?.v ?? -1
    if (above >= below) sum += rows[++to].v
    else sum += rows[--from].v
  }
  const most = rows[poc].v
  return (
    <Fig h={215} label="Volume profile with its point of control and value area">
      <Pane x={[-1, 58]} y={[20, 100]}>
        <Candles bars={bars} />
        {rows.map((r, i) => (
          <Zone
            key={r.lo}
            x={[57 - (r.v / most) * 14, 57]}
            y={[r.lo + 0.4, r.lo + size - 0.4]}
            t={(i === poc ? 'warn' : i >= from && i <= to ? 'accent' : 'muted') as Tone}
          />
        ))}
        <Level y={rows[poc].lo + size / 2} t="warn" label="POC" at="left" />
        <Level y={rows[to].lo + size} t="accent" label="Value area high" at="left" />
        <Level
          y={rows[from].lo}
          t="accent"
          label="Value area low"
          at="right"
          place="below"
          x={[-1, 42]}
        />
      </Pane>
    </Fig>
  )
}

// ---------- Divergences (schematic oscillator) ----------

function DivergencePane({
  box,
  title,
  price,
  osc,
  at,
  t,
  labels
}: {
  box: Box
  title: string
  price: readonly Pt[]
  osc: readonly Pt[]
  at: readonly [number, number] // the two swings compared
  t: 'up' | 'down'
  labels: readonly [string, string] // of the second swing: price, oscillator
}): React.JSX.Element {
  const [l, tp, r, b] = box
  const cut = tp + (b - tp) * 0.6
  const pos = t === 'up' ? 'below' : 'above'
  const link = (pts: readonly Pt[]): Pt[] => at.map((x) => [x, lerpAt(pts, x)] as Pt)
  return (
    <>
      <Pane box={[l, tp, r, cut]} x={[-1, 31]} y={[0, 100]} title={title}>
        <Candles bars={walk(price, { seed: 89, noise: 0.3 })} />
        <Line pts={link(price)} t={t} thick />
        <Mark x={at[1]} y={lerpAt(price, at[1])} text={labels[0]} t={t} pos={pos} strong />
      </Pane>
      <Pane box={[l, cut + 4, r, b]} x={[-1, 31]} y={[0, 100]}>
        <Line pts={osc} t="violet" thick />
        <Line pts={link(osc)} t={t} thick />
        <Mark x={at[1]} y={lerpAt(osc, at[1])} text={labels[1]} t={t} pos={pos} strong />
      </Pane>
    </>
  )
}

export function RegularDivergence(): React.JSX.Element {
  const [a, b] = columns(2, 230)
  return (
    <Fig h={230} label="Regular divergences: price makes a new extreme, the oscillator does not">
      <DivergencePane
        box={a}
        title="Bullish"
        t="up"
        at={[8, 20]}
        price={[
          [0, 88],
          [8, 38],
          [13, 60],
          [20, 24],
          [30, 78]
        ]}
        osc={[
          [0, 70],
          [8, 24],
          [13, 62],
          [20, 42],
          [30, 86]
        ]}
        labels={['Lower low', 'Higher low']}
      />
      <DivergencePane
        box={b}
        title="Bearish"
        t="down"
        at={[8, 20]}
        price={[
          [0, 12],
          [8, 62],
          [13, 40],
          [20, 78],
          [30, 24]
        ]}
        osc={[
          [0, 30],
          [8, 78],
          [13, 40],
          [20, 60],
          [30, 14]
        ]}
        labels={['Higher high', 'Lower high']}
      />
    </Fig>
  )
}

export function HiddenDivergence(): React.JSX.Element {
  const [a, b] = columns(2, 230)
  return (
    <Fig h={230} label="Hidden divergences: price keeps its structure, the oscillator goes further">
      <DivergencePane
        box={a}
        title="Hidden bullish"
        t="up"
        at={[6, 19]}
        price={[
          [0, 44],
          [6, 22],
          [13, 72],
          [19, 42],
          [30, 94]
        ]}
        osc={[
          [0, 66],
          [6, 46],
          [13, 86],
          [19, 26],
          [30, 80]
        ]}
        labels={['Higher low', 'Lower low']}
      />
      <DivergencePane
        box={b}
        title="Hidden bearish"
        t="down"
        at={[6, 19]}
        price={[
          [0, 56],
          [6, 78],
          [13, 28],
          [19, 58],
          [30, 8]
        ]}
        osc={[
          [0, 36],
          [6, 54],
          [13, 16],
          [19, 76],
          [30, 22]
        ]}
        labels={['Lower high', 'Higher high']}
      />
    </Fig>
  )
}

// ---------- Combining ----------

export function LeadingLagging(): React.JSX.Element {
  const bars = walk(
    [
      [-20, 78],
      [-12, 86],
      [-4, 70],
      [2, 74],
      [12, 22],
      [15, 32],
      [18, 26],
      [32, 74],
      [35, 68],
      [46, 92]
    ],
    { seed: 91, noise: 0.3 }
  )
  const c = closes(bars)
  const strength = visible(points(bars, rsi(c, 9)))
  const fast = visible(points(bars, ema(c, 7)))
  const slow = visible(points(bars, ema(c, 20)))
  const early = strength.find((p, i) => i > 0 && p[1] >= 30 && strength[i - 1][1] < 30)
  const late = crossings(fast, slow).find((x) => x[2] && x[0] > 12)
  return (
    <Fig h={235} label="RSI leaves oversold near the low, the averages cross much later">
      <Pane box={[4, 4, 356, 155]} x={[-1, 47]} y={[8, 98]}>
        {early && <VLine x={early[0]} t="violet" />}
        {late && <VLine x={late[0]} t="accent" />}
        <Candles bars={visible(bars)} dim />
        <Line pts={slow} t="warn" thick />
        <Line pts={fast} t="accent" thick />
        {early && <Mark x={early[0]} y={90} text="Early, less certain" t="violet" pos="on" />}
        {late && <Mark x={late[0]} y={16} text="Late, more certain" t="accent" pos="on" />}
      </Pane>
      <Pane box={[4, 159, 356, 231]} x={[-1, 47]} y={[0, 100]}>
        {early && <VLine x={early[0]} t="violet" />}
        <Level y={30} label="30" at="right" place="below" />
        <Line pts={strength} t="violet" thick />
        <Text x={10} y={172} text="RSI" t="violet" anchor="start" />
      </Pane>
    </Fig>
  )
}
