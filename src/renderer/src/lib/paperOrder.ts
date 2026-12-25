import { livePrice } from './livePrice'
import { setPrefShared } from './prefsBus'
import { t } from '../i18n'
import {
  checkOrder,
  feeOf,
  priceKey,
  sanitizePaper,
  summarize,
  type PaperKind,
  type PaperPortfolio,
  type PaperState,
  type PaperTrade
} from '../../../shared/paper'
import { newId } from '../../../shared/newId'

// Changes of the paper trading portfolios, from the panel or from the menu of the chart. Always made on what is saved
// at that moment: the main process fills orders meanwhile (main/strategy/paperEngine.ts).

const ORIGIN = {}

export async function changePaper(
  change: (state: PaperState) => PaperState | string
): Promise<string | null> {
  const res = await window.api.prefs.read('paper')
  if (!res.ok) return res.error
  const next = change(sanitizePaper(res.value))
  if (typeof next === 'string') return next
  setPrefShared('paper', next, ORIGIN)
  return null
}
export const changePortfolio = (
  id: string,
  change: (p: PaperPortfolio) => PaperPortfolio | string
): Promise<string | null> =>
  changePaper((state) => {
    const p = state.portfolios.find((x) => x.id === id)
    if (!p) return t('paperNoPortfolio')
    const next = change(p)
    return typeof next === 'string'
      ? next
      : { ...state, portfolios: state.portfolios.map((x) => (x === p ? next : x)) }
  })

export interface MarketOrder {
  providerId: string
  symbol: string
  kind: PaperKind
  side: 'buy' | 'sell'
  value?: number // in money
  closes?: boolean // or what is held at that moment, sold or bought back (a second press then finds nothing left)
  leverage?: number
  fundingPct?: number
  fundingHours?: number
}

// At the live price asked from the source now, never one typed or an old quote. Returns why it was refused, or null.
export async function placeMarketOrder(
  portfolio: PaperPortfolio,
  { value = 0, closes, ...order }: MarketOrder
): Promise<string | null> {
  const own = priceKey(order.providerId, order.symbol)
  // the margin of the account depends on all its positions
  const symbols = new Map(
    [order, ...summarize(portfolio, {}).positions].map((x) => [priceKey(x.providerId, x.symbol), x])
  )
  const prices: Record<string, number> = {}
  await Promise.all(
    [...symbols].map(async ([k, x]) => {
      const r = await livePrice(x.providerId, x.symbol)
      if (r) prices[k] = r.last
    })
  )
  const price = prices[own]
  if (!price) return t('paperNoPrice')
  return changePortfolio(portfolio.id, (p) => {
    const held = summarize(p, prices).positions.find(
      (q) => priceKey(q.providerId, q.symbol) === own && q.kind === order.kind
    )
    if (closes && !held) return p
    const qty = closes && held ? Math.abs(held.qty) : value / price
    const trade: PaperTrade = {
      ...order,
      ...(closes && held ? { side: held.qty > 0 ? 'sell' : 'buy' } : {}),
      qty,
      price,
      fee: feeOf(p, order.kind, qty, price),
      src: 'manual',
      id: newId(),
      t: Date.now()
    }
    return checkOrder(p, prices, trade) ?? { ...p, trades: [...p.trades, trade] }
  })
}
