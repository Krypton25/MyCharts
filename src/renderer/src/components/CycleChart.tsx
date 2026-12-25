import { useEffect, useLayoutEffect, useRef } from 'react'
import { LineSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts'
import { compactAxis } from '../lib/format'
import { CYCLES, cyclePoints } from '../lib/btcCycles'
import { createMiniChart, themed, themeMiniChart } from '../lib/miniChart'
import { useTheme } from '../lib/useTheme'

interface Props {
  points: { t: number; v: number }[]
  multiple: boolean // a price-like series: each cycle as a multiple of its halving-day value, on a log scale
  onHover: (v: number | null) => void
}

// LWC needs a time axis: day N of a cycle is drawn at N days after 1 January 1970, the labels read the day count
const DAY = 86400
const dayLabel = (time: number): string => {
  const d = Math.round(time / DAY)
  return d < 60 ? `${d}d` : `${+(d / 365).toFixed(1)}y`
}

// The four-year cycles of one series on top of each other, from its halving (day 0) to the next one (~day 1460)
function CycleChart({ points, multiple, onHover }: Props): React.JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Line'>[]>([])
  const hoverRef = useRef(onHover)
  const multipleRef = useRef(multiple)
  useEffect(() => {
    hoverRef.current = onHover
    multipleRef.current = multiple
  }, [onHover, multiple])

  useLayoutEffect(() => {
    // removed before its box leaves the page (see DetailChart)
    const el = boxRef.current
    if (!el) return
    const chart = createMiniChart(el, {
      timeScale: { tickMarkFormatter: (time: number) => dayLabel(time) },
      localization: { timeFormatter: (time: number) => `Day ${Math.round(time / DAY)}` }
    })
    chartRef.current = chart
    seriesRef.current = CYCLES.map((c) =>
      chart.addSeries(LineSeries, {
        lineWidth: c.current ? 2 : 1,
        priceLineVisible: false,
        lastValueVisible: false
      })
    )
    chart.subscribeCrosshairMove((p) => {
      const cur = seriesRef.current[seriesRef.current.length - 1]
      const d =
        p.time && cur ? (p.seriesData.get(cur) as { value?: number } | undefined) : undefined
      hoverRef.current(
        d?.value === undefined ? null : multipleRef.current ? 10 ** d.value : d.value
      )
    })
    return () => {
      chart.remove()
      chartRef.current = null
      seriesRef.current = []
    }
  }, [])

  const theme = useTheme()
  useLayoutEffect(() => {
    if (chartRef.current) themeMiniChart(chartRef.current)
    CYCLES.forEach((c, i) => seriesRef.current[i]?.applyOptions({ color: themed(c.color) }))
  }, [theme])

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const fmt = multiple ? (v: number) => `×${compactAxis(10 ** v)}` : compactAxis
    CYCLES.forEach((c, i) => {
      const s = seriesRef.current[i]
      const pts = cyclePoints(points, c)
      const base = pts[0]?.v ?? 1
      const seen = new Set<number>()
      const data = pts
        .filter((p) => !multiple || (p.v > 0 && base > 0))
        .map((p) => ({
          time: (Math.round(p.d) * DAY) as UTCTimestamp,
          value: multiple ? Math.log10(p.v / base) : p.v
        }))
        .filter((p) => !seen.has(p.time) && seen.add(p.time) !== undefined)
      s.applyOptions({ priceFormat: { type: 'custom', formatter: fmt, minMove: 1e-6 } })
      s.setData(data)
    })
    chart.timeScale().fitContent()
  }, [points, multiple])

  return <div className="oc-detail-chart" ref={boxRef} />
}

export default CycleChart
