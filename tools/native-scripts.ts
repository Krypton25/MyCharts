import { basename, resolve } from 'node:path'
import type { Plugin } from 'vite'
import ts from 'typescript'

// The code of the app's own drawings (ScriptDef.native) as one script the user can edit: the function that draws, and
// every declaration of src/ it needs, in one TypeScript text without import. Made from the real sources at each build,
// so a copy starts identical to the original. lib/nativeSources.ts adds the settings and the entry; the script then
// runs in the isolated process like any other (main/indicators/plainScript.ts).
// Module: `virtual:native-script/<name>`.

interface Entry {
  file: string
  uses: string[] // top-level names of that file (or imported by it) the entry calls
  also?: { file: string; uses: string[] }[]
}
const DRAW = 'src/renderer/src/lib/autoDrawRun.ts'
const HARMONIC_SETUP = 'src/shared/autodraw/harmonicSetup.ts'
const CHART: Entry = {
  file: 'src/renderer/src/lib/autoChartRun.ts',
  uses: ['runChartPatterns'],
  also: [{ file: 'src/shared/autodraw/chartPatternSetup.ts', uses: ['chartPatternAlerts'] }]
}
const ENTRIES: Record<string, Entry> = {
  autoFib: { file: DRAW, uses: ['runAutoFib'] },
  autoGaps: { file: DRAW, uses: ['runAutoGaps'] },
  autoHarmonics: {
    file: DRAW,
    uses: ['runAutoHarmonics'],
    also: [{ file: HARMONIC_SETUP, uses: ['harmonicAlerts'] }]
  },
  autoDivergences: { file: 'src/renderer/src/lib/autoDivergences.ts', uses: ['runDivergences'] },
  chartPatterns: CHART
}
// Names of the parts lib/nativeSources.ts adds
const RESERVED = ['SETTINGS', 'main']

type Found = { statement: ts.Statement; name: string }

// The top-level statement that declares a symbol, when the symbol is one of its names
function declared(symbol: ts.Symbol | undefined): Found | null {
  for (const d of symbol?.declarations ?? []) {
    if (ts.isSourceFile(d.parent))
      return { statement: d as unknown as ts.Statement, name: symbol?.name ?? '' }
    if (ts.isVariableDeclaration(d) && ts.isVariableStatement(d.parent.parent)) {
      const statement = d.parent.parent
      if (ts.isSourceFile(statement.parent)) return { statement, name: symbol?.name ?? '' }
    }
  }
  return null
}

function bundle(program: ts.Program, entry: Entry): string {
  const checker = program.getTypeChecker()
  const target = (node: ts.Identifier): Found | null => {
    const own =
      ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node)
    const real = own && own.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(own) : own
    return declared(real)
  }
  const refsOf = (statement: ts.Statement): { node: ts.Identifier; to: Found }[] => {
    const out: { node: ts.Identifier; to: Found }[] = []
    const visit = (node: ts.Node): void => {
      if (ts.isIdentifier(node)) {
        const to = target(node)
        if (to) out.push({ node, to })
      }
      ts.forEachChild(node, visit)
    }
    visit(statement)
    return out
  }
  const start = [entry, ...(entry.also ?? [])].flatMap(({ file, uses }) => {
    const source = program.getSourceFile(resolve(file))
    if (!source) throw new Error(`native-scripts: ${file} not found`)
    return uses.map((name) => {
      const s = source.statements.find((x) => ts.isFunctionDeclaration(x) && x.name?.text === name)
      if (!s) throw new Error(`native-scripts: ${name} not found in ${file}`)
      return s
    })
  })
  const refs = new Map<ts.Statement, ReturnType<typeof refsOf>>()
  const queue = [...start]
  for (let s = queue.pop(); s; s = queue.pop()) {
    if (refs.has(s)) continue
    const own = refsOf(s)
    refs.set(s, own)
    queue.push(...own.map((r) => r.to.statement))
  }
  // Files in the order they need each other: the constants of a file are ready before the next one reads them
  const files: ts.SourceFile[] = []
  const seen = new Set<ts.SourceFile>()
  const place = (file: ts.SourceFile): void => {
    if (seen.has(file)) return
    seen.add(file)
    for (const [s, own] of refs)
      if (s.getSourceFile() === file) own.forEach((r) => place(r.to.statement.getSourceFile()))
    files.push(file)
  }
  start.forEach((s) => place(s.getSourceFile()))

  // A name used by two files: the second one gets the name of its file added
  const names = new Map<ts.Statement, Map<string, string>>()
  const taken = new Set(RESERVED)
  const locals = new Set<string>()
  for (const s of refs.keys()) {
    const visit = (n: ts.Node): void => {
      if (ts.isIdentifier(n)) locals.add(n.text)
      ts.forEachChild(n, visit)
    }
    visit(s)
  }
  const nameOf = ({ statement, name }: Found): string => {
    const known = names.get(statement) ?? new Map<string, string>()
    names.set(statement, known)
    const hit = known.get(name)
    if (hit) return hit
    const file = basename(statement.getSourceFile().fileName, '.ts')
    const free = taken.has(name) ? `${name}_${file}` : name
    if (taken.has(free) || (free !== name && locals.has(free)))
      throw new Error(`native-scripts: ${name} of ${file} cannot be renamed`)
    taken.add(free)
    known.set(name, free)
    return free
  }
  const textOf = (s: ts.Statement): string => {
    const source = s.getSourceFile()
    const all = source.text
    const from = s.getStart()
    const lead =
      all
        .slice(s.getFullStart(), from)
        .split(/\n[ \t]*\n/)
        .pop()
        ?.trim() ?? ''
    const edits = (refs.get(s) ?? []).map(({ node, to }) => {
      const name = nameOf(to)
      const short = ts.isShorthandPropertyAssignment(node.parent) && name !== node.text
      return { at: node.getStart(), end: node.end, text: short ? `${node.text}: ${name}` : name }
    })
    const mods = ts.canHaveModifiers(s) ? (ts.getModifiers(s) ?? []) : []
    const exported = mods.find((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    if (exported) edits.push({ at: exported.getStart(), end: exported.end + 1, text: '' })
    const body = edits
      .sort((a, b) => b.at - a.at)
      .reduce(
        (t, e) => t.slice(0, e.at - from) + e.text + t.slice(e.end - from),
        all.slice(from, s.end)
      )
    return (lead ? `${lead}\n` : '') + body
  }
  // names of the last file first come from the file that declares them, in reading order
  const kept = files.map((file) => ({ file, list: file.statements.filter((s) => refs.has(s)) }))
  const text = kept
    .map(
      ({ file, list }) =>
        `// ==================== ${basename(file.fileName)} ====================\n\n${list.map(textOf).join('\n\n')}`
    )
    .join('\n\n')
  for (const s of start) {
    const name = (s as ts.FunctionDeclaration).name?.text ?? ''
    if (nameOf({ statement: s, name }) !== name)
      throw new Error(`native-scripts: ${name} was renamed`)
  }
  return text.replace(/TradingView/g, 'other charts') // no other software named in what the app shows
}

export function nativeScripts(names = Object.keys(ENTRIES)): {
  texts: Record<string, string>
  files: string[]
} {
  const roots = names.flatMap((n) =>
    [ENTRIES[n], ...(ENTRIES[n].also ?? [])].map((e) => resolve(e.file))
  )
  const program = ts.createProgram([...new Set(roots)], {
    noLib: true,
    types: [],
    strict: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler
  })
  return {
    texts: Object.fromEntries(names.map((n) => [n, bundle(program, ENTRIES[n])])),
    files: program
      .getSourceFiles()
      .map((f) => f.fileName)
      .filter((f) => !f.includes('node_modules'))
  }
}

const PREFIX = 'virtual:native-script/'
export const nativeScriptsPlugin = (): Plugin => {
  let made: ReturnType<typeof nativeScripts> | null = null
  return {
    name: 'native-scripts',
    buildStart() {
      made = null
    },
    watchChange() {
      made = null
    },
    resolveId: (id) => (id.startsWith(PREFIX) ? `\0${id}` : null),
    load(id) {
      if (!id.startsWith(`\0${PREFIX}`)) return null
      made ??= nativeScripts()
      made.files.forEach((f) => this.addWatchFile(f))
      return `export default ${JSON.stringify(made.texts[id.slice(PREFIX.length + 1)])}`
    }
  }
}
