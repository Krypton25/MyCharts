import type { InputValue } from './indicators'
import { uniqueInputTitles } from './pineTitles'
import { callArgs, callsOf, itemsOf, literal, textConstants } from './scriptCalls'
import { settingsText } from './scriptLanguage'

// An input() of a Pine script that the user can change from the chart.
// Only inputs with a literal default and a title are listed (PineTS overrides inputs by title).
export interface PineInput {
  title: string
  kind: 'int' | 'float' | 'bool' | 'string' | 'color'
  defval: InputValue
  min?: number
  max?: number
  step?: number // step = x: increment of the number box arrows
  group?: string // group = "name" of the script: a subtitle in the settings window
  inline?: string // inline = "key": the inputs that share a key sit on one row, as in TradingView
  tooltip?: string // tooltip = "...": shown by the ⓘ next to the title
  options?: (string | number)[] // options = [...]: a list to choose from
  timeframe?: boolean // input.timeframe: its options are shown as 1h, 4h... (the value stays '60', '240')
}

function listOf(v: string | undefined): (string | number)[] | undefined {
  if (v === undefined || !/^\[[\s\S]*\]$/.test(v)) return undefined
  const items = itemsOf(v).map(literal)
  const list = items.filter(
    (x): x is string | number => typeof x === 'string' || typeof x === 'number'
  )
  return list.length > 0 && list.length === items.length ? list : undefined
}

// Pine's named colours (the values PineTS uses), for input.color(color.red, ...)
const PINE_COLORS: Record<string, string> = {
  aqua: '#00BCD4',
  black: '#363A45',
  blue: '#2962FF',
  fuchsia: '#E040FB',
  gray: '#787B86',
  green: '#4CAF50',
  lime: '#00E676',
  maroon: '#880E4F',
  navy: '#311B92',
  olive: '#808000',
  orange: '#FF9800',
  purple: '#9C27B0',
  red: '#F23645',
  silver: '#B2B5BE',
  teal: '#089981',
  white: '#FFFFFF',
  yellow: '#FDD835'
}

// A literal colour of the script as #rrggbb or #rrggbbaa: #hex, color.red, color.new(color.red, 50), color.rgb(r, g, b[, t])
function colorLiteral(v: string | undefined): string | undefined {
  const x = (v ?? '').trim()
  if (/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(x)) return x
  const named = /^color\.(\w+)$/.exec(x)
  if (named) return PINE_COLORS[named[1]]
  const hex2 = (n: number): string =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
  const alpha = (transp: number): string => (transp > 0 ? hex2(255 * (1 - transp / 100)) : '')
  const made = /^color\.new\s*(\([\s\S]*\))$/.exec(x)
  if (made) {
    const [c, t] = itemsOf(made[1])
    const base = colorLiteral(c)
    const transp = Number((t ?? '0').trim())
    return base && Number.isFinite(transp) ? base.slice(0, 7) + alpha(transp) : undefined
  }
  const rgb = /^color\.rgb\s*(\([\s\S]*\))$/.exec(x)
  if (rgb) {
    const n = itemsOf(rgb[1]).map((a) => Number(a.trim()))
    if (n.length < 3 || n.some((k) => !Number.isFinite(k))) return undefined
    return `#${hex2(n[0])}${hex2(n[1])}${hex2(n[2])}${alpha(n[3] ?? 0)}`
  }
  return undefined
}

const SOURCES = ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4', 'hlcc4', 'volume']
const TIMEFRAMES = ['', '1', '5', '15', '30', '60', '120', '240', '1D', '3D', '1W', '1M']

// How a Pine timeframe reads in a list: minutes as 1m / 15m, whole hours as 1h / 4h, the rest as written
export function pineTimeframeLabel(tf: string): string {
  if (!/^\d+$/.test(tf)) return tf
  const m = Number(tf)
  return m >= 60 && m % 60 === 0 ? `${m / 60}h` : `${m}m`
}

// The kind of a plain input(...), said by its default value
function guessKind(defText: string): string {
  const v = literal(defText)
  if (typeof v === 'boolean') return 'bool'
  if (typeof v === 'number') return /[.e]/i.test(defText) ? 'float' : 'int'
  if (typeof v === 'string') return 'string'
  return SOURCES.includes(defText) ? 'source' : 'color'
}

export function parsePineInputs(source: string): PineInput[] {
  const code = uniqueInputTitles(settingsText(source)) // the same rewrite as before running (see shared/pineTitles)
  const all: PineInput[] = []
  const consts = textConstants(code)
  const textOf = (v: string | undefined): string | undefined => {
    const text = v === undefined ? undefined : (literal(v) ?? consts.get(v))
    return typeof text === 'string' && text.trim() !== '' ? text.trim() : undefined
  }
  const calls = callsOf(
    code,
    /(?<![\w.])input(?:\.(?:int|float|bool|string|color|source|timeframe))?\s*\(/g
  )
  for (const call of calls) {
    const { named, positional } = callArgs(call.args)
    const defText = named.defval ?? positional[0] ?? ''
    const rawKind = /\.(\w+)/.exec(code.slice(call.at, call.open))?.[1] ?? guessKind(defText)
    // input.source: a series name, offered as a list; input.timeframe: a string, offered as a list ('' = chart)
    const defval =
      rawKind === 'source'
        ? SOURCES.includes(defText)
          ? defText
          : undefined
        : rawKind === 'color'
          ? colorLiteral(defText)
          : literal(defText)
    const title = literal(named.title ?? positional[1])
    if (defval === undefined || typeof title !== 'string' || title === '') continue
    const kind: PineInput['kind'] =
      rawKind === 'source' || rawKind === 'timeframe' ? 'string' : (rawKind as PineInput['kind'])
    const okType =
      kind === 'bool'
        ? typeof defval === 'boolean'
        : kind === 'string' || kind === 'color'
          ? typeof defval === 'string'
          : typeof defval === 'number'
    if (!okType) continue
    const min = literal(named.minval)
    const max = literal(named.maxval)
    const step = literal(named.step)
    const listed = listOf(named.options)
    const options =
      rawKind === 'source'
        ? SOURCES
        : rawKind === 'timeframe' && listed === undefined
          ? TIMEFRAMES.includes(String(defval))
            ? TIMEFRAMES
            : [String(defval), ...TIMEFRAMES]
          : listed
    all.push({
      title,
      kind,
      defval,
      min: typeof min === 'number' ? min : undefined,
      max: typeof max === 'number' ? max : undefined,
      step: typeof step === 'number' && step > 0 ? step : undefined,
      group: textOf(named.group),
      inline: textOf(named.inline),
      tooltip: textOf(named.tooltip),
      options,
      timeframe: rawKind === 'timeframe' || undefined
    })
  }
  // Inputs are overridden by title: a title used twice cannot be told apart, so those are not listed
  const count = new Map<string, number>()
  for (const i of all) count.set(i.title, (count.get(i.title) ?? 0) + 1)
  return all.filter((i) => count.get(i.title) === 1)
}

// The declared inputs with the user's values over their defaults
export const inputValues = (
  code: string,
  overrides: Record<string, InputValue>
): Record<string, InputValue> =>
  Object.fromEntries(parsePineInputs(code).map((i) => [i.title, overrides[i.title] ?? i.defval]))

// The arguments of indicator(...) or strategy(...)
const declarationOf = (source: string): ReturnType<typeof callArgs> =>
  callArgs(callsOf(settingsText(source), /(?<![\w.])(?:indicator|strategy)\s*\(/g)[0]?.args ?? [])

// Name shown in the chart legend: the shorttitle of indicator(...) if there is one, otherwise `fallback`
// (the script name), followed by its numeric parameters, e.g. "MACD 12 26 9".
export function indicatorParts(
  source: string,
  fallback: string,
  overrides: Record<string, InputValue>
): { name: string; params: string[] } {
  const { named, positional } = declarationOf(source)
  const short = literal(named.shorttitle ?? positional[1])
  const name = typeof short === 'string' && short.trim() !== '' ? short.trim() : fallback
  const nums = parsePineInputs(source)
    .filter((i) => i.kind === 'int' || i.kind === 'float')
    .map((i) => String(overrides[i.title] ?? i.defval))
  return { name, params: nums }
}

export function indicatorLabel(
  code: string,
  fallback: string,
  overrides: Record<string, InputValue>
): string {
  const { name, params } = indicatorParts(code, fallback, overrides)
  return params.length > 0 ? `${name} ${params.join(' ')}` : name
}

// overlay = true: drawn on the price chart, otherwise in its own pane. Asked at each run of an indicator, so each text is
// read once.
const overlays = new Map<string, boolean>()
export function isOverlayScript(code: string): boolean {
  const known = overlays.get(code)
  if (known !== undefined) return known
  const { named, positional } = declarationOf(code)
  const overlay = literal(named.overlay ?? positional[2]) === true
  if (overlays.size >= 200) overlays.clear()
  overlays.set(code, overlay)
  return overlay
}
