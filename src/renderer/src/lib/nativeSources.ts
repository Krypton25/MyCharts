import type { ScriptDef } from '../../../shared/indicators'
import { CHART_NATIVES } from '../../../shared/autodraw/chartPatternSetup'

// The TypeScript source of the drawings computed by the app (ScriptDef.native). Those of the MyCharts Patterns suite
// are given as one script that can be copied and edited (nativeScript); the others are shown read-only, file by file
// (nativeSources). Loaded on demand.

export interface SourceFile {
  name: string
  code: string
}

type Native = NonNullable<ScriptDef['native']>
type Loader = () => Promise<{ default: string }>
const file = (name: string, load: Loader) => (): Promise<SourceFile> =>
  load().then((m) => ({ name, code: m.default }))

const FILES: Partial<Record<Native, (() => Promise<SourceFile>)[]>> = {
  quoteVolume: [
    file('shared/quoteVolume.ts', () => import('../../../shared/quoteVolume.ts?raw')),
    file('renderer/lib/quoteVolumeRun.ts', () => import('./quoteVolumeRun.ts?raw'))
  ],
  vrvp: [file('renderer/lib/VrvpPrimitive.ts', () => import('./VrvpPrimitive.ts?raw'))]
}

export const nativeSources = (native: Native): Promise<SourceFile[]> =>
  Promise.all((FILES[native] ?? []).map((load) => load()))

// ---------- As one script ----------

interface Script {
  load: Loader // every function the drawing needs (tools/native-scripts.ts)
  draw: string // the call that draws
  alerts?: string // the call that gives the signals of an alert
}

const chart = (native: Native): Script => ({
  load: () => import('virtual:native-script/chartPatterns'),
  draw: `runChartPatterns('${native}', candles, inputs, chart.log)`,
  alerts: `chartPatternAlerts(candles, inputs, '${native}')`
})
const SCRIPTS: Partial<Record<Native, Script>> = {
  autoFib: {
    load: () => import('virtual:native-script/autoFib'),
    draw: 'runAutoFib(candles, inputs, chart)'
  },
  autoHarmonics: {
    load: () => import('virtual:native-script/autoHarmonics'),
    draw: 'runAutoHarmonics(candles, inputs, chart)',
    alerts: 'harmonicAlerts(candles, inputs)'
  },
  autoGaps: {
    load: () => import('virtual:native-script/autoGaps'),
    draw: 'runAutoGaps(candles, inputs)'
  },
  autoDivergences: {
    load: () => import('virtual:native-script/autoDivergences'),
    draw: 'runDivergences(candles, inputs)'
  },
  ...Object.fromEntries(CHART_NATIVES.map((n) => [n, chart(n)]))
}

export const isEditableNative = (native: ScriptDef['native']): boolean =>
  native !== undefined && SCRIPTS[native] !== undefined

// (the settings are written in a template string: nothing in them may end it)
const asTemplate = (text: string): string => {
  if (/[`\\]|\$\{/.test(text)) throw new Error('These settings cannot be written in a script')
  return text
}

// The drawing `native`, whose settings are declared by `code` (its ScriptDef), as a plain script
// (shared/scriptLanguage.ts)
export async function nativeScript(native: Native, name: string, code: string): Promise<string> {
  const script = SCRIPTS[native]
  if (!script) throw new Error(`${name} has no script`)
  const settings = asTemplate(code.replace(/^\s*\/\/@version=\d+[^\n]*\n/, '').trim())
  const alerts = script.alerts
    ? `,
    // signals of an alert on this indicator: only asked for then
    alerts: chart.alerts ? ${script.alerts} : []`
    : ''
  return `//@TypeScript
//@plain
// ${name}, as one script: change what you like, "Reset to original" brings the included version back.
// SETTINGS declares the settings of the indicator; main(), at the end, gets the bars and gives back what is drawn.

const SETTINGS = \`
${settings}
\`

${(await script.load()).default}

// ==================== What the app calls ====================

// candles: the bars loaded, oldest first ({ time, open, high, low, close, volume }; x = 0 is the first one)
// inputs: the value of each setting, by its title
// chart: its timeframe ('4h'), whether its price axis is logarithmic
// Gives back { lines, labels, boxes, polygons, tables, plots, warnings, alerts }, all optional.
function main(
  candles: Candle[],
  inputs: Values,
  chart: { timeframe: Timeframe; log: boolean; alerts: boolean }
) {
  return {
    ...${script.draw}${alerts}
  }
}
`
}
