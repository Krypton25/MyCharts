import type { InputValue } from './indicators'
import type { PatternEngine } from './patternsBacktest'
import {
  HARMONIC_TIMINGS,
  harmonicRowInputs,
  legTitle,
  LOG_AND_LINEAR,
  PATTERN_ENTRY,
  ratioValues,
  SWINGS_MEMORY,
  type Leg
} from './autodraw/harmonicSetup'
import { DEFAULT_SPAN, DEFAULT_TRADE } from './autodraw/harmonics'
import { MAX_HOLD, STOP_TO_ENTRY } from './autodraw/tradeStats'

// Settings typed in the Patterns backtest panel, one flat record per tab: saved in the panel prefs, sent as the
// request's values, read by the engines (shared/autodraw/*Backtest.ts, chartPatterns.ts, harmonicSetup.ts). They are
// the panel's own: the drawing of the chart keeps its settings, copiedSettings only reads them on demand. The keys of
// the Harmonics tab are the input titles of MC Auto Harmonics, the engine being the same; the other tabs name in
// `title` the input of their drawing with the same meaning.

export type TradeTab = Exclude<PatternEngine, 'harmonics'>
export type TabValues = Record<string, InputValue>

interface FieldBase {
  key: string
  title?: string // input of the chart's drawing copied into it
  text?: string // written before it (literal: a ratio, a pattern name)
  label?: string // the same as an i18n key
  when?: (v: TabValues) => boolean // no effect otherwise: not shown
}
export interface SettingField extends FieldBase {
  def: number
  min: number
  max: number
  step: number
  auto?: boolean // 0 has a meaning of its own, the input shows empty with `empty` in grey ("auto" when missing)
  empty?: string // i18n key
}
export interface ChoiceField extends FieldBase {
  def: string
  options: { value: string; label: string; input?: string }[] // input: the value in the drawing when it differs
}
export interface FlagField extends FieldBase {
  def: boolean
}
export type AnyField = SettingField | ChoiceField | FlagField
export const isChoice = (f: AnyField): f is ChoiceField => typeof f.def === 'string'
export const isFlag = (f: AnyField): f is FlagField => typeof f.def === 'boolean'

// One labelled group of inputs in the panel; label / tip: i18n keys of the renderer. part: always visible (main) or a
// section of the More settings block
export type SettingPart = 'main' | 'entry' | 'exit' | 'detection' | 'patterns'
export interface SettingGroup {
  label?: string
  tip: string
  part?: SettingPart // main when missing
  fields: AnyField[]
}

// Oscillators a divergence can be read on; length: null when it has none (MACD 12/26/9, OBV, the wave). Ids shown in the menu.
export type DivOscillator =
  | 'RSI'
  | 'MACD histogram'
  | 'MACD signal line'
  | 'Stochastic'
  | 'CCI'
  | 'MFI'
  | 'Momentum'
  | 'OBV'
  | 'Momentum wave'
export const DIV_OSCILLATORS: readonly { id: DivOscillator; length: number | null }[] = [
  { id: 'RSI', length: 14 },
  { id: 'MACD histogram', length: null },
  { id: 'MACD signal line', length: null },
  { id: 'Stochastic', length: 14 },
  { id: 'CCI', length: 20 },
  { id: 'MFI', length: 14 },
  { id: 'Momentum', length: 10 },
  { id: 'OBV', length: null },
  { id: 'Momentum wave', length: null }
]
export const DIV_LENGTH: SettingField = { key: 'length', def: 14, min: 2, max: 200, step: 1 }

const stop: SettingGroup = {
  label: 'hbStopAtr',
  tip: 'hbStopAtrTip',
  fields: [{ key: 'stopAtr', title: 'Stop buffer (ATR)', def: 0, min: 0, max: 10, step: 0.05 }]
}
const three = (
  keys: string[],
  defs: number[],
  min: number,
  max: number,
  step: number,
  auto = false
): SettingField[] =>
  keys.map((key, i) => ({
    key,
    title: `T${i + 1}`,
    def: defs[i],
    min: auto && defs[i] === 0 ? 0 : min,
    max,
    step,
    auto: auto && defs[i] === 0
  }))
const rr = (label = 'hbRr', tip = 'hbRrTip', keys = ['t1', 't2', 't3']): SettingGroup => ({
  label,
  tip,
  fields: three(keys, [1, 2, 3], 0.1, 50, 0.05)
})
const pivot = (def: number, title: string, part: SettingPart = 'main'): SettingGroup => ({
  label: 'hbPivot',
  tip: 'hbPivotTip',
  part,
  fields: [{ key: 'pivot', title, def, min: 2, max: 50, step: 1 }]
})
const entry = (tip: string): SettingGroup => ({
  label: 'hbEntry',
  tip,
  fields: [
    {
      key: 'entry',
      title: 'Entry',
      def: 'confirmed',
      options: [
        { value: 'confirmed', label: 'hbEntryConfirmed', input: 'Confirmed pattern' },
        { value: 'early', label: 'hbEntryEarly', input: 'Early entry' }
      ]
    }
  ]
})
// Log or linear prices, by default as the chart's price axis
const scale = (title: string, tip: string): SettingGroup => ({
  label: 'hbScale',
  tip,
  part: 'detection',
  fields: [
    {
      key: 'scale',
      title,
      def: 'Auto',
      options: [
        { value: 'Auto', label: 'hbScaleAuto' },
        { value: 'Log', label: 'hbScaleLog' },
        { value: 'Linear', label: 'hbScaleLinear' }
      ]
    }
  ]
})
// The exits every tab has (tradeStats.exitRules), off by default
const exits: SettingGroup[] = [
  {
    tip: 'hbStopToEntryTip',
    part: 'exit',
    fields: [{ key: STOP_TO_ENTRY, label: 'hbStopToEntry', def: false }]
  },
  {
    label: 'hbMaxHold',
    tip: 'hbMaxHoldTip',
    part: 'exit',
    fields: [{ key: MAX_HOLD, def: 0, min: 1, max: 5000, step: 1, auto: true, empty: 'hbNoLimit' }]
  }
]

// The rows "Patterns (perfect values)" of the drawing: looked for or not, and its exact ratios
const harmonicRows: SettingGroup[] = harmonicRowInputs().map(({ spec, on, legs }) => ({
  tip: 'hbPerfectRatiosTip',
  part: 'patterns',
  fields: [
    { key: on, title: on, text: spec.name, def: true },
    ...(Object.entries(legs) as [Leg, string[]][]).flatMap(([leg, titles]) =>
      titles.map((title, i) => ({
        key: title,
        title,
        text: i === 0 ? legTitle(leg, spec.dOfXc === true) : 'or',
        def: ratioValues(spec.perfect[leg])[i],
        min: 0,
        max: 10,
        step: 0.001,
        auto: true,
        empty: 'hbAny'
      }))
    )
  ]
}))

// A number of the Harmonics tab, its key the title of the input
const hNum = (
  title: string,
  def: number,
  [min, max, step]: [number, number, number],
  more: Partial<SettingField> = {}
): SettingField => ({ key: title, title, def, min, max, step, ...more })
const same = (value: string, label: string): { value: string; label: string } => ({ value, label })

const confirmedD = (v: TabValues): boolean => v[PATTERN_ENTRY] === HARMONIC_TIMINGS.confirmed

const HARMONIC_SETTINGS: SettingGroup[] = [
  {
    label: 'hbEntry',
    tip: 'hbHarmonicEntryTip',
    fields: [
      {
        key: PATTERN_ENTRY,
        title: PATTERN_ENTRY,
        def: HARMONIC_TIMINGS.zone,
        options: [
          same(HARMONIC_TIMINGS.early, 'hbEntryEarlyC'),
          same(HARMONIC_TIMINGS.zone, 'hbEntryConfirmedC'),
          same(HARMONIC_TIMINGS.confirmed, 'hbEntryConfirmedD')
        ]
      }
    ]
  },
  {
    label: 'hbRatioScale',
    tip: 'hbRatioScaleTip',
    fields: [
      {
        key: 'Ratio scale',
        title: 'Ratio scale',
        def: 'Both',
        options: [
          same('Both', 'hbScaleEither'),
          same('Log', 'hbScaleLog'),
          same('Linear', 'hbScaleLinear'),
          same(LOG_AND_LINEAR, 'hbScaleAgree'),
          same('Auto', 'hbScaleAuto')
        ]
      }
    ]
  },
  {
    label: 'hbTargets',
    tip: 'hbHarmonicTargetsTip',
    fields: [
      ...DEFAULT_TRADE.targets.map((def, i) =>
        hNum(`T${i + 1}`, def, [0, 10, 0.001], { auto: true, empty: 'hbOff' })
      ),
      {
        key: 'Retracement of',
        title: 'Retracement of',
        label: 'hbOf',
        def: 'A-D',
        options: [same('A-D', 'hbLegAD'), same('C-D', 'hbLegCD')]
      }
    ]
  },
  {
    label: 'hbZoneEntry',
    tip: 'hbZoneEntryTip',
    part: 'entry',
    fields: [
      {
        key: 'Entry',
        title: 'Entry',
        def: 'Zone edge',
        options: [same('Zone edge', 'hbZoneEdge'), same('Zone middle', 'hbZoneMiddle')],
        when: (v) => !confirmedD(v)
      }
    ]
  },
  {
    label: 'hbCBars',
    tip: 'hbCBarsTip',
    part: 'entry',
    fields: [
      hNum('C confirmation bars', 3, [1, 100, 1], {
        when: (v) => v[PATTERN_ENTRY] === HARMONIC_TIMINGS.early
      })
    ]
  },
  {
    label: 'hbStopRatio',
    tip: 'hbStopRatioTip',
    part: 'exit',
    fields: [
      hNum('Stop ratio', 0, [0, 10, 0.001], { auto: true }),
      {
        key: 'Extension of',
        title: 'Extension of',
        label: 'hbOf',
        def: 'XA',
        options: [same('XA', 'hbLegXA'), same('A-D', 'hbLegAD')],
        when: (v) => num(v, 'Stop ratio') > 0
      }
    ]
  },
  {
    tip: 'hbDynamicTip',
    part: 'exit',
    fields: [{ key: 'Dynamic targets', title: 'Dynamic targets', label: 'hbDynamic', def: true }]
  },
  ...exits,
  {
    label: 'hbTolerance',
    tip: 'hbToleranceTip',
    part: 'detection',
    fields: [hNum('Tolerance %', 5, [0, 25, 0.5])]
  },
  {
    label: 'hbPivotLength',
    tip: 'hbHarmonicPivotTip',
    part: 'detection',
    fields: [hNum('Pivot length', 5, [2, 100, 1])]
  },
  {
    tip: 'hbSwingsMemoryTip',
    part: 'detection',
    fields: [
      { key: 'Skip minor swings', title: 'Skip minor swings', label: 'hbSkipMinor', def: true },
      hNum(SWINGS_MEMORY, DEFAULT_SPAN, [5, 100, 1], {
        label: 'hbSwingsMemory',
        when: (v) => v['Skip minor swings'] === true
      })
    ]
  },
  {
    tip: 'hbTimeSymmetryTip',
    part: 'detection',
    fields: [
      {
        key: 'Time symmetry',
        title: 'Time symmetry',
        label: 'hbTimeSymmetry',
        def: true,
        when: confirmedD // CD has no length before D: the D zones do not use it
      },
      hNum('Max CD/AB time', 3, [1, 20, 0.5], {
        label: 'hbMaxTime',
        when: (v) => confirmedD(v) && v['Time symmetry'] === true
      })
    ]
  },
  {
    label: 'hbZones',
    tip: 'hbZonesTip',
    part: 'detection',
    fields: [hNum('Zones counted', 500, [100, 5000, 100])]
  },
  ...harmonicRows
]

export const TAB_SETTINGS: Record<PatternEngine, SettingGroup[]> = {
  harmonics: HARMONIC_SETTINGS,
  chart: [
    entry('hbPatternEntryTip'),
    stop,
    {
      label: 'hbHeightTargets',
      tip: 'hbHeightTargetsTip',
      fields: three(['t1', 't2', 't3'], [0.5, 0, 1], 0.05, 10, 0.05, true)
    },
    {
      label: 'hbMaxWait',
      tip: 'hbMaxWaitTip',
      part: 'entry',
      fields: [{ key: 'maxWait', title: 'Maximum wait (bars)', def: 30, min: 1, max: 500, step: 1 }]
    },
    {
      tip: 'hbVolumeTip',
      part: 'entry',
      fields: [
        {
          key: 'volume',
          title: 'Breakout volume above its 20-bar average',
          label: 'hbVolume',
          def: false
        }
      ]
    },
    ...exits,
    pivot(5, 'Pivot length', 'detection'),
    scale('Target scale', 'hbTargetScaleTip')
  ],
  candles: [
    entry('hbCandleEntryTip'),
    {
      label: 'hbConfirm',
      tip: 'hbConfirmTip',
      fields: [
        { key: 'confirm', def: 10, min: 1, max: 50, step: 1, when: (v) => v.entry !== 'early' }
      ]
    },
    stop,
    rr(),
    ...exits
  ],
  gaps: [
    stop,
    {
      label: 'hbFillTargets',
      tip: 'hbFillTargetsTip',
      fields: three(['f1', 'f2', 'f3'], [50, 100, 200], 5, 1000, 5)
    },
    rr('hbRetestRr', 'hbRetestRrTip'),
    {
      label: 'hbRetestAt',
      tip: 'hbRetestAtTip',
      part: 'entry',
      fields: [
        {
          key: 'retestAt',
          def: 'edge',
          options: [
            { value: 'edge', label: 'hbZoneEdge' },
            { value: 'middle', label: 'hbZoneMiddle' }
          ]
        }
      ]
    },
    {
      label: 'hbRetestWait',
      tip: 'hbRetestWaitTip',
      part: 'entry',
      fields: [
        {
          key: 'retestWait',
          def: 0,
          min: 1,
          max: 5000,
          step: 1,
          auto: true,
          empty: 'hbNoLimit'
        }
      ]
    },
    ...exits,
    {
      label: 'hbGapFrom',
      tip: 'hbGapFromTip',
      part: 'detection',
      fields: [
        {
          key: 'gapFrom',
          title: 'Gap measured from',
          def: 'Previous wick',
          options: [
            { value: 'Previous wick', label: 'hbGapWick' },
            { value: 'Previous close', label: 'hbGapClose' }
          ]
        }
      ]
    },
    {
      label: 'hbGapMinPct',
      tip: 'hbGapMinPctTip',
      part: 'detection',
      fields: [{ key: 'minPct', title: 'Minimum size %', def: 0.1, min: 0, max: 50, step: 0.05 }]
    },
    {
      label: 'hbFvgMinAtr',
      tip: 'hbFvgMinAtrTip',
      part: 'detection',
      fields: [
        { key: 'minAtr', title: 'FVG min. size (× ATR)', def: 0.3, min: 0, max: 20, step: 0.1 }
      ]
    },
    {
      label: 'hbDisplacement',
      tip: 'hbDisplacementTip',
      part: 'detection',
      fields: [
        {
          key: 'displacement',
          title: 'Displacement (× ATR)',
          def: 0.8,
          min: 0,
          max: 20,
          step: 0.1
        }
      ]
    }
  ],
  fib: [
    entry('hbFibEntryTip'),
    pivot(8, 'Pivot length'),
    stop,
    {
      label: 'hbExtTargets',
      tip: 'hbExtTargetsTip',
      fields: three(['t1', 't2', 't3'], [1, 1.272, 1.618], 0.5, 10, 0.001)
    },
    ...exits,
    scale('Ratio scale', 'hbFibScaleTip')
  ],
  divergence: [
    entry('hbDivEntryTip'),
    pivot(5, 'Pivot bars'),
    {
      label: 'hbMinGap',
      tip: 'hbMinGapTip',
      fields: [{ key: 'minGap', title: 'Minimum gap', def: 0, min: 0, max: 5, step: 0.1 }]
    },
    {
      label: 'hbTrendAdx',
      tip: 'hbTrendAdxTip',
      fields: [{ key: 'trendAdx', def: 0, min: 0, max: 100, step: 1 }]
    },
    stop,
    rr(),
    ...exits
  ]
}

const clamp = (x: unknown, f: SettingField): number => {
  if (typeof x !== 'number' || !Number.isFinite(x)) return f.def
  if (f.auto && x === 0) return 0
  const v = Number.isInteger(f.step) ? Math.round(x) : Number(x.toFixed(6))
  return Math.min(f.max, Math.max(f.min, v))
}
const valid = (x: unknown, f: AnyField): InputValue =>
  isFlag(f)
    ? typeof x === 'boolean'
      ? x
      : f.def
    : isChoice(f)
      ? (f.options.find((o) => o.value === x)?.value ?? f.def)
      : clamp(x, f)

// The settings of a tab from the prefs or a request, sanitized: every field present and in range
export function tabSettingsOf(tab: PatternEngine, raw: unknown): TabValues {
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const out: TabValues = Object.fromEntries(
    TAB_SETTINGS[tab].flatMap((g) => g.fields.map((f) => [f.key, valid(o[f.key], f)]))
  )
  if (tab !== 'divergence') return out
  const spec = DIV_OSCILLATORS.find((d) => d.id === o.osc) ?? DIV_OSCILLATORS[0]
  return {
    ...out,
    osc: spec.id,
    length: clamp(o.length, { ...DIV_LENGTH, def: spec.length ?? 14 })
  }
}

// What a run depends on: the settings in effect (a field out of use left out) and the chart's axis when a scale follows
// it. Two equal keys give the same figures.
export function settingsKey(tab: PatternEngine, v: TabValues, axisLog: boolean | null): string {
  const idle = new Set(
    TAB_SETTINGS[tab]
      .flatMap((g) => g.fields.filter((f) => f.when?.(v) === false))
      .map((f) => f.key)
  )
  const used = Object.entries(v).filter(([k]) => !idle.has(k))
  const axis = v.scale === 'Auto' || v['Ratio scale'] === 'Auto' ? axisLog : null
  return JSON.stringify([used, axis])
}

// The settings of a tab with the values of the chart's drawing (its inputs by title) put in; what the drawing does not
// have stays. Divergences: the oscillator is one of the sources ticked, the trend filter follows its checkbox.
export function copiedSettings(tab: PatternEngine, v: TabValues, inputs: TabValues): TabValues {
  const out: TabValues = { ...v }
  for (const f of TAB_SETTINGS[tab].flatMap((g) => g.fields)) {
    const x = f.title === undefined ? undefined : inputs[f.title]
    if (x === undefined) continue
    out[f.key] = isChoice(f)
      ? (f.options.find((o) => (o.input ?? o.value) === x)?.value ?? f.def)
      : x
  }
  if (tab === 'divergence') {
    const on = DIV_OSCILLATORS.filter((d) => inputs[d.id] === true)
    const osc = on.find((d) => d.id === v.osc) ?? on[0]
    if (osc) {
      out.osc = osc.id
      out.length = inputs[`${osc.id} length`] ?? NaN
    }
    out.trendAdx =
      inputs['Fade against a strong trend'] === true ? (inputs['Strong trend ADX'] ?? 25) : 0
  }
  return tabSettingsOf(tab, out)
}

// A number setting (the engines' reader)
export const num = (v: TabValues, key: string): number => {
  const x = v[key]
  return typeof x === 'number' ? x : Number(x)
}

// The stop pushed `buffer` further from the entry
export const widen = (up: boolean, stop: number, buffer: number): number =>
  up ? stop - buffer : stop + buffer

// Targets at reward-to-risk ratios from the entry
export const rrTargets = (up: boolean, entry: number, stop: number, ratios: number[]): number[] => {
  const r = Math.abs(entry - stop)
  return ratios.map((k) => (up ? entry + k * r : entry - k * r))
}

// Closing lines of the logic tooltips
export const FOLLOW_LOGIC: string[] = [
  'Targets from the bar after the entry; stop first when one bar touches both.',
  'T1, T2, T3: reached before the stop, of the trades decided. Open: still running.'
]
// Added by the panel to the logic of every tab
export const EXIT_LOGIC: string[] = [
  'More settings, Exit (off by default). Stop to entry: from the bar after a first target is reached, the stop sits at the entry; what is left then closes at 0 R. Max bars: what is left closes at the close of that many bars after the entry, counted at its result, its targets as not reached.'
]
export const RR_LOGIC: string[] = [
  "Targets: reward-to-risk ratios. Risk (R) = the distance from the entry to the stop; a target of 2 lies 2 × R from the entry, in the trade's favour (2:1 reward to risk).",
  ...FOLLOW_LOGIC
]
