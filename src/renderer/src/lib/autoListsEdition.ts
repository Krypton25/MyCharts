import { EDITION, kept } from '../../../shared/edition'
import { ecbPair } from '../../../shared/ecb'
import type { AutoEntry } from './autoWatchlists'

// The entry of a ready-made list as this edition reads it, null when none of its sources has it: US stocks and funds on
// IEX, currencies at the ECB, metals and energy as contracts of Binance.

const CONTRACTS: Partial<Record<string, string>> = {
  'GC=F': 'XAUUSDT',
  'SI=F': 'XAGUSDT',
  'HG=F': 'COPPERUSDT',
  'CL=F': 'CLUSDT',
  'BZ=F': 'BZUSDT',
  'NG=F': 'NATGASUSDT'
}
// World indices: the fund that follows each, or its country, in New York
const FUNDS: Partial<Record<string, [symbol: string, name: string]>> = {
  '^GSPC': ['SPY', 'S&P 500 (fund)'],
  '^NDX': ['QQQ', 'Nasdaq 100 (fund)'],
  '^DJI': ['DIA', 'Dow Jones 30 (fund)'],
  '^RUT': ['IWM', 'Russell 2000 (fund)'],
  '^GSPTSE': ['EWC', 'Canada (fund)'],
  '^BVSP': ['EWZ', 'Brazil (fund)'],
  '^STOXX50E': ['FEZ', 'Euro Stoxx 50 (fund)'],
  '^GDAXI': ['EWG', 'Germany (fund)'],
  '^FCHI': ['EWQ', 'France (fund)'],
  '^FTSE': ['EWU', 'United Kingdom (fund)'],
  '^IBEX': ['EWP', 'Spain (fund)'],
  '^SSMI': ['EWL', 'Switzerland (fund)'],
  '^N225': ['EWJ', 'Japan (fund)'],
  '^HSI': ['EWH', 'Hong Kong (fund)'],
  '000001.SS': ['MCHI', 'China (fund)'],
  '^KS11': ['EWY', 'South Korea (fund)'],
  '^AXJO': ['EWA', 'Australia (fund)'],
  '^BSESN': ['INDA', 'India (fund)'],
  '^AEX': ['EWN', 'Netherlands (fund)'],
  '^BFX': ['EWK', 'Belgium (fund)'],
  '^OMXS30': ['EWD', 'Sweden (fund)'],
  '^ATX': ['EWO', 'Austria (fund)'],
  '^OSEAX': ['NORW', 'Norway (fund)'],
  '^TWII': ['EWT', 'Taiwan (fund)'],
  '^JKSE': ['EIDO', 'Indonesia (fund)'],
  '^STI': ['EWS', 'Singapore (fund)'],
  '^NZ50': ['ENZL', 'New Zealand (fund)'],
  '^TA125.TA': ['EIS', 'Israel (fund)'],
  '^TASI.SR': ['KSA', 'Saudi Arabia (fund)']
}

export function entryHere(entry: AutoEntry): AutoEntry | null {
  if (kept(EDITION.sources, entry.providerId)) return entry
  const { symbol } = entry
  const contract = CONTRACTS[symbol]
  if (contract) return { ...entry, providerId: 'binancefutures', symbol: contract }
  const fund = FUNDS[symbol]
  if (fund) return { ...entry, providerId: 'iex', symbol: fund[0], name: fund[1] }
  const pair = symbol.replace('=X', '')
  if (symbol.endsWith('=X') && ecbPair(pair)) return { ...entry, providerId: 'ecb', symbol: pair }
  if (/^[A-Z]{1,5}(-[A-Z])?$/.test(symbol) && entry.providerId === EDITION_STOCKS)
    return { ...entry, providerId: 'iex', symbol: symbol.replace('-', '.') }
  return null
}
// Where the common lists read the US stocks (the id a source left out has here)
const EDITION_STOCKS = 'equities'

export const sectionTitleHere = (title: string): string => title.replace(/ \(\w+\)$/, '')
