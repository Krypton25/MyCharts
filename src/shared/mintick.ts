// The price step of a symbol (syminfo.mintick), from its last closes: the free feeds do not give it. From 1 up, the
// coarsest grid of 2 to 5 decimals on which the recent closes sit: 0.01 for stocks and BTC, 0.001 for NEAR at 2.076,
// 0.00001 for EURUSD at 1.16428 (a fixed 0.01 played a forex backtest on 1.16 / 1.17). Below 1, four significant
// digits of the price (XRP at 0.5 → 0.0001, SHIB at 0.00001 → 0.00000001, Binance's own steps). The strategy brokers
// trade on this grid; that of the rules follows the price down (decimalsAt).
const RECENT_CLOSES = 20 // few enough to stay after an old split, whose adjusted prices have more decimals
const MIN_DECIMALS = 2
const MAX_DECIMALS = 5 // from 1 up
const ON_GRID_SHARE = 0.9 // a live close may fall between two steps

// The feeds send some prices in single precision (20.334999 for 20.335)
const isOnGrid = (price: number, decimals: number): boolean => {
  const steps = price * 10 ** decimals
  return Math.abs(steps - Math.round(steps)) <= steps * 2e-7 + 1e-6
}

export function tickDecimals(candles: readonly { close?: number }[]): number {
  const closes = candles
    .slice(-RECENT_CLOSES)
    .map((c) => c.close)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
  const last = closes.at(-1)
  if (last === undefined) return MIN_DECIMALS
  if (last < 1) return decimalsAt(last, MIN_DECIMALS)
  for (let d = MIN_DECIMALS; d < MAX_DECIMALS; d++)
    if (closes.filter((v) => isOnGrid(v, d)).length >= closes.length * ON_GRID_SHARE) return d
  return MAX_DECIMALS
}

// The decimals of the step at a price: those of the symbol, or below 1 the four significant digits. A history adjusted
// for splits starts far under today's step (0.0437, traded on a step of 0.01, was bought at 0.04).
export const decimalsAt = (price: number, decimals: number): number =>
  price > 0 && price < 1
    ? Math.min(12, Math.max(decimals, 3 - Math.floor(Math.log10(price))))
    : decimals

export const minTickOf = (candles: readonly { close?: number }[]): number =>
  Number(`1e-${tickDecimals(candles)}`)
