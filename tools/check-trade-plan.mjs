// Checks the trade plan of rule strategies (stop, targets, scale-in: src/main/strategy/ruleBroker.ts), which PineTS cannot play.
// 1. Small cases worked out by hand: gaps, stop and target in the same bar, margin call, partial exits, sizes.
// 2. A second broker written apart (below), from the rules of src/shared/ruleStrategy.ts, plays the same signals: every trade
//    (times, prices, size, fees, result) must be the same, for each kind of stop, target and scale-in step, long, short and both.
// Prices drawn from a fixed seed: no network and no cache needed. Usage: node tools/check-trade-plan.mjs
import { rolldown } from 'rolldown'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const bundle = await rolldown({ input: 'tools/rule-broker/plan.ts', platform: 'node' })
const { output } = await bundle.generate({ format: 'esm' })
const file = join(mkdtempSync(join(tmpdir(), 'trade-plan-')), 'plan.mjs')
writeFileSync(file, output[0].code)
const { nativeRuleBacktest, sanitizeRiskPlan } = await import(pathToFileURL(file).href)

const DAY = 86_400
const START = Date.UTC(2024, 0, 1) / 1000
const r2 = (v) => Number((Math.round(v / 0.01) * 0.01).toFixed(2))
const settingsOf = (patch = {}) => ({
  initialCapital: 10_000,
  qtyPercent: 100,
  commissionPct: 0,
  slippageTicks: 0,
  fromDate: '',
  toDate: '',
  ...patch
})
const planOf = ({ stop, targets, scaleIn, volatility }) =>
  sanitizeRiskPlan({
    stop: stop ? { on: true, ...stop } : undefined,
    targets: targets ? { on: true, levels: targets } : undefined,
    scaleIn: scaleIn ? { on: true, ...scaleIn } : undefined,
    volatility: volatility ? { on: true, ...volatility } : undefined
  })
const signalsOf = (n, patch) => ({
  ...Object.fromEntries(
    ['enterLong', 'exitLong', 'enterShort', 'exitShort'].map((g) => [g, Array(n).fill(false)])
  ),
  ...patch
})

// ---------- 1. By hand ----------
// Each bar: [open, high, low, close]. The entry signal is on the first bar, so the fill is at the open of the second.
const barsOf = (rows) =>
  rows.map(([open, high, low, close], i) => ({
    time: START + i * DAY,
    open,
    high,
    low,
    close,
    volume: 1
  }))
const FLAT = [100, 101, 99, 100]
const HAND = [
  {
    name: 'long, stop 5 %, gap under the stop: filled at the open',
    bars: [FLAT, FLAT, [90, 92, 88, 91], FLAT],
    plan: { stop: { mode: 'pct', value: 5 } },
    trades: [[100, 90, 100, -1000, 'Stop']]
  },
  {
    name: 'short, stop 5 %, gap over the stop: filled at the open (size 40 %)',
    dir: -1,
    set: { qtyPercent: 40 },
    bars: [FLAT, FLAT, [110, 112, 108, 109], FLAT],
    plan: { stop: { mode: 'pct', value: 5 } },
    trades: [[100, 110, 40, -400, 'Stop']]
  },
  {
    name: 'long, stop at its price with 3 ticks of slippage on both sides',
    set: { slippageTicks: 3 },
    bars: [FLAT, FLAT, [100, 100.5, 94, 95], FLAT],
    plan: { stop: { mode: 'price', value: 96 } },
    // 10000 / 100.03 = 99.970008 units
    trades: [[100.03, 95.97, 99.970008, -405.87823, 'Stop']]
  },
  {
    name: 'long, stop and target in one bar, the high nearer the open: target first',
    bars: [FLAT, FLAT, [100, 106, 90, 95], FLAT],
    plan: { stop: { mode: 'pct', value: 5 }, targets: [{ mode: 'pct', pct: 5, sell: 100 }] },
    trades: [[100, 105, 100, 500, 'TP 1']]
  },
  {
    name: 'long, stop and target in one bar, the low nearer the open: stop first',
    bars: [FLAT, FLAT, [100, 110, 94, 108], FLAT],
    plan: { stop: { mode: 'pct', value: 5 }, targets: [{ mode: 'pct', pct: 5, sell: 100 }] },
    trades: [[100, 95, 100, -500, 'Stop']]
  },
  {
    name: 'short, stop and target in one bar, the low nearer the open: target first (size 40 %)',
    dir: -1,
    set: { qtyPercent: 40 },
    bars: [FLAT, FLAT, [100, 110, 94, 108], FLAT],
    plan: { stop: { mode: 'pct', value: 5 }, targets: [{ mode: 'pct', pct: 5, sell: 100 }] },
    trades: [[100, 95, 40, 200, 'TP 1']]
  },
  {
    name: 'long, gap over the target: filled at the better open',
    bars: [FLAT, FLAT, [112, 113, 111, 112], FLAT],
    plan: { targets: [{ mode: 'pct', pct: 5, sell: 100 }] },
    trades: [[100, 112, 100, 1200, 'TP 1']]
  },
  {
    name: 'long, 50 % at +5 % then the stop at breakeven, commission 0.1 %',
    set: { commissionPct: 0.1 },
    bars: [FLAT, FLAT, [100, 106, 99.5, 104], [104, 104.5, 98, 99], FLAT],
    plan: {
      stop: { mode: 'pct', value: 5, breakeven: true },
      targets: [{ mode: 'pct', pct: 5, sell: 50 }]
    },
    // 10000 / (100 × 1.001) = 99.900099 units; half = 49.950049, the rest 49.95005
    trades: [
      [100, 105, 49.950049, 49.950049 * (5 - 0.1 - 0.105), 'TP 1'],
      [100, 100, 49.95005, 49.95005 * -0.2, 'Stop']
    ]
  },
  {
    name: 'long bought in three parts (15 / 30 / 55) at -5 % and -10 %, target from the average entry',
    bars: [FLAT, FLAT, [100, 100.5, 94, 94], [94, 95, 89, 90], [90, 101, 89.5, 100], FLAT],
    plan: {
      targets: [{ mode: 'pct', pct: 5, sell: 100 }],
      scaleIn: {
        first: 15,
        steps: [
          { weight: 30, trigger: 'move', value: 5 },
          { weight: 55, trigger: 'move', value: 10 }
        ]
      }
    },
    // average (15 × 100 + 30 × 95 + 55 × 90) / 100 = 93, target 97.65
    trades: [
      [100, 97.65, 15, 15 * -2.35, 'TP 1'],
      [95, 97.65, 30, 30 * 2.65, 'TP 1'],
      [90, 97.65, 55, 55 * 7.65, 'TP 1']
    ]
  },
  {
    name: 'long, stop price above the fill: closed at once, not where the bar comes back to it',
    bars: [FLAT, [95, 101, 80, 90], FLAT],
    plan: { stop: { mode: 'price', value: 100 } },
    trades: [[95, 95, 105.263157, 0, 'Stop']]
  },
  {
    name: 'short at 100 % of the equity, the price rises: margin call of 4 × the deficit',
    dir: -1,
    bars: [FLAT, [100, 100, 99, 99.5], [100, 102, 99.8, 100], FLAT],
    plan: {},
    // at 102: equity 9800 against 10200 needed, deficit 400 / 102 = 3.921568 units, 4 × = 15.686272 bought back.
    trades: [
      [100, 102, 15.686272, -31.372544, 'margin'],
      [100, null, 84.313728, null, undefined]
    ]
  },
  {
    name: 'short in the money, stop far away: account under zero is closed whole by the calls',
    dir: -1,
    bars: [FLAT, [100, 100, 99, 99.5], [250, 260, 240, 250], FLAT],
    plan: {},
    // at the open 250: equity -5000, everything is bought back at 250
    trades: [[100, 250, 100, -15000, 'margin']]
  }
]

let bad = 0
const near = (a, b, tol = 1e-6) =>
  a === null || b === null ? a === b : Math.abs(a - b) <= tol * Math.max(1, Math.abs(a))
for (const { name, dir = 1, set, bars, plan, trades } of HAND) {
  const candles = barsOf(bars)
  const signals = signalsOf(candles.length, {
    [dir === 1 ? 'enterLong' : 'enterShort']: candles.map((_, i) => i === 0)
  })
  const report = nativeRuleBacktest(signals, candles, settingsOf(set), 1, {
    risk: planOf(plan),
    stepSignals: []
  })
  const got = report.trades.map((t) => [
    t.entryPrice,
    t.exitPrice,
    t.size,
    t.profit,
    t.exitId ?? t.exitKind
  ])
  const ok =
    got.length === trades.length &&
    got.every((g, i) => g.every((v, k) => (k === 4 ? v === trades[i][4] : near(v, trades[i][k]))))
  if (!ok) bad++
  console.log(`${ok ? 'ok  ' : 'DIFF'} ${name}`)
  if (!ok) console.log(`   expected ${JSON.stringify(trades)}\n   got      ${JSON.stringify(got)}`)
}

// ---------- 2. The second broker ----------
const floor6 = (q) => (q > 0 ? Math.floor(q * 1e6 * (1 + 1e-10)) / 1e6 : 0)
// Wilder's average of the true range: the mean of the first `len`, then 1 / len of each new one
const atrOf = (bars, len, i) => {
  if (i < len - 1) return null
  const tr = (k) =>
    k === 0
      ? bars[0].high - bars[0].low
      : Math.max(bars[k].high, bars[k - 1].close) - Math.min(bars[k].low, bars[k - 1].close)
  let v = 0
  for (let k = 0; k < len; k++) v += tr(k) / len
  for (let k = len; k <= i; k++) v += (tr(k) - v) / len
  return v
}
const windowOf = (bars, end, len) => bars.slice(Math.max(0, end - len + 1), end + 1)
const farthest = (bars, up) =>
  up ? Math.max(...bars.map((b) => b.high)) : Math.min(...bars.map((b) => b.low))

// One position at a time, no margin call (the sizes used here never need one)
// enter: 1 long, -1 short, 0 nothing, for each bar
function secondBroker(bars, { enter, exit, stepSignals }, set, plan) {
  let dir = 1 // of the position held
  const { stop, targets, scaleIn } = plan
  const fee = set.commissionPct / 100
  const slip = set.slippageTicks / 100
  const steps = scaleIn.on ? scaleIn.steps : []
  const parts = Math.max(100, scaleIn.first + steps.reduce((s, x) => s + x.weight, 0))
  let cash = set.initialCapital // closed results, entry fees paid at once
  const rows = []
  let p = null
  let order = null

  const stopAt = (fill, i) => {
    if (!stop.on) return null
    const past = windowOf(bars, i - 1, stop.length)
    const a = atrOf(bars, stop.length, i - 1)
    const v = {
      pct: () => fill * (1 - (dir * stop.value) / 100),
      price: () => stop.value,
      atr: () => (a === null ? null : fill - dir * stop.value * a),
      swing: () => farthest(past, dir < 0) * (1 - (dir * stop.value) / 100),
      chandelier: () => (a === null ? null : farthest(past, dir > 0) - dir * stop.value * a)
    }[stop.mode]()
    return v === null ? null : r2(v)
  }
  // confirmed swings beyond the fill: 3 bars on each side, among the `len` bars closed before the fill
  const swingAt = (fill, i, rank, len) => {
    const side = (b) => (dir > 0 ? b.high : -b.low)
    const found = new Set()
    for (let j = Math.max(3, i - len); j + 3 <= i - 1; j++) {
      const v = side(bars[j])
      const before = bars.slice(j - 3, j).every((b) => v > side(b))
      const after = bars.slice(j + 1, j + 4).every((b) => v >= side(b))
      if (before && after && v > dir * fill) found.add(v)
    }
    const v = [...found].sort((a, b) => a - b)[rank - 1]
    return v === undefined ? null : dir * v
  }
  const size = () => p.lots.reduce((s, l) => s + l.qty, 0)
  const average = () => p.cost / p.bought
  const worth = (price) =>
    cash + (p ? p.lots.reduce((s, l) => s + dir * (price - l.price) * l.qty, 0) : 0)
  const buy = (qty, price, time) => {
    cash -= qty * price * fee
    p.lots.push({ qty, price, time, fee: qty * price * fee })
    p.cost += qty * price
    p.bought += qty
  }
  const sell = (wanted, price, time, why) => {
    let left = wanted
    while (left > 1e-9 && p.lots.length > 0) {
      const lot = p.lots[0]
      const qty = Math.min(lot.qty, left)
      const inFee = (lot.fee * qty) / lot.qty
      const outFee = qty * price * fee
      const gross = dir * (price - lot.price) * qty
      cash += gross - outFee
      rows.push({
        in: lot.time,
        out: time,
        a: lot.price,
        b: price,
        qty,
        fees: inFee + outFee,
        result: gross - inFee - outFee,
        why
      })
      lot.qty = Number((lot.qty - qty).toFixed(10))
      lot.fee -= inFee
      left -= qty
      if (lot.qty < 1e-9) p.lots.shift()
    }
    if (p.lots.length === 0) p = null
  }
  const addStep = (k, price, time) => {
    p.step = k + 1
    p.waits = false
    const free = worth(price) - size() * price // a leftover under 0.01 % of the account buys nothing
    const room = free < worth(price) * 1e-4 ? 0 : free / (price * (1 + fee)) / (1 + 1e-9)
    const qty = Math.min(floor6((p.full * steps[k].weight) / parts), floor6(room))
    if (qty > 0) buy(qty, price, time)
  }
  const open = (side, i) => {
    dir = side
    const price = bars[i].open + dir * slip
    const full = floor6((cash * set.qtyPercent) / 100 / (price * (1 + fee)) / (1 + 1e-9))
    p = { lots: [], cost: 0, bought: 0, full, step: 0, target: 0, sold: 0, waits: false }
    buy(scaleIn.on ? floor6((full * scaleIn.first) / parts) : full, price, bars[i].time)
    p.stop = stopAt(price, i)
    const risk = p.stop === null ? null : Math.abs(price - p.stop)
    p.targets = (targets.on ? targets.levels : []).map((t) => {
      const a = atrOf(bars, t.length, i - 1)
      return {
        pct: () => (avg) => avg * (1 + (dir * t.pct) / 100),
        atr: () => (a === null ? null : (avg) => avg + dir * t.pct * a),
        r: () => (risk ? (avg) => avg + dir * t.pct * risk : null),
        swing: () => {
          const v = swingAt(price, i, t.pct, t.length)
          return v === null ? null : () => v
        }
      }[t.mode]()
    })
    p.steps = steps.map((s) => {
      if (s.trigger === 'rules') return 'rules'
      const way = dir * (s.favour ? 1 : -1)
      const a = atrOf(bars, s.length, i - 1)
      const at = {
        move: () => price * (1 + (way * s.value) / 100),
        atr: () => (a === null ? null : price + way * s.value * a),
        r: () => (risk ? price + way * s.value * risk : null),
        price: () => s.value
      }[s.trigger]()
      const favour = s.trigger === 'price' ? dir * s.value > dir * price : s.favour
      return at === null ? null : { at: r2(at), favour }
    })
  }
  const skipUnknown = () => {
    while (p.step < steps.length && p.steps[p.step] === null) p.step++
    while (p.target < p.targets.length && p.targets[p.target] === null) p.target++
  }
  // The orders waiting around the price: { at, way } = reached when way × price >= way × at
  const waiting = () => {
    skipUnknown()
    const step = p.steps[p.step]
    const target = p.targets[p.target]
    return [
      ...(p.stop === null ? [] : [{ what: 'stop', at: p.stop, way: -dir }]),
      ...(step && step !== 'rules' && !p.waits
        ? [{ what: 'step', at: step.at, way: step.favour ? dir : -dir, favour: step.favour }]
        : []),
      ...(target ? [{ what: 'target', at: r2(target(average())), way: dir }] : [])
    ]
  }
  const play = (o, price, time) => {
    if (o.what === 'stop') return sell(size(), price - dir * slip, time, 'Stop')
    if (o.what === 'step') {
      if (steps[p.step].withRules) p.waits = true
      else addStep(p.step, price + (o.favour ? dir * slip : 0), time)
      return undefined
    }
    if (p.frozen === undefined) {
      p.frozen = size()
      p.step = steps.length
      const even = r2(average())
      if (stop.on && stop.breakeven && (p.stop === null || dir * even > dir * p.stop)) p.stop = even
    }
    const { sell: share } = targets.levels[p.target]
    const name = `TP ${p.target + 1}`
    p.target++
    p.sold += share
    return sell(
      p.sold >= 100 ? size() : Math.min(size(), floor6((p.frozen * share) / 100)),
      price,
      time,
      name
    )
  }
  // The price walks from a to b; a gap jumps there, and what it crossed is filled where it lands
  const walk = (from, b, time, gap) => {
    let a = from
    while (p) {
      const move = Math.sign(b - a)
      const reached = waiting()
        // behind the price already: filled where the price is
        .map((o) => ({ ...o, gone: o.way * a >= o.way * o.at }))
        .filter((o) => (o.gone && !gap) || (o.way * b >= o.way * o.at && (gap || o.way === move)))
      const way = (o) => (o.gone ? 0 : Math.abs(o.at - a))
      const first = reached.sort((x, y) => way(x) - way(y))[0]
      if (!first) return
      const price = gap ? b : first.gone ? a : first.at
      play(first, price, time)
      a = gap ? a : price
    }
  }

  bars.forEach((bar, i) => {
    const before = p
    if (order === 'exit' && p) sell(size(), bar.open - dir * slip, bar.time, 'signal')
    else if (order?.enter && order.enter !== (p && dir)) {
      if (p) sell(size(), bar.open - dir * slip, bar.time, 'reverse')
      open(order.enter, i)
    } else if (order?.step !== undefined && p && p.step === order.step)
      addStep(order.step, bar.open + dir * slip, bar.time)
    order = null
    if (p && p === before) {
      if (stop.on && stop.mode === 'chandelier') {
        const moved = stopAt(bar.open, i)
        if (moved !== null && (p.stop === null || dir * moved > dir * p.stop)) p.stop = moved
      }
      walk(bars[i - 1].close, bar.open, bar.time, true)
    }
    const upFirst = bar.high - bar.open <= bar.open - bar.low
    const points = upFirst ? [bar.high, bar.low, bar.close] : [bar.low, bar.high, bar.close]
    points.reduce((a, b) => (walk(a, b, bar.time, false), b), bar.open)
    if (i === bars.length - 1) return
    if (enter[i] && (!p || enter[i] === -dir)) order = { enter: enter[i] }
    else if (p && exit[i]) order = 'exit'
    else if (p) {
      skipUnknown()
      if ((p.steps[p.step] === 'rules' || p.waits) && stepSignals[p.step]?.[i])
        order = { step: p.step }
    }
  })
  return {
    rows,
    open: p ? p.lots.map((l) => ({ in: l.time, a: l.price, qty: l.qty })) : [],
    cash
  }
}

// ---------- Series and cases ----------
// Mulberry32: the same prices at each run
const randomOf = (seed) => {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const seriesOf = (seed, n = 1500) => {
  const random = randomOf(seed)
  let last = 100
  return Array.from({ length: n }, (_, i) => {
    const gap = random() < 0.08 ? (random() - 0.5) * 0.14 : 0 // some opens far from the last close
    const open = r2(Math.max(5, last * (1 + gap)))
    const close = r2(Math.max(5, open * (1 + (random() - 0.5) * 0.06 + (100 - open) * 0.0003)))
    const high = r2(Math.max(open, close) * (1 + random() * 0.03))
    const low = r2(Math.min(open, close) * (1 - random() * 0.03))
    last = close
    return { time: START + i * DAY, open, high, low, close, volume: 1 }
  })
}
const STOPS = {
  'stop %': { mode: 'pct', value: 6 },
  'stop price': { mode: 'price', value: 100 },
  'stop ATR': { mode: 'atr', value: 2, length: 14 },
  'stop swing': { mode: 'swing', value: 0.5, length: 10 },
  'stop chandelier': { mode: 'chandelier', value: 3, length: 22 },
  'stop % + breakeven': { mode: 'pct', value: 6, breakeven: true },
  'stop chandelier + breakeven': { mode: 'chandelier', value: 3, length: 22, breakeven: true }
}
const TARGETS = {
  'target %': [
    { mode: 'pct', pct: 4, sell: 50 },
    { mode: 'pct', pct: 9, sell: 50 }
  ],
  'target ATR': [
    { mode: 'atr', pct: 1, sell: 30, length: 14 },
    { mode: 'atr', pct: 2.5, sell: 30, length: 10 }
  ],
  'target R': [
    { mode: 'r', pct: 1, sell: 40 },
    { mode: 'r', pct: 2, sell: 60 }
  ],
  'target swing': [
    { mode: 'swing', pct: 1, sell: 50, length: 100 },
    { mode: 'swing', pct: 2, sell: 25, length: 100 }
  ],
  'one target, all of it': [{ mode: 'pct', pct: 5, sell: 100 }]
}
const step = (trigger, value, extra = {}) => ({ weight: 35, trigger, value, length: 14, ...extra })
const STEPS = {
  'step -%': [step('move', 3), step('move', 6, { weight: 50 })],
  'step +%': [step('move', 3, { favour: true }), step('move', 6, { favour: true, weight: 50 })],
  'step -ATR': [step('atr', 1), step('atr', 2)],
  'step +ATR': [step('atr', 1, { favour: true }), step('atr', 2, { favour: true })],
  'step -R': [step('r', 0.4), step('r', 0.8)],
  'step +R': [step('r', 0.4, { favour: true }), step('r', 0.8, { favour: true })],
  'step price': [step('price', 100), step('price', 90)],
  'step on conditions': [step('rules', 0), step('rules', 0)],
  'step -% + conditions': [step('move', 2, { withRules: true }), step('move', 5)],
  'step +% + conditions': [step('move', 2, { favour: true, withRules: true }), step('rules', 0)]
}
const CASES = [
  ...Object.keys(STOPS).map((s) => ({ stop: s })),
  ...Object.keys(TARGETS).flatMap((t) => [{ target: t }, { target: t, stop: 'stop ATR' }]),
  ...Object.keys(STEPS).flatMap((s) => [
    { steps: s, stop: 'stop %' },
    { steps: s, stop: 'stop chandelier + breakeven', target: 'target ATR' },
    { steps: s, target: 'target %' }
  ]),
  ...Object.keys(STOPS).flatMap((s) => Object.keys(TARGETS).map((t) => ({ stop: s, target: t })))
]
// the shorts stay small enough for the price to double without a margin call
const SETTINGS = {
  1: [
    settingsOf({ commissionPct: 0.05, slippageTicks: 2 }),
    settingsOf({ qtyPercent: 60, commissionPct: 0.1 })
  ],
  [-1]: [
    settingsOf({ qtyPercent: 25, commissionPct: 0.05, slippageTicks: 2 }),
    settingsOf({ qtyPercent: 15 })
  ]
}
SETTINGS[0] = SETTINGS[-1] // long and short, an entry of the other side reverses the position

const every = (random, share) => (_, i) => i > 30 && random() < share
const totals = { trades: 0, runs: 0, ties: 0 }
const count = {}
for (const c of CASES) {
  for (const dir of [1, -1, 0]) {
    let failed = null
    let trades = 0
    for (const [k, set] of SETTINGS[dir].entries())
      for (const seed of [11, 22, 33]) {
        const bars = seriesOf(seed)
        const random = randomOf(seed * 7 + k)
        const some = bars.map(every(random, 0.12))
        const enter = some.map((on) => (on ? dir || (random() < 0.5 ? 1 : -1) : 0))
        const exit = bars.map(every(random, 0.02))
        const stepSignals = [0, 1].map(() => bars.map(every(random, 0.15)))
        const risk = planOf({
          stop: STOPS[c.stop],
          targets: TARGETS[c.target],
          scaleIn: c.steps && { first: 15, steps: STEPS[c.steps] }
        })
        const signals = signalsOf(bars.length, {
          enterLong: enter.map((d) => d === 1),
          enterShort: enter.map((d) => d === -1),
          exitLong: exit,
          exitShort: exit
        })
        const app = nativeRuleBacktest(signals, bars, set, 1, { risk, stepSignals })
        const own = secondBroker(bars, { enter, exit, stepSignals }, set, risk)
        // both leave a last lot of a few millionths now and then, not always the same: the quantities are cut to 0.000001
        const DUST = 5e-6
        const closed = app.trades.filter((t) => t.exitTime !== null && t.size > DUST)
        const rows = own.rows.filter((r) => r.qty > DUST)
        totals.runs++
        trades += closed.length
        for (const t of closed) {
          const why = t.exitId ?? t.exitKind
          count[why] = (count[why] ?? 0) + 1
        }
        // a level half way between two ticks may be rounded either way, the sizes after it follow by a hair: counted
        const price = (x, y) => Math.abs(x - y) < 0.0101
        const same = (t, r) =>
          !!t &&
          !!r &&
          t.entryTime === r.in &&
          t.exitTime === r.out &&
          price(t.entryPrice, r.a) &&
          price(t.exitPrice, r.b) &&
          Math.abs(t.size - r.qty) < DUST + 1e-4 * t.size &&
          Math.abs(t.fees - r.fees) < 0.005 &&
          Math.abs(t.profit - r.result) <
            0.01 + 0.0101 * t.size * Number(!near(t.exitPrice, r.b)) &&
          (t.exitId ?? t.exitKind) === r.why
        totals.ties += closed.filter(
          (t, i) => rows[i] && !(near(t.entryPrice, rows[i].a) && near(t.exitPrice, rows[i].b))
        ).length
        const at = Array.from({ length: Math.max(closed.length, rows.length) }, (_, i) => i).find(
          (i) => !same(closed[i], rows[i])
        )
        const openApp = app.trades.filter((t) => t.exitTime === null && t.size > DUST).length
        const openOwn = own.open.filter((l) => l.qty > DUST).length
        if (at !== undefined)
          failed ??= `seed ${seed}, ${JSON.stringify(set)}, trade ${at}\n   app ${JSON.stringify(closed[at])}\n   own ${JSON.stringify(rows[at])}`
        else if (openApp !== openOwn || Math.abs(app.netProfit + 10_000 - own.cash) > 0.5)
          failed ??= `seed ${seed}: open lots ${openApp} / ${openOwn}, cash ${app.netProfit + 10_000} / ${own.cash}`
      }
    totals.trades += trades
    const label = `${{ 1: 'long ', [-1]: 'short', 0: 'both ' }[dir]} · ${[c.stop, c.target, c.steps].filter(Boolean).join(' · ')}`
    if (failed) {
      bad++
      console.log(`DIFF ${label}: ${failed}`)
    } else console.log(`ok   ${label} (${trades} trades)`)
  }
}
if (totals.ties > 5) bad++

// ---------- 3. Size by volatility ----------
// The size of each entry worked out again from the bars closed before its fill; the bars from the fill on must not count.
{
  const LEN = 20
  const TARGET = 15
  const bars = seriesOf(11)
  const random = randomOf(5)
  const enter = bars.map(every(random, 0.12))
  const exit = bars.map(every(random, 0.1))
  const run = (list, plan) =>
    nativeRuleBacktest(
      signalsOf(list.length, { enterLong: enter, exitLong: exit }),
      list,
      settingsOf(),
      1,
      {
        risk: planOf(plan),
        stepSignals: []
      }
    ).trades
  const perYear = ((bars.length - 1) * 365.25 * DAY) / (bars.at(-1).time - bars[0].time)
  const shareAt = (i) => {
    const moves = bars.slice(i - LEN, i).map((b, k) => b.close / bars[i - LEN + k - 1].close - 1)
    const mean = moves.reduce((s, v) => s + v, 0) / LEN
    const sd = Math.sqrt(moves.reduce((s, v) => s + (v - mean) ** 2, 0) / LEN)
    return Math.min(1, TARGET / (sd * Math.sqrt(perYear) * 100))
  }
  const report = (name, ok, more = '') => {
    if (!ok) bad++
    console.log(`${ok ? 'ok  ' : 'DIFF'} size by volatility: ${name}${more}`)
  }
  const plan = { volatility: { target: TARGET, length: LEN } }
  const sized = run(bars, plan)
  const indexOf = new Map(bars.map((b, i) => [b.time, i]))
  let equity = 10_000
  const fits = sized.map((t) => {
    const share = shareAt(indexOf.get(t.entryTime))
    const ok =
      Math.abs(t.sizeShare - share) < 1e-9 &&
      Math.abs(t.size - (equity * share) / t.entryPrice) < 1e-4 * t.size
    equity += t.profit ?? 0
    return ok
  })
  const cut = sized.filter((t) => t.sizeShare < 1).length
  report(
    'size of each entry',
    sized.length > 10 && cut > 5 && fits.every(Boolean),
    ` (${sized.length} trades, ${cut} cut)`
  )
  const last = sized.at(-1)
  const from = indexOf.get(last.entryTime)
  const wild = bars.map((b, i) =>
    i < from ? b : { ...b, high: b.high * 3, close: b.close * (i % 2 ? 2 : 0.6), low: b.low / 3 }
  )
  report(
    'the bars from the fill on do not count',
    run(wild, plan).find((t) => t.entryTime === last.entryTime)?.sizeShare === last.sizeShare
  )
  const bare = (list) => JSON.stringify(list.map(({ sizeShare: _, ...t }) => t))
  report(
    'a target never reached = the whole size',
    bare(run(bars, { volatility: { target: 1000, length: LEN } })) === bare(run(bars, {}))
  )
}
console.log(
  `\n${bad === 0 ? 'all equal' : `${bad} case(s) differ`} · ${totals.runs} runs, ${totals.trades} trades, ${totals.ties} rounded to the other tick (${Object.entries(
    count
  )
    .map(([why, n]) => `${why} ${n}`)
    .join(', ')})`
)
process.exit(bad === 0 ? 0 : 1)
