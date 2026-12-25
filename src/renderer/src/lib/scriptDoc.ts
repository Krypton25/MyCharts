// Description of a script: plain text with a few marks, read into blocks that ScriptDoc.tsx draws as React elements
// (never as HTML: a description can come from someone else's script).
//   ## Heading    - list item    **bold**    _italic_    `code`    [red] or [#26a69a] = a dot of that color
// An underscore or an asterisk alone stays as it is (5 * 3, my_input).

// The color names of Pine, with the values the script engine gives them
export const DOC_COLORS: Readonly<Record<string, string>> = {
  red: '#f23645',
  orange: '#ff9800',
  yellow: '#fdd835',
  lime: '#00e676',
  green: '#4caf50',
  teal: '#089981',
  aqua: '#00bcd4',
  blue: '#2962ff',
  navy: '#311b92',
  purple: '#9c27b0',
  fuchsia: '#e040fb',
  maroon: '#880e4f',
  olive: '#808000',
  white: '#ffffff',
  silver: '#b2b5be',
  gray: '#787b86',
  black: '#363a45'
}

export const MAX_DOC = 20_000

export type DocInline =
  | { kind: 'text' | 'bold' | 'italic' | 'code'; text: string }
  | { kind: 'color'; color: string; name: string }

export type DocBlock =
  { kind: 'heading' | 'text'; content: DocInline[] } | { kind: 'list'; items: DocInline[][] }

const TOKEN = new RegExp(
  [
    '\\*\\*(\\S(?:[^*]*\\S)?)\\*\\*',
    '(?<![\\w])_(\\S(?:[^_]*\\S)?)_(?![\\w])',
    '`([^`]+)`',
    `\\[(#[0-9a-fA-F]{6}|${Object.keys(DOC_COLORS).join('|')})\\]`
  ].join('|'),
  'g'
)

function inline(text: string): DocInline[] {
  const out: DocInline[] = []
  let at = 0
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > at) out.push({ kind: 'text', text: text.slice(at, m.index) })
    const [, bold, italic, code, color] = m
    if (color) out.push({ kind: 'color', color: DOC_COLORS[color] ?? color, name: color })
    else if (bold) out.push({ kind: 'bold', text: bold })
    else if (italic) out.push({ kind: 'italic', text: italic })
    else out.push({ kind: 'code', text: code })
    at = m.index + m[0].length
  }
  return at < text.length ? [...out, { kind: 'text', text: text.slice(at) }] : out
}

export function parseDoc(text: string): DocBlock[] {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .reduce<DocBlock[]>((blocks, raw) => {
      const row = raw.trim()
      if (row === '') return blocks
      const heading = /^#{1,3}\s+(.+)$/.exec(row)
      if (heading) return [...blocks, { kind: 'heading', content: inline(heading[1]) }]
      const item = /^[-•]\s+(.+)$/.exec(row)
      if (!item) return [...blocks, { kind: 'text', content: inline(row) }]
      const last = blocks.at(-1)
      const content = inline(item[1])
      return last?.kind === 'list'
        ? [...blocks.slice(0, -1), { kind: 'list', items: [...last.items, content] }]
        : [...blocks, { kind: 'list', items: [content] }]
    }, [])
}

const MAX_SUMMARY = 300

// First paragraph without its marks: the line shown under the name of a personal script in the list
export function docSummary(text: string): string {
  const first = parseDoc(text).find((b) => b.kind === 'text')
  return first?.kind === 'text'
    ? first.content
        .map((c) => (c.kind === 'color' ? '' : c.text))
        .join('')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_SUMMARY)
    : ''
}

export type DocFormat = 'bold' | 'italic' | 'code' | 'heading' | 'list'

const WRAP = { bold: '**', italic: '_', code: '`' } as const
const PREFIX = { heading: '## ', list: '- ' } as const

export interface DocEdit {
  from: number // the characters replaced...
  to: number
  insert: string // ...by these
  select: [number, number] // selection afterwards
}

// What a formatting button does to the selection: marks around it, or in front of each of its lines. A second click
// takes the marks off.
export function formatEdit(text: string, start: number, end: number, format: DocFormat): DocEdit {
  if (format === 'heading' || format === 'list') {
    const mark = PREFIX[format]
    const from = text.lastIndexOf('\n', start - 1) + 1
    const next = text.indexOf('\n', Math.max(end, from))
    const to = next < 0 ? text.length : next
    const rows = text.slice(from, to).split('\n')
    const on = rows.every((r) => r.startsWith(mark))
    const insert = rows
      .map((r) => (on ? r.slice(mark.length) : mark + r.replace(/^(#{1,3}|-)\s+/, '')))
      .join('\n')
    const stop = from + insert.length
    return { from, to, insert, select: rows.length > 1 ? [from, stop] : [stop, stop] }
  }
  const mark = WRAP[format]
  const n = mark.length
  const chosen = text.slice(start, end)
  if (text.slice(start - n, start) === mark && text.slice(end, end + n) === mark)
    return {
      from: start - n,
      to: end + n,
      insert: chosen,
      select: [start - n, end - n]
    }
  return {
    from: start,
    to: end,
    insert: mark + chosen + mark,
    select: [start + n, end + n]
  }
}
