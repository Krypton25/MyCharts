// Fails when the settings of a built-in script are loose: inputs one per line instead of related ones sharing a row
// (`inline`), the compact style of every included indicator. Also when the example view of a new user
// (shared/starterView.ts) names a script, a setting or a line that does not exist: it would be dropped without a word.
// Also when a script has no description (lib/scriptDocs), or one that names a setting it lacks; and when a tooltip of
// its markers (lib/markTips) has no marker, or a marker none.
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const MIN_INPUTS = 6 // a shorter list is compact enough
const MAX_ROWS = 0.7 // rows / inputs
const LIBS = ['signalSuite', 'nsSuite', 'indicatorLibrary', 'cryptoSuite', 'macroSuite'].concat([
  'patternSuite',
  'autoDrawScripts',
  'autoChartScripts'
])

// The sources import each other without the extension, as Vite allows
registerHooks({
  resolve: (specifier, context, next) => {
    if (!specifier.startsWith('.') || !context.parentURL) return next(specifier, context)
    const url = new URL(specifier, context.parentURL)
    const ext = ['.ts', '.tsx', '/index.ts'].find((e) => existsSync(fileURLToPath(url) + e))
    return next(ext ? url.href + ext : specifier, context)
  }
})

const source = (path) => import(pathToFileURL(join(import.meta.dirname, `../src/${path}.ts`)).href)
const lib = (name) => source(`renderer/src/lib/${name}`)
const { parsePineInputs } = await lib('pineInputs')
const modules = await Promise.all(LIBS.map(lib))
const scripts = new Map(
  modules
    .flatMap((m) => Object.values(m).flat())
    .filter((s) => typeof s?.code === 'string' && typeof s.id === 'string')
    .map((s) => [s.id, s])
)
const loose = [...scripts.values()].flatMap((s) => {
  const inputs = parsePineInputs(s.code)
  const rows = new Set(inputs.map((i) => `${i.group}|${i.inline ?? `=${i.title}`}`)).size
  return inputs.length >= MIN_INPUTS && rows / inputs.length > MAX_ROWS
    ? [`${s.name}: ${inputs.length} inputs on ${rows} rows`]
    : []
})
if (scripts.size === 0) throw new Error('No built-in script found')
if (loose.length > 0) {
  console.error(`Settings to make compact (share rows with inline = '...'):\n${loose.join('\n')}`)
  process.exit(1)
}

// Descriptions: `...` quotes the start of a setting title or of one of its options
const { SCRIPT_DOCS, VOLUME_ID } = await lib('indicatorLibrary')
const badDocs = [
  ...Object.keys(SCRIPT_DOCS)
    .filter((id) => !scripts.has(id) && id !== VOLUME_ID)
    .map((id) => `${id}: no such script`),
  ...[...scripts.values()].filter((s) => !SCRIPT_DOCS[s.id]).map((s) => `${s.id}: no description`),
  ...Object.entries(SCRIPT_DOCS).flatMap(([id, doc]) =>
    [...doc.matchAll(/`([^`]+)`/g)]
      .filter(([, name]) => !['"', "'"].some((q) => scripts.get(id)?.code.includes(q + name)))
      .map(([, name]) => `${id}: no setting "${name}"`)
  )
]
if (badDocs.length > 0) {
  console.error(`Descriptions (src/renderer/src/lib/scriptDocs):\n${badDocs.join('\n')}`)
  process.exit(1)
}

// Tooltips of the markers: one for each plotshape() and plotchar() of the scripts that have some
const { MARK_TIPS } = await lib('markTips')
const badTips = Object.entries(MARK_TIPS).flatMap(([id, tips]) => {
  const calls = (scripts.get(id)?.code ?? '').matchAll(/^plot(?:shape|char)\([^']*'([^']+)'/gm)
  const marks = new Set([...calls].map(([, title]) => title))
  return [
    ...[...marks]
      .filter((title) => !tips[title])
      .map((title) => `${id}: "${title}" has no tooltip`),
    ...Object.keys(tips)
      .filter((title) => !marks.has(title))
      .map((title) => `${id}: no marker "${title}"`)
  ]
})
if (badTips.length > 0) {
  console.error(
    `Tooltips of the markers (src/renderer/src/lib/markTips.ts):\n${badTips.join('\n')}`
  )
  process.exit(1)
}

const { starterPrefs } = await source('shared/starterView')
const { sanitizeStrategies } = await source('shared/strategy')
const { usedGroups } = await source('shared/ruleStrategy')
const starter = starterPrefs()
const strategies = sanitizeStrategies(starter.strategies)
const conditions = strategies
  .flatMap((s) => (s.rules ? usedGroups(s.rules) : []))
  .flatMap((g) => g.conditions)
  .filter((c) => c.kind === 'script')
const unknown = [
  ...Object.keys(starter)
    .filter((key) => key.startsWith('indicatorsActive'))
    .flatMap((key) => starter[key].map((a) => a.scriptId))
    .concat(starter.autoDrawings.ids)
    .filter((id) => !scripts.has(id)),
  ...conditions.flatMap((c) => {
    const code = scripts.get(c.scriptId)?.code
    if (!code) return [c.scriptId]
    const titles = parsePineInputs(code).map((i) => i.title)
    return [
      ...Object.keys(c.inputs ?? {}).filter((title) => !titles.includes(title)),
      ...[c.plot, c.plot2].filter((title) => !code.includes(`'${title}'`))
    ]
  }),
  ...starter.paper.portfolios
    .flatMap((p) => p.live)
    .filter((l) => !strategies.some((s) => s.id === l.strategyId))
    .map((l) => l.name)
]
if (unknown.length > 0) {
  console.error(`Example view of a new user, not found: ${unknown.join(', ')}`)
  process.exit(1)
}
console.log(`indicators: ${scripts.size} scripts, compact settings`)
