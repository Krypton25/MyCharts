import type { ScriptDef } from '../../../shared/indicators'
import type { ChartNative } from '../../../shared/autodraw/chartPatternSetup'
import { PATTERN_CATEGORY } from './patternSuite'

// The five chart pattern drawings, computed by the app (shared/autodraw/chartPatterns.ts, drawn by autoChartRun.ts).
// Their code only declares the inputs, read by title (shared/autodraw/chartPatternSetup.ts): keep the titles of the
// former Pine scripts, so the settings saved with them still apply. The ids are saved in the profiles: never rename.

const TRADE = `early = input.bool(true, 'Forming pattern', inline = 'early', group = 'Breakout', tooltip = 'Shows the pattern as soon as its last swing takes shape, before the pivot length confirms it (dashed, "forming"), with the breakout level, stop and targets it would give')
earlyBars = input.int(2, 'Early pivot bars', minval = 1, maxval = 20, inline = 'early', group = 'Breakout', tooltip = 'Bars after the last swing before a forming pattern is shown. Fewer: earlier, more often wrong')
entry = input.string('Confirmed pattern', 'Entry', options = ['Confirmed pattern', 'Early entry'], group = 'Breakout', tooltip = 'Confirmed pattern: a breakout is taken only once the pivot length confirms the last swing. Early entry: from the bar after that swing, so the breakouts that fail before its confirmation are traded too. Applies to the trades drawn, the results table and the alerts')`
const WAIT = `maxWait = input.int(30, 'Maximum wait (bars)', minval = 1, group = 'Breakout', tooltip = 'A pattern whose breakout has not come within this many bars after its last swing is given up (or as soon as the price passes its invalidation level)')`
const LEVELS = `volConfirm = input.bool(false, 'Breakout volume above its 20-bar average', group = 'Breakout')
targetScale = input.string('Auto', 'Target scale', options = ['Auto', 'Log', 'Linear'], group = 'Trade', tooltip = 'How heights and sloped lines are measured: Log keeps the percentage, Linear keeps the price distance. Auto follows the price axis of the chart, and is Log where no chart is known (alerts)')
t1 = input.float(0.5, 'T1', minval = 0, step = 0.05, inline = 'tgt', group = 'Trade')
t2 = input.float(0, 'T2', minval = 0, step = 0.05, inline = 'tgt', group = 'Trade')
t3 = input.float(1, 'T3', minval = 0, step = 0.05, inline = 'tgt', group = 'Trade', tooltip = 'Targets: the pattern height projected from the breakout level, times each number, nearest first (1 = the full measured move). 0 = auto: the share of patterns that reach the full target in published statistics for that pattern')
stopAtr = input.float(0, 'Stop buffer (ATR)', minval = 0, step = 0.05, group = 'Trade', tooltip = 'The stop sits on the invalidation level of the pattern (head, highest or lowest peak, opposite trendline, flag extreme, handle), pushed this many ATR 14 further')
showTargets = input.bool(true, 'Profit targets', inline = 'lv', group = 'Trade')
showStop = input.bool(true, 'Stop-loss', inline = 'lv', group = 'Trade', tooltip = 'Drawn for the forming and waiting patterns (from the breakout level), for every trade still running and for the latest one. The label lists every step reached: ✓ T1 ✓ T2, then ✕ SL when the stop closed the trade')
pastShown = input.int(20, 'Past shown', minval = 1, maxval = 200, inline = 'past', group = 'Style')
expired = input.bool(true, 'Patterns without breakout', inline = 'past', group = 'Style', tooltip = 'The patterns given up before a breakout, faded')
labelBg = input.bool(true, 'Label background', group = 'Style', tooltip = 'Off: the pattern labels are text only, in their colour')`
const RESULTS = `results = input.bool(false, 'Results table', inline = 'results', group = 'Tables', tooltip = 'How the breakouts of the bars loaded went: per pattern, the share of trades reaching each target before the stop, and the ones still running')
resultsPos = input.string('Top right', 'Results position', options = ['Top right', 'Bottom right', 'Bottom left', 'Top left'], inline = 'results', group = 'Tables')
alNew = input.bool(true, 'New pattern', inline = 'alerts', group = 'Alerts')
alBreak = input.bool(true, 'Breakout', inline = 'alerts', group = 'Alerts')
alTrade = input.bool(true, 'Targets and stop', inline = 'alerts', group = 'Alerts', tooltip = 'What an alert of type Indicator signal made on this drawing (Alerts panel) reports')`
const PIVOT = `len = input.int(5, 'Pivot length', minval = 2, inline = 'piv', group = 'Detection', tooltip = 'Bars on each side of a swing high or low')`

const header = (name: string): string =>
  `//@version=6\nindicator('${name}', shorttitle = '${name}', overlay = true)`

const COMMON = ` Breakout level, stop-loss and three targets on the chart; forming patterns shown before their last swing is confirmed; the label lists the steps reached (✓ T1 ✓ T2 ✕ SL). Options: breakout volume, target scale, targets and stop buffer, results table, alerts (pattern found, breakout, targets and stop).`

const make = (
  id: string,
  name: string,
  native: ChartNative,
  description: string,
  inputs: string
): ScriptDef => ({
  id: `builtin:pat-${id}`,
  name,
  description: description + COMMON,
  code: `${header(name)}\n${inputs}\n`,
  builtin: true,
  category: PATTERN_CATEGORY,
  native
})

export const CHART_PATTERN_SCRIPTS: ScriptDef[] = [
  make(
    'hs',
    'MC Head & Shoulders',
    'chartHs',
    'Head and shoulders tops (bearish) and inverse head and shoulders (bullish) on pivots: left shoulder, head, right shoulder and the neckline through the two troughs (peaks); the breakout is a close beyond the neckline.',
    `${PIVOT}
tolAtr = input.float(1.5, 'Shoulder tolerance (ATR)', minval = 0.25, step = 0.25, inline = 'piv', group = 'Detection')
showTop = input.bool(true, 'Head and shoulders (bearish)', inline = 'show', group = 'Detection')
showBottom = input.bool(true, 'Inverse head and shoulders (bullish)', inline = 'show', group = 'Detection')
${TRADE}
${WAIT}
${LEVELS}
bearColor = input.color(#ef535066, 'Head and shoulders', inline = 'colors', group = 'Style')
bullColor = input.color(#26a69a66, 'Inverse', inline = 'colors', group = 'Style')
${RESULTS}`
  ),
  make(
    'tops',
    'MC Tops & Bottoms',
    'chartTops',
    'Double and triple tops (bearish) and bottoms (bullish): peaks within the tolerance, a trough deep enough (in ATR) and the neckline; the breakout is a close beyond the neckline.',
    `${PIVOT}
tolAtr = input.float(0.75, 'Peak tolerance (ATR)', minval = 0.1, step = 0.05, inline = 'piv', group = 'Detection')
minDepth = input.float(2.0, 'Minimum depth (ATR)', minval = 0.5, step = 0.5, group = 'Detection', tooltip = 'How deep the trough between the peaks must be')
showDouble = input.bool(true, 'Double tops and bottoms', inline = 'show', group = 'Detection')
showTriple = input.bool(true, 'Triple tops and bottoms', inline = 'show', group = 'Detection')
${TRADE}
${WAIT}
${LEVELS}
bearColor = input.color(#ef535066, 'Tops', inline = 'colors', group = 'Style')
bullColor = input.color(#26a69a66, 'Bottoms', inline = 'colors', group = 'Style')
${RESULTS}`
  ),
  make(
    'flags',
    'MC Flags & Pennants',
    'chartFlags',
    'Bull and bear flags (a tight channel against the pole) and pennants (a narrowing range) after a steep pole; the breakout is a close out of the flag, the target the pole height from it.',
    `poleLen = input.int(10, 'Pole: bars looked back from its top', minval = 2, inline = 'pole', group = 'Detection')
poleAtr = input.float(4.0, 'Minimum pole height (ATR)', minval = 1.0, step = 0.5, inline = 'pole', group = 'Detection')
minFlag = input.int(4, 'Flag: minimum bars', minval = 3, inline = 'flag', group = 'Detection')
maxFlag = input.int(20, 'Flag: maximum bars', minval = 4, inline = 'flag', group = 'Detection')
maxRetrace = input.float(50.0, 'Maximum retracement of the pole %', minval = 10, maxval = 90, group = 'Detection')
showBull = input.bool(true, 'Bull flags and pennants', inline = 'show', group = 'Detection')
showBear = input.bool(true, 'Bear flags and pennants', inline = 'show', group = 'Detection')
early = input.bool(true, 'Forming pattern', group = 'Breakout', tooltip = 'Shows the flag still inside its channel (dashed, "forming"), with the breakout level, stop and targets it would give')
${LEVELS}
bullColor = input.color(#26a69a66, 'Bullish', inline = 'colors', group = 'Style')
bearColor = input.color(#ef535066, 'Bearish', inline = 'colors', group = 'Style')
${RESULTS}`
  ),
  make(
    'triangles',
    'MC Triangles & Wedges',
    'chartTriangles',
    'Ascending, descending and symmetrical triangles, rising (bearish) and falling (bullish) wedges, rectangles and broadening formations through the last two pivot highs and lows; the breakout is a close outside the lines, the target the widest height of the pattern. The stop and targets before the breakout are those of the usual side (none for symmetrical triangles, rectangles and broadening formations).',
    `${PIVOT}
flatPct = input.float(1.0, 'Flat side tolerance %', minval = 0.1, step = 0.1, inline = 'piv', group = 'Detection')
showTriangles = input.bool(true, 'Triangles (ascending, descending, symmetrical)', inline = 'show1', group = 'Detection')
showWedges = input.bool(true, 'Wedges (rising, falling)', inline = 'show1', group = 'Detection')
showRect = input.bool(true, 'Rectangles', inline = 'show2', group = 'Detection')
showBroad = input.bool(true, 'Broadening formations', inline = 'show2', group = 'Detection')
${TRADE}
${WAIT}
${LEVELS}
neutralColor = input.color(#2962ff66, 'Triangle and rectangle', inline = 'colors', group = 'Style')
bearColor = input.color(#ef535066, 'Rising wedge', inline = 'colors', group = 'Style')
bullColor = input.color(#26a69a66, 'Falling wedge', inline = 'colors', group = 'Style')
broadColor = input.color(#ff980066, 'Broadening', inline = 'colors', group = 'Style')
${RESULTS}`
  ),
  make(
    'cup',
    'MC Cup & Handle',
    'chartCup',
    'Cups and handles (bullish) and inverse cups and handles (bearish) on pivots: two rims level with each other, a rounded bowl between them, then a shallow handle; the breakout is a close beyond the rim, the target the cup depth from it.',
    `${PIVOT}
rimTol = input.float(1.5, 'Rim tolerance (ATR)', minval = 0.25, step = 0.25, inline = 'piv', group = 'Detection')
minCup = input.int(10, 'Cup: minimum bars', minval = 6, inline = 'bars', group = 'Detection')
maxCup = input.int(200, 'Cup: maximum bars', minval = 20, inline = 'bars', group = 'Detection')
minDepth = input.float(3.0, 'Minimum cup depth (ATR)', minval = 1.0, step = 0.5, inline = 'depth', group = 'Detection')
maxDepthPct = input.float(80.0, 'Maximum cup depth % of the rim', minval = 5, maxval = 90, inline = 'depth', group = 'Detection')
roundPct = input.float(30.0, 'Roundness %', minval = 0, maxval = 90, inline = 'shape', group = 'Detection', tooltip = 'Share of the cup spent in its lower half')
maxHandle = input.float(50.0, 'Handle: maximum retracement %', minval = 10, maxval = 80, inline = 'shape', group = 'Detection', tooltip = 'Of the cup depth')
showCup = input.bool(true, 'Cup and handle (bullish)', inline = 'show', group = 'Detection')
showInv = input.bool(true, 'Inverse cup and handle (bearish)', inline = 'show', group = 'Detection')
${TRADE}
${WAIT}
${LEVELS}
bullColor = input.color(#26a69a66, 'Cup', inline = 'colors', group = 'Style')
bearColor = input.color(#ef535066, 'Inverse cup', inline = 'colors', group = 'Style')
${RESULTS}`
  )
]
