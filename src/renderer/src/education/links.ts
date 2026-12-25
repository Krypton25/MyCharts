import type { Concept } from './types'

// Where a card names a glossary term. The panel scrolls there and lights the place up; tools/check-education.mjs
// reports a link whose card never names its term. The depth of a card is left out: it depends on the level.

// 'title' = the whole card; the others are the data-part attributes of its elements
export type PartId = string

// "SOS / LPS" = two names, "Moneyness (ITM / ATM / OTM)" = four
export const namesIn = (name: string): string[] =>
  name
    .split(/\s\/\s|[()]/)
    .map((x) => x.trim())
    .filter(Boolean)

// Spaces and hyphens are the same thing, and so are the singular and the plural
const wordOf = (name: string): string =>
  name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s-]+/g, '[\\s-]+') + '(?:e?s)?'
export const namesIt = (text: string, name: string): boolean =>
  new RegExp(`(?<![\\p{L}\\d])${wordOf(name)}(?![\\p{L}\\d])`, 'iu').test(text)
const startsWith = (text: string, name: string): boolean =>
  new RegExp(`^(?:an? |the )?${wordOf(name)}(?![\\p{L}\\d])`, 'iu').test(text)

export const partsOf = (c: Concept): [PartId, string][] => [
  ['definition', c.definition],
  ...(c.table?.rows ?? []).map((row, i): [PartId, string] => [`table/${i}`, row.join(' ')]),
  ...(c.points ?? []).map((text, i): [PartId, string] => [`points/${i}`, text]),
  ...(c.steps ?? []).map((text, i): [PartId, string] => [`steps/${i}`, text]),
  ...Object.entries(c.traits ?? {}).map(([id, text]): [PartId, string] => [`traits/${id}`, text]),
  ...(c.formula ? [['rule', c.formula.rule] as [PartId, string]] : []),
  ...(c.formula?.where ?? []).map((w, i): [PartId, string] => [`where/${i}`, w.join(' ')]),
  ...(c.takeaway ? [['takeaway', c.takeaway] as [PartId, string]] : []),
  ...(c.mistake ? [['mistake', c.mistake] as [PartId, string]] : [])
]

// The title first, then a line that opens with the name (not in the folded formula), then the first one that contains it
export function partNaming(c: Concept, name: string): PartId | null {
  const names = namesIn(name)
  if (names.some((n) => namesIt(c.title, n))) return 'title'
  const parts = partsOf(c)
  const found =
    parts.find(([id, text]) => !id.startsWith('where') && names.some((n) => startsWith(text, n))) ??
    parts.find(([, text]) => names.some((n) => namesIt(text, n)))
  return found?.[0] ?? null
}
