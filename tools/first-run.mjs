// Starts the app as a new user would find it (npm run dev:new-user): development mode on an empty data folder made for
// this run and deleted when the app closes. The real data (%APPDATA%\MyCharts) is neither read nor written, and the real app may stay open.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'mycharts-new-user-'))
console.log(`New user, data folder (deleted when the app closes): ${dir}`)
process.on('SIGINT', () => {}) // Ctrl+C stops the app; this script stays to delete the folder
const args = ['electron-vite', 'dev', ...process.argv.slice(2)]
spawn(`npx ${args.join(' ')}`, {
  shell: true,
  stdio: 'inherit',
  env: { ...process.env, MYCHARTS_DATA_DIR: dir }
}).on('exit', (code) => {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }) // the app lets go of its files
  } catch (e) {
    console.error(`Not deleted: ${dir} (${e.message})`)
  }
  process.exit(code ?? 0)
})
