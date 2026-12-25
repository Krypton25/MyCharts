import type { InputValue } from '../../../shared/indicators'
import { isPlainScript } from '../../../shared/scriptLanguage'

// Pattern scripts project their targets on a 'Target scale' input (Auto / Log / Linear). A script cannot see the
// chart's price axis, so on a chart the app turns Auto into the axis in use. Elsewhere (alerts) the script reads
// Auto as Log. A plain script is told the axis (IndicatorRunRequest.chart).
export const TARGET_SCALE_INPUT = 'Target scale'

const declaresTargetScale = (code: string): boolean => code.includes(`'${TARGET_SCALE_INPUT}'`)

export const followsChartScale = (code: string, inputs: Record<string, InputValue>): boolean =>
  declaresTargetScale(code) &&
  !isPlainScript(code) &&
  (inputs[TARGET_SCALE_INPUT] ?? 'Auto') === 'Auto'

export const withChartScale = (
  code: string,
  inputs: Record<string, InputValue>,
  log: boolean
): Record<string, InputValue> =>
  followsChartScale(code, inputs)
    ? { ...inputs, [TARGET_SCALE_INPUT]: log ? 'Log' : 'Linear' }
    : inputs
