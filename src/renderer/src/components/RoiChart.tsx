import { median } from '../../../shared/stats'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  LineSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp
} from 'lightweight-charts'
import { t, type TextKey } from '../i18n'
import InfoDot from './InfoDot'
import { usePref } from '../lib/usePref'
import { useSeries } from '../lib/onchainSeries'
import { compactAxis } from '../lib/format'
import { dateLocale } from '../lib/localeSettings'
import { BandPrimitive } from '../lib/BandPrimitive'
import { applySoon, createMiniChart, themed, themeMiniChart } from '../lib/miniChart'
import { useTheme } from '../lib/useTheme'
import CenterBar from './CenterBar'
import Segmented from './Segmented'
import {
  YEAR_KINDS,
  cycleCurves,
  cyclePhase,
  pctOf,
  roiStats,
  toPct,
  volLevels,
  yearCurves,
  yearVols,
  type RoiCurve,
  type RoiMetric,
  type RoiMode,
  type RoiStat
} from '../lib/btcRoi'
import { asRecord } from '../../../shared/values'

const PRICE_IDS = ['btc-price']
const MODES: { id: RoiMode; label: TextKey; info: TextKey }[] = [
  { id: 'ytd', label: 'cyRoiYtd', info: 'cyRoiYtdInfo' },
  { id: 'years', label: 'cyRoiYears', info: 'cyRoiYearsInfo' },
  { id: 'top', label: 'cyRoiTop', info: 'cyRoiTopInfo' },
  { id: 'bottom', label: 'cyRoiBottom', info: 'cyRoiBottomInfo' },
  { id: 'halving', label: 'cyRoiHalving', info: 'cyRoiHalvingInfo' }
]
const METRICS: { id: RoiMetric; label: TextKey; tip: TextKey }[] = [
  { id: 'roi', label: 'cyMetricRoi', tip: 'cyMetricRoiTip' },
  { id: 'vol', label: 'cyMetricVol', tip: 'cyMetricVolTip' }
]
const infoOf = (m: (typeof MODES)[number], metric: RoiMetric): TextKey =>
  metric === 'vol' && m.id === 'years' ? 'cyVolYearsInfo' : m.info

// A colour per year, always the same one; none close to the current year (orange), the average (blue)
const PALETTE = [
  '#e6194b',
  '#3cb44b',
  '#b39ddb',
  '#00acc1',
  '#d81bd1',
  '#8bc34a',
  '#f48fb1',
  '#009688',
  '#a1887f',
  '#fdd835',
  '#8e24aa',
  '#4dd0e1',
  '#c2185b',
  '#7e8f2a',
  '#ff8a80'
]
const CURRENT = '#f7931a'
const CUSTOM = '#2f7dff'
const colorOf = (c: RoiCurve): string =>
  c.current
    ? CURRENT
    : PALETTE[(((c.year - 2011) % PALETTE.length) + PALETTE.length) % PALETTE.length]

// Lists absent = the defaults, which follow the current year.
// `average` and `bands` were one choice, `custom`: a profile that has only that one gets it for both.
interface RoiPrefs {
  mode: RoiMode
  metric: RoiMetric
  linear: boolean // axis of the returns
  volLog: boolean // axis of the volatility
  average: boolean
  bands: boolean
  shown: Partial<Record<RoiMode, number[]>>
  picked: Partial<Record<RoiMode, number[]>>
}
const DEFAULTS: RoiPrefs = {
  mode: 'ytd',
  metric: 'roi',
  linear: false,
  volLog: false,
  average: true,
  bands: true,
  shown: {},
  picked: {}
}
const cleanLists = (v: unknown): Partial<Record<RoiMode, number[]>> =>
  Object.fromEntries(
    MODES.flatMap(({ id }) => {
      const list = asRecord(v)[id]
      return Array.isArray(list) ? [[id, list.filter((y) => Number.isInteger(y))]] : []
    })
  )
const cleanPrefs = (raw: unknown): RoiPrefs => {
  const p = asRecord(raw)
  return {
    mode: MODES.find((m) => m.id === p.mode)?.id ?? DEFAULTS.mode,
    metric: p.metric === 'vol' ? 'vol' : 'roi',
    linear: p.linear === true,
    volLog: p.volLog === true,
    average: (p.average ?? p.custom) !== false,
    bands: (p.bands ?? p.custom) !== false,
    shown: cleanLists(p.shown),
    picked: cleanLists(p.picked)
  }
}

const DAY = 86400
// LWC needs dates: a year is drawn over 2001 (no 29 February), a cycle from 1 January 1970
const YEAR_ORIGIN = Date.UTC(2000, 11, 31) / 1000
const timeAt = (mode: RoiMode, d: number): UTCTimestamp =>
  ((mode === 'ytd' ? YEAR_ORIGIN : 0) + d * DAY) as UTCTimestamp
const dateLabel = (time: number, opts: Intl.DateTimeFormatOptions): string =>
  new Date(time * 1000).toLocaleDateString(dateLocale(), { ...opts, timeZone: 'UTC' })
const pctText = (v: number): string =>
  `${v >= 0 ? '+' : ''}${Math.abs(v) >= 1000 ? compactAxis(v) : v.toFixed(Math.abs(v) < 10 ? 1 : 0)}%`
const textOf = (metric: RoiMetric, v: number): string =>
  metric === 'vol' ? `${v.toFixed(v > 0 && v < 10 ? 1 : 0)}%` : pctText(v)

const toggled = (list: number[], y: number): number[] =>
  list.includes(y) ? list.filter((x) => x !== y) : [...list, y]

// Return of each calendar year as bars, their length in log so that 2013 leaves the others readable
function YearBars({ curves }: { curves: RoiCurve[] }): React.JSX.Element {
  const rows = curves.map((c) => ({
    year: c.year,
    current: c.current,
    l: c.points.at(-1)?.l ?? 0,
    low: Math.min(...c.points.slice(1).map((p) => p.l))
  }))
  const max = Math.max(0.01, ...rows.map((r) => Math.abs(r.l)))
  const done = rows.filter((r) => !r.current)
  const up = done.filter((r) => r.l > 0).length
  return (
    <div className="cy-years">
      <div className="cy-year cy-year-head">
        <span />
        <span />
        <span>{t('cyYearReturn')}</span>
        <span title={t('cyYearLowTip')}>{t('cyYearLow')}</span>
      </div>
      {rows.toReversed().map((r) => (
        <div key={r.year} className={'cy-year' + (r.current ? ' current' : '')}>
          <span>{r.year}</span>
          <CenterBar value={r.l} span={max} className="cy-year-bar" />
          <b className={r.l >= 0 ? 'up' : 'down'}>{pctText(toPct(r.l))}</b>
          <span>{pctText(toPct(r.low))}</span>
        </div>
      ))}
      <div className="oc-label">
        {t('cyYearsUp').replace('{up}', String(up)).replace('{n}', String(done.length))}
      </div>
    </div>
  )
}

// Realised volatility of each calendar year as bars from zero
function VolBars({ rows }: { rows: ReturnType<typeof yearVols> }): React.JSX.Element {
  const max = Math.max(1, ...rows.map((r) => r.vol))
  const done = rows.filter((r) => !r.current).map((r) => r.vol)
  const middle = median(done)
  return (
    <div className="cy-years vol">
      <div className="cy-year cy-year-head">
        <span />
        <span />
        <span>{t('cyYearVol')}</span>
      </div>
      {rows.toReversed().map((r) => (
        <div key={r.year} className={'cy-year' + (r.current ? ' current' : '')}>
          <span>{r.year}</span>
          <span className="cy-year-bar">
            <i style={{ left: 0, width: `${(r.vol / max) * 100}%` }} />
          </span>
          <b>{textOf('vol', r.vol)}</b>
        </div>
      ))}
      {done.length > 0 && (
        <div className="oc-label">
          {t('cyYearsVol')
            .replace('{n}', String(done.length))
            .replace('{v}', textOf('vol', middle))}
        </div>
      )}
    </div>
  )
}

// Returns of bitcoin, or its volatility, laid on top of each other: by calendar year, or by cycle from its top, bottom
// or halving. Chips show or hide each curve, and the average and the ±1σ bands of a set the user picks.
function RoiChart(): React.JSX.Element {
  const price = useSeries(PRICE_IDS)['btc-price']?.data?.points
  const [raw, setRaw] = usePref<unknown>('ocRoi', DEFAULTS)
  const prefs = useMemo(() => cleanPrefs(raw), [raw])
  const set = (patch: Partial<RoiPrefs>): void => setRaw({ ...prefs, ...patch })
  const { mode, metric } = prefs
  const linear = metric === 'vol' ? !prefs.volLog : prefs.linear

  const levelOf = useMemo(
    () => (price && metric === 'vol' ? volLevels(price) : undefined),
    [price, metric]
  )
  const curves = useMemo(
    () =>
      !price
        ? []
        : mode === 'ytd' || mode === 'years'
          ? yearCurves(price, levelOf)
          : cycleCurves(price, mode, levelOf),
    [price, mode, levelOf]
  )
  const volRows = useMemo(
    () => (price && metric === 'vol' && mode === 'years' ? yearVols(price) : []),
    [price, metric, mode]
  )
  const current = curves.at(-1)
  const defaults = useMemo(() => {
    const years = curves.map((c) => c.year)
    const now = years.at(-1) ?? 0
    return mode === 'ytd'
      ? {
          shown: [now],
          picked: years.filter((y) => cyclePhase(y) === cyclePhase(new Date().getUTCFullYear()))
        }
      : { shown: years, picked: years.slice(-3) } // the latest cycles: the first ones moved far more
  }, [curves, mode])
  const shown = prefs.shown[mode] ?? defaults.shown
  const picked = prefs.picked[mode] ?? defaults.picked
  const pickedKey = picked.toSorted().join()
  const stats = useMemo(
    () =>
      roiStats(
        curves.filter((c) => pickedKey.split(',').includes(String(c.year))),
        metric
      ),
    [curves, pickedKey, metric]
  )

  const boxRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<Map<string, ISeriesApi<'Line'>>>(new Map())
  const viewRef = useRef({ mode, metric, linear })
  const [hover, setHover] = useState<Record<string, number> | null>(null)

  // One chart, whatever the mode; removed before its box leaves the page (see DetailChart)
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const day = (time: number): string => `${Math.round(time / DAY)}d`
    const chart = createMiniChart(el, {
      timeScale: {
        tickMarkFormatter: (time: number) =>
          viewRef.current.mode === 'ytd' ? dateLabel(time, { month: 'short' }) : day(time)
      },
      localization: {
        timeFormatter: (time: number) =>
          viewRef.current.mode === 'ytd'
            ? dateLabel(time, { day: 'numeric', month: 'short' })
            : day(time)
      }
    })
    chartRef.current = chart
    const map = seriesRef.current
    chart.subscribeCrosshairMove((p) => {
      if (!p.time) return setHover(null)
      const vals = [...map].flatMap(([k, s]) => {
        const v = (p.seriesData.get(s) as { value?: number } | undefined)?.value
        return v === undefined
          ? []
          : [[k, viewRef.current.linear ? v : pctOf(viewRef.current.metric, v)] as const]
      })
      setHover(Object.fromEntries(vals))
    })
    return () => {
      chart.remove()
      chartRef.current = null
      map.clear()
    }
  }, [])

  const theme = useTheme()
  useLayoutEffect(() => {
    if (chartRef.current) themeMiniChart(chartRef.current)
  }, [theme])

  // The curves asked for, drawn again from scratch: twenty short lines at most
  const shownKey = shown.toSorted().join()
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || mode === 'years') return
    viewRef.current = { mode, metric, linear }
    const map = seriesRef.current
    const y = (l: number): number => (linear ? pctOf(metric, l) : l)
    const add = (
      points: { d: number; l: number }[],
      opts: { color: string; width?: 1 | 2 | 3; style?: LineStyle; quiet?: boolean }
    ): ISeriesApi<'Line'> => {
      const s = chart.addSeries(LineSeries, {
        color: opts.quiet ? opts.color : themed(opts.color),
        lineWidth: opts.width ?? 1,
        lineStyle: opts.style ?? LineStyle.Solid,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: !opts.quiet,
        priceFormat: {
          type: 'custom',
          formatter: (v: number) => textOf(metric, linear ? v : pctOf(metric, v)),
          minMove: 1e-6
        }
      })
      s.setData(points.map((p) => ({ time: timeAt(mode, p.d), value: y(p.l) })))
      return s
    }
    const made: ISeriesApi<'Line'>[] = []
    if (prefs.bands && stats.length > 0) {
      const edge = { color: CUSTOM + '66', style: LineStyle.Dotted, quiet: true }
      const [low, high] = [-1, 1].map((side) =>
        add(
          stats.map((s) => ({ d: s.d, l: s.mean + side * s.sd })),
          edge
        )
      )
      low.attachPrimitive(
        new BandPrimitive(
          stats.map((s) => ({
            time: timeAt(mode, s.d),
            low: y(s.mean - s.sd),
            high: y(s.mean + s.sd)
          })),
          CUSTOM + '1f'
        )
      )
      map.set('low', low)
      map.set('high', high)
      made.push(low, high)
    }
    if (prefs.average && stats.length > 0) {
      const mean = add(
        stats.map((s) => ({ d: s.d, l: s.mean })),
        { color: CUSTOM, width: 2, style: LineStyle.Dashed }
      )
      map.set('average', mean)
      made.push(mean)
    }
    const years = shownKey.split(',')
    for (const c of curves) {
      if (!years.includes(String(c.year))) continue
      const s = add(c.points, { color: colorOf(c), width: c.current ? 3 : 1 })
      map.set(String(c.year), s)
      made.push(s)
    }
    // the start of every return; a volatility has no such line
    if (metric === 'roi')
      made[0]?.createPriceLine({
        price: 0,
        color: '#8a8f9c99',
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: false
      })
    return () => {
      map.clear()
      if (chartRef.current === chart) made.forEach((s) => chart.removeSeries(s)) // else already removed with it
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `theme`: the colours are read from the page
  }, [curves, mode, metric, linear, shownKey, prefs.average, prefs.bands, stats, theme])

  // A new mode or new data: the whole width. Later choices keep the zoom.
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || mode === 'years') return
    return applySoon(() => {
      if (chartRef.current === chart) chart.timeScale().fitContent()
    })
  }, [mode, curves])

  const lastPoint = current?.points.at(-1)
  const valueOf = (key: string, last: number | undefined): string => {
    const v = hover ? hover[key] : last === undefined ? undefined : pctOf(metric, last)
    return v === undefined ? '' : textOf(metric, v)
  }
  const stat: RoiStat | undefined = stats.find((s) => s.d === lastPoint?.d) ?? stats.at(-1)
  const bandText = [
    valueOf('low', stat && stat.mean - stat.sd),
    valueOf('high', stat && stat.mean + stat.sd)
  ]
    .filter(Boolean)
    .join(' / ')
  const chip = (
    key: string,
    label: string,
    color: string,
    on: boolean,
    value: string,
    tip: string,
    onClick: () => void
  ): React.JSX.Element => (
    <button
      key={key}
      type="button"
      className={'oc-chip' + (on ? ' on' : '')}
      style={{ ['--chip' as string]: themed(color) }}
      title={tip}
      onClick={onClick}
    >
      <i />
      {label}
      {on && <span className="oc-chip-v">{value}</span>}
    </button>
  )
  const allYears = curves.map((c) => c.year)
  const setShown = (list: number[]): void => set({ shown: { ...prefs.shown, [mode]: list } })
  // undefined: back to the default set, which moves on with the years. With neither the average nor the bands on,
  // picking a set would show nothing: the average comes back.
  const setPicked = (list: number[] | undefined): void =>
    set({
      average: prefs.average || !prefs.bands,
      picked: { ...prefs.picked, [mode]: list }
    })
  const phaseNow = cyclePhase(new Date().getUTCFullYear())
  const info = MODES.find((m) => m.id === mode)

  return (
    <div className="oc-detail">
      <div className="oc-detail-head">
        <b>{t(metric === 'vol' ? 'cyVolTitle' : 'cyRoiTitle')}</b>
        <InfoDot
          text={[
            ...(metric === 'vol' && mode !== 'years' ? [t('cyVolInfoRead')] : []),
            ...(info ? [t(infoOf(info, metric))] : []),
            ...(mode === 'years' ? [] : [t(metric === 'vol' ? 'cyVolStatsInfo' : 'cyRoiStatsInfo')])
          ]}
          align="right"
        />
        {!price && <span className="oc-label">{t('loading')}</span>}
        <Segmented
          className="cy-metric"
          value={metric}
          options={METRICS.map((m) => ({ value: m.id, label: t(m.label), title: t(m.tip) }))}
          onChange={(id) => set({ metric: id })}
        />
      </div>
      <div className="cy-row">
        <Segmented
          value={mode}
          options={MODES.map((m) => ({
            value: m.id,
            label: t(m.label),
            title: t(infoOf(m, metric))
          }))}
          onChange={(id) => set({ mode: id })}
        />
        {mode !== 'years' && (
          <button
            className={'pill' + (linear ? '' : ' on')}
            title={t(metric === 'vol' ? 'cyLogVolTip' : 'cyLogTip')}
            onClick={() => set(metric === 'vol' ? { volLog: linear } : { linear: !linear })}
          >
            {t('cyLog')}
          </button>
        )}
      </div>
      {mode === 'years' &&
        (metric === 'vol' ? <VolBars rows={volRows} /> : <YearBars curves={curves} />)}
      {mode !== 'years' && (
        <div className="oc-chips">
          {chip(
            'average',
            t('cyAverage'),
            CUSTOM,
            prefs.average,
            valueOf('average', stat?.mean),
            t('cyAverageTip'),
            () => set({ average: !prefs.average })
          )}
          {chip('bands', t('cyBands'), CUSTOM, prefs.bands, bandText, t('cyBandsTip'), () =>
            set({ bands: !prefs.bands })
          )}
          {curves
            .toReversed()
            .map((c) =>
              chip(
                String(c.year),
                String(c.year),
                colorOf(c),
                shown.includes(c.year),
                valueOf(String(c.year), c.points.at(-1)?.l),
                t('cyCurveTip').replace(
                  '{date}',
                  dateLabel(c.start, { day: 'numeric', month: 'short', year: 'numeric' })
                ),
                () => setShown(toggled(shown, c.year))
              )
            )}
          <button className="pill" onClick={() => setShown(allYears)}>
            {t('cyAll')}
          </button>
          <button className="pill" onClick={() => setShown(allYears.slice(-1))}>
            {t('cyOnlyCurrent')}
          </button>
        </div>
      )}
      <div
        className="oc-detail-chart cy-tall"
        ref={boxRef}
        style={mode === 'years' ? { display: 'none' } : undefined}
      />
      {mode !== 'years' && (
        <>
          <div className="cy-row" title={t('cyAverageTip')}>
            <span className="oc-label">{t('cyCustomSet')}</span>
            {allYears.toReversed().map((y) => (
              <button
                key={y}
                className={'pill cy-pick' + (picked.includes(y) ? ' on' : '')}
                onClick={() => setPicked(toggled(picked, y))}
              >
                {y}
              </button>
            ))}
          </div>
          {mode === 'ytd' && (
            <div className="cy-row">
              <span className="oc-label">{t('cyPresets')}</span>
              {YEAR_KINDS.map(({ id, phase, title }) => {
                const list = allYears.filter((y) => cyclePhase(y) === phase)
                return (
                  <button
                    key={id}
                    className={
                      'pill cy-pick' +
                      (list.length > 0 && list.toSorted().join() === pickedKey ? ' on' : '')
                    }
                    title={list.join(', ')}
                    onClick={() => setPicked(phase === phaseNow ? undefined : list)}
                  >
                    {t(title)}
                    {phase === phaseNow && ` (${t('ocCurrent')})`}
                  </button>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default RoiChart
