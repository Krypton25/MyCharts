// Compares the native broker of rule strategies (src/main/strategy/ruleBroker.ts) with PineTS's broker emulator on series of
// the local cache, for several rule sets and settings. Read-only on the cache. Usage: node tools/check-rule-broker.mjs [symbol...]
// (symbols: those series only, to run several at the same time)
import { rolldown } from 'rolldown'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'

const bundle = await rolldown({
  input: 'tools/rule-broker/entry.ts',
  platform: 'node',
  external: (id) => id === 'pinets' || id.startsWith('node:')
})
const { output } = await bundle.generate({ format: 'esm' })
const file = join(mkdtempSync(join(tmpdir(), 'rule-broker-')), 'entry.mjs')
writeFileSync(file, output[0].code)
// pinets resolves from the project
const { createRequire } = await import('node:module')
const req = createRequire(join(process.cwd(), 'package.json'))
globalThis.__pinets = req('pinets')
globalThis.scriptPort = {} // what scriptHost.ts gives the worker in its own process
const code = output[0].code.replace(
  /import \{([^}]*)\} from "pinets";?/,
  'const {$1} = globalThis.__pinets;'
)
writeFileSync(file, code)
const { compare } = await import(pathToFileURL(file).href)

const appData = process.env.APPDATA ?? join(process.env.HOME ?? '', '.config')
const db = new DatabaseSync(join(appData, 'MyCharts', 'marketdata.sqlite'), { readOnly: true })
const candlesOf = (provider, symbol, tf, max) =>
  db
    .prepare(
      'SELECT time, open, high, low, close, volume FROM candles WHERE provider = ? AND symbol = ? AND timeframe = ? ORDER BY time DESC LIMIT ?'
    )
    .all(provider, symbol, tf, max)
    .reverse()
    .map((r) => ({ ...r }))

const cond = (event, ref, value, extra = {}) => ({
  kind: 'priceVs',
  event,
  ref,
  value,
  span: 5,
  lookback: 1,
  scriptId: '',
  name: '',
  plot: '',
  ...extra
})
const group = (...conditions) => ({ join: 'and', conditions })
const empty = group()
const RULES = {
  // an entry signal on many bars in a row: with pyramiding, trades pile up
  'Above SMA stacking': {
    side: 'long',
    groups: {
      enterLong: group(cond('above', 'sma', 20)),
      exitLong: group(cond('crossDown', 'sma', 50)),
      enterShort: empty,
      exitShort: empty
    }
  },
  'Below EMA both stacking': {
    side: 'both',
    groups: {
      enterLong: group(cond('above', 'ema', 50)),
      exitLong: empty,
      enterShort: group(cond('below', 'ema', 50)),
      exitShort: empty
    }
  },
  'SMA cross long': {
    side: 'long',
    groups: {
      enterLong: group(cond('crossUp', 'sma', 20)),
      exitLong: group(cond('crossDown', 'sma', 50)),
      enterShort: empty,
      exitShort: empty
    }
  },
  'EMA both sides': {
    side: 'both',
    groups: {
      enterLong: group(cond('crossUp', 'ema', 30)),
      exitLong: empty,
      enterShort: group(cond('crossDown', 'ema', 30)),
      exitShort: empty
    }
  },
  'RSI short': {
    side: 'short',
    groups: {
      enterLong: empty,
      exitLong: empty,
      enterShort: group({
        kind: 'measure',
        measure: 'rsi',
        length: 14,
        op: 'crossDown',
        value: 70,
        lookback: 1
      }),
      exitShort: group({
        kind: 'measure',
        measure: 'rsi',
        length: 14,
        op: 'crossUp',
        value: 40,
        lookback: 1
      })
    }
  },
  'Breakout both': {
    side: 'both',
    groups: {
      enterLong: group(cond('crossUp', 'highN', 20)),
      exitLong: group(cond('crossDown', 'lowN', 10)),
      enterShort: group(cond('crossDown', 'lowN', 20)),
      exitShort: group(cond('crossUp', 'highN', 10))
    }
  }
}
const SETTINGS = [
  {
    initialCapital: 10000,
    qtyPercent: 30,
    commissionPct: 0.05,
    slippageTicks: 2,
    fromDate: '',
    toDate: ''
  },
  {
    initialCapital: 10000,
    qtyPercent: 100,
    commissionPct: 0.05,
    slippageTicks: 0,
    fromDate: '',
    toDate: ''
  },
  {
    initialCapital: 10000,
    qtyPercent: 95,
    commissionPct: 0.05,
    slippageTicks: 0,
    fromDate: '',
    toDate: ''
  },
  {
    initialCapital: 25000,
    qtyPercent: 50,
    commissionPct: 0.1,
    slippageTicks: 3,
    fromDate: '',
    toDate: ''
  },
  {
    initialCapital: 1000,
    qtyPercent: 90,
    commissionPct: 0,
    slippageTicks: 1,
    fromDate: '',
    toDate: ''
  }
]
const SERIES = [
  ['binance', 'BTCUSDT', '4h', '240', 4000],
  ['binance', 'ETHUSDT', '4h', '240', 4000],
  ['binance', 'BTCUSDT', '1h', '60', 3000],
  ['binance', 'SHIBUSDT', '4h', '240', 3000],
  ['binance', 'XRPUSDT', '4h', '240', 3000],
  ['equities', 'NVDA', '1d', 'D', 3000],
  ['equities', 'EURUSD=X', '1d', 'D', 3000]
].filter(([, symbol]) => process.argv.length < 3 || process.argv.slice(2).includes(symbol))
const FIELDS = [
  'netProfit',
  'grossProfit',
  'grossLoss',
  'maxDrawdown',
  'maxDrawdownPct',
  'winTrades',
  'lossTrades',
  'sharpe',
  'sortino',
  'cagr',
  'buyHoldPct',
  'openProfit',
  'positionSize',
  'skippedEntries',
  'equityFinal'
]
const close = (a, b) =>
  a === null || b === null || a === undefined || b === undefined
    ? a == b
    : Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b))

let bad = 0
let known = 0
let pineMs = 0
let nativeMs = 0
for (const [provider, symbol, tf, pineTf, max] of SERIES) {
  // Below 1 the native broker follows the price down with a finer step (shared/mintick.ts decimalsAt), where PineTS
  // keeps today's: an old price adjusted for splits is left out of the comparison
  const all = candlesOf(provider, symbol, tf, max)
  const candles =
    (all.at(-1)?.close ?? 0) >= 1 ? all.slice(all.findLastIndex((c) => c.low < 1) + 1) : all
  if (candles.length < 100) {
    console.log(`skip ${symbol} ${tf}: ${candles.length} bars in the cache`)
    continue
  }
  for (const [name, base] of Object.entries(RULES))
    for (const [settings, pyramiding] of SETTINGS.flatMap((x) => [1, 3].map((p) => [x, p]))) {
      const rules = { ...base, pyramiding }
      const { pine, native, ms } = await compare(rules, candles, pineTf, settings)
      pineMs += ms.pine
      nativeMs += ms.native
      if (!pine.ok) {
        console.log(`PineTS failed: ${pine.error}`)
        bad++
        continue
      }
      const p = pine.report
      // A fill closing a position in several parts makes several rows, and with a billion units (SHIB) PineTS's
      // quantities carry float dust (a 0.00000012 lot left over, 0.599728 for 0.599724): trades are compared merged by
      // entry and exit time (sizes and profits summed), sizes to 0.00001, profits to 0.01, dust rows (under 0.00001) left out
      const merged = (trades) => {
        const by = new Map()
        for (const x of trades.filter((t) => Math.abs(t.size) >= 1e-5)) {
          const key = `${x.entryTime}/${x.exitTime}`
          const m = by.get(key) ?? { size: 0, profit: 0, open: x.profit === null }
          by.set(key, { size: m.size + x.size, profit: m.profit + (x.profit ?? 0), open: m.open })
        }
        return [...by].map(([key, m]) => ({ key, ...m }))
      }
      const mp = merged(p.trades)
      const mn = merged(native.trades)
      const counted = (list) => [
        list.filter((m) => !m.open && m.profit > 0).length,
        list.filter((m) => !m.open && m.profit < 0).length
      ]
      const split = p.trades.length !== mp.length
      const fields = split ? FIELDS.filter((f) => f !== 'winTrades' && f !== 'lossTrades') : FIELDS
      const diffs = fields
        .filter((f) => !close(p[f], native[f]))
        .map((f) => `${f} ${p[f]} vs ${native[f]}`)
      if (split && counted(mp).join() !== counted(mn).join())
        diffs.push(`win / loss ${counted(mp)} vs ${counted(mn)}`)
      const near = (x, y, abs) => Math.abs(x - y) <= abs + 1e-9 * Math.max(Math.abs(x), Math.abs(y))
      const same = (x, y) =>
        x !== undefined &&
        y !== undefined &&
        x.key === y.key &&
        x.open === y.open &&
        near(x.size, y.size, 1e-5) &&
        near(x.profit, y.profit, 0.01)
      if (mp.length !== mn.length || mp.some((x, j) => !same(x, mn[j]))) {
        const k = mp.findIndex((x, j) => !same(x, mn[j]))
        const row = (m) =>
          m ? `${m.key}/${m.size}/${m.open ? 'open' : m.profit.toFixed(2)}` : 'none'
        diffs.push(
          `trades ${mp.length} vs ${mn.length}, first difference #${k}: ${row(mp[k])} vs ${row(mn[k])}`
        )
      }
      const label = `${symbol} ${tf} · ${name} · ${settings.qtyPercent}% ${settings.commissionPct}% ${settings.slippageTicks}t · pyr ${pyramiding}`
      // PineTS counts a dust lot (a float leftover of a billion units) as an open trade: with pyramiding its cap differs
      // from then on, and a margin call that takes the dust first makes a second call at the close. A known PineTS
      // artefact the native broker does not reproduce
      const dust = p.trades.some((t) => Math.abs(t.size) < 1e-5)
      if (diffs.length && dust) {
        known++
        console.log(`dust ${label} (PineTS float-dust lots, ${diffs.length} difference(s))`)
      } else if (diffs.length) {
        bad++
        console.log(`DIFF ${label}\n   ${diffs.join('\n   ')}`)
      } else console.log(`ok   ${label} (${mp.length} trades)`)
    }
}
console.log(
  `\n${bad === 0 ? 'all equal' : `${bad} case(s) differ`}${known ? ` (${known} PineTS float-dust case(s) set aside)` : ''} · PineTS ${Math.round(pineMs)} ms, native ${Math.round(nativeMs)} ms`
)
process.exit(bad === 0 ? 0 : 1)
