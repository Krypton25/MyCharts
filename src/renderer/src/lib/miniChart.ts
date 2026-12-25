import {
  createChart,
  ColorType,
  type ChartOptions,
  type DeepPartial,
  type IChartApi
} from 'lightweight-charts'
import { dateLocale } from './localeSettings'
import { readable } from './readableColor'
import { cssVar } from './useTheme'

// The small charts of the crypto panel (detailed charts, cycles, returns)

export function createMiniChart(el: HTMLElement, options: DeepPartial<ChartOptions>): IChartApi {
  const chart = createChart(el, {
    autoSize: true,
    layout: {
      background: { type: ColorType.Solid, color: 'transparent' },
      fontSize: 10,
      attributionLogo: false
    },
    localization: { locale: dateLocale() },
    rightPriceScale: { borderVisible: false },
    timeScale: { borderVisible: false, minBarSpacing: 0.02 },
    crosshair: { horzLine: { labelVisible: false } },
    handleScale: { axisPressedMouseMove: false }
  })
  chart.applyOptions(options)
  return chart
}

// Texts and grid in the colours of the theme
export function themeMiniChart(chart: IChartApi): void {
  const grid = cssVar('--border')
  chart.applyOptions({
    layout: { textColor: cssVar('--text-soft'), panes: { separatorColor: grid } },
    grid: { vertLines: { color: grid + '55' }, horzLines: { color: grid + '55' } }
  })
}

// A colour of ours as it is drawn on the theme: a CSS variable is read, one too pale or too dark is turned over
export const themed = (color: string): string =>
  readable(color.startsWith('var(') ? cssVar(color.slice(4, -1)) : color, cssVar('--bg'))

// Runs now, and again two frames later: a chart that was hidden has no width until its next layout
export function applySoon(apply: () => void): () => void {
  apply()
  let second = 0
  const first = requestAnimationFrame(() => {
    second = requestAnimationFrame(apply)
  })
  return () => {
    cancelAnimationFrame(first)
    cancelAnimationFrame(second)
  }
}
