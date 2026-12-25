import { CURVE_COUNTRIES } from '../../../shared/yields'
import { isOnline } from './online'

type Progress = { n: number; total: number; source: string }

// Launch build and background refresh of the Macro panel: for every region, the rate charts at the top, the yield
// curve and the recession signals. The main process keeps them (cache and disk), so the panel then opens full.
export async function prefetchMacro(
  opts: { onProgress?: (p: Progress) => void; stopped?: () => boolean } = {}
): Promise<void> {
  const jobs: [string, () => Promise<unknown>][] = CURVE_COUNTRIES.flatMap((c) => [
    ...c.previews.map((p): [string, () => Promise<unknown>] => [
      `${c.tab} ${p.name}`,
      () =>
        window.api.getCandles({
          providerId: p.providerId,
          symbol: p.symbol,
          timeframe: '1d',
          maxAgeSec: 3600
        })
    ]),
    [`${c.tab} yield curve`, () => window.api.yields.curve({ country: c.id })],
    [`${c.tab} recession risk`, () => window.api.recession.table({ country: c.id })]
  ])
  let n = 0
  for (const [label, run] of jobs) {
    if (opts.stopped?.() || !isOnline()) return
    opts.onProgress?.({ n, total: jobs.length, source: label })
    await run().catch(() => undefined)
    n++
  }
  opts.onProgress?.({ n: jobs.length, total: jobs.length, source: '' })
}
