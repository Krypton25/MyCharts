import { existsSync, readdirSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { nativeScriptsPlugin } from './tools/native-scripts'
import { scriptSandbox } from './tools/script-sandbox'

// The app's version is the project's own numbering: the latest docs/commits/vX.Y[.Z].txt, or package.json in a copy of
// the sources without that folder
const COMMITS = 'docs/commits'
const packageVersion = String(
  (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version
).replace(/\.0$/, '')
const appVersion =
  (existsSync(COMMITS) ? readdirSync(COMMITS) : [])
    .map((f) => /^v(\d+)\.(\d+)(?:\.(\d+))?\.txt$/.exec(f))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
    .map(([a, b, c]) => (c ? `${a}.${b}.${c}` : `${a}.${b}`))
    .pop() ?? packageVersion

export default defineConfig({
  main: {
    define: { __APP_VERSION__: JSON.stringify(appVersion) },
    plugins: [scriptSandbox()],
    // no comment naming the source of each module: the worker's holds the full path of this folder
    build: { rolldownOptions: { experimental: { attachDebugInfo: 'none' } } }
  },
  preload: {},
  renderer: {
    define: { __APP_VERSION__: JSON.stringify(appVersion) },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        'monaco-vs': resolve('node_modules/monaco-editor/esm/vs') // lib/monaco.ts: Monaco without its languages
      }
    },
    plugins: [react(), nativeScriptsPlugin()],
    // the window parses less code at start-up (Monaco alone is several megabytes); main and preload stay readable
    build: { minify: true }
  }
})
