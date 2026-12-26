import { codeNamed } from '../indicators/scriptTrust'
import { asRecord } from '../../shared/values'
import { blocksOf, candlesKey, KEEP_TAIL, type KeepResponse } from '../../shared/candleBlocks'
import type { IndicatorRunRequest } from '../../shared/indicators'
import type { Candle } from '../../shared/types'

// Candles the web clients name instead of sending them (shared/candleBlocks.ts): the blocks sent to them by candles:get
// and candles:live, those they gave (a chart in another currency), and the whole lists made of them.

const BLOCKS_MAX = 1500 // about 190,000 candles
const LISTS_MAX = 32
const NAMED_MAX = 2000 // blocks of one list
const GIVEN_MAX = 20_000 // candles in one call

const blocks = new Map<string, Candle[]>() // both: least recently used first
const lists = new Map<string, Candle[]>()

export class NotKept extends Error {} // the client sends it

function put(map: Map<string, Candle[]>, key: string, candles: Candle[], max: number): void {
  map.delete(key)
  map.set(key, candles)
  while (map.size > max) map.delete(map.keys().next().value as string)
}

const FIELDS = ['time', 'open', 'high', 'low', 'close', 'volume'] as const
const isCandle = (v: unknown): v is Candle => {
  const c = asRecord(v)
  return FIELDS.every((f) => typeof c[f] === 'number')
}

// Sent to a client. Its runs name the list without the last bars, which Live changes: the block they are in is kept
// without them too.
export function rememberCandles(candles: unknown): void {
  if (!Array.isArray(candles) || candles.length <= KEEP_TAIL || !candles.every(isCandle)) return
  const whole = blocksOf(candles)
  const closed = blocksOf(candles.slice(0, -KEEP_TAIL)).slice(-1)
  for (const b of [...whole, ...closed]) put(blocks, candlesKey(b), b, BLOCKS_MAX)
}

export function keepCandles(arg: unknown): KeepResponse {
  const { key, blocks: names, give } = asRecord(arg)
  if (typeof key !== 'string' || !Array.isArray(names) || names.length > NAMED_MAX)
    throw new Error('Invalid list of candles')
  const given = Array.isArray(give) ? give : []
  if (!given.every((b) => Array.isArray(b) && b.every(isCandle)) || given.flat().length > GIVEN_MAX)
    throw new Error('Invalid candles')
  for (const b of given as Candle[][]) put(blocks, candlesKey(b), b, BLOCKS_MAX)
  if (names.length === 0) return { missing: [] } // only brings blocks
  const found = names.map((name) => blocks.get(String(name)))
  const missing = found.flatMap((b, i) => (b ? [] : [i]))
  if (missing.length > 0) return { missing }
  const list = found.flatMap((b) => b ?? [])
  if (candlesKey(list) !== key) throw new Error('Invalid list of candles')
  names.forEach((name, i) => put(blocks, String(name), found[i] ?? [], BLOCKS_MAX))
  put(lists, key, list, LISTS_MAX)
  return { missing: [] }
}

// The run a web client asked for, with the candles and the code it only named
export function wholeRun(named: IndicatorRunRequest): IndicatorRunRequest {
  const code = named.codeKey === undefined ? named.code : codeNamed(String(named.codeKey))
  if (code === undefined) throw new NotKept()
  const req: IndicatorRunRequest = { ...named, code }
  delete req.codeKey
  const base = req.candlesBase
  if (!base) return req
  const list = lists.get(base.key)
  if (!list || list.length !== base.length) throw new NotKept()
  put(lists, base.key, list, LISTS_MAX)
  const out: IndicatorRunRequest = {
    ...req,
    candles: list.concat(Array.isArray(req.candles) ? req.candles : [])
  }
  delete out.candlesBase
  return out
}
