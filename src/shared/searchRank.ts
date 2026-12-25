// How close a name is to what was typed, for lists already filtered: 0 the name starts with it, 1 one of its words does,
// 2 the name holds it, 3 it was found elsewhere (description, category)
export function nameRank(name: string, query: string): number {
  const n = name.toLowerCase()
  const q = query.trim().toLowerCase()
  if (n.startsWith(q)) return 0
  if (n.includes(` ${q}`)) return 1
  return n.includes(q) ? 2 : 3
}

// The closest names first; the order of the list is kept between equals, and with nothing typed
export const byName = <T>(items: T[], query: string, nameOf: (item: T) => string): T[] =>
  query.trim() === ''
    ? items
    : items.toSorted((a, b) => nameRank(nameOf(a), query) - nameRank(nameOf(b), query))
