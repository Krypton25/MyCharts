import { memo } from 'react'
import Sparkline, { timeSeries, type SparkSeries } from '../components/Sparkline'
import InfoDot from '../components/InfoDot'
import SeriesCard from '../components/SeriesCard'
import type { DetailRange } from '../components/DetailChart'
import { t } from '../i18n'
import { compactAxis, formatDay, num } from '../lib/format'
import { DRAG_SYMBOL } from '../lib/dragSymbol'
import type { SeriesState } from '../lib/onchainSeries'
import type { OnchainMetricDef } from '../../../shared/onchain'
import { CYCLES, CYCLE_DAYS, cyclePoints } from '../lib/btcCycles'

// Cuts a series at the halvings: each four-year cycle becomes its own line, drawn from day 0 (its halving) to
// day ~1460 (the next one), so the cycles lie on top of each other and can be compared day by day.
function cycleSeries(points: { t: number; v: number }[], rebase = false): SparkSeries[] {
  const out: SparkSeries[] = []
  for (const c of CYCLES) {
    const inside = cyclePoints(points, c)
    if (inside.length < 2) continue
    const y0 = inside[0].v
    out.push({
      points: inside.map((p) => ({
        x: p.d,
        y: rebase ? ((100 + p.v) / (100 + y0) - 1) * 100 : p.v
      })),
      color: c.color,
      opacity: c.current ? 1 : 0.65
    })
  }
  return out
}

const MAX_CHANGE_PCT = 10_000 // × 100: beyond, the card shows no change

const CYCLE_DOMAIN: [number, number] = [0, CYCLE_DAYS]
const CYCLE_ENDS = [
  { x: 0, text: '0' },
  { x: 1460, text: '4y' }
]
const CYCLE_MARKS = [365, 730, 1095]
const CYCLE_LABELS = [
  { x: 0, text: '0' },
  { x: 365, text: '1y' },
  { x: 730, text: '2y' },
  { x: 1095, text: '3y' },
  { x: 1460, text: '4y' }
]

function timeLabels(points: { t: number; v: number }[]): { x: number; text: string }[] {
  if (points.length < 2) return []
  const first = points[0].t
  const last = points[points.length - 1].t
  const mid = points[Math.floor(points.length / 2)].t
  return [first, mid, last].map((t2) => ({ x: t2, text: formatDay(t2 * 1000) }))
}

// Which colour is which cycle: written once above the cards
export function CycleLegend(): React.JSX.Element {
  return (
    <div className="oc-legend">
      {CYCLES.map((c) => (
        <span key={c.year} className={'oc-legend-item' + (c.current ? ' current' : '')}>
          <i style={{ background: c.color }} />
          {c.year}
          {c.current ? ` · ${t('ocCurrent')}` : ''}
        </span>
      ))}
      <span className="oc-label">{t('ocCycleAxis')}</span>
      <InfoDot text={t('ocCycleHelp')} align="right" />
    </div>
  )
}

interface MetricCardProps {
  def: OnchainMetricDef
  state: SeriesState | undefined
  overlay?: SeriesState
  range: DetailRange
  tiles: boolean
  openSymbol: (providerId: string, symbol: string) => void
  openInTab: (providerId: string, symbol: string, chartType?: 'line') => void
  children?: React.ReactNode // extra lines under the curve (the companies of the treasuries card)
}

// Preview card: the value forward with a small curve (tiles) or the curve over the whole width (list). The range
// picks what the curve shows; a card is dragged onto a chart or double-clicked to open the series as a chart.
function MetricCard({
  def,
  state,
  overlay,
  range,
  tiles,
  openSymbol,
  openInTab,
  children
}: MetricCardProps): React.JSX.Element {
  const st = state ?? { status: 'queued' as const }
  const points = st.data?.points ?? []
  const last = points[points.length - 1]
  const from =
    range === '30d'
      ? (last?.t ?? 0) - 30 * 86400
      : range === '1y'
        ? (last?.t ?? 0) - 365 * 86400
        : 0
  const shownPts = range === 'cycles' ? points : points.filter((p) => p.t >= from)
  const behind = overlay?.data?.points ?? []
  const series =
    range === 'cycles'
      ? cycleSeries(points, def.rebase)
      : [
          ...(behind.length > 1
            ? [
                timeSeries(
                  behind.filter((p) => p.t >= (shownPts[0]?.t ?? 0)),
                  'var(--text-muted)'
                )
              ]
            : []),
          timeSeries(shownPts)
        ]
  const show = (v: number): string => num(v, def.decimals ?? 2) + (def.unit === '%' ? '%' : '')
  const zone =
    last && def.zones
      ? def.zones.high !== undefined && last.v >= def.zones.high
        ? (def.zones.highLabel ?? '▲')
        : def.zones.low !== undefined && last.v <= def.zones.low
          ? (def.zones.lowLabel ?? '▼')
          : ''
      : ''
  const first = shownPts[0]
  const grown =
    range !== 'cycles' && first && last && first.v !== 0 && !def.rebase && def.unit !== '%'
      ? ((last.v - first.v) / Math.abs(first.v)) * 100
      : null
  // from next to nothing, or across zero, a percentage says nothing
  const change =
    grown !== null && Math.abs(grown) < MAX_CHANGE_PCT && first.v * last.v > 0 ? grown : null
  const shortHistory =
    def.history && def.history !== 'full'
      ? t(def.history === '4y' ? 'ocHist4y' : def.history === '30d' ? 'ocHist30d' : 'ocHistLocal')
      : ''
  const about = shortHistory ? [def.about, shortHistory] : def.about
  return (
    <SeriesCard
      name={def.label}
      info={about}
      value={last ? show(last.v) : ''}
      change={
        change === null ? null : { pct: change, over: range === 'all' ? t('ocAllShort') : range }
      }
      zone={zone}
      tiles={tiles}
      onOpen={() => openSymbol('onchain', def.id)}
      onTab={() => openInTab('onchain', def.id, 'line')}
      onDragStart={(e) => {
        e.dataTransfer.setData(
          DRAG_SYMBOL,
          JSON.stringify({ providerId: 'onchain', symbol: def.id, chartType: 'line' })
        )
        e.dataTransfer.effectAllowed = 'copy'
      }}
    >
      {st.status === 'ok' && points.length > 1 ? (
        <Sparkline
          series={series}
          zones={range === 'cycles' && def.rebase ? undefined : def.zones}
          height={tiles ? 44 : 64}
          xDomain={range === 'cycles' ? CYCLE_DOMAIN : undefined}
          xMarks={range === 'cycles' ? CYCLE_MARKS : undefined}
          xLabels={
            range === 'cycles'
              ? tiles
                ? CYCLE_ENDS
                : CYCLE_LABELS
              : tiles
                ? undefined
                : timeLabels(shownPts)
          }
          dates={tiles}
          yFormat={range === 'cycles' && !def.rebase ? undefined : compactAxis}
        />
      ) : st.status === 'ok' && points.length === 1 ? (
        <div className="wl-hint small">{t('ocOnePoint')}</div>
      ) : (
        <div className="wl-hint small">
          {st.status === 'error'
            ? st.error
            : st.status === 'quota'
              ? t('ocQuotaWait')
              : st.status === 'loading'
                ? t('loading')
                : t('ocQueued')}
        </div>
      )}
      {children}
      {(st.updating || st.data?.stale) && (
        <div className="oc-label">{st.updating ? t('ocUpdating') : t('ocStale')}</div>
      )}
    </SeriesCard>
  )
}

export default memo(MetricCard)
