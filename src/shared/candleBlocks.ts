import type { Candle } from './types'

// The candles of a chart, cut in blocks that both ends name the same way. The PC sent those candles to the phone: it
// keeps them by block, and an indicator run only names them. Sending them back took more than a minute on a mobile
// network, at each change of timeframe.

// Hash of the first `n` candles, every field
const hashF64 = new Float64Array(1)
const hashU32 = new Uint32Array(hashF64.buffer)
export function candlesKey(cs: Candle[], n = cs.length): string {
  let a = 0x811c9dc5 ^ n
  let b = 0x9e3779b9
  const mix = (v: number): void => {
    hashF64[0] = v
    a = Math.imul(a ^ hashU32[0], 0x01000193)
    a = Math.imul(a ^ hashU32[1], 0x01000193)
    b = Math.imul(b ^ hashU32[1], 0x85ebca6b) ^ (b >>> 13)
    b = Math.imul(b ^ hashU32[0], 0xc2b2ae35) ^ (b >>> 16)
  }
  for (let i = 0; i < n; i++) {
    const c = cs[i]
    mix(c.time)
    mix(c.open)
    mix(c.high)
    mix(c.low)
    mix(c.close)
    mix(c.volume)
  }
  return `${n}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`
}

// A block starts at the candles whose time falls on it, about one in 128, wherever the list itself starts or ends:
// a longer history, or one more page of it, keeps the same blocks
const startsBlock = (time: number): boolean => {
  let h = time / 60
  for (let i = 0; i < 2; i++) h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) // spreads the regular steps of every timeframe
  return ((h ^ (h >>> 16)) & 127) === 0
}

export function blocksOf(cs: Candle[]): Candle[][] {
  const starts = cs.flatMap((c, i) => (i === 0 || startsBlock(c.time) ? [i] : []))
  return starts.map((from, k) => cs.slice(from, starts[k + 1]))
}

export const KEEP_TAIL = 2 // last bars of a chart, which Live keeps changing: always sent with an indicator run

// Channel `candles:keep`: names a list by its blocks, and may bring some. `missing`: positions of those the PC lacks;
// none: it holds the list, under `key`
export interface KeepRequest {
  key: string
  blocks: string[]
  give?: Candle[][]
}
export interface KeepResponse {
  missing: number[]
}
