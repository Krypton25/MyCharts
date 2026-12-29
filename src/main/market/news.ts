import type { MarketNewsItem, NewsRegion } from '../../shared/news'
import type { NewsItem } from '../../shared/fundamentals'
import { hasKeys } from '../providers/keys'
import { alpacaNews } from './alpacaMarket'
import { recentFilings } from './edgar'
import { pressHeadlines } from './gdelt'
import { feedNews, latestNews, type Feed } from './rss'

// The feeds of the news sites are for personal readers: only those of the public bodies are read here, the first to
// publish what moves the markets (rates, statistics, rules). The titles of the press come from the GDELT Project.
const FEEDS: Feed[] = [
  {
    region: 'us',
    publisher: 'Federal Reserve',
    url: 'https://www.federalreserve.gov/feeds/press_all.xml'
  },
  { region: 'us', publisher: 'SEC', url: 'https://www.sec.gov/news/pressreleases.rss' },
  { region: 'us', publisher: 'BEA', url: 'https://apps.bea.gov/rss/rss.xml' },
  { region: 'us', publisher: 'CFTC', url: 'https://www.cftc.gov/RSS/RSSGP/rssgp.xml' },
  {
    region: 'canada',
    publisher: 'Bank of Canada',
    url: 'https://www.bankofcanada.ca/content_type/press-releases/feed/'
  },
  {
    region: 'canada',
    publisher: 'Statistics Canada',
    url: 'https://www150.statcan.gc.ca/n1/rss/dai-quo/0-eng.atom'
  },
  {
    region: 'europe',
    publisher: 'European Central Bank',
    url: 'https://www.ecb.europa.eu/rss/press.html'
  },
  {
    region: 'europe',
    publisher: 'Bank of England',
    url: 'https://www.bankofengland.co.uk/rss/news'
  },
  { region: 'asia', publisher: 'Bank of Japan', url: 'https://www.boj.or.jp/en/rss/whatsnew.xml' }
]
const PRESS_ALL = 40 // "All": the press publishes a hundred titles for one release
export async function marketNews(
  region: NewsRegion
): Promise<{ items: MarketNewsItem[]; failed: string[] }> {
  const [bodies, press] = await Promise.allSettled([feedNews(FEEDS, region), pressHeadlines()])
  if (bodies.status === 'rejected' && press.status === 'rejected') throw bodies.reason
  const titles = press.status === 'fulfilled' ? press.value : []
  const official = bodies.status === 'fulfilled' ? bodies.value : { items: [], failed: [] }
  const chosen =
    region === 'all'
      ? latestNews(titles).slice(0, PRESS_ALL)
      : titles.filter((x) => x.region === region)
  return {
    items: latestNews([...official.items, ...chosen]),
    failed: [...official.failed, ...(press.status === 'rejected' ? ['GDELT'] : [])]
  }
}

const withKey = (): boolean => hasKeys('alpaca', ['keyId', 'secret'])

// About one stock: headlines with the user's own Alpaca key, else what the company filed with the SEC
export const symbolNews = async (symbol: string, limit: number): Promise<NewsItem[]> =>
  withKey() ? alpacaNews(symbol, limit) : recentFilings(symbol, limit)

export const coinNews = async (
  coin: { base: string; name?: string; id?: string },
  limit: number
): Promise<NewsItem[]> => {
  if (withKey()) return alpacaNews(`${coin.base}USD`, limit)
  const name = coin.name?.toLowerCase()
  if (!name) return []
  const about = (await pressHeadlines()).filter(
    (x) =>
      x.region === 'crypto' &&
      x.title
        .toLowerCase()
        .split(/[^\p{L}\d]+/u)
        .join(' ')
        .includes(name)
  )
  return latestNews(about).slice(0, limit)
}
