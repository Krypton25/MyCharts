import { kvGet, kvSet } from '../cache/kvCache'
import { getBytes } from '../providers/util'
import { iex } from '../providers/iex'
import type { Valuations } from '../../shared/valuations'
import { errorText } from '../../shared/values'
import { unzip } from './xlsx'

// Valuation of the US stock market (Market overview, US tab): the Buffett indicator, market value of the US companies
// against the GDP, both from the financial accounts of the Federal Reserve (Z.1, quarterly, public). It is carried to
// today with the S&P 500 fund. No permitted source gives the earnings of the index: neither P/E nor CAPE.

const FILE = 'https://www.federalreserve.gov/releases/z1/current/z1_csv_files.zip' // 8 MB
const SHEETS = { equities: 'csv/S11_1_i_q.csv', gdp: 'csv/S1_1_i_q.csv' }
const EQUITIES = 'LM103164105.Q' // equities of the nonfinancial corporations, millions, end of the quarter
const GDP = 'FU086902005.Q' // millions, for the quarter alone
const FRESH_MS = 7 * 86_400_000 // four releases a year
const KEY = 'z1-valuation'

type Quarter = [end: number, value: number]
interface Accounts {
  at: number
  ratio: Quarter[] // % of the GDP of the last four quarters
}

function column(csv: string, id: string): Quarter[] {
  const [head, ...lines] = csv.trim().split(/\r?\n/)
  const cells = (line: string): string[] => line.split(',').map((x) => x.replaceAll('"', '').trim())
  const at = cells(head).indexOf(id)
  if (at < 0) throw new Error(`Z.1: ${id} is not in its file`)
  return lines.flatMap((line): Quarter[] => {
    const row = cells(line)
    const quarter = /^(\d{4})[:-]?Q([1-4])$/.exec(row[0])
    const value = Number(row[at])
    if (!quarter || !Number.isFinite(value) || value <= 0) return []
    return [[Date.UTC(Number(quarter[1]), Number(quarter[2]) * 3, 0) / 1000, value]]
  })
}

async function accounts(): Promise<Accounts> {
  const kept = kvGet<Accounts>(KEY)
  if (kept && Date.now() - kept.at < FRESH_MS) return kept
  try {
    const files = unzip(await getBytes(FILE, {}, 120_000))
    const read = (name: string, id: string): Quarter[] => {
      const file = files.get(name)
      if (!file) throw new Error(`Z.1: ${name} is missing`)
      return column(file().toString('utf8'), id)
    }
    const gdp = read(SHEETS.gdp, GDP)
    const year = new Map(
      gdp
        .slice(3)
        .map(([end], i) => [end, gdp.slice(i, i + 4).reduce((sum, [, v]) => sum + v, 0)] as const)
    )
    const ratio = read(SHEETS.equities, EQUITIES).flatMap(([end, value]): Quarter[] => {
      const product = year.get(end)
      return product ? [[end, (value / product) * 100]] : []
    })
    if (ratio.length < 40) throw new Error('Z.1: too few quarters')
    const fresh = { at: Date.now(), ratio }
    kvSet(KEY, fresh)
    return fresh
  } catch (e) {
    if (kept) return kept
    throw e
  }
}

export async function marketValuations(): Promise<Valuations> {
  try {
    const { ratio } = await accounts()
    const [end, value] = ratio[ratio.length - 1]
    const fund = await iex
      .getCandles('SPY', '1d')
      .then((x) => x.candles)
      .catch(() => [])
    const then = fund.findLast((c) => c.time <= end)
    const last = fund.at(-1)
    const now = then && last ? value * (last.close / then.close) : value
    return {
      fetchedAt: Date.now(),
      metrics: [
        {
          id: 'buffett',
          value: now,
          asOf: then && last ? last.time : end,
          mean: ratio.reduce((sum, [, v]) => sum + v, 0) / ratio.length,
          rank: ratio.filter(([, v]) => v < now).length / ratio.length,
          since: new Date(ratio[0][0] * 1000).getUTCFullYear(),
          richWhenHigh: true
        }
      ],
      errors: []
    }
  } catch (e) {
    return { fetchedAt: Date.now(), metrics: [], errors: [errorText(e)] }
  }
}
