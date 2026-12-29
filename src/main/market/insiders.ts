import type { InsiderTrade } from '../../shared/insiders'
import { kvGet, kvSet } from '../cache/kvCache'
import { DATA_BASE, listOf, robotText } from '../providers/dataRepo'
import { getJson } from '../providers/util'
import { cikOf } from './edgar'

// Insider trades of one company, from the quarterly files of the robot (tools/iex-robot/insiders.mjs)

type Row = [
  date: string,
  name: string,
  role: string,
  side: 'P' | 'S',
  shares: number,
  dollars: number,
  planned: number,
  filing: string
]
const LIST_MS = 12 * 3600_000
const KEY = 'insiders:quarters'
const QUARTERS = 4

async function quartersOnline(): Promise<string[]> {
  const kept = kvGet<{ at: number; quarters: string[] }>(KEY)
  if (kept && Date.now() - kept.at < LIST_MS) return kept.quarters
  try {
    const raw = (await getJson(`${DATA_BASE}/insiders/index.json`)) as { quarters?: string[] }
    const quarters = (raw.quarters ?? []).filter((q) => /^\d{4}q[1-4]$/.test(q))
    kvSet(KEY, { at: Date.now(), quarters })
    return quarters
  } catch (e) {
    if (kept) return kept.quarters
    throw e
  }
}

export async function insiderTrades(
  symbol: string
): Promise<{ trades: InsiderTrade[]; quarters: string[] }> {
  const cik = Number(await cikOf(symbol))
  if (!cik) return { trades: [], quarters: [] } // a fund, a foreign company
  const quarters = (await quartersOnline()).slice(-QUARTERS)
  const texts = await Promise.all(quarters.map((q) => robotText(`insiders/${q}.json.gz`)))
  const trades = texts
    .flatMap((text) => listOf<Row[]>(text, String(cik)) ?? [])
    .map(([date, name, role, side, shares, dollars, planned, filing]): InsiderTrade => ({
      time: Date.parse(date) / 1000,
      name,
      role,
      side: side === 'P' ? 'buy' : 'sell',
      shares,
      dollars,
      planned: planned === 1,
      url: `https://www.sec.gov/Archives/edgar/data/${cik}/${filing.replaceAll('-', '')}/${filing}-index.htm`
    }))
    .sort((a, b) => b.time - a.time)
  return { trades, quarters }
}
