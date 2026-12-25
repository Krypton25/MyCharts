import { useMemo } from 'react'
import InfoDot from './InfoDot'
import SettingHeader from './SettingHeader'
import Sparkline, { timeSeries } from './Sparkline'
import { t } from '../i18n'
import { formatDay } from '../lib/format'
import { useKept } from '../lib/useKept'
import { RECESSION_REGIONS, type RecessionSignal } from '../../../shared/recession'

const HOUR = 3600_000

type Level = 'ok' | 'watch' | 'alarm' | 'none'

export interface CurveSignal {
  label: string // 10Y − 3M, or the spread the region has instead
  value: number | null
}

const monthT = (ym: string, end: boolean): number => {
  const [y, m] = ym.split('-').map(Number)
  return Date.UTC(y, end ? m : m - 1, 1) / 1000 - (end ? 86400 : 0)
}

// Where the latest value stands against the threshold (a band counts as "watch" between its two lines)
function levelOf(
  s: Pick<RecessionSignal, 'threshold' | 'thresholdHigh' | 'danger'>,
  v: number | null
): Level {
  if (v === null) return 'none'
  const bad = s.danger === 'above' ? v >= s.threshold : v < s.threshold
  if (!bad) return 'ok'
  if (s.thresholdHigh !== undefined) return v >= s.thresholdHigh ? 'alarm' : 'watch'
  return 'alarm'
}

const fmt = (v: number | null, unit: string, sign: boolean): string =>
  v === null
    ? '—'
    : `${sign && v > 0 ? '+' : ''}${v.toFixed(unit === '%' && Math.abs(v) >= 10 ? 1 : 2)}${unit}`

const thresholdText = (s: RecessionSignal): string =>
  `${s.danger === 'above' ? '≥' : '<'} ${s.threshold}${s.thresholdHigh !== undefined ? `–${s.thresholdHigh}` : ''}${s.unit}`

// "Recession risk" section of a region: one tile per signal, then the long history of each with past recessions in grey
function RecessionRisk({
  country,
  curve
}: {
  country: string
  curve: CurveSignal | null
}): React.JSX.Element | null {
  const region = RECESSION_REGIONS[country]
  // the stored copy at once, then the sources (they can take a while)
  const stored = useKept(
    `recession-stored|${country}`,
    () => window.api.recession.table({ country, cachedOnly: true }),
    24 * HOUR
  )
  const fresh = useKept(`recession|${country}`, () => window.api.recession.table({ country }), HOUR)
  const kept = stored.data?.table.series.some((x) => x.points.length > 0) ? stored.data.table : null
  const table = fresh.data?.table ?? kept
  const error = fresh.error

  const shades = useMemo(
    () =>
      (region?.recessions ?? []).map(([a, b]): [number, number] => [
        monthT(a, false),
        monthT(b, true)
      ]),
    [region]
  )

  if (!region) return null
  const curveLevel = levelOf({ threshold: 0, danger: 'below' }, curve?.value ?? null)
  const pointsOf = (id: string): { t: number; v: number }[] =>
    table?.series.find((s) => s.id === id)?.points ?? []
  const atOf = (id: string): number | undefined => table?.series.find((s) => s.id === id)?.at
  const last = (id: string): number | null => {
    const p = pointsOf(id)
    return p.length > 0 ? p[p.length - 1].v : null
  }
  const signed = (s: RecessionSignal): boolean => s.id === 'claims' || s.id === 'sahm'
  const year = (ts: number): number => new Date(ts * 1000).getUTCFullYear()

  return (
    <>
      <SettingHeader className="macro-section" title={t('rrTitle')} info={t('rrTitleTip')}>
        {fresh.busy && !fresh.data && <span className="rr-loading">{t('loading')}</span>}
      </SettingHeader>
      {error && <div className="ds-warn">{error}</div>}
      <div className="oc-grid">
        {curve && (
          <div className={`oc-tile rr-tile rr-${curveLevel}`}>
            <span className="oc-label">
              {t('rrCurve')} {curve.label}
              <InfoDot text={t('rrCurveAbout')} align="right" />
            </span>
            <b>{fmt(curve.value, '%', true)}</b>
            <span className="rr-th">{t('rrThreshold')} &lt; 0%</span>
          </div>
        )}
        {region.signals.map((s) => {
          const v = last(s.id)
          const lvl = table ? levelOf(s, v) : 'none'
          return (
            <div key={s.id} className={`oc-tile rr-tile rr-${lvl}`}>
              <span className="oc-label">
                {s.label}
                <InfoDot text={s.about} align="right" />
              </span>
              <b>{table ? fmt(v, s.unit, signed(s)) : '…'}</b>
              <span className="rr-th">
                {t('rrThreshold')} {thresholdText(s)}
              </span>
              {atOf(s.id) !== undefined && (
                <span className="rr-th" title={t('rrFetchedTip')}>
                  {t('rrFetched')} {formatDay(atOf(s.id) as number)}
                </span>
              )}
            </div>
          )
        })}
        {region.missing.map((m) => (
          <div key={m.label} className="oc-tile rr-tile rr-none" title={m.why}>
            <span className="oc-label">
              {m.label}
              <InfoDot text={m.why} align="right" />
            </span>
            <b>—</b>
            <span className="rr-th">{t('rrNotPublished')}</span>
          </div>
        ))}
      </div>
      {!table && !error && <span className="wl-hint small">{t('loading')}</span>}
      {table &&
        region.signals.map((s) => {
          const pts = pointsOf(s.id)
          const err = table.series.find((x) => x.id === s.id)?.error
          const first = pts[0]?.t
          const lastT = pts[pts.length - 1]?.t
          const labels =
            first !== undefined && lastT !== undefined
              ? Array.from({ length: year(lastT) - year(first) + 1 }, (_, i) => year(first) + i)
                  .filter((y) => y % (year(lastT) - year(first) > 30 ? 10 : 5) === 0)
                  .map((y) => ({ x: Date.UTC(y, 0, 1) / 1000, text: String(y) }))
              : []
          return (
            <div key={s.id} className="rr-chart">
              <div className="oc-section">
                {s.label}
                <InfoDot text={[s.about, `${t('rrShaded')} ${region.recessionSource}.`]} />
              </div>
              {pts.length > 1 ? (
                <Sparkline
                  series={[timeSeries(pts)]}
                  height={140}
                  zones={
                    s.thresholdHigh !== undefined
                      ? { low: s.threshold, high: s.thresholdHigh }
                      : { high: s.threshold }
                  }
                  shades={shades}
                  xLabels={labels}
                  yFormat={(v) => v.toFixed(1)}
                />
              ) : (
                <div className="wl-hint small">{err ?? t('rrNoData')}</div>
              )}
              {pts.length > 0 && (
                <div className="yc-now">
                  {t('ycNowValue')}: <b>{fmt(last(s.id), s.unit, signed(s))}</b>
                  <span className="wl-hint small">
                    {' '}
                    · {formatDay(pts[pts.length - 1].t * 1000)} · {s.source}
                  </span>
                </div>
              )}
              {pts.length > 0 && err && (
                <div className="wl-hint small">
                  {t('rrStale')} {err}
                </div>
              )}
            </div>
          )
        })}
    </>
  )
}

export default RecessionRisk
