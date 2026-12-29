import { BROWSER_UA, getText } from '../providers/util'
import { servedOld } from '../oldCopy'
import type { MarketNewsItem, NewsRegion } from '../../shared/news'

// RSS and Atom feeds: read, kept 5 minutes in memory, put together by region. Which feeds: news.ts, one per edition.

export interface Feed {
  region: Exclude<NewsRegion, 'all'>
  publisher: string
  url: string
}

const TTL_MS = 290_000 // a little less than the refresh of the pane (5 min)
const MAX_ITEMS = 80
const PER_FEED_ALL = 12 // "All": the latest of each feed, so one busy feed does not fill the list
const SUMMARY_CHARS = 320
export const HEADERS = { 'User-Agent': BROWSER_UA }

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  ndash: '–',
  mdash: '—',
  hellip: '…'
}
const decode = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n =
        code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m
    }
    return ENTITIES[code.toLowerCase()] ?? m
  })
const uncdata = (s: string): string => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
// Text of a field: markup removed (descriptions often carry an image or a paragraph), entities decoded twice
// (some feeds encode their HTML once more)
export const plainText = (s: string): string =>
  decode(
    decode(uncdata(s))
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()

const clip = (s: string, max: number): string => {
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`
}

const field = (item: string, tag: string): string | undefined => {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(item)
  return m ? m[1] : undefined
}

export interface RssItem {
  title: string
  url: string
  summary?: string
  time?: number // seconds
}

// The items of a feed: <item> (RSS), <entry> with its address in an attribute (Atom)
export function parseRss(xml: string): RssItem[] {
  const out: RssItem[] = []
  for (const chunk of xml.split(/<(?:item|entry)[\s>]/i).slice(1)) {
    const item = chunk.split(/<\/(?:item|entry)>/i)[0]
    const title = plainText(field(item, 'title') ?? '')
    const url = plainText(
      field(item, 'link') ||
        /<link[^>]*href=["']([^"']+)/i.exec(item)?.[1] ||
        field(item, 'guid') ||
        ''
    )
    if (!title || !/^https?:\/\//.test(url)) continue
    const raw =
      field(item, 'description') ?? field(item, 'content:encoded') ?? field(item, 'summary')
    const summary = raw ? clip(plainText(raw), SUMMARY_CHARS) : ''
    const date = field(item, 'pubDate') ?? field(item, 'dc:date') ?? field(item, 'updated')
    const ms = date ? Date.parse(plainText(date)) : NaN
    out.push({
      title,
      url,
      summary: summary && summary !== title ? summary : undefined,
      time: Number.isFinite(ms) ? Math.round(ms / 1000) : undefined
    })
  }
  return out
}

const feedCache = new Map<string, { at: number; items: RssItem[] }>()
const inflight = new Map<string, Promise<RssItem[]>>()

// One feed, at most 5 minutes old; several callers at once share one request
export async function readFeed(url: string): Promise<RssItem[]> {
  const hit = feedCache.get(url)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.items
  const running = inflight.get(url)
  if (running) return running
  const p = getText(url, { headers: HEADERS })
    .then((xml) => {
      const items = parseRss(xml)
      if (items.length === 0) throw new Error('The feed has no headlines')
      feedCache.set(url, { at: Date.now(), items })
      return items
    })
    .catch((e) => {
      if (hit) return hit.items // a feed that fails keeps its last copy
      throw e
    })
    .finally(() => inflight.delete(url))
  inflight.set(url, p)
  return p
}

const titleKey = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

// Latest first. The same story can sit in two feeds of one site (CNBC Economy and Finance): kept once
export function latestNews(all: MarketNewsItem[]): MarketNewsItem[] {
  const seen = new Set<string>()
  return [...all]
    .sort((a, b) => (b.time ?? 0) - (a.time ?? 0))
    .filter((x) => {
      const keys = [x.url.split('?')[0], titleKey(x.title)]
      if (keys.some((k) => seen.has(k))) return false
      keys.forEach((k) => seen.add(k))
      return true
    })
    .slice(0, MAX_ITEMS)
}

export async function feedNews(
  sources: Feed[],
  region: NewsRegion
): Promise<{ items: MarketNewsItem[]; failed: string[] }> {
  const feeds = sources.filter((f) => region === 'all' || f.region === region)
  const results = await Promise.allSettled(feeds.map((f) => readFeed(f.url)))
  // every feed on its last copy: the list is as old as the newest of them
  const newest = Math.max(0, ...feeds.map((f) => feedCache.get(f.url)?.at ?? 0))
  if (newest > 0 && Date.now() - newest >= TTL_MS) servedOld(newest)
  const failed = new Set<string>()
  const answered = new Set<string>()
  const all: MarketNewsItem[] = []
  results.forEach((r, i) => {
    const f = feeds[i]
    if (r.status === 'rejected') {
      failed.add(f.publisher)
      return
    }
    answered.add(f.publisher)
    const list = region === 'all' ? r.value.slice(0, PER_FEED_ALL) : r.value
    for (const x of list) all.push({ ...x, publisher: f.publisher, region: f.region })
  })
  const items = latestNews(all)
  if (items.length === 0 && failed.size > 0) throw new Error('No news source answered')
  return { items, failed: [...failed].filter((p) => !answered.has(p)) }
}
