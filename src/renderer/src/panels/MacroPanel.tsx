import { useMemo, useState } from 'react'
import SettingHeader from '../components/SettingHeader'
import Sparkline, { timeSeries } from '../components/Sparkline'
import YieldCurveChart, { type CurveLine } from '../components/YieldCurveChart'
import CentralBankTile from '../components/CentralBankTile'
import RatePreview from '../components/RatePreview'
import RecessionRisk, { type CurveSignal } from '../components/RecessionRisk'
import { t, type TextKey } from '../i18n'
import Tabs from '../components/Tabs'
import { usePref } from '../lib/usePref'
import { formatDay, formatNewsTime } from '../lib/format'
import { useKept } from '../lib/useKept'
import RefreshButton from '../components/RefreshButton'
import { CURVE_COUNTRIES, CURVE_SPREADS, type CurveDay } from '../../../shared/yields'
import { BANK_OF_REGION } from '../../../shared/rateWatch'
import { EDITION } from '../../../shared/edition'
import type { PanelProps } from './registry'
import { EyeIcon, EyeOffIcon } from '../components/Icons'

// Colours of the compared dates, in the order they are added
const COLORS = [
  'var(--accent)',
  '#f0b90b',
  '#6b8cff',
  '#26a69a',
  '#e45858',
  '#b07cff',
  '#8ba3b8',
  '#f08c3a'
]

// Ready-made curves: how far back from the newest day. They are saved by id and move on with the days; a date picked
// in the calendar is saved as YYYY-MM-DD and stays.
const PRESETS: { id: string; label: TextKey; days: number }[] = [
  { id: 'now', label: 'ycNow', days: 0 },
  { id: 'w', label: 'ycWeek', days: 7 },
  { id: 'm', label: 'ycMonth', days: 30 },
  { id: 'q', label: 'ycQuarter', days: 91 },
  { id: 'y', label: 'ycYear', days: 365 },
  { id: 'y3', label: 'yc3Years', days: 1095 }
]
const DEFAULT_CURVES = ['now', 'y']
const HOUR = 3600_000

const dayKey = (t2: number): string => new Date(t2 * 1000).toISOString().slice(0, 10)

// Before v3.151 the default curves were saved as the two dates of the day the panel was first opened, a year apart
const wasDefault = (keys: string[]): boolean => {
  const [a, b] = keys.map((k) => Date.parse(k))
  return keys.length === 2 && a - b >= 365 * 86_400_000 && a - b <= 372 * 86_400_000
}

// The published day at or just before `target` (markets are closed on week-ends and holidays)
function dayAtOrBefore(days: CurveDay[], target: number): CurveDay | null {
  let lo = 0
  let hi = days.length - 1
  if (days.length === 0 || target < days[0].t) return null
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (days[mid].t <= target) lo = mid
    else hi = mid - 1
  }
  return days[lo] ?? null
}

// Macro panel: one tab per region with its rate charts, its yield curve on several dates and the spreads that matter.
// Everything is stored locally by the main process (sources in main/macro/yields.ts and main/macro/macro.ts).
function MacroPanel({ openSymbol }: PanelProps): React.JSX.Element {
  const [savedCountry, setCountry] = usePref<string>('ycCountry', 'us')
  const region = CURVE_COUNTRIES.find((c) => c.id === savedCountry) ?? CURVE_COUNTRIES[0]
  const country = region.id
  const { data, error, old, busy, reload } = useKept(
    `curve|${country}`,
    () => window.api.yields.curve({ country }),
    HOUR
  )
  const table = data?.table ?? null
  // Curves on the chart, ids of PRESETS or dates; kept per profile
  const [saved, setPicked] = usePref<string[]>('ycDates', DEFAULT_CURVES)
  const picked = useMemo(() => (wasDefault(saved) ? DEFAULT_CURVES : saved), [saved])
  const [hidden, setHidden] = usePref<string[]>('ycHidden', [])
  const [hoverDate, setHoverDate] = useState<string | null>(null)
  const [hoverTenor, setHoverTenor] = useState<number | null>(null)
  const [showReal, setShowReal] = usePref<boolean>('ycReal', false)
  const [spread, setSpread] = usePref<string>('ycSpread', '10y2y')
  const [newDate, setNewDate] = useState('')

  const days = table?.days ?? []
  const last = days[days.length - 1] ?? null

  const rows = useMemo(() => {
    const newest = table?.days.at(-1)
    if (!table || !newest) return []
    return picked
      .flatMap((key) => {
        const preset = PRESETS.find((p) => p.id === key)
        const target = preset
          ? newest.t - preset.days * 86400
          : Date.parse(`${key}T00:00:00Z`) / 1000
        const day = Number.isFinite(target) ? dayAtOrBefore(table.days, target) : null
        return day ? [{ key, day }] : []
      })
      .sort((a, b) => a.day.t - b.day.t) // oldest first, whatever order the dates were added in
  }, [table, picked])
  // A date keeps its colour when others are added: the colour follows the order of addition
  const colorOf = (key: string): string => COLORS[Math.max(0, picked.indexOf(key)) % COLORS.length]

  const lines: CurveLine[] = rows.map((r) => ({
    id: r.key,
    label: formatDay(r.day.t * 1000),
    color: colorOf(r.key),
    values: r.day.v,
    hidden: hidden.includes(r.key),
    strong: hoverDate === r.key
  }))

  // Real (TIPS) curve of the newest day, drawn dashed-ish (same chart, another colour)
  const realLine: CurveLine | null = useMemo(() => {
    if (!showReal || !table?.real || !last) return null
    const day = dayAtOrBefore(table.real.days, last.t)
    if (!day) return null
    const byKey = new Map(table.real.tenors.map((x, i) => [x.key, day.v[i]]))
    return {
      id: 'real',
      label: t('ycRealLine'),
      color: '#8ba3b8',
      values: table.tenors.map((x) => byKey.get(x.key) ?? null)
    }
  }, [showReal, table, last])

  // one already on the chart is taken off
  const toggle = (key: string): void =>
    setPicked(
      picked.includes(key)
        ? picked.filter((x) => x !== key)
        : [...picked, key].slice(-COLORS.length)
    )

  const tenorIndex = (key: string): number =>
    table ? table.tenors.findIndex((x) => x.key === key) : -1

  // Spread history: one value a day, from the two tenors of the pair
  const spreads = CURVE_SPREADS.filter((s) => region.spreads.includes(s.id))
  const spreadDef = spreads.find((s) => s.id === spread) ?? spreads[0] ?? CURVE_SPREADS[0]
  const spreadSeries = useMemo(() => {
    if (!table) return []
    const a = tenorIndex(spreadDef.long)
    const b = tenorIndex(spreadDef.short)
    if (a < 0 || b < 0) return []
    const pts: { t: number; v: number }[] = []
    for (const d of table.days) {
      const x = d.v[a]
      const y = d.v[b]
      if (x !== null && y !== null) pts.push({ t: d.t, v: Math.round((x - y) * 100) / 100 })
    }
    return pts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, spreadDef])

  // 10-year breakeven inflation: nominal 10Y minus real 10Y, as published the same day
  const breakeven = useMemo(() => {
    if (!table?.real) return []
    const n = tenorIndex('10yr')
    const r = table.real.tenors.findIndex((x) => x.key === '10yr')
    if (n < 0 || r < 0) return []
    const real = new Map(table.real.days.map((d) => [d.t, d.v[r]]))
    const pts: { t: number; v: number }[] = []
    for (const d of table.days) {
      const nom = d.v[n]
      const re = real.get(d.t)
      if (nom !== null && re !== null && re !== undefined)
        pts.push({ t: d.t, v: Math.round((nom - re) * 100) / 100 })
    }
    return pts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table])

  // Recession tile of the curve: 10Y − 3M, or the closest spread the region publishes
  const curveSignal: CurveSignal | null = useMemo(() => {
    if (!table || !last) return null
    const def = ['10y3m', '10y2y', '10y5y']
      .map((id) => CURVE_SPREADS.find((s) => s.id === id))
      .find((s) => s && tenorIndex(s.long) >= 0 && tenorIndex(s.short) >= 0)
    if (!def) return null
    const x = last.v[tenorIndex(def.long)]
    const y = last.v[tenorIndex(def.short)]
    return { label: def.label, value: x !== null && y !== null ? x - y : null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, last])

  const current = (pts: { t: number; v: number }[]): number | null =>
    pts.length > 0 ? pts[pts.length - 1].v : null
  const pct = (v: number | null | undefined): string =>
    v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(2)}`

  return (
    <div className="panel-body macro-panel">
      <Tabs
        value={country}
        options={CURVE_COUNTRIES.map((c) => ({ value: c.id, label: c.tab, title: c.name }))}
        onChange={setCountry}
      />

      {EDITION.banksInMacro && BANK_OF_REGION[country] && (
        <CentralBankTile key={country} bank={BANK_OF_REGION[country]} />
      )}

      <SettingHeader className="macro-section" title={t('ycRates')} info={t('ycRatesTip')} />
      <div className="rp-grid">
        {region.previews.map((p) => (
          <RatePreview key={`${p.providerId}|${p.symbol}`} preview={p} onOpen={openSymbol} />
        ))}
      </div>

      {busy && !table && <span className="wl-hint small">{t('loading')}</span>}
      {error && <div className="ds-warn">{error}</div>}

      {table && (
        <>
          <SettingHeader className="macro-section" title={t('ycTabCurve')} info={t('ycCurveTip')}>
            {old !== null && (
              <span className="rr-loading">
                {t('keptOld').replace('{time}', formatNewsTime(old))}
              </span>
            )}
            <RefreshButton busy={busy} onClick={reload} />
          </SettingHeader>
          <div className="yc-toolbar">
            <span className="oc-label">{t('ycAdd')}</span>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                className={'pill' + (picked.includes(p.id) ? ' on' : '')}
                onClick={() => toggle(p.id)}
                disabled={!last}
              >
                {t(p.label)}
              </button>
            ))}
            <input
              className="st-input"
              type="date"
              value={newDate}
              max={last ? dayKey(last.t) : undefined}
              min={days.length > 0 ? dayKey(days[0].t) : undefined}
              onChange={(e) => setNewDate(e.target.value)}
            />
            <button
              className="pill"
              disabled={!newDate || picked.includes(newDate)}
              onClick={() => toggle(newDate)}
            >
              {t('ycAddDate')}
            </button>
            {table.real && (
              <label className="al-check" title={t('ycRealTip')}>
                <input
                  type="checkbox"
                  checked={showReal}
                  onChange={(e) => setShowReal(e.target.checked)}
                />{' '}
                {t('ycReal')}
              </label>
            )}
          </div>

          <YieldCurveChart
            tenors={table.tenors}
            lines={realLine ? [...lines, realLine] : lines}
            hoverTenor={hoverTenor}
            onHoverTenor={setHoverTenor}
            yLabel={t('ycPercent')}
          />

          <div className="yc-table-wrap">
            <div className="h-scroll">
              <table className="yc-table">
                <thead>
                  <tr>
                    <th />
                    <th />
                    <th>{t('ycDate')}</th>
                    {table.tenors.map((x, i) => (
                      <th
                        key={x.key}
                        className={hoverTenor === i ? 'on' : ''}
                        onMouseEnter={() => setHoverTenor(i)}
                        onMouseLeave={() => setHoverTenor(null)}
                      >
                        {x.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const off = hidden.includes(r.key)
                    return (
                      <tr
                        key={r.key}
                        className={(hoverDate === r.key ? 'on ' : '') + (off ? 'off' : '')}
                        onMouseEnter={() => setHoverDate(r.key)}
                        onMouseLeave={() => setHoverDate(null)}
                      >
                        <td className="yc-actions">
                          <button
                            className="cell-max"
                            title={off ? t('ycShow') : t('ycHide')}
                            onClick={() =>
                              setHidden(
                                off ? hidden.filter((x) => x !== r.key) : [...hidden, r.key]
                              )
                            }
                          >
                            {off ? <EyeOffIcon /> : <EyeIcon />}
                          </button>
                          <button
                            className="cell-max"
                            title={t('ycRemove')}
                            onClick={() => toggle(r.key)}
                          >
                            ×
                          </button>
                        </td>
                        <td>
                          <i className="yc-dot" style={{ background: colorOf(r.key) }} />
                        </td>
                        <td className="yc-date">{formatDay(r.day.t * 1000)}</td>
                        {r.day.v.map((v, k) => (
                          <td
                            key={k}
                            className={hoverTenor === k ? 'on' : ''}
                            onMouseEnter={() => setHoverTenor(k)}
                            onMouseLeave={() => setHoverTenor(null)}
                          >
                            {v === null ? '—' : v.toFixed(2)}
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={table.tenors.length + 3} className="wl-hint small">
                        {t('ycEmpty')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <SettingHeader
            className="macro-section"
            title={t('ycTabSpreads')}
            info={t('ycSpreadsTip')}
          />
          <div className="oc-grid">
            {spreads.map((s) => {
              const a = tenorIndex(s.long)
              const b = tenorIndex(s.short)
              const x = last && a >= 0 ? last.v[a] : null
              const y = last && b >= 0 ? last.v[b] : null
              const v = x !== null && y !== null ? x - y : null
              return (
                <button
                  type="button"
                  key={s.id}
                  className={'oc-tile' + (spreadDef.id === s.id ? ' on' : '')}
                  aria-pressed={spreadDef.id === s.id}
                  onClick={() => setSpread(s.id)}
                  title={s.about}
                >
                  <span className="oc-label">{s.label}</span>
                  <b className={v === null ? '' : v >= 0 ? 'up' : 'down'}>{pct(v)}</b>
                </button>
              )
            })}
          </div>
          <div className="oc-section">{spreadDef.label}</div>
          <div className="wl-hint small">{spreadDef.about}</div>
          {spreadSeries.length > 1 ? (
            <Sparkline
              series={[timeSeries(spreadSeries)]}
              height={120}
              zones={{ high: 0 }}
              yFormat={(v) => `${v.toFixed(2)}`}
            />
          ) : (
            <div className="wl-hint small">{t('ycNoSpread')}</div>
          )}
          <div className="yc-now">
            {t('ycNowValue')}: <b>{pct(current(spreadSeries))}</b>
            {last && <span className="wl-hint small"> · {formatDay(last.t * 1000)}</span>}
          </div>
          {breakeven.length > 1 && (
            <>
              <div className="oc-section">{t('ycBreakeven')}</div>
              <div className="wl-hint small">{t('ycBreakevenAbout')}</div>
              <Sparkline
                series={[timeSeries(breakeven, '#f0b90b')]}
                height={120}
                yFormat={(v) => `${v.toFixed(2)}`}
              />
              <div className="yc-now">
                {t('ycNowValue')}: <b>{pct(current(breakeven))}</b>
              </div>
            </>
          )}
          {(table.extras ?? []).length > 0 && (
            <SettingHeader
              className="macro-section"
              title={t('ycOtherSpreads')}
              info={t('ycSpreadsTip')}
            />
          )}
          {(table.extras ?? []).map((x) => (
            <div key={x.id}>
              <div className="oc-section">{x.label}</div>
              <div className="wl-hint small">{x.about}</div>
              <Sparkline
                series={[timeSeries(x.points, '#6b8cff')]}
                height={100}
                yFormat={(v) => `${v.toFixed(2)}`}
              />
              <div className="yc-now">
                {t('ycNowValue')}: <b>{pct(current(x.points))}</b>
                {x.points.length > 0 && (
                  <span className="wl-hint small">
                    {' '}
                    · {formatDay(x.points[x.points.length - 1].t * 1000)}
                  </span>
                )}
              </div>
            </div>
          ))}
          <div className="wl-hint small">{table.source}</div>
        </>
      )}

      <RecessionRisk country={country} curve={curveSignal} />
    </div>
  )
}

export default MacroPanel
