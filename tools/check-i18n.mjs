// Fails when a UI text key is defined in two files of src/renderer/src/i18n (spreading them would keep only one)
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = join(import.meta.dirname, '..', 'src', 'renderer', 'src', 'i18n')
const seen = new Map()
const dups = readdirSync(dir)
  .filter((f) => f.endsWith('.ts'))
  .flatMap((f) =>
    [...readFileSync(join(dir, f), 'utf8').matchAll(/^ {2}([A-Za-z0-9_]+):(?: |$)/gm)].map((m) => [
      m[1],
      f
    ])
  )
  .filter(([key, file]) => (seen.has(key) ? true : (seen.set(key, file), false)))
  .map(([key, file]) => `${key}: ${seen.get(key)} and ${file}`)
if (dups.length > 0) {
  console.error(`Duplicate UI text keys:\n${dups.join('\n')}`)
  process.exit(1)
}
console.log(`i18n: ${seen.size} keys, no duplicate`)
