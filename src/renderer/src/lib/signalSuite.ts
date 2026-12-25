import type { ScriptDef } from '../../../shared/indicators'
import { divergenceBlock, NS_CATEGORY } from './nsSuite'

// The app's own context indicators: the momentum wave, and the volatility warning. Original formulas, chosen and
// measured on real candles (docs/chart.md). They describe the state of the market, they are not entries.
// Listed with the NS suite, but not by its author: only the divergence block of the wave comes from there.
// An id is saved in the profiles (indicators on the chart, favorites): never rename an existing one (they keep the
// `mc-` of their first name).

const make = (id: string, name: string, description: string, code: string): ScriptDef => ({
  id: `builtin:mc-${id}`,
  name,
  description,
  code,
  builtin: true,
  category: NS_CATEGORY
})

export const SIGNAL_SCRIPTS: ScriptDef[] = [
  make(
    'momentum-wave',
    'NS Momentum Wave',
    'Smoothed momentum around zero, measured in units of its own volatility so the strong levels mean the same on any ticker and timeframe. A crest marks a strong push that cools down, a trough is the mirror. Context only: a crest says the push is stretched, not that the trend is over. Divergences between the wave and the price, as in NS RSI + EMA. An original formula of this app.',
    `// The divergence block comes from the NS indicator suite (© NightShadow1824, Mozilla Public License 2.0)
//@version=6
indicator('NS Momentum Wave', shorttitle = 'NS Wave', overlay = false, max_lines_count = 500)
groupWave = 'Wave'
src = input.source(hlc3, 'Source', inline = 'wave1', group = groupWave)
channelLen = input.int(10, 'Channel length', minval = 2, inline = 'wave1', group = groupWave, tooltip = 'Average the price is measured against, and length of its usual distance to that average.')
smoothLen = input.int(21, 'Smoothing', minval = 1, inline = 'wave2', group = groupWave, tooltip = 'Higher = slower and smoother wave.')
signalLen = input.int(9, 'Signal length', minval = 2, inline = 'wave2', group = groupWave, tooltip = 'Slower average of the wave: a mark needs the wave to cross it.')
groupMarks = 'Levels and marks'
bullLevel = input.float(60, 'Strong bull level', minval = 0, step = 5, inline = 'levels', group = groupMarks)
bearLevel = input.float(-60, 'Strong bear level', maxval = 0, step = 5, inline = 'levels', group = groupMarks, tooltip = '100 = one and a half times the usual distance to the average, held long enough to survive the smoothing. A crest needs a push that reached the bull level, a trough one that reached the bear level.')
showMarks = input.bool(true, 'Show crests and troughs', inline = 'marks', group = groupMarks, tooltip = 'Crest: the wave crosses under its signal line, still above zero, after a push that reached the strong bull level. Trough: the mirror. Printed when the candle closes, and never moved or removed afterwards.')
crestColor = input.color(#ec407a, 'Crest', inline = 'marks', group = groupMarks)
troughColor = input.color(#26a69a, 'Trough', inline = 'marks', group = groupMarks)
showGuides = input.bool(true, 'Dashed guide to the candle', inline = 'guides', group = groupMarks)
showSignal = input.bool(false, 'Show the signal line', inline = 'guides', group = groupMarks)
groupStyle = 'Style'
upRising = input.color(#26a69a, 'Above zero, rising', inline = 'up', group = groupStyle)
upFalling = input.color(#80cbc4, 'Above zero, falling', inline = 'up', group = groupStyle)
downFalling = input.color(#ec407a, 'Below zero, falling', inline = 'down', group = groupStyle)
downRising = input.color(#f8bbd0, 'Below zero, rising', inline = 'down', group = groupStyle)
bullColor = input.color(#26a69a, 'Strong bull level', inline = 'strong', group = groupStyle)
bearColor = input.color(#ec407a, 'Strong bear level', inline = 'strong', group = groupStyle)
zeroColor = input.color(#787b86, 'Zero line', inline = 'lines', group = groupStyle)
signalColor = input.color(#ff9800, 'Signal line', inline = 'lines', group = groupStyle)
columnFade = input.int(55, 'Column transparency', minval = 0, maxval = 100, inline = 'lines', group = groupStyle)

// Distance of the price to its average, in units of its usual distance (1.5 times = 100), then smoothed
basis = ta.ema(src, channelLen)
usual = ta.ema(math.abs(src - basis), channelLen)
wave = ta.ema(usual > 0 ? (src - basis) / usual / 1.5 * 100 : 0.0, smoothLen)
signal = ta.ema(wave, signalLen)

// Furthest point of the current push: it starts again at each cross of the signal line
var float peak = na
var float dip = na
crossUp = ta.crossover(wave, signal)
crossDown = ta.crossunder(wave, signal)
peak := crossUp ? wave : wave >= signal ? math.max(nz(peak, wave), wave) : peak
dip := crossDown ? wave : wave <= signal ? math.min(nz(dip, wave), wave) : dip
crest = barstate.isconfirmed and crossDown and wave > 0 and peak >= bullLevel
trough = barstate.isconfirmed and crossUp and wave < 0 and dip <= bearLevel

rising = wave >= nz(wave[1], wave)
waveColor = wave >= 0 ? (rising ? upRising : upFalling) : (rising ? downRising : downFalling)
hline(0, 'Zero', color = zeroColor, linestyle = hline.style_solid)
hline(bullLevel, 'Strong bull', color = bullColor, linestyle = hline.style_dashed)
hline(bearLevel, 'Strong bear', color = bearColor, linestyle = hline.style_dashed)
plot(wave, 'Columns', color = color.new(waveColor, columnFade), style = plot.style_columns)
plot(wave, 'Wave', color = waveColor, linewidth = 2)
plot(signal, 'Signal', color = signalColor, linewidth = 1, display = showSignal ? display.all : display.none)
plotshape(showMarks and crest ? wave : na, 'Crest', style = shape.circle, location = location.absolute, color = crestColor, size = size.tiny)
plotshape(showMarks and trough ? wave : na, 'Trough', style = shape.circle, location = location.absolute, color = troughColor, size = size.tiny)

// Guide: from the mark to the top of its pane, then from the bottom of the price pane to the candle
reach = ta.atr(14)
if showMarks and showGuides and (crest or trough)
    guideColor = color.new(crest ? crestColor : troughColor, 40)
    line.new(bar_index, wave, bar_index, wave + 100, extend = extend.right, color = guideColor, style = line.style_dashed)
    line.new(bar_index, low, bar_index, low - reach, extend = extend.right, color = guideColor, style = line.style_dashed, force_overlay = true)

alertcondition(crest, 'Crest', 'Momentum wave: crest, a strong push up is cooling down')
alertcondition(trough, 'Trough', 'Momentum wave: trough, a strong push down is cooling down')
alertcondition(crest or trough, 'Crest or trough', 'Momentum wave: a strong push is cooling down')
${divergenceBlock([
  ['Wave', 'wave'],
  ['Signal', 'signal']
])}`
  ),
  make(
    'volatility-warning',
    'NS Volatility Warning',
    'Shades the chart when a sharp move is more likely than usual in the next 48 hours: volume and range wake up in a market that is already busy. It gives neither the direction nor the price: about one warning in three was followed by an unusually large move on Bitcoin 1h, against one hour in six at random, and most sharp moves come without a warning. Second, lighter shade: the coil, a market that is compressing (context: a coil alone was followed by smaller moves than usual). An original formula of this app.',
    `//@version=6
indicator('NS Volatility Warning', shorttitle = 'NS Vol Warning', overlay = true)
groupWarn = 'Warning'
sensitivity = input.int(5, 'Sensitivity', minval = 1, maxval = 10, inline = 'warn1', group = groupWarn, tooltip = 'Higher = more warnings, and more of them for nothing. On Bitcoin 1h: about 1 a month at 2, 4 at 5, 10 at 8.')
holdHours = input.float(48, 'Warning lasts (hours)', minval = 1, step = 12, inline = 'warn1', group = groupWarn, tooltip = 'A new warning while one is active starts the count again.')
baseLen = input.int(720, 'Normal measured over (bars)', minval = 120, step = 60, group = groupWarn, tooltip = '720 bars = 30 days on 1h. The recent bars are 1/30 of it (a day on 1h) and 7/30 of it (a week). No warning before that many bars are loaded.')
showMarks = input.bool(true, 'Mark each warning', inline = 'warn2', group = groupWarn)
warnMark = input.color(#ff9800, 'Warning mark', inline = 'warn2', group = groupWarn)
warnShade = input.color(#ff980033, 'Warning shade', inline = 'warn2', group = groupWarn)
groupCoil = 'Coil'
showCoil = input.bool(true, 'Show the coil state', inline = 'coil1', group = groupCoil)
coilMark = input.color(#2962ff, 'Coil mark', inline = 'coil1', group = groupCoil)
coilShade = input.color(#2962ff1f, 'Coil shade', inline = 'coil1', group = groupCoil)
coilLen = input.int(20, 'Band length', minval = 5, inline = 'coil2', group = groupCoil)
coilPct = input.float(20, 'Tightest % of the widths', minval = 1, maxval = 60, step = 5, inline = 'coil2', group = groupCoil, tooltip = 'The width of the bands must be among the lowest this % of the last 500 bars, and the bands inside the average range channel.')

dayLen = math.max(2, int(math.round(baseLen / 30)))
weekLen = math.max(3, int(math.round(baseLen * 7 / 30)))
rangePct = ta.tr(true) / close
rangeDay = ta.ema(rangePct, dayLen)
rangeWeek = ta.ema(rangePct, weekLen)
rangeBase = ta.ema(rangePct, baseLen)
vol = nz(volume)
volNow = ta.sma(vol, 3)
volDay = ta.sma(vol, dayLen)
volWeek = ta.sma(vol, weekLen)
volBase = ta.sma(vol, baseLen)
hasVolume = nz(volBase) > 0

// Thresholds at sensitivity 5: 1.2, 1.4 and 1
ease = 5 - sensitivity
busyMin = 1.2 + ease * 0.05
wakeMin = 1.4 + ease * 0.1
rangeMin = 1.0 + ease * 0.05
// A busy market: the week above the month (volume, or range for a symbol without volume), the day's range too
busy = (hasVolume ? volWeek / volBase : rangeWeek / rangeBase) > busyMin and rangeDay / rangeBase > rangeMin
// that wakes up: this bar's range and the volume of the last 3 bars well above those of the day
wake = rangePct / rangeDay > wakeMin and (not hasVolume or volNow / volDay > wakeMin)
ready = bar_index >= baseLen
raw = ready and busy and wake

// Everything below only changes when a candle closes
var int lastWarn = na
var int warnEnd = na
var bool coil = false
closed = barstate.isconfirmed
warning = closed and raw and not nz(raw[1], false) and (na(lastWarn) or bar_index - lastWarn >= 12)
wasActive = not na(warnEnd) and time_close <= warnEnd
warnStart = warning and not wasActive
if warning
    lastWarn := bar_index
    warnEnd := time_close + int(holdHours * 3600000)
active = not na(warnEnd) and time < warnEnd

// Coil: bands inside the average range channel, and narrow for this market
basis = ta.sma(close, coilLen)
dev = 2 * ta.stdev(close, coilLen)
narrow = ta.percentrank(dev / basis, 500) < coilPct and dev < 1.5 * ta.atr(coilLen)
wasCoil = coil
if closed
    coil := narrow
coilStart = closed and coil and not wasCoil

bgcolor(active ? warnShade : na, title = 'Warning active')
bgcolor(showCoil and coil ? coilShade : na, title = 'Coil')
plotshape(showMarks and warning, 'Warning', style = shape.triangledown, location = location.top, color = warnMark, size = size.tiny)
plotshape(showCoil and coilStart, 'Coil starts', style = shape.diamond, location = location.bottom, color = coilMark, size = size.tiny)
plot(active ? 1 : 0, 'Warning on (1/0)', color = warnMark, display = display.none)
plot(coil ? 1 : 0, 'Coil on (1/0)', color = coilMark, display = display.none)

alertcondition(warnStart, 'Warning starts', 'Volatility warning: a sharp move is more likely than usual, direction unknown')
alertcondition(warning and not warnStart, 'Warning extended', 'Volatility warning extended: a sharp move is still more likely than usual')
alertcondition(coilStart, 'Coil starts', 'Volatility coil: the market is compressing')
`
  )
]
