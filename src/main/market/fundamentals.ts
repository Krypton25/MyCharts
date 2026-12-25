import type { Db } from '../db/sqlite'
import { dividendsPerShare, edgarData } from './edgar'
import { lastSessions } from '../providers/iex'
import { sharesOf } from './shares'
import { symbolNews } from './news'
import type { QuoteExtra } from './quoteExtra'
import { EDITION } from '../../shared/edition'
import type { Fundamentals, NewsItem } from '../../shared/fundamentals'

// Results of the US companies, from their filings to the SEC (public), and the ratios they give with the last close on
// IEX. Kept for half a day.
const TTL_MS = 12 * 3600_000
const SCHEMA = 3 // raised when new fields are read

export class FundamentalsStore {
  constructor(private readonly db: Db) {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS fundamentals (
        providerId TEXT NOT NULL,
        symbol     TEXT NOT NULL,
        fetchedAt  INTEGER NOT NULL,
        json       TEXT NOT NULL,
        PRIMARY KEY (providerId, symbol)
      ) WITHOUT ROWID;
    `)
  }

  private read(providerId: string, symbol: string): Fundamentals | null {
    const row = this.db.get<{ json: string }>(
      'SELECT json FROM fundamentals WHERE providerId = ? AND symbol = ?',
      providerId,
      symbol
    )
    if (!row) return null
    try {
      return JSON.parse(row.json) as Fundamentals
    } catch {
      return null
    }
  }

  private write(data: Fundamentals): void {
    this.db.run(
      'INSERT OR REPLACE INTO fundamentals (providerId, symbol, fetchedAt, json) VALUES (?, ?, ?, ?)',
      data.providerId,
      data.symbol,
      data.fetchedAt,
      JSON.stringify(data)
    )
  }

  async get(providerId: string, symbol: string, force = false): Promise<Fundamentals> {
    const cached = this.read(providerId, symbol)
    if (!force && cached && cached.schema === SCHEMA && Date.now() - cached.fetchedAt < TTL_MS)
      return cached
    if (!EDITION.companySources.includes(providerId))
      return cached ?? { providerId, symbol, fetchedAt: Date.now(), partial: true }
    try {
      const { eps, income, fiscalYearEnd, fiscalYear } = await edgarData(symbol)
      const lastYear = eps.slice(-4).map((q) => q.actual)
      const [session, shares, dividendRate] = await Promise.all([
        lastSessions(1).catch(() => []),
        sharesOf([symbol]).catch(() => new Map<string, number>()),
        dividendsPerShare(symbol).catch(() => undefined)
      ])
      const price = session[0]?.(symbol.toUpperCase())?.close
      const sharesOutstanding = shares.get(symbol)
      const marketCap = price && sharesOutstanding ? price * sharesOutstanding : undefined
      const sales = income.slice(-4).map((q) => q.revenue)
      const salesTtm =
        sales.length === 4 && sales.every((x) => x !== null)
          ? sales.reduce<number>((sum, x) => sum + (x ?? 0), 0)
          : undefined
      const epsTtm =
        lastYear.length === 4 && lastYear.every((x) => typeof x === 'number')
          ? lastYear.reduce<number>((sum, x) => sum + (x ?? 0), 0)
          : undefined
      const data: Fundamentals = {
        providerId,
        symbol,
        fetchedAt: Date.now(),
        epsTtm,
        peTtm: price && epsTtm && epsTtm > 0 ? price / epsTtm : undefined,
        psTtm: marketCap && salesTtm ? marketCap / salesTtm : undefined,
        marketCap,
        sharesOutstanding,
        dividendRate,
        dividendYield:
          price && dividendRate !== undefined ? (dividendRate / price) * 100 : undefined,
        earningsHistory: eps,
        incomeHistory: income,
        fiscalYearEnd,
        fiscalYear,
        partial: eps.length === 0 && income.length === 0, // a fund, or a foreign company
        schema: SCHEMA
      }
      this.write(data)
      return data
    } catch (e) {
      if (cached) return cached // a source that refuses leaves the last known figures in place
      throw e
    }
  }

  // Market values and extended sessions: no source here gives them for a whole list
  readonly quoteExtras: (
    symbols: string[],
    maxAgeMs?: number
  ) => Promise<Record<string, QuoteExtra>> = async () => ({})
}

export const getNews = (symbol: string, limit = 4): Promise<NewsItem[]> => symbolNews(symbol, limit)
