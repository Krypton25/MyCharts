import { alpaca } from './alpaca'
import { binance } from './binance'
import { binanceFutures } from './binanceFutures'
import { calc } from './calc'
import { cryptocapProvider } from './cryptocapProvider'
import { ecb } from './ecb'
import { bitstamp } from './bitstamp'
import { hyperliquid } from './hyperliquid'
import { iex } from './iex'
import { macroProvider } from './macroProvider'
import { onchainProvider } from './onchainProvider'
import { twelvedata } from './twelvedata'
import type { DataProvider } from './types'

export const PROVIDERS: DataProvider[] = [
  binance,
  binanceFutures,
  hyperliquid,
  bitstamp,
  ecb,
  iex,
  twelvedata,
  alpaca,
  onchainProvider,
  cryptocapProvider,
  macroProvider,
  calc
]
