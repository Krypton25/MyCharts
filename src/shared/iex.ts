// History of the free US stocks (main/providers/iex.ts): the days a chart needs, or every day at once
export type IexHistory = 'demand' | 'all'
export const isIexHistory = (v: unknown): v is IexHistory => v === 'demand' || v === 'all'

export interface IexStatus {
  history: IexHistory
  days: number // published
  stored: number // on this computer
  storedBytes: number // beside the database: its size limit does not count them
  leftBytes: number // size of the others
  running: boolean
  error?: string
}
