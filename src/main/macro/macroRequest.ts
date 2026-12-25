import { BROWSER_UA } from '../providers/util'

// Small pieces shared by the recession signals and their mirror
export type Pt = { t: number; v: number }

export const HEADERS = {
  'User-Agent': BROWSER_UA,
  Accept: 'text/csv, application/json, */*;q=0.8'
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
// Public statistics servers often answer 500 / 503 or time out once or twice: two more tries, each after a pause
const PAUSES_MS = [2000, 6000]
export async function retry<T>(run: () => Promise<T>): Promise<T> {
  for (const pause of PAUSES_MS)
    try {
      return await run()
    } catch {
      await sleep(pause)
    }
  return run()
}

export const monthStart = (period: string): number | null => {
  const m = /^(\d{4})-(\d{2})$/.exec(period)
  return m ? Date.UTC(+m[1], +m[2] - 1, 1) / 1000 : null
}
