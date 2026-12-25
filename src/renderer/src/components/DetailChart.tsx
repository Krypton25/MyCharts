import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  createSeriesMarkers,
  AreaSeries,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type SeriesMarker,
  type SeriesType,
  type Time,
  type UTCTimestamp
} from 'lightweight-charts'
import { t } from '../i18n'
import InfoDot from './InfoDot'
import { usePref } from '../lib/usePref'
import { useSeries } from '../lib/onchainSeries'
import { DRAG_SYMBOL } from '../lib/dragSymbol'
import { compactAxis, num } from '../lib/format'
import { applySoon, createMiniChart, themed, themeMiniChart } from '../lib/miniChart'
import { useTheme } from '../lib/useTheme'
import { HALVINGS, onchainMetric } from '../../../shared/onchain'
import CycleChart from './CycleChart'

// One line (or histogram) of a detailed chart. Lines sharing a `group` share one chip (the bands of a model).
export interface DetailLine {
  id: string
  color: string
  pane?: 0 | 1 // 1 = the lower pane
  scale?: 'right' | 'left' | 'own' // own = its own scale (no axis: LWC draws two at most), value label on the right
  type?: 'line' | 'histogram' | 'area'
  on?: boolean // shown by default (true when absent)
  dashed?: boolean
  width?: 1 | 2 | 3
  group?: string // chip label of the group
  phases?: DetailPhases // colour of each point
  context?: boolean // background line (price): left out when fitting "All time" to the data
}

// Colours a line by the values of another series (0, 1, 2…), written as a legend under the chart
export interface DetailPhases {
  id: string
  phases: { label: string; color: string }[]
}

export interface DetailZone {
  v: number
  color: string
}

export type DetailRange = '30d' | '1y' | 'all' | 'cycles'

interface DetailChartProps {
  chartId: string // remembers the chips
  title: string
  info?: string | string[]
  lines: DetailLine[]
  range: DetailRange
  log?: boolean // log scale on the right axis of the main pane
  leftLog?: boolean
  piMarkers?: boolean // marks the Pi cycle crosses
  paneZones?: number[] // dashed levels of the lower pane
  zones?: DetailZone[] // dashed levels of the main pane, on its first right-axis line
  openInTab: (providerId: string, symbol: string, chartType?: 'line') => void
}

const ZONE_LINE = '#8a8f9c99' // seen on every theme
const fmtValue = (id: string, v: number): string => {
  const def = onchainMetric(id)
  const a = Math.abs(v)
  const s = a >= 1e9 ? compactAxis(v) : num(v, def?.decimals ?? 2)
  return def?.unit === ' $' ? `$${s}`.replace('$-', '-$') : s + (def?.unit ?? '')
}

// A detailed chart of the ₿ panel: bitcoin price and models or on-chain series on one or two panes, a chip per
// series to show or hide it (remembered), values under the crosshair, a double-click on a chip opens the series as
// a chart (or drag the chip onto a chart). The range buttons of the panel set the visible part.
function DetailChart({
  chartId,
  title,
  info,
  lines,
  range,
  log,
  leftLog,
  piMarkers,
  paneZones,
  zones,
  openInTab
}: DetailChartProps): React.JSX.Element {
  const ids = useMemo(
    () => [...new Set(lines.flatMap((l) => (l.phases ? [l.id, l.phases.id] : [l.id])))],
    [lines]
  )
  const phases = lines.find((l) => l.phases)?.phases
  const phaseAtRef = useRef<Map<number, number>>(new Map())
  const all = useSeries(ids)
  const [shown, setShown] = usePref<Record<string, boolean>>(`ocDetail.${chartId}`, {})
  const boxRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<Map<string, ISeriesApi<SeriesType>>>(new Map())
  const dataKeyRef = useRef<Map<string, number>>(new Map())
  const piRef = useRef<ReturnType<typeof createSeriesMarkers<Time>> | null>(null)
  const [hover, setHover] = useState<Record<string, number> | null>(null)
  const hasPane1 = lines.some((l) => l.pane === 1)
  const hasLeft = lines.some((l) => l.scale === 'left')
  // LWC 5.3 log scales show almost no labels over many decades (price since 2010): log lines are drawn
  // as log10 on a normal scale, the axis and the values show 10^v
  const logOf = (l: DetailLine): boolean =>
    l.scale === 'left' ? !!leftLog : !!log && (l.pane ?? 0) === 0
  const logIds = new Set(lines.filter(logOf).map((l) => l.id))
  const chipKey = (l: DetailLine): string => l.group ?? l.id
  const isOn = (l: DetailLine): boolean => shown[chipKey(l)] ?? l.on !== false

  // The chart and its series, made once. A layout effect: the chart is removed before React takes its box out of the
  // page (removed after, a resize seen in between would draw on a disposed chart)
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const chart = createMiniChart(el, {
      leftPriceScale: { visible: hasLeft, borderVisible: false }
    })
    chartRef.current = chart
    const map = seriesRef.current
    const dataKeys = dataKeyRef.current
    for (const l of lines) {
      const common = {
        priceScaleId: l.scale === 'own' ? `own-${l.id}` : (l.scale ?? 'right'),
        lastValueVisible: l.scale === 'own',
        priceLineVisible: false,
        priceFormat: {
          type: 'custom' as const,
          formatter: logOf(l) ? (v: number) => compactAxis(10 ** v) : compactAxis,
          minMove: 1e-6
        }
      }
      const s =
        l.type === 'histogram'
          ? chart.addSeries(HistogramSeries, common, l.pane ?? 0)
          : l.type === 'area'
            ? chart.addSeries(
                AreaSeries,
                {
                  ...common,
                  lineWidth: 1
                },
                l.pane ?? 0
              )
            : chart.addSeries(
                LineSeries,
                {
                  ...common,
                  lineWidth: l.width ?? 1,
                  lineStyle: l.dashed ? LineStyle.Dashed : LineStyle.Solid
                },
                l.pane ?? 0
              )
      map.set(l.id, s)
    }
    const main = zones && lines.find((l) => (l.pane ?? 0) === 0 && (l.scale ?? 'right') === 'right')
    for (const z of main ? zones : [])
      map.get(main?.id ?? '')?.createPriceLine({
        price: main && logOf(main) ? Math.log10(z.v) : z.v,
        color: z.color + 'aa',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false
      })
    if (hasPane1) {
      const panes = chart.panes()
      panes[0]?.setStretchFactor(3)
      panes[1]?.setStretchFactor(1)
      if (paneZones) {
        const first = lines.find((l) => l.pane === 1)
        const s = first ? map.get(first.id) : undefined
        for (const z of paneZones)
          s?.createPriceLine({
            price: z,
            color: ZONE_LINE,
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: false
          })
      }
    }
    chart.subscribeCrosshairMove((p) => {
      if (!p.time) {
        setHover(null)
        return
      }
      const vals: Record<string, number> = {}
      for (const [id, s] of map) {
        const d = p.seriesData.get(s) as { value?: number } | undefined
        if (d?.value !== undefined) vals[id] = logIds.has(id) ? 10 ** d.value : d.value
      }
      const phase = phaseAtRef.current.get(p.time as number)
      if (phases && phase !== undefined) vals[phases.id] = phase
      setHover(vals)
    })
    return () => {
      chart.remove()
      chartRef.current = null
      piRef.current = null
      map.clear()
      dataKeys.clear()
    }
    // the lines of a chart never change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const theme = useTheme()
  // the colour of each line on this theme
  const colors = useMemo(
    () => new Map(lines.map((l) => [l.id, themed(l.color)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read from the page, which the theme changes
    [lines, theme]
  )
  useLayoutEffect(() => {
    if (chartRef.current) themeMiniChart(chartRef.current)
    for (const [id, color] of colors) {
      const area = { lineColor: color, topColor: color + '55', bottomColor: color + '05' }
      const isArea = lines.find((l) => l.id === id)?.type === 'area'
      seriesRef.current.get(id)?.applyOptions(isArea ? area : { color })
    }
  }, [colors, lines])

  // Data, when a series arrives or changes
  useEffect(() => {
    const phaseData = phases && all[phases.id]?.data
    phaseAtRef.current = new Map(phaseData?.points.map((p) => [p.t, p.v]))
    for (const l of lines) {
      const s = seriesRef.current.get(l.id)
      const data = all[l.id]?.data
      if (!s || !data) continue
      const key =
        data.fetchedAt * 1e6 + data.points.length + (l.phases ? (phaseData?.points.length ?? 0) : 0)
      if (dataKeyRef.current.get(l.id) === key) continue
      dataKeyRef.current.set(l.id, key)
      const lg = logOf(l)
      const pts = lg
        ? data.points.filter((p) => p.v > 0).map((p) => ({ t: p.t, v: Math.log10(p.v) }))
        : data.points
      if (l.type === 'histogram') {
        s.setData(
          pts.map((p) => ({
            time: p.t as UTCTimestamp,
            value: p.v,
            color: p.v >= 0 ? '#26a69a' : '#ef5350'
          }))
        )
      } else
        s.setData(
          pts.map((p) => {
            const color = l.phases?.phases[phaseAtRef.current.get(p.t) ?? -1]?.color
            return { time: p.t as UTCTimestamp, value: p.v, ...(color && { color }) }
          })
        )
    }
    // Pi cycle: the fast line crossing above the slow one
    if (piMarkers) {
      const fast = all['pi-111']?.data?.points ?? []
      const slow = new Map((all['pi-350x2']?.data?.points ?? []).map((p) => [p.t, p.v]))
      const marks: SeriesMarker<Time>[] = []
      let above: boolean | null = null
      for (const p of fast) {
        const s = slow.get(p.t)
        if (s === undefined) continue
        const now = p.v > s
        if (above === false && now)
          marks.push({
            time: p.t as UTCTimestamp,
            position: 'aboveBar',
            color: '#f23645',
            shape: 'arrowDown',
            text: 'Pi'
          })
        above = now
      }
      const base = seriesRef.current.get('pi-111')
      if (base && marks.length > 0) {
        if (piRef.current) piRef.current.setMarkers(marks)
        else piRef.current = createSeriesMarkers(base, marks)
      }
    }
    // logOf only reads log and leftLog
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, lines, log, leftLog, piMarkers, phases])

  // Halving lines in the cycles view
  useEffect(() => {
    const base = seriesRef.current.get(lines[0]?.id ?? '')
    const pts = all[lines[0]?.id ?? '']?.data?.points ?? []
    if (!base || range !== 'cycles' || piMarkers || pts.length === 0) return
    // Only the halvings inside the data: a marker before the first point would sit on it
    const from = pts[0].t
    const to = pts[pts.length - 1].t
    const api = createSeriesMarkers(
      base,
      HALVINGS.filter((h) => h >= from && h <= to).map((h) => ({
        time: h as UTCTimestamp,
        position: 'belowBar' as const,
        color: '#f0b90b',
        shape: 'arrowUp' as const,
        text: 'Halving'
      }))
    )
    // on unmount the chart is removed first (its effect comes first): detaching then would draw on a disposed chart
    return () => {
      if (chartRef.current) api.detach()
    }
  }, [range, lines, piMarkers, all])

  // Chips: what is shown
  useEffect(() => {
    for (const l of lines) seriesRef.current.get(l.id)?.applyOptions({ visible: isOn(l) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, lines])

  // Visible range
  const lastT = Math.max(0, ...ids.map((id) => all[id]?.data?.points.at(-1)?.t ?? 0))
  // "All time" spans the data of the lines shown, the background price aside (4-year cohort data fills the width)
  const fitLines = lines.filter((l) => isOn(l) && !l.context)
  const firstT = Math.min(
    ...(fitLines.length > 0 ? fitLines : lines).map(
      (l) => all[l.id]?.data?.points[0]?.t ?? Infinity
    )
  )
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || lastT === 0 || range === 'cycles') return
    // twice: back from the cycles view the chart was hidden, it would stay small on the right
    return applySoon(() => {
      if (chartRef.current !== chart) return
      if (range === '30d' || range === '1y') {
        const from = lastT - (range === '30d' ? 30 : 365) * 86400
        try {
          chart
            .timeScale()
            .setVisibleRange({ from: from as UTCTimestamp, to: lastT as UTCTimestamp })
        } catch {
          chart.timeScale().fitContent()
        }
      } else if (Number.isFinite(firstT) && firstT < lastT)
        chart
          .timeScale()
          .setVisibleRange({ from: firstT as UTCTimestamp, to: lastT as UTCTimestamp })
      else chart.timeScale().fitContent()
    })
  }, [range, lastT, firstT])

  // Cycles view: the four-year cycles of one series on top of each other; a chip picks which series
  const cycles = range === 'cycles'
  const [cycleRaw, setCycleId] = useState<string | null>(null)
  const [cycleHover, setCycleHover] = useState<number | null>(null)
  const cycleable = lines.filter((l) => !l.group && (l.pane ?? 0) === 0)
  const cycleLine =
    cycleable.find((l) => l.id === cycleRaw) ??
    cycleable.find((l) => isOn(l) && !l.context) ??
    cycleable[0]
  const cyclePts = useMemo(() => all[cycleLine?.id ?? '']?.data?.points ?? [], [all, cycleLine?.id])
  const chips = lines.filter((l, i) => lines.findIndex((x) => chipKey(x) === chipKey(l)) === i)
  const waiting = ids.filter((id) => !all[id]?.data)
  const quota = ids.some((id) => all[id]?.status === 'quota')
  const failed = waiting.length > 0 && waiting.every((id) => all[id]?.status === 'error')
  const short = [
    ...new Set(lines.map((l) => onchainMetric(l.id)?.history).filter((h) => h && h !== 'full'))
  ]
  return (
    <div className="oc-detail">
      <div className="oc-detail-head">
        <b title={[info ?? []].flat().join('\n\n')}>{title}</b>
        {info && <InfoDot text={info} align="right" />}
        {short.length > 0 && (
          <span className="oc-label">
            {short
              .map((h) => t(h === '4y' ? 'ocHist4y' : h === '30d' ? 'ocHist30d' : 'ocHistLocal'))
              .join(' · ')}
          </span>
        )}
        {waiting.length > 0 && (
          <span className="oc-label">
            {failed ? all[waiting[0]].error : t(quota ? 'ocQuotaWait' : 'loading')}
          </span>
        )}
      </div>
      <div className="oc-chips">
        {chips.map((l) => {
          const k = chipKey(l)
          const picked = cycles && cycleLine?.id === l.id
          const on = cycles ? picked : isOn(l)
          const disabled = cycles && (l.group !== undefined || (l.pane ?? 0) !== 0)
          const v = cycles
            ? picked && cycleHover !== null
              ? cycleHover
              : undefined
            : (hover?.[l.id] ?? all[l.id]?.data?.points.at(-1)?.v)
          return (
            <button
              key={k}
              type="button"
              className={'oc-chip' + (on ? ' on' : '')}
              style={{ ['--chip' as string]: colors.get(l.id) }}
              title={`${onchainMetric(l.id)?.about ?? ''}\n${t(cycles ? 'ocChipCycleTip' : 'ocChipTip')}`}
              disabled={disabled}
              onClick={() => (cycles ? setCycleId(l.id) : setShown({ ...shown, [k]: !on }))}
              onDoubleClick={() => openInTab('onchain', l.id, 'line')}
              draggable={!l.group}
              onDragStart={(e) => {
                e.dataTransfer.setData(
                  DRAG_SYMBOL,
                  JSON.stringify({ providerId: 'onchain', symbol: l.id, chartType: 'line' })
                )
                e.dataTransfer.effectAllowed = 'copy'
              }}
            >
              <i />
              {l.group ?? onchainMetric(l.id)?.label ?? l.id}
              {!l.group && v !== undefined && on && (
                <span className="oc-chip-v">
                  {cycles && cycleLine && logOf(cycleLine)
                    ? `×${compactAxis(v)}`
                    : fmtValue(l.id, v)}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div
        className={'oc-detail-chart' + (hasPane1 ? ' two' : '')}
        ref={boxRef}
        style={cycles ? { display: 'none' } : undefined}
      />
      {phases && !cycles && (
        <div className="oc-legend">
          {phases.phases.map((p, i) => (
            <span
              key={p.label}
              className={
                'oc-legend-item' +
                ((hover?.[phases.id] ?? all[phases.id]?.data?.points.at(-1)?.v) === i
                  ? ' current'
                  : '')
              }
            >
              <i style={{ background: p.color }} />
              {p.label}
            </span>
          ))}
        </div>
      )}
      {cycles && (
        <CycleChart
          points={cyclePts}
          multiple={!!cycleLine && logOf(cycleLine)}
          onHover={setCycleHover}
        />
      )}
    </div>
  )
}

export default DetailChart
