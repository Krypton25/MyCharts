import { callsOf } from './scriptCalls'

// PineTS overrides the inputs of a script by their title, so two inputs with the same title ("Length" for three
// SuperTrends, "Type" for five moving averages) could not be told apart and were left out of the settings.
// Before a script is parsed for its settings and before it runs, the second and later uses of a title get a
// suffix (" #2", " #3"...). Both sides apply the same rewrite, so a value saved for "Length #2" reaches the
// right input. The settings window shows the title without the suffix (the group and the row say which one it is).
// Blank titles are numbered from the first one, so `title = ' '` stays a real input with no text in front of it.

const SUFFIX = / #\d+$/

// A group named "Line 1 (default: ...)" already says which line the input belongs to: "Line 1 type" is shown as "Type"
// (the full title stays the key, since inputs are overridden by title)
export function displayInputTitle(title: string, group?: string): string {
  const plain = title.replace(SUFFIX, '')
  const prefix = group?.replace(/\s*\(.*$/, '').trim()
  if (!prefix || !/^[A-Za-z]+(?: [A-Za-z]+)* \d+$/.test(prefix)) return plain
  const stripped = plain
    .replace(
      new RegExp('\\s*\\b' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b\\s*', 'i'),
      ' '
    )
    .trim()
  if (stripped === '' || stripped === plain) return plain
  return stripped.charAt(0).toUpperCase() + stripped.slice(1)
}

export function uniqueInputTitles(code: string): string {
  const name =
    /(?<![\w.])input(?:\.(?:int|float|bool|string|color|source|timeframe|price|session|symbol|time|text_area|enum))?\s*\(/g
  const edits: { from: number; to: number; text: string }[] = []
  const seen = new Map<string, number>()
  for (const { args } of callsOf(code, name)) {
    let titleArg = args.find((a) => /^\s*title\s*=(?!=)/.test(a.text))
    let valueText = titleArg ? titleArg.text.replace(/^\s*title\s*=/, '') : undefined
    let valueAt = titleArg ? titleArg.at + titleArg.text.indexOf('=') + 1 : 0
    if (!titleArg) {
      const positional = args.filter((a) => !/^\s*[A-Za-z_]\w*\s*=(?!=)/.test(a.text))
      titleArg = positional[1]
      valueText = titleArg?.text
      valueAt = titleArg?.at ?? 0
    }
    if (!titleArg || valueText === undefined) continue
    const lit = /^(\s*)(["'])((?:\\.|(?!\2).)*)\2\s*$/.exec(valueText)
    if (!lit) continue
    const title = lit[3]
    // Blank titles (title = ' ' to show no text) are all numbered, one count for all of them: "  #1", " #2"...
    // They become distinct inputs; the settings window shows them without a title.
    const blank = title.trim() === ''
    const key = blank ? '\u0000blank' : title
    const n = (seen.get(key) ?? 0) + 1
    seen.set(key, n)
    if (n === 1 && !blank) continue
    const from = valueAt + lit[1].length
    const to = from + title.length + 2
    edits.push({ from, to, text: `${lit[2]}${title} #${n}${lit[2]}` })
  }
  if (edits.length === 0) return code
  let out = ''
  let pos = 0
  for (const e of edits) {
    out += code.slice(pos, e.from) + e.text
    pos = e.to
  }
  return out + code.slice(pos)
}
