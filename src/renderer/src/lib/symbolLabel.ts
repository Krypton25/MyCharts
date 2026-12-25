import { CALC_PROVIDER, parseExpr, shortExpr } from '../../../shared/expr'
import { t } from '../i18n'

// What a symbol looks like in a list. A calculated symbol is a whole expression: the source in front of every
// leg is dropped when they all come from the same place ("binance:BTCUSDT / binance:ETHUSDT" -> "BTCUSDT / ETHUSDT").
export function symbolLabel(providerId: string, symbol: string): string {
  if (providerId === 'onchain' && symbol === 'LIQHEAT') return t('heatTitle')
  if (providerId !== CALC_PROVIDER) return symbol
  try {
    return shortExpr(parseExpr(symbol))
  } catch {
    return symbol
  }
}
