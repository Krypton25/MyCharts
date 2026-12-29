// Shares that the directors, officers and large holders of a company bought or sold on the market, as they reported them
// to the SEC (forms 4): the quarters published by the robot (tools/iex-robot/insiders.mjs)

export interface InsiderTrade {
  time: number // seconds
  name: string
  role: string // title of an officer, "Director", "10% owner"
  side: 'buy' | 'sell'
  shares: number
  dollars: number
  planned: boolean // decided in advance (rule 10b5-1): says little of what the person thinks today
  url: string // the filing
}
export type InsidersResponse =
  | { ok: true; trades: InsiderTrade[]; quarters: string[] } // latest first; the quarters read, oldest first
  | { ok: false; error: string }

// The total typed in place of the price of a share, now and then: thousands of times the price
const WRONG_PRICE = 30
export const soundTrades = (trades: InsiderTrade[], price: number | undefined): InsiderTrade[] =>
  price ? trades.filter((x) => x.dollars / x.shares < price * WRONG_PRICE) : trades

export const insiderTotal = (
  trades: InsiderTrade[],
  side: InsiderTrade['side']
): { dollars: number; count: number } => {
  const mine = trades.filter((x) => x.side === side)
  return { dollars: mine.reduce((sum, x) => sum + x.dollars, 0), count: mine.length }
}
