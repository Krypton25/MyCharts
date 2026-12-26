import { app } from 'electron'
import { appendFileSync, renameSync, statSync } from 'fs'
import { join } from 'path'

// An error nobody caught, in the main process: Electron shows a window and everything stops until OK is pressed there
// (the server, the alerts, the paper orders), which nobody does when the PC is used from afar. Node's own fetch throws
// one now and then when a connection is cut (undici, `assert(!this.paused)`). Written to a file instead, and the app
// goes on, as it does after OK.

const FILE = 'errors.log'
const MAX_BYTES = 256 * 1024 // then it becomes errors.old.log
const GAP_MS = 1000 // an error thrown in a loop must not fill the disk

let last = 0

export function logUncaughtErrors(): void {
  process.on('uncaughtException', (error) => {
    const now = Date.now()
    if (now - last < GAP_MS) return
    last = now
    console.error('[uncaught]', error)
    const path = join(app.getPath('userData'), FILE)
    try {
      if ((statSync(path, { throwIfNoEntry: false })?.size ?? 0) > MAX_BYTES)
        renameSync(path, path.replace(/\.log$/, '.old.log'))
      const text = error instanceof Error ? (error.stack ?? error.message) : String(error)
      appendFileSync(path, `${new Date(now).toISOString()} ${app.getVersion()} ${text}\n\n`, {
        mode: 0o600
      })
    } catch {
      // the folder cannot be written: nothing more to do
    }
  })
}
