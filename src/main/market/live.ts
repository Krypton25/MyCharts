import { getProvider } from '../providers'
import { cleanResponse } from '../providers/util'
import { withQuoteUnits } from '../../shared/quoteVolume'
import type { CandlesResponse } from '../../shared/types'
import { MAX_LIVE_LIMIT, type LiveCandlesRequest } from '../../shared/live'
import { barSeconds, mergeBars, planCustom } from '../../shared/timeframes'
import { getAppSettings } from '../appSettings'
import { errorText } from '../../shared/values'

const LIVE_MAX_CANDLES = 50
const SPARE = 5 // bars asked beyond those that should have closed since

// Latest candles straight from the source (no cache: the cache would answer "fresh enough" for 60 s). `extended`: with the
// pre-market and after-hours bars when the setting is on, as on the chart; the engines want the regular session.
export const getLiveCandles = (
  req: LiveCandlesRequest,
  extended = false
): Promise<CandlesResponse> =>
  rawLiveCandles(req, extended).then((res) =>
    withQuoteUnits(req.providerId, req.symbol, cleanResponse(res))
  )

// All the bars missed since the last known one (window hidden, computer asleep), not a fixed number of them
const barsMissed = (req: LiveCandlesRequest): number =>
  Math.ceil((Date.now() / 1000 - req.since) / (barSeconds(req.timeframe) ?? 60)) + SPARE

async function rawLiveCandles(
  req: LiveCandlesRequest,
  extended: boolean
): Promise<CandlesResponse> {
  const provider = getProvider(req.providerId)
  if (!provider) return { ok: false, error: `Unknown provider: ${req.providerId}` }
  const plan = planCustom(req.timeframe, provider.timeframes)
  if (plan) {
    // custom timeframe: the base bars from the start of the first merged bar asked for, merged again
    const res = await getLiveCandles(
      {
        ...req,
        timeframe: plan.base,
        since: plan.startOf(req.since),
        limit: req.limit === undefined ? undefined : req.limit * plan.factor
      },
      extended
    )
    return res.ok ? { ...res, candles: mergeBars(res.candles, plan.startOf) } : res
  }
  if (!provider.timeframes.includes(req.timeframe)) {
    return { ok: false, error: `${provider.name} does not support timeframe ${req.timeframe}` }
  }
  try {
    const wanted = req.limit ?? Math.max(LIVE_MAX_CANDLES, barsMissed(req))
    const batch = await provider.getCandles(req.symbol, req.timeframe, {
      maxCandles: Math.max(1, Math.min(MAX_LIVE_LIMIT, wanted)),
      since: req.since,
      extendedHours: extended && getAppSettings().extendedHours
    })
    return { ok: true, candles: batch.candles, hasMore: false, gap: batch.gap }
  } catch (e) {
    return { ok: false, error: errorText(e) }
  }
}
