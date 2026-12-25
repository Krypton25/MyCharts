// Calculated symbols: "binance:BTCUSDT / binance:ETHUSDT", "iex:AAPL * 2 - equities:MSFT".
// Pure logic: the same code reads an expression in the main process (to build the candles) and in the window
// (to check what the user is typing).

export type Expr =
  | { k: 'num'; v: number }
  | { k: 'sym'; providerId: string; symbol: string }
  | { k: 'neg'; a: Expr }
  | { k: 'bin'; op: '+' | '-' | '*' | '/'; a: Expr; b: Expr }

export const CALC_PROVIDER = 'calc'
export const MAX_LEGS = 6 // each leg is a download: keep it small

export class ExprError extends Error {}

type Token =
  | { t: 'num'; v: number }
  | { t: 'sym'; providerId: string; symbol: string }
  | { t: 'op'; v: string }

// A symbol is written provider:SYMBOL. The symbol itself may hold letters, digits and . - = ^ / _ (BRK.B, EURUSD=X, ^GSPC)
const SYMBOL_RE = /^([A-Za-z][\w-]*):([A-Za-z0-9._^=/-]+)/
const NUMBER_RE = /^\d+(\.\d+)?/

function tokenize(src: string): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < src.length) {
    const rest = src.slice(i)
    const ch = rest[0]
    if (ch === ' ' || ch === '\t' || ch === '\n') {
      i++
      continue
    }
    if ('+-*/()'.includes(ch)) {
      out.push({ t: 'op', v: ch })
      i++
      continue
    }
    const sym = SYMBOL_RE.exec(rest)
    if (sym) {
      out.push({ t: 'sym', providerId: sym[1].toLowerCase(), symbol: sym[2].toUpperCase() })
      i += sym[0].length
      continue
    }
    const n = NUMBER_RE.exec(rest)
    if (n) {
      out.push({ t: 'num', v: Number(n[0]) })
      i += n[0].length
      continue
    }
    throw new ExprError(`Unexpected "${rest.slice(0, 12)}"`)
  }
  return out
}

// expression := term (('+'|'-') term)* ; term := factor (('*'|'/') factor)* ; factor := '-'? (number | symbol | '(' expression ')')
export function parseExpr(src: string): Expr {
  const tokens = tokenize(src)
  let pos = 0
  const peek = (): Token | undefined => tokens[pos]
  const eatOp = (v: string): boolean => {
    const tk = peek()
    if (tk && tk.t === 'op' && tk.v === v) {
      pos++
      return true
    }
    return false
  }

  const factor = (): Expr => {
    if (eatOp('-')) return { k: 'neg', a: factor() }
    if (eatOp('+')) return factor()
    const tk = peek()
    if (!tk) throw new ExprError('Expression is not finished')
    if (tk.t === 'num') {
      pos++
      return { k: 'num', v: tk.v }
    }
    if (tk.t === 'sym') {
      pos++
      return { k: 'sym', providerId: tk.providerId, symbol: tk.symbol }
    }
    if (eatOp('(')) {
      const e = expression()
      if (!eatOp(')')) throw new ExprError('Missing ")"')
      return e
    }
    throw new ExprError(`Unexpected "${tk.v}"`)
  }

  const term = (): Expr => {
    let a = factor()
    for (;;) {
      if (eatOp('*')) a = { k: 'bin', op: '*', a, b: factor() }
      else if (eatOp('/')) a = { k: 'bin', op: '/', a, b: factor() }
      else return a
    }
  }

  const expression = (): Expr => {
    let a = term()
    for (;;) {
      if (eatOp('+')) a = { k: 'bin', op: '+', a, b: term() }
      else if (eatOp('-')) a = { k: 'bin', op: '-', a, b: term() }
      else return a
    }
  }

  const e = expression()
  if (pos !== tokens.length) throw new ExprError('Expression is not finished')
  const legs = collectSymbols(e)
  if (legs.length === 0) throw new ExprError('Add at least one symbol')
  if (legs.length > MAX_LEGS) throw new ExprError(`At most ${MAX_LEGS} symbols`)
  return e
}

export const legKey = (providerId: string, symbol: string): string => `${providerId}:${symbol}`

export function collectSymbols(e: Expr): { providerId: string; symbol: string }[] {
  const out = new Map<string, { providerId: string; symbol: string }>()
  const walk = (x: Expr): void => {
    if (x.k === 'sym')
      out.set(legKey(x.providerId, x.symbol), { providerId: x.providerId, symbol: x.symbol })
    else if (x.k === 'neg') walk(x.a)
    else if (x.k === 'bin') {
      walk(x.a)
      walk(x.b)
    }
  }
  walk(e)
  return [...out.values()]
}

// Value of the expression for one bar. `values` holds one price per leg; a missing or non-finite leg gives null.
export function evalExpr(e: Expr, values: Map<string, number>): number | null {
  const walk = (x: Expr): number | null => {
    if (x.k === 'num') return x.v
    if (x.k === 'sym') {
      const v = values.get(legKey(x.providerId, x.symbol))
      return v !== undefined && Number.isFinite(v) ? v : null
    }
    if (x.k === 'neg') {
      const a = walk(x.a)
      return a === null ? null : -a
    }
    const a = walk(x.a)
    const b = walk(x.b)
    if (a === null || b === null) return null
    const v =
      x.op === '+' ? a + b : x.op === '-' ? a - b : x.op === '*' ? a * b : b === 0 ? NaN : a / b
    return Number.isFinite(v) ? v : null
  }
  return walk(e)
}

// Written back in one line, with the spacing the app saves
export function formatExpr(e: Expr): string {
  const walk = (x: Expr, parentPrecedence: number): string => {
    if (x.k === 'num') return String(x.v)
    if (x.k === 'sym') return legKey(x.providerId, x.symbol)
    if (x.k === 'neg') return `-${walk(x.a, 3)}`
    const p = x.op === '+' || x.op === '-' ? 1 : 2
    const s = `${walk(x.a, p)} ${x.op} ${walk(x.b, p + 1)}`
    return p < parentPrecedence ? `(${s})` : s
  }
  return walk(e, 0)
}

// Short name for the legend and the watchlists: the sources are dropped when they are all the same
export function shortExpr(e: Expr): string {
  const legs = collectSymbols(e)
  const sameSource = legs.length > 0 && legs.every((l) => l.providerId === legs[0].providerId)
  const full = formatExpr(e)
  return sameSource ? full.split(`${legs[0].providerId}:`).join('') : full
}

export const isCalcSymbol = (providerId: string): boolean => providerId === CALC_PROVIDER
