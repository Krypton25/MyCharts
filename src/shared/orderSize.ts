import type { RuleSet } from './ruleStrategy'
import { callArgs, callsOf } from './scriptCalls'
import type { StrategySettings } from './strategy'

// Can the size of the entries cost trades? Read from the settings and the text of the strategy, before any run. An entry
// of the panel's size is worked out at the open it fills at (main/strategy/entrySize.ts), so 100 % of the equity always
// fits; several entries that add up to more leave the last ones cut or skipped. A short needs some room above its size:
// its value rises with the price while the equity falls, and the broker then buys a part back. A quantity written in
// the script is checked against the cash as it is. With a margin below 100 % an entry blocks that share of its value.

// Room left under which a small move of the price is enough
const MIN_ROOM_PCT = 2
const SAFE_PCT = 95

export type SizeRisk =
  // entries: how many add up; total: % of the equity they need; advice: % that fits
  | { kind: 'adds'; size: number; entries: number; total: number; advice: number }
  // a short of nearly the whole equity; advice: % that leaves room
  | { kind: 'short'; size: number; advice: number }
  // a quantity written in the script, against the capital
  | { kind: 'own'; needed: number; capital: number }

export interface EntrySizes {
  entries: number // open at once on one side
  margin: number // % of its value an entry blocks (0 = no check of the cash)
  part: number // share of the order size the largest entry buys (a scale-in plan)
  short: boolean // it sells short
  usesSetting: boolean // at least one entry has no quantity of its own
  units: number // largest quantity written as a number
  cash: number // largest amount written as cash / close
}

export const ruleSizes = (rules: RuleSet): EntrySizes => {
  const { on, first, steps } = rules.risk.scaleIn
  return {
    entries: on ? 1 : rules.pyramiding,
    margin: 100,
    // the later parts of a plan are cut to the cash left, never skipped
    part: on ? first / (first + steps.reduce((s, st) => s + st.weight, 0)) : 1,
    short: rules.side !== 'long',
    usesSetting: true,
    units: 0,
    cash: 0
  }
}

const numberOf = (v: string | undefined): number | null =>
  v !== undefined && /^\d+(?:\.\d+)?$/.test(v) ? Number(v) : null

export const scriptSizes = (source: string): EntrySizes => {
  const [head] = callsOf(source, /(?<![\w.])strategy\s*\(/g).map((c) => callArgs(c.args).named)
  // entry(id, direction, qty, limit, ...); an order at a limit price waits for that price, no gap to pay for
  const given = (v: string | undefined): string | undefined => (v === 'na' ? undefined : v)
  const calls = callsOf(source, /\bstrategy\s*\.\s*(?:entry|order)\s*\(/g).map(({ args }) => {
    const { named, positional } = callArgs(args)
    return {
      side: positional[1] ?? named.direction ?? '',
      qty: given(named.qty ?? positional[2]),
      limit: given(named.limit ?? positional[3])
    }
  })
  // version 5 checks no margin unless the script asks for it, version 6 asks for the whole value
  const base = /^\s*\/\/\s*@version\s*=\s*5\s*$/m.test(source) ? 0 : 100
  const longs = numberOf(head?.margin_long) ?? base
  const shorts = numberOf(head?.margin_short) ?? base
  const goes = (word: RegExp): boolean => calls.some((c) => word.test(c.side))
  const [long, short] = [goes(/\blong\b/), goes(/\bshort\b/)]
  const qtys = calls.flatMap((c) => (c.qty === undefined || c.limit !== undefined ? [] : [c.qty]))
  return {
    entries: Math.max(1, numberOf(head?.pyramiding) ?? 1),
    margin: long === short ? Math.max(longs, shorts) : long ? longs : shorts,
    part: 1,
    short: short && shorts > 0,
    usesSetting:
      calls.length === 0 || calls.some((c) => c.qty === undefined && c.limit === undefined),
    units: Math.max(0, ...qtys.map((q) => numberOf(q) ?? 0)),
    cash: Math.max(0, ...qtys.map((q) => numberOf(/^(\S+)\s*\/\s*close$/.exec(q)?.[1]) ?? 0))
  }
}

// price: the last one known, for a quantity in units (null = not known, those are left out)
export function sizeRisk(
  s: StrategySettings,
  sizes: EntrySizes,
  price: number | null
): SizeRisk | null {
  const weight = (sizes.entries * sizes.margin * sizes.part) / 100
  const total = s.qtyPercent * weight
  if (sizes.usesSetting && total > 100)
    return {
      kind: 'adds',
      size: s.qtyPercent,
      entries: sizes.entries,
      total,
      advice: Math.floor((sizes.short ? SAFE_PCT : 100) / weight)
    }
  if (sizes.usesSetting && sizes.short && total > 100 - MIN_ROOM_PCT)
    return { kind: 'short', size: total, advice: Math.floor(SAFE_PCT / weight) }
  const own =
    (Math.max(sizes.cash, sizes.units * (price ?? 0)) * sizes.entries * sizes.margin) / 100
  return own > 0 && own > s.initialCapital * (1 - MIN_ROOM_PCT / 100)
    ? { kind: 'own', needed: own, capital: s.initialCapital }
    : null
}
