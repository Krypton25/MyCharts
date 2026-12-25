import { fork } from 'node:child_process'
import { join } from 'node:path'

// Starts the isolated process of the scripts (scriptHost.ts). Electron's utilityProcess was tried first: it ignores
// Node's permission flags (Electron 44), so this is a child process running the app's own executable as plain Node.

export const HEAP_MB = 1536 // a script that piles up arrays or labels is stopped there

const FLAGS = [
  '--permission', // and nothing allowed but reading the two files below
  '--disallow-code-generation-from-strings',
  '--no-experimental-sqlite', // node:sqlite does not obey the permission model (Node 24.22): it could write files
  '--no-experimental-websocket',
  '--no-addons',
  '--no-warnings',
  `--max-old-space-size=${HEAP_MB}`
]
// Time zone and language of the dates scripts write (Linux and macOS read them there); nothing else is passed on
const KEPT_ENV = ['TZ', 'LANG', 'LC_ALL']
const STDERR_KEPT = 4000

export interface Sandbox {
  post: (message: object) => void
  kill: () => void
}

export function startSandbox(
  onMessage: (message: unknown) => void,
  onStop: (reason: 'memory' | 'stopped') => void
): Sandbox {
  const host = join(__dirname, 'scriptHost.cjs')
  const engine = join(__dirname, 'scriptEngine.js')
  // Packaged, both files are inside app.asar: the archive is what the process opens
  const archive = /^(.*?\.asar)(?=[\\/])/.exec(__dirname)?.[1]
  const readable = archive ? [archive] : [host, engine]
  const env = Object.fromEntries(
    KEPT_ENV.flatMap((k) => (process.env[k] === undefined ? [] : [[k, process.env[k]]]))
  )
  const child = fork(host, [engine], {
    execArgv: [...FLAGS, ...readable.map((f) => `--allow-fs-read=${f}`)],
    env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
    serialization: 'advanced', // typed arrays, NaN and dates as they are
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    windowsHide: true
  })
  let stderr = ''
  let stopped = false
  const stop = (): void => {
    if (stopped) return
    stopped = true
    onStop(/heap out of memory|Allocation failed/i.test(stderr) ? 'memory' : 'stopped')
  }
  child.stderr?.on('data', (d) => {
    stderr = (stderr + String(d)).slice(-STDERR_KEPT)
  })
  child.on('message', onMessage)
  child.on('error', stop)
  child.on('close', () => {
    if (stderr !== '' && !child.killed) console.error('[scripts]', stderr)
    stop()
  })
  return {
    post: (message) => {
      if (child.connected) child.send(message, () => undefined)
    },
    kill: () => void child.kill('SIGKILL')
  }
}
