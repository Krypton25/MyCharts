import type { IndicatorPlot, InputValue, PlotPoint } from '../../../shared/indicators'
import { baseVolumeOf, quoteVolumeOf } from '../../../shared/quoteVolume'
import type { Candle } from '../../../shared/types'
import { bool, num, str } from '../../../shared/autodraw/harmonicSetup'
import type { Drawn } from './autoDrawKit'

// Volume in Quote Currency (ScriptDef.native 'quoteVolume'): the volume bars in their own pane. The bars the source
// gives and the estimated ones are two plots, so that the legend and the colors tell which is shown.
export function runQuoteVolume(
  candles: Candle[],
  v: Record<string, InputValue>
): Drawn & { warnings: string[]; overlay: boolean; plots: IndicatorPlot[] } {
  const inBase = str(v, 'Volume in', 'Quote currency') === 'Base currency'
  const volumes = candles.map(inBase ? baseVolumeOf : quoteVolumeOf)
  const up = str(v, 'Up', '#26a69a99')
  const down = str(v, 'Down', '#ef535099')
  const upEstimated = str(v, 'Up, estimated', '#26a69a4d')
  const downEstimated = str(v, 'Down, estimated', '#ef53504d')
  // a series without volume (indices, some calculated symbols) draws nothing
  const none = volumes.every((x) => !(x.value > 0))
  const name = inBase ? 'Base volume' : 'Quote volume'
  const bars = (title: string, estimated: boolean, colors: [string, string]): IndicatorPlot => ({
    title,
    color: colors[0].slice(0, 7),
    lineWidth: 1,
    style: 'histogram',
    histBase: 0,
    breaks: true, // the legend shows no value of this plot on a bar the other one draws
    points: candles.map((c, i): PlotPoint => {
      const x = volumes[i]
      return x.estimated === estimated && x.value > 0
        ? { time: c.time, value: x.value, color: c.close >= c.open ? colors[0] : colors[1] }
        : { time: c.time, value: null }
    })
  })
  const length = Math.max(1, Math.round(num(v, 'Length', 20)))
  const average = (): PlotPoint[] => {
    let sum = 0
    return candles.map((c, i) => {
      sum += volumes[i].value - (i >= length ? volumes[i - length].value : 0)
      return { time: c.time, value: i >= length - 1 ? sum / length : null }
    })
  }
  const averageColor = str(v, 'Average color', '#ff9800')
  return {
    overlay: false,
    lines: [],
    labels: [],
    boxes: [],
    warnings: none ? ['No volume from this source'] : [],
    plots: none
      ? []
      : [
          bars(name, false, [up, down]),
          bars(`${name} (estimated)`, true, [upEstimated, downEstimated]),
          ...(bool(v, 'Moving average', false)
            ? [
                {
                  title: 'Average',
                  color: averageColor.slice(0, 7),
                  cssColor: averageColor,
                  lineWidth: 1,
                  style: 'line' as const,
                  points: average()
                }
              ]
            : [])
        ]
  }
}
