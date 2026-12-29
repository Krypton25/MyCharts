import { net } from 'electron'
import { promisify } from 'util'
import { gunzip } from 'zlib'
import type { MarketNewsItem } from '../../shared/news'
import { kvGet, kvSet } from '../cache/kvCache'

// Headlines of the world press, from the lists of articles of the GDELT Project (free for any use, with a citation and
// a link): two files every quarter of an hour, half a megabyte each, all subjects and languages. The titles about the
// markets are kept a day, without the text, which belongs to its publisher. Its search service refuses most requests
// (HTTP 429), even one a minute.

const FILES = 'https://data.gdeltproject.org/gdeltv3/gal'
const MINUTES = [1, 2, 16, 17, 31, 32, 46, 47] // of each hour: when the files are dated
const PUBLISHED_AFTER = 3 * 60_000
const LATE_MS = 15 * 60_000 // a file still missing then will not come
const LOOK_BACK = 60 * 60_000 // read at the first opening, about 4 MB
const CHECK_MS = 5 * 60_000
const KEPT_MS = 24 * 3600_000
const MAX_KEPT = 600
const PER_OUTLET = 3 // of one file
const KEY = 'news:gdelt'

type Region = MarketNewsItem['region']
interface Kept {
  read: string[] // files
  items: MarketNewsItem[]
}

// Names written in capitals keep their case: the DAX, not a player called Dax
const any =
  (...tests: RegExp[]) =>
  (title: string): boolean =>
    tests.some((test) => test.test(title))
const isCrypto = any(
  /\b(bitcoin|ethereum|crypto(currenc(y|ies)|s)?|stablecoins?|altcoins?|blockchain)\b/i
)
const isCommodity = any(
  /\b((oil|gold|silver|copper|natural gas|wheat|corn|coffee|cocoa) (price|future|stock|rall|slip|slide|rise|fall|gain|jump|edge|settle|steadie)\w*|crude|bullion)\b/i,
  /\b(OPEC|WTI|Brent (crude|oil|price|future|settle|rise|fall|slip|jump)\w*)\b/
)
const isCurrency = any(
  /\b(forex|exchange rates?|currency markets?|dollar index|(stronger|weaker) dollar|dollar (rise|fall|gain|slip|edge|firm|slide|steadie|jump)\w*|(yen|rupee|peso|lira|ruble|loonie|yuan|ringgit) (rise|fall|gain|slip|edge|weaken|strengthen|open|close|hit)\w*)\b/i
)
const isMarket = any(
  /\b(stock markets?|stocks|wall street|nasdaq|s&p 500|dow jones|federal reserve|interest rates?|inflation|treasury yields?|bond yields?|(quarterly|q[1-4]) (earnings|results|profits?)|central bank|bank of (england|canada|japan)|nikkei|hang seng|sensex|nifty|kospi)\b/i,
  /\b(the Fed|ECB|TSX|FTSE|DAX|CAC 40|STOXX)\b/,
  /\b(fed|ecb|boe|boj|rbi|banks?)\b.*\brate (cut|hike)s?\b/i
)
// calls of law firms to shareholders, stock picks
const isNoise = any(
  /shareholder|class action|law (firm|office)|investors? (alert|notice|who|should|are)|investigat|deadline|to buy (now|for|in)|better buy|horoscope|lottery/i
)
const isCanada = any(/\b(canad\w+|bank of canada|toronto)\b/i, /\b(TSX|BoC)\b/)
const isEurope = any(
  /\b(euro\w*|bank of england|british|britain|german\w*|french|france|ital\w+|spain|spanish|swiss|london|romania\w*|bulgaria\w*|poland|polish)\b/i,
  /\b(ECB|FTSE|DAX|CAC 40|STOXX|BoE|UK)\b/
)
const isAsia = any(
  /\b(nikkei|hang seng|sensex|nifty|kospi|bank of japan|asian?|china|chinese|japan\w*|india\w*|korean?|hong kong|taiwan\w*|singapore|bangladesh|pakistan\w*|vietnam\w*|malaysia\w*|indonesia\w*)\b/i,
  /\b(BoJ|BOJ|RBI)\b/
)

// The first test that holds; a title that is not about the markets has no region
const TESTS: [Region, (title: string) => boolean][] = [
  ['crypto', isCrypto],
  ['commodities', isCommodity],
  ['currencies', isCurrency],
  ['canada', (x) => isMarket(x) && isCanada(x)],
  ['europe', (x) => isMarket(x) && isEurope(x)],
  ['asia', (x) => isMarket(x) && isAsia(x)],
  ['us', isMarket]
]
const regionOf = (title: string): Region | undefined => TESTS.find(([, test]) => test(title))?.[0]

// "Wall Street slides | Pittsburgh Star", "Gas falls - The Bradford Era" (bradfordera.com): without the name of the site
const letters = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')
function withoutSite(title: string, outlet: string, domain: string): string {
  const [, head, tail] = /^(.{20,}\S)\s+[|–—-]\s+([^|–—]{2,60})$/.exec(title) ?? []
  if (!head) return title
  const [name, site] = [letters(tail).replace(/^the/, ''), letters(outlet) + ' ' + letters(domain)]
  return name.length > 1 && site.includes(name) ? withoutSite(head, outlet, domain) : title
}

interface Article {
  date?: string
  url?: string
  domain?: string
  outletName?: string
  title?: string
}
const unzip = promisify(gunzip)
const stampOf = (ms: number): string =>
  new Date(ms).toISOString().replace(/\D/g, '').slice(0, 12) + '00'

function read(text: string, at: number): MarketNewsItem[] {
  const perOutlet = new Map<string, number>()
  return text.split('\n').flatMap((line): MarketNewsItem[] => {
    if (!/"lang": ?"en"/.test(line)) return []
    const x = JSON.parse(line) as Article
    const domain = x.domain ?? ''
    const named = x.outletName && !/^https?:/.test(x.outletName) ? x.outletName : domain
    const [publisher] = named.split(/\s+\|\s+/)
    const title = withoutSite((x.title ?? '').replace(/\s+/g, ' ').trim(), publisher, domain)
    const region = regionOf(title)
    if (!region || isNoise(title) || !/^https?:\/\//.test(x.url ?? '')) return []
    const count = (perOutlet.get(publisher) ?? 0) + 1
    perOutlet.set(publisher, count)
    const said = Date.parse(x.date ?? '')
    const time = Math.round((said <= at ? said : at) / 1000)
    return count > PER_OUTLET || time * 1000 < at - KEPT_MS
      ? []
      : [{ title, url: x.url as string, publisher, time, region }]
  })
}

let checkedAt = 0
let running: Promise<void> | null = null

async function update(): Promise<void> {
  const now = Date.now()
  const kept = kvGet<Kept>(KEY) ?? { read: [], items: [] }
  const minute = Math.floor(now / 60_000) * 60_000
  const missing = Array.from({ length: LOOK_BACK / 60_000 }, (_, i) => minute - i * 60_000)
    .filter((ms) => ms <= now - PUBLISHED_AFTER)
    .filter((ms) => MINUTES.includes(new Date(ms).getUTCMinutes()))
    .filter((ms) => !kept.read.includes(stampOf(ms)))
  const answers = await Promise.allSettled(
    missing.map(async (ms) => {
      const res = await net.fetch(`${FILES}/${stampOf(ms)}.gal.json.gz`, {
        signal: AbortSignal.timeout(45_000)
      })
      if (res.status === 404) return { ms, items: null } // some quarters have one file
      if (!res.ok) throw new Error(`GDELT: HTTP ${res.status}`)
      const text = (await unzip(Buffer.from(await res.arrayBuffer()))).toString('utf8')
      return { ms, items: read(text, ms) }
    })
  )
  const found = answers.flatMap((a) => (a.status === 'fulfilled' ? [a.value] : []))
  if (missing.length > 0 && found.length === 0) throw new Error('GDELT did not answer')
  checkedAt = now
  kvSet(KEY, {
    read: [
      ...found.filter((x) => x.items || x.ms < now - LATE_MS).map((x) => stampOf(x.ms)),
      ...kept.read
    ].slice(0, 2 * MINUTES.length),
    items: [...found.flatMap((x) => x.items ?? []), ...kept.items]
      .filter((x) => (x.time ?? 0) * 1000 > now - KEPT_MS)
      .sort((a, b) => (b.time ?? 0) - (a.time ?? 0))
      .slice(0, MAX_KEPT)
  } satisfies Kept)
}

// The headlines of the last day, brought up to date first; the copy kept when the service does not answer
export async function pressHeadlines(): Promise<MarketNewsItem[]> {
  const fail = await (Date.now() - checkedAt < CHECK_MS
    ? null
    : (running ??= update().finally(() => (running = null))).then(
        () => null,
        (e: unknown) => e
      ))
  const items = kvGet<Kept>(KEY)?.items ?? []
  if (fail && items.length === 0) throw fail
  return items
}
