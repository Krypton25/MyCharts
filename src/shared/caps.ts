// Market cap indices: state of the computation and the check against a reference (main/crypto/cryptocap.ts)
export interface CapsStatus {
  building: boolean // first build of the session in progress
  refreshing: boolean // fresh prices being read in the background
  filling: { done: number; total: number } | null // coins without a pair being asked for
  members: number
  builtAt: number | null
}

export interface CapsCheck {
  ok: boolean
  error?: string
  ours?: { total: number; btcD: number; ethD: number; stableD: number; members: number }
  reference?: { total: number; btcD: number; ethD: number; coins: number }
  missing: { symbol: string; name: string; marketCap: number }[] // biggest coins of the table not in the sum
}
