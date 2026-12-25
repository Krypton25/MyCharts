import { kvGet, kvSet } from '../cache/kvCache'
import { isOnline } from '../netGate'
import { coinLogoUrls } from '../crypto/coinLogos'
import { getProvider } from '../providers'
import { searchIndex } from './symbolIndex'
import { fundIssuerSite } from '../../shared/fundIssuers'
import { COIN_MARK, logoKey, logoTarget, type LogoTarget } from '../../shared/logos'

// Symbol logos, downloaded once and kept in the market data database (kv table) as data URLs: the tabs, watchlists
// and status line show them offline and without a request each time.
//  - Companies and funds: the Ticker Logos service of AllInvestView (free, no key; caching allowed, a visible
//    attribution link is required: it is in About). Its search API turns a Equities-style ticker into the company's
//    website, its CDN gives the logo of that website. A fund shows the logo of its issuer (shared/fundIssuers.ts).
//  - Coins: sets of icons under an open licence (coinLogos.ts). Many small coins are in none of them.
// A symbol without a logo gets a badge drawn by the renderer.

interface Stored {
  src: string | null // data URL, or null: the source has no logo for it
  at: number // ms
  open?: true // coins: from the open sets; absent: saved by an older version from a source no longer used, dropped
  v?: number // SOURCES_VERSION when it was saved
}

// Raise it when a source is added: the "no logo" answers saved before are asked again at once
const SOURCES_VERSION = 2

const SEARCH = 'https://www.allinvestview.com/api/logo-search/?q='
const CDN = 'https://cdn.tickerlogos.com/'
const KEEP_MS = 90 * 86_400_000 // a logo found is checked again after 3 months
const RETRY_MS = 14 * 86_400_000 // a logo not found is asked again after 2 weeks
const SEARCH_GAP_MS = 1_100 // the search API allows 60 requests a minute
const MAX_BYTES = 200_000
const TIMEOUT_MS = 15_000

const inFlight = new Map<string, Promise<string | null>>()

// The searches go one at a time, spaced out (a watchlist of 100 tickers must not hit the rate limit)
let searchChain: Promise<unknown> = Promise.resolve()
function queuedSearch<T>(run: () => Promise<T>): Promise<T> {
  const next = searchChain.then(run, run)
  searchChain = next.then(
    () => new Promise((r) => setTimeout(r, SEARCH_GAP_MS)),
    () => new Promise((r) => setTimeout(r, SEARCH_GAP_MS))
  )
  return next
}

async function download(url: string): Promise<string | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim()
  if (!/^image\/(png|svg\+xml|jpeg|webp|gif)$/.test(type)) return null
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length === 0 || buf.length > MAX_BYTES) return null
  return `data:${type};base64,${buf.toString('base64')}`
}

const hostOf = (website: string): string | null => {
  try {
    const url = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`)
    return url.hostname.replace(/^www\./i, '') || null
  } catch {
    return null
  }
}

// Sites of the search that belong to another company than the ticker's
const RIGHT_SITE: Record<string, string> = { B: 'barrick.com' }

// "investor.example.com" -> "example.com": the logos are filed under the main site. Only for the usual names of a page
// of the company itself: "example.github.io" must not give the logo of GitHub.
const mainSite = (host: string): string | null => {
  const site = host.replace(
    /^(investors?|ir|finance|corporate|corp|about|group|global|www\d|en|us)\.(?=[^.]+\.)/i,
    ''
  )
  return site === host ? null : site
}

// Name of a ticker the logo search does not know: the local symbol index, else the search of the source
async function nameOf(symbol: string): Promise<string | null> {
  const equities = getProvider('equities')
  if (!equities) return null
  const named = (list: { symbol: string; name?: string }[] | null | undefined): string | null =>
    list?.find((m) => m.symbol.toUpperCase() === symbol)?.name ?? null
  return named(searchIndex(equities, symbol, 10)) ?? named(await equities.searchSymbols?.(symbol, 10, {}))
}

async function stockLogo(symbol: string): Promise<string | null> {
  const found = await queuedSearch(async () => {
    const res = await fetch(SEARCH + encodeURIComponent(symbol), {
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return (await res.json()) as {
      results?: { symbol?: string; name?: string; website?: string }[]
    }
  })
  const hit = (found.results ?? []).find((r) => r.symbol?.toUpperCase() === symbol)
  const name = hit?.name || (await nameOf(symbol))
  const own = RIGHT_SITE[symbol] ?? (hit?.website ? hostOf(hit.website) : null)
  const sites = [name ? fundIssuerSite(name) : null, own, own && mainSite(own)]
  for (const site of new Set(sites)) {
    const src = site ? await download(CDN + encodeURIComponent(site)) : null
    if (src) return src
  }
  return null
}

const asCoin = (src: string | null): string | null =>
  src && src.replace(';base64,', `${COIN_MARK};base64,`)
// null: in none of the sets. A set that does not answer stops the search: the next time starts again.
async function coinLogo(base: string): Promise<string | null> {
  for (const url of coinLogoUrls(base)) {
    const src = asCoin(await download(url))
    if (src) return src
  }
  return null
}

const fetchLogo = async (t: LogoTarget): Promise<Omit<Stored, 'at' | 'v'>> =>
  t.kind === 'stock'
    ? { src: await stockLogo(t.symbol) }
    : { src: await coinLogo(t.base), open: true }

// The logo of a symbol as a data URL, null when it has none. Offline (or on a network error) the cached copy, even
// an old one, is the answer.
export async function getLogo(providerId: string, symbol: string): Promise<string | null> {
  const target = logoTarget(providerId, symbol)
  if (!target) return null
  const key = 'logo:' + logoKey(target)
  const saved = kvGet<Stored>(key)
  const stored = target.kind === 'crypto' && !saved?.open ? undefined : saved
  const age = stored ? Date.now() - stored.at : Infinity
  const fresh =
    stored && (stored.src ? age < KEEP_MS : age < RETRY_MS && stored.v === SOURCES_VERSION)
  if (fresh || !isOnline()) return stored?.src ?? null
  const running = inFlight.get(key)
  if (running) return running
  const job = fetchLogo(target)
    .then((found) => {
      // a refresh that finds nothing keeps the logo already known
      const keep = found.src ?? stored?.src ?? null
      kvSet(key, { ...found, src: keep, at: Date.now(), v: SOURCES_VERSION } satisfies Stored)
      return keep
    })
    // the source did not answer: nothing is saved, it is asked again next time
    .catch(() => stored?.src ?? null)
    .finally(() => inFlight.delete(key))
  inFlight.set(key, job)
  return job
}
