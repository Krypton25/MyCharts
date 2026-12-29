import type { ScriptDef } from '../../../shared/indicators'

// NightShadow's indicator suite: the oscillators and overlays of "Oscillators Galore Lite" and "Frankentrend Lite",
// split into separate indicators (every name starts with NS), plus the two original scripts in one piece.
// An id is saved in the profiles (indicators on the chart, favorites): never rename an existing one.

export const NS_CATEGORY = "NightShadow's indicator suite"

const make = (id: string, name: string, description: string, code: string): ScriptDef => ({
  id: `builtin:ns-${id}`,
  name,
  description,
  code,
  builtin: true,
  category: NS_CATEGORY
})

// The divergence engine of "Oscillators Galore", as a block that can be added to any oscillator of the suite.
// `sources` maps the name shown in the Source list to the variable of the host script. The labels are placed a
// twentieth of the oscillator's own range away from the curve, so the block works on a 0-100 scale as well as
// around zero. With `second` (the default source of the second set), a second, optional set of divergences on
// another source of the same list (off by default): it shares the pivot settings and the price comparison.
// With `early` (default), the divergence that may be forming before its pivot is confirmed (earlyDivergences).
export function divergenceBlock(
  sources: [string, string][],
  defaultSource = sources[0][0],
  second?: string,
  early = true
): string {
  const options = sources.map(([label]) => `'${label}'`).join(', ')
  const cases = sources.map(([label, expr]) => `    '${label}' => ${expr}`).join('\n')
  return `
// === DIVERGENCES ===
// Same engine as Oscillators Galore: a pivot of the oscillator against the matching pivot of price.
groupDiv = 'Divergences'
show_div = input.bool(true, 'Divergences', inline = 'divs', group = groupDiv)
show_hidden_div = input.bool(true, 'Hidden/Continuation', inline = 'divs', group = groupDiv)
show_div_labels = input.bool(true, 'Labels', inline = 'divs', group = groupDiv)
div_source = input.string(${`'${defaultSource}'`}, 'Source', options = [${options}], inline = 'divsources', group = groupDiv)
div_price = input.string('Wicks', 'Compare with', options = ['Wicks', 'Close'], inline = 'divsources', group = groupDiv, tooltip = 'Compare the pivots of the oscillator with the wicks of the candles or with their close.')
div_lookback = input.int(80, minval = 1, title = 'Lookback', inline = 'ranges', group = groupDiv, tooltip = 'How far back the script may look for a previous pivot to compare against.')
div_depth_left = input.int(8, minval = 1, title = 'Bars left', inline = 'ranges', group = groupDiv, tooltip = 'How many bars must sit on the left of a pivot for it to count.')
div_depth_right = input.int(4, minval = 1, title = 'Right', inline = 'ranges', group = groupDiv, tooltip = 'How many bars must sit on the right of a pivot. Left + right + 1 is also the shortest distance between two pivots.')
div_width = input.int(1, 'Line width', options = [1, 2, 3, 4], inline = 'divstyle', group = groupDiv)
div_bull_color = input.color(color.new(color.green, 0), 'Bull', inline = 'divstyle', group = groupDiv)
div_bear_color = input.color(color.new(color.red, 0), 'Bear', inline = 'divstyle', group = groupDiv)
div_hbull_color = input.color(color.new(color.teal, 0), 'Hbull', inline = 'divstyle', group = groupDiv)
div_hbear_color = input.color(color.new(color.fuchsia, 0), 'Hbear', inline = 'divstyle', group = groupDiv)

div_osc = switch div_source
${cases}
    => na

f_divInRange(cond, lo, up) =>
    bars = ta.barssince(cond == true)
    lo <= bars and bars <= up

f_div(osc, p_low, p_high, enabled) =>
    oscPiv = osc[div_depth_right]
    lowPiv = p_low[div_depth_right]
    highPiv = p_high[div_depth_right]
    bool plF = false
    bool phF = false
    bool bull = false
    bool bear = false
    bool hBull = false
    bool hBear = false
    if enabled
        divLower = math.max(div_depth_left + div_depth_right + 1, 10)
        plF := not na(ta.pivotlow(osc, div_depth_left, div_depth_right))
        phF := not na(ta.pivothigh(osc, div_depth_left, div_depth_right))
        inRangePl = f_divInRange(plF[1], divLower, div_lookback)
        inRangePh = f_divInRange(phF[1], divLower, div_lookback)
        prevOscPl = ta.valuewhen(plF, oscPiv, 1)
        prevLowPl = ta.valuewhen(plF, lowPiv, 1)
        prevOscPh = ta.valuewhen(phF, oscPiv, 1)
        prevHighPh = ta.valuewhen(phF, highPiv, 1)
        bull := plF and lowPiv < prevLowPl and oscPiv > prevOscPl and inRangePl
        hBull := plF and lowPiv > prevLowPl and oscPiv < prevOscPl and inRangePl
        bear := phF and highPiv > prevHighPh and oscPiv < prevOscPh and inRangePh
        hBear := phF and highPiv < prevHighPh and oscPiv > prevOscPh and inRangePh
    [plF, phF, bull, bear, hBull, hBear]

div_low_src = div_price == 'Wicks' ? low : close
div_high_src = div_price == 'Wicks' ? high : close
[divPlF, divPhF, divBull, divBear, divHBull, divHBear] = f_div(div_osc, div_low_src, div_high_src, show_div)
divHBullShown = divHBull and show_hidden_div
divHBearShown = divHBear and show_hidden_div
// Labels sit a little away from the curve, measured on the oscillator's own range
div_span = ta.highest(div_osc, 100) - ta.lowest(div_osc, 100)
div_off = math.max(nz(div_span) * 0.05, 0.000001)

// A plain line (not linebr): it joins each pivot to the previous one, and the colour is only set when that
// pair is a divergence, so only the divergences are drawn. This is what Oscillators Galore does.
plot(divPlF ? div_osc[div_depth_right] : na, offset = -div_depth_right, title = 'Div Lows', linewidth = math.max(1, div_width),
     color = divBull ? div_bull_color : divHBullShown ? div_hbull_color : na, display = display.pane)
plot(divPhF ? div_osc[div_depth_right] : na, offset = -div_depth_right, title = 'Div Highs', linewidth = math.max(1, div_width),
     color = divBear ? div_bear_color : divHBearShown ? div_hbear_color : na, display = display.pane)
plotshape(show_div_labels and divBull ? div_osc[div_depth_right] - div_off : na, offset = -div_depth_right, title = 'Regular Bull', text = ' Bull ', style = shape.labelup, location = location.absolute, color = color.new(color.green, 50), textcolor = color.white)
plotshape(show_div_labels and divHBullShown ? div_osc[div_depth_right] - div_off : na, offset = -div_depth_right, title = 'Hidden Bull', text = ' H Bull ', style = shape.labelup, location = location.absolute, color = color.new(color.teal, 70), textcolor = color.white)
plotshape(show_div_labels and divBear ? div_osc[div_depth_right] + div_off : na, offset = -div_depth_right, title = 'Regular Bear', text = ' Bear ', style = shape.labeldown, location = location.absolute, color = color.new(color.red, 60), textcolor = color.white)
plotshape(show_div_labels and divHBearShown ? div_osc[div_depth_right] + div_off : na, offset = -div_depth_right, title = 'Hidden Bear', text = ' H Bear ', style = shape.labeldown, location = location.absolute, color = color.new(color.fuchsia, 70), textcolor = color.white)
${early ? earlyDivergences(DIV_BLOCK_VARS) : ''}${second === undefined ? '' : secondDivergences(cases, options, second)}`
}

// The forming divergence of the first set: the oscillator's lowest (highest) value of the last Right bars, already
// followed by Early bars, and the lowest (highest) of Bars left + Right bars, against the last confirmed pivot.
// Only the latest one is drawn, dashed with a "?" label: once its pivot is confirmed the plain divergence takes
// over, and it goes away if the oscillator goes past it. Price is read on the oscillator's turning bar, as for
// confirmed pivots.
// Names of the host script's variables used by the early block
interface EarlyVars {
  group: string
  osc: string
  low: string
  high: string
  plF: string
  phF: string
  show: string
  hidden: string
  labels: string
  off: string
}

const DIV_BLOCK_VARS: EarlyVars = {
  group: 'groupDiv',
  osc: 'div_osc',
  low: 'div_low_src',
  high: 'div_high_src',
  plF: 'divPlF',
  phF: 'divPhF',
  show: 'show_div',
  hidden: 'show_hidden_div',
  labels: 'show_div_labels',
  off: 'div_off'
}

const earlyDivergences = (v: EarlyVars): string => `
show_early = input.bool(true, 'Early (forming)', inline = 'early', group = ${v.group}, tooltip = 'A divergence that may be forming: the oscillator turned this many bars ago, before its pivot is confirmed (Right bars). Drawn dashed with a "?" on the latest bars only. It is replaced by the plain divergence once confirmed, and disappears if the oscillator goes past its turning point. Must be lower than Right.')
early_right = input.int(1, 'Bars', minval = 1, inline = 'early', group = ${v.group})

f_early(osc, p_low, p_high, plF, phF) =>
    oscPiv = osc[div_depth_right]
    divLower = math.max(div_depth_left + div_depth_right + 1, 10)
    kL = -ta.lowestbars(osc, div_depth_right)
    kH = -ta.highestbars(osc, div_depth_right)
    winLo = ta.lowest(osc, div_depth_left + div_depth_right)
    winHi = ta.highest(osc, div_depth_left + div_depth_right)
    prevOscL = ta.valuewhen(plF, oscPiv, 0)
    prevPriceL = ta.valuewhen(plF, p_low[div_depth_right], 0)
    prevBarL = ta.valuewhen(plF, bar_index - div_depth_right, 0)
    prevOscH = ta.valuewhen(phF, oscPiv, 0)
    prevPriceH = ta.valuewhen(phF, p_high[div_depth_right], 0)
    prevBarH = ta.valuewhen(phF, bar_index - div_depth_right, 0)
    int typeL = 0
    int typeH = 0
    float oL = na
    float oH = na
    if not na(kL) and kL >= early_right and not na(prevBarL)
        oL := osc[kL]
        pL = p_low[kL]
        dist = bar_index - kL - prevBarL
        if oL == winLo and dist >= divLower and dist <= div_lookback
            typeL := pL < prevPriceL and oL > prevOscL ? 1 : pL > prevPriceL and oL < prevOscL ? 2 : 0
    if not na(kH) and kH >= early_right and not na(prevBarH)
        oH := osc[kH]
        pH = p_high[kH]
        dist = bar_index - kH - prevBarH
        if oH == winHi and dist >= divLower and dist <= div_lookback
            typeH := pH > prevPriceH and oH < prevOscH ? 1 : pH < prevPriceH and oH > prevOscH ? 2 : 0
    [typeL, bar_index - kL, oL, prevBarL, prevOscL, typeH, bar_index - kH, oH, prevBarH, prevOscH]

[eLType, eLBar, eLOsc, eLPrevBar, eLPrevOsc, eHType, eHBar, eHOsc, eHPrevBar, eHPrevOsc] = f_early(${v.osc}, ${v.low}, ${v.high}, ${v.plF}, ${v.phF})
var line early_low_line = na
var label early_low_label = na
var line early_high_line = na
var label early_high_label = na
if barstate.islast
    line.delete(early_low_line)
    label.delete(early_low_label)
    line.delete(early_high_line)
    label.delete(early_high_label)
    if ${v.show} and show_early and (eLType == 1 or (eLType == 2 and ${v.hidden}))
        colL = eLType == 1 ? div_bull_color : div_hbull_color
        early_low_line := line.new(eLPrevBar, eLPrevOsc, eLBar, eLOsc, color = color.new(colL, 30), width = div_width, style = line.style_dashed)
        if ${v.labels}
            early_low_label := label.new(eLBar, eLOsc - ${v.off}, eLType == 1 ? ' Bull? ' : ' H Bull? ', style = label.style_label_up, color = color.new(colL, 75), textcolor = color.white, size = size.small)
    if ${v.show} and show_early and (eHType == 1 or (eHType == 2 and ${v.hidden}))
        colH = eHType == 1 ? div_bear_color : div_hbear_color
        early_high_line := line.new(eHPrevBar, eHPrevOsc, eHBar, eHOsc, color = color.new(colH, 30), width = div_width, style = line.style_dashed)
        if ${v.labels}
            early_high_label := label.new(eHBar, eHOsc + ${v.off}, eHType == 1 ? ' Bear? ' : ' H Bear? ', style = label.style_label_down, color = color.new(colH, 75), textcolor = color.white, size = size.small)
`

// The second set of divergenceBlock: same engine (f_div), its own source, switch and colors
const secondDivergences = (cases: string, options: string, defaultSource: string): string => `
// === SECOND DIVERGENCES (optional) ===
show_div2 = input.bool(false, 'Second divergences', inline = 'divs2', group = groupDiv, tooltip = 'A second set of divergences on another source, drawn at the same time as the first (labels Bull 2, H Bear 2...). It uses the same Lookback, Bars left / Right, Compare with, Hidden and Labels settings.')
div2_source = input.string('${defaultSource}', 'Source 2', options = [${options}], inline = 'divs2', group = groupDiv)
div2_bull_color = input.color(color.new(color.lime, 0), 'Bull 2', inline = 'divstyle2', group = groupDiv)
div2_bear_color = input.color(color.new(color.orange, 0), 'Bear 2', inline = 'divstyle2', group = groupDiv)
div2_hbull_color = input.color(color.new(color.aqua, 0), 'Hbull 2', inline = 'divstyle2', group = groupDiv)
div2_hbear_color = input.color(color.new(color.purple, 0), 'Hbear 2', inline = 'divstyle2', group = groupDiv)

div2_osc = switch div2_source
${cases}
    => na

[div2PlF, div2PhF, div2Bull, div2Bear, div2HBull, div2HBear] = f_div(div2_osc, div_low_src, div_high_src, show_div2)
div2HBullShown = div2HBull and show_hidden_div
div2HBearShown = div2HBear and show_hidden_div
div2_span = ta.highest(div2_osc, 100) - ta.lowest(div2_osc, 100)
div2_off = math.max(nz(div2_span) * 0.05, 0.000001)

plot(div2PlF ? div2_osc[div_depth_right] : na, offset = -div_depth_right, title = 'Div 2 Lows', linewidth = math.max(1, div_width),
     color = div2Bull ? div2_bull_color : div2HBullShown ? div2_hbull_color : na, display = display.pane)
plot(div2PhF ? div2_osc[div_depth_right] : na, offset = -div_depth_right, title = 'Div 2 Highs', linewidth = math.max(1, div_width),
     color = div2Bear ? div2_bear_color : div2HBearShown ? div2_hbear_color : na, display = display.pane)
plotshape(show_div_labels and div2Bull ? div2_osc[div_depth_right] - div2_off : na, offset = -div_depth_right, title = 'Regular Bull 2', text = ' Bull 2 ', style = shape.labelup, location = location.absolute, color = color.new(div2_bull_color, 60), textcolor = color.white)
plotshape(show_div_labels and div2HBullShown ? div2_osc[div_depth_right] - div2_off : na, offset = -div_depth_right, title = 'Hidden Bull 2', text = ' H Bull 2 ', style = shape.labelup, location = location.absolute, color = color.new(div2_hbull_color, 70), textcolor = color.white)
plotshape(show_div_labels and div2Bear ? div2_osc[div_depth_right] + div2_off : na, offset = -div_depth_right, title = 'Regular Bear 2', text = ' Bear 2 ', style = shape.labeldown, location = location.absolute, color = color.new(div2_bear_color, 60), textcolor = color.white)
plotshape(show_div_labels and div2HBearShown ? div2_osc[div_depth_right] + div2_off : na, offset = -div_depth_right, title = 'Hidden Bear 2', text = ' H Bear 2 ', style = shape.labeldown, location = location.absolute, color = color.new(div2_hbear_color, 70), textcolor = color.white)
`

// The zones of the former "NS OB/OS Zones" indicator (from Oscillators Galore), shared by the 0-100 oscillators
const OBOS_ZONES = `
group0b = 'Horizontal Lines and Zones'
overbought_extreme_toggle = input.bool(true, 'OB extreme', inline = 'OB', group = group0b)
overbought_extreme = input.int(90, 'Level', inline = 'OB', group = group0b)
overbought_high_toggle = input.bool(true, 'OB', inline = 'OB', group = group0b)
overbought_high = input.int(80, 'Level', inline = 'OB', group = group0b)
bullzone_toggle = input.bool(true, 'Bull zone', inline = 'bull', group = group0b)
bullzone = input.int(65, 'Level', inline = 'bull', group = group0b)
median_toggle = input.bool(true, 'Median 50', group = group0b)
bearzone_toggle = input.bool(true, 'Bear zone', inline = 'bear', group = group0b)
bearzone = input.int(35, 'Level', inline = 'bear', group = group0b)
oversold_low_toggle = input.bool(true, 'OS', inline = 'OS', group = group0b)
oversold_low = input.int(20, 'Level', inline = 'OS', group = group0b)
oversold_extreme_toggle = input.bool(true, 'OS extreme', inline = 'OS', group = group0b)
oversold_extreme = input.int(10, 'Level', inline = 'OS', group = group0b)
fill_extremes = input.bool(true, 'Fill background', inline = 'fill', group = group0b)
fill_col_upper = input.color(color.new(#ff5252, 80), title = 'Top', inline = 'fill', group = group0b)
fill_col_lower = input.color(color.new(#2196f3, 85), title = 'Bottom', inline = 'fill', group = group0b)

median = hline(median_toggle ? 50 : na, color = color.new(color.white, 50), linestyle = hline.style_dotted, title = 'Median')
overbought_extreme_line = hline(overbought_extreme_toggle ? overbought_extreme : na, color = #ef5350, linestyle = hline.style_dotted, title = 'Overbought Extreme')
overbought_high_line = hline(overbought_high_toggle ? overbought_high : na, color = #ef5350, linestyle = hline.style_dotted, title = 'Overbought')
bullzone_line = hline(bullzone_toggle ? bullzone : na, color = color.new(color.green, 50), linestyle = hline.style_dashed, title = 'Bull Zone')
bearzone_line = hline(bearzone_toggle ? bearzone : na, color = color.new(color.red, 50), linestyle = hline.style_dashed, title = 'Bear Zone')
oversold_low_line = hline(oversold_low_toggle ? oversold_low : na, color = #2196f3, linestyle = hline.style_dotted, title = 'Oversold')
oversold_extreme_line = hline(oversold_extreme_toggle ? oversold_extreme : na, color = #2196f3, linestyle = hline.style_dotted, title = 'Oversold Extreme')
fill(overbought_extreme_line, overbought_high_line, color = fill_extremes ? fill_col_upper : na, title = 'Overbought fill')
fill(oversold_low_line, oversold_extreme_line, color = fill_extremes ? fill_col_lower : na, title = 'Oversold fill')
`

// Overbought / oversold lines with their own settings (level, color, on/off)
const obosLevels = (ob: number, os: number): string =>
  `groupL = 'Levels'
ob_toggle = input.bool(true, 'Overbought', inline = 'ob', group = groupL)
ob_level = input.float(${ob}, 'Level', inline = 'ob', group = groupL)
ob_color = input.color(color.new(color.gray, 50), 'Color', inline = 'ob', group = groupL)
os_toggle = input.bool(true, 'Oversold', inline = 'os', group = groupL)
os_level = input.float(${os}, 'Level', inline = 'os', group = groupL)
os_color = input.color(color.new(color.gray, 50), 'Color', inline = 'os', group = groupL)
mid_toggle = input.bool(false, 'Middle', inline = 'mid', group = groupL)
mid_level = input.float(50, 'Level', inline = 'mid', group = groupL)
fill_zones = input.bool(false, 'Fill beyond the levels', inline = 'fill', group = groupL)
fill_ob = input.color(color.new(#ff5252, 85), 'Top', inline = 'fill', group = groupL)
fill_os = input.color(color.new(#2196f3, 85), 'Bottom', inline = 'fill', group = groupL)
ob_line = hline(ob_toggle ? ob_level : na, 'Overbought', color = ob_color, linestyle = hline.style_dotted)
os_line = hline(os_toggle ? os_level : na, 'Oversold', color = os_color, linestyle = hline.style_dotted)
hline(mid_toggle ? mid_level : na, 'Middle', color = color.new(color.gray, 70), linestyle = hline.style_dotted)
top_line = hline(ob_toggle and fill_zones ? 100 : na, 'Top', color = color.new(color.gray, 100))
bottom_line = hline(os_toggle and fill_zones ? 0 : na, 'Bottom', color = color.new(color.gray, 100))
fill(top_line, ob_line, color = fill_zones ? fill_ob : na, title = 'Overbought fill')
fill(os_line, bottom_line, color = fill_zones ? fill_os : na, title = 'Oversold fill')`

// Overextension zones of NS Volatility Background and NS Volatility ATR% Oscillator: same inputs, same zones.
// shared/mtf.ts (nsState) ports this block with its default inputs: keep the two in step.
const VOL_FMA = `f_ma(type, source, length) =>
    thma_length = int(length / 2)
    switch type
        "RMA" => ta.rma(source, length)
        "WMA" => ta.wma(source, length)
        "EMA" => ta.ema(source, length)
        "HMA" => ta.wma(2 * ta.wma(source, int(length / 2)) - ta.wma(source, length), int(math.round(math.sqrt(length))))
        "EHMA" => ta.ema(2 * ta.ema(source, int(length / 2)) - ta.ema(source, length), int(math.round(math.sqrt(length))))
        "THMA" => ta.wma(ta.wma(source, int(thma_length / 3)) * 3 - ta.wma(source, int(thma_length / 2)) - ta.wma(source, thma_length), thma_length)
        'VWMA' => ta.vwma(source, length)
        "DEMA" => 2 * ta.ema(source, length) - ta.ema(ta.ema(source, length), length)
        "TEMA" => 3 * ta.ema(source, length) - 3 * ta.ema(ta.ema(source, length), length) + ta.ema(ta.ema(ta.ema(source, length), length), length)
        => ta.sma(source, length)`

const VOL_ZONES = `f_sens(s) => s == 'Way Less' ? 1.8 : s == 'Less' ? 1.3 : s == 'More' ? 0.7 : s == 'Way More' ? 0.4 : 1.0

grpDev = 'Deviation (in ATR)'
ma_type = input.string('EMA', 'MA', options = ['EMA', 'SMA', 'WMA', 'RMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'ma', group = grpDev, tooltip = 'Applies to both MAs. Traditional is EMA 12 / 26; HMA is the most responsive.')
length1 = input.int(12, 'Short', minval = 2, inline = 'ma', group = grpDev)
length2 = input.int(26, 'Long', minval = 2, inline = 'ma', group = grpDev)
smoothing = input.int(3, 'Smoothing', minval = 1, inline = 'sm', group = grpDev)
smoothing_type = input.string('EMA', 'Type', options = ['EMA', 'SMA', 'WMA', 'RMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'sm', group = grpDev)
atr_length = input.int(14, 'ATR length', minval = 1, group = grpDev, tooltip = 'Deviation of the close from each MA, divided by the ATR: a distance counted in ATRs. Adaptive mode measures both on a logarithmic price, so that very large moves do not distort the thresholds.')
grpTh = 'Thresholds'
th_mode = input.string('Adaptive', 'Mode', options = ['Adaptive', 'Legacy'], group = grpTh, tooltip = 'Adaptive: the thresholds follow the deviation itself (its centre, and how far it usually goes above and below), on any timeframe. Legacy: fixed multiples of ATR% per timeframe (monthly 6 / 0.3, weekly 3 / 0.5, daily 2 / 1, others 1.6 / 1.6).')
bottom_sensitivity = input.string('Normal', 'Sensitivity lows', options = ['Way More', 'More', 'Normal', 'Less', 'Way Less'], inline = 'sens', group = grpTh)
top_sensitivity = input.string('Normal', 'Tops', options = ['Way More', 'More', 'Normal', 'Less', 'Way Less'], inline = 'sens', group = grpTh, tooltip = 'Quick setting: multiplies the thresholds (Way More 0.4, More 0.7, Less 1.3, Way Less 1.8).')
lookback = input.int(280, 'Lookback', minval = 20, inline = 'lb', group = grpTh)
warmup = input.int(20, 'Warm-up bars', minval = 5, inline = 'lb', group = grpTh, tooltip = 'Adaptive mode. Lookback: memory, in bars, of the centre and spreads. No zone before the warm-up.')
sig_top = input.float(1.3, 'Top (σ)', minval = 0.1, step = 0.05, inline = 'sig', group = grpTh)
sig_bottom = input.float(1.25, 'Bottom (σ)', minval = 0.1, step = 0.05, inline = 'sig', group = grpTh)
dark_mult = input.float(1.2, 'Dark zone ×', minval = 1.0, step = 0.05, inline = 'sig', group = grpTh, tooltip = 'Adaptive mode: distance from the centre in standard deviations, measured apart above and below the centre. The dark zone starts this many times further than the light one.')
early_widen = input.float(0.5, 'Early widening', minval = 0.0, step = 0.1, inline = 'early', group = grpTh)
early_bars = input.int(100, 'Full after (bars)', minval = 10, inline = 'early', group = grpTh, tooltip = 'A short history gives unsteady spreads: the adaptive thresholds start wider by Early widening × (√(Full after / bars) − 1), then normal after that many bars.')

// Deviation from each MA, counted in ATRs. Both must be beyond a threshold: the lower one for tops, the higher one for lows.
atr_pct = ta.atr(atr_length) / close * 100
vz_ma1 = f_ma(ma_type, close, length1)
vz_ma2 = f_ma(ma_type, close, length2)
lin1 = f_ma(smoothing_type, (close - vz_ma1) / vz_ma1 * 100, smoothing) / atr_pct
lin2 = f_ma(smoothing_type, (close - vz_ma2) / vz_ma2 * 100, smoothing) / atr_pct
// Adaptive mode measures them on the logarithm of the price: in percent, a price multiplied by ten in a few bars gave
// deviations so large that the thresholds stayed out of reach for years (bitcoin, monthly). Same result on small moves.
// A price at or below zero has no logarithm: percent from there on.
adaptive = th_mode == 'Adaptive'
vz_log = math.log(close)
vz_high = math.max(high, nz(close[1], high))
vz_low = math.min(low, nz(close[1], low))
log_atr = ta.rma(math.log(vz_high / vz_low), atr_length)
log1 = f_ma(smoothing_type, vz_log - f_ma(ma_type, vz_log, length1), smoothing) / log_atr
log2 = f_ma(smoothing_type, vz_log - f_ma(ma_type, vz_log, length2), smoothing) / log_atr
var bool vz_positive = true
if low <= 0 or close <= 0
    vz_positive := false
z1 = adaptive and vz_positive ? log1 : lin1
z2 = adaptive and vz_positive ? log2 : lin2
z_top = math.min(z1, z2)
z_bottom = math.max(z1, z2)
z_mid = (z1 + z2) / 2

// Exponentially weighted centre of z_mid and its spreads above / below it (a crash widens only the lower side).
// Plain running averages at first (alpha = 1 / n): a short history still gets values.
var float vz_centre = na
var float vz_up = 0.0
var float vz_down = 0.0
var int vz_n = 0
if not na(z_mid)
    vz_n := vz_n + 1
    alpha = math.max(2.0 / (lookback + 1), 1.0 / vz_n)
    vz_centre := na(vz_centre) ? z_mid : vz_centre + alpha * (z_mid - vz_centre)
    e = z_mid - vz_centre
    vz_up := vz_up + alpha * ((e > 0 ? e * e : 0.0) - vz_up)
    vz_down := vz_down + alpha * ((e < 0 ? e * e : 0.0) - vz_down)
// x 2: a one-sided variance is half a variance, so 1 sigma keeps its usual meaning
early = 1 + early_widen * math.max(0.0, math.sqrt(early_bars * 1.0 / math.max(vz_n, 1)) - 1)
up_sd = math.sqrt(2 * vz_up) * early
down_sd = math.sqrt(2 * vz_down) * early

top_k = sig_top * f_sens(top_sensitivity)
bottom_k = sig_bottom * f_sens(bottom_sensitivity)
leg_top = (timeframe.ismonthly ? 6.0 : timeframe.isweekly ? 3.0 : timeframe.isdaily ? 2.0 : 1.6) * f_sens(top_sensitivity)
leg_bottom = (timeframe.ismonthly ? 0.3 : timeframe.isweekly ? 0.5 : timeframe.isdaily ? 1.0 : 1.6) * f_sens(bottom_sensitivity)
ready = vz_n >= warmup
top1 = adaptive ? (ready ? vz_centre + top_k * up_sd : na) : leg_top
top2 = adaptive ? (ready ? vz_centre + top_k * dark_mult * up_sd : na) : leg_top * 1.5
bottom1 = adaptive ? (ready ? vz_centre - bottom_k * down_sd : na) : -leg_bottom
bottom2 = adaptive ? (ready ? vz_centre - bottom_k * dark_mult * down_sd : na) : -leg_bottom * 1.5

// 2 = dark green, 1 = light green, -1 = light red, -2 = dark red, 0 = none
vb_state = z_top > top2 ? -2 : z_bottom < bottom2 ? 2 : z_top > top1 ? -1 : z_bottom < bottom1 ? 1 : 0
vb_color = vb_state == -2 ? color.new(color.red, 55) : vb_state == 2 ? color.new(color.green, 55) : vb_state == -1 ? color.new(color.red, 70) : vb_state == 1 ? color.new(color.green, 70) : na`

export const NS_SCRIPTS: ScriptDef[] = [
  make(
    'rsi',
    'NS RSI + EMA',
    'RSI with a direction-colored EMA, an optional second RSI and filled overbought / oversold zones.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Oscillators Galore Lite)

//@version=6
indicator(title = 'NS RSI + EMA', shorttitle = 'NS RSI + EMA', overlay = false)

group1 = 'RSI with EMA'
rsilen = input.int(14, minval = 1, title = 'RSI Length', inline = 'rsi1', group = group1)
rsicolor = input.color(color.new(color.white, 15), title = 'Color', inline = 'rsi1', group = group1)
rsiwidth = input.int(1, options = [1, 2, 3, 4], title = 'Width', inline = 'rsi1', group = group1)
show_rsi2 = input.bool(false, 'Secondary RSI', inline = 'rsi2', group = group1)
rsilen2 = input.int(7, minval = 1, title = 'Length', inline = 'rsi2', group = group1)
rsicolor2 = input.color(color.new(color.white, 60), title = 'Color', inline = 'rsi2', group = group1)
show_rsiema = input.bool(true, title = 'RSI EMA', inline = 'rsiema', group = group1)
rsilenema = input.int(9, minval = 1, title = 'Length', inline = 'rsiema', group = group1)
rsiemawidth = input.int(2, 'Width', options = [1, 2, 3, 4], inline = 'rsiema', group = group1)
rsiemabullcolor = input.color(color.lime, 'Bull', inline = 'rsiema', group = group1)
rsiemabearcolor = input.color(color.red, 'Bear', inline = 'rsiema', group = group1)
${OBOS_ZONES}

rsi = ta.rsi(close, rsilen)
rsi2 = show_rsi2 ? ta.rsi(close, rsilen2) : na
rsiout = ta.ema(rsi, rsilenema)
rsiemacolor = rsiout >= rsiout[1] ? rsiemabullcolor : rsiemabearcolor
plot(rsi2, color = rsicolor2, title = 'RSI2', linewidth = 1)
plot(rsi, color = rsicolor, title = 'RSI', linewidth = math.max(1, rsiwidth))
plot(show_rsiema ? rsiout : na, title = 'RSI EMA', color = rsiemacolor, linewidth = math.max(1, rsiemawidth))
${divergenceBlock(
  [
    ['RSI', 'rsi'],
    ['RSI2', 'rsi2'],
    ['RSI EMA', 'rsiout']
  ],
  'RSI',
  'RSI EMA'
)}
`
  ),
  make(
    'macd',
    'NS PPO',
    'NS PPO: Percentage Price Oscillator (fast MA minus slow MA, in % of the slow MA) around zero, with a volatility-adjusted amplifier, cross dots and divergences.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Oscillators Galore Lite)

//@version=6
indicator(title = 'NS PPO', shorttitle = 'NS PPO', overlay = false)

f_ma(type, source, length) =>
    half = math.floor(length / 2)
    sqrt_len = math.round(math.sqrt(length))
    third = math.floor(half / 3)
    switch type
        "RMA" => ta.rma(source, length)
        "WMA" => ta.wma(source, length)
        "EMA" => ta.ema(source, length)
        "HMA" => ta.wma(2 * ta.wma(source, half) - ta.wma(source, length), sqrt_len)
        "EHMA" => ta.ema(2 * ta.ema(source, half) - ta.ema(source, length), sqrt_len)
        "THMA" => ta.wma(ta.wma(source, third) * 3 - ta.wma(source, math.floor(half / 2)) - ta.wma(source, half), half)
        "DEMA" =>
            e1 = ta.ema(source, length)
            2 * e1 - ta.ema(e1, length)
        "TEMA" =>
            e1 = ta.ema(source, length)
            e2 = ta.ema(e1, length)
            3 * e1 - 3 * e2 + ta.ema(e2, length)
        => ta.sma(source, length)

group_mapd = 'PPO'
ma_type = input.string("EMA", "MA", options=["EMA", "SMA", "WMA", "RMA", "HMA", "EHMA", "THMA", "DEMA", "TEMA"], inline = 'ma', group=group_mapd, tooltip = 'Classic PPO: 12/26 EMA')
length1 = input.int(12, "Fast", inline = 'ma', group=group_mapd)
length2 = input.int(26, "Slow", inline = 'ma', group=group_mapd)
signal_type = input.string("EMA", "Signal", options=["EMA", "SMA", "WMA", "RMA", "HMA", "EHMA", "THMA", "DEMA", "TEMA"], inline = 'signal', group=group_mapd)
signal_smoothing = input.int(9, "Length", minval=1, inline = 'signal', group=group_mapd)
sensitivity = input.float(1.0, "Amplifier", minval = 0.1, step = 0.1, group=group_mapd, tooltip="Higher = taller waves. Adjusts for the asset's volatility. 1 leaves the spread as it is.")
macd_cross_dots = input.bool(true, 'Cross dots', inline = "toggles", group = group_mapd)
macd_cross_triangles = input.bool(true, 'Triangles', inline = "toggles", group = group_mapd)
macd_cross_earlydots = input.bool(true, 'Early dots', inline = "toggles", group = group_mapd)

atr_val = ta.atr(14) / close * 100
cum_vol = ta.cum(nz(atr_val))
valid_count = ta.cum(na(atr_val) ? 0 : 1)
recent_vol_pct = valid_count > 0 ? cum_vol / valid_count : na
final_amp = sensitivity / math.max(recent_vol_pct, 0.001)
ma1 = f_ma(ma_type, close, length1)
ma2 = f_ma(ma_type, close, length2)
// PPO (percentage price oscillator): fast MA minus slow MA, as a percent of the slow MA. The amplifier keeps the old volatility-relative scale.
ppo = (ma1 - ma2) / ma2 * 100
spread = ppo * final_amp
mapd_line = spread
signal_line = f_ma(signal_type, mapd_line, signal_smoothing)
signal_line_early = f_ma(signal_type, mapd_line, math.max(1, signal_smoothing - 5))
hist_display = mapd_line - signal_line
hist_color = hist_display >= 0 ? (hist_display > hist_display[1] ? #26A69A : #B2DFDB) : (hist_display < hist_display[1] ? #FF5252 : #FFCDD2)
macd_crossover = ta.crossover(mapd_line, signal_line)
macd_crossunder = ta.crossunder(mapd_line, signal_line)
hline(0, 'Zero', color = color.new(color.white, 50), linestyle = hline.style_dotted)
plot(hist_display, title="Histogram", style=plot.style_columns, color=color.new(hist_color, 30), histbase=0, linewidth = 5)
plot(mapd_line, title="PPO Line", color=#2962FF, linewidth=1)
plot(signal_line, title="Signal Line", color=#FF6D00, linewidth=1)
plot(macd_cross_dots and (macd_crossover or macd_crossunder) ? signal_line : na, 'PPO Cross', style = plot.style_circles, color = macd_crossover ? color.new(color.teal, 0) : color.new(color.maroon, 0), linewidth = 3)

// Crossover/under of spread vs smoothed (macdhisto zero-cross) 
new_local_top = ta.crossunder(spread, signal_line)
new_local_bottom = ta.crossover(spread, signal_line)
new_early_top = ta.crossunder(spread, ta.highest(signal_line_early, 4))
new_early_bottom = ta.crossover(spread, ta.lowest(signal_line_early, 4))
// Smoothed spread peak signals
plotshape(macd_cross_triangles ? new_local_top : na, title = 'Top Signal', style = shape.triangledown, location = location.top, color = color.red, size = size.tiny)
plotshape(macd_cross_triangles ? new_local_bottom : na, title = 'Bottom Signal', style = shape.triangleup, location = location.bottom, color = color.green, size = size.tiny)
plotshape(macd_cross_earlydots ? new_early_top : na, title = 'Early Top Signal', style = shape.circle, location = location.top, color = color.new(color.red, 70), size = size.tiny)
plotshape(macd_cross_earlydots ? new_early_bottom : na, title = 'Early Bottom Signal', style = shape.circle, location = location.bottom, color = color.new(color.green, 70), size = size.tiny)

${divergenceBlock(
  [
    ['PPO Line', 'mapd_line'],
    ['Histogram', 'hist_display'],
    ['Signal Line', 'signal_line']
  ],
  'PPO Line',
  'Histogram'
)}
`
  ),
  make(
    'dmi',
    'NS DMI + ADX',
    'DMI and ADX with stepped colors, momentum histogram, cross dots, background signals and confirmed-trend dots.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Oscillators Galore Lite)

//@version=6
indicator(title = 'NS DMI + ADX', shorttitle = 'NS DMI + ADX', overlay = false)

group7 = 'DMI and ADX'
show_dmi = input.bool(true, 'DMI (+DI / -DI)', inline = 'show1', group = group7)
show_adx = input.bool(true, 'ADX', inline = 'show1', group = group7)
show_adxhist = input.bool(true, 'Momentum histogram', inline = 'show2', group = group7)
show_adxbg = input.bool(true, 'Background signals', inline = 'show2', group = group7)
lenn = input.int(defval = 14, title = 'DMI length', inline = 'DMI', group = group7)
plusDI_color = input.color(color.new(color.aqua, 0), title = '+DI', inline = 'DMI', group = group7)
minusDI_color = input.color(color.new(color.red, 0), title = '-DI', inline = 'DMI', group = group7)
show_dmidots = input.bool(false, 'DI cross dots on ADX', inline = 'DMI dots', group = group7)
dmicrossbullcolor = input.color(color.new(color.green, 0), title = 'Bull', inline = 'DMI dots', group = group7)
dmicrossbearcolor = input.color(color.new(color.red, 0), title = 'Bear', inline = 'DMI dots', group = group7)

up = ta.change(high)
down = -ta.change(low)
plusDM = na(up) ? na : up > down and up > 0 ? up : 0
minusDM = na(down) ? na : down > up and down > 0 ? down : 0
tr = ta.rma(ta.tr, lenn)
plus = fixnan(100 * ta.rma(plusDM, lenn) / tr)
minus = fixnan(100 * ta.rma(minusDM, lenn) / tr)
sum = plus + minus
adx = 100 * ta.rma(math.abs(plus - minus) / (sum == 0 ? 1 : sum), lenn)

// ADX momentum histogram (only computed if shown)
float strength_momentum = na
color strength_mom_color = color.gray
if show_adxhist
    smoothplus = ta.ema(plus, 3)
    smoothminus = ta.ema(minus, 3)
    strength_momentum := (smoothplus - smoothminus) / 2 //Dividing by 2 for less visual clutter
    strength_mom_color := plus > minus ? (strength_momentum > strength_momentum[1] ? color.new(color.aqua, 20) : color.new(color.blue, 20)) : strength_momentum > strength_momentum[1] ? color.new(color.maroon, 20) : color.new(color.red, 20)
    if plus < 28 and minus < 28
        strength_mom_color := color.new(color.gray, 60)
plot(show_adxhist ? strength_momentum : na, title = 'ADX momentum', style = plot.style_histogram, color = strength_mom_color, linewidth = 3)

adx_low  = input.int(25, 'ADX steps',  minval = 0, maxval = 100, step = 1, inline = 'adxthresholds', tooltip = 'Upper edge of the 13-25 step', group = group7)
adx_mid  = input.int(35, 'Mid',        minval = 0, maxval = 100, step = 1, inline = 'adxthresholds', tooltip = 'Upper edge of the 25-35 step', group = group7)
adx_high = input.int(50, 'High',       minval = 0, maxval = 100, step = 1, inline = 'adxthresholds', tooltip = 'Upper edge of the 35-50 step. Above this, the extreme color is used', group = group7)

adx_color_lower        = input.color(color.new(color.yellow, 80), title = 'Colors 13-25', inline = 'ADX color', group = group7)
adx_color_low          = input.color(color.new(color.yellow, 50), title = '25-35',  inline = 'ADX color', group = group7)
adx_color_high         = input.color(color.new(color.yellow, 0),  title = '35-50',  inline = 'ADX color', group = group7)
adx_color_extreme_high = input.color(color.new(color.orange, 0),  title = '>50',    inline = 'ADX color', group = group7)

// === DMI and ADX Signals === (background and trend dots)
group7b = 'Signals and background'
adxBG_toggle = input.bool(true, 'Absent ADX', inline = 'Absent ADX', group = group7b)
adxBG_value = input.float(13, 'Below', inline = 'Absent ADX', group = group7b)
adxBG_color = input.color(color.new(color.fuchsia, 78), title = 'Background', inline = 'Absent ADX', group = group7b)
adx_color_absent = input.color(color.new(color.fuchsia, 0), title = 'Line', inline = 'Absent ADX', group = group7b)

// Stepped ADX color: <13 | 13-25 | 25-35 | 35-50 | >50
adx_color = adx < adxBG_value ? adx_color_absent : adx < adx_low ? adx_color_lower : adx < adx_mid ? adx_color_low : adx <= adx_high ? adx_color_high : adx_color_extreme_high
plot(show_adx ? adx : na, title = 'ADX', color = adx_color, linewidth = 2)
plot(show_dmi ? plus : na, title = '+DI', color = plusDI_color)
plot(show_dmi ? minus : na, title = '-DI', color = minusDI_color)
dmi_trend_color = plus > minus ? color.new(color.green, 60) : color.new(color.red, 60)

// DMI and ADX potential end of trends (background color close signals)
dmitrend_limit = input.int(30, 'ADX extremum signals over', group = group7b, tooltip = 'ADX extremums aim to predict end of trends. Very sensitive / early close position signals, negated by following continuation signals.')
dmitrend_bear_toggle = input.bool(true, 'Close long', inline = 'ADX signals colors', group = group7b)
dmiBG_endofbull_color = input.color(color.new(color.red, 70), '', inline = 'ADX signals colors', group = group7b)
dmitrend_bull_toggle = input.bool(true, 'Close short', inline = 'ADX signals colors', group = group7b)
dmiBG_endofbear_color = input.color(color.new(color.lime, 70), '', inline = 'ADX signals colors', group = group7b)
dmitrend_continuation_toggle = input.bool(true, 'Continuation', inline = 'ADX continuation', group = group7b)
adx_cont_bull_color = input.color(color.new(color.blue, 70), 'Bull', inline = 'ADX continuation', group = group7b)
adx_cont_bear_color = input.color(color.new(color.orange, 70), 'Bear', inline = 'ADX continuation', group = group7b)
confirmed_trend_toggle = input.bool(true, 'Confirmed trend dots', inline = 'confirmed_trend', group = group7b)
confirmed_trend_dynamic = input.bool(true, 'Dynamic', inline = 'confirmed_trend', group = group7b, tooltip = 'Green or red dot if trending (ADX > Extremums signal), no dot if not. Dynamic: hides dots after end-of-trend signals (ADX peaks) until a continuation signal occurs. By design, it requires an ADX reset below (extremums = 30 default) to change colors or start a new trend.')
is_adx_peak = adx[1] > dmitrend_limit and adx < adx[1] and adx[1] > adx[2]
is_adx_continuation = adx[1] > dmitrend_limit and adx > adx[1] and adx[1] < adx[2]
adx_continuation_color = plus > minus ? adx_cont_bull_color : adx_cont_bear_color
combined_bg_color = adxBG_toggle and adx <= adxBG_value ? adxBG_color : is_adx_peak and plus[1] > minus[1] and dmitrend_bear_toggle ? dmiBG_endofbull_color : is_adx_peak and minus[1] > plus[1] and dmitrend_bull_toggle ? dmiBG_endofbear_color : is_adx_continuation and dmitrend_continuation_toggle ? adx_continuation_color : na
bgcolor(show_adxbg ? combined_bg_color : na, title = 'ADX absent, end of trend or continuation (ADX extremum)')
// === DMI cross dots ===
DIplus_crossover = ta.crossover(plus, minus)
DIminus_crossover = ta.crossover(minus, plus)
plot(show_dmidots and (DIplus_crossover or DIminus_crossover) ? adx : na, 'DMI Cross', style = plot.style_circles, color = DIplus_crossover ? dmicrossbullcolor : dmicrossbearcolor, linewidth = 2)

var bool hide_after_peak = false
if is_adx_peak and (plus[1] > minus[1] and dmitrend_bear_toggle or minus[1] > plus[1] and dmitrend_bull_toggle)
    hide_after_peak := true
if is_adx_continuation or adx > dmitrend_limit and adx[1] <= dmitrend_limit
    hide_after_peak := false
base_trend_color = adx > dmitrend_limit ? dmi_trend_color : color.new(color.black, 100)
dmi_confirmed_trend_color = confirmed_trend_dynamic and hide_after_peak ? color.new(color.black, 100) : base_trend_color
plotshape(show_adx and confirmed_trend_toggle ? true : false, title = 'DMI Confirmed trends', style = shape.circle, color = dmi_confirmed_trend_color, location = location.top)
`
  ),
  make(
    'stoch',
    'NS Stochastic',
    'Stochastic oscillator (%K and %D).',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Oscillators Galore Lite)

//@version=6
indicator(title = 'NS Stochastic', shorttitle = 'NS Stoch', overlay = false)

group2 = 'Stochastics'
k_length = input.int(title = '%K Length', defval = 14, minval = 1, inline = 'k', group = group2)
k_smooth = input.int(defval = 1, title = 'Smoothing', minval = 1, inline = 'k', group = group2)
d_length = input.int(title = '%D', defval = 3, minval = 1, inline = 'k', group = group2, tooltip = 'Length of the %D line: a moving average of %K.')
stoch_k = ta.sma(ta.stoch(close, high, low, k_length), k_smooth)
stoch_d = ta.sma(stoch_k, d_length)
${obosLevels(80, 20)}
plot(stoch_k, '%K', color = color.new(color.fuchsia, 40))
plot(stoch_d, '%D', color = color.new(color.yellow, 40))
${divergenceBlock([
  ['%K', 'stoch_k'],
  ['%D', 'stoch_d']
])}
`
  ),
  make(
    'stochrsi',
    'NS Stochastic RSI',
    'Stochastic of the RSI (K and D).',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Oscillators Galore Lite)

//@version=6
indicator(title = 'NS Stochastic RSI', shorttitle = 'NS Stoch RSI', overlay = false)

group3 = 'Stochastic RSI'
lengthRSI = input.int(14, 'RSI Length', minval = 1, inline = 'len', group = group3)
lengthStoch = input.int(14, 'Stochastic', minval = 1, inline = 'len', group = group3)
smoothK = input.int(3, 'K smoothing', minval = 1, inline = 'smooth', group = group3)
smoothD = input.int(3, 'D', minval = 1, inline = 'smooth', group = group3)
srsi_rsi = ta.rsi(close, lengthRSI)
srsi_k = ta.sma(ta.stoch(srsi_rsi, srsi_rsi, srsi_rsi, lengthStoch), smoothK)
srsi_d = ta.sma(srsi_k, smoothD)
${obosLevels(80, 20)}
plot(srsi_k, 'K', color = color.new(#2962FF, 0))
plot(srsi_d, 'D', color = color.new(#FF6D00, 0))
${divergenceBlock([
  ['K', 'srsi_k'],
  ['D', 'srsi_d']
])}
`
  ),
  make(
    'hvp',
    'NS HVP Percentile',
    'Historical volatility percentile with its moving average.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Oscillators Galore Lite)

//@version=6
indicator(title = 'NS HVP Percentile', shorttitle = 'NS HVP', overlay = false)

group4 = 'HVP Percentile And SMA'
lengthHVP = input.int(title = 'HVP Length', defval = 30, minval = 1, inline = 'len', group = group4)
annualLength = input.int(title = 'Annual', defval = 252, minval = 1, inline = 'len', group = group4, tooltip = 'Use 252 for traditional markets; 365 for crypto.')
hvpstyle = input.bool(title = 'Histogram', defval = true, inline = 'look', group = group4)
hvpHist_color = input.color(color.new(color.aqua, 80), title = 'Color', inline = 'look', group = group4)
hvpLine_color = input.color(color.new(color.aqua, 0), title = 'Line', inline = 'look', group = group4)
hvpSMA_color = input.color(color.new(color.blue, 0), title = 'SMA', inline = 'look', group = group4)
rep = input.bool(false, 'Allow repainting (use after hours)', group = group4)
srcHVP = rep ? close : close[1]
r = math.log(srcHVP / nz(srcHVP[1], srcHVP))
rAvg = ta.sma(r, lengthHVP)
hv = math.sqrt(math.sum(math.pow(r - rAvg, 2), lengthHVP) / (lengthHVP - 1)) * math.sqrt(annualLength)
hvp = ta.percentrank(hv, annualLength)
hvpSma = ta.sma(hvp, lengthHVP)
plot(hvp, title = 'HVP', style = hvpstyle ? plot.style_columns : plot.style_line, linewidth = math.max(1, hvpstyle ? na : 1), color = hvpstyle ? hvpHist_color : hvpLine_color)
plot(hvpSma, title = 'HVPSMA', linewidth = 1, color = hvpSMA_color)
`
  ),
  make(
    'uo',
    'NS Ultimate Oscillator',
    'Ultimate oscillator (fast, middle and slow periods).',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Oscillators Galore Lite)

//@version=6
indicator(title = 'NS Ultimate Oscillator', shorttitle = 'NS UO', overlay = false)

f_uo_avg(bpv, trv, len) =>
    math.sum(bpv, len) / math.sum(trv, len)

group5 = 'Ultimate Oscillator (UO)'
uo_length1 = input.int(7, minval = 1, title = 'Fast length', inline = 'uo', group = group5)
uo_length2 = input.int(14, minval = 1, title = 'Middle', inline = 'uo', group = group5)
uo_length3 = input.int(28, minval = 1, title = 'Slow', inline = 'uo', group = group5)
high_ = math.max(high, close[1])
low_ = math.min(low, close[1])
bp = close - low_
tr_ = high_ - low_
uo_out = 100 * (4 * f_uo_avg(bp, tr_, uo_length1) + 2 * f_uo_avg(bp, tr_, uo_length2) + f_uo_avg(bp, tr_, uo_length3)) / 7
${obosLevels(70, 30)}
plot(uo_out, color = color.rgb(212, 0, 117), title = 'Ultimate Oscillator')
${divergenceBlock([['UO', 'uo_out']])}
`
  ),
  make(
    'mfi',
    'NS Money Flow Index',
    'Money flow index.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Oscillators Galore Lite)

//@version=6
indicator(title = 'NS Money Flow Index', shorttitle = 'NS MFI', overlay = false)

group6 = 'Money Flow Index (MFI)'
mfilength = input.int(title = 'Length', defval = 14, minval = 1, maxval = 2000, group = group6)
mf = ta.mfi(hlc3, mfilength)
${obosLevels(80, 20)}
plot(mf, 'MF', color = color.new(color.teal, 0))
${divergenceBlock([['MFI', 'mf']])}
`
  ),
  make(
    'galore',
    'NS Oscillators Galore Lite',
    'All the oscillators of the suite in one pane: RSI + EMA, relative MACD, DMI/ADX, stochastics, HVP, UO, MFI and divergences.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824

//@version=6

// ═══════════════════════════════════════════════════════════════
// LITE VERSION
// Removed : Metrics table (+ f_format_value), Wavetrend, PPO, Relative ATR, request.security.
// Every calculation is gated behind its toggle: nothing is computed when a toggle is off,
// unless that oscillator is selected as a divergence source (see need_* flags).
// The compiler warnings "should be called on each calculation for consistency" on the gated
// blocks are expected and harmless: the gates only depend on inputs, so they are constant on every bar.
// ═══════════════════════════════════════════════════════════════

indicator(title = 'NS Oscillators Galore Lite', shorttitle = 'NS Osc. Galore', overlay = false)

// Toggles
group0 = 'Toggles'
show_rsi_ema = input.bool(title = 'RSI + EMA', defval = true, inline = "RSI_toggles", group = group0)
show_rsi2 = input.bool(false, "Secondary RSI", inline = "RSI_toggles", group = group0)
show_macd = input.bool(title = 'Relative MacD', defval = true, inline = 'macd', group = group0, tooltip = 'PPO-based MacD (percentage price oscillator) normalized around 50, with a volatility-adjusted amplifier to make it visible.')
volatility_zones_toggle = input.bool(true, "Volatility circles", inline = 'macd', group=group0, tooltip = "Shows overextended volatility, might indicate reversal or end of trend")
show_dmi = input.bool(title = 'DMI', defval = true, inline = 'dmi', group = group0)
show_dmidots = input.bool(title = 'DI cross dots on ADX', defval = true, inline = 'dmi', group = group0)
show_adx = input.bool(title = 'ADX + Top trend dots', defval = true, inline = 'adx', group = group0)
show_adxhist = input.bool(title = 'Histogram', defval = true, inline = 'adx', group = group0)
show_adxbg = input.bool(title = 'BG', defval = true, inline = 'adx', group = group0)
show_stoch = input.bool(title = 'Stochastics', defval = false, inline = 'osc1', group = group0)
show_stochrsi = input.bool(title = 'Stochastic RSI', defval = false, inline = 'osc1', group = group0)
show_hvp = input.bool(title = 'HVP', defval = false, inline = 'osc1', group = group0)
show_uo = input.bool(title = 'Ultimate Oscillator (UO)', defval = false, inline = 'osc2', group = group0)
show_mfi = input.bool(title = 'Money Flow Index (MFI)', defval = false, inline = 'osc2', group = group0)
show_divergences = input.bool(title = 'Divergences', defval = true, inline = 'Divergences', group = group0)
div_source = input.string(title = 'Source', defval = 'RSI', options = ['RSI', 'RSI2', 'RSIEMA', 'MACD Line', 'MACD Histogram', 'UO', 'MFI'], inline = 'Divergences', group = group0)
div_price = input.string(title = 'Price', defval = 'Wicks', options = ['Wicks', 'Close'], inline = 'Divergences', group = group0)
show_divergences2 = input.bool(title = 'Secondary divergences', defval = true, inline = 'Div2', group = group0)
div2_source = input.string(title = 'Source 2', defval = 'MACD Line', options = ['RSI', 'RSI2', 'RSIEMA', 'MACD Line', 'MACD Histogram', 'UO', 'MFI'], inline = 'Div2', group = group0)

// Is an oscillator the source of an enabled divergence series? If so, it must be computed even when its own toggle is off.
used_by_div(name) =>
    (show_divergences and div_source == name) or (show_divergences2 and div2_source == name)

// HORIZONTAL LINES & OB/OS REGIONS
group0b = 'Horizontal Lines and Zones'
hide_osob = input.bool(title = 'Hide All (Main Override)', defval = false, group = group0b)
median_toggle = input.bool(true, 'Median 50', group = group0b)
overbought_extreme_toggle = input.bool(true, 'Bull extreme', inline = 'Bull', group = group0b)
overbought_extreme = input.int(90, '', inline = 'Bull', group = group0b)
overbought_high_toggle = input.bool(true, 'Overbought', inline = 'Bull', group = group0b)
overbought_high = input.int(80, '', inline = 'Bull', group = group0b)
bullzone_toggle = input.bool(true, 'Zones Bull', inline = 'zones', group = group0b)
bullzone = input.int(65, '', inline = 'zones', group = group0b)
bearzone_toggle = input.bool(true, 'Bear', inline = 'zones', group = group0b)
bearzone = input.int(35, '', inline = 'zones', group = group0b)
oversold_low_toggle = input.bool(true, 'Oversold', inline = 'Bear', group = group0b)
oversold_low = input.int(20, '', inline = 'Bear', group = group0b)
oversold_extreme_toggle = input.bool(true, 'Extreme', inline = 'Bear', group = group0b)
oversold_extreme = input.int(10, '', inline = 'Bear', group = group0b)
fill_extremes = input.bool(true, 'Fill Background', inline = 'Extremes Fill', group = group0b)
fill_switch = input.string("Extremes", title = ' ', options = ["Extremes", "Bear/Bull Zones"], inline = 'Extremes Fill', group = group0b)
fill_col_upper = input.color(color.new(#ff5252, 80), title = 'Top', inline = 'Fill', group = group0b)
fill_col_lower = input.color(color.new(#2196f3, 85), title = 'Bottom', inline = 'Fill', group = group0b)

median = hline(median_toggle and not hide_osob ? 50 : na, color = color.new(color.white, 50), linestyle = hline.style_dotted, title = 'Median')
overbought_extreme_line = hline(overbought_extreme_toggle and not hide_osob ? overbought_extreme : na, color = #ef5350, linestyle = hline.style_dotted, title = 'Overbough Extreme')
overbought_high_line = hline(overbought_high_toggle and not hide_osob ? overbought_high : na, color = #ef5350, linestyle = hline.style_dotted, title = 'Overbought')
bullzone_line = hline(bullzone_toggle and not hide_osob ? bullzone : na, color = color.new(color.green, 50), linestyle = hline.style_dashed, title = 'Bull Zone')
bearzone_line = hline(bearzone_toggle and not hide_osob ? bearzone : na, color = color.new(color.red, 50), linestyle = hline.style_dashed, title = 'Bear Zone')
oversold_low_line = hline(oversold_low_toggle and not hide_osob ? oversold_low : na, color = #2196f3, linestyle = hline.style_dotted, title = 'Oversold')
oversold_extreme_line = hline(oversold_extreme_toggle and not hide_osob ? oversold_extreme : na, color = #2196f3, linestyle = hline.style_dotted, title = 'Oversold Extreme')
fillConditionOB = fill_extremes and not hide_osob and overbought_extreme_toggle and overbought_high_toggle
fillConditionOS = fill_extremes and not hide_osob and oversold_low_toggle and oversold_extreme_toggle
// Background fill using boxes (updated on the last bar only => ~zero execution cost, and no plot slots used).
var ob_box = box.new(na, na, na, na, extend=extend.both, border_width=0)
var os_box = box.new(na, na, na, na, extend=extend.both, border_width=0)
if barstate.islast
    ob_top = overbought_extreme_toggle and not hide_osob ? overbought_extreme : na
    ob_bot = not hide_osob ? (fill_switch == "Extremes" ? overbought_high : bullzone) : na
    os_bot = oversold_extreme_toggle and not hide_osob ? oversold_extreme : na
    os_top = not hide_osob ? (fill_switch == "Extremes" ? oversold_low : bearzone) : na
    box.set_top(ob_box, ob_top)
    box.set_bottom(ob_box, ob_bot)
    box.set_bgcolor(ob_box, fillConditionOB ? fill_col_upper : na)
    box.set_top(os_box, os_top)
    box.set_bottom(os_box, os_bot)
    box.set_bgcolor(os_box, fillConditionOS ? fill_col_lower : na)

// SHARED FUNCTIONS
// Function to apply the selected moving average (only the selected branch runs on each bar)
f_ma(type, source, length) =>
    half = math.floor(length / 2)
    sqrt_len = math.round(math.sqrt(length))
    third = math.floor(half / 3)
    switch type
        "RMA" => ta.rma(source, length)
        "WMA" => ta.wma(source, length)
        "EMA" => ta.ema(source, length)
        "HMA" => ta.wma(2 * ta.wma(source, half) - ta.wma(source, length), sqrt_len)
        "EHMA" => ta.ema(2 * ta.ema(source, half) - ta.ema(source, length), sqrt_len)
        "THMA" => ta.wma(ta.wma(source, third) * 3 - ta.wma(source, math.floor(half / 2)) - ta.wma(source, half), half)
        "DEMA" =>
            e1 = ta.ema(source, length)
            2 * e1 - ta.ema(e1, length)
        "TEMA" =>
            e1 = ta.ema(source, length)
            e2 = ta.ema(e1, length)
            3 * e1 - 3 * e2 + ta.ema(e2, length)
        => ta.sma(source, length)

f_inRange(cond, rangeLower, rangeUpper) =>
    bars = ta.barssince(cond == true)
    rangeLower <= bars and bars <= rangeUpper

f_uo_avg(bpv, trv, len) =>
    math.sum(bpv, len) / math.sum(trv, len)

// === RSI and RSIEMA ===
group1 = 'RSI with EMA'
rsisrc = close
rsilen = input.int(14, minval = 1, title = 'RSI Length', inline = 'rsi1', group = group1)
rsicolor = input.color(color.new(color.white, 15), title = 'Color', inline = 'rsi1', group = group1)
rsiwidth = input.int(1, options = [1, 2, 3, 4], title = 'Width', inline = 'rsi1', group = group1)
rsilen2 =  input.int(7, minval = 1, title = 'RSI2 Length', inline = 'rsi2', group = group1)
rsicolor2 = input.color(color.new(color.white, 60), title = 'Color', inline = 'rsi2', group = group1)
rsiwidth2 = input.int(1, options = [1, 2, 3, 4], title = 'Width', inline = 'rsi2', group = group1)
show_rsiema = input.bool(title = 'RSIEMA', defval = true, inline = 'rsiema', group = group1)
rsilenema = input.int(9, minval = 1, title = 'Length', inline = 'rsiema', group = group1)
rsiemawidth = input.int(2, "Width", options = [1, 2, 3, 4], inline = 'rsiema', group = group1)
rsiemabullcolor = input.color(color.new(color.lime, 0), 'Bull', inline = 'rsiema', group = group1)
rsiemabearcolor = input.color(color.new(color.red, 0), 'Bear', inline = 'rsiema', group = group1)

var bool need_rsiema = (show_rsi_ema and show_rsiema) or used_by_div('RSIEMA')
var bool need_rsi = show_rsi_ema or need_rsiema or used_by_div('RSI')
var bool need_rsi2 = show_rsi2 or used_by_div('RSI2')

float rsi = na
float rsi2 = na
float rsiout = na
if need_rsi
    rsi := ta.rsi(rsisrc, rsilen)
if need_rsi2
    rsi2 := ta.rsi(rsisrc, rsilen2)
if need_rsiema
    rsiout := ta.ema(rsi, rsilenema)
rsiemacolor = rsiout >= rsiout[1] ? rsiemabullcolor : rsiemabearcolor
plot(show_rsi2 ? rsi2 : na, color = rsicolor2, title = 'RSI2', linewidth = math.max(1, rsiwidth2))
plot(show_rsi_ema ? rsi : na, color = rsicolor, title = 'RSI', linewidth = math.max(1, rsiwidth))
plot(show_rsi_ema and show_rsiema ? rsiout : na, title = 'RSI EMA', color = rsiemacolor, linewidth = math.max(1, rsiemawidth))

// === RELATIVE MAPD-CD (50-centered) ===
group_mapd = 'Relative MaPD-CD Oscillator'
ma_type = input.string("EMA", "MA Type", options=["EMA", "SMA", "WMA", "RMA", "HMA", "EHMA", "THMA", "DEMA", "TEMA"], inline="MA", group=group_mapd, tooltip = 'Default for MACD is 12/26EMA')
length1 = input.int(12, "Short", inline="MA", group=group_mapd)
length2 = input.int(26, "Long", inline="MA", group=group_mapd)
smoothing_mapd = input.int(3, "Deviation Smoothing", inline="smoothing", group=group_mapd, tooltip = 'This normalized version uses price deviation % from moving averages to get a % value on each bar rather than an absolute value. Deviation smoothing is the smoothing of the deviation % line (hidden).')
smoothing_type = input.string("EMA", "Type", options=["EMA", "SMA", "WMA", "RMA", "HMA", "EHMA", "THMA", "DEMA", "TEMA"], inline="smoothing", group=group_mapd)
signal_smoothing = input.int(9, "Signal Smoothing", minval=1, inline="sig", group=group_mapd, tooltip='Same as signal length in traditional MACD.')
signal_type = input.string("EMA", "Type", options=["EMA", "SMA", "WMA", "RMA", "HMA", "EHMA", "THMA", "DEMA", "TEMA"], inline="sig", group=group_mapd)
sensitivity = input.float(10.0, "Amplifier", minval = 0.1, step = 0.1, group=group_mapd, tooltip="Higher = taller waves. This automatically adjusts for both the asset's volatility and the timeframe.")
macd_cross_dots = input.bool(true, 'MACD cross dots', inline = 'signals', tooltip = 'Dots appear when MACD line crosses signal line. Circles at bottom of pane show overextended moves (potential reversals or end of move).', group = group_mapd)

// Volatility Zones inputs
group_vol = "Volatility Zones"
top_sensitivity_string = input.string("Normal", title= "Sensitivity Tops", inline="volsensitivity", group=group_vol, options=["Way Less", "Less", "Normal", "More", "Way More"])
btm_sensitivity_string = input.string("Normal", title= "Lows", inline="volsensitivity", group=group_vol, options=["Way Less", "Less", "Normal", "More", "Way More"])

var bool need_macd = show_macd or used_by_div('MACD Line') or used_by_div('MACD Histogram')
var bool need_vol_zones = show_macd and volatility_zones_toggle

float atr_val = na
float dev1_smooth = na
float dev2_smooth = na
float mapd_line = na
float signal_line = na
float hist_display = na
color hist_color = color.gray
bool macd_crossover = false
bool macd_crossunder = false

if need_macd
    // Volatility-based auto-scale (ATR% averaged over the whole history)
    atr_val := ta.atr(14) / close * 100
    cum_vol = ta.cum(nz(atr_val))
    valid_count = ta.cum(na(atr_val) ? 0 : 1)
    recent_vol_pct = valid_count > 0 ? cum_vol / valid_count : na
    final_amp = sensitivity / math.max(recent_vol_pct, 0.001)
    // Core calculations
    ma1 = f_ma(ma_type, close, length1)
    ma2 = f_ma(ma_type, close, length2)
    dev1 = (close - ma1) / ma1 * 100
    dev2 = (close - ma2) / ma2 * 100
    dev1_smooth := f_ma(smoothing_type, dev1, smoothing_mapd)
    dev2_smooth := f_ma(smoothing_type, dev2, smoothing_mapd)
    // PPO (percentage price oscillator): fast MA minus slow MA, as a percent of the slow MA. The amplifier keeps the old volatility-relative scale.
    ppo = (ma1 - ma2) / ma2 * 100
    spread = ppo * final_amp
    mapd_line := 50 + spread
    signal_line := f_ma(signal_type, mapd_line, signal_smoothing)
    hist = mapd_line - signal_line
    hist_display := 50 + hist
    hist_color := hist_display >= 50 ? (hist_display > hist_display[1] ? #26A69A : #B2DFDB) : (hist_display < hist_display[1] ? #FF5252 : #FFCDD2)
    macd_crossover := ta.crossover(mapd_line, signal_line)
    macd_crossunder := ta.crossunder(mapd_line, signal_line)

plot(show_macd ? hist_display : na, title="Histogram", style=plot.style_columns, color=color.new(hist_color, 30), histbase=50, linewidth = 5)
plot(show_macd ? mapd_line : na, title="MACD Line", color=#2962FF, linewidth=1)
plot(show_macd ? signal_line : na, title="Signal Line", color=#FF6D00, linewidth=1)
plot(show_macd and macd_cross_dots and (macd_crossover or macd_crossunder) ? signal_line : na, 'MacD Cross', style = plot.style_circles, color = macd_crossover ? color.new(color.teal, 0) : color.new(color.maroon, 0), linewidth = 3)

// Volatility zones (reuses atr_val computed above)
bool vol_signal = false
color combined_vol_color = na
if need_vol_zones
    top_mult = switch top_sensitivity_string
        "Way Less" => 1.8
        "Less"     => 1.3
        "More"     => 0.7
        "Way More" => 0.4
        => 1.0
    btm_mult = switch btm_sensitivity_string
        "Way Less" => 1.8
        "Less"     => 1.3
        "More"     => 0.7
        "Way More" => 0.4
        => 1.0
    base_top = timeframe.ismonthly ? 6.0 : timeframe.isweekly ? 3.0 : timeframe.isdaily ? 2.0 : 1.6
    base_btm = timeframe.ismonthly ? 0.3 : timeframe.isweekly ? 0.5 : timeframe.isdaily ? 1.0 : 1.6
    top_thresh1 = atr_val * (base_top * top_mult)
    btm_thresh1 = -atr_val * (base_btm * btm_mult)
    top_thresh2 = top_thresh1 * 1.5
    btm_thresh2 = btm_thresh1 * 1.5
    is_top_zone1 = dev1_smooth > top_thresh1 and dev2_smooth > top_thresh1
    is_top_zone2 = dev1_smooth > top_thresh2 and dev2_smooth > top_thresh2
    is_btm_zone1 = dev1_smooth < btm_thresh1 and dev2_smooth < btm_thresh1
    is_btm_zone2 = dev1_smooth < btm_thresh2 and dev2_smooth < btm_thresh2
    combined_vol_color := is_top_zone2 ? color.new(color.red, 0) : is_top_zone1 ? color.new(color.red, 70) : is_btm_zone2 ? color.new(color.green, 0) : is_btm_zone1 ? color.new(color.green, 70) : na
    vol_signal := is_top_zone1 or is_btm_zone1
plotshape(vol_signal, title="Volatility Signals", style=shape.circle, location=location.bottom, color=combined_vol_color, size=size.tiny)

// === DMI and ADX ===
group7 = 'DMI and ADX'
lenn = input.int(defval = 14, title = 'DMI length', inline = 'DMI', group = group7)
plusDI_color = input.color(color.new(color.aqua, 0), title = '+DI', inline = 'DMI', group = group7)
minusDI_color = input.color(color.new(color.red, 0), title = '-DI', inline = 'DMI', group = group7)
dmicrossbullcolor = input.color(color.new(color.green, 0), title = 'Bull', inline = 'DMI dots', group = group7)
dmicrossbearcolor = input.color(color.new(color.red, 0), title = 'Bear', inline = 'DMI dots', group = group7)
up = ta.change(high)
down = -ta.change(low)
plusDM = na(up) ? na : up > down and up > 0 ? up : 0
minusDM = na(down) ? na : down > up and down > 0 ? down : 0
tr = ta.rma(ta.tr, lenn)
plus = fixnan(100 * ta.rma(plusDM, lenn) / tr)
minus = fixnan(100 * ta.rma(minusDM, lenn) / tr)
sum = plus + minus
adx = 100 * ta.rma(math.abs(plus - minus) / (sum == 0 ? 1 : sum), lenn)

// ADX momentum histogram (only computed if shown)
float strength_momentum = na
color strength_mom_color = color.gray
if show_adxhist
    smoothplus = ta.ema(plus, 3)
    smoothminus = ta.ema(minus, 3)
    strength_momentum := (smoothplus - smoothminus) / 2 //Dividing by 2 for less visual clutter
    strength_mom_color := plus > minus ? (strength_momentum > strength_momentum[1] ? color.new(color.aqua, 20) : color.new(color.blue, 20)) : strength_momentum > strength_momentum[1] ? color.new(color.maroon, 20) : color.new(color.red, 20)
    if plus < 28 and minus < 28
        strength_mom_color := color.new(color.gray, 60)
plot(show_adxhist ? strength_momentum : na, title = 'ADX momentum', style = plot.style_histogram, color = strength_mom_color, linewidth = 3)

adx_low  = input.int(25, 'ADX steps',  minval = 0, maxval = 100, step = 1, inline = 'adxthresholds', tooltip = 'Upper edge of the 13-25 step', group = group7)
adx_mid  = input.int(35, 'Mid',               minval = 0, maxval = 100, step = 1, inline = 'adxthresholds', tooltip = 'Upper edge of the 25-35 step', group = group7)
adx_high = input.int(50, 'High',              minval = 0, maxval = 100, step = 1, inline = 'adxthresholds', tooltip = 'Upper edge of the 35-50 step. Above this, the extreme color is used', group = group7)

adx_color_lower        = input.color(color.new(color.yellow, 80), title = 'Colors 13-25', inline = 'ADX color', group = group7)
adx_color_low          = input.color(color.new(color.yellow, 50), title = '25-35',  inline = 'ADX color', group = group7)
adx_color_high         = input.color(color.new(color.yellow, 0),  title = '35-50',  inline = 'ADX color', group = group7)
adx_color_extreme_high = input.color(color.new(color.orange, 0),  title = '>50',    inline = 'ADX color', group = group7)

// === DMI and ADX Signals === (background and trend dots)
group7b = 'DMI and ADX Signals and background'
adxBG_toggle = input.bool(true, 'Absent ADX', inline = 'Absent ADX', group = group7b)
adxBG_value = input.float(13, 'Below', inline = 'Absent ADX', group = group7b)
adxBG_color = input.color(color.new(color.fuchsia, 78), title = 'Background', inline = 'Absent ADX', group = group7b)
adx_color_absent = input.color(color.new(color.fuchsia, 0), title = 'Line', inline = 'Absent ADX', group = group7b)

// Stepped ADX color: <13 | 13-25 | 25-35 | 35-50 | >50
adx_color = adx < adxBG_value ? adx_color_absent : adx < adx_low ? adx_color_lower : adx < adx_mid ? adx_color_low : adx <= adx_high ? adx_color_high : adx_color_extreme_high
plot(show_adx ? adx : na, title = 'ADX', color = adx_color, linewidth = 2)
plot(show_dmi ? plus : na, title = '+DI', color = plusDI_color)
plot(show_dmi ? minus : na, title = '-DI', color = minusDI_color)
dmi_trend_color = plus > minus ? color.new(color.green, 60) : color.new(color.red, 60)

// DMI and ADX potential end of trends (background color close signals)
dmitrend_limit = input.int(30, 'ADX extremum signals over', group = group7b, tooltip = 'ADX extremums aim to predict end of trends. Very sensitive / early close position signals, negated by following continuation signals.')
dmitrend_bear_toggle = input.bool(true, 'Close long', inline = 'ADX signals colors', group = group7b)
dmiBG_endofbull_color = input.color(color.new(color.red, 70), '', inline = 'ADX signals colors', group = group7b)
dmitrend_bull_toggle = input.bool(true, 'Close short', inline = 'ADX signals colors', group = group7b)
dmiBG_endofbear_color = input.color(color.new(color.lime, 70), '', inline = 'ADX signals colors', group = group7b)
dmitrend_continuation_toggle = input.bool(true, 'Continuation', inline = 'ADX continuation', group = group7b)
adx_cont_bull_color = input.color(color.new(color.blue, 70), 'Bull', inline = 'ADX continuation', group = group7b)
adx_cont_bear_color = input.color(color.new(color.orange, 70), 'Bear', inline = 'ADX continuation', group = group7b)
confirmed_trend_toggle = input.bool(true, 'Confirmed trend dots', inline = 'confirmed_trend', group = group7b)
confirmed_trend_dynamic = input.bool(true, 'Dynamic', inline = 'confirmed_trend', group = group7b, tooltip = 'Green or red dot if trending (ADX > Extremums signal), no dot if not. Dynamic: hides dots after end-of-trend signals (ADX peaks) until a continuation signal occurs. By design, it requires an ADX reset below (extremums = 30 default) to change colors or start a new trend.')
is_adx_peak = adx[1] > dmitrend_limit and adx < adx[1] and adx[1] > adx[2]
is_adx_continuation = adx[1] > dmitrend_limit and adx > adx[1] and adx[1] < adx[2]
adx_continuation_color = plus > minus ? adx_cont_bull_color : adx_cont_bear_color
combined_bg_color = adxBG_toggle and adx <= adxBG_value ? adxBG_color : is_adx_peak and plus[1] > minus[1] and dmitrend_bear_toggle ? dmiBG_endofbull_color : is_adx_peak and minus[1] > plus[1] and dmitrend_bull_toggle ? dmiBG_endofbear_color : is_adx_continuation and dmitrend_continuation_toggle ? adx_continuation_color : na
bgcolor(show_adxbg ? combined_bg_color : na, title = 'ADX absent, end of trend or continuation (ADX extremum)')
// === DMI cross dots ===
DIplus_crossover = ta.crossover(plus, minus)
DIminus_crossover = ta.crossover(minus, plus)
plot(show_dmidots and show_adx and (DIplus_crossover or DIminus_crossover) ? adx : na, 'DMI Cross', style = plot.style_circles, color = DIplus_crossover ? dmicrossbullcolor : dmicrossbearcolor, linewidth = 2)

var bool hide_after_peak = false
if is_adx_peak and (plus[1] > minus[1] and dmitrend_bear_toggle or minus[1] > plus[1] and dmitrend_bull_toggle)
    hide_after_peak := true
if is_adx_continuation or adx > dmitrend_limit and adx[1] <= dmitrend_limit
    hide_after_peak := false
base_trend_color = adx > dmitrend_limit ? dmi_trend_color : color.new(color.black, 100)
dmi_confirmed_trend_color = confirmed_trend_dynamic and hide_after_peak ? color.new(color.black, 100) : base_trend_color
plotshape(show_adx and confirmed_trend_toggle ? true : false, title = 'DMI Confirmed trends', style = shape.circle, color = dmi_confirmed_trend_color, location = location.top)

// === Stochastics ===
group2 = 'Stochastics'
k_length = input.int(title = '%K Length', defval = 14, minval = 1, inline = 'k', group = group2)
k_smooth = input.int(defval = 1, title = 'Smoothing', minval = 1, inline = 'k', group = group2)
d_length = input.int(title = '%D', defval = 3, minval = 1, inline = 'k', group = group2, tooltip = 'Length of the %D line: a moving average of %K.')
float stoch_k = na
float stoch_d = na
if show_stoch
    stoch_k := ta.sma(ta.stoch(close, high, low, k_length), k_smooth)
    stoch_d := ta.sma(stoch_k, d_length)
plot(show_stoch ? stoch_k : na, color = color.new(color.fuchsia, 40))
plot(show_stoch ? stoch_d : na, color = color.new(color.yellow, 40))

// === Stochastic RSI ===
group3 = 'Stochastic RSI'
lengthRSI = input.int(14, 'RSI Length', minval = 1, inline = 'len', group = group3)
lengthStoch = input.int(14, 'Stochastic', minval = 1, inline = 'len', group = group3)
smoothK = input.int(3, 'K smoothing', minval = 1, inline = 'smooth', group = group3)
smoothD = input.int(3, 'D', minval = 1, inline = 'smooth', group = group3)
stochrsisrc = input(close, title = 'Source', inline = 'len', group = group3)
float srsi_k = na
float srsi_d = na
if show_stochrsi
    srsi_rsi = ta.rsi(stochrsisrc, lengthRSI)
    srsi_k := ta.sma(ta.stoch(srsi_rsi, srsi_rsi, srsi_rsi, lengthStoch), smoothK)
    srsi_d := ta.sma(srsi_k, smoothD)
plot(show_stochrsi ? srsi_k : na, 'K', color = color.new(#2962FF, 0))
plot(show_stochrsi ? srsi_d : na, 'D', color = color.new(#FF6D00, 0))

// === HVP Percentile and SMA ===
// Lite: no request.security (on the chart timeframe it was equivalent to inp[1]),
// and the 252-iteration loop is replaced by the native ta.percentrank.
group4 = 'HVP Percentile And SMA'
hvpstyle = input.bool(title = 'Histogram', defval = true, inline = 'HPV style', group = group4)
hvpHist_color = input.color(color.new(color.aqua, 80), title = 'Color', inline = 'HPV style', group = group4)
hvpSMA_color = input.color(color.new(color.blue, 0), title = 'SMA', inline = 'HPV style', group = group4)
hvpLine_color = input.color(color.new(color.aqua, 0), title = 'Line', inline = 'HPV style', group = group4)
inp = input(title = 'Source', defval = close, inline = 'HVP type', group = group4)
rep = input(title = 'Allow Repainting? - Use in afterhours', defval = false, group = group4) // false = uses the previous bar (non-repainting)
lengthHVP = input.int(title = 'HVP Length', defval = 30, minval = 1, inline = 'hvplen', group = group4)
annualLength = input.int(title = 'Annual', defval = 252, minval = 1, inline = 'hvplen', group = group4, tooltip = 'Use 252 for traditional markets; 365 for crypto.')
float hvp = na
float hvpSma = na
if show_hvp
    srcHVP = rep ? inp : inp[1]
    r = math.log(srcHVP / nz(srcHVP[1], srcHVP))
    rAvg = ta.sma(r, lengthHVP)
    hv = math.sqrt(math.sum(math.pow(r - rAvg, 2), lengthHVP) / (lengthHVP - 1)) * math.sqrt(annualLength)
    hvp := ta.percentrank(hv, annualLength)
    hvpSma := ta.sma(hvp, lengthHVP)
plot(show_hvp ? hvp : na, title = 'HVP', style = hvpstyle ? plot.style_columns : plot.style_line, linewidth = math.max(1, hvpstyle ? na : 1), color = hvpstyle ? hvpHist_color : hvpLine_color)
plot(show_hvp ? hvpSma : na, title = 'HVPSMA', linewidth = 1, color = hvpSMA_color)

// === Ultimate oscillator (UO) ===
group5 = 'Ultimate Oscillator (UO)'
uo_length1 = input.int(7, minval = 1, title = 'Fast length', inline = 'uolength', group = group5)
uo_length2 = input.int(14, minval = 1, title = 'Middle', inline = 'uolength', group = group5)
uo_length3 = input.int(28, minval = 1, title = 'Slow', inline = 'uolength', group = group5)
var bool need_uo = show_uo or used_by_div('UO')
float uo_out = na
if need_uo
    high_ = math.max(high, close[1])
    low_ = math.min(low, close[1])
    bp = close - low_
    tr_ = high_ - low_
    uo_out := 100 * (4 * f_uo_avg(bp, tr_, uo_length1) + 2 * f_uo_avg(bp, tr_, uo_length2) + f_uo_avg(bp, tr_, uo_length3)) / 7
plot(show_uo ? uo_out : na, color = color.rgb(212, 0, 117), title = 'Ultimate Oscillator')

// === MFI ===
group6 = 'Money Flow Index (MFI)'
mfilength = input.int(title = 'Length', defval = 14, minval = 1, maxval = 2000, inline = 'MFI', group = group6)
var bool need_mfi = show_mfi or used_by_div('MFI')
float mf = na
if need_mfi
    mf := ta.mfi(hlc3, mfilength)
plot(show_mfi ? mf : na, 'MF', color = color.new(color.teal, 0))

// === DIVERGENCES ===
// Shared Inputs
group9b = 'Divergences'
div_lookback = input.int(80, minval = 1, title = 'Lookback', inline = 'ranges', group = group9b, tooltip = 'How far back the script is allowed to search for a previous pivot to compare against. A higher value increases the maximum time gap between two pivots.')
div_depth_left = input.int(8, minval = 1, title = 'Bars left', inline = 'ranges', group = group9b, tooltip = 'How many bars must sit on the left of a pivot high or low for it to count.')
div_depth_right = input.int(4, minval = 1, title = 'Right', inline = 'ranges', group = group9b, tooltip = 'How many bars must sit on the right of a pivot. Left + right + 1 also sets the minimum distance between the current and previous pivots.')
div_width = input.int(1, 'Line width', options = [1, 2, 3, 4], inline = 'Divergence color', group = group9b)
div_bull_color = input.color(color.new(color.green, 0), 'Bull', inline = 'Divergence color', group = group9b)
div_bear_color = input.color(color.new(color.red, 0), 'Bear', inline = 'Divergence color', group = group9b)
div_hbull_color = input.color(color.new(color.teal, 0), 'Hbull', inline = 'Divergence color', group = group9b)
div_hbear_color = input.color(color.new(color.fuchsia, 0), 'Hbear', inline = 'Divergence color', group = group9b)
div2_bull_color  = color.lime
div2_bear_color  = color.orange
div2_hbull_color = color.aqua
div2_hbear_color = color.purple

// Source switch
div_source2 = switch div_source
    "RSI"            => rsi
    "RSI2"           => rsi2
    "RSIEMA"         => rsiout
    "MACD Line"      => mapd_line
    "MACD Histogram" => hist_display
    "UO"             => uo_out
    "MFI"            => mf
    => na

div2_source2 = switch div2_source
    "RSI"            => rsi
    "RSI2"           => rsi2
    "RSIEMA"         => rsiout
    "MACD Line"      => mapd_line
    "MACD Histogram" => hist_display
    "UO"             => uo_out
    "MFI"            => mf
    => na

div_price_low = div_price == 'Wicks' ? low : close
div_price_high = div_price == 'Wicks' ? high : close

// Lookback range for finding previous pivots
rangeLower = math.max(div_depth_left + div_depth_right + 1, 10)
rangeUpper = div_lookback

// One divergence engine used for both series (same logic as the original, but the
// valuewhen calls are computed once instead of twice, and nothing runs if \`enabled\` is false).
// Returns: pivot low found, pivot high found, regular bull, regular bear, hidden bull, hidden bear
f_div(osc, p_low, p_high, enabled) =>
    oscPiv = osc[div_depth_right]
    lowPiv = p_low[div_depth_right]
    highPiv = p_high[div_depth_right]
    bool plF = false
    bool phF = false
    bool bull = false
    bool bear = false
    bool hBull = false
    bool hBear = false
    if enabled
        plF := not na(ta.pivotlow(osc, div_depth_left, div_depth_right))
        phF := not na(ta.pivothigh(osc, div_depth_left, div_depth_right))
        inRangePl = f_inRange(plF[1], rangeLower, rangeUpper)
        inRangePh = f_inRange(phF[1], rangeLower, rangeUpper)
        prevOscPl = ta.valuewhen(plF, oscPiv, 1)
        prevLowPl = ta.valuewhen(plF, lowPiv, 1)
        prevOscPh = ta.valuewhen(phF, oscPiv, 1)
        prevHighPh = ta.valuewhen(phF, highPiv, 1)
        bull := plF and lowPiv < prevLowPl and oscPiv > prevOscPl and inRangePl
        hBull := plF and lowPiv > prevLowPl and oscPiv < prevOscPl and inRangePl
        bear := phF and highPiv > prevHighPh and oscPiv < prevOscPh and inRangePh
        hBear := phF and highPiv < prevHighPh and oscPiv > prevOscPh and inRangePh
    [plF, phF, bull, bear, hBull, hBear]

[plF1, phF1, bullCond1, bearCond1, hiddenBullCond1, hiddenBearCond1] = f_div(div_source2, div_price_low, div_price_high, show_divergences)
[plF2, phF2, bullCond2, bearCond2, hiddenBullCond2, hiddenBearCond2] = f_div(div2_source2, div_price_low, div_price_high, show_divergences2)

// PLOT DIVERGENCES 1
plot(plF1 ? div_source2[div_depth_right] : na, offset=-div_depth_right, title='S1 Lows', linewidth=math.max(1, div_width),
     color=bullCond1 ? div_bull_color : hiddenBullCond1 ? div_hbull_color : na, display=display.pane)
plot(phF1 ? div_source2[div_depth_right] : na, offset=-div_depth_right, title='S1 Highs', linewidth=math.max(1, div_width),
     color=bearCond1 ? div_bear_color : hiddenBearCond1 ? div_hbear_color : na, display=display.pane)
plotshape(bullCond1       ? div_source2[div_depth_right] - 5 : na, offset=-div_depth_right, title='S1 Regular Bull', text=' Bull ',   style=shape.labelup,   location=location.absolute, color=color.new(color.green, 50),   textcolor=color.white)
plotshape(hiddenBullCond1 ? div_source2[div_depth_right] - 5 : na, offset=-div_depth_right, title='S1 Hidden Bull',  text=' H Bull ', style=shape.labelup,   location=location.absolute, color=color.new(color.teal, 70),    textcolor=color.white)
plotshape(bearCond1       ? div_source2[div_depth_right] + 5 : na, offset=-div_depth_right, title='S1 Regular Bear', text=' Bear ',   style=shape.labeldown, location=location.absolute, color=color.new(color.red, 60),     textcolor=color.white)
plotshape(hiddenBearCond1 ? div_source2[div_depth_right] + 5 : na, offset=-div_depth_right, title='S1 Hidden Bear',  text=' H Bear ', style=shape.labeldown, location=location.absolute, color=color.new(color.fuchsia, 70), textcolor=color.white)

${earlyDivergences({
  group: 'group9b',
  osc: 'div_source2',
  low: 'div_price_low',
  high: 'div_price_high',
  plF: 'plF1',
  phF: 'phF1',
  show: 'show_divergences',
  hidden: 'true',
  labels: 'true',
  off: '5'
})}
// PLOT DIVERGENCES 2
plot(plF2 ? div2_source2[div_depth_right] : na, offset=-div_depth_right, title='S2 Lows', linewidth=math.max(1, div_width),
     color=bullCond2 ? div2_bull_color : hiddenBullCond2 ? div2_hbull_color : na, display=display.pane)
plot(phF2 ? div2_source2[div_depth_right] : na, offset=-div_depth_right, title='S2 Highs', linewidth=math.max(1, div_width),
     color=bearCond2 ? div2_bear_color : hiddenBearCond2 ? div2_hbear_color : na, display=display.pane)
plotshape(bullCond2       ? div2_source2[div_depth_right] - 5 : na, offset=-div_depth_right, title='S2 Regular Bull', text=' Bull 2 ',   style=shape.labelup,   location=location.absolute, color=color.new(div2_bull_color, 60),  textcolor=color.white)
plotshape(hiddenBullCond2 ? div2_source2[div_depth_right] - 5 : na, offset=-div_depth_right, title='S2 Hidden Bull',  text=' H Bull 2 ', style=shape.labelup,   location=location.absolute, color=color.new(div2_hbull_color, 70), textcolor=color.white)
plotshape(bearCond2       ? div2_source2[div_depth_right] + 5 : na, offset=-div_depth_right, title='S2 Regular Bear', text=' Bear 2 ',   style=shape.labeldown, location=location.absolute, color=color.new(div2_bear_color, 60),  textcolor=color.white)
plotshape(hiddenBearCond2 ? div2_source2[div_depth_right] + 5 : na, offset=-div_depth_right, title='S2 Hidden Bear',  text=' H Bear 2 ', style=shape.labeldown, location=location.absolute, color=color.new(div2_hbear_color, 70), textcolor=color.white)
`
  ),
  // Both clouds in one: replaced in the library by the two scripts below, kept for the charts, templates, alerts and
  // backtests that use it
  {
    ...make(
      'macloud',
      'NS MA Cloud + Saty',
      'Moving average cloud: EMA / SMA (20/40 EMA, 50/100 SMA) or the Saty ribbon (8/21/34 EMA with conviction lines at 13 and 48).',
      `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS MA Cloud + Saty', shorttitle = 'NS MA Cloud + Saty', overlay = true, max_labels_count = 500)

show_macloud = true
macloud_type = input.string(title = 'Cloud Type', defval = 'EMA / SMA', options = ['EMA / SMA', 'Saty ribbon'], group = 'Cloud', tooltip = 'EMA / SMA: 20 and 40 EMA, 50 and 100 SMA. Saty ribbon: 8, 21, 34 and 48 EMA.')
groupf = 'Moving Averages Cloud Settings'
show_fast_ma_highlight = input.bool(true, 'Highlight fast MA', inline = 'mahighlight', group = groupf)
show_pivot_ma_highlight = input.bool(false, 'Pivot', inline = 'mahighlight', group = groupf)
show_slow_ma_highlight = input.bool(false, 'Slow', inline = 'mahighlight', group = groupf)
show_slow_conviction_ma = input.bool(true, 'Slowest MA', inline = 'conviction', group = groupf)
show_fast_conviction_ma = input.bool(false, 'Fast conviction EMA (Saty)', inline = 'conviction', group = groupf)
show_conviction_arrows = input.bool(true, 'Conviction flags', inline = 'conviction', group = groupf, tooltip = 'Only relevant with Saty ribbon (EMA 13 / EMA 48 crossovers), not in EMA / SMA mode.')
groupT = 'EMA / SMA lengths'
len_fast = input.int(20, 'Fast EMA', minval = 1, inline = 'len1', group = groupT)
len_pivot = input.int(40, 'Pivot EMA', minval = 1, inline = 'len1', group = groupT)
len_slow = input.int(50, 'Slow SMA', minval = 1, inline = 'len2', group = groupT)
len_slowest = input.int(100, 'Slowest SMA', minval = 1, inline = 'len2', group = groupT, tooltip = 'A longer average, 150 for example, turns later.')
groupS = 'Saty ribbon lengths'
saty_fast = input.int(8, 'Fast EMA', minval = 1, inline = 'saty1', group = groupS)
saty_pivot = input.int(21, 'Pivot EMA', minval = 1, inline = 'saty1', group = groupS)
saty_slow = input.int(34, 'Slow EMA', minval = 1, inline = 'saty2', group = groupS)
saty_slowest = input.int(48, 'Slowest EMA', minval = 1, inline = 'saty2', group = groupS)
saty_conv = input.int(13, 'Conviction EMA', minval = 1, group = groupS, tooltip = 'The flags mark its crosses with the slowest EMA.')
groupC1 = 'Colors: EMA / SMA'
t_fast_up = input.color(color.new(#49cbbe, 80), 'Fast cloud up', inline = 'c1', group = groupC1)
t_fast_dn = input.color(color.new(color.maroon, 75), 'Fast cloud down', inline = 'c1', group = groupC1)
t_slow_up = input.color(color.new(#49cbbe, 70), 'Medium cloud up', inline = 'c2', group = groupC1)
t_slow_dn = input.color(color.new(color.maroon, 55), 'Medium cloud down', inline = 'c2', group = groupC1)
t_slowest_up = input.color(color.new(#49cbbe, 60), 'Slowest cloud up', inline = 'c3', group = groupC1)
t_slowest_dn = input.color(color.new(#820837, 35), 'Slowest cloud down', inline = 'c3', group = groupC1)
t_line_up = input.color(color.new(#49cbbe, 0), 'Fast MA up', inline = 'c4', group = groupC1)
t_line_dn = input.color(color.new(#be6092, 0), 'Fast MA down', inline = 'c4', group = groupC1)
t_last_up = input.color(color.new(#49cbbe, 40), 'Slowest MA up', inline = 'c5', group = groupC1)
t_last_dn = input.color(color.new(color.purple, 60), 'Slowest MA down', inline = 'c5', group = groupC1)
groupC2 = 'Colors: Saty ribbon'
s_fast_up = input.color(color.new(color.green, 60), 'Fast ribbon up', inline = 'c1s', group = groupC2)
s_fast_dn = input.color(color.new(color.red, 60), 'Fast ribbon down', inline = 'c1s', group = groupC2)
s_slow_up = input.color(color.new(color.aqua, 60), 'Slow ribbon up', inline = 'c2s', group = groupC2)
s_slow_dn = input.color(color.new(color.orange, 60), 'Slow ribbon down', inline = 'c2s', group = groupC2)
s_line = input.color(#ffffff, 'Fast MA color', inline = 'c3s', group = groupC2)
s_last = input.color(color.new(color.purple, 60), 'Slowest MA color', inline = 'c3s', group = groupC2)
s_conv = input.color(color.new(color.silver, 60), 'Conviction EMA color', inline = 'c3s', group = groupC2)
s_flag_up = input.color(color.new(color.aqua, 0), 'Flag up', inline = 'c4s', group = groupC2)
s_flag_dn = input.color(color.new(color.yellow, 0), 'Flag down', inline = 'c4s', group = groupC2)
groupC3 = 'Colors: both'
c_pivot = input.color(#ffffff, 'Pivot MA color', inline = 'c1b', group = groupC3)
c_slow = input.color(#ffffff, 'Slow MA color', inline = 'c1b', group = groupC3)
//////////////////// MA CLOUD (EMA / SMA / Saty ribbon) ////////////////////
isSaty = macloud_type == 'Saty ribbon'

// SMA 50 / 100: calculated once, shared by the EMA / SMA cloud and the volatility-gap colors
// (so the gaps behave identically whatever the cloud type).
sma50 = ta.sma(close, len_slow)
sma100 = ta.sma(close, len_slowest)

// Only the selected set is calculated, and only when the cloud is shown.
float ma_fast = na
float ma_pivot = na
float ma_slow = na
float ma_slowest = na
float ma_conv = na // Saty only: fast conviction EMA 13 (the slowest line is the EMA 48)
if show_macloud
    if isSaty
        ma_fast := ta.ema(close, saty_fast)
        ma_pivot := ta.ema(close, saty_pivot)
        ma_slow := ta.ema(close, saty_slow)
        ma_slowest := ta.ema(close, saty_slowest)
        ma_conv := ta.ema(close, saty_conv)
    else
        ma_fast := ta.ema(close, len_fast)
        ma_pivot := ta.ema(close, len_pivot)
        ma_slow := sma50
        ma_slowest := sma100

// Colors
fast_up = ma_fast >= ma_pivot
slow_up = ma_pivot >= ma_slow
slowest_up = ma_slow >= ma_slowest

fast_cloud_color = isSaty ? (fast_up ? s_fast_up : s_fast_dn) : (fast_up ? t_fast_up : t_fast_dn)
slow_cloud_color = isSaty ? (slow_up ? s_slow_up : s_slow_dn) : (slow_up ? t_slow_up : t_slow_dn)
slowest_cloud_color = isSaty ? color.new(color.maroon, 100) : (slowest_up ? t_slowest_up : t_slowest_dn)
fast_line_color = isSaty ? s_line : (fast_up ? t_line_up : t_line_dn)
slowest_line_color = isSaty ? s_last : (slowest_up ? t_last_up : t_last_dn)

// Plots (the MA series are na when the cloud is hidden)
fast_ma_plot = plot(ma_fast, color = show_fast_ma_highlight ? fast_line_color : na, title = 'Fast MA')
pivot_ma_plot = plot(ma_pivot, color = show_pivot_ma_highlight ? c_pivot : na, title = 'Pivot MA')
slow_ma_plot = plot(ma_slow, color = show_slow_ma_highlight ? c_slow : na, title = 'Slow MA')
plot(ma_conv, color = show_fast_conviction_ma ? s_conv : na, title = 'Fast Conviction EMA (Saty)')
slowest_ma_plot = plot(ma_slowest, color = show_slow_conviction_ma ? slowest_line_color : na, title = 'Slowest MA')

fill(fast_ma_plot, pivot_ma_plot, color = fast_cloud_color, title = 'Fast Cloud')
fill(pivot_ma_plot, slow_ma_plot, color = slow_cloud_color, title = 'Medium Cloud')
fill(slow_ma_plot, slowest_ma_plot, color = slowest_cloud_color, title = 'Slowest Cloud')

// Saty conviction flags: EMA 13 / EMA 48 crossovers (a label is only created on a cross)
conv_bull = ma_conv >= ma_slowest
conv_bear = ma_conv < ma_slowest
if show_macloud and isSaty and show_conviction_arrows
    if conv_bull and not conv_bull[1]
        label.new(bar_index, low, style = label.style_label_up, text = '', color = s_flag_up, size = size.small, textcolor = color.white)
    if conv_bear and not conv_bear[1]
        label.new(bar_index, high, style = label.style_label_down, text = '', color = s_flag_dn, size = size.small, textcolor = color.white)
`
    ),
    superseded: true
  },
  make(
    'ma-cloud',
    'NS MA Cloud',
    'Moving average cloud: 20 / 40 EMA and 50 / 150 SMA, the clouds between them colored by their order. Opens are crosses of the two EMAs, closes are the price back through the pivot EMA while the four lines are stacked. Support and resistance are the candles where the RSI leaves its low or high zone; a breakout is a 100-bar extreme that also closes beyond them, three at most per trend. Divergences compare where the price and its RSI sit in their own range. The card tells how long and how far the price has run outside the cloud, against the usual. Flags are volume surges in the direction of the trend. Everything is fixed when the candle closes.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite

//@version=6
indicator(title = 'NS MA Cloud', shorttitle = 'NS MA Cloud', overlay = true)

hide_labels = input.bool(false, 'Hide all labels', group = 'Labels', tooltip = 'Hides every mark on the candles at once: open, close, cross, breakouts, divergences, volume flags, M and X. The clouds, the lines and the trend card stay, and so do the alerts.')
groupf = 'Moving averages'
show_fast_ma_highlight = input.bool(true, 'Highlight fast MA', inline = 'mahighlight', group = groupf)
show_pivot_ma_highlight = input.bool(false, 'Pivot', inline = 'mahighlight', group = groupf)
show_slow_ma_highlight = input.bool(false, 'Slow', inline = 'mahighlight', group = groupf)
show_slowest_ma = input.bool(true, 'Slowest MA', inline = 'mahighlight', group = groupf)
groupT = 'Lengths'
speed = input.string('Standard', 'Speed', options = ['Fast', 'Standard', 'Slow'], group = groupT, tooltip = 'Standard: the four lengths below as they are. Fast: half of them. Slow: twice them. The cloud and everything read from it follow.')
len_fast = input.int(20, 'Fast EMA', minval = 1, inline = 'len1', group = groupT)
len_pivot = input.int(40, 'Pivot EMA', minval = 1, inline = 'len1', group = groupT)
len_slow = input.int(50, 'Slow SMA', minval = 1, inline = 'len2', group = groupT)
len_slowest = input.int(150, 'Slowest SMA', minval = 1, inline = 'len2', group = groupT, tooltip = 'Closes need the four lines in order, so this length also decides which closes are printed.')
groupS = 'Open, close, cross'
show_open = input.bool(true, 'Open long / short', inline = 'opn', group = groupS, tooltip = 'Triangle: the fast EMA crosses the pivot EMA (20 / 40). It confirms a trend, always late, and flips back and forth in a sideways market. The price itself plays no part: an open long can print below the slowest MA.')
confirm_bars = input.int(1, 'Bars to confirm', minval = 1, maxval = 20, inline = 'opn', group = groupS, tooltip = 'Closed candles in a row with the EMAs crossed before the open is printed. 1 = on the candle of the cross.')
use_rsi = input.bool(false, 'RSI filter', inline = 'rsi', group = groupS)
rsi_open = input.float(50, 'RSI above', minval = 0, maxval = 100, step = 1, inline = 'rsi', group = groupS, tooltip = 'Optional: an open long also needs the RSI 14 above this value, an open short below 100 minus it. The open waits for it as long as the EMAs stay crossed.')
show_close = input.bool(true, 'Close long / short', inline = 'cls', group = groupS, tooltip = 'Diamond. Close long: the price closes back below the pivot EMA. Close short: back above it. It warns that the trend may be ending. The price often comes back to touch the fast EMA afterwards: the usual use is to wait for that touch.')
need_stack = input.bool(true, 'Established trend only', inline = 'cls', group = groupS, tooltip = 'A close is only printed while the four lines are in order: fast above pivot above slow above slowest for a close long, the mirror for a close short. Off = a close needs the two EMAs only.')
show_cross = input.bool(true, 'Cross up / down', inline = 'crs', group = groupS, tooltip = 'X: the pivot EMA crosses the slow SMA (40 / 50), the turn of the medium trend. Worth a look on the weekly chart, noisy below.')
c_long = input.color(#49cbbe, 'Open long', inline = 'col1', group = groupS)
c_short = input.color(#be6092, 'Open short', inline = 'col1', group = groupS)
c_close_long = input.color(#42a5f5, 'Close long', inline = 'col1', group = groupS)
c_close_short = input.color(#ff9800, 'Close short', inline = 'col1', group = groupS)
c_cross_up = input.color(#26a69a, 'Cross up', inline = 'crs', group = groupS)
c_cross_dn = input.color(#ef5350, 'Cross down', inline = 'crs', group = groupS)
groupL = 'Support and resistance'
show_levels = input.bool(true, 'Support / resistance', inline = 'lvl1', group = groupL, tooltip = 'Support: the low of the candle where the RSI comes back above RSI low. Resistance: the high of the candle where it falls back under RSI high. Each one holds until the next. The color only tells the side of the price: Support while it closes above the level, Resistance while it closes below, so a broken support turns into a resistance. The breakouts below are measured from them, drawn or not.')
c_support = input.color(#66bb6a, 'Support', inline = 'lvl1', group = groupL)
c_resistance = input.color(#ef5350, 'Resistance', inline = 'lvl1', group = groupL)
lvl_low = input.float(35, 'RSI low', minval = 1, maxval = 50, inline = 'lvl2', group = groupL)
lvl_high = input.float(65, 'RSI high', minval = 50, maxval = 99, inline = 'lvl2', group = groupL)
groupB = 'Breakouts'
show_breaks = input.bool(true, 'Breakouts and breakdowns', inline = 'brk1', group = groupB, tooltip = 'Dot. Breakout: the highest high of the last bars, a close above the resistance, the fast EMA above the pivot one and the pivot EMA above the slowest SMA. Breakdown is the mirror. One alone says little, and a trend gives three at most.')
break_bars = input.int(100, 'Bars', minval = 5, maxval = 500, inline = 'brk1', group = groupB, tooltip = 'The high must beat the highs of this many bars before it. Measured on dated signals: 94 to 106 fit, 100 is assumed.')
need_level = input.bool(true, 'Beyond the level', inline = 'brk2', group = groupB, tooltip = 'A breakout must close above the last resistance, a breakdown under the last support.')
max_breaks = input.int(3, 'At most', minval = 0, maxval = 100, inline = 'brk2', group = groupB, tooltip = 'Breakouts one trend can give: after that many, none until the two EMAs cross again. 0 = no limit.')
break_wait = input.int(5, 'Wait after the open', minval = 0, maxval = 100, inline = 'brk4', group = groupB, tooltip = 'Bars between the cross of the two EMAs and the first breakout that can print. A candle in between is left out for good. 0 = no wait.')
show_clusters = input.bool(true, 'Clusters of 3', inline = 'clu', group = groupB, tooltip = 'Bigger dot on the third breakout of a tight group. The count then starts again.')
cluster_gap = input.int(6, 'Cluster within', minval = 1, maxval = 500, inline = 'clu', group = groupB, tooltip = 'The most bars between two breakouts of one cluster.')
c_break_up = input.color(#ffffff, 'Breakouts', inline = 'brk3', group = groupB)
c_break_dn = input.color(#ffd54f, 'Breakdowns', inline = 'brk3', group = groupB)
groupV = 'Volume'
show_surge = input.bool(true, 'Volume surges', inline = 'vol1', group = groupV, tooltip = 'Flag. The volume is this many times its own average, on a candle that goes the way of the trend: green while the fast EMA is above the pivot one, red while it is below. Early in a trend it often feeds the move, late it can be the exhaustion. Nothing on a market without volume.')
c_surge = input.color(#ffee58, 'Flag', inline = 'vol1', group = groupV)
surge_x = input.float(3, 'Times the average', minval = 1, maxval = 50, step = 0.1, inline = 'vol2', group = groupV)
surge_len = input.int(20, 'Average of', minval = 2, maxval = 500, inline = 'vol2', group = groupV)
groupD = 'Divergences'
show_div = input.bool(true, 'Divergences', inline = 'div1', group = groupD, tooltip = 'Arrow. The close and its RSI are each placed from 0 to 100 inside their own range of the last bars. Bearish: the close leaves the top of its range while the RSI is already much lower in its own. Bullish is the mirror. A warning that the move loses force, not a trade.')
div_gap = input.float(32, 'Gap', minval = 0, maxval = 100, step = 1, inline = 'div1', group = groupD, tooltip = 'How far apart the two positions must be. Higher = fewer divergences, only the bigger ones.')
div_bars = input.int(29, 'Range bars', minval = 5, maxval = 200, inline = 'div2', group = groupD)
div_edge = input.float(76, 'Edge', minval = 50, maxval = 100, step = 1, inline = 'div2', group = groupD, tooltip = 'Bullish: the mark prints when the close rises above 100 minus this position in its range.')
div_edge_bear = input.float(79, 'Bearish edge', minval = 50, maxval = 100, step = 1, inline = 'div3', group = groupD, tooltip = 'Bearish: the mark prints when the close falls back under this position in its range.')
rsi_len = input.int(14, 'RSI length', minval = 2, maxval = 100, inline = 'div2', group = groupD, tooltip = 'RSI of the divergences, the support and resistance and the open filter.')
div_group = input.int(8, 'Group gap', minval = 1, maxval = 200, inline = 'div2', group = groupD, tooltip = 'The third divergence on one side with at most this many bars between two of them is drawn bigger.')
c_bull = input.color(#66bb6a, 'Bullish', inline = 'div1', group = groupD)
c_bear = input.color(#ef5350, 'Bearish', inline = 'div1', group = groupD)
groupK = 'Trend card'
show_card = input.bool(true, 'Trend card', inline = 'card', group = groupK, tooltip = 'How long the price has closed outside the cloud and how far it went, against the usual run on that side: the median of the last 50 runs of 5 closes or more. 1x = as usual. A wick into the cloud does not end a run, a close does. Then how far the price is from the fast MA, and what it all means in a few words. Point at a line of the card to read what it counts.')
card_place = input.string('Top right', 'Card place', options = ['Top right', 'Middle right', 'Bottom right', 'Bottom left'], inline = 'card', group = groupK)
show_marks = input.bool(true, 'M and X marks', inline = 'marks', group = groupK, tooltip = 'The size of the trend, not a buy or sell signal. M, mature: it has lasted, or moved, a quarter more than the usual trend on that side. X, extended: twice as much. Neither says the trend is ending: selling an X lost money on every group of markets measured.')
mature_x = input.float(1.25, 'M from', minval = 0.1, maxval = 20, step = 0.05, inline = 'marks', group = groupK)
extended_x = input.float(2, 'X from', minval = 0.1, maxval = 20, step = 0.1, inline = 'marks', group = groupK)
c_mark = input.color(#b2b5be, 'Marks', inline = 'marks', group = groupK)
groupC = 'Colors'
t_fast_up = input.color(color.new(#49cbbe, 80), 'Fast cloud up', inline = 'c1', group = groupC)
t_fast_dn = input.color(color.new(color.maroon, 75), 'Fast cloud down', inline = 'c1', group = groupC)
t_slow_up = input.color(color.new(#49cbbe, 70), 'Medium cloud up', inline = 'c2', group = groupC)
t_slow_dn = input.color(color.new(color.maroon, 55), 'Medium cloud down', inline = 'c2', group = groupC)
t_slowest_up = input.color(color.new(#49cbbe, 60), 'Slowest cloud up', inline = 'c3', group = groupC)
t_slowest_dn = input.color(color.new(#820837, 35), 'Slowest cloud down', inline = 'c3', group = groupC)
t_line_up = input.color(color.new(#49cbbe, 0), 'Fast MA up', inline = 'c4', group = groupC)
t_line_dn = input.color(color.new(#be6092, 0), 'Fast MA down', inline = 'c4', group = groupC)
t_last_up = input.color(color.new(#49cbbe, 40), 'Slowest MA up', inline = 'c5', group = groupC)
t_last_dn = input.color(color.new(color.purple, 60), 'Slowest MA down', inline = 'c5', group = groupC)
c_pivot = input.color(#ffffff, 'Pivot MA color', inline = 'c1b', group = groupC)
c_slow = input.color(#ffffff, 'Slow MA color', inline = 'c1b', group = groupC)

speed_mult = speed == 'Fast' ? 0.5 : speed == 'Slow' ? 2.0 : 1.0
ma_fast = ta.ema(close, math.max(1, int(math.round(len_fast * speed_mult))))
ma_pivot = ta.ema(close, math.max(1, int(math.round(len_pivot * speed_mult))))
ma_slow = ta.sma(close, math.max(1, int(math.round(len_slow * speed_mult))))
ma_slowest = ta.sma(close, math.max(1, int(math.round(len_slowest * speed_mult))))

fast_up = ma_fast >= ma_pivot
slow_up = ma_pivot >= ma_slow
slowest_up = ma_slow >= ma_slowest

fast_ma_plot = plot(ma_fast, color = show_fast_ma_highlight ? (fast_up ? t_line_up : t_line_dn) : na, title = 'Fast MA')
pivot_ma_plot = plot(ma_pivot, color = show_pivot_ma_highlight ? c_pivot : na, title = 'Pivot MA')
slow_ma_plot = plot(ma_slow, color = show_slow_ma_highlight ? c_slow : na, title = 'Slow MA')
slowest_ma_plot = plot(ma_slowest, color = show_slowest_ma ? (slowest_up ? t_last_up : t_last_dn) : na, title = 'Slowest MA')

fill(fast_ma_plot, pivot_ma_plot, color = fast_up ? t_fast_up : t_fast_dn, title = 'Fast Cloud')
fill(pivot_ma_plot, slow_ma_plot, color = slow_up ? t_slow_up : t_slow_dn, title = 'Medium Cloud')
fill(slow_ma_plot, slowest_ma_plot, color = slowest_up ? t_slowest_up : t_slowest_dn, title = 'Slowest Cloud')

// Everything below only changes when a candle closes
closed = barstate.isconfirmed and not na(ma_slowest)
settled = barstate.isconfirmed and not na(ma_pivot)
rsi = ta.rsi(close, rsi_len)

// Open: the EMAs crossed, on the first closed candle that meets the settings. No mark for the state the data starts in
var int side = 0
var int up_run = 0
var int dn_run = 0
bool open_long = false
bool open_short = false
if settled
    up_run := fast_up ? up_run + 1 : 0
    dn_run := fast_up ? 0 : dn_run + 1
    if side == 0
        side := fast_up ? 1 : -1
    if side == -1 and up_run >= confirm_bars and (not use_rsi or rsi > rsi_open)
        open_long := true
        side := 1
    if side == 1 and dn_run >= confirm_bars and (not use_rsi or rsi < 100 - rsi_open)
        open_short := true
        side := -1

// Close: the price back through the pivot EMA while the trend is established
stack_up = ma_fast > ma_pivot and ma_pivot > ma_slow and ma_slow > ma_slowest
stack_dn = ma_fast < ma_pivot and ma_pivot < ma_slow and ma_slow < ma_slowest
under_pivot = ta.crossunder(close, ma_pivot)
over_pivot = ta.crossover(close, ma_pivot)
close_long = settled and under_pivot and (need_stack ? stack_up : fast_up)
close_short = settled and over_pivot and (need_stack ? stack_dn : not fast_up)

// Cross: the medium lines
medium_up = ta.crossover(ma_pivot, ma_slow)
medium_dn = ta.crossunder(ma_pivot, ma_slow)
cross_up = settled and medium_up
cross_down = settled and medium_dn

// RSI levels: the candle where the RSI leaves its low or high zone gives the support or the resistance
rsi_out_low = ta.crossover(rsi, lvl_low)
rsi_out_high = ta.crossunder(rsi, lvl_high)
top_before = ta.highest(high, break_bars)[1]
bottom_before = ta.lowest(low, break_bars)[1]
var float support = na
var float resistance = na
var int up_count = 0
var int dn_count = 0
var int up_last = 0
var int dn_last = 0
var int res_breaks = 0
var int sup_breaks = 0
bool breakout = false
bool breakdown = false
bool cluster_up = false
bool cluster_dn = false
if settled
    // The count starts again with each trend
    res_breaks := fast_up ? res_breaks : 0
    sup_breaks := fast_up ? 0 : sup_breaks
    // Against the levels known before this candle
    breakout := up_run > break_wait and ma_pivot > ma_slowest and high > top_before and (not need_level or close > resistance) and (max_breaks == 0 or res_breaks < max_breaks)
    breakdown := dn_run > break_wait and ma_pivot < ma_slowest and low < bottom_before and (not need_level or close < support) and (max_breaks == 0 or sup_breaks < max_breaks)
    if breakout
        res_breaks := res_breaks + 1
        up_count := up_count > 0 and bar_index - up_last <= cluster_gap ? up_count + 1 : 1
        up_last := bar_index
        cluster_up := up_count == 3
        if cluster_up
            up_count := 0
    if breakdown
        sup_breaks := sup_breaks + 1
        dn_count := dn_count > 0 and bar_index - dn_last <= cluster_gap ? dn_count + 1 : 1
        dn_last := bar_index
        cluster_dn := dn_count == 3
        if cluster_dn
            dn_count := 0
    if rsi_out_low
        support := low
    if rsi_out_high
        resistance := high

// Volume surge: a heavy candle that goes the way of the trend
volume_avg = ta.sma(volume, surge_len)
heavy = settled and volume > 0 and volume >= surge_x * volume_avg
surge_up = heavy and fast_up and close > open
surge_down = heavy and not fast_up and close < open

// Divergence: where the close and its RSI sit in their own range
close_top = ta.highest(close, div_bars)
close_bottom = ta.lowest(close, div_bars)
rsi_top = ta.highest(rsi, div_bars)
rsi_bottom = ta.lowest(rsi, div_bars)
close_pos = close_top > close_bottom ? 100 * (close - close_bottom) / (close_top - close_bottom) : 50.0
rsi_pos = rsi_top > rsi_bottom ? 100 * (rsi - rsi_bottom) / (rsi_top - rsi_bottom) : 50.0
bear_div = settled and close_pos[1] >= div_edge_bear and close_pos < div_edge_bear and close_pos - rsi_pos >= div_gap
bull_div = settled and close_pos[1] <= 100 - div_edge and close_pos > 100 - div_edge and rsi_pos - close_pos >= div_gap
var int bear_count = 0
var int bull_count = 0
var int bear_last = 0
var int bull_last = 0
if bear_div
    bear_count := bear_count > 0 and bar_index - bear_last <= div_group ? bear_count + 1 : 1
    bear_last := bar_index
if bull_div
    bull_count := bull_count > 0 and bar_index - bull_last <= div_group ? bull_count + 1 : 1
    bull_last := bar_index
bear_group = bear_div and bear_count >= 3
bull_group = bull_div and bull_count >= 3

// No value on the candle that sets a level: the line of the last one stops there instead of joining it
plot(show_levels and support == support[1] ? support : na, 'Support', color = color.new(close < support ? c_resistance : c_support, 20), style = plot.style_linebr)
plot(show_levels and resistance == resistance[1] ? resistance : na, 'Resistance', color = color.new(close > resistance ? c_support : c_resistance, 20), style = plot.style_linebr)
plotshape(not hide_labels and show_open and open_long, 'Open long', style = shape.triangleup, location = location.belowbar, color = c_long, size = size.normal)
plotshape(not hide_labels and show_open and open_short, 'Open short', style = shape.triangledown, location = location.abovebar, color = c_short, size = size.normal)
plotshape(not hide_labels and show_close and close_long, 'Close long', style = shape.diamond, location = location.abovebar, color = c_close_long, size = size.small)
plotshape(not hide_labels and show_close and close_short, 'Close short', style = shape.diamond, location = location.belowbar, color = c_close_short, size = size.small)
plotshape(not hide_labels and show_cross and cross_up, 'Cross up', style = shape.xcross, location = location.belowbar, color = c_cross_up, size = size.small)
plotshape(not hide_labels and show_cross and cross_down, 'Cross down', style = shape.xcross, location = location.abovebar, color = c_cross_dn, size = size.small)
plotshape(not hide_labels and show_breaks and breakout and not (show_clusters and cluster_up), 'Breakout', style = shape.circle, location = location.belowbar, color = c_break_up, size = size.small)
plotshape(not hide_labels and show_breaks and breakdown and not (show_clusters and cluster_dn), 'Breakdown', style = shape.circle, location = location.abovebar, color = c_break_dn, size = size.small)
plotshape(not hide_labels and show_breaks and show_clusters and cluster_up, 'Breakout cluster', style = shape.circle, location = location.belowbar, color = c_break_up, size = size.normal)
plotshape(not hide_labels and show_breaks and show_clusters and cluster_dn, 'Breakdown cluster', style = shape.circle, location = location.abovebar, color = c_break_dn, size = size.normal)
plotshape(not hide_labels and show_div and bull_div and not bull_group, 'Bullish divergence', style = shape.arrowup, location = location.belowbar, color = c_bull, size = size.small)
plotshape(not hide_labels and show_div and bear_div and not bear_group, 'Bearish divergence', style = shape.arrowdown, location = location.abovebar, color = c_bear, size = size.small)
plotshape(not hide_labels and show_div and bull_group, 'Bullish divergence group', style = shape.arrowup, location = location.belowbar, color = c_bull, size = size.normal)
plotshape(not hide_labels and show_div and bear_group, 'Bearish divergence group', style = shape.arrowdown, location = location.abovebar, color = c_bear, size = size.normal)
plotshape(not hide_labels and show_surge and surge_up, 'Volume surge up', style = shape.flag, location = location.abovebar, color = c_surge, size = size.small)
plotshape(not hide_labels and show_surge and surge_down, 'Volume surge down', style = shape.flag, location = location.belowbar, color = c_surge, size = size.small)
alertcondition(open_long, 'Open long', 'Cloud: open long')
alertcondition(close_long, 'Close long', 'Cloud: close long')
alertcondition(open_short, 'Open short', 'Cloud: open short')
alertcondition(close_short, 'Close short', 'Cloud: close short')
alertcondition(cross_up, 'Cross up', 'Cloud: cross up')
alertcondition(cross_down, 'Cross down', 'Cloud: cross down')
alertcondition(breakout, 'Breakout', 'Cloud: breakout')
alertcondition(breakdown, 'Breakdown', 'Cloud: breakdown')
alertcondition(cluster_up, 'Breakout cluster', 'Cloud: third breakout of a group')
alertcondition(cluster_dn, 'Breakdown cluster', 'Cloud: third breakdown of a group')
alertcondition(surge_up or surge_down, 'Volume surge', 'Cloud: heavy volume in the direction of the trend')
alertcondition(bull_div, 'Bullish divergence', 'Cloud: bullish divergence')
alertcondition(bear_div, 'Bearish divergence', 'Cloud: bearish divergence')
alertcondition(bull_group, 'Bullish divergence group', 'Cloud: third bullish divergence of a group')
alertcondition(bear_group, 'Bearish divergence group', 'Cloud: third bearish divergence of a group')

// Trend card: a run is a series of closes above, or below, the four lines
cloud_top = math.max(math.max(ma_fast, ma_pivot), math.max(ma_slow, ma_slowest))
cloud_bottom = math.min(math.min(ma_fast, ma_pivot), math.min(ma_slow, ma_slowest))
away = (close / ma_fast - 1) * 100
usual_away = ta.median(math.abs(away), 100)
var above_len = array.new_float(0)
var above_size = array.new_float(0)
var below_len = array.new_float(0)
var below_size = array.new_float(0)
var int run_side = 0
var int run_len = 0
var float run_from = na
var float run_far = na
var float time_x = na
var float price_x = na
var int stage = 0
bool turns_mature = false
bool turns_extended = false
if closed
    now_side = close > cloud_top ? 1 : close < cloud_bottom ? -1 : 0
    if now_side != run_side
        if run_side == 1 and run_len >= 5
            array.push(above_len, run_len)
            array.push(above_size, math.abs(run_far / run_from - 1) * 100)
            if array.size(above_len) > 50
                array.shift(above_len)
                array.shift(above_size)
        if run_side == -1 and run_len >= 5
            array.push(below_len, run_len)
            array.push(below_size, math.abs(run_far / run_from - 1) * 100)
            if array.size(below_len) > 50
                array.shift(below_len)
                array.shift(below_size)
        run_side := now_side
        run_len := 0
        run_from := close
        run_far := close
        time_x := na
        price_x := na
        stage := 0
    if run_side != 0
        run_len := run_len + 1
        run_far := run_side == 1 ? math.max(run_far, high) : math.min(run_far, low)
        known = run_side == 1 ? array.size(above_len) : array.size(below_len)
        if known >= 5
            time_x := run_len / (run_side == 1 ? array.median(above_len) : array.median(below_len))
            price_x := math.abs(run_far / run_from - 1) * 100 / (run_side == 1 ? array.median(above_size) : array.median(below_size))
            reached = math.max(time_x, price_x)
            if stage < 2 and reached >= extended_x
                stage := 2
                turns_extended := true
            if stage < 1 and reached >= mature_x
                stage := 1
                turns_mature := true
plotchar(not hide_labels and show_marks and turns_mature and run_side == 1, 'Mature, above', 'M', location.abovebar, c_mark, size = size.small)
plotchar(not hide_labels and show_marks and turns_mature and run_side == -1, 'Mature, below', 'M', location.belowbar, c_mark, size = size.small)
plotchar(not hide_labels and show_marks and turns_extended and run_side == 1, 'Extended, above', 'X', location.abovebar, c_mark, size = size.small)
plotchar(not hide_labels and show_marks and turns_extended and run_side == -1, 'Extended, below', 'X', location.belowbar, c_mark, size = size.small)
alertcondition(turns_mature, 'Mature trend', 'Cloud: the trend has done as much as usual')
alertcondition(turns_extended, 'Extended trend', 'Cloud: the trend is well beyond the usual')

if show_card and barstate.islast and not na(ma_slowest)
    card_pos = card_place == 'Top right' ? position.top_right : card_place == 'Middle right' ? position.middle_right : card_place == 'Bottom left' ? position.bottom_left : position.bottom_right
    grey = #868993
    plain = #d1d4dc
    known_run = run_side != 0 and not na(time_x)
    x_color(x) => x >= extended_x ? #ff9800 : x >= mature_x ? #ffd54f : #49cbbe
    signed(x) => (x >= 0 ? '+' : '') + str.tostring(x, '0.0') + '%'
    title = run_side == 0 ? 'Inside the cloud: no clear trend' : (run_side == 1 ? 'Above the cloud' : 'Below the cloud') + (not known_run ? '' : stage == 2 ? ': extended' : stage == 1 ? ': mature' : ': developing')
    title_color = not known_run ? plain : stage == 2 ? #ff9800 : stage == 1 ? #ffd54f : #49cbbe
    meaning = run_side == 0 ? 'A close outside the cloud starts a trend' : not known_run ? 'Too few past trends to compare' : stage == 2 ? 'Far past the usual trend: strong, not a sign of its end' : stage == 1 ? 'Past the usual trend, it can still go on' : math.max(time_x, price_x) < 0.75 ? 'Still young against a usual trend' : 'About as far as a usual trend'
    // The fifth column stays empty: the tag of the highest price would cover the text there
    var table card = table.new(card_pos, 5, 5, bgcolor = color.new(#131722, 15))
    table.cell(card, 4, 3, '    ', text_size = size.small)
    table.cell(card, 0, 0, title, text_color = title_color, text_size = size.small, text_halign = text.align_left, tooltip = 'A trend here: closes in a row outside the four averages, on the same side. Developing, mature (M) and extended (X) compare it with the last 50 on that side.')
    table.merge_cells(card, 0, 0, 4, 0)
    if run_side == 0
        table.cell(card, 0, 1, 'Usual up trend', text_color = grey, text_size = size.small, text_halign = text.align_left, tooltip = 'What a trend above the cloud usually does: its length, and its move from the first close outside to the farthest wick. Medians of the last 50.')
        table.cell(card, 1, 1, array.size(above_len) > 0 ? str.tostring(array.median(above_len), '#.#') + ' bars' : '-', text_color = plain, text_size = size.small, text_halign = text.align_right)
        table.cell(card, 2, 1, array.size(above_len) > 0 ? signed(array.median(above_size)) : '', text_color = plain, text_size = size.small, text_halign = text.align_right)
        table.cell(card, 0, 2, 'Usual down trend', text_color = grey, text_size = size.small, text_halign = text.align_left, tooltip = 'What a trend below the cloud usually does: its length, and its move from the first close outside to the farthest wick. Medians of the last 50.')
        table.cell(card, 1, 2, array.size(below_len) > 0 ? str.tostring(array.median(below_len), '#.#') + ' bars' : '-', text_color = plain, text_size = size.small, text_halign = text.align_right)
        table.cell(card, 2, 2, array.size(below_len) > 0 ? signed(-array.median(below_size)) : '', text_color = plain, text_size = size.small, text_halign = text.align_right)
    else
        usual_len = known_run ? 'usual ' + str.tostring(run_len / time_x, '#.#') : ''
        moved = math.abs(run_far / run_from - 1) * 100
        table.cell(card, 0, 1, 'Length', text_color = grey, text_size = size.small, text_halign = text.align_left, tooltip = 'Closes in a row outside the cloud, against the median of the last 50 trends on this side.')
        table.cell(card, 1, 1, str.tostring(run_len) + (run_len == 1 ? ' bar' : ' bars'), text_color = plain, text_size = size.small, text_halign = text.align_right)
        table.cell(card, 2, 1, usual_len, text_color = grey, text_size = size.small, text_halign = text.align_right)
        table.cell(card, 3, 1, known_run ? str.tostring(time_x, '0.0') + 'x' : '', text_color = x_color(time_x), text_size = size.small, text_halign = text.align_right)
        table.cell(card, 0, 2, 'Move', text_color = grey, text_size = size.small, text_halign = text.align_left, tooltip = 'From the first close outside the cloud to the farthest wick, against the median of the last 50 trends on this side.')
        table.cell(card, 1, 2, signed(run_side * moved), text_color = plain, text_size = size.small, text_halign = text.align_right)
        table.cell(card, 2, 2, known_run ? 'usual ' + signed(run_side * moved / price_x) : '', text_color = grey, text_size = size.small, text_halign = text.align_right)
        table.cell(card, 3, 2, known_run ? str.tostring(price_x, '0.0') + 'x' : '', text_color = x_color(price_x), text_size = size.small, text_halign = text.align_right)
    table.cell(card, 0, 3, 'From fast MA', text_color = grey, text_size = size.small, text_halign = text.align_left, tooltip = 'How far the close is from the fast MA, against the median distance of the last 100 candles. Stretched far away, the price often comes back to touch it.')
    table.cell(card, 1, 3, signed(away), text_color = plain, text_size = size.small, text_halign = text.align_right)
    table.cell(card, 2, 3, 'usual ' + str.tostring(usual_away, '0.0') + '%', text_color = grey, text_size = size.small, text_halign = text.align_right)
    table.cell(card, 3, 3, str.tostring(math.abs(away) / usual_away, '0.0') + 'x', text_color = plain, text_size = size.small, text_halign = text.align_right)
    table.cell(card, 0, 4, meaning, text_color = title_color, text_size = size.small, text_halign = text.align_left)
    table.merge_cells(card, 0, 4, 4, 4)
`
  ),
  make(
    'rsi-wave',
    'NS RSI Wave',
    'The push behind the price, smoothed until only the big swings are left: a long average of the RSI, around zero. Beyond the strong level the push is one-sided. A crest or a trough marks the candle where such a push turns, once the RSI has also been to its extreme. The marks are fixed when the candle closes.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite

//@version=6
indicator(title = 'NS RSI Wave', shorttitle = 'NS RSI Wave', overlay = false)

groupW = 'Wave'
rsi_len = input.int(14, 'RSI length', minval = 2, maxval = 200, inline = 'len', group = groupW)
wave_len = input.int(75, 'Smoothing', minval = 1, maxval = 500, inline = 'len', group = groupW, tooltip = 'The wave is the EMA of the RSI over this many bars, minus 50. Longer = slower and smoother.')
show_columns = input.bool(true, 'Columns', inline = 'look', group = groupW)
c_up = input.color(#49cbbe, 'Above zero', inline = 'look', group = groupW)
c_down = input.color(#be6092, 'Below zero', inline = 'look', group = groupW)
strong = input.float(7, 'Strong level', minval = 0.5, maxval = 50, step = 0.5, group = groupW, tooltip = 'The dashed lines, above and below zero. A crest needs the wave to have been over the upper one, a trough under the lower one.')
groupM = 'Crest and trough'
show_marks = input.bool(true, 'Crest and trough', inline = 'mark', group = groupM, tooltip = 'Crest: above zero, the wave has reached the strong level, the RSI has been to RSI high, then the wave turns under its signal. Trough: the mirror, below zero. After a mark, both have to be reached again. The push cools, the price does not have to turn.')
c_mark = input.color(#ff9800, 'Color', inline = 'mark', group = groupM)
signal_len = input.int(5, 'Signal', minval = 2, maxval = 100, inline = 'mark', group = groupM, tooltip = 'EMA of the wave, not drawn. The mark prints when the wave crosses it. Longer = later marks.')
rsi_high = input.float(70, 'RSI high', minval = 50, maxval = 99, inline = 'ext', group = groupM)
rsi_low = input.float(30, 'RSI low', minval = 1, maxval = 50, inline = 'ext', group = groupM)

// Both averages start on their first value: a young ticker gets a wave as soon as it has an RSI
rsi = ta.rsi(close, rsi_len)
var float smooth = na
var float signal = na
smooth := na(rsi) ? na : na(smooth[1]) ? rsi : smooth[1] + 2.0 / (wave_len + 1) * (rsi - smooth[1])
wave = smooth - 50
signal := na(wave) ? na : na(signal[1]) ? wave : signal[1] + 2.0 / (signal_len + 1) * (wave - signal[1])

turns_down = ta.crossunder(wave, signal)
turns_up = ta.crossover(wave, signal)
over_zero = ta.crossover(wave, 0)
under_zero = ta.crossunder(wave, 0)
settled = barstate.isconfirmed and not na(wave)

// What the push has reached since it started, or since the last mark
var bool strong_up = false
var bool strong_down = false
var bool hot = false
var bool cold = false
bool crest = false
bool trough = false
if settled
    strong_up := wave > 0 and (strong_up or wave >= strong)
    hot := wave > 0 and (hot or rsi >= rsi_high)
    strong_down := wave < 0 and (strong_down or wave <= -strong)
    cold := wave < 0 and (cold or rsi <= rsi_low)
    if strong_up and hot and turns_down
        crest := true
        strong_up := false
        hot := false
    if strong_down and cold and turns_up
        trough := true
        strong_down := false
        cold := false

c_wave = wave >= 0 ? c_up : c_down
hline(0, 'Zero', color = color.new(color.gray, 40), linestyle = hline.style_solid)
hline(strong, 'Strong up', color = color.new(c_up, 40), linestyle = hline.style_dashed)
hline(-strong, 'Strong down', color = color.new(c_down, 40), linestyle = hline.style_dashed)
plot(show_columns ? wave : na, 'Columns', style = plot.style_columns, color = color.new(c_wave, 60))
plot(wave, 'Wave', color = c_wave, linewidth = 2)
// On the side of zero: outside, the edge of the pane would cut them
plotshape(show_marks and crest ? wave : na, 'Crest', style = shape.labelup, location = location.absolute, color = c_mark, text = 'Crest', textcolor = color.black, size = size.small)
plotshape(show_marks and trough ? wave : na, 'Trough', style = shape.labeldown, location = location.absolute, color = c_mark, text = 'Trough', textcolor = color.black, size = size.small)
alertcondition(crest, 'Crest', 'Wave: crest, a strong rise cools down')
alertcondition(trough, 'Trough', 'Wave: trough, a strong fall cools down')
alertcondition(settled and over_zero, 'Above zero', 'Wave: above zero')
alertcondition(settled and under_zero, 'Below zero', 'Wave: below zero')
`
  ),
  make(
    'saty',
    'NS Saty Cloud',
    'Moving average ribbon: 8 / 21 / 34 EMA with the 13 and 48 EMA as conviction lines, and a flag when they cross.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS Saty Cloud', shorttitle = 'NS Saty Cloud', overlay = true, max_labels_count = 500)

groupf = 'Moving averages'
show_fast_ma_highlight = input.bool(true, 'Highlight fast MA', inline = 'mahighlight', group = groupf)
show_pivot_ma_highlight = input.bool(false, 'Pivot', inline = 'mahighlight', group = groupf)
show_slow_ma_highlight = input.bool(false, 'Slow', inline = 'mahighlight', group = groupf)
show_slow_conviction_ma = input.bool(true, 'Slowest MA', inline = 'conviction', group = groupf)
show_fast_conviction_ma = input.bool(false, 'Conviction EMA', inline = 'conviction', group = groupf)
show_conviction_arrows = input.bool(true, 'Conviction flags', inline = 'conviction', group = groupf, tooltip = 'Crosses of the conviction EMA with the slowest EMA.')
groupS = 'Lengths'
saty_fast = input.int(8, 'Fast EMA', minval = 1, inline = 'saty1', group = groupS)
saty_pivot = input.int(21, 'Pivot EMA', minval = 1, inline = 'saty1', group = groupS)
saty_slow = input.int(34, 'Slow EMA', minval = 1, inline = 'saty2', group = groupS)
saty_slowest = input.int(48, 'Slowest EMA', minval = 1, inline = 'saty2', group = groupS)
saty_conv = input.int(13, 'Conviction EMA length', minval = 1, group = groupS, tooltip = 'The flags mark its crosses with the slowest EMA.')
groupC = 'Colors'
s_fast_up = input.color(color.new(color.green, 60), 'Fast ribbon up', inline = 'c1s', group = groupC)
s_fast_dn = input.color(color.new(color.red, 60), 'Fast ribbon down', inline = 'c1s', group = groupC)
s_slow_up = input.color(color.new(color.aqua, 60), 'Slow ribbon up', inline = 'c2s', group = groupC)
s_slow_dn = input.color(color.new(color.orange, 60), 'Slow ribbon down', inline = 'c2s', group = groupC)
s_line = input.color(#ffffff, 'Fast MA color', inline = 'c3s', group = groupC)
s_last = input.color(color.new(color.purple, 60), 'Slowest MA color', inline = 'c3s', group = groupC)
s_conv = input.color(color.new(color.silver, 60), 'Conviction EMA color', inline = 'c3s', group = groupC)
s_flag_up = input.color(color.new(color.aqua, 0), 'Flag up', inline = 'c4s', group = groupC)
s_flag_dn = input.color(color.new(color.yellow, 0), 'Flag down', inline = 'c4s', group = groupC)
c_pivot = input.color(#ffffff, 'Pivot MA color', inline = 'c1b', group = groupC)
c_slow = input.color(#ffffff, 'Slow MA color', inline = 'c1b', group = groupC)

ma_fast = ta.ema(close, saty_fast)
ma_pivot = ta.ema(close, saty_pivot)
ma_slow = ta.ema(close, saty_slow)
ma_slowest = ta.ema(close, saty_slowest)
ma_conv = ta.ema(close, saty_conv)

fast_up = ma_fast >= ma_pivot
slow_up = ma_pivot >= ma_slow

fast_ma_plot = plot(ma_fast, color = show_fast_ma_highlight ? s_line : na, title = 'Fast MA')
pivot_ma_plot = plot(ma_pivot, color = show_pivot_ma_highlight ? c_pivot : na, title = 'Pivot MA')
slow_ma_plot = plot(ma_slow, color = show_slow_ma_highlight ? c_slow : na, title = 'Slow MA')
plot(ma_conv, color = show_fast_conviction_ma ? s_conv : na, title = 'Conviction EMA')
plot(ma_slowest, color = show_slow_conviction_ma ? s_last : na, title = 'Slowest MA')

fill(fast_ma_plot, pivot_ma_plot, color = fast_up ? s_fast_up : s_fast_dn, title = 'Fast Cloud')
fill(pivot_ma_plot, slow_ma_plot, color = slow_up ? s_slow_up : s_slow_dn, title = 'Medium Cloud')

// Conviction flags: conviction EMA / slowest EMA crossovers (a label is only created on a cross)
conv_bull = ma_conv >= ma_slowest
conv_bear = ma_conv < ma_slowest
if show_conviction_arrows
    if conv_bull and not conv_bull[1]
        label.new(bar_index, low, style = label.style_label_up, text = '', color = s_flag_up, size = size.small, textcolor = color.white)
    if conv_bear and not conv_bear[1]
        label.new(bar_index, high, style = label.style_label_down, text = '', color = s_flag_dn, size = size.small, textcolor = color.white)
`
  ),
  make(
    'hull',
    'NS Hull Suite',
    'Hull moving average (HMA, THMA or EHMA) with its shifted band, up/down colored.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS Hull Suite', shorttitle = 'NS Hull Suite', overlay = true)

show_hullsuite = true
f_ma(type, source, length) =>
    thma_length = int(length / 2)
    switch type
        "RMA" => ta.rma(source, length)
        "WMA" => ta.wma(source, length)
        "EMA" => ta.ema(source, length)
        "HMA" => ta.wma(2 * ta.wma(source, int(length / 2)) - ta.wma(source, length), int(math.round(math.sqrt(length))))
        "EHMA" => ta.ema(2 * ta.ema(source, int(length / 2)) - ta.ema(source, length), int(math.round(math.sqrt(length))))
        "THMA" => ta.wma(ta.wma(source, int(thma_length / 3)) * 3 - ta.wma(source, int(thma_length / 2)) - ta.wma(source, thma_length), thma_length)
        'VWMA' => ta.vwma(source, length)
        "DEMA" => 2 * ta.ema(source, length) - ta.ema(ta.ema(source, length), length)
        "TEMA" => 3 * ta.ema(source, length) - 3 * ta.ema(ta.ema(source, length), length) + ta.ema(ta.ema(ta.ema(source, length), length), length)
        => ta.sma(source, length)
group_1 = 'Hull Suite Moving Averages'
hullsrc = input.source(close, title = 'Source', inline="hull1", group = group_1)
modeSwitch = input.string('HMA', title = 'Variation', inline="hull1", options = ['HMA', 'THMA', 'EHMA'], group = group_1)
hulllength = input.int(55, title = 'Length',  inline="hull2", tooltip = '180-200 for floating S/R , 55 for swing entry.', group = group_1)
lengthMult = input.float(1.0, title = 'Multiplier',  inline="hull2", tooltip = 'Used to view higher timeframes with straight band.', group = group_1)
useHtf = input.bool(false, title = 'Other timeframe', inline = 'hullTF', tooltip = '(good for scalping). The request.security only runs if this is ticked.', group = group_1)
htf = input.timeframe('240', title = '', inline = 'hullTF', group = group_1)
visualSwitch = input.bool(true, title = 'Band', inline = 'hullvisuals', group = group_1)
hullupcolor = input.color(color.new(#00ff00, 60), "Up", inline = 'hullvisuals', group = group_1)
hulldowncolor = input.color(color.new(#ff0000, 50), "Down", inline = 'hullvisuals', group = group_1)
thicknesSwitch = input.int(1, title = 'Width', inline = 'hullvisuals', group = group_1)

// Only calculated when shown (the chart-timeframe MA is no longer computed when "Other timeframe" is used)
float HULL = na
if show_hullsuite
    if useHtf
        HULL := request.security(syminfo.tickerid, htf, f_ma(modeSwitch, hullsrc, int(hulllength * lengthMult)))
    else
        HULL := f_ma(modeSwitch, hullsrc, int(hulllength * lengthMult))
hullColor = HULL > HULL[2] ? hullupcolor : hulldowncolor
Fi1 = plot(HULL, title = 'MHULL', color = color.new(hullColor, 50), linewidth = math.max(1, thicknesSwitch))
Fi2 = plot(visualSwitch ? HULL[2] : na, title = 'SHULL', color = color.new(hullColor, 50), linewidth = math.max(1, thicknesSwitch))
fill(Fi1, Fi2, title = 'Band Filler', color = hullColor)
`
  ),
  make(
    'volbg',
    'NS Volatility Background',
    'Background highlighting overextended price deviation versus ATR% (red = overbought, green = oversold), thresholds adapting to every timeframe, with alerts when it darkens or ends. NS Volatility ATR% Oscillator draws the same zones in a pane.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS Volatility Background', shorttitle = 'NS Vol Bg', overlay = true)

groupC = 'Colors'
ob_color = input.color(color.new(color.red, 70), 'Overbought', inline = 'ob', group = groupC)
ob_deep_color = input.color(color.new(color.red, 55), 'Deeply overbought', inline = 'ob', group = groupC)
os_color = input.color(color.new(color.green, 70), 'Oversold', inline = 'os', group = groupC)
os_deep_color = input.color(color.new(color.green, 55), 'Deeply oversold', inline = 'os', group = groupC)

${VOL_FMA}

${VOL_ZONES}

zone_color = vb_state == -2 ? ob_deep_color : vb_state == 2 ? os_deep_color : vb_state == -1 ? ob_color : vb_state == 1 ? os_color : na
bgcolor(zone_color, title = 'Volatility OB/OS')
alertcondition(vb_state == 2 and vb_state[1] == 1, 'Background dark green', 'NS Volatility Background: light to dark green (deeply oversold)')
alertcondition(vb_state == 0 and vb_state[1] > 0, 'Green background ended', 'NS Volatility Background: the green background ended')
alertcondition(vb_state == -2 and vb_state[1] == -1, 'Background dark red', 'NS Volatility Background: light to dark red (deeply overbought)')
alertcondition(vb_state == 0 and vb_state[1] < 0, 'Red background ended', 'NS Volatility Background: the red background ended')
`
  ),
  make(
    'volosc',
    'NS Volatility ATR% Oscillator',
    'The deviations of price from its two MAs counted in ATRs, with the adaptive thresholds and zones of NS Volatility Background, in a pane.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS Volatility ATR% Oscillator', shorttitle = 'NS Vol ATR% Osc', overlay = false)

${VOL_FMA}

${VOL_ZONES}

show_legacy = input.bool(false, 'Show legacy thresholds', group = grpTh, tooltip = 'Adaptive mode: also draws the fixed thresholds, to see where the two methods disagree.')
grpSt = 'Style'
show_bg = input.bool(true, 'Zone background', group = grpSt)
col_short = input.color(color.aqua, 'Short', inline = 'c', group = grpSt)
col_long = input.color(color.orange, 'Long', inline = 'c', group = grpSt)
col_centre = input.color(color.gray, 'Centre', inline = 'c', group = grpSt)

hline(0, 'Zero', color = color.new(color.gray, 60))
plot(adaptive ? vz_centre : na, 'Centre', color = color.new(col_centre, 30))
p_top1 = plot(top1, 'Top', color = color.new(color.red, 50))
p_top2 = plot(top2, 'Top dark', color = color.new(color.red, 20))
p_bottom1 = plot(bottom1, 'Bottom', color = color.new(color.green, 50))
p_bottom2 = plot(bottom2, 'Bottom dark', color = color.new(color.green, 20))
fill(p_top1, p_top2, color = color.new(color.red, 88), title = 'Top band')
fill(p_bottom1, p_bottom2, color = color.new(color.green, 88), title = 'Bottom band')
plot(show_legacy and adaptive ? leg_top : na, 'Legacy top', color = color.new(color.red, 40), style = plot.style_cross)
plot(show_legacy and adaptive ? -leg_bottom : na, 'Legacy bottom', color = color.new(color.green, 40), style = plot.style_cross)
plot(z1, 'Short deviation', color = col_short, linewidth = 2)
plot(z2, 'Long deviation', color = col_long)
bgcolor(show_bg ? vb_color : na, title = 'Zone')
alertcondition(vb_state == 2 and vb_state[1] == 1, 'Background dark green', 'NS Volatility ATR% Oscillator: light to dark green (deeply oversold)')
alertcondition(vb_state == 0 and vb_state[1] > 0, 'Green background ended', 'NS Volatility ATR% Oscillator: the green background ended')
alertcondition(vb_state == -2 and vb_state[1] == -1, 'Background dark red', 'NS Volatility ATR% Oscillator: light to dark red (deeply overbought)')
alertcondition(vb_state == 0 and vb_state[1] < 0, 'Red background ended', 'NS Volatility ATR% Oscillator: the red background ended')
`
  ),
  make(
    'ttm',
    'NS TTM Squeeze / Bollinger / Keltner',
    'Bollinger bands, Keltner channels and TTM squeeze dots (yellow, orange, red, fuchsia = increasing compression).',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS TTM Squeeze / Bollinger / Keltner', shorttitle = 'NS TTMsqz / BB / KC', overlay = true)

show_indicators = true
toggle_ttmsqz = input.bool(true, 'TTM Squeeze dots', inline = 'tg', group = 'Toggles')
show_boll = input.bool(true, 'Bollinger', inline = 'tg', group = 'Toggles')
toggle_fill_BB = input.bool(false, 'Fill', inline = 'tg', group = 'Toggles')
show_kc = input.bool(false, 'Keltner', inline = 'tg', group = 'Toggles')
toggle_fill_KC = input.bool(false, 'Keltner fill', inline = 'tg', group = 'Toggles', tooltip = 'Between the outer Keltner lines (Low multiple)')
groupC = 'Colors'
bb_line_color = input.color(color.new(color.blue, 0), 'Bollinger bands', inline = 'cbb', group = groupC)
bb_mid_color = input.color(color.new(#ffffff, 0), 'Middle', inline = 'cbb', group = groupC)
bb_fill_color = input.color(color.new(color.blue, 80), 'Fill color', inline = 'cbb', group = groupC)
kc_high_color = input.color(color.new(color.white, 30), 'Keltner: high', inline = 'ckc', group = groupC)
kc_mid_color = input.color(color.new(color.white, 50), 'Mid color', inline = 'ckc', group = groupC)
kc_low_color = input.color(color.new(color.white, 80), 'Low color', inline = 'ckc', group = groupC)
kc_fill_color = input.color(#ffffff14, 'Keltner fill color', inline = 'ckc', group = groupC)
sq_low_color = input.color(color.new(color.yellow, 30), 'Squeeze: low', inline = 'csq', group = groupC)
sq_mid_color = input.color(color.new(color.orange, 0), 'Mid squeeze', inline = 'csq', group = groupC)
sq_high_color = input.color(color.new(color.red, 0), 'High squeeze', inline = 'csq', group = groupC)
sq_extreme_color = input.color(color.new(color.fuchsia, 0), 'Extreme', inline = 'csq', group = groupC)
group9 = 'TTM squeeze, Bollinger Bands and Keltner Channels '
ttm_length = input.int(title = 'BB and KC length', defval = 20, inline = 'len', group = group9)
boll_mult = input.float(title = 'BB mult', defval = 2.0, step = 0.1, inline = 'len', group = group9)
boll_basis = ta.sma(close, ttm_length)
boll_std_dev = boll_mult * ta.stdev(close, ttm_length)
boll_upper_band = boll_basis + boll_std_dev
boll_lower_band = boll_basis - boll_std_dev
//KELTNER CHANNELS for TTM
KC_mult_high = input.float(1.0, 'KC multiples: high', group = group9, inline = "KCmult", tooltip = 'Red dot if the Bollinger Bands are inside this Keltner Channel: the narrowest of the three.')
KC_mult_mid = input.float(1.5, 'Mid', group = group9, inline = "KCmult", tooltip = 'Orange dot if the Bollinger Bands are inside this Keltner Channel.')
KC_mult_low = input.float(2.0, 'Low', group = group9, inline = "KCmult", tooltip = 'Yellow dot if at least one of the Bollinger Bands is inside this Keltner Channel: the widest of the three.')
KC_mult_extreme = input.float(0.85, 'Extreme squeeze', group = group9, inline = "KCmult", tooltip = 'Fuchsia dot when the squeeze is extreme (Bollinger Bands inside this ATR multiple).')

KC_basis = boll_basis // same SMA(close, ttm_length), no need to compute it twice
devKC = ta.sma(ta.tr, ttm_length)
KC_upper_high = KC_basis + devKC * KC_mult_high
KC_lower_high = KC_basis - devKC * KC_mult_high
KC_upper_mid = KC_basis + devKC * KC_mult_mid
KC_lower_mid = KC_basis - devKC * KC_mult_mid
KC_upper_low = KC_basis + devKC * KC_mult_low
KC_lower_low = KC_basis - devKC * KC_mult_low
KC_upper_extreme = KC_basis + devKC * KC_mult_extreme
KC_lower_extreme = KC_basis - devKC * KC_mult_extreme
// TTM SQUEEZE CONDITIONS
ttm_LowSqz = boll_lower_band >= KC_lower_low or boll_upper_band <= KC_upper_low //LOW COMPRESSION: yellow
ttm_MidSqz = boll_lower_band >= KC_lower_mid and boll_upper_band <= KC_upper_mid //MID COMPRESSION: orange
ttm_HighSqz = boll_lower_band >= KC_lower_high and boll_upper_band <= KC_upper_high //HIGH COMPRESSION: red
ttm_ExtremeSqz = boll_lower_band >= KC_lower_extreme and boll_upper_band <= KC_upper_extreme //EXTREME COMPRESSION: fuchsia
// TTM SQUEEZE DOTS COLOR
sq_color = ttm_ExtremeSqz ? sq_extreme_color : ttm_HighSqz ? sq_high_color : ttm_MidSqz ? sq_mid_color : ttm_LowSqz ? sq_low_color : color.new(#000000, 100)
// Bollinger, Keltner and TTM squeeze dots plots
bbup = plot(show_indicators and show_boll ? boll_upper_band : na, 'BBup', color = bb_line_color)
bblow = plot(show_indicators and show_boll ? boll_lower_band : na, 'BBlow', color = bb_line_color)
plot(show_indicators and show_boll ? boll_basis : na, 'BBcenter', color = bb_mid_color)
plot(show_indicators and show_kc ? KC_lower_mid : na, 'KClowMid', color = kc_mid_color)
plot(show_indicators and show_kc ? KC_upper_mid : na, 'KCupMid', color = kc_mid_color)
kclow = plot(show_indicators and show_kc ? KC_lower_low : na, 'KClowLow', color = kc_low_color)
kcup = plot(show_indicators and show_kc ? KC_upper_low : na, 'KCupLow', color = kc_low_color)
plot(show_indicators and show_kc ? KC_lower_high : na, 'KClowHigh', color = kc_high_color)
plot(show_indicators and show_kc ? KC_upper_high : na, 'KCupHigh', color = kc_high_color)
plotshape(show_indicators and toggle_ttmsqz ? true : false, title = 'TTMSQZ', style = shape.circle, color = sq_color, location = location.bottom)
fill(bbup, bblow, color = toggle_fill_BB ? bb_fill_color : na, title = 'Bollinger')
fill(kcup, kclow, color = toggle_fill_KC ? kc_fill_color : na, title = 'Keltner')
`
  ),
  make(
    'mas',
    'NS Multiple Moving Averages',
    'Five moving averages, each with its own type, length, source, timeframe and style, plus golden / death cross labels on MA1 and MA2.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS Multiple Moving Averages', shorttitle = 'NS Multiple MAs', overlay = true, max_labels_count = 500)

// Same moving averages as Frankentrend Lite
f_ma(type, source, length) =>
    thma_length = int(length / 2)
    switch type
        "RMA" => ta.rma(source, length)
        "WMA" => ta.wma(source, length)
        "EMA" => ta.ema(source, length)
        "HMA" => ta.wma(2 * ta.wma(source, int(length / 2)) - ta.wma(source, length), int(math.round(math.sqrt(length))))
        "EHMA" => ta.ema(2 * ta.ema(source, int(length / 2)) - ta.ema(source, length), int(math.round(math.sqrt(length))))
        "THMA" => ta.wma(ta.wma(source, int(thma_length / 3)) * 3 - ta.wma(source, int(thma_length / 2)) - ta.wma(source, thma_length), thma_length)
        'VWMA' => ta.vwma(source, length)
        "DEMA" => 2 * ta.ema(source, length) - ta.ema(ta.ema(source, length), length)
        "TEMA" => 3 * ta.ema(source, length) - 3 * ta.ema(ta.ema(source, length), length) + ta.ema(ta.ema(ta.ema(source, length), length), length)
        => ta.sma(source, length)
f_style(name) =>
    switch name
        'Step line' => plot.style_stepline
        'Circles' => plot.style_circles
        'Cross' => plot.style_cross
        => plot.style_line

groupCross = 'Crosses'
toggle_gcdc = input.bool(true, 'Golden / Death Cross labels (MA1 × MA2)', inline = 'gc', group = groupCross)
gc_color = input.color(color.white, 'Golden', inline = 'gc', group = groupCross)
dc_color = input.color(color.rgb(70, 74, 83), 'Death', inline = 'gc', group = groupCross)
groupMA1 = 'MA 1'
ma1on = input.bool(true, 'Show', inline = 'ma1a', group = groupMA1)
ma1type = input.string('SMA', 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'VWMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'ma1a', group = groupMA1)
ma1len = input.int(50, 'Length', minval = 1, inline = 'ma1a', group = groupMA1)
ma1src = input.source(close, 'Source', inline = 'ma1b', group = groupMA1)
ma1tf = input.timeframe('', 'Timeframe', inline = 'ma1b', group = groupMA1, tooltip = 'Empty = the chart timeframe. Another one reads the values of that timeframe.')
ma1color = input.color(color.rgb(249, 109, 238), 'Color', inline = 'ma1c', group = groupMA1)
ma1width = input.int(1, 'Width', minval = 1, maxval = 4, inline = 'ma1c', group = groupMA1)
ma1style = input.string('Line', 'Style', options = ['Line', 'Step line', 'Circles', 'Cross'], inline = 'ma1c', group = groupMA1)
groupMA2 = 'MA 2'
ma2on = input.bool(true, 'Show', inline = 'ma2a', group = groupMA2)
ma2type = input.string('SMA', 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'VWMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'ma2a', group = groupMA2)
ma2len = input.int(200, 'Length', minval = 1, inline = 'ma2a', group = groupMA2)
ma2src = input.source(close, 'Source', inline = 'ma2b', group = groupMA2)
ma2tf = input.timeframe('', 'Timeframe', inline = 'ma2b', group = groupMA2, tooltip = 'Empty = the chart timeframe. Another one reads the values of that timeframe.')
ma2color = input.color(color.new(color.blue, 0), 'Color', inline = 'ma2c', group = groupMA2)
ma2width = input.int(1, 'Width', minval = 1, maxval = 4, inline = 'ma2c', group = groupMA2)
ma2style = input.string('Line', 'Style', options = ['Line', 'Step line', 'Circles', 'Cross'], inline = 'ma2c', group = groupMA2)
groupMA3 = 'MA 3'
ma3on = input.bool(true, 'Show', inline = 'ma3a', group = groupMA3)
ma3type = input.string('RMA', 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'VWMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'ma3a', group = groupMA3)
ma3len = input.int(14, 'Length', minval = 1, inline = 'ma3a', group = groupMA3)
ma3src = input.source(close, 'Source', inline = 'ma3b', group = groupMA3)
ma3tf = input.timeframe('', 'Timeframe', inline = 'ma3b', group = groupMA3, tooltip = 'Empty = the chart timeframe. Another one reads the values of that timeframe.')
ma3color = input.color(color.rgb(255, 123, 0), 'Color', inline = 'ma3c', group = groupMA3)
ma3width = input.int(1, 'Width', minval = 1, maxval = 4, inline = 'ma3c', group = groupMA3)
ma3style = input.string('Line', 'Style', options = ['Line', 'Step line', 'Circles', 'Cross'], inline = 'ma3c', group = groupMA3)
groupMA4 = 'MA 4'
ma4on = input.bool(false, 'Show', inline = 'ma4a', group = groupMA4)
ma4type = input.string('EMA', 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'VWMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'ma4a', group = groupMA4)
ma4len = input.int(21, 'Length', minval = 1, inline = 'ma4a', group = groupMA4)
ma4src = input.source(close, 'Source', inline = 'ma4b', group = groupMA4)
ma4tf = input.timeframe('', 'Timeframe', inline = 'ma4b', group = groupMA4, tooltip = 'Empty = the chart timeframe. Another one reads the values of that timeframe.')
ma4color = input.color(color.new(color.teal, 0), 'Color', inline = 'ma4c', group = groupMA4)
ma4width = input.int(1, 'Width', minval = 1, maxval = 4, inline = 'ma4c', group = groupMA4)
ma4style = input.string('Line', 'Style', options = ['Line', 'Step line', 'Circles', 'Cross'], inline = 'ma4c', group = groupMA4)
groupMA5 = 'MA 5'
ma5on = input.bool(false, 'Show', inline = 'ma5a', group = groupMA5)
ma5type = input.string('SMA', 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'VWMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'ma5a', group = groupMA5)
ma5len = input.int(100, 'Length', minval = 1, inline = 'ma5a', group = groupMA5)
ma5src = input.source(close, 'Source', inline = 'ma5b', group = groupMA5)
ma5tf = input.timeframe('', 'Timeframe', inline = 'ma5b', group = groupMA5, tooltip = 'Empty = the chart timeframe. Another one reads the values of that timeframe.')
ma5color = input.color(color.new(color.yellow, 0), 'Color', inline = 'ma5c', group = groupMA5)
ma5width = input.int(1, 'Width', minval = 1, maxval = 4, inline = 'ma5c', group = groupMA5)
ma5style = input.string('Line', 'Style', options = ['Line', 'Step line', 'Circles', 'Cross'], inline = 'ma5c', group = groupMA5)

// Only the shown MAs are calculated (MA1 and MA2 also when the cross labels need them)
f_line(on, type, src, len, tf) =>
    float v = na
    if on
        v := tf == '' ? f_ma(type, src, len) : request.security(syminfo.tickerid, tf, f_ma(type, src, len))
    v
ma1 = f_line(ma1on or (toggle_gcdc and true), ma1type, ma1src, ma1len, ma1tf)
ma2 = f_line(ma2on or (toggle_gcdc and true), ma2type, ma2src, ma2len, ma2tf)
ma3 = f_line(ma3on, ma3type, ma3src, ma3len, ma3tf)
ma4 = f_line(ma4on, ma4type, ma4src, ma4len, ma4tf)
ma5 = f_line(ma5on, ma5type, ma5src, ma5len, ma5tf)

golden_cross = ta.crossover(ma1, ma2)
death_cross = ta.crossunder(ma1, ma2)
if toggle_gcdc and golden_cross
    label.new(bar_index, ma1, 'Golden Cross', style = label.style_xcross, color = gc_color, size = size.tiny, textcolor = color.white)
if toggle_gcdc and death_cross
    label.new(bar_index, ma1, 'Death Cross', style = label.style_xcross, color = dc_color, size = size.tiny, textcolor = color.white)
plot(ma1on ? ma1 : na, 'MA1', color = ma1color, linewidth = ma1width, style = f_style(ma1style))
plot(ma2on ? ma2 : na, 'MA2', color = ma2color, linewidth = ma2width, style = f_style(ma2style))
plot(ma3on ? ma3 : na, 'MA3', color = ma3color, linewidth = ma3width, style = f_style(ma3style))
plot(ma4on ? ma4 : na, 'MA4', color = ma4color, linewidth = ma4width, style = f_style(ma4style))
plot(ma5on ? ma5 : na, 'MA5', color = ma5color, linewidth = ma5width, style = f_style(ma5style))
`
  ),
  make(
    'bmsb',
    'NS Bull Market Support Band',
    'Bull market support band: two multi-timeframe moving averages (20-week SMA and 21-week EMA by default) with a fill.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS Bull Market Support Band', shorttitle = 'NS BMSB', overlay = true)

show_indicators = true
toggle_bmsb = true
// Convert string to style for plots
f_getStyle(styleInput) =>
    switch styleInput
        'Circles' => plot.style_circles
        'Line' => plot.style_line
        'Cross' => plot.style_cross
        'Step line w/ breaks' => plot.style_steplinebr
        => plot.style_line
f_ma(type, source, length) =>
    thma_length = int(length / 2)
    switch type
        "RMA" => ta.rma(source, length)
        "WMA" => ta.wma(source, length)
        "EMA" => ta.ema(source, length)
        "HMA" => ta.wma(2 * ta.wma(source, int(length / 2)) - ta.wma(source, length), int(math.round(math.sqrt(length))))
        "EHMA" => ta.ema(2 * ta.ema(source, int(length / 2)) - ta.ema(source, length), int(math.round(math.sqrt(length))))
        "THMA" => ta.wma(ta.wma(source, int(thma_length / 3)) * 3 - ta.wma(source, int(thma_length / 2)) - ta.wma(source, thma_length), thma_length)
        'VWMA' => ta.vwma(source, length)
        "DEMA" => 2 * ta.ema(source, length) - ta.ema(ta.ema(source, length), length)
        "TEMA" => 3 * ta.ema(source, length) - 3 * ta.ema(ta.ema(source, length), length) + ta.ema(ta.ema(ta.ema(source, length), length), length)
        => ta.sma(source, length)
groupA = 'Line 1 (default: 20-week SMA)'
togglema4 = input.bool(true, 'Show', inline = 'MA4', group = groupA)
ma4type = input.string('SMA', 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'VWMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'MA4', group = groupA)
ma4length = input.int(20, 'Length', minval = 1, inline = 'MA4', group = groupA)
ma4source = input.source(close, 'Source', inline = 'MA4c', group = groupA)
ma4tf = input.timeframe('W', 'Timeframe', inline = 'MA4c', group = groupA, tooltip = 'The band is a weekly study: W by default. Empty (Chart) = the chart timeframe.')
ma4style = input.string('Line', 'Style', options = ['Line', 'Step line w/ breaks', 'Circles', 'Cross'], inline = 'MA4d', group = groupA)
ma4size = input.int(1, 'Width', minval = 1, maxval = 4, inline = 'MA4d', group = groupA)
groupB = 'Line 2 (default: 21-week EMA)'
togglema5 = input.bool(true, 'Show', inline = 'MA5', group = groupB)
ma5type = input.string('EMA', 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'VWMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'MA5', group = groupB)
ma5length = input.int(21, 'Length', minval = 1, inline = 'MA5', group = groupB)
ma5source = input.source(close, 'Source', inline = 'MA5c', group = groupB)
ma5tf = input.timeframe('W', 'Timeframe', inline = 'MA5c', group = groupB)
ma5style = input.string('Line', 'Style', options = ['Line', 'Step line w/ breaks', 'Circles', 'Cross'], inline = 'MA5d', group = groupB)
ma5size = input.int(1, 'Width', minval = 1, maxval = 4, inline = 'MA5d', group = groupB)
groupF = 'Band'
toggle_ma45fill = input.bool(true, 'Fill between the lines', inline = 'MA45fill', group = groupF)
ma45fillcolor = input.color(color.new(color.yellow, 85), 'Color', inline = 'MA45fill', group = groupF)
ma4style_ = f_getStyle(ma4style)
ma5style_ = f_getStyle(ma5style)
// request.security only runs when BMSB is ticked (v6 dynamic requests).
// If MA4 and MA5 share the same timeframe (default: W), ONE request returns both MAs.
bmsb_4 = show_indicators and toggle_bmsb and togglema4
bmsb_5 = show_indicators and toggle_bmsb and togglema5
float ma4_value = na
float ma5_value = na
if bmsb_4 and bmsb_5 and ma4tf == ma5tf
    [bmsb_v4, bmsb_v5] = request.security(syminfo.tickerid, ma4tf, [f_ma(ma4type, ma4source, ma4length), f_ma(ma5type, ma5source, ma5length)])
    ma4_value := bmsb_v4
    ma5_value := bmsb_v5
else
    if bmsb_4
        ma4_value := request.security(syminfo.tickerid, ma4tf, f_ma(ma4type, ma4source, ma4length))
    if bmsb_5
        ma5_value := request.security(syminfo.tickerid, ma5tf, f_ma(ma5type, ma5source, ma5length))
ma4plot = plot(ma4_value, color = color.new(color.teal, 0), style = ma4style_, linewidth = ma4size, title = 'BMSB line 1')
ma5plot = plot(ma5_value, color = color.new(color.orange, 0), style = ma5style_, linewidth = ma5size, title = 'BMSB line 2')
fill(ma4plot, ma5plot, color = toggle_ma45fill ? ma45fillcolor : na, title='BMSB')
`
  ),
  make(
    'adxdots',
    'NS ADX Dots',
    'Dots at the top of the chart: color from the DMI direction, intensity from the ADX strength.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS ADX Dots', shorttitle = 'NS ADX Dots', overlay = true)

show_indicators = true
toggle_adx_dots = true
// Calculate ADX
f_dmiadx(source, length) =>
    up = ta.change(high)
    down = -ta.change(low)
    plusDM = na(up) ? na : up > down and up > 0 ? up : 0
    minusDM = na(down) ? na : down > up and down > 0 ? down : 0
    tr = ta.tr(true)
    smPlusDM = ta.rma(plusDM, length)
    smMinusDM = ta.rma(minusDM, length)
    smTR = ta.rma(tr, length)
    plusDI = fixnan(100 * (smPlusDM / smTR))
    minusDI = fixnan(100 * (smMinusDM / smTR))
    dx = 100 * math.abs(plusDI - minusDI) / (plusDI + minusDI)
    adx = ta.rma(dx, length)
    [adx, plusDI, minusDI]
group4 = 'DMI, ADX and Absent background'
lenn = input.int(defval = 14, title = 'DMI length', group = group4)
[adx, plusDI, minusDI] = f_dmiadx(close, lenn)
adx_low = input.int(25, 'ADX signal low', minval = 0, maxval = 100, step = 1, inline = "adxsignal", tooltip = 'Set threshold for ADX signaling a trend for DMI dots color.', group = group4)
adx_high = input.int(75, 'High', minval = 0, maxval = 100, step = 1, inline = "adxsignal", tooltip = 'Sets the max value of an extremely strong trend for DMI dots color.', group = group4)
bull_trend_color = adx < adx_low ? color.new(color.green, 100) : color.from_gradient(adx, adx_low, adx_high, color.new(color.green, 90), color.new(color.green, 0))
bear_trend_color = adx < adx_low ? color.new(color.red, 100) : color.from_gradient(adx, adx_low, adx_high, color.new(color.red, 90), color.new(color.red, 0))
adx_color = plusDI > minusDI ? bull_trend_color : bear_trend_color
plotshape(show_indicators and toggle_adx_dots ? true : false, title = 'ADX', style = shape.circle, color = adx_color, location = location.top)
`
  ),
  make(
    'gaps',
    'NS ADX Breakout Gaps',
    'Price levels where a trend broke out of low volatility (ADX leaving its absent state), kept until the price comes back: two series (early / confirmed), with the absent-ADX background. Optional: unfilled gaps as rays, and the gaps of other timeframes as targets.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS ADX Breakout Gaps', shorttitle = 'NS ADX BO Gaps', overlay = true, max_lines_count = 100, max_labels_count = 100)

absent_adxbg_toggle = input.bool(defval = true, title = "Absent background", group = 'Gaps')
show_volatilitygaps = true
color volbgcolor = na
// Calculate ADX
f_dmiadx(source, length) =>
    up = ta.change(high)
    down = -ta.change(low)
    plusDM = na(up) ? na : up > down and up > 0 ? up : 0
    minusDM = na(down) ? na : down > up and down > 0 ? down : 0
    tr = ta.tr(true)
    smPlusDM = ta.rma(plusDM, length)
    smMinusDM = ta.rma(minusDM, length)
    smTR = ta.rma(tr, length)
    plusDI = fixnan(100 * (smPlusDM / smTR))
    minusDI = fixnan(100 * (smMinusDM / smTR))
    dx = 100 * math.abs(plusDI - minusDI) / (plusDI + minusDI)
    adx = ta.rma(dx, length)
    [adx, plusDI, minusDI]
group4 = 'DMI, ADX and Absent background'
lenn = input.int(defval = 14, title = 'DMI length', group = group4)
[adx, plusDI, minusDI] = f_dmiadx(close, lenn)
absent_adx_gap_value = input.float(13, 'Absent ADX below', step = 0.2, group = group4)

group4b = 'ADX BO Gaps: early'
//////////////////// ADX Breakout gaps ////////////////////
adx_gap_toggle = input.bool(true, 'Early gaps', inline = 'early absent', group = group4b)
early_exit_toggle = input.bool(true, 'Early exit', inline = 'early absent', group = group4b)
early_exit_of_absent = input.float(1.06, 'ADX % increase', step = 0.01, inline = 'early absent', tooltip = 'Exit absent ADX status if ADX raises this much relative to prior value. Enter as % multiple: 1.05 = 5% increase. Disable for more conservative gaps that usually fill quicker.', group = group4b)
adxgap_candle_choice = input.string(title = 'First candle', defval = "Prev close", options = ['Prev close', 'Next open'], inline = '1st candle', group = group4b)
immunity_candles = input.int(1, 'Immunity candles', minval = 0, maxval = 5, group = group4b, inline = '1st candle', tooltip = 'A gap cannot be closed within n (0 to 5) candles of firing. Default 1 to account for volatility, but 0 or 2 are also fine. The higher it is, the more gaps are seen, but they become less relevant.')

// Background color
adx_BG_trigger = early_exit_toggle ? adx <= absent_adx_gap_value and adx < early_exit_of_absent * adx[1] ? true : false : adx <= absent_adx_gap_value ? true : false
if absent_adxbg_toggle and adx < absent_adx_gap_value
    volbgcolor := color.new(color.gray, 75)
    if adx_BG_trigger and absent_adxbg_toggle
        volbgcolor := color.new(color.gray, 50)
bgcolor(volbgcolor, title = 'ADX absent')

// Early series: early exit + 1st candle Prev close
adx_gap_bull_full_color = input.color(color.new(color.aqua, 65), title = 'Bull', inline = 'ADX gaps color', group = group4b)
adx_gap_bull_mid_color = input.color(color.new(color.aqua, 72), title = 'Mid', inline = 'ADX gaps color', group = group4b)
adx_gap_bull_receding_color = input.color(color.new(color.aqua, 78), title = 'Low', inline = 'ADX gaps color', group = group4b)
adx_gap_bear_full_color = input.color(color.new(color.fuchsia, 65), title = 'Bear', inline = 'ADX gaps color', group = group4b)
adx_gap_bear_mid_color = input.color(color.new(color.fuchsia, 72), title = 'Mid', inline = 'ADX gaps color', group = group4b)
adx_gap_bear_receding_color = input.color(color.new(color.fuchsia, 78), title = 'Low', inline = 'ADX gaps color', group = group4b, tooltip = 'Color intensity determined by close vs moving averages (depends on gap length) AND this moving average direction.')

group4c = 'ADX BO Gaps: confirmed'
// Confirmed series: NO early exit + 1st candle Next open
adx_gap2_toggle = input.bool(true, 'Confirmed gaps (no early exit)', inline = 'ADX gaps 2', group = group4c)
adxgap2_candle_choice = input.string(title = 'First candle', defval = "Next open", options = ['Prev close', 'Next open'], inline = '1st candle2', group = group4c)
immunity_candles2 = input.int(1, 'Immunity candles', minval = 0, maxval = 5, inline = '1st candle2', group = group4c, tooltip = 'A gap cannot be closed within n (0 to 5) candles of firing. Default 1 to account for volatility, but 0 or 2 are also fine. The higher it is, the more gaps are seen, but they become less relevant.')
adx_gap2_bull_full_color = input.color(color.new(color.green, 65), title = 'Bull', inline = 'ADX gaps 2 color', group = group4c)
adx_gap2_bull_mid_color = input.color(color.new(color.green, 72), title = 'Mid', inline = 'ADX gaps 2 color', group = group4c)
adx_gap2_bull_receding_color = input.color(color.new(color.green, 78), title = 'Low', inline = 'ADX gaps 2 color', group = group4c)
adx_gap2_bear_full_color = input.color(color.new(color.orange, 65), title = 'Bear', inline = 'ADX gaps 2 color', group = group4c)
adx_gap2_bear_mid_color = input.color(color.new(color.orange, 72), title = 'Mid', inline = 'ADX gaps 2 color', group = group4c, tooltip = 'Color intensity determined by close vs moving averages (depends on gap length) AND this moving average direction.')
adx_gap2_bear_receding_color = input.color(color.new(color.orange, 78), title = 'Low', inline = 'ADX gaps 2 color', group = group4c)

group4d = 'ADX BO Gaps: color rules'
gap_ma1_type = input.string('EMA', 'Young gap MA', options = ['EMA', 'SMA', 'RMA', 'WMA'], inline = 'ma1', group = group4d)
gap_ma1_len = input.int(8, 'Length', minval = 1, inline = 'ma1', group = group4d, tooltip = 'Reference average while the gap is younger than the next tier.')
gap_ma2_type = input.string('RMA', 'Tier 2 MA', options = ['EMA', 'SMA', 'RMA', 'WMA'], inline = 'ma2', group = group4d)
gap_ma2_len = input.int(14, 'Length', minval = 1, inline = 'ma2', group = group4d)
gap_ma2_age = input.int(14, 'From candle', minval = 1, inline = 'ma2', group = group4d, tooltip = 'Used once the gap is at least this many candles old.')
gap_ma3_type = input.string('SMA', 'Tier 3 MA', options = ['EMA', 'SMA', 'RMA', 'WMA'], inline = 'ma3', group = group4d)
gap_ma3_len = input.int(50, 'Length', minval = 1, inline = 'ma3', group = group4d)
gap_ma3_age = input.int(50, 'From candle', minval = 1, inline = 'ma3', group = group4d)
gap_ma4_type = input.string('SMA', 'Tier 4 MA', options = ['EMA', 'SMA', 'RMA', 'WMA'], inline = 'ma4', group = group4d)
gap_ma4_len = input.int(100, 'Length', minval = 1, inline = 'ma4', group = group4d)
gap_ma4_age = input.int(100, 'From candle', minval = 1, inline = 'ma4', group = group4d, tooltip = 'Color: Bull/Bear when the close is on the gap side of the tier MA and the MA moves towards the gap, Mid when only the close is, Low otherwise.')

group4e = 'ADX BO Gaps: unfilled'
uf_toggle = input.bool(true, 'Unfilled gaps', inline = 'uf', group = group4e, tooltip = 'Gaps cut short by a new absent ADX state before the price came back to them. Each one is drawn as a ray from the bar where it opened, and removed once the price fills it. They follow the early / confirmed series that are shown.')
uf_max = input.int(10, 'Max shown', minval = 1, maxval = 40, inline = 'uf', group = group4e, tooltip = 'The ones nearest to the last close.')
uf_above_color = input.color(color.new(color.aqua, 25), 'Above price', inline = 'ufc', group = group4e)
uf_below_color = input.color(color.new(color.fuchsia, 25), 'Below price', inline = 'ufc', group = group4e)
uf_style = input.string('Dotted', 'Line', options = ['Dotted', 'Dashed', 'Solid'], inline = 'ufs', group = group4e)
uf_labels = input.bool(false, 'Price labels', inline = 'ufs', group = group4e)

group4f = 'ADX BO Gaps: other timeframes'
mtf_toggle = input.bool(true, 'Other timeframes', inline = 'mtf', group = group4f, tooltip = 'Open gaps (solid) and unfilled gaps of other timeframes, drawn right of the last bar as targets. Each timeframe runs the whole calculation again: keep only the ones you use.')
mtf_unfilled = input.int(5, 'Unfilled per timeframe', minval = 0, maxval = 8, inline = 'mtf', group = group4f, tooltip = 'The unfilled gaps nearest to the close, 0 = open gaps only.')
mtf_early = input.bool(true, 'Early', inline = 'mtfk', group = group4f, tooltip = 'Gaps of the early series of the other timeframes. Their unfilled gaps are dotted lines.')
mtf_confirmed = input.bool(true, 'Confirmed', inline = 'mtfk', group = group4f, tooltip = 'Gaps of the confirmed series of the other timeframes. Their unfilled gaps are dashed lines.')
mtf1_on = input.bool(true, 'TF 1', inline = 'mtf1', group = group4f)
mtf1_tf = input.timeframe('15', '', inline = 'mtf1', group = group4f)
mtf1_color = input.color(#4db6ac, '', inline = 'mtf1', group = group4f)
mtf2_on = input.bool(true, 'TF 2', inline = 'mtf2', group = group4f)
mtf2_tf = input.timeframe('60', '', inline = 'mtf2', group = group4f)
mtf2_color = input.color(#81c784, '', inline = 'mtf2', group = group4f)
mtf3_on = input.bool(true, 'TF 3', inline = 'mtf3', group = group4f)
mtf3_tf = input.timeframe('240', '', inline = 'mtf3', group = group4f)
mtf3_color = input.color(#64b5f6, '', inline = 'mtf3', group = group4f)
mtf4_on = input.bool(true, 'TF 4', inline = 'mtf4', group = group4f)
mtf4_tf = input.timeframe('D', '', inline = 'mtf4', group = group4f)
mtf4_color = input.color(#ffd54f, '', inline = 'mtf4', group = group4f)
mtf5_on = input.bool(true, 'TF 5', inline = 'mtf5', group = group4f)
mtf5_tf = input.timeframe('W', '', inline = 'mtf5', group = group4f)
mtf5_color = input.color(#ff8a65, '', inline = 'mtf5', group = group4f)
mtf6_on = input.bool(true, 'TF 6', inline = 'mtf6', group = group4f)
mtf6_tf = input.timeframe('M', '', inline = 'mtf6', group = group4f)
mtf6_color = input.color(#ba68c8, '', inline = 'mtf6', group = group4f, tooltip = 'A timeframe equal to the chart timeframe is skipped (its gaps are already drawn).')
mtf_width = input.int(2, 'Width', minval = 1, maxval = 4, inline = 'mtfs', group = group4f)
mtf_offset = input.int(3, 'Start after last bar', minval = 0, maxval = 50, inline = 'mtfs', group = group4f)
mtf_len = input.int(12, 'Length', minval = 2, maxval = 100, inline = 'mtfs', group = group4f)
mtf_labels = input.bool(true, 'Timeframe labels', group = group4f)

// Reference averages for the gap color, every type computed on each bar so their history stays continuous
f_gap_ma(string t, int len) =>
    e = ta.ema(close, len)
    s = ta.sma(close, len)
    r = ta.rma(close, len)
    w = ta.wma(close, len)
    t == 'SMA' ? s : t == 'RMA' ? r : t == 'WMA' ? w : e
// A series is computed when it is shown here or read by another timeframe (which runs this script with these inputs)
gaps1_on = show_volatilitygaps and (adx_gap_toggle or mtf_toggle and mtf_early)
gaps2_on = show_volatilitygaps and (adx_gap2_toggle or mtf_toggle and mtf_confirmed)
gap_ma1 = f_gap_ma(gap_ma1_type, gap_ma1_len)
gap_ma2 = f_gap_ma(gap_ma2_type, gap_ma2_len)
gap_ma3 = f_gap_ma(gap_ma3_type, gap_ma3_len)
gap_ma4 = f_gap_ma(gap_ma4_type, gap_ma4_len)

// Gap function
f_adx_gap(bool use_early_exit, string candle_choice, int immunity_c, color bull_full, color bull_mid, color bull_receding, color bear_full, color bear_mid, color bear_receding) =>
    var bool active_gap = false // Is a gap currently active
    var float gap_price = na // Stores the price level of the gap
    var bool price_over = false // True if price is above the gap
    var int gap_length = 0 // Bars since the gap became active
    var int gap_bar = 0 // Bar where the gap opened
    float cut_price = na // A gap cut short by a new absent state, on that bar only
    int cut_bar = 0
    bool cut_over = false

    adx_prev = adx[1]
    // Detects Absent ADX. With early exit, it also exits if ADX rises more than X% vs the prior value.
    low_vol = use_early_exit ? (adx <= absent_adx_gap_value and adx < early_exit_of_absent * adx_prev) : (adx <= absent_adx_gap_value)

    // Forcefully close previous gap if low volatility is reentered
    if low_vol and active_gap
        cut_price := gap_price
        cut_bar := gap_bar
        cut_over := price_over
        active_gap := false
        gap_price := na
        price_over := false
        gap_length := 0

    if low_vol // Cleans up filling of weird high slope signals
        gap_price := close

    if not low_vol and low_vol[1] // triggers when exiting low volatility state
        active_gap := true
        gap_price := close[1]
        price_over := close > close[1]
        if candle_choice == 'Next open'
            gap_price := open
            price_over := close > open
        gap_length := 0
        gap_bar := bar_index

    if active_gap
        gap_length += 1

    // Immunity period
    immunity_active = false
    for i = 0 to immunity_c by 1
        if not active_gap[i]
            immunity_active := true
            break

    // Condition to end the gap
    cond_bear = low <= gap_price
    cond_bull = high >= gap_price
    if immunity_c == 0
        cond_bear := low < gap_price
        cond_bull := high > gap_price

    if price_over and cond_bear or not price_over and cond_bull
        if not immunity_active
            active_gap := false
            gap_price := na
            price_over := false
            gap_length := 0

    price_over := active_gap ? close > gap_price : false

    // Gap Color: reference average depends on the age of the gap (color rules group)
    ref_ma = gap_length >= gap_ma4_age ? gap_ma4 : gap_length >= gap_ma3_age ? gap_ma3 : gap_length >= gap_ma2_age ? gap_ma2 : gap_ma1
    ref_ma_prev = gap_length >= gap_ma4_age ? gap_ma4[1] : gap_length >= gap_ma3_age ? gap_ma3[1] : gap_length >= gap_ma2_age ? gap_ma2[1] : gap_ma1[1]
    // MA direction vs gap close
    ma_towards_bull_gap = ref_ma > ref_ma_prev
    ma_towards_bear_gap = ref_ma < ref_ma_prev
    // 3 levels
    bull_col = close > ref_ma ? (ma_towards_bull_gap ? bull_full : bull_mid) : bull_receding
    bear_col = close < ref_ma ? (ma_towards_bear_gap ? bear_full : bear_mid) : bear_receding
    gap_col = active_gap and price_over ? bear_col : active_gap ? bull_col : color.new(color.white, 100)

    [active_gap, gap_price, gap_col, cut_price, cut_bar, cut_over]

// Early series: early exit ON (only calculated when shown)
bool gap1_active = false
float gap1_price = na
color gap1_color = color.new(color.white, 100)
float gap1_cut = na
int gap1_cut_bar = 0
bool gap1_cut_over = false
if gaps1_on
    [g1_active, g1_price, g1_color, g1_cut, g1_cut_bar, g1_cut_over] = f_adx_gap(true, adxgap_candle_choice, immunity_candles, adx_gap_bull_full_color, adx_gap_bull_mid_color, adx_gap_bull_receding_color, adx_gap_bear_full_color, adx_gap_bear_mid_color, adx_gap_bear_receding_color)
    gap1_active := g1_active
    gap1_price := g1_price
    gap1_color := g1_color
    gap1_cut := g1_cut
    gap1_cut_bar := g1_cut_bar
    gap1_cut_over := g1_cut_over

// Confirmed series: early exit OFF (only calculated when shown)
bool gap2_active = false
float gap2_price = na
color gap2_color = color.new(color.white, 100)
float gap2_cut = na
int gap2_cut_bar = 0
bool gap2_cut_over = false
if gaps2_on
    [g2_active, g2_price, g2_color, g2_cut, g2_cut_bar, g2_cut_over] = f_adx_gap(false, adxgap2_candle_choice, immunity_candles2, adx_gap2_bull_full_color, adx_gap2_bull_mid_color, adx_gap2_bull_receding_color, adx_gap2_bear_full_color, adx_gap2_bear_mid_color, adx_gap2_bear_receding_color)
    gap2_active := g2_active
    gap2_price := g2_price
    gap2_color := g2_color
    gap2_cut := g2_cut
    gap2_cut_bar := g2_cut_bar
    gap2_cut_over := g2_cut_over

// Invisible plot used as the lower anchor of the gap fills
bodyMiddlePlot = plot(barstate.isfirst ? na : (open + close) / 2, 'Body Middle', display = display.none)

// Plot series 1 (early exit)
gap_line_plot = plot(adx_gap_toggle and gap1_active ? gap1_price : na, 'ADX BO gap (early)', color = gap1_color, linewidth = 1, style = plot.style_linebr)
fill(gap_line_plot, bodyMiddlePlot, color = adx_gap_toggle and gap1_active ? gap1_color : na, title = 'Early gaps fill')

// Plot series 2 (no early exit)
gap_line_plot2 = plot(adx_gap2_toggle and gap2_active ? gap2_price : na, 'ADX BO gap (confirmed)', color = gap2_color, linewidth = 1, style = plot.style_linebr)
fill(gap_line_plot2, bodyMiddlePlot, color = adx_gap2_toggle and gap2_active ? gap2_color : na, title = 'Confirmed gaps fill')

// A level within this share of the price of another one is the same gap (the early and confirmed series often
// cut at the same price); the targets of other timeframes merge wider, so close levels do not stack their labels
f_level_index(float[] levels, float p, float share) =>
    found = -1
    if array.size(levels) > 0
        for i = 0 to array.size(levels) - 1
            if math.abs(array.get(levels, i) - p) <= math.max(syminfo.mintick, math.abs(p) * share)
                found := i
                break
    found

// Unfilled gaps: cut short by a new absent state, kept until the price comes back to them
// (also tracked for the other timeframes, which run this same script on their own candles). The early and confirmed
// series often cut at the same price: one level then notes both.
uf_track = uf_toggle or mtf_toggle and mtf_unfilled > 0
var uf_price = array.new_float()
var uf_bar = array.new_int()
var uf_over = array.new_bool() // the price was above the gap when it was cut
var uf_early = array.new_bool() // cut from the early series
var uf_conf = array.new_bool() // cut from the confirmed series
if uf_track
    uf_n = array.size(uf_price)
    if uf_n > 0
        for i = uf_n - 1 to 0
            p = array.get(uf_price, i)
            if array.get(uf_over, i) ? low <= p : high >= p
                array.remove(uf_price, i)
                array.remove(uf_bar, i)
                array.remove(uf_over, i)
                array.remove(uf_early, i)
                array.remove(uf_conf, i)
    for s = 1 to 2
        p = s == 1 ? gap1_cut : gap2_cut
        over = s == 1 ? gap1_cut_over : gap2_cut_over
        if not na(p) and not (over ? low <= p : high >= p)
            j = f_level_index(uf_price, p, 0.0001)
            if j >= 0
                array.set(s == 1 ? uf_early : uf_conf, j, true)
            else
                array.push(uf_price, p)
                array.push(uf_bar, s == 1 ? gap1_cut_bar : gap2_cut_bar)
                array.push(uf_over, over)
                array.push(uf_early, s == 1)
                array.push(uf_conf, s == 2)
                if array.size(uf_price) > 100
                    array.shift(uf_price)
                    array.shift(uf_bar)
                    array.shift(uf_over)
                    array.shift(uf_early)
                    array.shift(uf_conf)

// Indexes of the unfilled gaps of the series allowed, nearest to the close first, at most n
f_uf_nearest(int n, bool with_early, bool with_conf) =>
    taken = array.new_int()
    if n > 0 and array.size(uf_price) > 0
        for k = 1 to math.min(n, array.size(uf_price))
            best = -1
            best_d = 0.0
            for i = 0 to array.size(uf_price) - 1
                if not array.includes(taken, i) and (with_early and array.get(uf_early, i) or with_conf and array.get(uf_conf, i))
                    d = math.abs(array.get(uf_price, i) - close)
                    if best < 0 or d < best_d
                        best := i
                        best_d := d
            if best >= 0
                array.push(taken, best)
    taken

// What another timeframe reads: its open gaps, its nearest unfilled gaps and which of those are confirmed
// (bit k of mtf_kind: unfilled gap k+1 belongs to the confirmed series, drawn dashed; otherwise early, dotted)
float mtf_o1 = mtf_early and gap1_active ? gap1_price : na
float mtf_o2 = mtf_confirmed and gap2_active ? gap2_price : na
var float[] mtf_u = array.new_float(8, na) // one array kept: a new one at each bar cost more than the calculation
array.fill(mtf_u, na)
float mtf_kind = 0
if mtf_toggle and mtf_unfilled > 0 and array.size(uf_price) > 0
    near = f_uf_nearest(mtf_unfilled, mtf_early, mtf_confirmed)
    if array.size(near) > 0
        for k = 0 to array.size(near) - 1
            j = array.get(near, k)
            array.set(mtf_u, k, array.get(uf_price, j))
            if mtf_confirmed and array.get(uf_conf, j)
                mtf_kind += math.pow(2, k)
float mtf_u1 = array.get(mtf_u, 0)
float mtf_u2 = array.get(mtf_u, 1)
float mtf_u3 = array.get(mtf_u, 2)
float mtf_u4 = array.get(mtf_u, 3)
float mtf_u5 = array.get(mtf_u, 4)
float mtf_u6 = array.get(mtf_u, 5)
float mtf_u7 = array.get(mtf_u, 6)
float mtf_u8 = array.get(mtf_u, 7)

// The calls stay outside any test on the chart timeframe: the other timeframe runs this script too and must reach them.
// What they give is only drawn on the last bar: the arrays are made there.
var float[] mtf1 = array.new_float(11, na)
var float[] mtf2 = array.new_float(11, na)
var float[] mtf3 = array.new_float(11, na)
var float[] mtf4 = array.new_float(11, na)
var float[] mtf5 = array.new_float(11, na)
var float[] mtf6 = array.new_float(11, na)
if mtf_toggle and mtf1_on
    [o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind] = request.security(syminfo.tickerid, mtf1_tf, [mtf_o1, mtf_o2, mtf_u1, mtf_u2, mtf_u3, mtf_u4, mtf_u5, mtf_u6, mtf_u7, mtf_u8, mtf_kind])
    if barstate.islast
        mtf1 := array.from(o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind)
if mtf_toggle and mtf2_on
    [o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind] = request.security(syminfo.tickerid, mtf2_tf, [mtf_o1, mtf_o2, mtf_u1, mtf_u2, mtf_u3, mtf_u4, mtf_u5, mtf_u6, mtf_u7, mtf_u8, mtf_kind])
    if barstate.islast
        mtf2 := array.from(o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind)
if mtf_toggle and mtf3_on
    [o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind] = request.security(syminfo.tickerid, mtf3_tf, [mtf_o1, mtf_o2, mtf_u1, mtf_u2, mtf_u3, mtf_u4, mtf_u5, mtf_u6, mtf_u7, mtf_u8, mtf_kind])
    if barstate.islast
        mtf3 := array.from(o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind)
if mtf_toggle and mtf4_on
    [o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind] = request.security(syminfo.tickerid, mtf4_tf, [mtf_o1, mtf_o2, mtf_u1, mtf_u2, mtf_u3, mtf_u4, mtf_u5, mtf_u6, mtf_u7, mtf_u8, mtf_kind])
    if barstate.islast
        mtf4 := array.from(o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind)
if mtf_toggle and mtf5_on
    [o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind] = request.security(syminfo.tickerid, mtf5_tf, [mtf_o1, mtf_o2, mtf_u1, mtf_u2, mtf_u3, mtf_u4, mtf_u5, mtf_u6, mtf_u7, mtf_u8, mtf_kind])
    if barstate.islast
        mtf5 := array.from(o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind)
if mtf_toggle and mtf6_on
    [o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind] = request.security(syminfo.tickerid, mtf6_tf, [mtf_o1, mtf_o2, mtf_u1, mtf_u2, mtf_u3, mtf_u4, mtf_u5, mtf_u6, mtf_u7, mtf_u8, mtf_kind])
    if barstate.islast
        mtf6 := array.from(o1, o2, u1, u2, u3, u4, u5, u6, u7, u8, kind)

f_mtf_name(string tf) =>
    m = str.tonumber(tf)
    na(m) ? (str.length(tf) == 2 and str.startswith(tf, '1') ? str.substring(tf, 1) : tf) : m >= 60 and m % 60 == 0 ? str.tostring(int(m / 60)) + 'h' : str.tostring(int(m)) + 'm'

// Drawn on the last bar only, the previous drawings removed first (the last bar runs again at each refresh)
var gap_lines = array.new_line()
var gap_labels = array.new_label()
f_mtf_draw(float[] vals, string tf, color col) =>
    if tf != '' and timeframe.in_seconds(tf) != timeframe.in_seconds(timeframe.period)
        x1 = bar_index + mtf_offset
        x2 = x1 + mtf_len
        drawn = array.new_float()
        kind = int(nz(array.get(vals, 10)))
        for k = 0 to 9
            p = array.get(vals, k)
            if not na(p) and f_level_index(drawn, p, 0.003) < 0
                array.push(drawn, p)
                conf = k >= 2 and int(kind / math.pow(2, k - 2)) % 2 == 1
                st = k < 2 ? line.style_solid : conf ? line.style_dashed : line.style_dotted
                array.push(gap_lines, line.new(x1, p, x2, p, color = col, width = mtf_width, style = st))
                if mtf_labels
                    array.push(gap_labels, label.new(x2, p, f_mtf_name(tf) + ' ADX BO Gap', style = label.style_label_left, color = color.new(color.black, 100), textcolor = col, size = size.small))
if barstate.islast
    while array.size(gap_lines) > 0
        line.delete(array.pop(gap_lines))
    while array.size(gap_labels) > 0
        label.delete(array.pop(gap_labels))
    if uf_toggle and array.size(f_uf_nearest(uf_max, adx_gap_toggle, adx_gap2_toggle)) > 0
        uf_line_style = uf_style == 'Dashed' ? line.style_dashed : uf_style == 'Solid' ? line.style_solid : line.style_dotted
        near = f_uf_nearest(uf_max, adx_gap_toggle, adx_gap2_toggle)
        for k = 0 to array.size(near) - 1
            j = array.get(near, k)
            p = array.get(uf_price, j)
            col = p > close ? uf_above_color : uf_below_color
            array.push(gap_lines, line.new(array.get(uf_bar, j), p, bar_index, p, extend = extend.right, color = col, width = 1, style = uf_line_style))
            if uf_labels
                array.push(gap_labels, label.new(bar_index, p, str.tostring(p, format.mintick), style = label.style_label_left, color = color.new(color.black, 100), textcolor = col, size = size.small))
    if mtf_toggle
        if mtf1_on
            f_mtf_draw(mtf1, mtf1_tf, mtf1_color)
        if mtf2_on
            f_mtf_draw(mtf2, mtf2_tf, mtf2_color)
        if mtf3_on
            f_mtf_draw(mtf3, mtf3_tf, mtf3_color)
        if mtf4_on
            f_mtf_draw(mtf4, mtf4_tf, mtf4_color)
        if mtf5_on
            f_mtf_draw(mtf5, mtf5_tf, mtf5_color)
        if mtf6_on
            f_mtf_draw(mtf6, mtf6_tf, mtf6_color)
`
  ),
  make(
    'td',
    'NS TD Sequential',
    'TD Sequential count 7-13 to spot trend exhaustion (9 and 13 are highlighted).',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS TD Sequential', shorttitle = 'NS TD Seq', overlay = true, max_labels_count = 500)

groupTD = 'TD Sequential'
td_lookback = input.int(4, 'Compare with the close of', minval = 1, group = groupTD, tooltip = 'A bar counts when its close is above (up count) or below (down count) the close this many bars earlier. 4 is the classic setting.')
td_from = input.int(7, 'Show counts from', minval = 1, maxval = 13, inline = 'tdrange', group = groupTD)
td_to = input.int(13, 'to', minval = 1, maxval = 30, inline = 'tdrange', group = groupTD, tooltip = 'Only the counts in this range get a label.')
td_show_up = input.bool(true, 'Up counts (sell setup)', inline = 'tdup', group = groupTD)
td_up_color = input.color(color.red, '', inline = 'tdup', group = groupTD)
td_show_dn = input.bool(true, 'Down counts (buy setup)', inline = 'tddn', group = groupTD)
td_dn_color = input.color(color.green, '', inline = 'tddn', group = groupTD)
td_marks = input.bool(true, 'Mark 9 and 13', group = groupTD, tooltip = 'Adds a stop / check sign on the 9 and 13 counts.')
td_size = input.string('Small', 'Text size', options = ['Tiny', 'Small', 'Normal'], group = groupTD)
td_sz = td_size == 'Tiny' ? size.tiny : td_size == 'Normal' ? size.normal : size.small

// TD Up
TD = 0
TD := close > close[td_lookback] ? nz(TD[1]) + 1 : 0
TDUp = TD - ta.valuewhen(TD < TD[1], TD, 1)
upKey = td_marks and (TDUp == 9 or TDUp == 13)
upText = td_show_up and TDUp >= td_from and TDUp <= td_to ? (upKey ? '⛔️\\n' : '') + str.tostring(TDUp) + '\\n▼' : na
if not na(upText)
    label.new(bar_index, high, upText, style = label.style_none, textcolor = td_up_color, size = td_sz, yloc = yloc.abovebar)
// TD Down
TS = 0
TS := close < close[td_lookback] ? nz(TS[1]) + 1 : 0
TDDn = TS - ta.valuewhen(TS < TS[1], TS, 1)
dnKey = td_marks and (TDDn == 9 or TDDn == 13)
dnText = td_show_dn and TDDn >= td_from and TDDn <= td_to ? '▲\\n' + str.tostring(TDDn) + (dnKey ? '\\n✅' : '') : na
if not na(dnText)
    label.new(bar_index, low, dnText, style = label.style_none, textcolor = td_dn_color, size = td_sz, yloc = yloc.belowbar)
`
  ),
  make(
    'sar',
    'NS Parabolic SAR',
    'Parabolic SAR marks (blue when above price, red below).',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS Parabolic SAR', shorttitle = 'NS SAR', overlay = true)

group6 = 'Parabolic SAR'
start = input.float(0.02, 'Start', minval = 0.001, step = 0.001, inline = 'PSAR', group = group6, tooltip = 'Acceleration factor at the start of each trend.')
increment = input.float(0.02, 'Increment', minval = 0.001, step = 0.001, inline = 'PSAR', group = group6, tooltip = 'Added to the acceleration factor at every new extreme.')
maximum = input.float(0.2, 'Max', minval = 0.01, step = 0.01, inline = 'PSAR', group = group6, tooltip = 'Ceiling of the acceleration factor.')
groupStyle = 'Style'
sar_marker = input.string('Plus (+)', 'Marker', options = ['Plus (+)', 'Cross (×)', 'Dot', 'Line'], group = groupStyle)
sar_size = input.string('Tiny', 'Size', options = ['Tiny', 'Small', 'Normal'], group = groupStyle, tooltip = 'Size of the markers (not used by Line).')
outputUpColor = input.color(#2962FF, 'Above price (exit long)', inline = 'SARColor', group = groupStyle)
outputdownColor = input.color(color.red, 'Below price (exit short)', inline = 'SARColor', group = groupStyle)
sar_flip = input.bool(false, 'Mark the flips', group = groupStyle, tooltip = 'A larger marker on the bar where the SAR jumps to the other side of price.')

output = ta.sar(start, increment, maximum)
above = output > close
outputSARColor = above ? outputUpColor : outputdownColor
flip = above != above[1]
sz = sar_size == 'Small' ? size.small : sar_size == 'Normal' ? size.normal : size.tiny
plotshape(sar_marker == 'Plus (+)' ? output : na, 'SAR +', style = shape.cross, location = location.absolute, color = outputSARColor, size = sz)
plotshape(sar_marker == 'Cross (×)' ? output : na, 'SAR ×', style = shape.xcross, location = location.absolute, color = outputSARColor, size = sz)
plotshape(sar_marker == 'Dot' ? output : na, 'SAR dot', style = shape.circle, location = location.absolute, color = outputSARColor, size = sz)
plot(sar_marker == 'Line' ? output : na, 'ParabolicSAR', color = outputSARColor, linewidth = 1, style = plot.style_linebr)
plotshape(sar_flip and flip ? output : na, 'SAR flip', style = shape.diamond, location = location.absolute, color = outputSARColor, size = size.small)
`
  ),
  make(
    'supertrend',
    'NS SuperTrend',
    'Up to three SuperTrend lines, with optional labels when price crosses both.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS SuperTrend', shorttitle = 'NS SuperTrend', overlay = true, max_labels_count = 500)

group8 = 'SuperTrend - trend following confirmation'
toggle_supertrend2 = input.bool(true, 'Fast ATR', inline = 'atr2', group = group8)
atrPeriod2 = input.int(21, 'Length', inline = 'atr2', minval = 1, group = group8)
factor2 = input.float(1.0, 'Mult.', inline = 'atr2', minval = 0.01, step = 0.01, group = group8)
toggle_supertrend1 = input.bool(true, 'Slow ATR', inline = 'atr1', group = group8)
atrPeriod1 = input.int(14, 'Length', inline = 'atr1', minval = 1, group = group8)
factor1 = input.float(2.0, 'Mult.', minval = 0.01, step = 0.01, inline = 'atr1', group = group8)
toggle_supertrend3 = input.bool(true, 'Confirmation ATR', inline = 'atr3', group = group8)
atrPeriod3 = input.int(10, 'Length', inline = 'atr3', minval = 1, group = group8)
factor3 = input.float(3.0, 'Mult.', inline = 'atr3', minval = 0.01, step = 0.01, group = group8)
groupStyle = 'Style'
st_up_color = input.color(color.green, 'Uptrend', inline = 'stcol', group = groupStyle)
st_dn_color = input.color(color.red, 'Downtrend', inline = 'stcol', group = groupStyle)
ST1width = input.int(1, 'Widths: slow', minval = 1, maxval = 4, inline = 'stw', group = groupStyle)
ST2width = input.int(1, 'Fast', minval = 1, maxval = 4, inline = 'stw', group = groupStyle)
ST3width = input.int(1, 'Confirmation', minval = 1, maxval = 4, inline = 'stw', group = groupStyle)
groupLabels = 'Labels'
toggle_supertrend = input.bool(false, 'Labels', inline = 'stlab', group = groupLabels, tooltip = 'A label when the body middle crosses the slow SuperTrend while already on the same side of the fast one.')
st_lab_bull = input.color(color.green, 'Bull', inline = 'stlab', group = groupLabels)
st_lab_bear = input.color(color.fuchsia, 'Bear', inline = 'stlab', group = groupLabels)
st_lab_text = input.string('ST', 'Text', inline = 'stlab2', group = groupLabels)
st_lab_size = input.string('Tiny', 'Size', options = ['Tiny', 'Small', 'Normal'], inline = 'stlab2', group = groupLabels)
st_sz = st_lab_size == 'Small' ? size.small : st_lab_size == 'Normal' ? size.normal : size.tiny

// A SuperTrend is calculated only if its line is displayed or if the labels need it
st1_on = toggle_supertrend1 or toggle_supertrend
st2_on = toggle_supertrend2 or toggle_supertrend
st3_on = toggle_supertrend3

float supertrend1 = na
float direction1 = na
float supertrend2 = na
float direction2 = na
float supertrend3 = na
float direction3 = na
if st1_on
    [st1_val, st1_dir] = ta.supertrend(factor1, atrPeriod1)
    supertrend1 := st1_val
    direction1 := st1_dir
if st2_on
    [st2_val, st2_dir] = ta.supertrend(factor2, atrPeriod2)
    supertrend2 := st2_val
    direction2 := st2_dir
if st3_on
    [st3_val, st3_dir] = ta.supertrend(factor3, atrPeriod3)
    supertrend3 := st3_val
    direction3 := st3_dir

plot(toggle_supertrend1 ? supertrend1 : na, 'SuperTrend1', color = direction1 < 0 ? st_up_color : st_dn_color, style = plot.style_linebr, linewidth = ST1width)
plot(toggle_supertrend2 ? supertrend2 : na, 'SuperTrend2', color = direction2 < 0 ? st_up_color : st_dn_color, style = plot.style_linebr, linewidth = ST2width)
plot(toggle_supertrend3 ? supertrend3 : na, 'SuperTrend3', color = direction3 < 0 ? st_up_color : st_dn_color, style = plot.style_linebr, linewidth = ST3width)

// Supertrend labels (crosses written by hand: same as ta.crossunder / ta.crossover, no extra ta call)
bodyMiddle = (open + close) / 2
supertrend_up1 = supertrend1 < bodyMiddle and supertrend1[1] >= bodyMiddle[1]
supertrend_dn1 = supertrend1 > bodyMiddle and supertrend1[1] <= bodyMiddle[1]
if toggle_supertrend and supertrend_up1 and supertrend2 < bodyMiddle
    label.new(bar_index, low, st_lab_text, style = label.style_triangleup, color = st_lab_bull, size = st_sz, yloc = yloc.belowbar, textcolor = color.white)
if toggle_supertrend and supertrend_dn1 and supertrend2 > bodyMiddle
    label.new(bar_index, high, st_lab_text, style = label.style_triangledown, color = st_lab_bear, size = st_sz, yloc = yloc.abovebar, textcolor = color.white)
`
  ),
  make(
    'vwap',
    'NS VWAP',
    'Volume weighted average price (intraday), step line.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS VWAP', shorttitle = 'NS VWAP', overlay = true)

show_indicators = true
toggle_vwap = true
// Convert string to style for plots
f_getStyle(styleInput) =>
    switch styleInput
        'Circles' => plot.style_circles
        'Line' => plot.style_line
        'Cross' => plot.style_cross
        'Step line w/ breaks' => plot.style_steplinebr
        => plot.style_line
group16 = 'VWAP'
vwapsrc = input.source(close, title = 'Source', inline = 'vwap1', group = group16)
vwapstyle = input.string('Step line w/ breaks', 'Style', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline = 'vwap1', group = group16)
hide_vwap = input.bool(true, 'Hide on timeframes > daily', group = group16)
vwap_on = show_indicators and toggle_vwap and (timeframe.isintraday or not hide_vwap)
float vwapValue = vwap_on ? ta.vwap(vwapsrc) : na
plot(vwapValue, title = 'VWAP', color = color.yellow, style = f_getStyle(vwapstyle))
`
  ),
  make(
    'chandelier',
    'NS Chandelier-SAR Stop',
    'ATR-based trailing stop-loss anchored to trend changes (works like a Parabolic SAR using ATR).',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS Chandelier-SAR Stop', shorttitle = 'NS Chandelier-SAR', overlay = true)

show_chandelier_stoploss = true
// Convert string to style for plots
f_getStyle(styleInput) =>
    switch styleInput
        'Circles' => plot.style_circles
        'Line' => plot.style_line
        'Cross' => plot.style_cross
        'Step line w/ breaks' => plot.style_steplinebr
        => plot.style_line
group13 = 'Chandelier Stop-Loss'
atr_length = input.int(title = 'ATR Length', defval = 10, minval = 1, inline = 'chandelierSL', group = group13)
maxlookback = input.int(title = 'Lookback', defval = 20, minval = 1, inline = 'chandelierSL', group = group13, tooltip = "Lookback used to find previous high or previous low. Multiple is used to calculate [stoploss = prevhigh + multiple*ATR] or [stoploss = prevlow - multiple*ATR].")
nATR = input.float(title = 'Multiple', defval = 3, step = 0.1, inline = 'chandelierSL', group = group13)
chandelierstyle = input.string('Circles', 'Style', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline='chandelierstyle', group=group13)
chandelierwidth = input.int(1, 'Width', inline='chandelierstyle', group=group13)
chandelierlongcolor = input.color(color.new(color.aqua, 0), 'Long', inline='chandelierstyle', group=group13)
chandeliershortcolor = input.color(color.new(color.purple, 0), 'Short', inline='chandelierstyle', group=group13)

f_chandelier(_atrLen, _lookback, _mult) =>
    var int _trend = 1
    var int _anchor = 0
    var float _runHigh = high // highest high since the last trend change (anchor)
    var float _runLow = low   // lowest low since the last trend change (anchor)
    _atr = ta.atr(_atrLen)
    _prevTrend = nz(_trend[1], 1)

    // Window = min(bars since anchor, lookback). While the anchor is younger than the lookback, the running
    // extreme IS the since-anchor extreme; afterwards the fixed-length window applies. Same result as a
    // dynamic-length ta.highest/ta.lowest, but with constant lengths (cheaper).
    _hh = ta.highest(high, _lookback)
    _ll = ta.lowest(low, _lookback)
    _runHigh := math.max(_runHigh, high)
    _runLow := math.min(_runLow, low)
    _young = bar_index - _anchor + 1 <= _lookback
    _longStopProv = (_young ? _runHigh : _hh) - _atr * _mult
    _shortStopProv = (_young ? _runLow : _ll) + _atr * _mult

    // is there a trend change?
    _trend := _prevTrend == 1 and close < _longStopProv ? -1 :
              _prevTrend == -1 and close > _shortStopProv ? 1 :
              _prevTrend
    _changed = _trend != _prevTrend

    // Trend change: the new anchor is this bar, so the window is this bar only (removes a 1 bar delay)
    if _changed
        _anchor := bar_index
        _runHigh := high
        _runLow := low
    _longStop = _changed ? high - _atr * _mult : _longStopProv
    _shortStop = _changed ? low + _atr * _mult : _shortStopProv

    _stop = _trend == 1 ? _longStop : _shortStop
    [_stop, _trend]

// Only calculated when the stop-loss is ticked
float chand_stop = na
float chand_trend = na
if show_chandelier_stoploss
    [c_stop, c_trend] = f_chandelier(atr_length, maxlookback, nATR)
    chand_stop := c_stop
    chand_trend := c_trend
chandeliercolor = chand_trend == 1 ? chandelierlongcolor : chandeliershortcolor
plot(chand_stop, style = f_getStyle(chandelierstyle), color = chandeliercolor, linewidth = chandelierwidth)
`
  ),
  make(
    'sr',
    'NS Auto Support & Resistance',
    'Pivot-based support and resistance levels, extended to the right.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS Auto Support & Resistance', shorttitle = 'NS Auto S & R', overlay = true)

show_support_resistance = true
// Convert string to style for plots
f_getStyle(styleInput) =>
    switch styleInput
        'Circles' => plot.style_circles
        'Line' => plot.style_line
        'Cross' => plot.style_cross
        'Step line w/ breaks' => plot.style_steplinebr
        => plot.style_line
groupSR = "Auto Support & Resistance Levels"
pivotLength = input.int(14, "Pivot length", minval = 1, inline = 'srlen', group = groupSR)
invalidationBars = input.int(75, "Max length", minval = 5, inline = 'srlen', tooltip = "Soft threshold, start looking for a new pivot when support/resistance last this long, but keep displaying current value until new pivot is found.", group=groupSR)
resistanceColorInp = input.color(color.red, "Resistance", inline = 'S&Rstyle', group = groupSR)
supportColorInp = input.color(color.green, "Support", inline = 'S&Rstyle', group = groupSR)
supportResStyle = input.string('Circles', 'Style', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline = 'S&Rstyle', group = groupSR)
supportResWidth = input.int(1, "Width", inline= 'S&Rstyle', minval = 1, maxval = 8, group=groupSR)

var float resistance = na
var float support = na
var int barsAboveSupport = 0
var int barsBelowResistance = 0
var line resistanceLine = na
var line supportLine = na
color resistanceColor = na
color supportColor = na

// Nothing below runs (no pivots, no counters, no colors) when the toggle is off.
if show_support_resistance
    pivotHigh = ta.pivothigh(high, pivotLength, pivotLength)
    pivotLow = ta.pivotlow(low, pivotLength, pivotLength)

    // New level = high/low of the candle following the pivot; replaced by a higher/lower pivot or when too old
    if not na(pivotHigh) and (na(resistance) or pivotHigh > resistance or barsBelowResistance >= invalidationBars)
        resistance := high[pivotLength - 1]
        barsBelowResistance := 0
    if not na(pivotLow) and (na(support) or pivotLow < support or barsAboveSupport >= invalidationBars)
        support := low[pivotLength - 1]
        barsAboveSupport := 0

    // Age counters
    if not na(support)
        barsAboveSupport := close > support ? barsAboveSupport + 1 : 0
    if not na(resistance)
        barsBelowResistance := close < resistance ? barsBelowResistance + 1 : 0

    // Colors (aligned with the pivot bar, as the plots are shifted back by pivotLength)
    resistanceColor := close[pivotLength] < resistance ? resistanceColorInp : supportColorInp
    supportColor := close[pivotLength] > support ? supportColorInp : resistanceColorInp

// The levels stay na when the toggle is off, so no extra gating is needed on the plots
plot(resistance, "Resistance", color = resistanceColor, style = f_getStyle(supportResStyle), linewidth = supportResWidth, offset = -pivotLength)
plot(support, "Support", color = supportColor, style = f_getStyle(supportResStyle), linewidth = supportResWidth, offset = -pivotLength)

// Extend the last level to the right (last bar only)
if barstate.islast and show_support_resistance
    line.delete(resistanceLine)
    line.delete(supportLine)
    if not na(resistance)
        resistanceLine := line.new(bar_index - pivotLength + 1, resistance, bar_index, resistance, color = resistanceColor, style = line.style_solid, width = supportResWidth * 2)
    if not na(support)
        supportLine := line.new(bar_index - pivotLength + 1, support, bar_index, support, color = supportColor, style = line.style_solid, width = supportResWidth * 2)
`
  ),
  make(
    'frvp',
    'NS FRVP',
    'Fixed range volume profile of the last bars (buy / sell volume, point of control).',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite (split from Frankentrend Lite)

//@version=6
indicator(title = 'NS FRVP', shorttitle = 'NS FRVP', overlay = true, max_boxes_count = 500, max_lines_count = 50)

toggle_frvp = true
LINE_COLOR = color.new(color.gray, 25)
BORDER_COLOR = color.new(color.black, 80)
BUY_COLOR = color.new(color.green, 25)
SELL_COLOR = color.new(color.red, 25)
MAX_BARS = 365

group14 = 'FRVP'
numOfBars = input.int(200, 'Lookback bars', minval = 14, maxval = MAX_BARS, inline = 'f1', tooltip = 'Max is 365', group = group14)
distLastCandle = input.int(5, 'Distance from last candle', minval = 2, maxval = 20, inline = 'f1', group = group14)
numOfHistograms = input.int(60, 'Histogram bars', minval = 10, maxval = 200, inline = 'f2', group = group14)
widestHistogramWidth = input.int(30, 'PoC width (bars)', minval = 20, maxval = 100, inline = 'f2', group = group14)
topBottomLineColor = input.color(LINE_COLOR, 'Edges', inline="frvpcolor", group = group14)
buyBarColor = input.color(BUY_COLOR, 'Buy', inline="frvpcolor", group = group14)
sellBarColor = input.color(SELL_COLOR, 'Sell', inline="frvpcolor", group = group14)

var buyBars = array.new_box(numOfHistograms, na)
var sellBars = array.new_box(numOfHistograms, na)
var line topLine = na
var line bottomLine = na

if toggle_frvp and barstate.islast
    // Remove previous drawings
    for i = 0 to numOfHistograms - 1 by 1
        box.delete(array.get(buyBars, i))
        box.delete(array.get(sellBars, i))
    line.delete(topLine)
    line.delete(bottomLine)

    // Range of the profile
    numOfBarsCorrected = math.max(math.min(bar_index, numOfBars), 1)
    float rangeHigh = high
    float rangeLow = low
    for i = 1 to numOfBarsCorrected - 1 by 1
        rangeHigh := math.max(rangeHigh, high[i])
        rangeLow := math.min(rangeLow, low[i])
    histogramHeight = (rangeHigh - rangeLow) / numOfHistograms

    if histogramHeight > 0
        buyVolList = array.new_float(numOfHistograms, 0.0)
        sellVolList = array.new_float(numOfHistograms, 0.0)

        // Distribute each bar's volume over the histograms it overlaps (only those, not all of them)
        for i = 0 to numOfBarsCorrected - 1 by 1
            barHigh = high[i]
            barLow = low[i]
            barHeight = barHigh - barLow
            if barHeight > 0
                barVol = nz(volume[i])
                buyV = barVol * (close[i] - barLow) / barHeight
                sellV = barVol * (barHigh - close[i]) / barHeight
                jStart = math.max(0, math.floor((barLow - rangeLow) / histogramHeight))
                jEnd = math.min(numOfHistograms - 1, math.floor((barHigh - rangeLow) / histogramHeight))
                for j = jStart to jEnd by 1
                    hLow = rangeLow + histogramHeight * j
                    hHigh = rangeLow + histogramHeight * (j + 1)
                    overlap = math.min(hHigh, barHigh) - math.max(hLow, barLow)
                    if overlap > 0
                        share = overlap / barHeight
                        array.set(buyVolList, j, array.get(buyVolList, j) + buyV * share)
                        array.set(sellVolList, j, array.get(sellVolList, j) + sellV * share)

        // Find the histogram with the highest volume
        highestHistogramVolume = 0.0
        for i = 0 to numOfHistograms - 1 by 1
            highestHistogramVolume := math.max(highestHistogramVolume, array.get(buyVolList, i) + array.get(sellVolList, i))

        if highestHistogramVolume > 0
            timeUnit = time - time[1]
            // Draw top and bottom of the range considered
            topLine := line.new(time[numOfBarsCorrected], rangeHigh, time_close + distLastCandle * timeUnit, rangeHigh, xloc = xloc.bar_time, color = topBottomLineColor, width = 2)
            bottomLine := line.new(time[numOfBarsCorrected], rangeLow, time_close + distLastCandle * timeUnit, rangeLow, xloc = xloc.bar_time, color = topBottomLineColor, width = 2)

            // Draw histograms (the widest one is the Point of Control)
            for i = 0 to numOfHistograms - 1 by 1
                histogramBuyVolume = array.get(buyVolList, i)
                histogramSellVolume = array.get(sellVolList, i)
                histogramVolume = histogramBuyVolume + histogramSellVolume
                if histogramVolume > 0
                    histogramLow = rangeLow + histogramHeight * i
                    histogramHigh = rangeLow + histogramHeight * (i + 1)
                    histogramWidth = widestHistogramWidth * histogramVolume / highestHistogramVolume
                    histogramBuyWidth = math.floor(histogramWidth * histogramBuyVolume / histogramVolume)
                    histogramSellWidth = math.floor(histogramWidth * histogramSellVolume / histogramVolume)
                    array.set(buyBars, i, box.new(left = bar_index + distLastCandle, top = histogramHigh, right = bar_index + distLastCandle + histogramBuyWidth, bottom = histogramLow, bgcolor = buyBarColor, border_color = BORDER_COLOR))
                    array.set(sellBars, i, box.new(left = bar_index + distLastCandle + histogramBuyWidth, top = histogramHigh, right = bar_index + distLastCandle + histogramBuyWidth + histogramSellWidth, bottom = histogramLow, bgcolor = sellBarColor, border_color = BORDER_COLOR))
`
  ),
  make(
    'multi-frvp',
    'NS Multi-FRVP',
    'Volume profiles of the day, the week and the month: POC, value area, finished days, naked POCs and a value map.',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824 - part of the NS indicator suite

//@version=6
indicator(title = 'NS Multi-FRVP', shorttitle = 'NS Multi-FRVP', overlay = true, max_boxes_count = 500, max_lines_count = 100, max_labels_count = 100)

// Volume profiles of the day, the week and the month at once. Each period builds its profile bar by bar: the
// volume of a candle is spread over the price rows its range covers. Finished days stay drawn on their candles,
// the periods in progress are drawn on the right of the last candle, and the value map compares the price with
// each one. Point of control (POC) = the row with the most volume; value area = the rows around it that hold
// the chosen share of the volume.

gP = 'Profiles'
showD = input.bool(true, 'Day', inline = 'per', group = gP)
showW = input.bool(true, 'Week', inline = 'per', group = gP)
showM = input.bool(true, 'Month', inline = 'per', group = gP)
colD = input.color(#26a69a, 'Colours', inline = 'col', group = gP)
colW = input.color(#7e57c2, '', inline = 'col', group = gP)
colM = input.color(#ff9800, '', inline = 'col', group = gP)
rowsPerDay = input.int(30, 'Rows in a typical day', minval = 10, maxval = 100, group = gP, tooltip = 'Height of a row: the average range of a day divided by this number. A week uses rows twice as high, a month four times.')
vaPct = input.float(70.0, 'Value area %', minval = 10, maxval = 95, group = gP)

gW = 'Profiles in progress (right)'
showWall = input.bool(true, 'Show', group = gW)
wallWidth = input.int(30, 'Width (bars)', minval = 5, maxval = 200, inline = 'ww', group = gW)
wallGap = input.int(5, 'Gap (bars)', minval = 1, maxval = 50, inline = 'ww', group = gW)

gH = 'History'
showPast = input.bool(true, 'Finished day profiles', inline = 'past', group = gH)
pastDays = input.int(10, '', minval = 1, maxval = 10, inline = 'past', group = gH)
priorValue = input.bool(true, 'Prior day value zone', group = gH, tooltip = 'Value area and POC of the previous day, carried across the current day.')
monthShadow = input.bool(true, 'Month value shadow', group = gH, tooltip = 'Value area and POC of the month in progress, from its first candle.')
nakedMax = input.int(6, 'Naked day POCs', minval = 0, maxval = 20, group = gH, tooltip = 'POCs of finished days that price has not traded through since (most recent ones).')

gL = 'Developing lines'
devLines = input.string('POC', 'Lines', options = ['None', 'POC', 'POC + value area'], group = gL, tooltip = 'Level of each profile in progress, candle by candle.')

gT = 'Value map'
showTable = input.bool(true, 'Show', inline = 'tb', group = gT)
tablePos = input.string('Top right', 'Position', options = ['Top right', 'Bottom right', 'Top left', 'Bottom left'], inline = 'tb', group = gT)

// A day profile needs an intraday chart, a week profile a daily one at most
tfSec = timeframe.in_seconds()
useD = showD and tfSec < 86400
useW = showW and tfSec < 604800
useM = showM and not timeframe.ismonthly

type Prof
    float step
    int base = 0
    array<float> vols
    float total = 0.0
    int poc = 0
    int startBar = 0
    float hi = na
    float lo = na

newProf(float step, int startBar) =>
    Prof.new(step, 0, array.new_float(), 0.0, 0, startBar, na, na)

copyProf(Prof p) =>
    Prof.new(p.step, p.base, array.copy(p.vols), p.total, p.poc, p.startBar, p.hi, p.lo)

// Spreads the volume of a candle over the rows its range covers
addBar(Prof p, float h, float l, float v) =>
    if not na(v) and v > 0 and not na(h) and not na(l) and p.step > 0
        kLo = int(math.floor(l / p.step))
        kHi = int(math.floor(h / p.step))
        if array.size(p.vols) == 0
            p.base := kLo
        if kLo < p.base
            for i = 1 to p.base - kLo
                array.unshift(p.vols, 0.0)
            p.poc := p.poc + p.base - kLo
            p.base := kLo
        while p.base + array.size(p.vols) <= kHi
            array.push(p.vols, 0.0)
        span = h - l
        for k = kLo to kHi
            share = span > 0 ? (math.min(h, (k + 1) * p.step) - math.max(l, k * p.step)) / span : 1.0
            if share > 0
                i = k - p.base
                nv = array.get(p.vols, i) + v * share
                array.set(p.vols, i, nv)
                if nv > array.get(p.vols, p.poc)
                    p.poc := i
        p.total := p.total + v
        p.hi := na(p.hi) ? h : math.max(p.hi, h)
        p.lo := na(p.lo) ? l : math.min(p.lo, l)
    p

// Rows of the value area: from the POC, add the busier neighbour until the share is reached
valueArea(array<float> vols, int poc, float total, float pct) =>
    n = array.size(vols)
    int lo = poc
    int hi = poc
    if n > 0
        acc = array.get(vols, poc)
        target = total * pct / 100
        while acc < target and (lo > 0 or hi < n - 1)
            up = hi < n - 1 ? array.get(vols, hi + 1) : -1.0
            dn = lo > 0 ? array.get(vols, lo - 1) : -1.0
            if up >= dn
                hi += 1
                acc += up
            else
                lo -= 1
                acc += dn
    [lo, hi]

// Boxes of a profile, from x0 to the right, the busiest row maxW bars wide (rows grouped above maxRows)
drawProf(Prof p, float x0, float maxW, color c, int maxRows, float pct) =>
    array<box> out = array.new_box()
    n = array.size(p.vols)
    if n > 0 and p.total > 0
        [vaLo, vaHi] = valueArea(p.vols, p.poc, p.total, pct)
        agg = math.max(1, int(math.ceil(n / maxRows)))
        float top = 0.0
        for i = 0 to n - 1 by agg
            s = 0.0
            for j = i to math.min(n - 1, i + agg - 1)
                s += array.get(p.vols, j)
            top := math.max(top, s)
        gap = p.step * agg * 0.12
        for i = 0 to n - 1 by agg
            last = math.min(n - 1, i + agg - 1)
            s = 0.0
            for j = i to last
                s += array.get(p.vols, j)
            if s > 0 and top > 0
                isPoc = p.poc >= i and p.poc <= last
                inVa = last >= vaLo and i <= vaHi
                col = color.new(c, isPoc ? 0 : inVa ? 45 : 78)
                array.push(out, box.new(x0, (p.base + last + 1) * p.step - gap, x0 + maxW * s / top, (p.base + i) * p.step, border_color = na, border_width = 0, bgcolor = col))
    out

rowMid(Prof p, int i) =>
    (p.base + i + 0.5) * p.step

// Average range of a day: sets the height of the rows
var float dayRange = na
var float dHi = na
var float dLo = na
barsPerDay = math.max(1.0, 86400.0 / math.max(1, tfSec))
newD = bar_index == 0 or dayofmonth != dayofmonth[1]
newW = bar_index == 0 or weekofyear != weekofyear[1]
newM = bar_index == 0 or month != month[1]
dayKnown = not na(dayRange)
rangeNow = na(dHi) ? high - low : dHi - dLo
rangeEst = dayKnown ? dayRange : math.max(rangeNow, (high - low) * math.sqrt(barsPerDay))
stepD = math.max(rangeEst, close * 0.0005) / rowsPerDay

// The state holds every candle before the last one: the last candle (which may still be moving) only works on
// copies, so a live update never counts its volume twice
isLast = barstate.islast
var Prof profD = newProf(na, 0)
var Prof profW = newProf(na, 0)
var Prof profM = newProf(na, 0)
var float pdVal = na
var float pdVah = na
var float pdPoc = na
var array<float> nkPrice = array.new_float()
var array<int> nkBar = array.new_int()
var array<box> pastBoxes = array.new_box()
var array<int> pastSizes = array.new_int()

// A finished day: its value area and POC, its profile on its candles
float finVal = na
float finVah = na
float finPoc = na
if newD and profD.total > 0
    [lo, hi] = valueArea(profD.vols, profD.poc, profD.total, vaPct)
    finVal := (profD.base + lo) * profD.step
    finVah := (profD.base + hi + 1) * profD.step
    finPoc := rowMid(profD, profD.poc)

if not isLast
    if newD
        if not na(dHi)
            dayRange := na(dayRange) ? dHi - dLo : dayRange * 0.8 + (dHi - dLo) * 0.2
        dHi := high
        dLo := low
    else
        dHi := math.max(dHi, high)
        dLo := math.min(dLo, low)
    if newD and profD.total > 0
        pdVal := finVal
        pdVah := finVah
        pdPoc := finPoc
        array.push(nkPrice, finPoc)
        array.push(nkBar, profD.startBar)
        if array.size(nkPrice) > 50
            array.shift(nkPrice)
            array.shift(nkBar)
        if useD and showPast
            bx = drawProf(profD, profD.startBar, math.max(1, bar_index - profD.startBar) * 0.9, colD, 40, vaPct)
            for b in bx
                array.push(pastBoxes, b)
            array.push(pastSizes, array.size(bx))
            while array.size(pastSizes) > pastDays
                k = array.shift(pastSizes)
                if k > 0
                    for j = 1 to k
                        box.delete(array.shift(pastBoxes))
    // Naked POCs that this candle trades through
    if array.size(nkPrice) > 0
        for i = array.size(nkPrice) - 1 to 0
            pr = array.get(nkPrice, i)
            if low <= pr and high >= pr
                array.remove(nkPrice, i)
                array.remove(nkBar, i)
    if newD
        profD := newProf(stepD, bar_index)
    if newW
        profW := newProf(stepD * 2, bar_index)
    if newM
        profM := newProf(stepD * 4, bar_index)
    addBar(profD, high, low, volume)
    addBar(profW, high, low, volume)
    addBar(profM, high, low, volume)

// The profiles including this candle (on the last one: copies)
curD = isLast ? (newD ? newProf(stepD, bar_index) : copyProf(profD)) : profD
curW = isLast ? (newW ? newProf(stepD * 2, bar_index) : copyProf(profW)) : profW
curM = isLast ? (newM ? newProf(stepD * 4, bar_index) : copyProf(profM)) : profM
if isLast
    addBar(curD, high, low, volume)
    addBar(curW, high, low, volume)
    addBar(curM, high, low, volume)

// Developing lines
showPoc = devLines != 'None'
showVa = devLines == 'POC + value area'
float pocD = na
float pocW = na
float pocM = na
float vahD = na
float valD = na
float vahW = na
float valW = na
float vahM = na
float valM = na
if showPoc
    if useD and curD.total > 0 and not newD
        pocD := rowMid(curD, curD.poc)
    if useW and curW.total > 0 and not newW
        pocW := rowMid(curW, curW.poc)
    if useM and curM.total > 0 and not newM
        pocM := rowMid(curM, curM.poc)
if showVa
    if useD and curD.total > 0 and not newD
        [lo, hi] = valueArea(curD.vols, curD.poc, curD.total, vaPct)
        valD := (curD.base + lo) * curD.step
        vahD := (curD.base + hi + 1) * curD.step
    if useW and curW.total > 0 and not newW
        [lo, hi] = valueArea(curW.vols, curW.poc, curW.total, vaPct)
        valW := (curW.base + lo) * curW.step
        vahW := (curW.base + hi + 1) * curW.step
    if useM and curM.total > 0 and not newM
        [lo, hi] = valueArea(curM.vols, curM.poc, curM.total, vaPct)
        valM := (curM.base + lo) * curM.step
        vahM := (curM.base + hi + 1) * curM.step
plot(pocD, 'Day POC', color = colD, linewidth = 1, style = plot.style_steplinebr)
plot(pocW, 'Week POC', color = colW, linewidth = 1, style = plot.style_steplinebr)
plot(pocM, 'Month POC', color = colM, linewidth = 2, style = plot.style_steplinebr)
plot(vahD, 'Day VAH', color = color.new(colD, 50), style = plot.style_steplinebr)
plot(valD, 'Day VAL', color = color.new(colD, 50), style = plot.style_steplinebr)
plot(vahW, 'Week VAH', color = color.new(colW, 50), style = plot.style_steplinebr)
plot(valW, 'Week VAL', color = color.new(colW, 50), style = plot.style_steplinebr)
plot(vahM, 'Month VAH', color = color.new(colM, 50), style = plot.style_steplinebr)
plot(valM, 'Month VAL', color = color.new(colM, 50), style = plot.style_steplinebr)

// Drawings of the last candle: redrawn at each update
var array<box> wallBoxes = array.new_box()
var array<line> wallLines = array.new_line()
var array<label> wallLabels = array.new_label()
var table tb = table.new(tablePos == 'Top right' ? position.top_right : tablePos == 'Bottom right' ? position.bottom_right : tablePos == 'Top left' ? position.top_left : position.bottom_left, 4, 6, bgcolor = color.new(#131722, 8), frame_color = color.new(#787b86, 50), frame_width = 1, border_width = 0)

if isLast
    for b in wallBoxes
        box.delete(b)
    for l in wallLines
        line.delete(l)
    for l in wallLabels
        label.delete(l)
    array.clear(wallBoxes)
    array.clear(wallLines)
    array.clear(wallLabels)
    zoneEnd = bar_index + wallGap - 1
    clear = color.new(color.black, 100)

    // Previous day (also when this candle opens a new day)
    yVal = newD and not na(finVal) ? finVal : pdVal
    yVah = newD and not na(finVah) ? finVah : pdVah
    yPoc = newD and not na(finPoc) ? finPoc : pdPoc
    if useD and newD and showPast and profD.total > 0
        for b in drawProf(profD, profD.startBar, math.max(1, bar_index - profD.startBar) * 0.9, colD, 40, vaPct)
            array.push(wallBoxes, b)

    if useD and priorValue and not na(yVah)
        array.push(wallBoxes, box.new(curD.startBar, yVah, zoneEnd, yVal, border_color = color.new(colD, 55), border_width = 1, border_style = line.style_dashed, bgcolor = color.new(colD, 92)))
        array.push(wallLines, line.new(curD.startBar, yPoc, zoneEnd, yPoc, color = color.new(colD, 30), style = line.style_dotted, width = 1))
        array.push(wallLabels, label.new(zoneEnd, yPoc, 'pd POC', color = clear, textcolor = colD, style = label.style_label_left, size = size.tiny))

    if useM and monthShadow and curM.total > 0
        [lo, hi] = valueArea(curM.vols, curM.poc, curM.total, vaPct)
        mPoc = rowMid(curM, curM.poc)
        array.push(wallBoxes, box.new(curM.startBar, (curM.base + hi + 1) * curM.step, zoneEnd, (curM.base + lo) * curM.step, border_color = na, border_width = 0, bgcolor = color.new(colM, 92)))
        array.push(wallLines, line.new(curM.startBar, mPoc, zoneEnd, mPoc, color = color.new(colM, 40), width = 2))

    // Naked POCs, with the day that just ended, without the ones this candle trades through
    nkP = array.copy(nkPrice)
    nkB = array.copy(nkBar)
    if newD and not na(finPoc)
        array.push(nkP, finPoc)
        array.push(nkB, profD.startBar)
    nAbove = 0
    nBelow = 0
    float nearest = na
    drawn = 0
    if array.size(nkP) > 0
        for i = array.size(nkP) - 1 to 0
            pr = array.get(nkP, i)
            if not (low <= pr and high >= pr)
                if pr > close
                    nAbove += 1
                else
                    nBelow += 1
                if na(nearest) or math.abs(pr - close) < math.abs(nearest - close)
                    nearest := pr
                // Yesterday's POC already has its line in the prior day zone
                if useD and drawn < nakedMax and not (priorValue and pr == yPoc)
                    drawn += 1
                    array.push(wallLines, line.new(array.get(nkB, i), pr, zoneEnd, pr, color = color.new(colD, 25), style = line.style_dashed, width = 1))
                    array.push(wallLabels, label.new(zoneEnd, pr, 'nPOC', color = clear, textcolor = colD, style = label.style_label_left, size = size.tiny))

    // Profiles in progress on the right: day, week, month
    if showWall
        x = bar_index + wallGap
        for p = 0 to 2
            use = p == 0 ? useD : p == 1 ? useW : useM
            pr = p == 0 ? curD : p == 1 ? curW : curM
            c = p == 0 ? colD : p == 1 ? colW : colM
            if use and pr.total > 0
                array.push(wallBoxes, box.new(x, pr.hi, x + wallWidth, pr.lo, border_color = color.new(c, 75), border_width = 1, bgcolor = color.new(c, 94)))
                for b in drawProf(pr, x, wallWidth, c, 60, vaPct)
                    array.push(wallBoxes, b)
                array.push(wallLabels, label.new(x + wallWidth / 2, pr.hi, p == 0 ? 'DAY' : p == 1 ? 'WEEK' : 'MONTH', color = clear, textcolor = c, style = label.style_label_down, size = size.small))
                x += wallWidth + wallGap

    // Value map: price against each profile
    if showTable
        txt = color.new(#d1d4dc, 0)
        muted = color.new(#787b86, 0)
        table.clear(tb, 0, 0, 3, 5)
        table.cell(tb, 0, 0, 'VALUE MAP', text_color = txt, text_size = size.small, text_halign = text.align_left)
        table.cell(tb, 0, 1, 'PROFILE', text_color = muted, text_size = size.tiny, text_halign = text.align_left)
        table.cell(tb, 1, 1, 'POC', text_color = muted, text_size = size.tiny)
        table.cell(tb, 2, 1, 'VALUE AREA', text_color = muted, text_size = size.tiny)
        table.cell(tb, 3, 1, 'PRICE', text_color = muted, text_size = size.tiny, text_halign = text.align_left)
        row = 2
        for p = 0 to 2
            use = p == 0 ? useD : p == 1 ? useW : useM
            pr = p == 0 ? curD : p == 1 ? curW : curM
            c = p == 0 ? colD : p == 1 ? colW : colM
            if use and pr.total > 0
                [lo, hi] = valueArea(pr.vols, pr.poc, pr.total, vaPct)
                val = (pr.base + lo) * pr.step
                vah = (pr.base + hi + 1) * pr.step
                state = close > vah ? '▲ above value' : close < val ? '▼ below value' : '● in value'
                stateCol = close > vah ? color.new(#26a69a, 0) : close < val ? color.new(#ef5350, 0) : txt
                table.cell(tb, 0, row, p == 0 ? 'Day' : p == 1 ? 'Week' : 'Month', text_color = c, text_size = size.small, text_halign = text.align_left)
                table.cell(tb, 1, row, str.tostring(rowMid(pr, pr.poc), format.mintick), text_color = txt, text_size = size.small)
                table.cell(tb, 2, row, str.tostring(val, format.mintick) + ' – ' + str.tostring(vah, format.mintick), text_color = muted, text_size = size.small)
                table.cell(tb, 3, row, state, text_color = stateCol, text_size = size.small, text_halign = text.align_left)
                row += 1
        if useD
            table.cell(tb, 0, row, 'Naked POCs', text_color = txt, text_size = size.small, text_halign = text.align_left)
            table.cell(tb, 1, row, str.tostring(nAbove) + ' above', text_color = muted, text_size = size.small)
            table.cell(tb, 2, row, str.tostring(nBelow) + ' below', text_color = muted, text_size = size.small)
            table.cell(tb, 3, row, na(nearest) ? '—' : 'nearest ' + str.tostring(nearest, format.mintick), text_color = muted, text_size = size.small, text_halign = text.align_left)
`
  ),
  make(
    'franken',
    'NS Frankentrend Lite',
    'All the overlays of the suite in one script: MA cloud, Hull, gaps, bands, TD Sequential, SAR, SuperTrend, VWAP, S/R, FRVP...',
    `// This source code is subject to the terms of the Mozilla Public License 2.0 at https://mozilla.org/MPL/2.0/
// © NightShadow1824

//@version=6
indicator('NS Frankentrend Lite', shorttitle = 'NS Frankentrend Lite', overlay = true, max_labels_count = 300, max_boxes_count = 500, max_bars_back = 400)

// =====================================================================================
// LITE VERSION - round 1
// KEPT    : MA cloud (EMA / SMA or Saty ribbon), Hull Suite, additional MAs (+ BMSB), Bollinger, Keltner,
//           TTM dots, ADX dots, ADX breakout gaps (x2, logic untouched), Volatility background,
//           TD Sequential, Parabolic SAR, SuperTrend (x3), VWAP, Auto Support/Resistance, FRVP,
//           Chandelier-SAR hybrid
// REMOVED : reversal labels (RSI/Stoch/WTO/MFI/CCI), trend dashboard, daily metrics table,
//           +/-ATR labels
// NOTE    : optional features are only calculated when their checkbox is ticked.
//           TradingView may warn "should be called on each calculation" on those lines:
//           harmless here, the conditions are inputs (constant for the whole run).
// =====================================================================================

// Main toggles
groupd = 'Main toggles'
show_macloud = input.bool(title = 'Moving Averages Cloud', defval = true, inline = 'macloud', group = groupd, tooltip = 'Collection of moving averages with shaded area in between. Saty ribbon: 8/21/34 EMAs with conviction lines at 13 and 48. EMA / SMA: 20/40 EMA, 50/100 SMA. Only the selected set is calculated.')
macloud_type = input.string(title = 'Type', defval = 'EMA / SMA', options = ['EMA / SMA', 'Saty ribbon'], inline = 'macloud', group = groupd, tooltip = 'EMA / SMA: 20 and 40 EMA, 50 and 100 SMA. Saty ribbon: 8, 21, 34 and 48 EMA.')
show_volatilitygaps = input.bool(title = 'ADX Breakout Gaps', defval = true, group = groupd, inline = "voltools", tooltip = 'Shows areas that the price is likely to revisit. I use these to confirm support/resistance levels and identify price targets. Background: gray = low volatility, red/green = potential reversal incoming.')
absent_adxbg_toggle = input.bool(defval = true, title = "Absent background", group=groupd, inline = "voltools")
volbgtoggle = input.bool(defval = true, title = "Vol OB/OS Bg", group=groupd, inline = "voltools2")
bottom_sensitivity = input.string("Normal", title="Sensitivity Lows", options=["Way More", "More", "Normal", "Less", "Way Less"], inline="voltools2", group=groupd)
top_sensitivity = input.string("Normal", title="Tops", options=["Way More", "More", "Normal", "Less", "Way Less"], inline="voltools2", tooltip="Volatility background shows overextended ATR% vs price deviation % from moving averages. Auto-mode quick settings. Manual settings in dedicated section.", group=groupd)
show_hullsuite = input.bool(title = 'Hull Suite Moving Averages', defval = true, group = groupd, tooltip = 'A moving average that aims to be less lagging, while using same data points with a different calculation. Kind of an EMA on steroids, but more nerdy.')
show_chandelier_stoploss = input.bool(title = 'Chandelier-SAR hybrid Stop-losses', defval = true, group = groupd, tooltip = 'Default: dots 3ATR away from last peak. When price crosses the dot, the position should be closed. Acts like the PSAR, but using ATR. Anchored to trend changes, so it tries to detect the trend to serve the better between long or short stoploss. Runs on the chart timeframe.')
show_support_resistance = input.bool(title = 'Auto Historical Support/Resistance', defval = true, group=groupd, tooltip = 'Default delay to detect new pivot is 14 bars. Change values in the appropriate section for faster detection.')
show_indicators = input.bool(title = 'Other Indicators Override', defval = true, group = groupd)

groupc = 'Other Indicators'
plot_MAs = input.bool(true, 'Additional MAs', inline = 'MA', group = groupc, tooltip = 'Crosses on MA1 and MA2')
toggle_gcdc = input.bool(title = 'Golden/Death cross labels', defval = true, inline = 'MA', group = groupc)
toggle_bmsb = input.bool(title = 'Bull Market Support Band (BMSB - MA4 and MA5)', defval = false, group = groupc, tooltip = 'Multi-timeframe additional moving averages with optional fill. The request.security calls only run when this is ticked.')
toggle_ttmsqz = input.bool(title = 'TTM Squeeze dots', defval = true, inline = 'dots', group = groupc, tooltip = 'Dots at bottom of the chart appear if Bollinger bands are inside of Keltner channels. They predict future volatility. Yellow = starting to squeeze, orange = definitely squeezing, red = this should explode (not directional).')
toggle_adx_dots = input.bool(title = 'ADX dots', defval = true, inline = 'dots', group = groupc, tooltip = 'Dots at top of the chart indicating trend. The intensity of the color represents the strength of trend, while the color is taken from the DMI showing positive or negative momentum.')
show_supertrends = input.bool(false, 'Supertrend Lines', group = groupc, inline = 'Supertrend')
toggle_supertrend = input.bool(defval = false, title = 'Labels', group = groupc, inline = 'Supertrend', tooltip = 'Supertrend defaults: 14/2 and 21/1. Shows trend. Labels for Price over/under both SuperTrend (middleprice +/- nATR) lines.')
show_boll = input.bool(title = 'Bollinger Bands', defval = false, group = groupc, inline = 'BB', tooltip = 'BB and KC used for TTM Squeeze calculation')
toggle_fill_BB = input.bool(false, 'Fill', group = groupc, inline = 'BB')
show_kc = input.bool(title = 'Keltner Channels', defval = false, group = groupc, inline = 'BB')
toggle_TDseq = input.bool(title = 'TD Sequential', defval = true, inline = 'misc1', group = groupc, tooltip = 'TD Sequential count to identify trend exhaustion.')
toggle_sar_marks = input.bool(title = 'SAR markings', defval = false, inline = 'misc1', group = groupc, tooltip = 'Parabolic SAR helps to identify reversals.')
toggle_frvp = input.bool(title = 'Fixed Range Volume Profile (FRVP)', defval = false, inline = 'misc2', group = groupc)
toggle_vwap = input.bool(title = 'VWAP', defval = false, inline = 'misc2', group = groupc, tooltip = 'Volume weighted average price. For intraday only.')

// Toggles moving average clouds (EMA / SMA only)
groupf = 'Moving Averages Cloud Settings'
show_fast_ma_highlight = input.bool(true, 'Highlight fast MA', inline = 'mahighlight', group = groupf)
show_pivot_ma_highlight = input.bool(false, 'Pivot', inline = 'mahighlight', group = groupf)
show_slow_ma_highlight = input.bool(false, 'Slow', inline = 'mahighlight', group = groupf)
show_slow_conviction_ma = input.bool(true, 'Slowest', inline = 'mahighlight', group = groupf)
show_fast_conviction_ma = input.bool(false, 'Fast conviction MA (Saty)', inline = 'conviction', group = groupf)
show_conviction_arrows = input.bool(true, 'Flags', inline = 'conviction', group = groupf, tooltip = 'Only relevant with Saty ribbon (EMA 13 / EMA 48 crossovers), not in EMA / SMA mode.')

//Shared functions
// Calculate ADX
f_dmiadx(source, length) =>
    up = ta.change(high)
    down = -ta.change(low)
    plusDM = na(up) ? na : up > down and up > 0 ? up : 0
    minusDM = na(down) ? na : down > up and down > 0 ? down : 0
    tr = ta.tr(true)
    smPlusDM = ta.rma(plusDM, length)
    smMinusDM = ta.rma(minusDM, length)
    smTR = ta.rma(tr, length)
    plusDI = fixnan(100 * (smPlusDM / smTR))
    minusDI = fixnan(100 * (smMinusDM / smTR))
    dx = 100 * math.abs(plusDI - minusDI) / (plusDI + minusDI)
    adx = ta.rma(dx, length)
    [adx, plusDI, minusDI]

// Convert string to style for plots
f_getStyle(styleInput) =>
    switch styleInput
        'Circles' => plot.style_circles
        'Line' => plot.style_line
        'Cross' => plot.style_cross
        'Step line w/ breaks' => plot.style_steplinebr
        => plot.style_line

f_ma(type, source, length) =>
    thma_length = int(length / 2)
    switch type
        "RMA" => ta.rma(source, length)
        "WMA" => ta.wma(source, length)
        "EMA" => ta.ema(source, length)
        "HMA" => ta.wma(2 * ta.wma(source, int(length / 2)) - ta.wma(source, length), int(math.round(math.sqrt(length))))
        "EHMA" => ta.ema(2 * ta.ema(source, int(length / 2)) - ta.ema(source, length), int(math.round(math.sqrt(length))))
        "THMA" => ta.wma(ta.wma(source, int(thma_length / 3)) * 3 - ta.wma(source, int(thma_length / 2)) - ta.wma(source, thma_length), thma_length)
        'VWMA' => ta.vwma(source, length)
        "DEMA" => 2 * ta.ema(source, length) - ta.ema(ta.ema(source, length), length)
        "TEMA" => 3 * ta.ema(source, length) - 3 * ta.ema(ta.ema(source, length), length) + ta.ema(ta.ema(ta.ema(source, length), length), length)
        => ta.sma(source, length)

//////////////////// MA CLOUD (EMA / SMA / Saty ribbon) ////////////////////
isSaty = macloud_type == 'Saty ribbon'

// SMA 50 / 100: calculated once, shared by the EMA / SMA cloud and the volatility-gap colors
// (so the gaps behave identically whatever the cloud type).
sma50 = ta.sma(close, 50)
sma100 = ta.sma(close, 100)

// Only the selected set is calculated, and only when the cloud is shown.
float ma_fast = na
float ma_pivot = na
float ma_slow = na
float ma_slowest = na
float ma_conv = na // Saty only: fast conviction EMA 13 (the slowest line is the EMA 48)
if show_macloud
    if isSaty
        ma_fast := ta.ema(close, 8)
        ma_pivot := ta.ema(close, 21)
        ma_slow := ta.ema(close, 34)
        ma_slowest := ta.ema(close, 48)
        ma_conv := ta.ema(close, 13)
    else
        ma_fast := ta.ema(close, 20)
        ma_pivot := ta.ema(close, 40)
        ma_slow := sma50
        ma_slowest := sma100

// Colors
col_bull = color.new(#49cbbe, 0)
col_bear = color.new(#be6092, 0)
fast_up = ma_fast >= ma_pivot
slow_up = ma_pivot >= ma_slow
slowest_up = ma_slow >= ma_slowest

fast_cloud_color = isSaty ? (fast_up ? color.new(color.green, 60) : color.new(color.red, 60)) : (fast_up ? color.new(col_bull, 80) : color.new(color.maroon, 75))
slow_cloud_color = isSaty ? (slow_up ? color.new(color.aqua, 60) : color.new(color.orange, 60)) : (slow_up ? color.new(col_bull, 70) : color.new(color.maroon, 55))
slowest_cloud_color = isSaty ? color.new(color.maroon, 100) : (slowest_up ? color.new(col_bull, 60) : color.new(#820837, 35))
fast_line_color = isSaty ? color.white : (fast_up ? col_bull : col_bear)
slowest_line_color = isSaty ? color.new(color.purple, 60) : (slowest_up ? color.new(col_bull, 40) : color.new(color.purple, 60))

// Plots (the MA series are na when the cloud is hidden)
fast_ma_plot = plot(ma_fast, color = show_fast_ma_highlight ? fast_line_color : na, title = 'Fast MA')
pivot_ma_plot = plot(ma_pivot, color = show_pivot_ma_highlight ? color.white : na, title = 'Pivot MA')
slow_ma_plot = plot(ma_slow, color = show_slow_ma_highlight ? color.white : na, title = 'Slow MA')
plot(ma_conv, color = show_fast_conviction_ma ? color.new(color.silver, 60) : na, title = 'Fast Conviction EMA (Saty)')
slowest_ma_plot = plot(ma_slowest, color = show_slow_conviction_ma ? slowest_line_color : na, title = 'Slowest MA')

fill(fast_ma_plot, pivot_ma_plot, color = fast_cloud_color, title = 'Fast Cloud')
fill(pivot_ma_plot, slow_ma_plot, color = slow_cloud_color, title = 'Medium Cloud')
fill(slow_ma_plot, slowest_ma_plot, color = slowest_cloud_color, title = 'Slowest Cloud')

// Saty conviction flags: EMA 13 / EMA 48 crossovers (a label is only created on a cross)
conv_bull = ma_conv >= ma_slowest
conv_bear = ma_conv < ma_slowest
if show_macloud and isSaty and show_conviction_arrows
    if conv_bull and not conv_bull[1]
        label.new(bar_index, low, style = label.style_label_up, text = '', color = color.new(color.aqua, 0), size = size.small, textcolor = color.white)
    if conv_bear and not conv_bear[1]
        label.new(bar_index, high, style = label.style_label_down, text = '', color = color.new(color.yellow, 0), size = size.small, textcolor = color.white)

//////////////////// Hull Suite ////////////////////
group_1 = 'Hull Suite Moving Averages'
hullsrc = input.source(close, title = 'Source', inline="hull1", group = group_1)
modeSwitch = input.string('HMA', title = 'Variation', inline="hull1", options = ['HMA', 'THMA', 'EHMA'], group = group_1)
hulllength = input.int(55, title = 'Length',  inline="hull2", tooltip = '180-200 for floating S/R , 55 for swing entry.', group = group_1)
lengthMult = input.float(1.0, title = 'Multiplier',  inline="hull2", tooltip = 'Used to view higher timeframes with straight band.', group = group_1)
useHtf = input.bool(false, title = 'Other timeframe ', inline = 'hullTF', tooltip = '(good for scalping). The request.security only runs if this is ticked.', group = group_1)
htf = input.timeframe('240', title = ': ', inline = 'hullTF', group = group_1)
hullupcolor = input.color(color.new(#00ff00, 60), "Up", inline = 'hullvisuals', group = group_1)
hulldowncolor = input.color(color.new(#ff0000, 50), "Down", inline = 'hullvisuals', group = group_1)
visualSwitch = input.bool(true, title = 'Band', inline = 'hullvisuals', group = group_1)
thicknesSwitch = input.int(1, title = 'Width', inline = 'hullvisuals', group = group_1)

// Only calculated when shown (the chart-timeframe MA is no longer computed when "Other timeframe" is used)
float HULL = na
if show_hullsuite
    if useHtf
        HULL := request.security(syminfo.tickerid, htf, f_ma(modeSwitch, hullsrc, int(hulllength * lengthMult)))
    else
        HULL := f_ma(modeSwitch, hullsrc, int(hulllength * lengthMult))
hullColor = HULL > HULL[2] ? hullupcolor : hulldowncolor
Fi1 = plot(HULL, title = 'MHULL', color = color.new(hullColor, 50), linewidth = math.max(1, thicknesSwitch))
Fi2 = plot(visualSwitch ? HULL[2] : na, title = 'SHULL', color = color.new(hullColor, 50), linewidth = math.max(1, thicknesSwitch))
fill(Fi1, Fi2, title = 'Band Filler', color = hullColor)

//////////////////// Volatility background ////////////////////
group17 = 'Volatility background (MACD as % vs ATR%)'
ma_type = input.string("EMA", title="MA", options=["EMA", "SMA", "WMA", "RMA", "HMA", "EHMA", "THMA", "DEMA", "TEMA"], tooltip="Traditional is EMA. HMA is really responsive. Applies to both short and long MAs.", inline = 'MAlen', group=group17)
length1 = input.int(12, title = 'Short', inline = 'MAlen', group=group17)
length2 = input.int(26, title = 'Long', inline = 'MAlen', group=group17)
smoothing = input.int(3, title = 'Deviation Smoothing', inline="smoothing", group=group17)
smoothing_type = input.string("EMA", title="Type", options=["EMA", "SMA", "WMA", "RMA", "HMA", "EHMA", "THMA", "DEMA", "TEMA"], inline="smoothing", tooltip="Traditional is EMA.", group=group17)
atr_length_volbg = input.int(14, "ATR length", group=group17)
// --- VOLATILITY MANUAL MODE ---
manual_threshold_mode = input.bool(false, "Manual settings", tooltip="Tick the box to unlock the manual thresholds", inline = 'manual', group=group17)
top_thresh_manual = input.float(2.0, title = 'Top ATR% mult', step = 0.1, inline = 'manual', tooltip = 'Useless on AUTO mode. Highlights overbought zone by comparing price deviation with ATR percentile. Auto defaults: M = 6, W = 3, D = 2, others = 1.6 ; Sensitivity applies a multiplier to these default values in auto mode only.', group=group17)
bottom_thresh_manual = input.float(2.0, title = 'Bottom', step = 0.1, inline = 'manual', tooltip = 'Useless on AUTO mode. Highlights oversold zone zone by comparing price deviation with ATR percentile. Auto defaults: M = 0.3, W = 0.5, D = 1, others = 1.6 ; Sensitivity applies a multiplier to these default values in auto mode only.', group=group17)
bottom_sensitivity_mult = bottom_sensitivity == "Way Less" ? 1.8 : bottom_sensitivity == "Less" ? 1.3 : bottom_sensitivity == "More" ? 0.7 : bottom_sensitivity == "Way More" ? 0.4 : 1.0
top_sensitivity_mult = top_sensitivity == "Way Less" ? 1.8 : top_sensitivity == "Less" ? 1.3 : top_sensitivity == "More" ? 0.7 : top_sensitivity == "Way More" ? 0.4 : 1.0
top_thresh = manual_threshold_mode ? top_thresh_manual : timeframe.ismonthly ? 6.0*top_sensitivity_mult : timeframe.isweekly ? 3.0*top_sensitivity_mult : timeframe.isdaily ? 2*top_sensitivity_mult : 1.6*top_sensitivity_mult // 1.6 if intraday or other non-standard timeframe
bottom_thresh = manual_threshold_mode ? bottom_thresh_manual : timeframe.ismonthly ? 0.3*bottom_sensitivity_mult : timeframe.isweekly ? 0.5*bottom_sensitivity_mult : timeframe.isdaily ? 1*bottom_sensitivity_mult : 1.6*bottom_sensitivity_mult // 1.6 if intraday or other non-standard timeframe

// Only calculated when the OB/OS background is ticked
color volbgcolor = na
if volbgtoggle
    vb_ma1 = f_ma(ma_type, close, length1)
    vb_ma2 = f_ma(ma_type, close, length2)
    dev1 = (close - vb_ma1) / vb_ma1 * 100
    dev2 = (close - vb_ma2) / vb_ma2 * 100
    dev1_smooth = f_ma(smoothing_type, dev1, smoothing)
    dev2_smooth = f_ma(smoothing_type, dev2, smoothing)

    volatility = ta.atr(atr_length_volbg) / close * 100 // ATR as % of price
    top_thresh_dyn = volatility * top_thresh
    bottom_thresh_dyn = -volatility * bottom_thresh
    top_zone = dev1_smooth > top_thresh_dyn and dev2_smooth > top_thresh_dyn // Overbought
    bottom_zone = dev1_smooth < bottom_thresh_dyn and dev2_smooth < bottom_thresh_dyn // Oversold
    // less sensitive bg
    top_thresh2 = volatility * top_thresh * 1.5
    bottom_thresh2 = -volatility * bottom_thresh * 1.5
    top_zone2 = dev1_smooth > top_thresh2 and dev2_smooth > top_thresh2 // Overbought
    bottom_zone2 = dev1_smooth < bottom_thresh2 and dev2_smooth < bottom_thresh2 // Oversold
    volbgcolor := top_zone2 ? color.new(color.red, 55) : bottom_zone2 ? color.new(color.green, 55) : top_zone ? color.new(color.red, 70) : bottom_zone ? color.new(color.green, 70) : na

//////////////////// Bollinger / Keltner / TTM squeeze ////////////////////
group9 = 'TTM squeeze, Bollinger Bands and Keltner Channels '
ttm_length = input.int(title = 'BB and KC length', defval = 20, inline = 'len', group = group9)
boll_mult = input.float(title = 'BB mult', defval = 2.0, step = 0.1, inline = 'len', group = group9)
boll_basis = ta.sma(close, ttm_length)
boll_std_dev = boll_mult * ta.stdev(close, ttm_length)
boll_upper_band = boll_basis + boll_std_dev
boll_lower_band = boll_basis - boll_std_dev
//KELTNER CHANNELS for TTM
KC_mult_high = input.float(1.0, 'KC multiples: high', group = group9, inline = "KCmult", tooltip = 'Red dot if the Bollinger Bands are inside this Keltner Channel: the narrowest of the three.')
KC_mult_mid = input.float(1.5, 'Mid', group = group9, inline = "KCmult", tooltip = 'Orange dot if the Bollinger Bands are inside this Keltner Channel.')
KC_mult_low = input.float(2.0, 'Low', group = group9, inline = "KCmult", tooltip = 'Yellow dot if at least one of the Bollinger Bands is inside this Keltner Channel: the widest of the three.')
KC_mult_extreme = input.float(0.85, 'Extreme', group = group9, inline = "KCmult", tooltip = 'Fuchsia dot when the squeeze is extreme (Bollinger Bands inside this ATR multiple).')

KC_basis = boll_basis // same SMA(close, ttm_length), no need to compute it twice
devKC = ta.sma(ta.tr, ttm_length)
KC_upper_high = KC_basis + devKC * KC_mult_high
KC_lower_high = KC_basis - devKC * KC_mult_high
KC_upper_mid = KC_basis + devKC * KC_mult_mid
KC_lower_mid = KC_basis - devKC * KC_mult_mid
KC_upper_low = KC_basis + devKC * KC_mult_low
KC_lower_low = KC_basis - devKC * KC_mult_low
KC_upper_extreme = KC_basis + devKC * KC_mult_extreme
KC_lower_extreme = KC_basis - devKC * KC_mult_extreme
// TTM SQUEEZE CONDITIONS
ttm_LowSqz = boll_lower_band >= KC_lower_low or boll_upper_band <= KC_upper_low //LOW COMPRESSION: yellow
ttm_MidSqz = boll_lower_band >= KC_lower_mid and boll_upper_band <= KC_upper_mid //MID COMPRESSION: orange
ttm_HighSqz = boll_lower_band >= KC_lower_high and boll_upper_band <= KC_upper_high //HIGH COMPRESSION: red
ttm_ExtremeSqz = boll_lower_band >= KC_lower_extreme and boll_upper_band <= KC_upper_extreme //EXTREME COMPRESSION: fuchsia
// TTM SQUEEZE DOTS COLOR
sq_color = ttm_ExtremeSqz ? color.new(color.fuchsia, 0) : ttm_HighSqz ? color.new(color.red, 0) : ttm_MidSqz ? color.new(color.orange, 0) : ttm_LowSqz ? color.new(color.yellow, 30) : color.new(#000000, 100)
// Bollinger, Keltner and TTM squeeze dots plots
bbup = plot(show_indicators and show_boll ? boll_upper_band : na, 'BBup', color = color.new(color.blue, 0))
bblow = plot(show_indicators and show_boll ? boll_lower_band : na, 'BBlow', color = color.new(color.blue, 0))
plot(show_indicators and show_boll ? boll_basis : na, 'BBcenter', color = color.new(color.white, 0))
plot(show_indicators and show_kc ? KC_lower_mid : na, 'KClowMid', color = color.new(color.white, 50))
plot(show_indicators and show_kc ? KC_upper_mid : na, 'KCupMid', color = color.new(color.white, 50))
plot(show_indicators and show_kc ? KC_lower_low : na, 'KClowLow', color = color.new(color.white, 80))
plot(show_indicators and show_kc ? KC_upper_low : na, 'KCupLow', color = color.new(color.white, 80))
plot(show_indicators and show_kc ? KC_lower_high : na, 'KClowHigh', color = color.new(color.white, 30))
plot(show_indicators and show_kc ? KC_upper_high : na, 'KCupHigh', color = color.new(color.white, 30))
plotshape(show_indicators and toggle_ttmsqz ? true : false, title = 'TTMSQZ', style = shape.circle, color = sq_color, location = location.bottom)
fill(bbup, bblow, color=toggle_fill_BB ? color.new(color.blue, 80) : na, title = 'Bollinger')

//////////////////// Additional moving averages ////////////////////
group10 = 'Additional Moving averages'
togglema1 = input.bool(true, 'Short MA1', group = group10, inline = 'MA1')
ma1style = input.string('Line', ' ', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline = 'MA1', group = group10)
ma1color = input.color(color.rgb(249, 109, 238), title = ' ', inline = 'MA1', group = group10)
ma1size = input.int(1, 'Size', minval = 1, maxval = 5, inline = 'MA1', group = group10)
ma1type = input.string('SMA', title = 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'MA1b',group = group10)
ma1length = input.int(50, 'Length', group = group10, inline = 'MA1b', tooltip = 'Used for golden/death crosses and plot.')
ma1source = input.source(close, 'Source', inline = 'MA1b', group = group10)
togglema2 = input.bool(true, 'Long MA2', group = group10, inline = 'MA2')
ma2style = input.string('Line', ' ', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline = 'MA2', group = group10)
ma2color = input.color(color.new(color.blue, 0), title = ' ', inline = 'MA2', group = group10)
ma2size = input.int(1, 'Size', minval = 1, maxval = 5, inline = 'MA2', group = group10)
ma2type = input.string('SMA', title = 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'MA2b',group = group10)
ma2length = input.int(200, 'Length', group = group10, inline = 'MA2b', tooltip = 'Used for golden/death crosses and plot.')
ma2source = input.source(close, 'Source', inline = 'MA2b', group = group10)
togglema3 = input.bool(true, 'MA3', group = group10, inline = 'MA3')
ma3style = input.string('Line', ' ', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline = 'MA3', group = group10)
ma3color = input.color(color.rgb(255, 123, 0), title = ' ', inline = 'MA3', group = group10)
ma3size = input.int(1, 'Size', minval = 1, maxval = 5, inline = 'MA3', group = group10)
ma3type = input.string('RMA', title = 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'MA3b',group = group10)
ma3length = input.int(14, 'Length', group = group10, inline = 'MA3b')
ma3source = input.source(close, 'Source', inline = 'MA3b', group = group10)
ma1style_ = f_getStyle(ma1style)
ma2style_ = f_getStyle(ma2style)
ma3style_ = f_getStyle(ma3style)
// Each MA is only calculated if it is plotted or needed by the golden/death cross
ma1_on = show_indicators and ((plot_MAs and togglema1) or toggle_gcdc)
ma2_on = show_indicators and ((plot_MAs and togglema2) or toggle_gcdc)
ma3_on = show_indicators and plot_MAs and togglema3
ma1plot = ma1_on ? f_ma(ma1type, ma1source, ma1length) : na
ma2plot = ma2_on ? f_ma(ma2type, ma2source, ma2length) : na
ma3plot = ma3_on ? f_ma(ma3type, ma3source, ma3length) : na
golden_cross = ta.crossover(ma1plot, ma2plot)
death_cross = ta.crossunder(ma1plot, ma2plot)
label9 = show_indicators and toggle_gcdc and golden_cross ? label.new(bar_index, ma1plot, 'Golden Cross', style = label.style_xcross, color = color.white, size = size.tiny, textcolor = color.new(color.white, 0)) : na
label10 = show_indicators and toggle_gcdc and death_cross ? label.new(bar_index, ma1plot, 'Death Cross', style = label.style_xcross, color = color.rgb(70, 74, 83), size = size.tiny, textcolor = color.new(color.white, 0)) : na
plot(show_indicators and plot_MAs and togglema1 ? ma1plot : na, 'MA1 (def=SMA50)', color = ma1color, style = ma1style_, linewidth = math.max(1, ma1size))
plot(show_indicators and plot_MAs and togglema2 ? ma2plot : na, 'MA2 (def=SMA200)', color = ma2color, style = ma2style_, linewidth = math.max(1, ma2size))
plot(show_indicators and plot_MAs and togglema3 ? ma3plot : na, 'MA3 (def=RMA14)', color = ma3color, style = ma3style_, linewidth = math.max(1, ma3size))

//multiTF Additional MAs (bull market support band)
group10b = 'Additional Moving averages : Multi TF - Bull market support bands'
togglema4 = input.bool(true, 'MA4', group = group10b, inline = 'MA4')
ma4style = input.string('Line', ' ', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline = 'MA4', group = group10b)
ma4size = input.int(2, 'Size', minval = 1, maxval = 5, inline = 'MA4', group = group10b)
ma4type = input.string('SMA', title = 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'MA4b',group = group10b)
ma4length = input.int(20, 'Length', group = group10b, inline = 'MA4b')
ma4source = input.source(close, 'Source', inline = 'MA4b', group = group10b)
ma4tf = input.timeframe(title = 'Timeframe', defval = 'W', inline = 'MA4c', group = group10b)
togglema5 = input.bool(true, 'MA5', group = group10b, inline = 'MA5')
ma5style = input.string('Line', ' ', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline = 'MA5', group = group10b)
ma5size = input.int(2, 'Size', minval = 1, maxval = 5, inline = 'MA5', group = group10b)
ma5type = input.string('EMA', title = 'Type', options = ['SMA', 'EMA', 'RMA', 'WMA', 'HMA', 'EHMA', 'THMA', 'DEMA', 'TEMA'], inline = 'MA5b',group = group10b)
ma5length = input.int(21, 'Length', group = group10b, inline = 'MA5b')
ma5source = input.source(close, 'Source', inline = 'MA5b', group = group10b)
ma5tf = input.timeframe(title = 'Timeframe', defval = 'W', inline = 'MA5c', group = group10b)
toggle_ma45fill = input.bool(true, 'Fill MA4-MA5', inline = "MA45fill", group=group10b)
ma45fillcolor = input.color(color.new(color.yellow, 85), ' ', inline = "MA45fill", group=group10b)
ma4style_ = f_getStyle(ma4style)
ma5style_ = f_getStyle(ma5style)
// request.security only runs when BMSB is ticked (v6 dynamic requests).
// If MA4 and MA5 share the same timeframe (default: W), ONE request returns both MAs.
bmsb_4 = show_indicators and toggle_bmsb and togglema4
bmsb_5 = show_indicators and toggle_bmsb and togglema5
float ma4_value = na
float ma5_value = na
if bmsb_4 and bmsb_5 and ma4tf == ma5tf
    [bmsb_v4, bmsb_v5] = request.security(syminfo.tickerid, ma4tf, [f_ma(ma4type, ma4source, ma4length), f_ma(ma5type, ma5source, ma5length)])
    ma4_value := bmsb_v4
    ma5_value := bmsb_v5
else
    if bmsb_4
        ma4_value := request.security(syminfo.tickerid, ma4tf, f_ma(ma4type, ma4source, ma4length))
    if bmsb_5
        ma5_value := request.security(syminfo.tickerid, ma5tf, f_ma(ma5type, ma5source, ma5length))
ma4plot = plot(ma4_value, color=color.new(color.teal, 0), style = ma4style_, linewidth = ma4size, title="BMSB1 (MA4) 20W SMA")
ma5plot = plot(ma5_value, color=color.new(color.orange, 0), style = ma5style_, linewidth = ma5size, title="BMSB2 (MA5) 21W EMA")
fill(ma4plot, ma5plot, color = toggle_ma45fill ? ma45fillcolor : na, title='BMSB')

/////////////////// ADX dots //////////////
group4 = 'DMI, ADX and Absent background'
lenn = input.int(defval = 14, title = 'DMI length', group = group4)
[adx, plusDI, minusDI] = f_dmiadx(close, lenn)
adx_low = input.int(25, 'ADX signal low', minval = 0, maxval = 100, step = 1, inline = "adxsignal", tooltip = 'Set threshold for ADX signaling a trend for DMI dots color.', group = group4)
adx_high = input.int(75, 'High', minval = 0, maxval = 100, step = 1, inline = "adxsignal", tooltip = 'Sets the max value of an extremely strong trend for DMI dots color.', group = group4)
bull_trend_color = adx < adx_low ? color.new(color.green, 100) : color.from_gradient(adx, adx_low, adx_high, color.new(color.green, 90), color.new(color.green, 0))
bear_trend_color = adx < adx_low ? color.new(color.red, 100) : color.from_gradient(adx, adx_low, adx_high, color.new(color.red, 90), color.new(color.red, 0))
adx_color = plusDI > minusDI ? bull_trend_color : bear_trend_color
plotshape(show_indicators and toggle_adx_dots ? true : false, title = 'ADX', style = shape.circle, color = adx_color, location = location.top)
absent_adx_gap_value = input.float(13, 'Absent ADX below', step = 0.2, group = group4)

group4b = 'ADX BO Gaps: early'
//////////////////// ADX Breakout gaps ////////////////////
adx_gap_toggle = input.bool(true, 'Show', inline = 'early absent', group = group4b)
early_exit_toggle = input.bool(true, 'Early exit', inline = 'early absent', group = group4b)
early_exit_of_absent = input.float(1.06, 'ADX % increase', step = 0.01, inline = 'early absent', tooltip = 'Exit absent ADX status if ADX raises this much relative to prior value. Enter as % multiple: 1.05 = 5% increase. Disable for more conservative gaps that usually fill quicker.', group = group4b)
adxgap_candle_choice = input.string(title = '1st candle', defval = "Prev close", options = ['Prev close', 'Next open'], inline = '1st candle', group = group4b)
immunity_candles = input.int(1, 'Immunity candles', minval = 0, maxval = 5, group = group4b, inline = '1st candle', tooltip = 'A gap cannot be closed within n (0 to 5) candles of firing. Default 1 to account for volatility, but 0 or 2 are also fine. The higher it is, the more gaps are seen, but they become less relevant.')

// Background color
adx_BG_trigger = early_exit_toggle ? adx <= absent_adx_gap_value and adx < early_exit_of_absent * adx[1] ? true : false : adx <= absent_adx_gap_value ? true : false
if absent_adxbg_toggle and adx < absent_adx_gap_value
    volbgcolor := color.new(color.gray, 75)
    if adx_BG_trigger and absent_adxbg_toggle
        volbgcolor := color.new(color.gray, 50)
bgcolor(volbgcolor, title = 'ADX absent')

// Early series: early exit + 1st candle Prev close
adx_gap_bull_full_color = input.color(color.new(color.aqua, 65), title = 'Bull', inline = 'ADX gaps color', group = group4b)
adx_gap_bull_mid_color = input.color(color.new(color.aqua, 72), title = 'Mid', inline = 'ADX gaps color', group = group4b)
adx_gap_bull_receding_color = input.color(color.new(color.aqua, 78), title = 'Low', inline = 'ADX gaps color', group = group4b)
adx_gap_bear_full_color = input.color(color.new(color.fuchsia, 65), title = 'Bear', inline = 'ADX gaps color', group = group4b)
adx_gap_bear_mid_color = input.color(color.new(color.fuchsia, 72), title = 'Mid', inline = 'ADX gaps color', group = group4b)
adx_gap_bear_receding_color = input.color(color.new(color.fuchsia, 78), title = 'low', inline = 'ADX gaps color', group = group4b, tooltip = 'Color intensity determined by close vs moving averages (depends on gap length) AND this moving average direction (8EMA, 14RMA, 50SMA, 100SMA)')

group4c = 'ADX BO Gaps: confirmed'
// Confirmed series: NO early exit + 1st candle Next open
adx_gap2_toggle = input.bool(true, 'Confirmed gaps (no early exit)', inline = 'ADX gaps 2', group = group4c)
adxgap2_candle_choice = input.string(title = '1st candle', defval = "Next open", options = ['Prev close', 'Next open'], inline = '1st candle2', group = group4c)
immunity_candles2 = input.int(1, 'Immunity candles', minval = 0, maxval = 5, inline = '1st candle2', group = group4c, tooltip = 'A gap cannot be closed within n (0 to 5) candles of firing. Default 1 to account for volatility, but 0 or 2 are also fine. The higher it is, the more gaps are seen, but they become less relevant.')
adx_gap2_bull_full_color = input.color(color.new(color.green, 65), title = 'Bull', inline = 'ADX gaps 2 color', group = group4c)
adx_gap2_bull_mid_color = input.color(color.new(color.green, 72), title = 'Mid', inline = 'ADX gaps 2 color', group = group4c)
adx_gap2_bull_receding_color = input.color(color.new(color.green, 78), title = 'Low', inline = 'ADX gaps 2 color', group = group4c)
adx_gap2_bear_full_color = input.color(color.new(color.orange, 65), title = 'Bear', inline = 'ADX gaps 2 color', group = group4c)
adx_gap2_bear_mid_color = input.color(color.new(color.orange, 72), title = 'mid', inline = 'ADX gaps 2 color', group = group4c, tooltip = 'Color intensity determined by close vs moving averages (depends on gap length) AND this moving average direction (8EMA, 14RMA, 50SMA, 100SMA)')
adx_gap2_bear_receding_color = input.color(color.new(color.orange, 78), title = 'Low', inline = 'ADX gaps 2 color', group = group4c)

// Reference averages for the gap color (SMA50 / SMA100 are shared with the EMA / SMA cloud, calculated once above)
gaps1_on = show_volatilitygaps and adx_gap_toggle
gaps2_on = show_volatilitygaps and adx_gap2_toggle
gap_ema8 = (gaps1_on or gaps2_on) ? ta.ema(close, 8) : na
gap_rma14 = (gaps1_on or gaps2_on) ? ta.rma(close, 14) : na
gap_sma50 = sma50
gap_sma100 = sma100

// Gap function
f_adx_gap(bool use_early_exit, string candle_choice, int immunity_c, color bull_full, color bull_mid, color bull_receding, color bear_full, color bear_mid, color bear_receding) =>
    var bool active_gap = false // Is a gap currently active
    var float gap_price = na // Stores the price level of the gap
    var bool price_over = false // True if price is above the gap
    var int gap_length = 0 // Bars since the gap became active

    adx_prev = adx[1]
    // Detects Absent ADX. With early exit, it also exits if ADX rises more than X% vs the prior value.
    low_vol = use_early_exit ? (adx <= absent_adx_gap_value and adx < early_exit_of_absent * adx_prev) : (adx <= absent_adx_gap_value)

    // Forcefully close previous gap if low volatility is reentered
    if low_vol and active_gap
        active_gap := false
        gap_price := na
        price_over := false
        gap_length := 0

    if low_vol // Cleans up filling of weird high slope signals
        gap_price := close

    if not low_vol and low_vol[1] // triggers when exiting low volatility state
        active_gap := true
        gap_price := close[1]
        price_over := close > close[1]
        if candle_choice == 'Next open'
            gap_price := open
            price_over := close > open
        gap_length := 0

    if active_gap
        gap_length += 1

    // Immunity period
    immunity_active = false
    for i = 0 to immunity_c by 1
        if not active_gap[i]
            immunity_active := true
            break

    // Condition to end the gap
    cond_bear = low <= gap_price
    cond_bull = high >= gap_price
    if immunity_c == 0
        cond_bear := low < gap_price
        cond_bull := high > gap_price

    if price_over and cond_bear or not price_over and cond_bull
        if not immunity_active
            active_gap := false
            gap_price := na
            price_over := false
            gap_length := 0

    price_over := active_gap ? close > gap_price : false

    // Gap Color: reference average depends on the age of the gap (14 RMA / 50 SMA / 100 SMA)
    ref_ma = gap_length >= 100 ? gap_sma100 : gap_length >= 50 ? gap_sma50 : gap_length >= 14 ? gap_rma14 : gap_ema8
    ref_ma_prev = gap_length >= 100 ? gap_sma100[1] : gap_length >= 50 ? gap_sma50[1] : gap_length >= 14 ? gap_rma14[1] : gap_ema8[1]
    // MA direction vs gap close
    ma_towards_bull_gap = ref_ma > ref_ma_prev
    ma_towards_bear_gap = ref_ma < ref_ma_prev
    // 3 levels
    bull_col = close > ref_ma ? (ma_towards_bull_gap ? bull_full : bull_mid) : bull_receding
    bear_col = close < ref_ma ? (ma_towards_bear_gap ? bear_full : bear_mid) : bear_receding
    gap_col = active_gap and price_over ? bear_col : active_gap ? bull_col : color.new(color.white, 100)

    [active_gap, gap_price, gap_col]

// Early series: early exit ON (only calculated when shown)
bool gap1_active = false
float gap1_price = na
color gap1_color = color.new(color.white, 100)
if gaps1_on
    [g1_active, g1_price, g1_color] = f_adx_gap(true, adxgap_candle_choice, immunity_candles, adx_gap_bull_full_color, adx_gap_bull_mid_color, adx_gap_bull_receding_color, adx_gap_bear_full_color, adx_gap_bear_mid_color, adx_gap_bear_receding_color)
    gap1_active := g1_active
    gap1_price := g1_price
    gap1_color := g1_color

// Confirmed series: early exit OFF (only calculated when shown)
bool gap2_active = false
float gap2_price = na
color gap2_color = color.new(color.white, 100)
if gaps2_on
    [g2_active, g2_price, g2_color] = f_adx_gap(false, adxgap2_candle_choice, immunity_candles2, adx_gap2_bull_full_color, adx_gap2_bull_mid_color, adx_gap2_bull_receding_color, adx_gap2_bear_full_color, adx_gap2_bear_mid_color, adx_gap2_bear_receding_color)
    gap2_active := g2_active
    gap2_price := g2_price
    gap2_color := g2_color

// Invisible plot used as the lower anchor of the gap fills
bodyMiddlePlot = plot(barstate.isfirst ? na : (open + close) / 2, 'Body Middle', display = display.none)

// Plot series 1 (early exit)
gap_line_plot = plot(gap1_active ? gap1_price : na, 'ADX BO gap (early)', color = gap1_color, linewidth = 1, style = plot.style_linebr)
fill(gap_line_plot, bodyMiddlePlot, color = gap1_active ? gap1_color : na, title = 'Early gaps fill')

// Plot series 2 (no early exit)
gap_line_plot2 = plot(gap2_active ? gap2_price : na, 'ADX BO gap (confirmed)', color = gap2_color, linewidth = 1, style = plot.style_linebr)
fill(gap_line_plot2, bodyMiddlePlot, color = gap2_active ? gap2_color : na, title = 'Confirmed gaps fill')

//////////////////// TD sequential ////////////////////
td_on = toggle_TDseq and show_indicators
// TD Up
TD = 0
TD := close > close[4] ? nz(TD[1]) + 1 : 0
TDUp = td_on ? TD - ta.valuewhen(TD < TD[1], TD, 1) : 0
upText = td_on and TDUp >= 7 and TDUp <= 13 ? TDUp == 9 or TDUp == 13 ? '⛔️\\n' + str.tostring(TDUp) + '\\n▼' : str.tostring(TDUp) + '\\n▼' : na
label19 = not na(upText) ? label.new(bar_index, high, upText, style = label.style_none, textcolor = color.red, size = size.small, yloc = yloc.abovebar) : na
// TD Down
TS = 0
TS := close < close[4] ? nz(TS[1]) + 1 : 0
TDDn = td_on ? TS - ta.valuewhen(TS < TS[1], TS, 1) : 0
dnText = td_on and TDDn >= 7 and TDDn <= 13 ? TDDn == 9 or TDDn == 13 ? '▲\\n' + str.tostring(TDDn) + '\\n✅' : '▲\\n' + str.tostring(TDDn) : na
label20 = not na(dnText) ? label.new(bar_index, low, dnText, style = label.style_none, textcolor = color.green, size = size.small, yloc = yloc.belowbar) : na

//////////////////// Parabolic SAR ////////////////////
group6 = 'Parabolic SAR'
start = input.float(defval = 0.02, title = 'Start', inline = 'PSAR', group = group6)
increment = input.float(0.02, title = 'Increment', inline = 'PSAR', group = group6)
maximum = input.float(0.2, 'Max', inline = 'PSAR', group = group6)
outputUpColor = input.color(#2962FF, 'Exit long', group = group6, inline = 'SARColor')
outputdownColor = input.color(color.red, 'Exit short', group = group6, inline = 'SARColor')
sar_on = show_indicators and toggle_sar_marks
float output = sar_on ? ta.sar(start, increment, maximum) : na
outputSARColor = output > close ? outputUpColor : outputdownColor
outputVisible = show_indicators and toggle_sar_marks ? output : na
plot(outputVisible, title = 'ParabolicSAR', style = plot.style_cross, color = outputSARColor, linewidth = 2)

//////////////////// SuperTrend (calculated only when needed) ////////////////////
group8 = 'SuperTrend - trend following confirmation'
toggle_supertrend2 = input.bool(true, 'Fast ATR', inline = 'atr2', group = group8)
atrPeriod2 = input.int(21, 'Length', inline = 'atr2', minval = 1, group = group8)
factor2 = input.float(1.0, 'Mult.', inline = 'atr2', minval = 0.01, step = 0.01, group = group8)
toggle_supertrend1 = input.bool(true, 'Slow ATR', inline = 'atr1', group = group8)
atrPeriod1 = input.int(14, 'Length', inline = 'atr1', minval = 1, group = group8)
factor1 = input.float(2.0, 'Mult.', minval = 0.01, step = 0.01, inline = 'atr1', group = group8)
toggle_supertrend3 = input.bool(true, 'Confirmation ATR', inline = 'atr3', group = group8)
atrPeriod3 = input.int(10, 'Length', inline = 'atr3', minval = 1, group = group8)
factor3 = input.float(3.0, 'Mult.', inline = 'atr3', minval = 0.01, step = 0.01, group = group8)
ST3width = input.int(2, 'Width', inline = 'atr3', minval = 1, group = group8)

// A SuperTrend is calculated only if its line is displayed or if the labels need it
st1_on = (show_indicators and show_supertrends and toggle_supertrend1) or toggle_supertrend
st2_on = (show_indicators and show_supertrends and toggle_supertrend2) or toggle_supertrend
st3_on = show_indicators and show_supertrends and toggle_supertrend3

float supertrend1 = na
float direction1 = na
float supertrend2 = na
float direction2 = na
float supertrend3 = na
float direction3 = na
if st1_on
    [st1_val, st1_dir] = ta.supertrend(factor1, atrPeriod1)
    supertrend1 := st1_val
    direction1 := st1_dir
if st2_on
    [st2_val, st2_dir] = ta.supertrend(factor2, atrPeriod2)
    supertrend2 := st2_val
    direction2 := st2_dir
if st3_on
    [st3_val, st3_dir] = ta.supertrend(factor3, atrPeriod3)
    supertrend3 := st3_val
    direction3 := st3_dir

supertrend_color1 = direction1 < 0 ? color.green : color.red
supertrend_color2 = direction2 < 0 ? color.green : color.red
supertrend_color3 = direction3 < 0 ? color.green : color.red
plot(show_indicators and show_supertrends and toggle_supertrend1 ? supertrend1 : na, 'SuperTrend1', color = supertrend_color1, style = plot.style_linebr)
plot(show_indicators and show_supertrends and toggle_supertrend2 ? supertrend2 : na, 'SuperTrend2', color = supertrend_color2, style = plot.style_linebr)
plot(show_indicators and show_supertrends and toggle_supertrend3 ? supertrend3 : na, 'SuperTrend3', color = supertrend_color3, style = plot.style_linebr, linewidth = math.max(1, ST3width))

// Supertrend labels (crosses written by hand: same as ta.crossunder / ta.crossover, no extra ta call)
bodyMiddle = (open + close) / 2
supertrend_up1 = supertrend1 < bodyMiddle and supertrend1[1] >= bodyMiddle[1]
supertrend_dn1 = supertrend1 > bodyMiddle and supertrend1[1] <= bodyMiddle[1]
label3 = toggle_supertrend and supertrend_up1 and supertrend2 < bodyMiddle ? label.new(bar_index, low, 'ST', style = label.style_triangleup, color = color.green, size = size.tiny, yloc = yloc.belowbar, textcolor = color.new(color.white, 0)) : na
label4 = toggle_supertrend and supertrend_dn1 and supertrend2 > bodyMiddle ? label.new(bar_index, high, 'ST', style = label.style_triangledown, color = color.fuchsia, size = size.tiny, yloc = yloc.abovebar, textcolor = color.new(color.white, 0)) : na

//////////////////// VWAP (calculated only when shown) ////////////////////
group16 = 'VWAP'
vwapsrc = input.source(close, title = 'Source', inline = 'vwap1', group = group16)
vwapstyle = input.string('Step line w/ breaks', 'Style', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline = 'vwap1', group = group16)
hide_vwap = input.bool(true, 'Hide on timeframes > daily', group = group16)
vwap_on = show_indicators and toggle_vwap and (timeframe.isintraday or not hide_vwap)
float vwapValue = vwap_on ? ta.vwap(vwapsrc) : na
plot(vwapValue, title = 'VWAP', color = color.yellow, style = f_getStyle(vwapstyle))

//////////////////// Chandelier stop-loss (chart timeframe, no request.security) ////////////////////
group13 = 'Chandelier Stop-Loss'
atr_length = input.int(title = 'ATR Length', defval = 10, minval = 1, inline = 'chandelierSL', group = group13)
maxlookback = input.int(title = 'Lookback', defval = 20, minval = 1, inline = 'chandelierSL', group = group13, tooltip = "Lookback used to find previous high or previous low. Multiple is used to calculate [stoploss = prevhigh + multiple*ATR] or [stoploss = prevlow - multiple*ATR].")
nATR = input.float(title = 'Multiple', defval = 3, step = 0.1, inline = 'chandelierSL', group = group13)
chandelierstyle = input.string('Circles', 'Style', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline='chandelierstyle', group=group13)
chandelierwidth = input.int(1, 'Width', inline='chandelierstyle', group=group13)
chandelierlongcolor = input.color(color.new(color.aqua, 0), 'Long', inline='chandelierstyle', group=group13)
chandeliershortcolor = input.color(color.new(color.purple, 0), 'Short', inline='chandelierstyle', group=group13)

f_chandelier(_atrLen, _lookback, _mult) =>
    var int _trend = 1
    var int _anchor = 0
    var float _runHigh = high // highest high since the last trend change (anchor)
    var float _runLow = low   // lowest low since the last trend change (anchor)
    _atr = ta.atr(_atrLen)
    _prevTrend = nz(_trend[1], 1)

    // Window = min(bars since anchor, lookback). While the anchor is younger than the lookback, the running
    // extreme IS the since-anchor extreme; afterwards the fixed-length window applies. Same result as a
    // dynamic-length ta.highest/ta.lowest, but with constant lengths (cheaper).
    _hh = ta.highest(high, _lookback)
    _ll = ta.lowest(low, _lookback)
    _runHigh := math.max(_runHigh, high)
    _runLow := math.min(_runLow, low)
    _young = bar_index - _anchor + 1 <= _lookback
    _longStopProv = (_young ? _runHigh : _hh) - _atr * _mult
    _shortStopProv = (_young ? _runLow : _ll) + _atr * _mult

    // is there a trend change?
    _trend := _prevTrend == 1 and close < _longStopProv ? -1 :
              _prevTrend == -1 and close > _shortStopProv ? 1 :
              _prevTrend
    _changed = _trend != _prevTrend

    // Trend change: the new anchor is this bar, so the window is this bar only (removes a 1 bar delay)
    if _changed
        _anchor := bar_index
        _runHigh := high
        _runLow := low
    _longStop = _changed ? high - _atr * _mult : _longStopProv
    _shortStop = _changed ? low + _atr * _mult : _shortStopProv

    _stop = _trend == 1 ? _longStop : _shortStop
    [_stop, _trend]

// Only calculated when the stop-loss is ticked
float chand_stop = na
float chand_trend = na
if show_chandelier_stoploss
    [c_stop, c_trend] = f_chandelier(atr_length, maxlookback, nATR)
    chand_stop := c_stop
    chand_trend := c_trend
chandeliercolor = chand_trend == 1 ? chandelierlongcolor : chandeliershortcolor
plot(chand_stop, style = f_getStyle(chandelierstyle), color = chandeliercolor, linewidth = chandelierwidth)

//////////////////// AUTO SUPPORT & RESISTANCE (lean) ////////////////////
groupSR = "Auto Support & Resistance Levels"
pivotLength = input.int(14, "Pivot length", minval = 1, inline = 'srlen', group = groupSR)
invalidationBars = input.int(75, "Max length", minval = 5, inline = 'srlen', tooltip = "Soft threshold, start looking for a new pivot when support/resistance last this long, but keep displaying current value until new pivot is found.", group=groupSR)
resistanceColorInp = input.color(color.red, "Resistance", inline = 'S&Rstyle', group = groupSR)
supportColorInp = input.color(color.green, "Support", inline = 'S&Rstyle', group = groupSR)
supportResStyle = input.string('Circles', 'Style', options = ['Circles', 'Line', 'Cross', 'Step line w/ breaks'], inline = 'S&Rstyle', group = groupSR)
supportResWidth = input.int(1, "Width", inline= 'S&Rstyle', minval = 1, maxval = 8, group=groupSR)

var float resistance = na
var float support = na
var int barsAboveSupport = 0
var int barsBelowResistance = 0
var line resistanceLine = na
var line supportLine = na
color resistanceColor = na
color supportColor = na

// Nothing below runs (no pivots, no counters, no colors) when the toggle is off.
if show_support_resistance
    pivotHigh = ta.pivothigh(high, pivotLength, pivotLength)
    pivotLow = ta.pivotlow(low, pivotLength, pivotLength)

    // New level = high/low of the candle following the pivot; replaced by a higher/lower pivot or when too old
    if not na(pivotHigh) and (na(resistance) or pivotHigh > resistance or barsBelowResistance >= invalidationBars)
        resistance := high[pivotLength - 1]
        barsBelowResistance := 0
    if not na(pivotLow) and (na(support) or pivotLow < support or barsAboveSupport >= invalidationBars)
        support := low[pivotLength - 1]
        barsAboveSupport := 0

    // Age counters
    if not na(support)
        barsAboveSupport := close > support ? barsAboveSupport + 1 : 0
    if not na(resistance)
        barsBelowResistance := close < resistance ? barsBelowResistance + 1 : 0

    // Colors (aligned with the pivot bar, as the plots are shifted back by pivotLength)
    resistanceColor := close[pivotLength] < resistance ? resistanceColorInp : supportColorInp
    supportColor := close[pivotLength] > support ? supportColorInp : resistanceColorInp

// The levels stay na when the toggle is off, so no extra gating is needed on the plots
plot(resistance, "Resistance", color = resistanceColor, style = f_getStyle(supportResStyle), linewidth = supportResWidth, offset = -pivotLength)
plot(support, "Support", color = supportColor, style = f_getStyle(supportResStyle), linewidth = supportResWidth, offset = -pivotLength)

// Extend the last level to the right (last bar only)
if barstate.islast and show_support_resistance
    line.delete(resistanceLine)
    line.delete(supportLine)
    if not na(resistance)
        resistanceLine := line.new(bar_index - pivotLength + 1, resistance, bar_index, resistance, color = resistanceColor, style = line.style_solid, width = supportResWidth * 2)
    if not na(support)
        supportLine := line.new(bar_index - pivotLength + 1, support, bar_index, support, color = supportColor, style = line.style_solid, width = supportResWidth * 2)

//////////////////// FRVP ////////////////////
// Everything heavy (cleanup, arrays, loops, boxes) now runs ONLY on the last bar.
LINE_COLOR = color.new(color.gray, 25)
BORDER_COLOR = color.new(color.black, 80)
BUY_COLOR = color.new(color.green, 25)
SELL_COLOR = color.new(color.red, 25)
MAX_BARS = 365

group14 = 'FRVP'
numOfBars = input.int(200, 'Lookback bars', minval = 14, maxval = MAX_BARS, inline = 'f1', tooltip = 'Max is 365', group = group14)
distLastCandle = input.int(5, 'Distance from last candle', minval = 2, maxval = 20, inline = 'f1', group = group14)
numOfHistograms = input.int(60, 'Histogram bars', minval = 10, maxval = 200, inline = 'f2', group = group14)
widestHistogramWidth = input.int(30, 'PoC width (bars)', minval = 20, maxval = 100, inline = 'f2', group = group14)
topBottomLineColor = input.color(LINE_COLOR, 'Edges', inline="frvpcolor", group = group14)
buyBarColor = input.color(BUY_COLOR, 'Buy', inline="frvpcolor", group = group14)
sellBarColor = input.color(SELL_COLOR, 'Sell', inline="frvpcolor", group = group14)

var buyBars = array.new_box(numOfHistograms, na)
var sellBars = array.new_box(numOfHistograms, na)
var line topLine = na
var line bottomLine = na

if toggle_frvp and barstate.islast
    // Remove previous drawings
    for i = 0 to numOfHistograms - 1 by 1
        box.delete(array.get(buyBars, i))
        box.delete(array.get(sellBars, i))
    line.delete(topLine)
    line.delete(bottomLine)

    // Range of the profile
    numOfBarsCorrected = math.max(math.min(bar_index, numOfBars), 1)
    float rangeHigh = high
    float rangeLow = low
    for i = 1 to numOfBarsCorrected - 1 by 1
        rangeHigh := math.max(rangeHigh, high[i])
        rangeLow := math.min(rangeLow, low[i])
    histogramHeight = (rangeHigh - rangeLow) / numOfHistograms

    if histogramHeight > 0
        buyVolList = array.new_float(numOfHistograms, 0.0)
        sellVolList = array.new_float(numOfHistograms, 0.0)

        // Distribute each bar's volume over the histograms it overlaps (only those, not all of them)
        for i = 0 to numOfBarsCorrected - 1 by 1
            barHigh = high[i]
            barLow = low[i]
            barHeight = barHigh - barLow
            if barHeight > 0
                barVol = nz(volume[i])
                buyV = barVol * (close[i] - barLow) / barHeight
                sellV = barVol * (barHigh - close[i]) / barHeight
                jStart = math.max(0, math.floor((barLow - rangeLow) / histogramHeight))
                jEnd = math.min(numOfHistograms - 1, math.floor((barHigh - rangeLow) / histogramHeight))
                for j = jStart to jEnd by 1
                    hLow = rangeLow + histogramHeight * j
                    hHigh = rangeLow + histogramHeight * (j + 1)
                    overlap = math.min(hHigh, barHigh) - math.max(hLow, barLow)
                    if overlap > 0
                        share = overlap / barHeight
                        array.set(buyVolList, j, array.get(buyVolList, j) + buyV * share)
                        array.set(sellVolList, j, array.get(sellVolList, j) + sellV * share)

        // Find the histogram with the highest volume
        highestHistogramVolume = 0.0
        for i = 0 to numOfHistograms - 1 by 1
            highestHistogramVolume := math.max(highestHistogramVolume, array.get(buyVolList, i) + array.get(sellVolList, i))

        if highestHistogramVolume > 0
            timeUnit = time - time[1]
            // Draw top and bottom of the range considered
            topLine := line.new(time[numOfBarsCorrected], rangeHigh, time_close + distLastCandle * timeUnit, rangeHigh, xloc = xloc.bar_time, color = topBottomLineColor, width = 2)
            bottomLine := line.new(time[numOfBarsCorrected], rangeLow, time_close + distLastCandle * timeUnit, rangeLow, xloc = xloc.bar_time, color = topBottomLineColor, width = 2)

            // Draw histograms (the widest one is the Point of Control)
            for i = 0 to numOfHistograms - 1 by 1
                histogramBuyVolume = array.get(buyVolList, i)
                histogramSellVolume = array.get(sellVolList, i)
                histogramVolume = histogramBuyVolume + histogramSellVolume
                if histogramVolume > 0
                    histogramLow = rangeLow + histogramHeight * i
                    histogramHigh = rangeLow + histogramHeight * (i + 1)
                    histogramWidth = widestHistogramWidth * histogramVolume / highestHistogramVolume
                    histogramBuyWidth = math.floor(histogramWidth * histogramBuyVolume / histogramVolume)
                    histogramSellWidth = math.floor(histogramWidth * histogramSellVolume / histogramVolume)
                    array.set(buyBars, i, box.new(left = bar_index + distLastCandle, top = histogramHigh, right = bar_index + distLastCandle + histogramBuyWidth, bottom = histogramLow, bgcolor = buyBarColor, border_color = BORDER_COLOR))
                    array.set(sellBars, i, box.new(left = bar_index + distLastCandle + histogramBuyWidth, top = histogramHigh, right = bar_index + distLastCandle + histogramBuyWidth + histogramSellWidth, bottom = histogramLow, bgcolor = sellBarColor, border_color = BORDER_COLOR))
`
  )
]
