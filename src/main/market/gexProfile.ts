import type { OptionChain } from '../../shared/marketExtras'
import { computeGex, type GexProfile, GEX_DAYS, GEX_MAX_CHAINS } from '../../shared/gex'
import { secondsToExpiry } from '../../shared/optionStats'

const GEX_TTL_MS = 10 * 60_000
const gexCache = new Map<string, { at: number; value: GexProfile }>()

// Net GEX by strike over the expiries of the next two months (one request per expiry, one after the other).
export async function gexProfileOf(
  symbol: string,
  optionChain: (symbol: string, expiration?: number) => Promise<OptionChain>
): Promise<GexProfile> {
  const hit = gexCache.get(symbol)
  if (hit && Date.now() - hit.at < GEX_TTL_MS) return hit.value
  const first = await optionChain(symbol)
  const spot = first.underlyingPrice
  if (spot === undefined || spot <= 0) throw new Error(`No price for ${symbol}`)
  const now = Math.floor(Date.now() / 1000)
  const wanted = first.expirations
    .filter((e) => e !== first.expiration && e - now < GEX_DAYS * 86400)
    .slice(0, GEX_MAX_CHAINS - 1)
  const rest: OptionChain[] = []
  for (const e of wanted) {
    try {
      rest.push(await optionChain(symbol, e))
    } catch {
      // an expiry that fails is left out of the sum
    }
  }
  // an expiry that closed today is still listed until midnight: its gamma would be counted with an hour left
  const live = [first, ...rest].filter((c) => secondsToExpiry(c.expiration, now) > 3600)
  const profile = computeGex(symbol, live, spot, now)
  if (profile.levels.length === 0) throw new Error(`No open interest for ${symbol}`)
  gexCache.set(symbol, { at: Date.now(), value: profile })
  return profile
}
