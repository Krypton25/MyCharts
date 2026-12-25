import { app } from 'electron'
import { copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { errorText } from '../shared/values'

// The app's own small files (settings, keys, tokens, list of the profiles, logs), named from the data folder.

const pathOf = (name: string): string => join(app.getPath('userData'), name)

// undefined: no such file, or one that cannot be read. A damaged one is copied to <name>.bad: the next write replaces it.
export function readJson(name: string): unknown {
  const path = pathOf(name)
  if (!existsSync(path)) return undefined
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as unknown
  } catch (e) {
    console.error(`[files] ${name} unreadable:`, e)
    if (e instanceof SyntaxError)
      try {
        copyFileSync(path, path + '.bad')
      } catch {
        // the folder cannot be written either
      }
    return undefined
  }
}

// Written beside, flushed to the disk, then renamed: neither a crash nor a power cut leaves half a file. Some hold keys
// or tokens: only this user may read them (macOS, Linux; the data folder is already private on Windows).
// false: not saved
export function writeJson(name: string, value: unknown): boolean {
  const path = pathOf(name)
  try {
    writeFileSync(path + '.tmp', JSON.stringify(value, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
      flush: true
    })
    renameSync(path + '.tmp', path)
    return true
  } catch (e) {
    console.error(`[files] cannot save ${name}: ${errorText(e)}`)
    return false
  }
}
