import type { InputValue } from './indicators'
import { parsePineInputs } from './pineInputs'
import { uniqueInputTitles } from './pineTitles'
import { blankStrings, callArgs, callsOf, literal } from './scriptCalls'
import { languageOf, settingsText } from './scriptLanguage'

type Inputs = Record<string, InputValue>

// The boxes of a script that hide a line: plot(ma4on ? ma4 : na, 'MA4') with ma4on = input.bool(false, 'Show'). A hidden
// line has no value: a condition that reads it is never true. Only the lines asked for whose box is off, with the titles
// of those boxes (as saved: "Show #4").
export function hiddenLines(
  source: string,
  inputs: Inputs | undefined,
  lines: string[]
): { line: string; boxes: string[] }[] {
  const wanted = [...new Set(lines.filter((l) => l !== ''))]
  if (wanted.length === 0) return []
  const code = uniqueInputTitles(settingsText(source))
  const off = new Set(
    parsePineInputs(source)
      .filter((i) => i.kind === 'bool' && (inputs?.[i.title] ?? i.defval) === false)
      .map((i) => i.title)
  )
  const boxOf = new Map(
    callsOf(code, /(?<![\w.])[A-Za-z_]\w*[ \t]*=[ \t]*input(?:\.bool)?\s*\(/g).flatMap((c) => {
      const { named, positional } = callArgs(c.args)
      const title = literal(named.title ?? positional[1])
      const name = /^\w+/.exec(code.slice(c.at, c.open))?.[0]
      return name && typeof title === 'string' ? [[name, title] as const] : []
    })
  )
  return callsOf(code, /(?<![\w.])plot\s*\(/g).flatMap((c) => {
    const { named, positional } = callArgs(c.args)
    const line = literal(named.title ?? positional[1])
    const test = /^(\w+(?:\s+and\s+\w+)*)\s*\?[\s\S]*:\s*na$/.exec(
      named.series ?? positional[0] ?? ''
    )
    if (typeof line !== 'string' || !wanted.includes(line) || !test) return []
    const boxes = test[1]
      .split(/\s+and\s+/)
      .flatMap((name) => boxOf.get(name) ?? [])
      .filter((title) => off.has(title))
    return boxes.length > 0 ? [{ line, boxes }] : []
  })
}

// The settings with the boxes of those lines ticked
export function showLines(
  source: string,
  inputs: Inputs | undefined,
  lines: string[]
): Inputs | undefined {
  const boxes = hiddenLines(source, inputs, lines).flatMap((h) => h.boxes)
  return boxes.length === 0
    ? inputs
    : { ...inputs, ...Object.fromEntries(boxes.map((title) => [title, true])) }
}

const NAMES = /(?<![\w.])[A-Za-z_]\w*(?!\w|\s*=(?![=>]))/g // but the names of named arguments
const CHANGED =
  /\b(?:array|matrix|map)\.(?:push|unshift|insert|set|fill|clear|pop|shift|remove|concat|sort|reverse|put\w*|add_\w+|remove_\w+)\s*\(\s*(\w+)|(?<![\w.])(\w+)\.(?:push|unshift|insert|set|fill|clear|pop|shift|remove|concat|sort|reverse|put\w*|add_\w+|remove_\w+)\s*\(/g

// What is inside brackets replaced by spaces
function blankBrackets(code: string): string {
  let depth = 0
  return [...code]
    .map((ch) => {
      if ('([{'.includes(ch)) depth++
      const kept = depth === 0 ? ch : ' '
      if (')]}'.includes(ch)) depth--
      return kept
    })
    .join('')
}

// The settings that can change the value of those lines, by title: MA3 is moved by the length of MA 3, not by the one of
// MA 1, nor by a colour. Read from the names each statement uses (a statement: a line and the indented ones under it), so
// a setting may be kept for nothing, never the reverse. null: cannot be told (another language, a line not found).
export function settingsOfLines(source: string, lines: string[]): Set<string> | null {
  if (languageOf(source) !== 'pine' || lines.length === 0) return null
  const code = uniqueInputTitles(source)
  const bare = blankStrings(code)
  const uses = new Map<string, Set<string>>()
  for (const part of bare.split(/\n(?=[^\s)\]}])/)) {
    const names = part.match(NAMES) ?? []
    const flat = blankBrackets(part)
    const set = [
      ...[...flat.matchAll(/(?<![\w.])([A-Za-z_]\w*)(?:\.\w+)*\s*(?:[:+\-*/%]?=(?![=>])|=>)/g)].map(
        (m) => m[1]
      ),
      // f(a, b) => and [a, b] = : their names are inside brackets
      ...[...part.matchAll(/^\s*(?:export\s+|method\s+)*(\w+)\s*\([^)]*\)\s*=>/gm)].map(
        (m) => m[1]
      ),
      ...[...part.matchAll(/^\s*\[([^\]]*)\]\s*=(?!=)/gm)].flatMap((m) => m[1].match(/\w+/g) ?? []),
      ...[...part.matchAll(CHANGED)].map((m) => m[1] ?? m[2])
    ]
    for (const name of set) {
      const known = uses.get(name) ?? new Set()
      names.forEach((n) => known.add(n))
      uses.set(name, known)
    }
  }
  const plots = callsOf(code, /(?<![\w.])plot\s*\(/g).map((c) => {
    const { named, positional } = callArgs(c.args)
    return {
      line: literal(named.title ?? positional[1]),
      from: `${named.series ?? positional[0] ?? ''} ${named.offset ?? ''}`
    }
  })
  if (lines.some((l) => plots.filter((p) => p.line === l).length !== 1)) return null
  const reached = new Set(
    plots
      .filter((p) => typeof p.line === 'string' && lines.includes(p.line))
      .flatMap((p) => blankStrings(p.from).match(NAMES) ?? [])
  )
  for (const name of reached) uses.get(name)?.forEach((n) => reached.add(n)) // grows while it is read
  const all = callsOf(
    code,
    /(?:(?<![\w.])[A-Za-z_]\w*[ \t]*=[ \t]*)?(?<![\w.])input(?:\.\w+)?\s*\(/g
  )
  return new Set(
    all.flatMap((c) => {
      const { named, positional } = callArgs(c.args)
      const title = literal(named.title ?? positional[1])
      const name = /^(\w+)[ \t]*=/.exec(code.slice(c.at, c.open))?.[1]
      return typeof title === 'string' && (!name || reached.has(name)) ? [title] : []
    })
  )
}
