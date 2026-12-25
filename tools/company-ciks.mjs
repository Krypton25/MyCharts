// Company numbers of the SEC by ticker, for src/main/market/ciks.json (public data):
//   node tools/company-ciks.mjs
// One ticker a company, plus its other common shares: preferred shares, warrants and units would take its market value.
import { writeFileSync } from 'node:fs'

const res = await fetch('https://www.sec.gov/files/company_tickers_exchange.json', {
  headers: { 'User-Agent': 'MyCharts public data robot' }
})
if (!res.ok) throw new Error(`Company numbers: HTTP ${res.status}`)
const { data } = await res.json()
const OTHER_COMMON = new Set(['GOOG', 'GOOGL', 'FOX', 'FOXA', 'NWS', 'NWSA', 'UA', 'UAA'])
const seen = new Set()
const kept = data.filter(([cik, , ticker, exchange]) => {
  const first = !seen.has(cik)
  seen.add(cik)
  return exchange !== 'OTC' && (first || OTHER_COMMON.has(ticker) || /-[AB]$/.test(ticker))
})
const byTicker = Object.fromEntries(
  kept
    .map(([cik, , ticker]) => [ticker.replace('-', '.'), cik])
    .sort(([a], [b]) => (a < b ? -1 : 1))
)
writeFileSync('src/main/market/ciks.json', JSON.stringify(byTicker) + '\n')
process.stdout.write(`${Object.keys(byTicker).length} tickers\n`)
