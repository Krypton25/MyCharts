import { app } from 'electron'
import { mkdirSync, renameSync, writeFileSync } from 'fs'
import { readFile } from 'fs/promises'
import { dirname, join } from 'path'
import { promisify } from 'util'
import { gunzip } from 'zlib'
import { DATA_HISTORY_URL, DATA_URL } from '../../shared/project'
import { getBytes, getJson } from './util'

// The small files a robot writes in a public repository (tools/iex-robot), then those of the years before it (optional).
// Tests: other addresses, separated by a comma.
export const [DATA_BASE, HISTORY_BASE] = process.env.MYCHARTS_IEX_URL?.split(',') ?? [
  DATA_URL,
  DATA_HISTORY_URL
]

// Written beside then renamed: a file that is there is whole
export const keepFile = (path: string, content: Buffer): Buffer => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path + '.tmp', content)
  renameSync(path + '.tmp', path)
  return content
}

// The text of a file that never changes once published (a day, a quarter): downloaded once, kept beside the database
const unzip = promisify(gunzip)
export async function robotText(path: string): Promise<string> {
  const file = join(app.getPath('userData'), 'robot', path)
  const kept = await readFile(file).catch(() => null)
  const zipped = kept ?? (await getBytes(`${DATA_BASE}/${path}`))
  const text = (await unzip(zipped)).toString('utf8')
  if (!kept) keepFile(file, zipped) // readable
  return text
}

// The list of lists of one key of such a file, without reading the others: a day holds a million numbers
export function listOf<T>(text: string, key: string): T | null {
  const label = `${JSON.stringify(key)}:[[`
  const at = text.indexOf(label)
  if (at < 0) return null
  const from = at + label.length - 2
  return JSON.parse(text.slice(from, text.indexOf(']]', from) + 2)) as T
}

type SeriesRow = [date: string, ...values: (number | null)[]]

// A series of the robot (series.mjs), oldest first
export async function robotSeries(id: string): Promise<{ t: number; values: number[] }[]> {
  const raw = (await getJson(`${DATA_BASE}/series/${id}.json`)) as { points?: SeriesRow[] } | null
  const rows = (raw?.points ?? []).map(([date, ...values]) => ({
    t: Date.parse(date) / 1000,
    values: values.map((v) => v ?? NaN)
  }))
  if (rows.length === 0) throw new Error(`The series ${id} is empty`)
  return rows.filter((r) => Number.isFinite(r.t))
}
