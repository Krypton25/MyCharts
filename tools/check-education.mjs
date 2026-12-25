// Checks the content of the Trading Education panel: unique ids, links that lead somewhere (cards to terms and
// drawings, terms to their cards), and terms whose cards really name them. Run from the root of the project: node tools/check-education.mjs
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }
})
const load = (file) => server.ssrLoadModule(`/src/renderer/src/education/${file}`)
const [{ TABS }, { GLOSSARY }, { namesIn, namesIt, partsOf }, { FIGURES }, ...drawings] =
  await Promise.all(
    [
      'content/index.ts',
      'glossary.ts',
      'links.ts',
      'figures/index.ts',
      ...[
        'candles',
        'elliott',
        'execution',
        'indicators',
        'macro',
        'market',
        'mechanics',
        'options',
        'oscillators',
        'overlays'
      ].map((f) => `figures/${f}.tsx`),
      ...['priceAction', 'psychology', 'risk', 'strategy'].map((f) => `figures/${f}.tsx`)
    ].map(load)
  )
await server.close()

const twice = (list) => list.filter((x, i) => list.indexOf(x) !== i)
const cards = TABS.flatMap((tab) =>
  tab.topics.flatMap((topic) =>
    topic.concepts.map((c) => ({ ...c, tab: tab.id, at: `${tab.id}/${topic.id}/${c.id}` }))
  )
)
const byPath = new Map(cards.map((c) => [c.at, c]))
const linked = new Set(cards.flatMap((c) => c.terms ?? []))
const drawn = new Set(cards.flatMap((c) => c.figures ?? []))

// Everything a reader of any level sees on a card
const textOf = (c) => [c.title, ...partsOf(c).map(([, text]) => text)].join('\n')
const sameName = (a, b) => a.toLowerCase().replace(/-/g, ' ') === b.toLowerCase().replace(/-/g, ' ')

// A term: every card it leads to exists, links back and names it; together they name all of its names; and a card
// titled exactly like it is one of them
const termProblems = ([id, x]) => {
  const paths = x.at.map((at) => at.join('/'))
  const found = paths.flatMap((path) => byPath.get(path) ?? [])
  const names = namesIn(x.name)
  const isNamed = (c, name) => namesIt(textOf(c), name)
  return [
    ...paths.filter((path) => !byPath.has(path)).map((path) => `term ${id}: no card ${path}`),
    ...found
      .filter((c) => !c.terms?.includes(id))
      .map((c) => `term ${id}: its card ${c.at} does not link back`),
    ...found
      .filter((c) => !names.some((name) => isNamed(c, name)))
      .map((c) => `term ${id}: its card ${c.at} does not name "${x.name}"`),
    ...names
      .filter((name) => !found.some((c) => isNamed(c, name)))
      .map((name) => `term ${id}: none of its cards names "${name}"`),
    ...cards
      .filter((c) => !paths.includes(c.at) && names.some((name) => sameName(c.title, name)))
      .map((c) => `term ${id}: the card ${c.at} has its name, the link leads elsewhere`)
  ]
}

const problems = [
  ...twice(TABS.map((x) => x.id)).map((id) => `tab id used twice: ${id}`),
  ...TABS.flatMap((tab) =>
    twice(tab.topics.map((x) => x.id)).map((id) => `topic id used twice: ${tab.id}/${id}`)
  ),
  ...twice(cards.map((c) => `${c.tab}: ${c.id}`)).map((id) => `card id used twice in ${id}`),
  ...twice(drawings.flatMap(Object.keys)).map((id) => `two drawings are named ${id}`),
  ...twice(Object.values(GLOSSARY).map((x) => x.name)).map((x) => `two terms are named ${x}`),
  ...cards.flatMap((c) => [
    ...(c.terms ?? []).filter((id) => !GLOSSARY[id]).map((id) => `${c.at}: no term ${id}`),
    ...twice(c.terms ?? []).map((id) => `${c.at}: term twice: ${id}`),
    ...(c.figures ?? []).filter((id) => !FIGURES[id]).map((id) => `${c.at}: no drawing ${id}`),
    ...(c.table?.rows ?? [])
      .filter((row) => row.length !== c.table.head.length)
      .map((row) => `${c.at}: row "${row[0]}" has ${row.length} cells`)
  ]),
  ...Object.entries(GLOSSARY).flatMap(termProblems),
  ...Object.keys(GLOSSARY)
    .filter((id) => !linked.has(id))
    .map((id) => `term ${id}: linked by no card`),
  ...Object.keys(FIGURES)
    .filter((id) => !drawn.has(id))
    .map((id) => `drawing ${id}: used by no card`)
]

process.stdout.write(
  `education: ${cards.length} cards, ${Object.keys(GLOSSARY).length} terms, ${Object.keys(FIGURES).length} drawings\n` +
    problems.map((p) => `  ${p}\n`).join('')
)
process.exitCode = problems.length ? 1 : 0
