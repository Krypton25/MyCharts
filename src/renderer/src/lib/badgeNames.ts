import { collectSymbols, parseExpr } from '../../../shared/expr'
import { cryptoBase, isCryptoSource } from '../../../shared/logos'
import { tradfiBase } from '../../../shared/hyperliquid'

// Short names written in the drawn badges (symbolBadge.ts): 3 characters at most on a line, one or two lines. They have
// to tell the symbols of one family apart, because a tab can show the badge alone.
export type BadgeName = [string] | [string, string]

const table = (rows: string): Record<string, string> =>
  Object.fromEntries(
    rows
      .trim()
      .split(/\s+/)
      .map((pair) => {
        const at = pair.indexOf('=') // the first one: a value can hold another (GOLD=GC=F)
        return [pair.slice(0, at), pair.slice(at + 1)]
      })
  )

// Equities indices, without the ^
const INDICES = table(`
  GSPC=SPX SPX=SPX IXIC=IXC NDX=NDX DJI=DJI RUT=RUT GSPTSE=TSX SPTTFS=TFS SPTTEN=TEN BVSP=IBV
  STOXX50E=E50 STOXX=600 GDAXI=DAX FCHI=CAC FTSE=FTS IBEX=IBX SSMI=SMI AEX=AEX BFX=BEL OMXS30=OMX ATX=ATX
  OSEAX=OSL N100=EN N225=225 HSI=HSI KS11=KS AXJO=ASX BSESN=BSE NSEI=N50 TWII=TWI JKSE=JKT STI=STI NZ50=NZ
  VIX=VIX VVIX=VV VIX9D=9D VIX3M=3M SKEW=SKW MOVE=MOV IRX=13W FVX=5Y TNX=10Y TYX=30Y`)

// "^GSPC", "000001.SS", "^SP500-45" (a sector of the S&P 500: its number) -> the name of an index
export function indexName(sym: string): string {
  if (sym === '000001.SS') return 'SSE'
  const sector = /^\^SP500-(\d{2})/.exec(sym)
  const plain = sym.replace(/^\^/, '').replace(/\..*$/, '')
  return sector ? sector[1] : (INDICES[plain] ?? plain.slice(0, 3))
}

// Indices and commodities of Hyperliquid -> the symbol of the usual market whose badge they take
export const TRADFI_AS = table(`
  SP500=^GSPC XYZ100=^NDX JP225=^N225 KR200=^KS200 NIFTY=^NSEI IBOV=^BVSP DXY=DX=F VIX=^VIX VOL=^VOL
  EUR=EURUSD=X GBP=GBPUSD=X JPY=JPY=X KRW=KRW=X GOLD=GC=F SILVER=SI=F PLATINUM=PL=F PALLADIUM=PA=F COPPER=HG=F
  ALUMINIUM=ALI=F URANIUM=UX=F CL=CL=F BRENTOIL=BZ=F NATGAS=NG=F TTF=TTF=F CORN=ZC=F WHEAT=ZW=F HO=HO=F`)

// Macro series: the currency of the country (its flag is drawn beside), and the name
const COUNTRIES: Record<string, string> = { US: 'USD', CA: 'CAD', EU: 'EUR', JP: 'JPY' }
const MACRO = table(`
  10Y02Y=10-2 10YALL=10Y NETLIQ=LIQ CBBS=BS POLICY=POL HICP=CPI ESTR=STR DBROAD=USD CALL=ON GLOBALM2=M2
  BRENT=BRT NATGAS=GAS`)
export function macroName(sym: string): { name: string; country: string | null } {
  const country = COUNTRIES[sym.slice(0, 2)]
  const rest = country ? sym.slice(2) : sym
  return {
    name: MACRO[rest] ?? rest.replace(/^0/, '').slice(0, 3),
    country: country ?? null
  }
}

const ONCHAIN: Record<string, BadgeName> = {
  liqheat: ['LIQ', 'MAP'],
  hashrate: ['HSH', 'RAT'],
  hashprice: ['HSH', 'PRI'],
  'btc-ath-return': ['ATH', 'RET'],
  'ma-200w': ['MA', '200'],
  'ma-200d': ['200', 'DAY'],
  'pi-top-ratio': ['PI', 'TOP'],
  'pi-bottom-ratio': ['PI', 'BOT'],
  'ma-4y-multiple': ['4Y', 'MUL'],
  'ma-2y-multiple': ['2Y', 'MUL'],
  'ma-200w-multiple': ['200', 'MUL'],
  'ma-2y-x5': ['2Y', 'x5'],
  'price-vs-cost': ['PRI', 'CST'],
  'mstr-cost-ratio': ['MST', 'CST'],
  'power-law': ['POW', 'LAW'],
  'power-law-low': ['LAW', 'LOW'],
  'power-law-high': ['LAW', 'HI'],
  'lth-supply': ['LTH', 'SUP'],
  'sth-change-30d': ['STH', 'CHG'],
  'lth-change-30d': ['LTH', 'CHG'],
  'lth-profit-momentum': ['LTH', 'MOM'],
  'fees-block-btc': ['BLK', 'BTC'],
  'fees-block-usd': ['BLK', 'USD'],
  'fees-day-btc': ['DAY', 'BTC'],
  'fees-day-usd': ['DAY', 'USD'],
  'btc-past-30': ['PST', '30'],
  'btc-fwd-30': ['FWD', '30'],
  'btc-fwd-90': ['FWD', '90'],
  'btc-fwd-180': ['FWD', '180'],
  'stablecoin-cap': ['STB', 'CAP'],
  'stablecoin-issuance': ['STB', 'ISS'],
  'stable-dominance': ['STB', '%'],
  'btc-dominance': ['BTC', '%'],
  'mempool-size': ['MEM', 'SIZ'],
  'mempool-count': ['MEM', 'CNT'],
  's2f-model': ['S2F']
}
// "mvrv" -> MV / RV, "supply-profit" -> SUP / PRO, "eth-exchange-reserve" -> ETH / RES
export function onchainName(sym: string): BadgeName {
  const id = sym.toLowerCase()
  const words = id.toUpperCase().split('-')
  const [first, last] = [words[0], words[words.length - 1]]
  if (ONCHAIN[id]) return ONCHAIN[id]
  if (words.length > 1) return [first.slice(0, 3), last.slice(0, 3)]
  const half = Math.ceil(first.length / 2)
  return first.length > 3 && first.length < 7
    ? [first.slice(0, half), first.slice(half)]
    : [first.slice(0, 3)]
}

// A symbol inside a formula, or a listed company: its first letters
export function shortName(providerId: string, symbol: string): string {
  const sym = symbol.toUpperCase()
  const coin = isCryptoSource(providerId) && !tradfiBase(sym) ? cryptoBase(sym) : null
  const plain = coin ?? tradfiBase(sym) ?? sym
  if (plain.startsWith('^')) return indexName(plain)
  const bare = plain.replace(/=[FX]$/, '')
  return [...bare].slice(0, /^[\x20-\x7e]/.test(plain) ? 3 : 1).join('')
}

// "binance:BTCUSDT / binance:ETHUSDT" -> BTC / ETH, with `ratio` when one is divided by the other. null: unreadable
export function formulaName(expr: string): { name: BadgeName; ratio: boolean } | null {
  try {
    const e = parseExpr(expr)
    const [a, b] = collectSymbols(e).map((l) => shortName(l.providerId, l.symbol))
    if (!a) return null
    return { name: [a, b ?? 'fx'], ratio: b !== undefined && e.k === 'bin' && e.op === '/' }
  } catch {
    return null
  }
}
