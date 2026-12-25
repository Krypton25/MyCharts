import * as monaco from './monaco'
import { isLightTheme } from './chartTheme'
// (recent monaco-editor versions export their files without the esm/vs prefix)
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
// JavaScript highlighting (Monarch only, no language worker) for scripts in the PineTS syntax
import 'monaco-vs/languages/definitions/javascript/register.js'
// TypeScript highlighting (Monarch only): TypeScript scripts, and the code of the app's own drawings, read-only
import 'monaco-vs/languages/definitions/typescript/register.js'

// Pine Script support for the code editor: highlighting, completion (functions known by PineTS), themes.

;(self as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
  getWorker: () => new EditorWorker()
}

type Spec = [sig: string, doc: string] // "name(arg1, arg2)" for a function, "name" for a variable / constant

const KEYWORDS = [
  'if',
  'else',
  'for',
  'to',
  'by',
  'in',
  'while',
  'switch',
  'var',
  'varip',
  'import',
  'export',
  'method',
  'type',
  'return',
  'break',
  'continue',
  'and',
  'or',
  'not'
]
const TYPES = ['int', 'float', 'bool', 'string', 'color', 'series', 'simple', 'const']
const CONSTANTS = ['true', 'false', 'na']
const BUILTINS = [
  'open',
  'high',
  'low',
  'close',
  'volume',
  'hl2',
  'hlc3',
  'ohlc4',
  'hlcc4',
  'time',
  'bar_index',
  'last_bar_index'
]
const NAMESPACES = ['ta', 'math', 'input', 'color', 'plot', 'str', 'array']

const TA: Spec[] = [
  ['sma(source, length)', 'Simple moving average.'],
  ['ema(source, length)', 'Exponential moving average.'],
  ['rma(source, length)', 'Running moving average (used by RSI and ATR).'],
  ['wma(source, length)', 'Weighted moving average.'],
  ['vwma(source, length)', 'Volume-weighted moving average.'],
  ['hma(source, length)', 'Hull moving average.'],
  ['swma(source)', 'Symmetrically weighted moving average (4 bars).'],
  ['alma(series, length, offset, sigma)', 'Arnaud Legoux moving average.'],
  ['rsi(source, length)', 'Relative strength index.'],
  ['macd(source, fastlen, slowlen, siglen)', 'MACD. Returns [macdLine, signalLine, histogram].'],
  ['stoch(source, high, low, length)', 'Stochastic (%K).'],
  ['atr(length)', 'Average true range.'],
  ['tr', 'True range.'],
  ['bb(source, length, mult)', 'Bollinger Bands. Returns [middle, upper, lower].'],
  ['bbw(source, length, mult)', 'Bollinger Bands width.'],
  ['kc(source, length, mult)', 'Keltner channels. Returns [middle, upper, lower].'],
  ['kcw(source, length, mult)', 'Keltner channels width.'],
  ['cci(source, length)', 'Commodity channel index.'],
  ['cmo(source, length)', 'Chande momentum oscillator.'],
  ['mfi(series, length)', 'Money flow index.'],
  ['mom(source, length)', 'Momentum: source - source[length].'],
  ['roc(source, length)', 'Rate of change, in %.'],
  ['tsi(source, short_length, long_length)', 'True strength index.'],
  ['wpr(length)', 'Williams %R.'],
  ['stdev(source, length)', 'Standard deviation.'],
  ['variance(source, length)', 'Variance.'],
  ['dev(source, length)', 'Mean absolute deviation.'],
  ['highest(source, length)', 'Highest value over the last bars.'],
  ['lowest(source, length)', 'Lowest value over the last bars.'],
  ['highestbars(source, length)', 'Offset to the highest value.'],
  ['lowestbars(source, length)', 'Offset to the lowest value.'],
  ['change(source, length)', 'Difference with the value `length` bars ago.'],
  ['cum(source)', 'Cumulative sum.'],
  ['crossover(source1, source2)', 'True when source1 crosses above source2.'],
  ['crossunder(source1, source2)', 'True when source1 crosses below source2.'],
  ['cross(source1, source2)', 'True when the two series cross.'],
  ['rising(source, length)', 'True when the source rose for `length` bars.'],
  ['falling(source, length)', 'True when the source fell for `length` bars.'],
  ['barssince(condition)', 'Bars since the condition was last true.'],
  ['valuewhen(condition, source, occurrence)', 'Value of the source when the condition was true.'],
  ['pivothigh(source, leftbars, rightbars)', 'Pivot high price (or na).'],
  ['pivotlow(source, leftbars, rightbars)', 'Pivot low price (or na).'],
  ['linreg(source, length, offset)', 'Linear regression curve.'],
  ['median(source, length)', 'Median.'],
  ['percentrank(source, length)', 'Percent rank.'],
  ['correlation(source1, source2, length)', 'Correlation coefficient.'],
  ['supertrend(factor, atrPeriod)', 'Supertrend. Returns [value, direction].'],
  ['sar(start, inc, max)', 'Parabolic SAR.'],
  ['dmi(diLength, adxSmoothing)', 'Directional movement index. Returns [plus, minus, adx].'],
  ['vwap', 'Volume-weighted average price.'],
  ['obv', 'On-balance volume.'],
  ['accdist', 'Accumulation / distribution.'],
  ['pvt', 'Price-volume trend.'],
  ['wad', 'Williams accumulation / distribution.']
]
const MATH: Spec[] = [
  ['abs(number)', 'Absolute value.'],
  ['acos(x)', 'Arc cosine.'],
  ['asin(x)', 'Arc sine.'],
  ['atan(x)', 'Arc tangent.'],
  ['avg(a, b)', 'Average of the arguments.'],
  ['ceil(number)', 'Round up.'],
  ['cos(x)', 'Cosine.'],
  ['exp(x)', 'e to the power x.'],
  ['floor(number)', 'Round down.'],
  ['log(x)', 'Natural logarithm.'],
  ['log10(x)', 'Base 10 logarithm.'],
  ['max(a, b)', 'Largest value.'],
  ['min(a, b)', 'Smallest value.'],
  ['pow(base, exponent)', 'Power.'],
  ['random()', 'Random number between 0 and 1.'],
  ['round(number)', 'Round.'],
  ['sign(number)', '-1, 0 or 1.'],
  ['sin(x)', 'Sine.'],
  ['sqrt(number)', 'Square root.'],
  ['sum(source, length)', 'Sum of the last values.'],
  ['tan(x)', 'Tangent.'],
  ['pi', 'The constant pi.'],
  ['e', 'Euler number.']
]
const INPUT: Spec[] = [
  [
    'int(defval, title, minval, maxval, step)',
    'Integer parameter (editable from the chart, matched by title).'
  ],
  ['float(defval, title, minval, maxval, step)', 'Decimal parameter.'],
  ['bool(defval, title)', 'On / off parameter.'],
  ['string(defval, title)', 'Text parameter.'],
  ['source(defval, title)', 'Price source parameter.']
]
const COLOR: Spec[] = [
  ...[
    'red',
    'green',
    'blue',
    'orange',
    'yellow',
    'purple',
    'teal',
    'gray',
    'white',
    'black',
    'aqua',
    'lime',
    'maroon',
    'navy',
    'olive',
    'silver',
    'fuchsia'
  ].map((c): Spec => [c, `Color ${c}.`]),
  ['new(color, transp)', 'Color with transparency (0-100).'],
  ['rgb(red, green, blue, transp)', 'Color from RGB.']
]
const PLOT: Spec[] = [
  ['style_line', 'Draw as a line.'],
  ['style_histogram', 'Draw as a histogram.']
]
const STR: Spec[] = [['tostring(value)', 'Converts a value to text.']]

const MEMBERS: Record<string, Spec[]> = {
  ta: TA,
  math: MATH,
  input: INPUT,
  color: COLOR,
  plot: PLOT,
  str: STR
}

const GLOBAL_FUNCS: Spec[] = [
  [
    'indicator(title, shorttitle, overlay)',
    'Declares the script. overlay=true draws it on the price chart.'
  ],
  ['plot(series, title, color, linewidth, style)', 'Plots a series (line or histogram).'],
  ['nz(source, replacement)', 'Replaces na by a value (0 by default).'],
  ['na(x)', 'True when the value is na.'],
  ['fixnan(source)', 'Replaces na by the previous value.']
]

const PLACEHOLDERS: Record<string, string> = {
  source: 'close',
  series: 'close',
  length: '14',
  high: 'high',
  low: 'low',
  fastlen: '12',
  slowlen: '26',
  siglen: '9',
  mult: '2',
  title: '"Title"',
  defval: '14',
  source1: 'close',
  source2: 'open'
}

function snippetOf(name: string, sig: string): string {
  const open = sig.indexOf('(')
  if (open < 0) return name
  const args = sig
    .slice(open + 1, sig.lastIndexOf(')'))
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean)
  return `${name}(${args.map((a, i) => `\${${i + 1}:${PLACEHOLDERS[a] ?? a}}`).join(', ')})`
}

// The signatures in TypeScript. A series is seen from a script as its value on the current bar: a number.
const PARAM_TYPE: Record<string, string> = {
  title: 'string',
  shorttitle: 'string',
  color: 'string',
  condition: 'boolean',
  overlay: 'boolean',
  value: 'number | string'
}
const RETURNS: Record<string, string> = {
  bool: 'boolean',
  string: 'string',
  tostring: 'string',
  new: 'string',
  rgb: 'string',
  indicator: 'void',
  plot: 'void',
  na: 'boolean',
  supertrend: '[number, number]',
  dmi: '[number, number, number]',
  macd: '[number, number, number]',
  bb: '[number, number, number]',
  kc: '[number, number, number]'
}
function typedSignature(sig: string, constants: string): string {
  const m = /^(\w+)\((.*)\)$/.exec(sig)
  if (!m) return `${sig}: ${constants}`
  const [, name, list] = m
  const own = name === 'bool' ? 'boolean' : name === 'string' ? 'string' : 'number'
  const args = list
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean)
    .map(
      (a) =>
        `${a}: ${a === 'defval' ? own : a === 'color' ? 'string' : (PARAM_TYPE[a] ?? 'number')}`
    )
  const boolean = /^(?:cross|crossover|crossunder|rising|falling)$/.test(name)
  return `${name}(${args.join(', ')}): ${boolean ? 'boolean' : (RETURNS[name] ?? 'number')}`
}
const TS_KEYWORDS = [
  ...[
    'const',
    'let',
    'if',
    'else',
    'for',
    'while',
    'switch',
    'case',
    'break',
    'continue',
    'return'
  ],
  ...['function', 'class', 'interface', 'type', 'readonly', 'as', 'typeof', 'keyof']
]
const TS_TYPES = ['number', 'string', 'boolean', 'unknown', 'void', 'null', 'undefined'].concat([
  'Array',
  'Record',
  'Partial',
  'Map',
  'Set'
])

function itemOf(
  spec: Spec,
  range: monaco.IRange,
  kind: monaco.languages.CompletionItemKind,
  detail = spec[0]
): monaco.languages.CompletionItem {
  const [sig, doc] = spec
  const name = sig.split('(')[0]
  const isFunc = sig.includes('(')
  return {
    label: name,
    kind: isFunc ? monaco.languages.CompletionItemKind.Function : kind,
    detail,
    documentation: doc,
    insertText: snippetOf(name, sig),
    insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    range
  }
}

let registered = false

export function pineThemeName(): string {
  return isLightTheme(document.documentElement.dataset.theme) ? 'pine-light' : 'pine-dark'
}

// Registers the language once and applies the theme of the app
export function registerPine(): void {
  if (!registered) {
    registered = true
    monaco.languages.register({ id: 'pine' })
    monaco.languages.setLanguageConfiguration('pine', {
      comments: { lineComment: '//' },
      brackets: [
        ['(', ')'],
        ['[', ']'],
        ['{', '}']
      ],
      autoClosingPairs: [
        { open: '(', close: ')' },
        { open: '[', close: ']' },
        { open: '"', close: '"', notIn: ['string'] },
        { open: "'", close: "'", notIn: ['string'] }
      ],
      surroundingPairs: [
        { open: '(', close: ')' },
        { open: '[', close: ']' },
        { open: '"', close: '"' },
        { open: "'", close: "'" }
      ]
    })
    monaco.languages.setMonarchTokensProvider('pine', {
      keywords: KEYWORDS,
      types: TYPES,
      constants: CONSTANTS,
      builtins: BUILTINS,
      tokenizer: {
        root: [
          [/\/\/@.*$/, 'annotation'],
          [/\/\/.*$/, 'comment'],
          [/"([^"\\]|\\.)*"/, 'string'],
          [/'([^'\\]|\\.)*'/, 'string'],
          [/#[0-9a-fA-F]{6,8}\b/, 'number'],
          [/\d+\.?\d*([eE][+-]?\d+)?/, 'number'],
          [new RegExp(`\\b(?:${NAMESPACES.join('|')})(?=\\.)`), 'namespace'],
          [
            /[a-zA-Z_]\w*/,
            {
              cases: {
                '@keywords': 'keyword',
                '@types': 'type',
                '@constants': 'constant',
                '@builtins': 'variable.predefined',
                '@default': 'identifier'
              }
            }
          ]
        ]
      }
    })
    const completion: monaco.languages.CompletionItemProvider = {
      triggerCharacters: ['.'],
      provideCompletionItems: (model, position) => {
        const typed = model.getLanguageId() === 'typescript'
        const typeOf = (s: Spec, constants: string): string =>
          typed ? typedSignature(s[0], constants) : s[0]
        const word = model.getWordUntilPosition(position)
        const range: monaco.IRange = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn
        }
        const before = model.getValueInRange({
          startLineNumber: position.lineNumber,
          startColumn: 1,
          endLineNumber: position.lineNumber,
          endColumn: word.startColumn
        })
        const ns = /([A-Za-z_]\w*)\.$/.exec(before)?.[1]
        if (ns) {
          const specs = MEMBERS[ns]
          return {
            suggestions: specs
              ? specs.map((s) =>
                  itemOf(
                    s,
                    range,
                    monaco.languages.CompletionItemKind.Constant,
                    typeOf(s, ns === 'color' || ns === 'plot' ? 'string' : 'number')
                  )
                )
              : []
          }
        }
        const K = monaco.languages.CompletionItemKind
        const types = (typed ? TS_TYPES : TYPES).map((k) => ({
          label: k,
          kind: K.TypeParameter,
          insertText: k,
          range
        }))
        // after « name: », only a type can follow, or a value (the options object): the types come alone
        if (typed && /(?:\b(?:const|let)\s+\w+|[(,]\s*\w+\??|\))\s*:\s*$/.test(before))
          return { suggestions: types }
        return {
          suggestions: [
            ...(typed ? TS_KEYWORDS : KEYWORDS).map((k) => ({
              label: k,
              kind: K.Keyword,
              insertText: k,
              range
            })),
            ...types,
            ...CONSTANTS.map((k) => ({ label: k, kind: K.Constant, insertText: k, range })),
            ...BUILTINS.map((k) => ({
              label: k,
              kind: K.Variable,
              insertText: k,
              detail: typed ? `${k}: number (built-in series)` : 'built-in series',
              range
            })),
            ...NAMESPACES.map((k) => ({ label: k, kind: K.Module, insertText: k, range })),
            ...GLOBAL_FUNCS.map((s) => itemOf(s, range, K.Function, typeOf(s, 'number')))
          ]
        }
      }
    }
    // the same Pine functions for JavaScript and TypeScript scripts (PineTS syntax)
    monaco.languages.registerCompletionItemProvider('pine', completion)
    monaco.languages.registerCompletionItemProvider('javascript', completion)
    monaco.languages.registerCompletionItemProvider('typescript', completion)
    monaco.editor.defineTheme('pine-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'annotation', foreground: 'c586c0' },
        { token: 'namespace', foreground: '4ec9b0' },
        { token: 'variable.predefined', foreground: '9cdcfe' },
        { token: 'constant', foreground: '569cd6' }
      ],
      colors: {}
    })
    monaco.editor.defineTheme('pine-light', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: 'annotation', foreground: 'af00db' },
        { token: 'namespace', foreground: '267f99' },
        { token: 'variable.predefined', foreground: '001080' },
        { token: 'constant', foreground: '0000ff' }
      ],
      colors: {}
    })
  }
  monaco.editor.setTheme(pineThemeName())
}
