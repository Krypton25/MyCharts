import { inflateRawSync } from 'zlib'

// The few things needed of a spreadsheet published as .xlsx: a zip of XML files. Small files only (all in memory).

const END = 0x06054b50
const ENTRY = 0x02014b50

// The files of a zip, by name, read from its directory
export function unzip(zip: Buffer): Map<string, () => Buffer> {
  let end = zip.length - 22
  while (end >= 0 && zip.readUInt32LE(end) !== END) end--
  if (end < 0) throw new Error('This file is not a zip')
  const files = new Map<string, () => Buffer>()
  let at = zip.readUInt32LE(end + 16)
  for (let n = zip.readUInt16LE(end + 10); n > 0 && zip.readUInt32LE(at) === ENTRY; n--) {
    const [method, size] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20)]
    const [name, extra, comment] = [28, 30, 32].map((o) => zip.readUInt16LE(at + o))
    const local = zip.readUInt32LE(at + 42)
    files.set(zip.toString('utf8', at + 46, at + 46 + name), () => {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
      const data = zip.subarray(start, start + size)
      return method === 0 ? data : inflateRawSync(data)
    })
    at += 46 + name + extra + comment
  }
  return files
}

const plain = (xml: string): string =>
  xml
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')

// Rows of a sheet, by the letters of the columns. sheet: a part of its name (the first one otherwise)
export function sheetRows(xlsx: Buffer, sheet?: string): Record<string, string>[] {
  const files = unzip(xlsx)
  const read = (name: string): string => files.get(name)?.().toString('utf8') ?? ''
  const tags = [...read('xl/workbook.xml').matchAll(/<sheet [^>]*>/g)].map(([tag]) => tag)
  const attr = (tag: string, name: string): string =>
    plain(new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1] ?? '')
  const tag = sheet === undefined ? tags[0] : tags.find((x) => attr(x, 'name').includes(sheet))
  if (!tag) throw new Error(`No sheet ${sheet ?? ''} in this file (the source may have changed)`)
  const target = [...read('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*>/g)]
    .map(([x]) => x)
    .find((x) => attr(x, 'Id') === attr(tag, 'r:id'))
  const path = attr(target ?? '', 'Target').replace(/^\/?(xl\/)?/, 'xl/')
  const shared = [...read('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    plain(m[1])
  )
  return [...read(path).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(([, row]) =>
    Object.fromEntries(
      [...row.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].flatMap(
        ([, column, attrs, body]) => {
          const v = /<v>([^<]*)<\/v>/.exec(body ?? '')?.[1]
          if (v === undefined) return []
          return [[column, / t="s"/.test(attrs) ? (shared[Number(v)] ?? '') : plain(v)]]
        }
      )
    )
  )
}

// A day as a spreadsheet counts it, in seconds since 1970
export const sheetDay = (v: string | undefined): number | null => {
  const n = Number(v)
  return v !== undefined && Number.isInteger(n) && n > 20_000 ? (n - 25_569) * 86_400 : null
}
