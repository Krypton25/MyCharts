// Writes resources/third-party-licenses.txt: the licence of every package shipped inside the app (the production
// dependencies and what Vite bundles into the page). Electron and Chromium are added by electron-builder itself
// (LICENSE.electron.txt, LICENSES.chromium.html). Run after adding or updating a dependency:
//   node tools/third-party-licenses.mjs
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

const root = process.cwd()
// Bundled by Vite into the page or the script process: devDependencies for npm (not copied into the installed app), but
// shipped all the same, with what they depend on
const BUNDLED = ['react', 'react-dom', 'lightweight-charts', 'monaco-editor', 'pinets', 'qrcode']

// Node's own search: node_modules of the package, then of each folder above
const folder = (name, from) => {
  const dir = join(from, 'node_modules', name)
  if (existsSync(dir)) return dir
  return from === root ? undefined : folder(name, dirname(from))
}
const withDependencies = (dir, seen = new Set()) => {
  if (!dir || seen.has(dir)) return seen
  seen.add(dir)
  const { dependencies = {} } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  for (const name of Object.keys(dependencies)) withDependencies(folder(name, dir), seen)
  return seen
}
const tree = execSync('npm ls --omit=dev --all --parseable', { cwd: root, encoding: 'utf8' })
  .split(/\r?\n/)
  .filter((p) => p && p !== root)
const dirs = [
  ...new Set([...tree, ...BUNDLED.flatMap((n) => [...withDependencies(folder(n, root))])])
]

const entries = dirs
  .filter((dir) => existsSync(join(dir, 'package.json')))
  .map((dir) => {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    const files = readdirSync(dir)
    const file = files.find((f) => /^(licen[cs]e|copying)([.-]|$)/i.test(f))
    const notice = files.find((f) => /^notice(\.|$)/i.test(f)) // Apache-2.0: the NOTICE goes with the licence
    const text =
      [file, notice]
        .filter(Boolean)
        .map((f) => readFileSync(join(dir, f), 'utf8').trim())
        .join('\n\n') || '(no licence file in the package)'
    return {
      name: pkg.name,
      version: pkg.version,
      license: pkg.license ?? '?',
      text,
      at: relative(root, dir)
    }
  })
  .filter((e) => e.name !== 'mycharts')
  // fonts shipped in resources/fonts, not npm packages: the logo font
  .concat([
    {
      name: 'Lexend font',
      version: '(Google Fonts, variable)',
      license: 'OFL-1.1',
      text: readFileSync(join(root, 'resources', 'fonts', 'OFL.txt'), 'utf8').trim(),
      at: 'resources/fonts'
    }
  ])
  .sort((a, b) => a.name.localeCompare(b.name))

const out = [
  'MyCharts includes the following third-party software. Each is used under the licence reproduced below.',
  'Electron and Chromium licences are in LICENSE.electron.txt and LICENSES.chromium.html next to the app.',
  '',
  ...entries.flatMap((e) => [
    '='.repeat(78),
    `${e.name} ${e.version} (${e.license})`,
    '='.repeat(78),
    e.text,
    ''
  ])
].join('\n')
writeFileSync(join(root, 'resources', 'third-party-licenses.txt'), out)
console.log(`${entries.length} packages written to resources/third-party-licenses.txt`)
