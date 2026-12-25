import type { ScriptDef } from '../../../shared/indicators'
import { NS_CATEGORY, NS_SCRIPTS } from './nsSuite'
import { CRYPTO_CATEGORY, CRYPTO_SCRIPTS } from './cryptoSuite'
import { MACRO_CATEGORY, MACRO_SCRIPTS } from './macroSuite'
import { PATTERN_CATEGORY, PATTERN_SCRIPTS } from './patternSuite'
import { AUTO_DRAW_SCRIPTS } from './autoDrawScripts'
import { CHART_PATTERN_SCRIPTS } from './autoChartScripts'
import { SIGNAL_SCRIPTS } from './signalSuite'
import { NS_DOCS } from './scriptDocs/ns'
import { MC_DOCS } from './scriptDocs/mc'
import { CORE_DOCS } from './scriptDocs/core'

// Indicators included with the app (native Pine scripts, checked against PineTS). Inputs have a title so they can be edited from the chart.
// Wilder's own work (RSI, ATR, DMI/ADX, Parabolic SAR, Volatility System, Swing Index...) comes first.
// An id is saved in the profiles (indicators on the chart, favorites): never rename an existing one.

export const BUILTIN_CATEGORIES: string[] = [
  'Wilder',
  'Moving averages',
  'Bands and channels',
  'Trend',
  'Momentum',
  'Volatility',
  'Volume',
  PATTERN_CATEGORY,
  CRYPTO_CATEGORY,
  MACRO_CATEGORY,
  NS_CATEGORY
]

const make = (
  category: string,
  id: string,
  name: string,
  description: string,
  code: string
): ScriptDef => ({
  id: `builtin:${id}`,
  name,
  description,
  code,
  builtin: true,
  category
})

const CORE_SCRIPTS: ScriptDef[] = [
  make(
    'Wilder',
    'rsi',
    'RSI',
    'Relative Strength Index (Wilder). Overbought above 70, oversold below 30.',
    `//@version=5
indicator("RSI")
len = input.int(14, "Length")
hline(70, "Overbought")
hline(30, "Oversold")
plot(ta.rsi(close, len), title="RSI", color=color.purple, linewidth=1)
`
  ),
  make(
    'Wilder',
    'atr',
    'ATR',
    'Average True Range (Wilder): average size of the bars, a measure of volatility.',
    `//@version=5
indicator("ATR")
len = input.int(14, "Length")
plot(ta.atr(len), title="ATR", color=color.red, linewidth=1)
`
  ),
  make(
    'Wilder',
    'natr',
    'ATR %',
    'Average True Range as a percentage of the close.',
    `//@version=5
indicator("ATR %")
len = input.int(14, "Length")
plot(100 * ta.atr(len) / close, title="ATR %", color=color.red, linewidth=1)
`
  ),
  make(
    'Wilder',
    'tr',
    'True Range',
    "Wilder's true range of each bar: the largest of high-low, |high-previous close|, |low-previous close|.",
    `//@version=5
indicator("True Range", shorttitle = "TR")
plot(ta.tr, title="TR", color=color.orange, linewidth=1)
`
  ),
  make(
    'Wilder',
    'dmi',
    'DMI / ADX',
    'Directional Movement Index (Wilder): +DI, -DI and ADX (trend strength).',
    `//@version=5
indicator("DMI / ADX")
diLen = input.int(14, "DI length")
adxLen = input.int(14, "ADX smoothing")
[plusDI, minusDI, adx] = ta.dmi(diLen, adxLen)
plot(plusDI, title="+DI", color=color.green, linewidth=1)
plot(minusDI, title="-DI", color=color.red, linewidth=1)
plot(adx, title="ADX", color=color.blue, linewidth=2)
`
  ),
  make(
    'Wilder',
    'adx',
    'ADX',
    'Average Directional Index (Wilder). Above 25 usually means a trending market.',
    `//@version=5
indicator("ADX")
diLen = input.int(14, "DI length")
adxLen = input.int(14, "ADX smoothing")
[plusDI, minusDI, adx] = ta.dmi(diLen, adxLen)
hline(25, "Trend")
plot(adx, title="ADX", color=color.blue, linewidth=2)
`
  ),
  make(
    'Wilder',
    'dx',
    'DX',
    'Directional Movement Index (unsmoothed): 100 x |+DI - -DI| / (+DI + -DI).',
    `//@version=5
indicator("DX")
diLen = input.int(14, "DI length")
[plusDI, minusDI, adx] = ta.dmi(diLen, 14)
dx = 100 * math.abs(plusDI - minusDI) / (plusDI + minusDI)
plot(dx, title="DX", color=color.teal, linewidth=1)
`
  ),
  make(
    'Wilder',
    'adxr',
    'ADXR',
    'Average Directional Movement Rating (Wilder): average of the ADX and the ADX n bars ago.',
    `//@version=5
indicator("ADXR")
diLen = input.int(14, "DI length")
adxLen = input.int(14, "ADX smoothing")
[plusDI, minusDI, adx] = ta.dmi(diLen, adxLen)
plot((adx + adx[adxLen]) / 2, title="ADXR", color=color.orange, linewidth=1)
`
  ),
  make(
    'Wilder',
    'sar',
    'Parabolic SAR',
    'Parabolic SAR (Wilder): trailing stop-and-reverse dots on the price chart.',
    `//@version=5
indicator("Parabolic SAR", shorttitle = "SAR", overlay=true)
start = input.float(0.02, "Start")
inc = input.float(0.02, "Increment")
maxAf = input.float(0.2, "Maximum")
plot(ta.sar(start, inc, maxAf), title="SAR", color=color.blue, style=plot.style_circles)
`
  ),
  make(
    'Wilder',
    'wilder-ma',
    'Wilder Moving Average',
    "Wilder's smoothed moving average (RMA): an EMA with alpha = 1/length.",
    `//@version=5
indicator("Wilder Moving Average", shorttitle = "Wilder MA", overlay=true)
len = input.int(14, "Length")
plot(ta.rma(close, len), title="Wilder MA", color=color.orange, linewidth=1)
`
  ),
  make(
    'Wilder',
    'volatility-system',
    'Wilder Volatility System',
    "Wilder's Volatility System: a trailing stop at the significant close -/+ 3 x ATR(7).",
    `//@version=5
indicator("Wilder Volatility System", shorttitle = "Wilder Vol Sys", overlay=true)
len = input.int(7, "ATR length")
mult = input.float(3.0, "ATR multiple")
a = ta.atr(len)
var bool isLong = true
var float sic = close
if isLong
    sic := math.max(sic, close)
else
    sic := math.min(sic, close)
stopLong = sic - mult * a
stopShort = sic + mult * a
if isLong and close < stopLong
    isLong := false
    sic := close
else if not isLong and close > stopShort
    isLong := true
    sic := close
plot(isLong ? sic - mult * a : na, title="Long stop", color=color.green, linewidth=1, style=plot.style_linebr)
plot(isLong ? na : sic + mult * a, title="Short stop", color=color.red, linewidth=1, style=plot.style_linebr)
`
  ),
  make(
    'Wilder',
    'swing-index',
    'Swing Index',
    "Wilder's Swing Index: -100 to +100 measure of the real strength of a bar.",
    `//@version=5
indicator("Swing Index")
limitPct = input.float(10.0, "Limit move (% of price)")
cy = close[1]
oy = open[1]
t = limitPct / 100 * cy
k = math.max(math.abs(high - cy), math.abs(low - cy))
r1 = math.abs(high - cy) - 0.5 * math.abs(low - cy) + 0.25 * math.abs(cy - oy)
r2 = math.abs(low - cy) - 0.5 * math.abs(high - cy) + 0.25 * math.abs(cy - oy)
r3 = math.abs(high - low) + 0.25 * math.abs(cy - oy)
r = (math.abs(high - cy) >= math.abs(low - cy) and math.abs(high - cy) >= math.abs(high - low)) ? r1 : ((math.abs(low - cy) >= math.abs(high - low)) ? r2 : r3)
si = r != 0 ? 50 * (close - cy + 0.5 * (close - open) + 0.25 * (cy - oy)) / r * k / t : 0
hline(0, "Zero")
plot(si, title="SI", color=color.blue, linewidth=1)
`
  ),
  make(
    'Wilder',
    'asi',
    'Accumulation Swing Index',
    "Wilder's Accumulation Swing Index: running total of the Swing Index.",
    `//@version=5
indicator("Accumulation Swing Index", shorttitle = "ASI")
limitPct = input.float(10.0, "Limit move (% of price)")
cy = close[1]
oy = open[1]
t = limitPct / 100 * cy
k = math.max(math.abs(high - cy), math.abs(low - cy))
r1 = math.abs(high - cy) - 0.5 * math.abs(low - cy) + 0.25 * math.abs(cy - oy)
r2 = math.abs(low - cy) - 0.5 * math.abs(high - cy) + 0.25 * math.abs(cy - oy)
r3 = math.abs(high - low) + 0.25 * math.abs(cy - oy)
r = (math.abs(high - cy) >= math.abs(low - cy) and math.abs(high - cy) >= math.abs(high - low)) ? r1 : ((math.abs(low - cy) >= math.abs(high - low)) ? r2 : r3)
si = r != 0 ? 50 * (close - cy + 0.5 * (close - open) + 0.25 * (cy - oy)) / r * k / t : 0
plot(ta.cum(nz(si)), title="ASI", color=color.orange, linewidth=1)
`
  ),
  make(
    'Wilder',
    'csi',
    'Commodity Selection Index',
    "Wilder's Commodity Selection Index (futures): ADXR x ATR x V/sqrt(M) x 1/(150+C) x 100.",
    `//@version=5
indicator("Commodity Selection Index", shorttitle = "CSI")
len = input.int(14, "Length")
v = input.float(1.0, "Value of a 1-point move (V)")
m = input.float(1000.0, "Margin (M)")
c = input.float(0.0, "Commission (C)")
[plusDI, minusDI, adx] = ta.dmi(len, len)
adxr = (adx + adx[len]) / 2
csi = adxr * ta.atr(len) * (v / math.sqrt(m)) * (1 / (150 + c)) * 100
plot(csi, title="CSI", color=color.purple, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'sma',
    'SMA',
    'Simple moving average of the close.',
    `//@version=5
indicator("SMA", overlay=true)
len = input.int(20, "Length")
plot(ta.sma(close, len), title="SMA", color=color.orange, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'ema',
    'EMA',
    'Exponential moving average of the close.',
    `//@version=5
indicator("EMA", overlay=true)
len = input.int(20, "Length")
plot(ta.ema(close, len), title="EMA", color=color.blue, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'wma',
    'WMA',
    'Weighted moving average.',
    `//@version=5
indicator("WMA", overlay=true)
len = input.int(20, "Length")
plot(ta.wma(close, len), title="WMA", color=color.purple, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'vwma',
    'VWMA',
    'Volume-weighted moving average.',
    `//@version=5
indicator("VWMA", overlay=true)
len = input.int(20, "Length")
plot(ta.vwma(close, len), title="VWMA", color=color.teal, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'hma',
    'Hull MA',
    'Hull moving average: fast and smooth.',
    `//@version=5
indicator("Hull MA", shorttitle = "HMA", overlay=true)
len = input.int(21, "Length")
plot(ta.hma(close, len), title="HMA", color=color.fuchsia, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'dema',
    'DEMA',
    'Double exponential moving average.',
    `//@version=5
indicator("DEMA", overlay=true)
len = input.int(20, "Length")
e1 = ta.ema(close, len)
e2 = ta.ema(e1, len)
plot(2 * e1 - e2, title="DEMA", color=color.blue, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'tema',
    'TEMA',
    'Triple exponential moving average.',
    `//@version=5
indicator("TEMA", overlay=true)
len = input.int(20, "Length")
e1 = ta.ema(close, len)
e2 = ta.ema(e1, len)
e3 = ta.ema(e2, len)
plot(3 * e1 - 3 * e2 + e3, title="TEMA", color=color.orange, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'alma',
    'ALMA',
    'Arnaud Legoux moving average.',
    `//@version=5
indicator("ALMA", overlay=true)
len = input.int(9, "Length")
offset = input.float(0.85, "Offset")
sigma = input.float(6.0, "Sigma")
plot(ta.alma(close, len, offset, sigma), title="ALMA", color=color.green, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'linreg',
    'Linear Regression',
    'Linear regression curve (least squares) of the close.',
    `//@version=5
indicator("Linear Regression", shorttitle = "LinReg", overlay=true)
len = input.int(50, "Length")
plot(ta.linreg(close, len, 0), title="LinReg", color=color.aqua, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'mcginley',
    'McGinley Dynamic',
    'McGinley Dynamic: a moving average that adapts to the speed of the market.',
    `//@version=5
indicator("McGinley Dynamic", overlay=true)
len = input.int(14, "Length")
var float md = na
md := na(md[1]) ? close : md[1] + (close - md[1]) / (len * math.pow(close / md[1], 4))
plot(md, title="McGinley", color=color.yellow, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'multi-ma',
    'Three SMAs (20 / 50 / 200)',
    'Three simple moving averages of the close.',
    `//@version=5
indicator("Three SMAs", shorttitle = "3 SMAs", overlay=true)
l1 = input.int(20, "Short length")
l2 = input.int(50, "Medium length")
l3 = input.int(200, "Long length")
plot(ta.sma(close, l1), title="Short", color=color.orange, linewidth=1)
plot(ta.sma(close, l2), title="Medium", color=color.blue, linewidth=1)
plot(ta.sma(close, l3), title="Long", color=color.red, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'ema-ribbon',
    'EMA Ribbon',
    'Five exponential moving averages (8, 13, 21, 34, 55).',
    `//@version=5
indicator("EMA Ribbon", overlay=true)
plot(ta.ema(close, 8), title="EMA 8", color=color.aqua, linewidth=1)
plot(ta.ema(close, 13), title="EMA 13", color=color.teal, linewidth=1)
plot(ta.ema(close, 21), title="EMA 21", color=color.green, linewidth=1)
plot(ta.ema(close, 34), title="EMA 34", color=color.orange, linewidth=1)
plot(ta.ema(close, 55), title="EMA 55", color=color.red, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'vwap-rolling',
    'Rolling VWAP',
    'Volume-weighted average price over the last N bars.',
    `//@version=5
indicator("Rolling VWAP", shorttitle = "RVWAP", overlay=true)
len = input.int(20, "Length")
plot(math.sum(hlc3 * volume, len) / math.sum(volume, len), title="VWAP", color=color.purple, linewidth=1)
`
  ),
  make(
    'Moving averages',
    'vwap',
    'VWAP (session)',
    'Volume-weighted average price, restarted each session.',
    `//@version=5
indicator("VWAP (session)", shorttitle = "VWAP", overlay=true)
plot(ta.vwap, title="VWAP", color=color.purple, linewidth=1)
`
  ),
  make(
    'Bands and channels',
    'bb',
    'Bollinger Bands',
    'Moving average with bands at a number of standard deviations.',
    `//@version=5
indicator("Bollinger Bands", shorttitle = "BB", overlay=true)
len = input.int(20, "Length")
mult = input.float(2.0, "Multiplier")
basis = ta.sma(close, len)
dev = mult * ta.stdev(close, len)
plot(basis, title="Basis", color=color.orange)
plot(basis + dev, title="Upper", color=color.blue)
plot(basis - dev, title="Lower", color=color.blue)
`
  ),
  make(
    'Bands and channels',
    'keltner',
    'Keltner Channel',
    'EMA with bands at a multiple of the ATR.',
    `//@version=5
indicator("Keltner Channel", shorttitle = "KC", overlay=true)
len = input.int(20, "Length")
mult = input.float(2.0, "Multiplier")
basis = ta.ema(close, len)
rng = mult * ta.atr(len)
plot(basis, title="Basis", color=color.orange)
plot(basis + rng, title="Upper", color=color.blue)
plot(basis - rng, title="Lower", color=color.blue)
`
  ),
  make(
    'Bands and channels',
    'donchian',
    'Donchian Channel',
    'Highest high and lowest low of the last N bars.',
    `//@version=5
indicator("Donchian Channel", shorttitle = "DC", overlay=true)
len = input.int(20, "Length")
up = ta.highest(high, len)
lo = ta.lowest(low, len)
plot(up, title="Upper", color=color.blue)
plot(lo, title="Lower", color=color.blue)
plot((up + lo) / 2, title="Middle", color=color.orange)
`
  ),
  make(
    'Bands and channels',
    'envelope',
    'Moving Average Envelope',
    'SMA with bands at a percentage above and below.',
    `//@version=5
indicator("MA Envelope", shorttitle = "Env", overlay=true)
len = input.int(20, "Length")
pct = input.float(2.5, "Percent")
basis = ta.sma(close, len)
plot(basis, title="Basis", color=color.orange)
plot(basis * (1 + pct / 100), title="Upper", color=color.blue)
plot(basis * (1 - pct / 100), title="Lower", color=color.blue)
`
  ),
  make(
    'Bands and channels',
    'ichimoku',
    'Ichimoku Cloud',
    'Ichimoku Kinko Hyo: Tenkan, Kijun, Senkou A/B (shifted forward) with the cloud between them (green when A is above B, red otherwise) and Chikou (shifted back).',
    `//@version=5
indicator("Ichimoku Cloud", shorttitle = "Ichimoku", overlay=true)
convLen = input.int(9, "Conversion length")
baseLen = input.int(26, "Base length")
spanBLen = input.int(52, "Span B length")
shift = input.int(26, "Displacement")
tenkan = (ta.highest(high, convLen) + ta.lowest(low, convLen)) / 2
kijun = (ta.highest(high, baseLen) + ta.lowest(low, baseLen)) / 2
spanA = (tenkan + kijun) / 2
spanB = (ta.highest(high, spanBLen) + ta.lowest(low, spanBLen)) / 2
plot(tenkan, title="Tenkan", color=color.blue)
plot(kijun, title="Kijun", color=color.red)
plot(close, title="Chikou", color=color.green, offset=-shift + 1)
pA = plot(spanA, title="Senkou A", color=color.teal, offset=shift - 1)
pB = plot(spanB, title="Senkou B", color=color.maroon, offset=shift - 1)
fill(pA, pB, color = spanA > spanB ? color.new(color.green, 85) : color.new(color.red, 85), title="Cloud")
`
  ),
  make(
    'Trend',
    'supertrend',
    'Supertrend',
    'Trailing stop based on ATR: green below the price in an uptrend, red above in a downtrend.',
    `//@version=5
indicator("Supertrend", overlay=true)
factor = input.float(3.0, "Factor")
atrLen = input.int(10, "ATR length")
[st, dir] = ta.supertrend(factor, atrLen)
plot(dir < 0 ? st : na, title="Up trend", color=color.green, linewidth=1, style=plot.style_linebr)
plot(dir < 0 ? na : st, title="Down trend", color=color.red, linewidth=1, style=plot.style_linebr)
`
  ),
  make(
    'Trend',
    'aroon',
    'Aroon',
    'Aroon Up / Down: how recently the highest high and lowest low occurred.',
    `//@version=5
indicator("Aroon")
len = input.int(25, "Length")
up = 100 * (len + ta.highestbars(high, len + 1)) / len
down = 100 * (len + ta.lowestbars(low, len + 1)) / len
plot(up, title="Aroon Up", color=color.green, linewidth=1)
plot(down, title="Aroon Down", color=color.red, linewidth=1)
`
  ),
  make(
    'Trend',
    'vortex',
    'Vortex',
    'Vortex indicator: VI+ and VI-.',
    `//@version=5
indicator("Vortex", shorttitle = "VI")
len = input.int(14, "Length")
vmp = math.sum(math.abs(high - low[1]), len)
vmm = math.sum(math.abs(low - high[1]), len)
str = math.sum(ta.tr, len)
plot(vmp / str, title="VI+", color=color.green, linewidth=1)
plot(vmm / str, title="VI-", color=color.red, linewidth=1)
`
  ),
  make(
    'Trend',
    'chop',
    'Choppiness Index',
    'Choppiness Index: high = sideways market, low = trending market.',
    `//@version=5
indicator("Choppiness Index", shorttitle = "CHOP")
len = input.int(14, "Length")
hline(61.8, "Choppy")
hline(38.2, "Trending")
ci = 100 * math.log10(math.sum(ta.tr, len) / (ta.highest(high, len) - ta.lowest(low, len))) / math.log10(len)
plot(ci, title="CHOP", color=color.blue, linewidth=1)
`
  ),
  make(
    'Trend',
    'elder-ray',
    'Elder Ray',
    'Elder Ray: bull power and bear power around an EMA.',
    `//@version=5
indicator("Elder Ray")
len = input.int(13, "EMA length")
e = ta.ema(close, len)
plot(high - e, title="Bull power", style=plot.style_histogram, color=color.green)
plot(low - e, title="Bear power", style=plot.style_histogram, color=color.red)
`
  ),
  make(
    'Momentum',
    'macd',
    'MACD',
    'MACD: line, signal and histogram (computed with ta.ema).',
    `//@version=5
indicator("MACD")
fastLen = input.int(12, "Fast length")
slowLen = input.int(26, "Slow length")
sigLen = input.int(9, "Signal length")
macdLine = ta.ema(close, fastLen) - ta.ema(close, slowLen)
signalLine = ta.ema(macdLine, sigLen)
hist = macdLine - signalLine
plot(hist, title="Histogram", style=plot.style_histogram, color=color.gray)
plot(macdLine, title="MACD", color=color.blue, linewidth=1)
plot(signalLine, title="Signal", color=color.orange, linewidth=1)
`
  ),
  make(
    'Momentum',
    'ppo',
    'PPO',
    'Percentage Price Oscillator: MACD in percent.',
    `//@version=5
indicator("PPO")
fastLen = input.int(12, "Fast length")
slowLen = input.int(26, "Slow length")
sigLen = input.int(9, "Signal length")
slow = ta.ema(close, slowLen)
ppo = 100 * (ta.ema(close, fastLen) - slow) / slow
sig = ta.ema(ppo, sigLen)
plot(ppo - sig, title="Histogram", style=plot.style_histogram, color=color.gray)
plot(ppo, title="PPO", color=color.blue, linewidth=1)
plot(sig, title="Signal", color=color.orange, linewidth=1)
`
  ),
  make(
    'Momentum',
    'stoch',
    'Stochastic',
    'Stochastic oscillator (%K and %D).',
    `//@version=5
indicator("Stochastic", shorttitle = "Stoch")
kLen = input.int(14, "K length")
dLen = input.int(3, "D smoothing")
hline(80, "Overbought")
hline(20, "Oversold")
k = ta.stoch(close, high, low, kLen)
d = ta.sma(k, dLen)
plot(k, title="%K", color=color.blue, linewidth=1)
plot(d, title="%D", color=color.orange, linewidth=1)
`
  ),
  make(
    'Momentum',
    'stoch-rsi',
    'Stochastic RSI',
    'Stochastic oscillator applied to the RSI.',
    `//@version=5
indicator("Stochastic RSI", shorttitle = "Stoch RSI")
rsiLen = input.int(14, "RSI length")
stochLen = input.int(14, "Stochastic length")
kSmooth = input.int(3, "K smoothing")
dSmooth = input.int(3, "D smoothing")
hline(80, "Overbought")
hline(20, "Oversold")
r = ta.rsi(close, rsiLen)
k = ta.sma(ta.stoch(r, r, r, stochLen), kSmooth)
d = ta.sma(k, dSmooth)
plot(k, title="%K", color=color.blue, linewidth=1)
plot(d, title="%D", color=color.orange, linewidth=1)
`
  ),
  make(
    'Momentum',
    'cci',
    'CCI',
    'Commodity Channel Index.',
    `//@version=5
indicator("CCI")
len = input.int(20, "Length")
hline(100, "Upper")
hline(-100, "Lower")
plot(ta.cci(hlc3, len), title="CCI", color=color.teal, linewidth=1)
`
  ),
  make(
    'Momentum',
    'wpr',
    'Williams %R',
    'Williams %R (-100 to 0).',
    `//@version=5
indicator("Williams %R", shorttitle = "%R")
len = input.int(14, "Length")
hline(-20, "Overbought")
hline(-80, "Oversold")
plot(ta.wpr(len), title="%R", color=color.purple, linewidth=1)
`
  ),
  make(
    'Momentum',
    'roc',
    'ROC',
    'Rate of change, in percent.',
    `//@version=5
indicator("ROC")
len = input.int(12, "Length")
hline(0, "Zero")
plot(ta.roc(close, len), title="ROC", color=color.blue, linewidth=1)
`
  ),
  make(
    'Momentum',
    'mom',
    'Momentum',
    'Momentum: close minus the close N bars ago.',
    `//@version=5
indicator("Momentum")
len = input.int(10, "Length")
hline(0, "Zero")
plot(ta.mom(close, len), title="MOM", color=color.orange, linewidth=1)
`
  ),
  make(
    'Momentum',
    'tsi',
    'True Strength Index',
    'True Strength Index with its signal line.',
    `//@version=5
indicator("True Strength Index", shorttitle = "TSI")
longLen = input.int(25, "Long length")
shortLen = input.int(13, "Short length")
sigLen = input.int(7, "Signal length")
t = 100 * ta.tsi(close, shortLen, longLen)
hline(0, "Zero")
plot(t, title="TSI", color=color.blue, linewidth=1)
plot(ta.ema(t, sigLen), title="Signal", color=color.orange, linewidth=1)
`
  ),
  make(
    'Momentum',
    'kst',
    'Know Sure Thing',
    'Know Sure Thing (Pring): weighted sum of four smoothed rates of change, with its signal line.',
    `//@version=5
indicator("Know Sure Thing", shorttitle = "KST")
roc1 = input.int(10, "ROC length #1", inline = "pair1", group = "Lengths")
sma1 = input.int(10, "SMA length #1", inline = "pair1", group = "Lengths")
roc2 = input.int(15, "ROC length #2", inline = "pair2", group = "Lengths")
sma2 = input.int(10, "SMA length #2", inline = "pair2", group = "Lengths")
roc3 = input.int(20, "ROC length #3", inline = "pair3", group = "Lengths")
sma3 = input.int(10, "SMA length #3", inline = "pair3", group = "Lengths")
roc4 = input.int(30, "ROC length #4", inline = "pair4", group = "Lengths")
sma4 = input.int(15, "SMA length #4", inline = "pair4", group = "Lengths")
sigLen = input.int(9, "Signal length", group = "Lengths")
kst = ta.sma(ta.roc(close, roc1), sma1) + 2 * ta.sma(ta.roc(close, roc2), sma2) + 3 * ta.sma(ta.roc(close, roc3), sma3) + 4 * ta.sma(ta.roc(close, roc4), sma4)
hline(0, "Zero")
plot(kst, title="KST", color=color.green, linewidth=1)
plot(ta.sma(kst, sigLen), title="Signal", color=color.red, linewidth=1)
`
  ),
  make(
    'Momentum',
    'cmo',
    'Chande Momentum Oscillator',
    'Chande Momentum Oscillator (-100 to 100).',
    `//@version=5
indicator("Chande Momentum Oscillator", shorttitle = "ChandeMO")
len = input.int(9, "Length")
hline(0, "Zero")
plot(ta.cmo(close, len), title="CMO", color=color.fuchsia, linewidth=1)
`
  ),
  make(
    'Momentum',
    'ao',
    'Awesome Oscillator',
    'Awesome Oscillator: SMA(5) minus SMA(34) of the bar midpoint.',
    `//@version=5
indicator("Awesome Oscillator", shorttitle = "AO")
fastLen = input.int(5, "Fast length")
slowLen = input.int(34, "Slow length")
plot(ta.sma(hl2, fastLen) - ta.sma(hl2, slowLen), title="AO", style=plot.style_histogram, color=color.teal)
`
  ),
  make(
    'Momentum',
    'uo',
    'Ultimate Oscillator',
    'Ultimate Oscillator (Larry Williams): three time frames combined.',
    `//@version=5
indicator("Ultimate Oscillator", shorttitle = "UO")
l1 = input.int(7, "Fast length")
l2 = input.int(14, "Middle length")
l3 = input.int(28, "Slow length")
lowMin = math.min(low, close[1])
bp = close - lowMin
trueRange = math.max(high, close[1]) - lowMin
a1 = math.sum(bp, l1) / math.sum(trueRange, l1)
a2 = math.sum(bp, l2) / math.sum(trueRange, l2)
a3 = math.sum(bp, l3) / math.sum(trueRange, l3)
hline(70, "Overbought")
hline(30, "Oversold")
plot(100 * (4 * a1 + 2 * a2 + a3) / 7, title="UO", color=color.purple, linewidth=1)
`
  ),
  make(
    'Momentum',
    'trix',
    'TRIX',
    'TRIX: rate of change of a triple-smoothed EMA, in hundredths of a percent.',
    `//@version=5
indicator("TRIX")
len = input.int(15, "Length")
e3 = ta.ema(ta.ema(ta.ema(close, len), len), len)
hline(0, "Zero")
plot(100 * ta.roc(e3, 1), title="TRIX", color=color.red, linewidth=1)
`
  ),
  make(
    'Momentum',
    'coppock',
    'Coppock Curve',
    'Coppock Curve: weighted moving average of the sum of two rates of change.',
    `//@version=5
indicator("Coppock Curve")
longRoc = input.int(14, "Long ROC")
shortRoc = input.int(11, "Short ROC")
wmaLen = input.int(10, "WMA length")
hline(0, "Zero")
plot(ta.wma(ta.roc(close, longRoc) + ta.roc(close, shortRoc), wmaLen), title="Coppock", color=color.blue, linewidth=1)
`
  ),
  make(
    'Volatility',
    'bb-pctb',
    'Bollinger %B',
    'Position of the close inside the Bollinger Bands (0 = lower band, 1 = upper band).',
    `//@version=5
indicator("Bollinger %B", shorttitle = "BB %B")
len = input.int(20, "Length")
mult = input.float(2.0, "Multiplier")
basis = ta.sma(close, len)
dev = mult * ta.stdev(close, len)
hline(1, "Upper")
hline(0, "Lower")
plot((close - (basis - dev)) / (2 * dev), title="%B", color=color.blue, linewidth=1)
`
  ),
  make(
    'Volatility',
    'bb-width',
    'Bollinger BandWidth',
    'Width of the Bollinger Bands relative to the middle band, in percent.',
    `//@version=5
indicator("Bollinger BandWidth", shorttitle = "BBW")
len = input.int(20, "Length")
mult = input.float(2.0, "Multiplier")
basis = ta.sma(close, len)
dev = mult * ta.stdev(close, len)
plot(100 * (2 * dev) / basis, title="BandWidth", color=color.orange, linewidth=1)
`
  ),
  make(
    'Volatility',
    'hist-vol',
    'Historical Volatility',
    'Annualized standard deviation of the daily log returns, in percent.',
    `//@version=5
indicator("Historical Volatility", shorttitle = "HV")
len = input.int(20, "Length")
periods = input.int(252, "Periods per year")
plot(100 * ta.stdev(math.log(close / close[1]), len) * math.sqrt(periods), title="HV", color=color.red, linewidth=1)
`
  ),
  make(
    'Volatility',
    'stdev',
    'Standard Deviation',
    'Standard deviation of the close.',
    `//@version=5
indicator("Standard Deviation", shorttitle = "StdDev")
len = input.int(20, "Length")
plot(ta.stdev(close, len), title="StDev", color=color.purple, linewidth=1)
`
  ),
  make(
    'Volume',
    'obv',
    'On-Balance Volume',
    'On-Balance Volume: running total of the volume, signed by the direction of the close.',
    `//@version=5
indicator("On-Balance Volume", shorttitle = "OBV")
plot(ta.obv, title="OBV", color=color.blue, linewidth=1)
`
  ),
  make(
    'Volume',
    'adl',
    'Accumulation / Distribution',
    'Accumulation / Distribution line.',
    `//@version=5
indicator("Accumulation / Distribution", shorttitle = "Accum/Dist")
plot(ta.accdist, title="A/D", color=color.teal, linewidth=1)
`
  ),
  make(
    'Volume',
    'cmf',
    'Chaikin Money Flow',
    'Chaikin Money Flow: volume-weighted accumulation over N bars.',
    `//@version=5
indicator("Chaikin Money Flow", shorttitle = "CMF")
len = input.int(20, "Length")
mfv = high != low ? ((close - low) - (high - close)) / (high - low) * volume : 0
hline(0, "Zero")
plot(math.sum(mfv, len) / math.sum(volume, len), title="CMF", color=color.green, linewidth=1)
`
  ),
  make(
    'Volume',
    'chaikin-osc',
    'Chaikin Oscillator',
    'Chaikin Oscillator: EMA(3) minus EMA(10) of the Accumulation / Distribution line.',
    `//@version=5
indicator("Chaikin Oscillator", shorttitle = "Chaikin Osc")
fastLen = input.int(3, "Fast length")
slowLen = input.int(10, "Slow length")
adl = ta.accdist
hline(0, "Zero")
plot(ta.ema(adl, fastLen) - ta.ema(adl, slowLen), title="Chaikin", color=color.blue, linewidth=1)
`
  ),
  make(
    'Volume',
    'mfi',
    'Money Flow Index',
    'Money Flow Index: a volume-weighted RSI (0-100).',
    `//@version=5
indicator("Money Flow Index", shorttitle = "MFI")
len = input.int(14, "Length")
hline(80, "Overbought")
hline(20, "Oversold")
plot(ta.mfi(hlc3, len), title="MFI", color=color.purple, linewidth=1)
`
  ),
  make(
    'Volume',
    'force',
    'Force Index',
    'Force Index: EMA of the volume times the change of the close.',
    `//@version=5
indicator("Force Index", shorttitle = "EFI")
len = input.int(13, "Length")
hline(0, "Zero")
plot(ta.ema(ta.change(close) * volume, len), title="Force", color=color.orange, linewidth=1)
`
  ),
  make(
    'Volume',
    'vol-osc',
    'Volume Oscillator',
    'Volume Oscillator: difference between two EMAs of the volume, in percent.',
    `//@version=5
indicator("Volume Oscillator", shorttitle = "Volume Osc")
fastLen = input.int(5, "Fast length")
slowLen = input.int(10, "Slow length")
slow = ta.ema(volume, slowLen)
hline(0, "Zero")
plot(100 * (ta.ema(volume, fastLen) - slow) / slow, title="Volume Osc", style=plot.style_histogram, color=color.gray)
`
  ),
  make(
    'Volume',
    'eom',
    'Ease of Movement',
    'Ease of Movement: price change relative to volume and range.',
    `//@version=5
indicator("Ease of Movement", shorttitle = "EOM")
len = input.int(14, "Length")
dm = (high + low) / 2 - (high[1] + low[1]) / 2
br = high != low ? (volume / 1000000) / (high - low) : 0
raw = br != 0 ? dm / br : 0
hline(0, "Zero")
plot(ta.sma(raw, len), title="EOM", color=color.teal, linewidth=1)
`
  ),
  make(
    'Volume',
    'pvt',
    'Price Volume Trend',
    'Price Volume Trend.',
    `//@version=5
indicator("Price Volume Trend", shorttitle = "PVT")
plot(ta.pvt, title="PVT", color=color.blue, linewidth=1)
`
  ),
  make(
    'Volume',
    'klinger',
    'Klinger Volume Oscillator',
    'Klinger Volume Oscillator: fast EMA minus slow EMA of the volume signed by the direction of the typical price, with a signal line.',
    `//@version=5
indicator("Klinger Volume Oscillator", shorttitle = "KVO")
fastLen = input.int(34, "Fast length")
slowLen = input.int(55, "Slow length")
sigLen = input.int(13, "Signal length")
sv = ta.change(hlc3) >= 0 ? volume : -volume
kvo = ta.ema(sv, fastLen) - ta.ema(sv, slowLen)
hline(0, "Zero")
plot(kvo, title="KVO", color=color.blue, linewidth=1)
plot(ta.ema(kvo, sigLen), title="Signal", color=color.orange, linewidth=1)
`
  ),
  make(
    'Momentum',
    'connors-rsi',
    'Connors RSI',
    'Connors RSI: average of a short RSI of the close, an RSI of the up/down streak and the percent rank of the 1-bar change. Overbought above 90, oversold below 10.',
    `//@version=5
indicator("Connors RSI", shorttitle = "CRSI")
rsiLen = input.int(3, "RSI length")
streakLen = input.int(2, "Up/down streak length")
rankLen = input.int(100, "Percent rank length")
ob = input.int(90, "Overbought")
os = input.int(10, "Oversold")
ud = 0.0
ud := close > close[1] ? (nz(ud[1]) >= 0 ? nz(ud[1]) + 1 : 1) : close < close[1] ? (nz(ud[1]) <= 0 ? nz(ud[1]) - 1 : -1) : 0
crsi = (ta.rsi(close, rsiLen) + ta.rsi(ud, streakLen) + ta.percentrank(ta.roc(close, 1), rankLen)) / 3
hline(ob, "Overbought")
hline(50, "Middle")
hline(os, "Oversold")
plot(crsi, title="CRSI", color=color.purple, linewidth=1)
`
  ),
  make(
    'Momentum',
    'reverse-rsi',
    "Cutler's Reverse RSI",
    "Reverse RSI on Cutler's RSI (simple averages): the closing price that puts the RSI at each level. Lines on the price, and a table with the distance to each one.",
    `//@version=5
indicator("Cutler's Reverse RSI", shorttitle = "Rev RSI", overlay = true)
gL = 'Levels'
len = input.int(14, "RSI length", minval = 2, group = gL)
upLevel = input.float(70, "Upper level", minval = 1, maxval = 99, inline = 'lv', group = gL)
midLevel = input.float(50, "Middle level", minval = 1, maxval = 99, inline = 'lv', group = gL)
lowLevel = input.float(30, "Lower level", minval = 1, maxval = 99, inline = 'lv', group = gL)
showExt = input.bool(false, "Extreme levels", inline = 'ext', group = gL, tooltip = 'Two more lines, and their rows in the table.')
topLevel = input.float(80, "High", minval = 1, maxval = 99, inline = 'ext', group = gL)
botLevel = input.float(20, "Low", minval = 1, maxval = 99, inline = 'ext', group = gL)
maxFall = input.float(60, "Largest fall drawn (%)", minval = 5, maxval = 100, step = 5, group = gL, tooltip = 'The lower lines stop where the level needs a larger fall than this in a single bar. The table keeps the price. 100 = draw every price above zero.')
gT = 'Table'
showTable = input.bool(true, "Show table", inline = 'tb', group = gT)
tablePos = input.string('Top right', "Position", options = ['Top right', 'Bottom right', 'Top left', 'Bottom left'], inline = 'tb', group = gT)
rowList = input.string('25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75', "RSI levels", group = gT, tooltip = 'One row for each, separated by commas. The levels drawn on the chart are always added. Empty: only those.')
barsShown = input.string('Both', "Prices for", options = ['Both', 'This bar', 'Next bar'], inline = 'tc', group = gT, tooltip = 'This bar: where it has to close; these prices stay still until it ends. Next bar: as if this one closed now; they move with the price.')
testMove = input.float(0, "Test a move (%)", minval = -99, step = 1, inline = 'tc', group = gT, tooltip = 'Adds a row: the RSI if the bar closes this far from the last price, for example -10. 0 = no row.')

// Rises and falls of the last len - 1 changes: the bar to come brings the last one
ch = nz(ta.change(close))
gNow = math.sum(math.max(ch, 0), len - 1)
lNow = math.sum(math.max(-ch, 0), len - 1)
ready = bar_index >= len
base = close[1]
g = gNow[1]
l = lNow[1]

// Cutler's RSI of this bar
up = g + math.max(close - base, 0)
dn = l + math.max(base - close, 0)
rsi = not ready ? na : up + dn == 0 ? 50 : 100 * up / (up + dn)

// Close that puts the RSI at a level: the missing rise, or the fall that is needed
kTop = topLevel / (100 - topLevel)
kUp = upLevel / (100 - upLevel)
kMid = midLevel / (100 - midLevel)
kLow = lowLevel / (100 - lowLevel)
kBot = botLevel / (100 - botLevel)
pTop = kTop * l > g ? base + (kTop * l - g) : base - (g / kTop - l)
pUp = kUp * l > g ? base + (kUp * l - g) : base - (g / kUp - l)
pMid = kMid * l > g ? base + (kMid * l - g) : base - (g / kMid - l)
pLow = kLow * l > g ? base + (kLow * l - g) : base - (g / kLow - l)
pBot = kBot * l > g ? base + (kBot * l - g) : base - (g / kBot - l)

// A price of zero or less does not exist: the RSI cannot fall that low in one bar, and the line stops.
// The lower lines also stop at a price that only a crash would reach, instead of diving out of the chart.
floor = math.max(0, base * (1 - maxFall / 100))
plot(ready and showExt and pTop > 0 ? pTop : na, title="Extreme high", color=color.new(color.red, 45), linewidth=1, style=plot.style_linebr)
plot(ready and pUp > 0 ? pUp : na, title="Upper", color=color.red, linewidth=1, style=plot.style_linebr)
plot(ready and pMid > 0 ? pMid : na, title="Middle", color=color.gray, linewidth=1, style=plot.style_linebr)
plot(ready and pLow > floor ? pLow : na, title="Lower", color=color.green, linewidth=1, style=plot.style_linebr)
plot(ready and showExt and pBot > floor ? pBot : na, title="Extreme low", color=color.new(color.green, 45), linewidth=1, style=plot.style_linebr)

alertcondition(ta.crossover(rsi, upLevel), "RSI above the upper level", "Rev RSI: close above the upper line")
alertcondition(ta.crossunder(rsi, lowLevel), "RSI below the lower level", "Rev RSI: close below the lower line")
alertcondition(ta.cross(rsi, midLevel), "RSI crosses the middle level", "Rev RSI: close across the middle line")

var table tb = table.new(tablePos == 'Top right' ? position.top_right : tablePos == 'Bottom right' ? position.bottom_right : tablePos == 'Top left' ? position.top_left : position.bottom_left, 6, 28, bgcolor = color.new(#131722, 8), frame_color = color.new(#787b86, 50), frame_width = 1, border_width = 0)
if showTable and barstate.islast and ready
    txt = #d1d4dc
    muted = #9598a1
    rise = #26a69a
    fall = #ef5350
    table.clear(tb, 0, 0, 5, 27)
    // Room for the marks of the price axis, which cover the right edge
    if str.endswith(tablePos, 'right')
        table.cell(tb, 5, 0, '     ', text_size = size.small)
    table.cell(tb, 0, 0, 'RSI ' + str.tostring(len), text_color = muted, text_size = size.small, text_halign = text.align_left)
    table.cell(tb, 1, 0, str.tostring(rsi, '0.0'), text_color = rsi >= upLevel ? fall : rsi <= lowLevel ? rise : txt, text_size = size.small, text_halign = text.align_right)
    drawn = showExt ? array.from(topLevel, upLevel, midLevel, lowLevel, botLevel) : array.from(upLevel, midLevel, lowLevel)
    levels = array.new_float()
    for lv in drawn
        if not array.includes(levels, lv)
            array.push(levels, lv)
    for part in str.split(rowList, ',')
        lv = str.tonumber(str.trim(part))
        if not na(lv) and lv > 0 and lv < 100 and not array.includes(levels, lv) and array.size(levels) < 25
            array.push(levels, lv)
    array.sort(levels, order.descending)
    for side = 0 to 1
        if barsShown == 'Both' or barsShown == (side == 0 ? 'This bar' : 'Next bar')
            col = side == 1 and barsShown == 'Both' ? 3 : 1
            b0 = side == 0 ? base : close
            g0 = side == 0 ? g : gNow
            l0 = side == 0 ? l : lNow
            // The RSI if the price fell to zero: nothing below it can be reached
            least = 100 * g0 / (g0 + l0 + b0)
            table.cell(tb, col, 1, side == 0 ? 'This bar' : 'Next bar', text_color = muted, text_size = size.tiny, text_halign = text.align_right)
            table.cell(tb, col + 1, 1, 'Move', text_color = muted, text_size = size.tiny, text_halign = text.align_right)
            for i = 0 to array.size(levels) - 1
                lv = array.get(levels, i)
                k = lv / (100 - lv)
                p = k * l0 > g0 ? b0 + (k * l0 - g0) : b0 - (g0 / k - l0)
                move = 100 * (p / close - 1)
                table.cell(tb, 0, i + 2, str.tostring(lv), text_color = not array.includes(drawn, lv) or lv == midLevel ? muted : lv > midLevel ? fall : rise, text_size = size.small, text_halign = text.align_left)
                table.cell(tb, col, i + 2, p > 0 ? str.tostring(p, format.mintick) : 'out of reach', text_color = p > 0 ? txt : muted, text_size = size.small, text_halign = text.align_right)
                table.cell(tb, col + 1, i + 2, p > 0 ? (move >= 0 ? '+' : '') + str.tostring(move, '0.0') + '%' : 'min ' + str.tostring(least, '0.0'), text_color = p > 0 ? (move >= 0 ? rise : fall) : muted, text_size = size.small, text_halign = text.align_right)
            if testMove != 0
                t = close * (1 + testMove / 100)
                tu = g0 + math.max(t - b0, 0)
                td = l0 + math.max(b0 - t, 0)
                row = array.size(levels) + 2
                table.cell(tb, 0, row, (testMove > 0 ? '+' : '') + str.tostring(testMove) + '%', text_color = muted, text_size = size.small, text_halign = text.align_left)
                table.cell(tb, col, row, str.tostring(t, format.mintick), text_color = txt, text_size = size.small, text_halign = text.align_right)
                table.cell(tb, col + 1, row, 'RSI ' + str.tostring(tu + td == 0 ? 50 : 100 * tu / (tu + td), '0.0'), text_color = txt, text_size = size.small, text_halign = text.align_right)
`
  ),
  make(
    'Trend',
    'chandelier',
    'Chandelier Exit',
    'Chandelier Exit (Chuck LeBeau): trailing stop at a multiple of the ATR from the highest high (long) or lowest low (short), flipping side when the close crosses it.',
    `//@version=5
indicator("Chandelier Exit", shorttitle = "CE", overlay = true)
len = input.int(22, "ATR period")
mult = input.float(3.0, "ATR multiplier", step = 0.1)
useClose = input.bool(true, "Use close for extremums")
a = mult * ta.atr(len)
longStop = (useClose ? ta.highest(close, len) : ta.highest(high, len)) - a
longPrev = nz(longStop[1], longStop)
longStop := close[1] > longPrev ? math.max(longStop, longPrev) : longStop
shortStop = (useClose ? ta.lowest(close, len) : ta.lowest(low, len)) + a
shortPrev = nz(shortStop[1], shortStop)
shortStop := close[1] < shortPrev ? math.min(shortStop, shortPrev) : shortStop
dir = 1
dir := close > shortPrev ? 1 : close < longPrev ? -1 : nz(dir[1], 1)
plot(dir == 1 ? longStop : na, title="Long stop", color=color.green, style=plot.style_linebr, linewidth=2)
plot(dir == -1 ? shortStop : na, title="Short stop", color=color.red, style=plot.style_linebr, linewidth=2)
plotshape(dir == 1 and dir[1] == -1 ? longStop : na, title="Buy", style=shape.circle, location=location.absolute, color=color.green, size=size.tiny)
plotshape(dir == -1 and dir[1] == 1 ? shortStop : na, title="Sell", style=shape.circle, location=location.absolute, color=color.red, size=size.tiny)
`
  ),
  make(
    'Volatility',
    'ttm-squeeze',
    'TTM Squeeze',
    'TTM Squeeze (John Carter): Bollinger Bands inside the Keltner Channel = squeeze on (red dots), released = green dots. The histogram is the momentum, brighter while it grows.',
    `//@version=5
indicator("TTM Squeeze", shorttitle = "Squeeze")
len = input.int(20, "Length")
bbMult = input.float(2.0, "Bollinger multiplier", step = 0.1)
kcMult = input.float(1.5, "Keltner ATR multiplier", step = 0.1)
basis = ta.sma(close, len)
dev = bbMult * ta.stdev(close, len)
rangeK = kcMult * ta.atr(len)
sqzOn = basis - dev > basis - rangeK and basis + dev < basis + rangeK
mid = math.avg(math.avg(ta.highest(high, len), ta.lowest(low, len)), basis)
mom = ta.linreg(close - mid, len, 0)
col = mom >= 0 ? (mom > nz(mom[1]) ? color.aqua : color.blue) : (mom < nz(mom[1]) ? color.red : color.yellow)
plot(mom, title="Momentum", style=plot.style_histogram, color=col, linewidth=3)
plot(0, title="Squeeze", style=plot.style_circles, color=sqzOn ? color.red : color.green, linewidth=3)
`
  )
]

// Visible Range Volume Profile: drawn by the app (lib/VrvpPrimitive.ts) from the candles on screen.
// The code below only declares the settings shown in the legend cogwheel; it is never run.
const VRVP: ScriptDef = {
  ...make(
    'Volume',
    'vrvp',
    'Visible Range Volume Profile (VRVP)',
    'Volume by price of the candles on screen (up / down volume, value area, point of control). Follows scrolling and zooming.',
    `//@version=5
indicator("Visible Range Volume Profile", shorttitle = "VRVP", overlay = true)
rows = input.int(100, "Rows", minval = 2, maxval = 200, inline = "size", group = "Profile")
va = input.int(30, "Value area %", minval = 1, maxval = 100, inline = "size", group = "Profile")
width = input.int(10, "Width %", minval = 5, maxval = 90, inline = "size", group = "Profile")
placement = input.string("Left", "Placement", options = ["Left", "Right"], inline = "place", group = "Profile")
opacity = input.int(60, "Opacity %", minval = 5, maxval = 100, inline = "place", group = "Profile")
upc = input.color(#2962ff59, "Up color", inline = "bars", group = "Colors")
dnc = input.color(#fb8c0059, "Down color", inline = "bars", group = "Colors")
poc = input.color(#f23645, "POC color", inline = "bars", group = "Colors")
vaup = input.color(#2962ffb3, "Value area up color", inline = "va", group = "Colors")
vadn = input.color(#fb8c00b3, "Value area down color", inline = "va", group = "Colors")
`
  ),
  native: 'vrvp'
}

// Drawn by the app (lib/quoteVolumeRun.ts): scripts receive one volume only. The code declares the settings.
const QUOTE_VOLUME: ScriptDef = {
  ...make(
    'Volume',
    'quote-volume',
    'Volume in Quote Currency',
    'Money traded per bar, in the currency of the price: USDT for BTCUSDT, dollars for a US stock (or in the base currency, see the settings). Full color: figure given by the source. Pale color, "(estimated)" in the legend: volume x average price of the bar, when the source does not give it.',
    `//@version=5
indicator("Volume in Quote Currency", shorttitle = "Quote Vol")
unit = input.string("Quote currency", "Volume in", options = ["Quote currency", "Base currency"], tooltip = "BTCUSDT: quote = USDT, base = BTC. For a stock, base = shares.")
ma = input.bool(false, "Moving average", inline = "ma")
length = input.int(20, "Length", minval = 1, inline = "ma")
upc = input.color(#26a69a99, "Up", inline = "c", group = "Colors")
dnc = input.color(#ef535099, "Down", inline = "c", group = "Colors")
upe = input.color(#26a69a4d, "Up, estimated", inline = "e", group = "Colors")
dne = input.color(#ef53504d, "Down, estimated", inline = "e", group = "Colors")
mac = input.color(#ff9800, "Average color", group = "Colors")
`
  ),
  native: 'quoteVolume'
}

// The volume of the price pane is not a script: it is known by this id in the favorites and the descriptions
export const VOLUME_ID = 'native:volume'

// Detailed descriptions, by script id
export const SCRIPT_DOCS: Readonly<Record<string, string>> = {
  ...CORE_DOCS,
  ...NS_DOCS,
  ...MC_DOCS
}

export const BUILTIN_SCRIPTS: ScriptDef[] = [
  ...CORE_SCRIPTS,
  QUOTE_VOLUME,
  VRVP,
  ...SIGNAL_SCRIPTS,
  ...PATTERN_SCRIPTS,
  ...CHART_PATTERN_SCRIPTS,
  ...AUTO_DRAW_SCRIPTS,
  ...CRYPTO_SCRIPTS,
  ...MACRO_SCRIPTS,
  ...NS_SCRIPTS
].map((s) => (SCRIPT_DOCS[s.id] ? { ...s, doc: SCRIPT_DOCS[s.id] } : s))
