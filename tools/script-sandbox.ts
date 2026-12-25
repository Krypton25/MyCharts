import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { build, type Plugin } from 'vite'

// Builds the two files of the isolated script process next to the main process (out/main), each one whole (no shared
// chunk: the process may read nothing else): scriptHost.cjs (Node side) and scriptEngine.js, a plain script with
// PineTS inside, evaluated in a context without Node (src/main/indicators/scriptHost.ts).

// Not in the exports of the package for Node: this build has no import of fs / path / url
const PINETS = join(
  dirname(createRequire(import.meta.url).resolve('pinets')),
  'pinets.min.browser.es.js'
)
const HOST = resolve('src/main/indicators/scriptHost.ts')
const ENGINE = resolve('src/main/indicators/worker.ts')

interface Built {
  code: string
  files: string[]
}

async function bundle(entry: string, format: 'cjs' | 'iife'): Promise<Built> {
  const result = await build({
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    resolve: { alias: { pinets: PINETS } },
    build: {
      write: false,
      minify: false,
      target: 'node24',
      rollupOptions: {
        input: entry,
        external: (id) => id.startsWith('node:'),
        output: { format, name: 'engine', codeSplitting: false }
      }
    }
  })
  const [output] = [result].flat()
  if (!('output' in output)) throw new Error('Unexpected watch build')
  const chunk = output.output[0]
  return { code: chunk.code, files: chunk.moduleIds.filter((f) => !f.includes('node_modules')) }
}

export const scriptSandbox = (): Plugin => ({
  name: 'script-sandbox',
  apply: 'build',
  async buildStart() {
    const [host, engine] = await Promise.all([bundle(HOST, 'cjs'), bundle(ENGINE, 'iife')])
    for (const file of [...host.files, ...engine.files])
      if (!file.startsWith('\0')) this.addWatchFile(file)
    this.emitFile({ type: 'asset', fileName: 'scriptHost.cjs', source: host.code })
    this.emitFile({ type: 'asset', fileName: 'scriptEngine.js', source: engine.code })
  }
})
