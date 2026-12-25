import { t } from '../i18n'
import type { RatePreview as RatePreviewDef } from '../../../shared/ratePreview'
import { formatNewsTime, formatPercent, formatPrice } from '../lib/format'
import { useKept } from '../lib/useKept'
import Sparkline from './Sparkline'

const YEAR = 365 * 86400

// Small rate chart of the macro panel: last value, move since the previous point, the last 12 months (marked 1Y)
function RatePreview({
  preview,
  onOpen
}: {
  preview: RatePreviewDef
  onOpen: (providerId: string, symbol: string) => void
}): React.JSX.Element {
  const { providerId, symbol } = preview
  const state = useKept(
    `rate|${providerId}|${symbol}`,
    () => window.api.getCandles({ providerId, symbol, timeframe: '1d', maxAgeSec: 3500 }),
    3600_000
  )
  const bars = state.data?.candles

  const last = bars && bars.length > 0 ? bars[bars.length - 1] : null
  const prev = bars && bars.length > 1 ? bars[bars.length - 2] : null
  const year = last && bars ? bars.filter((b) => b.time >= last.time - YEAR) : []
  const change = last && prev ? last.close - prev.close : null
  const up = (change ?? 0) >= 0
  const stale =
    state.old === null ? null : t('keptOld').replace('{time}', formatNewsTime(state.old))
  const move =
    change === null || !prev
      ? ' '
      : preview.price
        ? formatPercent((change / prev.close) * 100)
        : `${change >= 0 ? '+' : ''}${Math.round(change * 100)} bp`

  return (
    <button
      type="button"
      className="mo-tile"
      title={[`${symbol} · ${preview.about}`, state.error, stale].filter(Boolean).join('\n')}
      onClick={() => onOpen(providerId, symbol)}
    >
      <div className="mo-head">
        <span className="mo-name">{preview.name}</span>
        <span className="mo-price">
          {last
            ? preview.price
              ? formatPrice(last.close)
              : `${last.close.toFixed(2)}%`
            : state.error
              ? '—'
              : '…'}
        </span>
      </div>
      <div className="mo-chg-row">
        <span className={'mo-chg ' + (up ? 'up' : 'down')}>{move}</span>
        <span className="mo-span">1Y</span>
      </div>
      {year.length > 1 ? (
        <Sparkline
          series={[
            {
              points: year.map((b) => ({ x: b.time, y: b.close })),
              color: year[year.length - 1].close >= year[0].close ? 'var(--up)' : 'var(--down)'
            }
          ]}
          width={140}
          height={34}
        />
      ) : (
        <div className="mo-empty" />
      )}
    </button>
  )
}

export default RatePreview
