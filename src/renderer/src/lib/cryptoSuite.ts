import type { ScriptDef } from '../../../shared/indicators'
import { HALVINGS } from '../../../shared/onchain'
import { BAR_DAYS } from './macroSuite'

// Bitcoin cycle indicators: long-term models and valuation bands that only need the price (no on-chain data).
// They are meant for BTC on a daily or weekly chart; the long averages are read on the daily timeframe whatever the
// chart shows, and the time-based models (power law, rainbow, stock-to-flow, halvings) count the days since the
// genesis block (3 January 2009), so they draw on any history length.
// An id is saved in the profiles (indicators on the chart, favorites): never rename an existing one.

export const CRYPTO_CATEGORY = 'MyCharts Bitcoin Cycles'

const make = (id: string, name: string, description: string, code: string): ScriptDef => ({
  id: `builtin:btc-${id}`,
  name,
  description,
  code,
  builtin: true,
  category: CRYPTO_CATEGORY
})

// h1, h2...: the halvings, the coming one last
const HALVING_TIMES = HALVINGS.map((t, i) => `h${i + 1} = ${t * 1000}`).join('\n')

// Days since the genesis block, as a float
const DAYS = `genesis = timestamp('UTC', 2009, 1, 3, 0, 0)
days = math.max(1.0, (time - genesis) / 86400000.0)`

export const CRYPTO_SCRIPTS: ScriptDef[] = [
  make(
    'picycle',
    'MC Pi Cycle Top',
    'Pi Cycle Top (Philip Swift): the 111-day SMA crossing above twice the 350-day SMA has marked the 2013, 2017 and 2021 tops within days.',
    `//@version=6
indicator('MC Pi Cycle Top', shorttitle = 'MC Pi Cycle Top', overlay = true)
fastLen = input.int(111, 'Fast SMA (days)', minval = 1)
slowLen = input.int(350, 'Slow SMA (days)', minval = 1)
slowMult = input.float(2.0, 'Slow SMA multiplier', minval = 0.1, step = 0.1)
showMarks = input.bool(true, 'Mark the crosses')
fast = request.security(syminfo.tickerid, 'D', ta.sma(close, fastLen))
slow = request.security(syminfo.tickerid, 'D', ta.sma(close, slowLen)) * slowMult
plot(fast, 'Fast SMA', color = color.new(#ff9800, 0), linewidth = 1)
plot(slow, 'Slow SMA x2', color = color.new(#4caf50, 0), linewidth = 1)
top = ta.crossover(fast, slow)
plotshape(showMarks and top ? high : na, 'Pi Cycle top', style = shape.labeldown, location = location.absolute, color = color.new(color.red, 20), text = 'Pi top', textcolor = color.white, size = size.small)
alertcondition(top, 'Pi Cycle top', 'The 111-day SMA crossed above twice the 350-day SMA')
`
  ),
  make(
    'pibottom',
    'MC Pi Cycle Bottom',
    'Pi Cycle Bottom: the 150-day EMA falling under 0.745 times the 471-day SMA has marked the cycle lows.',
    `//@version=6
indicator('MC Pi Cycle Bottom', shorttitle = 'MC Pi Cycle Bottom', overlay = true)
emaLen = input.int(150, 'EMA (days)', minval = 1)
smaLen = input.int(471, 'SMA (days)', minval = 1)
smaMult = input.float(0.745, 'SMA multiplier', minval = 0.1, step = 0.005)
showMarks = input.bool(true, 'Mark the crosses')
e = request.security(syminfo.tickerid, 'D', ta.ema(close, emaLen))
s = request.security(syminfo.tickerid, 'D', ta.sma(close, smaLen)) * smaMult
plot(e, 'EMA', color = color.new(#2962ff, 0), linewidth = 1)
plot(s, 'SMA x0.745', color = color.new(#e91e63, 0), linewidth = 1)
bottom = ta.crossunder(e, s)
plotshape(showMarks and bottom ? low : na, 'Pi Cycle bottom', style = shape.labelup, location = location.absolute, color = color.new(color.green, 20), text = 'Pi bottom', textcolor = color.white, size = size.small)
alertcondition(bottom, 'Pi Cycle bottom', 'The 150-day EMA fell under 0.745 x the 471-day SMA')
`
  ),
  make(
    'mayer',
    'MC Mayer Multiple',
    'Mayer Multiple (Trace Mayer): price divided by its 200-day SMA. Above 2.4 has been overheated, under 0.8 deep value.',
    `//@version=6
indicator('MC Mayer Multiple', shorttitle = 'MC Mayer Multiple', overlay = false)
len = input.int(200, 'SMA (days)', minval = 1)
hot = input.float(2.4, 'Overheated above', step = 0.1)
cheap = input.float(0.8, 'Undervalued under', step = 0.05)
sma = request.security(syminfo.tickerid, 'D', ta.sma(close, len))
mm = close / sma
hline(hot, 'Overheated', color = color.new(color.red, 30), linestyle = hline.style_dashed)
hline(1.0, 'At the SMA', color = color.new(color.gray, 40), linestyle = hline.style_dotted)
hline(cheap, 'Undervalued', color = color.new(color.green, 30), linestyle = hline.style_dashed)
plot(mm, 'Mayer Multiple', color = mm >= hot ? color.red : mm <= cheap ? color.lime : mm >= 1 ? color.orange : color.teal, linewidth = 1)
`
  ),
  make(
    'wma200',
    'MC 200W MA Heatmap',
    'The 200-week SMA, coloured by its growth over the last 4 weeks (blue: slow, red: fast, a hot market). Price has rarely closed a week below it.',
    `//@version=6
indicator('MC 200W MA Heatmap', shorttitle = 'MC 200W MA Heatmap', overlay = true)
len = input.int(200, 'SMA (weeks)', minval = 1)
growthWeeks = input.int(4, 'Growth measured over (weeks)', minval = 1)
hotPct = input.float(16, 'Red from (% growth)', minval = 1, step = 1)
[wma, wmaPast] = request.security(syminfo.tickerid, 'W', [ta.sma(close, len), ta.sma(close, len)[growthWeeks]])
growth = (wma / wmaPast - 1) * 100
heat = growth >= hotPct ? color.red : growth >= hotPct * 0.75 ? color.orange : growth >= hotPct * 0.5 ? color.yellow : growth >= hotPct * 0.25 ? color.lime : growth >= 0 ? color.aqua : color.blue
plot(wma, '200W SMA', color = heat, linewidth = 2)
plotshape(close < wma ? close : na, 'Under the 200W SMA', style = shape.circle, location = location.belowbar, color = color.new(color.blue, 30), size = size.tiny)
`
  ),
  make(
    'goldenratio',
    'MC Golden Ratio',
    'Golden Ratio Multiplier (Philip Swift): the 350-day SMA times 1.6, 2, 3, 5, 8, 13 and 21. Each cycle top has reached a lower multiple than the one before.',
    `//@version=6
indicator('MC Golden Ratio', shorttitle = 'MC Golden Ratio', overlay = true)
len = input.int(350, 'SMA (days)', minval = 1)
showHigh = input.bool(true, 'Show x8, x13 and x21')
ma = request.security(syminfo.tickerid, 'D', ta.sma(close, len))
plot(ma, '350D SMA', color = color.new(color.white, 20), linewidth = 1)
plot(ma * 1.6, 'x1.6', color = color.new(#4caf50, 0), linewidth = 1)
plot(ma * 2, 'x2', color = color.new(#cddc39, 0), linewidth = 1)
plot(ma * 3, 'x3', color = color.new(#ffeb3b, 0), linewidth = 1)
plot(ma * 5, 'x5', color = color.new(#ff9800, 0), linewidth = 1)
plot(showHigh ? ma * 8 : na, 'x8', color = color.new(#f44336, 0), linewidth = 1)
plot(showHigh ? ma * 13 : na, 'x13', color = color.new(#e91e63, 0), linewidth = 1)
plot(showHigh ? ma * 21 : na, 'x21', color = color.new(#9c27b0, 0), linewidth = 1)
`
  ),
  make(
    'twoyear',
    'MC 2Y MA Multiplier',
    'The 2-year (730-day) SMA and five times it: buying under the green line and selling above the red one has caught every cycle.',
    `//@version=6
indicator('MC 2Y MA Multiplier', shorttitle = 'MC 2Y MA Multiplier', overlay = true)
len = input.int(730, 'SMA (days)', minval = 1)
mult = input.float(5, 'Top multiplier', minval = 1, step = 0.5)
fillZones = input.bool(true, 'Fill the zones')
ma = request.security(syminfo.tickerid, 'D', ta.sma(close, len))
lo = plot(ma, '2Y SMA', color = color.new(color.green, 0), linewidth = 1)
hi = plot(ma * mult, '2Y SMA x5', color = color.new(color.red, 0), linewidth = 1)
fill(lo, hi, color = fillZones ? color.new(color.gray, 92) : na, title = 'Between')
`
  ),
  make(
    'powerlaw',
    'MC Power Law',
    'Power law of bitcoin (Santostasi): price grows as a power of the days since the genesis block. Fair value with a support and a resistance line, all adjustable.',
    `//@version=6
indicator('MC Power Law', shorttitle = 'MC Power Law', overlay = true)
${DAYS}
coef = input.float(1.0117, 'Coefficient (x 1e-17)', step = 0.0001, tooltip = 'Fair value = coefficient x 1e-17 x days ^ exponent (Giovanni Santostasi).')
expo = input.float(5.82, 'Exponent', step = 0.01)
supMult = input.float(0.42, 'Support (x fair value)', step = 0.01)
resMult = input.float(3.5, 'Resistance (x fair value)', step = 0.1)
fillIt = input.bool(true, 'Fill the corridor')
fair = coef * 1e-17 * math.pow(days, expo)
f = plot(fair, 'Fair value', color = color.new(color.orange, 0), linewidth = 1)
s = plot(fair * supMult, 'Support', color = color.new(color.green, 0), linewidth = 1)
r = plot(fair * resMult, 'Resistance', color = color.new(color.red, 0), linewidth = 1)
fill(s, r, color = fillIt ? color.new(color.orange, 94) : na, title = 'Corridor')
`
  ),
  make(
    'rainbow',
    'MC Rainbow',
    'Logarithmic regression rainbow: nine bands around a log growth curve, from "fire sale" (blue) to "maximum bubble" (red).',
    `//@version=6
indicator('MC Rainbow', shorttitle = 'MC Rainbow', overlay = true)
${DAYS}
slope = input.float(2.6521, 'Slope', step = 0.0001, tooltip = 'Middle curve = 10 ^ (slope x ln(days) + intercept), days since the genesis block.')
intercept = input.float(-18.163, 'Intercept', step = 0.001)
step = input.float(1.38, 'Band spacing (ratio)', minval = 1.01, step = 0.01, tooltip = 'Each band is this many times the one under it.')
transp = input.int(75, 'Transparency', minval = 0, maxval = 100)
mid = math.pow(10, slope * math.log(days) + intercept)
b0 = plot(mid / math.pow(step, 4), 'Band 0', color = color.new(color.gray, 80))
b1 = plot(mid / math.pow(step, 3), 'Band 1', color = color.new(color.gray, 80))
b2 = plot(mid / math.pow(step, 2), 'Band 2', color = color.new(color.gray, 80))
b3 = plot(mid / step, 'Band 3', color = color.new(color.gray, 80))
b4 = plot(mid, 'Middle', color = color.new(color.gray, 60))
b5 = plot(mid * step, 'Band 5', color = color.new(color.gray, 80))
b6 = plot(mid * math.pow(step, 2), 'Band 6', color = color.new(color.gray, 80))
b7 = plot(mid * math.pow(step, 3), 'Band 7', color = color.new(color.gray, 80))
b8 = plot(mid * math.pow(step, 4), 'Band 8', color = color.new(color.gray, 80))
b9 = plot(mid * math.pow(step, 5), 'Band 9', color = color.new(color.gray, 80))
fill(b0, b1, color = color.new(#3f51b5, transp), title = 'Fire sale')
fill(b1, b2, color = color.new(#2196f3, transp), title = 'Buy')
fill(b2, b3, color = color.new(#4caf50, transp), title = 'Accumulate')
fill(b3, b4, color = color.new(#8bc34a, transp), title = 'Still cheap')
fill(b4, b5, color = color.new(#ffeb3b, transp), title = 'HODL')
fill(b5, b6, color = color.new(#ffc107, transp), title = 'Is this a bubble?')
fill(b6, b7, color = color.new(#ff9800, transp), title = 'FOMO intensifies')
fill(b7, b8, color = color.new(#ff5722, transp), title = 'Sell')
fill(b8, b9, color = color.new(#f44336, transp), title = 'Maximum bubble')
`
  ),
  make(
    'halving',
    'MC Halving Cycle',
    'Background by phase of the four-year halving cycle (days since the last halving), with a mark on each halving and on the expected next one (spring 2028).',
    `//@version=6
indicator('MC Halving Cycle', shorttitle = 'MC Halving Cycle', overlay = true, max_labels_count = 50)
expansionEnd = input.int(365, 'Expansion until (days after halving)', minval = 30)
topEnd = input.int(550, 'Top window until (days)', minval = 60)
bearEnd = input.int(900, 'Bear market until (days)', minval = 90)
transp = input.int(90, 'Background transparency', minval = 0, maxval = 100)
showMarks = input.bool(true, 'Mark the halvings')
${HALVING_TIMES}
// h5 is expected (block 1,050,000)
last = time >= h5 ? h5 : time >= h4 ? h4 : time >= h3 ? h3 : time >= h2 ? h2 : time >= h1 ? h1 : na
since = (time - last) / 86400000.0
phase = na(since) ? na : since < expansionEnd ? color.new(color.green, transp) : since < topEnd ? color.new(color.red, transp) : since < bearEnd ? color.new(color.orange, transp) : color.new(color.blue, transp)
bgcolor(phase, title = 'Cycle phase')
isHalving = not na(last) and not na(last[1]) and last != last[1] or (not na(last) and na(last[1]) and bar_index > 0)
if showMarks and isHalving
    label.new(bar_index, high, 'Halving', style = label.style_label_down, color = color.new(color.yellow, 20), textcolor = color.black, size = size.small)
if showMarks and barstate.islast and time < h5
    label.new(bar_index, high, 'Next halving in ' + str.tostring(math.round((h5 - time) / 86400000.0)) + ' days', style = label.style_label_left, color = color.new(color.gray, 30), textcolor = color.white, size = size.small)
`
  ),
  make(
    's2f',
    'MC Stock-to-Flow',
    'Stock-to-flow model (PlanB, 2019): supply held divided by the yearly issuance, turned into a model price. Supply is worked out from the halving schedule.',
    `//@version=6
indicator('MC Stock-to-Flow', shorttitle = 'MC Stock-to-Flow', overlay = true)
a = input.float(-1.84, 'ln(price) = a + b x ln(S2F): a', step = 0.01)
b = input.float(3.36, 'b', step = 0.01)
smoothDays = input.int(463, 'Smoothing (days, 0 = none)', minval = 0, tooltip = 'PlanB plots the model as a 463-day average.')
${DAYS}
${BAR_DAYS}
// Supply from the halving schedule: about 144 blocks a day, 50 BTC per block halved every 210,000 blocks
blocks = days * 144.0 * 1.035 // blocks came slightly faster than every 10 minutes on average
era = math.floor(blocks / 210000)
subsidy = 50.0 / math.pow(2, era)
mined = 0.0
for i = 0 to 32
    if i < era
        mined += 210000 * 50.0 / math.pow(2, i)
supply = mined + (blocks - era * 210000) * subsidy
flow = subsidy * 144.0 * 365.0
s2f = supply / flow
model = math.exp(a + b * math.log(s2f))
shown = smoothDays > 1 ? ta.sma(model, math.max(1, int(math.round(smoothDays / spacingDays)))) : model
plot(shown, 'S2F model price', color = color.new(#00bcd4, 0), linewidth = 1)
`
  )
]
