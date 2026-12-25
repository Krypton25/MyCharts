import type { ScriptDef } from '../../../shared/indicators'

// Candlestick patterns labelled on the bars, in Pine (MC Candles). The chart patterns are drawings computed by the
// app: autoChartScripts.ts. Built from tools/patterns/candles.pine by tools/patterns/build.py.
// An id is saved in the profiles (indicators on the chart, favorites): never rename an existing one.

export const PATTERN_CATEGORY = 'MyCharts Patterns'

const make = (id: string, name: string, description: string, code: string): ScriptDef => ({
  id: `builtin:pat-${id}`,
  name,
  description,
  code,
  builtin: true,
  category: PATTERN_CATEGORY
})

export const PATTERN_SCRIPTS: ScriptDef[] = [
  make(
    'candles',
    'MC Candles',
    'Finds the classic candlestick patterns and labels them on the bar, grouped by type: bullish reversal (hammer, engulfing, morning star...), bearish reversal (shooting star, dark cloud cover, evening star...), continuation (three methods, windows, tasuki gaps, marubozu) and indecision (doji, spinning top). Reversals need a trend to reverse (SMA50 by default). Alerts for each family. Short codes: H hammer, IH inverted hammer, BE engulfing, PL piercing line, DCC dark cloud cover, MS/ES morning/evening star, MDS/EDS doji star, BH/BHC harami (cross), 3WS/3BC three white soldiers/black crows, TB/TT tweezer bottom/top, DD/GD dragonfly/gravestone doji, BK kicker, BAB abandoned baby, HM hanging man, SS shooting star, R3M/F3M rising/falling three methods, RW/FW rising/falling window, UTG/DTG tasuki gap, WM/BM marubozu, D doji, ST spinning top.',
    `//@version=6
indicator('MC Candles', shorttitle = 'MC Candles', overlay = true, max_labels_count = 500)
trendRule = input.string('SMA50', 'Detect trend based on', options = ['SMA50', 'SMA50, SMA200', 'No detection'], group = 'Detection')
showBullRev = input.bool(true, 'Bullish reversal', inline = 'rev', group = 'Detection')
bullColor = input.color(#26a69a66, ' ', inline = 'rev', group = 'Detection')
showBearRev = input.bool(true, 'Bearish reversal', inline = 'rev', group = 'Detection')
bearColor = input.color(#ef535066, ' ', inline = 'rev', group = 'Detection')
showCont = input.bool(true, 'Continuation', inline = 'other', group = 'Detection')
contColor = input.color(#2962ff66, ' ', inline = 'other', group = 'Detection')
showIndec = input.bool(false, 'Indecision', inline = 'other', group = 'Detection')
indecColor = input.color(#787b8666, ' ', inline = 'other', group = 'Detection', tooltip = 'The box after each family is its colour')
fullNames = input.bool(true, 'Full names (else short codes)', inline = 'text', group = 'Style')
labelBg = input.bool(true, 'Label background', inline = 'text', group = 'Style', tooltip = 'Off: the pattern labels are text only, in their colour')

// Candle anatomy
body = math.abs(close - open)
rng = high - low
upper = high - math.max(open, close)
lower = math.min(open, close) - low
bodyAvg = ta.ema(body, 14)
green = close > open
red = close < open
longBody = body > bodyAvg
smallBody = body < bodyAvg
doji = rng > 0 and body <= rng * 0.05
mid1 = (open[1] + close[1]) / 2
mid2 = (open[2] + close[2]) / 2
tol = bodyAvg * 0.05

// Trend before the pattern (reversals need one to reverse)
sma50 = ta.sma(close, 50)
sma200 = ta.sma(close, 200)
upTrend = trendRule == 'No detection' ? true : trendRule == 'SMA50' ? close[1] > sma50[1] : close[1] > sma50[1] and sma50[1] > sma200[1]
downTrend = trendRule == 'No detection' ? true : trendRule == 'SMA50' ? close[1] < sma50[1] : close[1] < sma50[1] and sma50[1] < sma200[1]

// Bullish reversal
hammer = downTrend and smallBody and body > 0 and lower >= 2 * body and upper <= body * 0.5
invHammer = downTrend and smallBody and body > 0 and upper >= 2 * body and lower <= body * 0.5
bullEngulf = downTrend and red[1] and smallBody[1] and green and longBody and close >= open[1] and open <= close[1] and body > body[1]
piercing = downTrend and red[1] and longBody[1] and green and open <= close[1] and close > mid1 and close < open[1]
morningStar = downTrend and red[2] and longBody[2] and smallBody[1] and not doji[1] and math.max(open[1], close[1]) <= close[2] + tol and green and close > mid2
morningDoji = downTrend and red[2] and longBody[2] and doji[1] and math.max(open[1], close[1]) <= close[2] + tol and green and close > mid2
bullHarami = downTrend and red[1] and longBody[1] and green and smallBody and not doji and close <= open[1] and open >= close[1]
bullHaramiX = downTrend and red[1] and longBody[1] and doji and high <= open[1] and low >= close[1]
soldiers = green and green[1] and green[2] and longBody and longBody[1] and longBody[2] and close > close[1] and close[1] > close[2] and open > open[1] and open < close[1] and open[1] > open[2] and open[1] < close[2] and upper < body * 0.3 and upper[1] < body[1] * 0.3
tweezerBottom = downTrend and red[1] and green and math.abs(low - low[1]) <= tol and longBody[1]
dragonfly = downTrend and doji and upper <= rng * 0.1 and lower >= rng * 0.6
bullKicker = red[1] and longBody[1] and green and longBody and open > open[1]
bullBaby = downTrend and red[2] and doji[1] and high[1] < low[2] and green and low > high[1]

// Bearish reversal
hangingMan = upTrend and smallBody and body > 0 and lower >= 2 * body and upper <= body * 0.5
shootingStar = upTrend and smallBody and body > 0 and upper >= 2 * body and lower <= body * 0.5
bearEngulf = upTrend and green[1] and smallBody[1] and red and longBody and close <= open[1] and open >= close[1] and body > body[1]
darkCloud = upTrend and green[1] and longBody[1] and red and open >= close[1] and close < mid1 and close > open[1]
eveningStar = upTrend and green[2] and longBody[2] and smallBody[1] and not doji[1] and math.min(open[1], close[1]) >= close[2] - tol and red and close < mid2
eveningDoji = upTrend and green[2] and longBody[2] and doji[1] and math.min(open[1], close[1]) >= close[2] - tol and red and close < mid2
bearHarami = upTrend and green[1] and longBody[1] and red and smallBody and not doji and close >= open[1] and open <= close[1]
bearHaramiX = upTrend and green[1] and longBody[1] and doji and high <= close[1] and low >= open[1]
crows = red and red[1] and red[2] and longBody and longBody[1] and longBody[2] and close < close[1] and close[1] < close[2] and open < open[1] and open > close[1] and open[1] < open[2] and open[1] > close[2] and lower < body * 0.3 and lower[1] < body[1] * 0.3
tweezerTop = upTrend and green[1] and red and math.abs(high - high[1]) <= tol and longBody[1]
gravestone = upTrend and doji and lower <= rng * 0.1 and upper >= rng * 0.6
bearKicker = green[1] and longBody[1] and red and longBody and open < open[1]
bearBaby = upTrend and green[2] and doji[1] and low[1] > high[2] and red and high < low[1]

// Continuation
risingThree = upTrend and green[4] and longBody[4] and smallBody[3] and smallBody[2] and smallBody[1] and math.max(high[3], high[2], high[1]) <= high[4] and math.min(low[3], low[2], low[1]) >= low[4] and green and longBody and close > close[4]
fallingThree = downTrend and red[4] and longBody[4] and smallBody[3] and smallBody[2] and smallBody[1] and math.max(high[3], high[2], high[1]) <= high[4] and math.min(low[3], low[2], low[1]) >= low[4] and red and longBody and close < close[4]
risingWindow = upTrend and low > high[1]
fallingWindow = downTrend and high < low[1]
upTasuki = upTrend and green[2] and green[1] and low[1] > high[2] and red and open < close[1] and open > open[1] and close < low[1] and close > high[2]
downTasuki = downTrend and red[2] and red[1] and high[1] < low[2] and green and open > close[1] and open < open[1] and close > high[1] and close < low[2]
whiteMarubozu = green and longBody and body >= rng * 0.95
blackMarubozu = red and longBody and body >= rng * 0.95

// Indecision
plainDoji = doji and not dragonfly and not gravestone and not bullHaramiX and not bearHaramiX and not morningDoji[0] and upper > rng * 0.1 and lower > rng * 0.1
spinningTop = not doji and smallBody and body > 0 and upper > body and lower > body

nm(cond, short, full) => cond ? (fullNames ? full : short) + '\\n' : ''

bullRevText = showBullRev ? nm(hammer, 'H', 'Hammer') + nm(invHammer, 'IH', 'Inverted hammer') + nm(bullEngulf, 'BE', 'Bullish engulfing') + nm(piercing, 'PL', 'Piercing line') + nm(morningStar, 'MS', 'Morning star') + nm(morningDoji, 'MDS', 'Morning doji star') + nm(bullHarami, 'BH', 'Bullish harami') + nm(bullHaramiX, 'BHC', 'Bullish harami cross') + nm(soldiers, '3WS', 'Three white soldiers') + nm(tweezerBottom, 'TB', 'Tweezer bottom') + nm(dragonfly, 'DD', 'Dragonfly doji') + nm(bullKicker, 'BK', 'Bullish kicker') + nm(bullBaby, 'BAB', 'Bullish abandoned baby') : ''
bearRevText = showBearRev ? nm(hangingMan, 'HM', 'Hanging man') + nm(shootingStar, 'SS', 'Shooting star') + nm(bearEngulf, 'BE', 'Bearish engulfing') + nm(darkCloud, 'DCC', 'Dark cloud cover') + nm(eveningStar, 'ES', 'Evening star') + nm(eveningDoji, 'EDS', 'Evening doji star') + nm(bearHarami, 'BH', 'Bearish harami') + nm(bearHaramiX, 'BHC', 'Bearish harami cross') + nm(crows, '3BC', 'Three black crows') + nm(tweezerTop, 'TT', 'Tweezer top') + nm(gravestone, 'GD', 'Gravestone doji') + nm(bearKicker, 'BK', 'Bearish kicker') + nm(bearBaby, 'BAB', 'Bearish abandoned baby') : ''
bullContText = showCont ? nm(risingThree, 'R3M', 'Rising three methods') + nm(risingWindow, 'RW', 'Rising window') + nm(upTasuki, 'UTG', 'Upside tasuki gap') + nm(whiteMarubozu, 'WM', 'White marubozu') : ''
bearContText = showCont ? nm(fallingThree, 'F3M', 'Falling three methods') + nm(fallingWindow, 'FW', 'Falling window') + nm(downTasuki, 'DTG', 'Downside tasuki gap') + nm(blackMarubozu, 'BM', 'Black marubozu') : ''
indecText = showIndec ? nm(plainDoji, 'D', 'Doji') + nm(spinningTop, 'ST', 'Spinning top') : ''

// One label under the bar (bullish), one above (bearish and indecision); the colour follows the strongest family
below = bullRevText + bullContText
above = bearRevText + bearContText + indecText
if below != ''
    label.new(bar_index, low, str.substring(below, 0, str.length(below) - 1), yloc = yloc.belowbar, style = label.style_label_up, color = labelBg ? (bullRevText != '' ? bullColor : contColor) : color.new((bullRevText != '' ? bullColor : contColor), 100), textcolor = labelBg ? color.white : (bullRevText != '' ? bullColor : contColor), size = size.small)
if above != ''
    label.new(bar_index, high, str.substring(above, 0, str.length(above) - 1), yloc = yloc.abovebar, style = label.style_label_down, color = labelBg ? (bearRevText != '' ? bearColor : bearContText != '' ? contColor : indecColor) : color.new((bearRevText != '' ? bearColor : bearContText != '' ? contColor : indecColor), 100), textcolor = labelBg ? color.white : (bearRevText != '' ? bearColor : bearContText != '' ? contColor : indecColor), size = size.small)

alertcondition(bullRevText != '', 'Bullish reversal candle', 'Bullish reversal candlestick pattern')
alertcondition(bearRevText != '', 'Bearish reversal candle', 'Bearish reversal candlestick pattern')
alertcondition(bullContText != '' or bearContText != '', 'Continuation candle', 'Continuation candlestick pattern')
`
  )
]
