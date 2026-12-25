// Starting code of a new script, in either language (the indicator manager and the Pine editor pane)
export const TEMPLATE_PINE = `//@version=5
indicator("My indicator", overlay=false)
len = input.int(14, "Length")
plot(ta.sma(close, len), title="My line", color=color.teal, linewidth=2)
`

// The same in JavaScript (PineTS syntax): Pine's functions, JavaScript's syntax; options go in an object
export const TEMPLATE_JS = `//@PineTS
indicator('My JS indicator', { overlay: false })
const len = input.int(14, 'Length', { minval: 1 })
const line = ta.sma(close, len)
plot(line, 'My line', { color: color.teal, linewidth: 2 })
`

// The same in TypeScript: types are erased before the script runs (shared/scriptLanguage.ts)
export const TEMPLATE_TS = `//@TypeScript
interface Zone {
  top: number
  bottom: number
}

indicator('My TS indicator', { overlay: true })
const len: number = input.int(20, 'Length', { minval: 1 })
const width: number = input.float(1.5, 'Width', { step: 0.1 })

const middle: number = ta.sma(close, len)
const range: number = ta.atr(len)
const zone: Zone = { top: middle + range * width, bottom: middle - range * width }

plot(middle, 'Middle', { color: color.orange, linewidth: 2 })
plot(zone.top, 'Top', { color: color.teal })
plot(zone.bottom, 'Bottom', { color: color.teal })
`

// The "+ New script" buttons (indicator manager, script editor pane), in this order; the first is the primary one.
// All go through the same translation layer: JavaScript and TypeScript call the Pine functions.
export const NEW_SCRIPT_KINDS = [
  { id: 'pine', label: 'indNew', tip: 'indNewTip', code: TEMPLATE_PINE },
  { id: 'javascript', label: 'indNewJs', tip: 'indNewJsTip', code: TEMPLATE_JS },
  { id: 'typescript', label: 'indNewTs', tip: 'indNewTsTip', code: TEMPLATE_TS }
] as const
