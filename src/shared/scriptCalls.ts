import type { InputValue } from './indicators'

// Reading the calls written in the text of a script (Pine or JavaScript): settings, alerts, declaration. Comments are
// left out, strings and nested brackets skipped over, and every position is a position of the source.

const PIECES = /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\/\/[^\n]*/g
// The // comments replaced by spaces
const blankComments = (code: string): string =>
  code.replace(PIECES, (piece, text?: string) => text ?? ' '.repeat(piece.length))
// The strings too: a name is never looked for inside one
export const blankStrings = (code: string): string =>
  code.replace(PIECES, (piece) => ' '.repeat(piece.length))

export interface Arg {
  text: string
  at: number // where it starts in the source
}

// The arguments after the opening bracket at `open`, and where that bracket closes (-1: it does not)
function readArgs(code: string, open: number): { args: Arg[]; close: number } {
  const args: Arg[] = []
  let depth = 0
  let quote = ''
  let start = open + 1
  const push = (end: number): void => {
    args.push({ text: code.slice(start, end), at: start })
    start = end + 1
  }
  for (let i = open; i < code.length; i++) {
    const ch = code[i]
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") quote = ch
    else if ('([{'.includes(ch)) depth++
    else if (')]}'.includes(ch)) {
      if (--depth > 0) continue
      if (code.slice(start, i).trim() !== '') push(i)
      return { args, close: i }
    } else if (ch === ',' && depth === 1) push(i)
  }
  return { args: [], close: -1 }
}

// The items of a bracketed text: "[1, 2]", "(a, b)", "{ x: 1 }"
export const itemsOf = (bracketed: string): string[] =>
  readArgs(bracketed, 0).args.map((a) => a.text)

export interface ScriptCall {
  at: number // start of the match of the name
  open: number // its brackets
  close: number
  args: Arg[] // without their comments
}

// Every call whose name matches: a global expression that ends with \(
export function callsOf(source: string, name: RegExp): ScriptCall[] {
  const code = blankComments(source)
  return [...blankStrings(source).matchAll(name)].flatMap((m) => {
    const open = m.index + m[0].length - 1
    const { args, close } = readArgs(code, open)
    return close < 0 ? [] : [{ at: m.index, open, close, args }]
  })
}

// Arguments by name and by place: Pine's `name = value`, or the options object of a JavaScript (PineTS syntax) script,
// input.int(14, 'Length', { minval: 1 }) / indicator('My script', { overlay: true })
export function callArgs(args: readonly Arg[]): {
  named: Record<string, string>
  positional: string[]
} {
  const named: Record<string, string> = {}
  const positional: string[] = []
  for (const { text } of args) {
    const eq = /^\s*([A-Za-z_]\w*)\s*=(?!=)([\s\S]*)$/.exec(text)
    if (eq) named[eq[1]] = eq[2].trim()
    else if (positional.length > 0 && /^\{[\s\S]*\}$/.test(text.trim()))
      for (const p of itemsOf(text.trim())) {
        const kv = /^\s*["']?([A-Za-z_]\w*)["']?\s*:([\s\S]*)$/.exec(p)
        if (kv && named[kv[1]] === undefined) named[kv[1]] = kv[2].trim()
      }
    else positional.push(text.trim())
  }
  return { named, positional }
}

const ESCAPES: Record<string, string> = { n: '\n', t: '\t' }
// A value written as such: a number, a text, true / false; undefined for anything to work out
export function literal(v: string | undefined): InputValue | undefined {
  const x = v?.trim() ?? ''
  if (x === 'true') return true
  if (x === 'false') return false
  if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(x)) return Number(x)
  const m = /^(["'])((?:\\.|(?!\1)[^\\])*)\1$/.exec(x)
  return m?.[2].replace(/\\(.)/g, (_, ch: string) => ESCAPES[ch] ?? ch)
}

// The text constants of a script (string group0 = 'Toggles'), by name: they stand for a literal in the calls
export function textConstants(source: string): Map<string, string> {
  const line =
    /^[ \t]*(?:(?:const|var|let)[ \t]+)?(?:string[ \t]+)?([A-Za-z_]\w*)[ \t]*=[ \t]*(["'](?:.*["'])?)[ \t]*;?[ \t]*$/gm
  return new Map(
    [...blankComments(source).matchAll(line)].flatMap((m) => {
      const value = literal(m[2])
      return typeof value === 'string' ? [[m[1], value] as const] : []
    })
  )
}
