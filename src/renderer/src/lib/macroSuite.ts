import type { ScriptDef } from '../../../shared/indicators'

// Macro indicators, made for the series of the Macro source (USM2, GLOBALM2, USNETLIQ, GLI, CA10Y…). Those series
// come monthly, weekly or daily, so the lengths are given in months or weeks and turned into bars from the spacing
// of the bars on the chart. To set a macro series against bitcoin (BTC / GLOBALM2, M2 shifted by 10 weeks…), use
// the calculator or the compare tool: an indicator only sees the series of its own chart.
// An id is saved in the profiles (indicators on the chart, favorites): never rename an existing one.

export const MACRO_CATEGORY = 'MyCharts Macro'

const make = (id: string, name: string, description: string, code: string): ScriptDef => ({
  id: `builtin:macro-${id}`,
  name,
  description,
  code,
  builtin: true,
  category: MACRO_CATEGORY
})

// Average days between the last 20 bars, and how many bars make `months` months
export const BAR_DAYS = `spacingDays = math.max(1.0, (time - time[math.min(bar_index, 20)]) / math.max(1, math.min(bar_index, 20)) / 86400000.0)`
const SPACING = `${BAR_DAYS}
f_bars(months) => math.max(1, int(math.round(months * 30.44 / spacingDays)))`

export const MACRO_SCRIPTS: ScriptDef[] = [
  make(
    'yoy',
    'MC YoY Growth',
    'Year-over-year change of the series in % (money supply growth, CPI inflation…), with its average and the zero line.',
    `//@version=6
indicator('MC YoY Growth', shorttitle = 'MC YoY Growth', overlay = false)
months = input.int(12, 'Compare with (months ago)', minval = 1)
avgMonths = input.int(36, 'Average over (months)', minval = 1)
showAvg = input.bool(true, 'Show the average')
${SPACING}
n = f_bars(months)
past = close[n]
yoy = (close / past - 1) * 100
avg = ta.sma(yoy, f_bars(avgMonths))
hline(0, 'Zero', color = color.new(color.gray, 40), linestyle = hline.style_dotted)
plot(yoy, 'YoY %', color = yoy >= 0 ? color.new(#26a69a, 0) : color.new(#ef5350, 0), style = plot.style_columns)
plot(showAvg ? avg : na, 'Average', color = color.new(color.orange, 0), linewidth = 1)
`
  ),
  make(
    'roc',
    'MC Macro Momentum',
    'Change of the series over a few months, annualised, with a signal line: a turning point in liquidity often comes before one in risk assets.',
    `//@version=6
indicator('MC Macro Momentum', shorttitle = 'MC Macro Momentum', overlay = false)
months = input.int(3, 'Change over (months)', minval = 1)
annualise = input.bool(true, 'Annualise')
signalMonths = input.int(3, 'Signal over (months)', minval = 1)
${SPACING}
n = f_bars(months)
chg = close[n] != 0 ? (close / close[n] - 1) : na
mom = annualise ? (math.pow(1 + chg, 12.0 / months) - 1) * 100 : chg * 100
sig = ta.ema(mom, f_bars(signalMonths))
hline(0, 'Zero', color = color.new(color.gray, 40), linestyle = hline.style_dotted)
plot(mom, 'Momentum %', color = color.new(#2962ff, 0), linewidth = 1)
plot(sig, 'Signal', color = color.new(color.orange, 0), linewidth = 1)
plot(mom - sig, 'Difference', color = mom - sig >= 0 ? color.new(#26a69a, 50) : color.new(#ef5350, 50), style = plot.style_columns)
`
  ),
  make(
    'impulse',
    'MC Liquidity Impulse',
    'Second derivative of liquidity: how the 13-week change of the series is itself changing. Made for USNETLIQ, GLI or GLOBALM2.',
    `//@version=6
indicator('MC Liquidity Impulse', shorttitle = 'MC Liquidity Impulse', overlay = false)
weeks = input.int(13, 'Change over (weeks)', minval = 1)
impulseWeeks = input.int(4, 'Impulse over (weeks)', minval = 1)
asPercent = input.bool(true, 'In % of the series', tooltip = 'Off: in units of the series (dollars).')
${SPACING}
n = f_bars(weeks / 4.348)
m = f_bars(impulseWeeks / 4.348)
chg = asPercent ? (close / close[n] - 1) * 100 : close - close[n]
impulse = chg - chg[m]
hline(0, 'Zero', color = color.new(color.gray, 40), linestyle = hline.style_dotted)
plot(impulse, 'Impulse', color = impulse >= 0 ? color.new(#26a69a, 0) : color.new(#ef5350, 0), style = plot.style_columns)
plot(chg, 'Change', color = color.new(#2962ff, 0), linewidth = 1)
`
  ),
  make(
    'zscore',
    'MC Z-Score',
    'How far the series is from its average, in standard deviations, over a few years: above +2 or under −2 is unusual for that series.',
    `//@version=6
indicator('MC Z-Score', shorttitle = 'MC Z-Score', overlay = false)
years = input.int(5, 'Window (years)', minval = 1)
useGrowth = input.bool(false, 'On the yearly growth', tooltip = 'Measures the YoY growth instead of the level (better for money supply, which only rises).')
${SPACING}
x = useGrowth ? (close / close[f_bars(12)] - 1) * 100 : close
w = f_bars(years * 12)
z = (x - ta.sma(x, w)) / ta.stdev(x, w)
hline(2, '+2', color = color.new(color.red, 40), linestyle = hline.style_dashed)
hline(0, 'Zero', color = color.new(color.gray, 40), linestyle = hline.style_dotted)
hline(-2, '−2', color = color.new(color.green, 40), linestyle = hline.style_dashed)
plot(z, 'Z-score', color = z >= 2 ? color.red : z <= -2 ? color.lime : color.new(#2962ff, 0), linewidth = 1)
`
  ),
  make(
    'trend',
    'MC Macro Trend',
    'The series with its moving average over a year, coloured by the direction of the average: expanding (green) or contracting (red).',
    `//@version=6
indicator('MC Macro Trend', shorttitle = 'MC Macro Trend', overlay = true)
months = input.int(12, 'Average over (months)', minval = 1)
slopeMonths = input.int(1, 'Direction over (months)', minval = 1)
${SPACING}
avg = ta.sma(close, f_bars(months))
up = avg >= avg[f_bars(slopeMonths)]
plot(avg, 'Average', color = up ? color.new(#26a69a, 0) : color.new(#ef5350, 0), linewidth = 1)
`
  ),
  make(
    'curve',
    'MC Spread Regime',
    'For a yield spread (US10Y02Y): inversion shaded red, re-steepening after an inversion shaded orange — the phase that has usually come right before recessions.',
    `//@version=6
indicator('MC Spread Regime', shorttitle = 'MC Spread Regime', overlay = false)
lookbackMonths = input.int(24, 'An inversion counts for (months)', minval = 1)
${SPACING}
inverted = close < 0
recentInv = ta.barssince(inverted) <= f_bars(lookbackMonths)
resteep = not inverted and recentInv
hline(0, 'Zero', color = color.new(color.gray, 30), linestyle = hline.style_dotted)
plot(close, 'Spread', color = color.new(#2962ff, 0), linewidth = 1)
bgcolor(inverted ? color.new(color.red, 85) : resteep ? color.new(color.orange, 85) : na, title = 'Regime')
`
  )
]
