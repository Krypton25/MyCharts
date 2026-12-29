// Checks the paper trading account (src/shared/paper.ts) on cases worked out by hand: waiting orders, liquidation, strategies
// followed live, and the trades closed in several parts in the Journal (src/shared/tradeResult.ts). Usage: node tools/check-paper.mjs
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// The sources import each other without the extension, as Vite allows
registerHooks({
  resolve: (specifier, context, next) => {
    if (!specifier.startsWith('.') || !context.parentURL) return next(specifier, context)
    const url = new URL(specifier, context.parentURL)
    return next(existsSync(fileURLToPath(url) + '.ts') ? url.href + '.ts' : specifier, context)
  }
})
const source = (name) =>
  import(pathToFileURL(join(import.meta.dirname, `../src/shared/${name}.ts`)).href)
const { applyPrices, liveTrades, newPortfolio, summarize } = await source('paper')
const { closedResult, isClosed, leftToClose } = await source('tradeResult')

let bad = 0
const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b))
const check = (name, got, expected) => {
  const same = (g, e) =>
    typeof e === 'number'
      ? typeof g === 'number' && near(g, e)
      : Array.isArray(e)
        ? Array.isArray(g) && g.length === e.length && e.every((x, i) => same(g[i], x))
        : g === e
  const ok = same(got, expected)
  if (!ok) bad++
  console.log(`${ok ? 'ok  ' : 'DIFF'} ${name}`)
  if (!ok)
    console.log(`   expected ${JSON.stringify(expected)}\n   got      ${JSON.stringify(got)}`)
}

// ---------- Orders and liquidation ----------
const T0 = 1_800_000_000 // s, start of a minute
const bar = (minute, open, high, low, close) => ({
  time: T0 + minute * 60,
  open,
  high,
  low,
  close,
  volume: 1
})
const trade = (patch) => ({
  id: 'entry',
  t: (T0 + 30) * 1000,
  providerId: 'x',
  symbol: 'A',
  kind: 'perp',
  side: 'buy',
  qty: 500,
  price: 100,
  fee: 25,
  leverage: 10,
  src: 'manual',
  ...patch
})
const order = (patch) => ({
  id: 'o',
  createdAt: (T0 + 30) * 1000,
  providerId: 'x',
  symbol: 'A',
  kind: 'perp',
  side: 'sell',
  type: 'stop',
  trigger: 95,
  sizeUsd: 95 * 500,
  leverage: 10,
  ...patch
})
const account = (trades, orders = []) => ({
  ...newPortfolio('P'),
  createdAt: T0 * 1000,
  trades,
  orders
})
const play = (p, bars, others = {}) => {
  const all = { A: bars, ...others }
  const fresh = Object.fromEntries(
    Object.entries(all).map(([s, b]) => [`x|${s}`, { last: b.at(-1).close, bars: b }])
  )
  const last = Object.fromEntries(Object.entries(fresh).map(([k, v]) => [k, v.last]))
  const now = (T0 + 3600) * 1000
  const r = applyPrices({ portfolios: [p], active: p.id }, fresh, last, now)
  return {
    trades: [...r.filled, ...r.liquidated].map((x) => [x.src, x.symbol, x.side, x.qty, x.price]),
    rejected: r.rejected,
    equity: summarize(r.state.portfolios[0], last, now).equity
  }
}
// 10,000 - 25 of fees, 500 units bought at 100: nothing is left at 9975 + 500 (x - 100) - 500 x 0.0005 x = 0
const LONG_ZERO = (50_000 - 9_975) / (500 * 0.9995)
const SHORT_ZERO = (50_000 + 9_975) / (500 * 1.0005)

const wick = play(account([trade()]), [bar(0, 100, 100, 100, 100), bar(1, 100, 101, 78, 96)])
check('long: a wick past the limit liquidates', wick.trades, [
  ['liquidation', 'A', 'sell', 500, LONG_ZERO]
])
check('   and the account stops at 0', wick.equity, 0)
const short = play(account([trade({ side: 'sell' })]), [
  bar(0, 100, 100, 100, 100),
  bar(1, 100, 125, 99, 101)
])
check('short: the wick above', short.trades, [['liquidation', 'A', 'buy', 500, SHORT_ZERO]])
const gap = play(account([trade()]), [bar(0, 100, 100, 100, 100), bar(1, 60, 62, 55, 58)])
check(
  'a bar that opens far past the limit: still 0',
  [gap.trades[0][4], gap.equity],
  [LONG_ZERO, 0]
)
check(
  'a wick that stays above the limit: nothing',
  play(account([trade()]), [bar(0, 100, 100, 100, 100), bar(1, 100, 101, 81, 96)]).trades,
  []
)
check(
  'a wick of the minute the position was opened in: nothing, it may be older',
  play(account([trade()]), [bar(0, 100, 100, 70, 100), bar(1, 100, 101, 99, 100)]).trades,
  []
)
check(
  'a protective stop on the way comes first',
  Object.values(
    play(account([trade()], [order()]), [bar(0, 100, 100, 100, 100), bar(1, 100, 101, 70, 90)])
  ),
  [[['stop', 'A', 'sell', 500, 95]], [], 10_000 - 25 - 2_500 - 500 * 95 * 0.0005]
)
check(
  'a stop past the limit comes too late: liquidated, then refused in the next bar',
  Object.values(
    play(account([trade()], [order({ trigger: 75, sizeUsd: 75 * 500 })]), [
      bar(0, 100, 100, 100, 100),
      bar(1, 100, 101, 78, 90),
      bar(2, 90, 91, 74, 80)
    ])
  ),
  [[['liquidation', 'A', 'sell', 500, LONG_ZERO]], ['A: Not enough free capital for this order'], 0]
)
check(
  'a limit filled in a bar: its low does not count against the new position',
  play(account([], [order({ side: 'buy', type: 'limit', trigger: 95, sizeUsd: 50_000 })]), [
    bar(0, 100, 100, 100, 100),
    bar(1, 100, 100, 60, 96)
  ]).trades,
  [['limit', 'A', 'buy', 50_000 / 95, 95]]
)
// 100 of coin B bought at 50 and still at 50, 5 of fee to buy and 5 to sell: 9965 + 500 (x - 100) - 0.25 x = 0
const both = play(
  account([
    trade(),
    trade({ id: 'b', symbol: 'B', kind: 'spot', qty: 100, price: 50, fee: 5, leverage: 1 })
  ]),
  [bar(0, 100, 100, 100, 100), bar(1, 100, 101, 78, 96)],
  { B: [bar(0, 50, 50, 50, 50), bar(1, 50, 50, 50, 50)] }
)
check('a perpetual and a coin: all is sold, the account at 0', Object.values(both), [
  [
    ['liquidation', 'A', 'sell', 500, 40_035 / 499.75],
    ['liquidation', 'B', 'sell', 100, 50]
  ],
  [],
  0
])

// ---------- A strategy followed live ----------
const row = (entryId, day, price, size, exitDay = null, exitId) => ({
  dir: 'long',
  entryId,
  entryTime: day * 86_400,
  entryPrice: price,
  exitTime: exitDay === null ? null : exitDay * 86_400,
  exitPrice: exitDay === null ? null : 120,
  size,
  profit: null,
  fees: 0,
  exitId
})
const run = {
  id: 'r',
  providerId: 'x',
  symbol: 'A',
  kind: 'spot',
  sizeUsd: 1000,
  startedAt: 5 * 86_400_000
}
const brief = (trades) => trades.map((x) => [x.side, x.t / 86_400_000, x.qty, x.price])
// 15 / 30 / 55 of 1000 at 100: 10 units in all, 1.5, 3 and 5.5
const parts = [
  row('Long', 10, 100, 15, 20, 'TP 1'),
  row('Long #2', 11, 95, 30, 20, 'TP 1'),
  row('Long #3', 12, 90, 27.5, 20, 'TP 1'),
  row('Long #3', 12, 90, 27.5)
]
const shared = liveTrades(account([]), run, parts, 0.15)
check('scale-in: the parts share the size of the run', brief(shared), [
  ['buy', 10, 1.5, 100],
  ['sell', 20, 1.5, 120],
  ['buy', 11, 3, 95],
  ['sell', 20, 3, 120],
  ['buy', 12, 5.5, 90],
  ['sell', 20, 2.75, 120]
])
check('   nothing new at the next refresh', liveTrades(account(shared), run, parts, 0.15), [])
check(
  '   a part of a position held before the start is left out',
  brief(liveTrades(account([]), { ...run, startedAt: 10.5 * 86_400_000 }, parts, 0.15)),
  []
)
const old = trade({ id: 'r:Long #2:950400', kind: 'spot', qty: 1000 / 95, price: 95 })
const oldIn = { ...old, id: 'r:Long #2:950400:in' }
check(
  '   a part already bought at the full size is sold whole',
  brief(liveTrades(account([oldIn]), run, parts.slice(1, 2), 0.15)),
  [['sell', 20, 1000 / 95, 120]]
)
check(
  'size by volatility: the share the backtest gave the entry',
  brief(liveTrades(account([]), run, [{ ...row('Long', 10, 100, 7), sizeShare: 0.4 }])),
  [['buy', 10, 4, 100]]
)
check(
  'no plan: each entry has the whole size, whatever its name',
  brief(liveTrades(account([]), run, [row('Long', 10, 100, 7), row('Long #2', 11, 50, 3)])),
  [
    ['buy', 10, 10, 100],
    ['buy', 11, 20, 50]
  ]
)

// ---------- A trade closed in several parts (Journal) ----------
const opened = { side: 'long', price: 100, size: 20, stop: 95 }
const half = { price: 110, size: 15 }
const rest = { price: 98, size: 5 }
check(
  'journal: 15 of 20 closed',
  [leftToClose(opened, [half]), isClosed(opened, [half])],
  [5, false]
)
check(
  '   all closed',
  [leftToClose(opened, [half, rest]), isClosed(opened, [half, rest])],
  [0, true]
)
// 150 - 10; (10 % x 15 - 2 % x 5) / 20; (2 R x 15 - 0.4 R x 5) / 20
check('   the result of both', Object.values(closedResult(opened, [half, rest])), [140, 7, 1.4])
check('   decimals', leftToClose({ size: 0.3 }, [{ size: 0.1 }, { size: 0.2 }]), 0)
check(
  '   a close without a size, a trade without one',
  [isClosed(opened, [{ price: 1 }]), isClosed({ price: 100 }, [half]), isClosed(opened, [])],
  [true, true, false]
)
console.log(bad === 0 ? '\nall equal' : `\n${bad} case(s) differ`)
process.exit(bad === 0 ? 0 : 1)
