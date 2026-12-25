import type { MarketNewsItem, NewsRegion } from '../../shared/news'
import type { NewsItem } from '../../shared/fundamentals'
import { hasKeys } from '../providers/keys'
import { alpacaNews } from './alpacaMarket'
import { recentFilings } from './edgar'
import { feedNews, type Feed } from './rss'

// The feeds of the news sites are for personal readers: only those of the public bodies are read here, the first to
// publish what moves the markets (rates, statistics, rules).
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
export const marketNews = (
  region: NewsRegion
): Promise<{ items: MarketNewsItem[]; failed: string[] }> => feedNews(FEEDS, region)

const withKey = (): boolean => hasKeys('alpaca', ['keyId', 'secret'])

// About one stock: headlines with the user's own Alpaca key, else what the company filed with the SEC
export const symbolNews = async (symbol: string, limit: number): Promise<NewsItem[]> =>
  withKey() ? alpacaNews(symbol, limit) : recentFilings(symbol, limit)

export const coinNews = async (
  coin: { base: string; name?: string; id?: string },
  limit: number
): Promise<NewsItem[]> => (withKey() ? alpacaNews(`${coin.base}USD`, limit) : [])
