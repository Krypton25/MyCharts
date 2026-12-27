import type { ScriptDef } from '../../../shared/indicators'
import { HARMONIC_TABLE, type HarmonicSpec } from '../../../shared/autodraw/harmonics'
import { acEditable, legTitle, ratioValues, ROW_LEGS } from '../../../shared/autodraw/harmonicSetup'
import { PATTERN_CATEGORY } from './patternSuite'
import { FIB_TIMEFRAMES } from '../../../shared/autodraw/fib'
import type { TextKey } from '../i18n'

// Auto drawings computed by the app (src/shared/autodraw: pure detectors), not by the Pine engine. Their code only
// declares the inputs shown in the settings window; lib/autoDrawRun.ts reads them and draws the result with the
// same lines / labels / boxes as a Pine script. Ids are saved in the profiles: never rename one.

export const AUTO_FIB_ID = 'builtin:pat-autofib'
export const AUTO_HARMONICS_ID = 'builtin:pat-harmonics'
export const AUTO_GAPS_ID = 'builtin:pat-gaps'
export const AUTO_DIVERGENCES_ID = 'builtin:pat-divergences'

// Auto Fib levels, one checkbox each (0 = end of the swing, 1 = its start, above 1: extensions beyond the start)
export const FIB_LEVELS: readonly { ratio: number; on: boolean }[] = [
  { ratio: 0, on: true },
  { ratio: 0.236, on: true },
  { ratio: 0.382, on: true },
  { ratio: 0.5, on: true },
  { ratio: 0.618, on: true },
  { ratio: 0.65, on: true },
  { ratio: 0.786, on: true },
  { ratio: 0.886, on: false },
  { ratio: 1, on: true },
  { ratio: 1.13, on: false },
  { ratio: 1.272, on: true },
  { ratio: 1.618, on: true },
  { ratio: 2, on: false },
  { ratio: 2.618, on: true },
  { ratio: 3.618, on: false },
  { ratio: 4.618, on: false }
]
const FIB_PER_ROW = 4
const HTF_OPTIONS = ['Auto', ...FIB_TIMEFRAMES].map((x) => `'${x}'`).join(', ')

// Rows of the "Patterns (perfect values)" group (shared/autodraw/harmonicSetup.ts reads them back by title).
// For Shark, XB follows from AC, BD and XC (XB = XC / (BD·AC − XC·AC + XC) when XA = 1): of the 8 mixes, the 6
// with an XB inside 0.382-0.618 can happen; the 2 others never match.
export const HARMONIC_GROUP = 'Patterns (perfect values)'

function harmonicRowCode(spec: HarmonicSpec): string {
  const dOfXc = spec.dOfXc === true
  const at = `inline = '${spec.id}', group = '${HARMONIC_GROUP}'`
  const legs = ROW_LEGS.filter((l) => l !== 'bc' || acEditable(spec))
  const tip = acEditable(spec)
    ? 'XB = AB / XA, 0 = any value of 0.382-0.618: it follows from AC, BD and XC. Each leg accepts its value or the one after "or" (0 = no second value). XC = CD / XC leg. Each ratio is matched within the tolerance.'
    : `XB = AB / XA. AC is a wide range (0.382-0.886) that matters little: it is not set here. ${dOfXc ? 'XC = CD / XC leg. ' : ''}0 = any value of the fair range${ratioValues(spec.perfect.cd).length > 1 ? ', or no second BD value' : ''}. Each ratio is matched within the tolerance.`
  const fields = legs.flatMap((l) =>
    ratioValues(spec.perfect[l]).map((v, i) => ({
      name: `${l}${i}_${spec.id}`,
      title: i === 0 ? legTitle(l, dOfXc) : 'or',
      v
    }))
  )
  return [
    `p_${spec.id} = input.bool(true, '${spec.name}', ${at})`,
    ...fields.map(
      (f, i) =>
        `${f.name} = input.float(${f.v}, '${f.title}', minval = 0, step = 0.001, ${at}${i === fields.length - 1 ? `, tooltip = '${tip}'` : ''})`
    )
  ].join('\n')
}

const AUTO_FIB: ScriptDef = {
  id: AUTO_FIB_ID,
  name: 'MC Auto Fib',
  description:
    'Fibonacci retracement of the latest major swing (pivots of the chosen length), and one on the latest swing of one or two higher timeframes of your choice, built from the chart bars (Auto: 1m to 5m and 15m, 5m to 30m and 1h, 15m to 1h and 4h, 1h to 1d and 1w...). Levels and extensions are typed as lists. Ratios follow the price axis (log or linear). Computed by the app: the code only declares the settings.',
  code: `//@version=6
indicator('MC Auto Fib', shorttitle = 'MC Auto Fib', overlay = true)
showSwing = input.bool(true, 'Latest swing', inline = 'swing', group = 'Detection')
live = input.bool(true, 'Leg in progress', inline = 'swing', group = 'Detection', tooltip = 'From the last swing to the extreme reached since, instead of the last complete swing')
len = input.int(8, 'Pivot length', minval = 2, maxval = 200, inline = 'swing', group = 'Detection', tooltip = 'Bars on each side of a swing high or low')
showMacro = input.bool(true, 'Higher timeframe swing', inline = 'htf', group = 'Detection')
htf = input.string('Auto', 'Timeframe', options = [${HTF_OPTIONS}], inline = 'htf2', group = 'Detection', tooltip = 'Auto: 1m to 5m, 5m to 30m, 15m to 1h, 1h to 1d, 4h to 1d, 1d to 1w, 1w to 1M; others: at least 4 times the chart timeframe. Must be longer than the chart timeframe. Built from the bars loaded on the chart.')
htfLen = input.int(5, 'HTF pivot length', minval = 2, maxval = 50, inline = 'htf2', group = 'Detection', tooltip = 'Pivot length on the higher timeframe')
showMacro2 = input.bool(false, 'Second higher timeframe swing', inline = 'htf3', group = 'Detection')
htf2 = input.string('Auto', 'Timeframe 2', options = [${HTF_OPTIONS}], inline = 'htf4', group = 'Detection', tooltip = 'Auto: 1m to 15m, 5m to 1h, 15m to 4h, 1h to 1w, 4h to 2d, 1d to 14d, 1w to 3M; others: at least 8 times the chart timeframe. Must be longer than the chart timeframe. Built from the bars loaded on the chart.')
htfLen2 = input.int(5, 'HTF pivot length 2', minval = 2, maxval = 50, inline = 'htf4', group = 'Detection', tooltip = 'Pivot length on the second higher timeframe')
scale = input.string('Auto', 'Ratio scale', options = ['Auto', 'Log', 'Linear'], group = 'Detection', tooltip = 'Auto follows the price axis of the chart')
showPrices = input.bool(true, 'Prices next to the levels', inline = 'text', group = 'Style')
showSwingLine = input.bool(true, 'Swing line', inline = 'text', group = 'Style')
labelBg = input.bool(false, 'Label background', inline = 'text', group = 'Style', tooltip = 'Off: the level labels are text only, in the colour of their swing')
swingColor = input.color(#2962ff66, 'Swing', inline = 'colors', group = 'Style')
macroColor = input.color(#ff980066, 'Higher timeframe', inline = 'colors', group = 'Style')
macroColor2 = input.color(#ab47bc66, 'Higher timeframe 2', inline = 'colors', group = 'Style')
${FIB_LEVELS.map((l, i) => `fib${i} = input.bool(${l.on}, '${l.ratio}', group = 'Levels', inline = 'fib${Math.floor(i / FIB_PER_ROW)}')`).join('\n')}
customOn = input.bool(false, 'Custom', group = 'Levels', inline = 'fibCustom', tooltip = 'Other levels, separated by commas: above 1 beyond the start of the swing, below 0 beyond its end')
custom = input.string('', 'Custom levels', group = 'Levels', inline = 'fibCustom')
`,
  builtin: true,
  category: PATTERN_CATEGORY,
  native: 'autoFib'
}

const AUTO_HARMONICS: ScriptDef = {
  id: AUTO_HARMONICS_ID,
  name: 'MC Auto Harmonics',
  description: `Finds harmonic patterns on the swings (pivots of the chosen length): ${HARMONIC_TABLE.map((s) => s.name).join(', ')}. The five points may skip smaller swings between them (Swings memory). Past patterns of the history are drawn X-A-B-C-D with their name (★ Perfect inside the perfect ones) and the ratios on their legs; the pattern still forming is shown as soon as X, A, B and C are confirmed, with the zone where D is expected for each pattern that fits (PRZ: the D ratio of XA, or XC, against the CD extension of BC). A zone goes away once the price trades through it or back beyond C. Two grades: perfect (the exact ratios, highlighted, with their own narrower D zones) and fair (wider ranges). Time symmetry drops the patterns whose CD leg lasts far longer or shorter than AB. Completed patterns are followed after D: three profit targets (retracements of A-D or C-D, 0.382, 0.618 and 0.786 by default) and a stop-loss (per pattern, or a ratio of XA or A-D of your own); each level ends where the price reached it, a stopped pattern is faded, and the label says how far the trade went. The levels are drawn for every trade still running and for the latest pattern. A reversal candle (engulfing, pin bar) in the D zone or right after D is marked with an arrow. The results table replays every D zone touched in the history, failed D included (T1, T2, T3 reached before the stop), fair zones and perfect zones. An alert of type Indicator signal on this drawing reports new patterns, a D zone entered, a reversal there, targets and stops. Ratios: one table shared with the harmonic drawing tools. Computed by the app: the code only declares the settings.`,
  code: `//@version=6
indicator('MC Auto Harmonics', shorttitle = 'MC Auto Harmonics', overlay = true)
scale = input.string('Both', 'Ratio scale', options = ['Auto', 'Log', 'Linear', 'Both'], inline = 'scale', group = 'Detection', tooltip = 'Auto follows the price axis of the chart. Both looks in log and linear price: a pattern found in either is drawn (the perfect fit, else the log one)')
tol = input.float(5, 'Tolerance %', minval = 0, maxval = 25, step = 0.5, inline = 'scale', group = 'Detection', tooltip = 'How far each ratio may be from its value (or from the ends of its range)')
len = input.int(5, 'Pivot length', minval = 2, maxval = 100, inline = 'pivot', group = 'Detection', tooltip = 'Bars on each side of a swing high or low')
maxShown = input.int(30, 'Past shown', minval = 1, maxval = 200, inline = 'pivot', group = 'Detection', tooltip = 'How many past patterns are drawn: the latest ones')
skipMinor = input.bool(true, 'Skip minor swings', inline = 'span', group = 'Detection', tooltip = 'On: X, A, B, C and D need not follow each other: smaller swings may lie between them, as long as each point stays the highest high or the lowest low between its neighbours. Off: five swings in a row only')
span = input.int(30, 'Swings memory', minval = 5, maxval = 100, inline = 'span', group = 'Detection', tooltip = 'With Skip minor swings: how many swings back from D the search for X goes, D and the skipped swings included (5 = five swings in a row). It limits how wide one pattern can be, not how much of the history is searched nor how many patterns are kept')
cBars = input.int(3, 'C confirmation bars', minval = 1, maxval = 100, group = 'Detection', tooltip = 'Forming pattern: C is taken once this many bars closed after it without going beyond it (shown as C?), before it is a full swing. At or above the pivot length: C waits for the full swing')
sym = input.bool(true, 'Time symmetry', inline = 'sym', group = 'Detection')
symMax = input.float(3, 'Max CD/AB time', minval = 1, maxval = 20, step = 0.5, inline = 'sym', group = 'Detection', tooltip = 'The CD leg must last between 1/x and x times the bars of AB: drops the lopsided patterns (a long run of minor swings in one leg)')
history = input.bool(true, 'Past patterns', inline = 'show', group = 'Detection')
forming = input.bool(true, 'Forming pattern + D zone', inline = 'show', group = 'Detection', tooltip = 'Once X, A, B and C are confirmed: the zone where D is expected for each pattern that fits')
perfectOnly = input.bool(false, 'Perfect only', inline = 'show', group = 'Detection', tooltip = 'Only the patterns that fit the perfect ratios (else the fair ranges too)')
showRatios = input.bool(true, 'Ratios on the legs', inline = 'text', group = 'Style')
labelBg = input.bool(true, 'Label background', inline = 'text', group = 'Style', tooltip = 'Off: the pattern name at D is text only, in the pattern colour')
fillShape = input.bool(true, 'Fill the triangles', inline = 'shape', group = 'Style', tooltip = 'Fills X-A-B and B-C-D in the pattern colour (X-A-B only while the pattern is forming)')
bullColor = input.color(#26a69a80, 'Bullish', inline = 'colors', group = 'Style')
bearColor = input.color(#ef535033, 'Bearish', inline = 'colors', group = 'Style')
perfectColor = input.color(#f5a40033, 'Perfect', inline = 'colors', group = 'Style', tooltip = 'Perfect patterns: outline, star and their own D zones')
targets = input.bool(true, 'Profit targets', inline = 'tgt', group = 'Trade')
tgtFrom = input.string('A-D', 'Retracement of', options = ['A-D', 'C-D'], inline = 'tgt', group = 'Trade')
t1 = input.float(0.382, 'T1', minval = 0, step = 0.001, inline = 'tgt', group = 'Trade')
t2 = input.float(0.618, 'T2', minval = 0, step = 0.001, inline = 'tgt', group = 'Trade')
t3 = input.float(0.786, 'T3', minval = 0, step = 0.001, inline = 'tgt', group = 'Trade', tooltip = 'Dotted levels from D, retracements of A-D (or C-D): 1 = back to A (or C). 0 = that target is off; the last one is the full target (thicker) where the trade ends. A level ends where the price reached it. Drawn for every pattern still running and for the latest one; the label lists every step reached: ✓ T1 ✓ T2, then ✕ SL when the stop closed the trade')
stopLoss = input.bool(true, 'Stop-loss', inline = 'sl', group = 'Trade')
slLeg = input.string('XA', 'Extension of', options = ['XA', 'A-D'], inline = 'sl', group = 'Trade')
slRatio = input.float(0, 'Stop ratio', minval = 0, step = 0.001, inline = 'sl', group = 'Trade', tooltip = 'Dashed level beyond D. XA: that ratio of XA from A (of XC for Shark and Cypher; 1 = X), at least 0.13 beyond D. A-D: that much of A-D beyond D (0.13, 0.272...). 0 = each pattern its own: Gartley and Cypher at X, Bat 1.13, Alt Bat and Shark 1.272, Butterfly 1.414, Crab, Deep Crab and Deep Butterfly 1.902 of XA. Once reached, the pattern is faded and its levels end there')
dynamic = input.bool(true, 'Dynamic targets', inline = 'trade', group = 'Trade', tooltip = 'On: a price deeper than D moves the targets with it (measured from the new low or high), until the price has gone halfway to the first target. Off: always from the pattern D')
deep = input.bool(true, 'Deep 1.618 level', inline = 'trade', group = 'Trade', tooltip = 'Patterns whose D lies before 1.618 (Gartley, Bat, Alt Bat, Shark, Cypher): a thick dashed level at 1.618 of XA (of XC for Shark and Cypher), where a failed D often completes. Drawn with the other levels, and after a stop until the price reaches it')
reversal = input.bool(true, 'Reversal candle', inline = 'trade', group = 'Trade', tooltip = 'Marks the first engulfing or pin bar turning the way of the pattern: in the D zone of the forming pattern, and within the pivot length after D for the completed ones')
ratioTable = input.string('Off', 'Ratio table', options = ['Off', 'Perfect', 'Fair'], inline = 'table', group = 'Tables', tooltip = 'A table of the ticked patterns: XB, AC, BD and XD (or XC) with your perfect values or the fair ranges, and the stop')
tablePos = input.string('Bottom right', 'Table position', options = ['Top right', 'Bottom right', 'Bottom left', 'Top left'], inline = 'table', group = 'Tables')
results = input.bool(false, 'Results table', inline = 'results', group = 'Tables', tooltip = 'Backtest of the D zones over the bars loaded. Blind entry: a limit order in each projected D zone (Entry: near edge or middle), filled as soon as the price reaches it, without confluence and without waiting for D to be confirmed as a pivot; failed D included. For each pattern, fair zones then ★ perfect zones: the share that reached T1, T2 and T3 before the stop, of the trades decided. Stop first when one bar touches both; on the fill bar only the stop counts. Hover ⓘ Backtest logic in the table for the details')
resultsPos = input.string('Top right', 'Results position', options = ['Top right', 'Bottom right', 'Bottom left', 'Top left'], inline = 'results', group = 'Tables')
resultsN = input.int(500, 'Zones counted', minval = 100, maxval = 5000, inline = 'results2', group = 'Tables', tooltip = 'The latest ones (all the history loaded when there are fewer). Load more history for a bigger sample')
entry = input.string('Zone edge', 'Entry', options = ['Zone edge', 'Zone middle'], inline = 'results2', group = 'Tables', tooltip = 'Where the limit order of each zone sits: the near edge (filled at the first touch) or the middle of the zone')
timing = input.string('D zone, confirmed C', 'Pattern entry', options = ['D zone, early C', 'D zone, confirmed C', 'Confirmed D'], group = 'Tables', tooltip = 'When the Results table enters, earliest first. D zone, early C: a limit order in the D zone as soon as C takes shape (C confirmation bars after it). D zone, confirmed C: the same order once C is a confirmed pivot (Pivot length bars after it). Confirmed D: at the close of the bar that confirms D as a pivot')
alNew = input.bool(true, 'New pattern', inline = 'alerts', group = 'Alerts')
alZone = input.bool(true, 'Entering D zone', inline = 'alerts', group = 'Alerts')
alRev = input.bool(true, 'Reversal in D zone', inline = 'alerts', group = 'Alerts')
alTrade = input.bool(true, 'Targets and stop', inline = 'alerts', group = 'Alerts', tooltip = 'What an alert of type Indicator signal made on this drawing (Alerts panel) reports. In alerts, Ratio scale Auto counts as Both')
${HARMONIC_TABLE.map(harmonicRowCode).join('\n')}
`,
  builtin: true,
  category: PATTERN_CATEGORY,
  native: 'autoHarmonics'
}

const AUTO_GAPS: ScriptDef = {
  id: AUTO_GAPS_ID,
  name: 'MC Auto Gaps',
  description:
    'Fair value gaps (three-candle imbalance: the high two bars back below the low of the bar, or the low above its high) and real gaps between two candles (low above the previous high, or open away from the previous close), drawn as zones running right until the price fills them. Options: gaps measured from the previous wick or close, filled when crossed or touched, partly filled zones shrunk to their part not reached yet, show the filled ones. Filters: minimum size in % and in ATR, displacement (strong middle candle), how many of the latest per kind and direction. Computed by the app: the code only declares the settings.',
  code: `//@version=6
indicator('MC Auto Gaps', shorttitle = 'MC Auto Gaps', overlay = true)
showFvg = input.bool(true, 'Fair value gaps', inline = 'show', group = 'Detection')
showGaps = input.bool(true, 'Gaps between candles', inline = 'show', group = 'Detection')
gapType = input.string('Previous wick', 'Gap measured from', options = ['Previous wick', 'Previous close'], inline = 'rule', group = 'Detection', tooltip = 'Previous wick: low above the previous high (or high below the previous low). Previous close: open away from the previous close (session gaps of stocks; a 24/7 crypto market opens at the previous close and has almost none)')
fillRule = input.string('Fully filled', 'Filled when', options = ['Fully filled', 'Touched'], inline = 'rule', group = 'Detection')
shrink = input.bool(true, 'Shrink when partly filled', group = 'Detection', tooltip = 'An open zone keeps only the part the price has not reached yet')
minPct = input.float(0.1, 'Minimum size %', minval = 0, step = 0.05, group = 'Filters', tooltip = 'Of the price, for both kinds')
minAtr = input.float(0.3, 'FVG min. size (× ATR)', minval = 0, step = 0.1, inline = 'atr', group = 'Filters', tooltip = 'In ATR 14. 0 = off. Follows the volatility of each symbol and timeframe: 0.3 to 0.5 keeps the clear ones')
displacement = input.float(0.8, 'Displacement (× ATR)', minval = 0, step = 0.1, inline = 'atr', group = 'Filters', tooltip = 'FVG displacement. 0 = off. Keeps the gaps left by a strong candle: the middle candle body must reach this many ATR 14 (1 to 1.5 is typical)')
maxFvg = input.int(15, 'FVGs shown', minval = 1, maxval = 500, inline = 'max', group = 'Filters')
maxGaps = input.int(15, 'Gaps shown', minval = 1, maxval = 500, inline = 'max', group = 'Filters', tooltip = 'Per direction: the latest ones')
showFilled = input.bool(false, 'Show filled zones', inline = 'text', group = 'Style')
showText = input.bool(true, 'Labels in the zones', inline = 'text', group = 'Style')
bullFvg = input.color(#26a69a66, 'Bullish FVG', inline = 'colors', group = 'Style')
bearFvg = input.color(#ef535066, 'Bearish FVG', inline = 'colors', group = 'Style')
bullGap = input.color(#2962ff66, 'Gap up', inline = 'colors', group = 'Style')
bearGap = input.color(#ff98004d, 'Gap down', inline = 'colors', group = 'Style')
`,
  builtin: true,
  category: PATTERN_CATEGORY,
  native: 'autoGaps'
}

// The oscillators of the Divergences tab of the Patterns backtest (shared/backtestSettings.ts DIV_OSCILLATORS), read by
// title in autoDivergences.ts
const AUTO_DIVERGENCES: ScriptDef = {
  id: AUTO_DIVERGENCES_ID,
  name: 'MC Divergences',
  description:
    'Divergences between the price and one or several oscillators (RSI, MACD histogram or signal line, stochastic, CCI, MFI, momentum, OBV, momentum wave), labelled on the price: the oscillators that diverge, then the kind. Two swing lows (bullish) or highs (bearish) in a row, at most 60 bars apart. Regular: the price goes further while the oscillator does not. Hidden: the oscillator goes further while the price does not. Same rules as the Divergences tab of the Patterns backtest panel, with the same settings. The label sits on the second swing, which is only known some bars later (Pivot bars, or 2 with the early entry): the label detail gives that bar. When a further swing takes its place later, the divergence stays, pale and crossed (✕). Computed by the app: the code only declares the settings.',
  code: `//@version=6
indicator('MC Divergences', shorttitle = 'MC Divergences', overlay = true)
useRsi = input.bool(true, 'RSI', inline = 'rsi', group = 'Sources')
rsiLen = input.int(14, 'RSI length', minval = 2, maxval = 200, inline = 'rsi', group = 'Sources')
useRsi2 = input.bool(false, 'Second RSI', inline = 'rsi2', group = 'Sources')
rsi2Len = input.int(7, 'Second RSI length', minval = 2, maxval = 200, inline = 'rsi2', group = 'Sources', tooltip = 'Another length read at the same time (RSI 7 with RSI 14)')
useHist = input.bool(true, 'MACD histogram', inline = 'macd', group = 'Sources')
useSignal = input.bool(false, 'MACD signal line', inline = 'macd', group = 'Sources', tooltip = 'MACD 12/26/9')
useStoch = input.bool(false, 'Stochastic', inline = 'stoch', group = 'Sources')
stochLen = input.int(14, 'Stochastic length', minval = 2, maxval = 200, inline = 'stoch', group = 'Sources', tooltip = '%K smoothed over 3 bars')
useCci = input.bool(false, 'CCI', inline = 'cci', group = 'Sources')
cciLen = input.int(20, 'CCI length', minval = 2, maxval = 200, inline = 'cci', group = 'Sources')
useMfi = input.bool(false, 'MFI', inline = 'mfi', group = 'Sources')
mfiLen = input.int(14, 'MFI length', minval = 2, maxval = 200, inline = 'mfi', group = 'Sources')
useMom = input.bool(false, 'Momentum', inline = 'mom', group = 'Sources')
momLen = input.int(10, 'Momentum length', minval = 2, maxval = 200, inline = 'mom', group = 'Sources')
useObv = input.bool(false, 'OBV', inline = 'obv', group = 'Sources')
useWave = input.bool(false, 'Momentum wave', inline = 'obv', group = 'Sources', tooltip = 'NS Momentum Wave with its default lengths (10 / 21). Close to the RSI and the MACD: more than half of its divergences also show on the RSI, so it is not an independent confirmation')
pivot = input.int(5, 'Pivot bars', minval = 2, maxval = 50, group = 'Detection', tooltip = 'Bars on each side of a swing high or low')
entry = input.string('Confirmed pattern', 'Entry', options = ['Confirmed pattern', 'Early entry'], group = 'Detection', tooltip = 'Confirmed pattern: the second swing is confirmed by the pivot bars after it. Early entry: 2 bars after that swing, so more of them fail (Failed divergences)')
minSources = input.int(1, 'Sources needed', minval = 1, maxval = 10, group = 'Detection', tooltip = 'Only the divergences that at least this many ticked sources show on the same two swings')
minGap = input.float(0, 'Minimum gap', minval = 0, maxval = 5, step = 0.1, group = 'Detection', tooltip = 'Keeps the clearest divergences: how much an oscillator must differ between the two swings, in standard deviations of its last 100 values, so one number fits them all. 0 = no filter, 1 = clear ones only. The detail of each label gives its gap. Same setting as Min gap in the Patterns backtest')
fadeTrend = input.bool(true, 'Fade against a strong trend', inline = 'trend', group = 'Detection', tooltip = 'Fades the divergences that go against a strong trend, their text in grey: ADX 14 at this value or more and the trend the other way, at the close where the divergence becomes known. They stay on the chart. Skip vs ADX in the Patterns backtest leaves out the same ones')
trendAdx = input.int(25, 'Strong trend ADX', minval = 1, maxval = 100, inline = 'trend', group = 'Detection')
showBull = input.bool(true, 'Bullish divergence', inline = 'bull', group = 'Style')
bullColor = input.color(#26a69a, 'Bullish color', inline = 'bull', group = 'Style')
showHidBull = input.bool(true, 'Hidden bullish divergence', inline = 'hbull', group = 'Style')
hidBullColor = input.color(#1895bf99, 'Hidden bullish color', inline = 'hbull', group = 'Style')
showBear = input.bool(true, 'Bearish divergence', inline = 'bear', group = 'Style')
bearColor = input.color(#ef5350, 'Bearish color', inline = 'bear', group = 'Style')
showHidBear = input.bool(true, 'Hidden bearish divergence', inline = 'hbear', group = 'Style')
hidBearColor = input.color(#e6803799, 'Hidden bearish color', inline = 'hbear', group = 'Style')
showLines = input.bool(true, 'Line between the two swings', group = 'Style', tooltip = 'Solid: regular. Dashed: hidden')
labelStyle = input.string('Text', 'Labels', options = ['Text', 'Symbols'], inline = 'text', group = 'Style', tooltip = 'Symbols: no text, a chevron pointing at the bar that grows with the number of sources that diverge at the same time (1 to 5 and more). Thick: regular. Thin: hidden. Thin with a bar at its tip: failed. ˄ under the bar: bullish. ˅ above it: bearish. The detail of each one still says which sources')
labelBg = input.bool(true, 'Label background', inline = 'text', group = 'Style', tooltip = 'Off: the labels are text only, in their colour')
maxShown = input.int(50, 'Past shown', minval = 1, maxval = 500, inline = 'past', group = 'Style')
showFailed = input.bool(true, 'Failed divergences', inline = 'past', group = 'Style', tooltip = 'Past shown: the latest ones that hold. Failed divergences: the ones whose second swing was then passed by a further one, over the same bars. Pale, crossed (✕), with a dotted line and no background; the Patterns backtest counts them, as they looked valid when they appeared')
`,
  builtin: true,
  category: PATTERN_CATEGORY,
  native: 'autoDivergences'
}

export const AUTO_DRAW_SCRIPTS: ScriptDef[] = [
  AUTO_FIB,
  AUTO_HARMONICS,
  AUTO_GAPS,
  AUTO_DIVERGENCES
]

// Everything the top bar's Auto drawings button can switch on, in menu order: the app's own detectors and the
// pattern scripts. `label` is the menu text (i18n key).
export const AUTO_DRAWINGS: { scriptId: string; label: TextKey }[] = [
  { scriptId: AUTO_FIB_ID, label: 'autoDrawFib' },
  { scriptId: AUTO_HARMONICS_ID, label: 'autoDrawHarmonics' },
  { scriptId: AUTO_GAPS_ID, label: 'autoDrawGaps' },
  { scriptId: AUTO_DIVERGENCES_ID, label: 'autoDrawDivergences' },
  { scriptId: 'builtin:pat-hs', label: 'autoDrawHs' },
  { scriptId: 'builtin:pat-tops', label: 'autoDrawTops' },
  { scriptId: 'builtin:pat-triangles', label: 'autoDrawTriangles' },
  { scriptId: 'builtin:pat-flags', label: 'autoDrawFlags' },
  { scriptId: 'builtin:pat-cup', label: 'autoDrawCup' },
  { scriptId: 'builtin:pat-candles', label: 'autoDrawCandles' }
]

// Ticked the first time (a new profile): harmonics, gaps (FVG) and divergences
export const AUTO_DRAWINGS_DEFAULT = [AUTO_HARMONICS_ID, AUTO_GAPS_ID, AUTO_DIVERGENCES_ID]
