// Descriptions of the NS suite, by script id (marks: ../scriptDoc.ts). They explain what is on the chart: every color,
// mark and label with its condition, for the default settings. Change them with the script.

const DIVERGENCES = `
## Divergences
A line between two turning points of the oscillator when the price disagrees with them. Compared with the wicks by default.
- [green] **Bull**: the price makes a lower low, the oscillator a higher low. The fall loses strength.
- [red] **Bear**: the price makes a higher high, the oscillator a lower high. The rise loses strength.
- [teal] **H Bull** (hidden): the price makes a higher low, the oscillator a lower low. Continuation of a rise.
- [fuchsia] **H Bear** (hidden): the price makes a lower high, the oscillator a higher high. Continuation of a fall.
- Dashed line and a **?** (Bull?, H Bear?...): the divergence may be forming, its last point is not confirmed. It becomes a plain one, or disappears.
The label sits on the turning point, but a confirmed divergence is only known \`Right\` bars later (4 by default).`

const SECOND = `
\`Second divergences\` (off by default) adds a set on another source, with a 2 in its labels: [lime] Bull 2, [orange] Bear 2, [aqua] H Bull 2, [purple] H Bear 2.`

const OBOS = `
## Levels
- [#ef5350] Dotted lines at 80 and 90, red band between them: overbought, then extreme.
- [#2196f3] Dotted lines at 20 and 10, blue band between them: oversold, then extreme.
- [green] Dashed line at 65: a reading above it is typical of a strong rise.
- [red] Dashed line at 35: a reading below it is typical of a strong fall.
- [white] Dotted line at 50: the middle.`

const levels = (ob: number, os: number): string => `
## Levels
- [gray] Dotted lines at ${ob} (overbought) and ${os} (oversold). \`Fill beyond the levels\` colors the zones past them.`

const TTM_DOTS = `- No dot: no squeeze, the Bollinger Bands are wider than every Keltner Channel.
- [yellow] **Yellow, low**: the bands are inside the widest channel (2 times the average range). The market starts to calm down.
- [orange] **Orange, medium**: inside the middle channel (1.5 times). The classic squeeze.
- [red] **Red, high**: inside the narrow channel (1 time).
- [fuchsia] **Fuchsia, extreme**: inside 0.85 times the average range. Rare.`

const GAPS = `A gap here is a price level, not a hole between two candles: the price where a trend left a very calm market. The price often comes back to it.
## Background
The ADX is under 13: no trend at all (absent ADX).
- [gray] Darker gray: the ADX is still flat or falling.
- [silver] Lighter gray: still under 13, but it just rose by 6 % or more in one bar. The early gaps start here.
## Open gaps
The line is the level, the color fills the space between it and the candles. Two series run at once:
- [aqua] **Early**, level above the price. [fuchsia] **Early**, level below the price. Starts as soon as the ADX wakes up, at the close before.
- [green] **Confirmed**, level above the price. [orange] **Confirmed**, level below the price. Starts once the ADX is above 13, at the open of that bar.
- Color strength: how much the price is heading for the level. For a level above: strongest when the close is above a rising average, medium when that average does not rise, weakest when the close is below it. For a level below, the mirror. The average is slower as the gap gets older (8 EMA, then 14 RMA, 50 SMA, 100 SMA).
A gap ends when the price touches its level (not on its first bar), or when the ADX falls back under its limit.`

const SATY = `- Fast ribbon, between the 8 and 21 EMA: [green] 8 above 21, [red] 8 below 21.
- Slow ribbon, between the 21 and 34 EMA: [aqua] 21 above 34, [orange] 21 below 34.
- [white] White line: the 8 EMA. [purple] Purple line: the 48 EMA, the slowest one.
- [aqua] Flag under a bar: the 13 EMA (conviction) crosses above the 48 EMA. [yellow] Flag above a bar: it crosses below.`

const VOLUME_SPLIT =
  'The buy / sell split is an estimate from where each candle closes in its range (a close near the high counts mostly as buying): the sources do not give the real one.'

const HULL = `- [#00ff00] Green: the average is higher than two bars ago. [#ff0000] Red: it is lower.
- The band is the space between the average and the same line two bars earlier: wide when it moves fast, pinched when it turns.`

const CHANDELIER = `- [aqua] Dots under the price: long mode. The stop is the highest high since the trend changed (20 bars at most) minus 3 ATR.
- [purple] Dots above the price: short mode. The lowest low plus 3 ATR.
- The side changes when a candle **closes** beyond the dots; a wick is not enough.`

const SUPPORTS = `- [red] Resistance, [green] support: the last major high and low, with 14 bars on each side.
- The color says where the price stands: a resistance turns [green] green once the price is above it, a support turns [red] red once the price is below it.
- The thick line at the right end extends the current level up to the last bar.
Dots are drawn back where the level started, but a new level is only known 14 bars later. After about 75 bars without a break, the next turning point replaces a level even if it is less extreme.`

const TD = `The number counts the candles in a row whose close is above (or below) the close four bars earlier. Only 7 to 13 are shown.
- [red] Red number and ▼ above the bar: up count. The rise is getting old, watch for a pause or a drop.
- [green] Green number and ▲ under the bar: down count. The fall is getting old, watch for a pause or a bounce.
- ⛔️ on an up count, ✅ on a down count: the 9 and the 13, the two counts that matter most.
The count simply goes on from 9 to 13, and one candle that breaks the rule sets it back to zero. In a strong trend it can reach 13 without any reaction.`

const ADX_DOTS = `- [green] Green: +DI above -DI, the buyers lead. [red] Red: -DI above +DI.
- Strength of the color: strength of the trend. Invisible under an ADX of 25, almost transparent at 25, full at 75.`

const DMI = `- [aqua] **+DI**: strength of the upward moves. [red] **-DI**: strength of the downward moves. The higher one leads.
- **ADX** (thick line): strength of the trend, whatever its direction. Its color goes by steps: [fuchsia] under 13, no trend; [yellow] yellow, faint from 13 to 25, half from 25 to 35, full from 35 to 50; [orange] above 50, extreme.
## Histogram (gap between +DI and -DI)
- [aqua] Buyers lead, and their lead grows. [blue] Buyers lead, but it shrinks.
- [red] Sellers lead, and their lead grows. [maroon] Sellers lead, but it shrinks.
- [gray] Both are under 28: too weak to read.
## Background
- [fuchsia] The ADX is under 13: no trend, often before a new one starts.
- [red] **Close long**: the ADX was above 30, in a rise, and just turned down.
- [lime] **Close short**: the same in a fall.
- [blue] **Continuation**, up: above 30, the ADX turns up again while the buyers lead. [orange] The same while the sellers lead.
The close signals come early and often: a continuation color that follows cancels them.
## Dots at the top
- [green] Confirmed rise, [red] confirmed fall: the ADX is above 30.
- No dot: no such trend, or the ADX has just peaked. They come back with a continuation, or when the ADX crosses 30 again.`

const MACD_BARS = (zero: string): string =>
  `- Histogram, the line minus its signal: [#26A69A] above ${zero} and growing, [#B2DFDB] above and shrinking, [#FF5252] below and growing, [#FFCDD2] below and shrinking.`

export const NS_DOCS: Record<string, string> = {
  'builtin:ns-rsi': `RSI (14) with its own moving average, to see at a glance whether momentum rises or falls.
## Lines
- [white] RSI 14. A fainter line is the second RSI (7 bars), off by default.
- RSI EMA (9), thick: [lime] rising, [red] falling. Its change of color is the change of momentum.${OBOS}${DIVERGENCES}${SECOND}`,

  'builtin:ns-macd': `Distance between two averages (12 and 26 EMA) in % of the slow one: a MACD that can be compared from one ticker to another.
## Lines and columns
- [#2962FF] PPO line: above zero, the fast average is above the slow one.
- [#FF6D00] Signal line: the average (9) of the PPO line.
${MACD_BARS('zero')}
## Marks
- Dot on the signal line: [teal] the PPO line crosses above it, [maroon] it crosses below.
- Triangle: [green] at the bottom, [red] at the top. Same crosses as the dots, easier to spot.
- Pale dot at the edge: early warning. The PPO line passes over the lowest ([green] bottom) or under the highest ([red] top) of the last 4 values of a faster signal. It comes earlier and is wrong more often.
The \`Amplifier\` adapts the height of the waves to the volatility of the ticker: compare shapes, not exact values.${DIVERGENCES}${SECOND}`,

  'builtin:ns-dmi': `Direction and strength of the trend: who leads, how strongly, and when it runs out of breath.
## Lines
${DMI}
## Off by default
- \`DI cross dots on ADX\`: [green] +DI crosses above -DI, [red] it crosses below.`,

  'builtin:ns-stoch': `Where the close sits between the lowest low (0) and the highest high (100) of the last 14 bars.
## Lines
- [fuchsia] %K: the raw position.
- [yellow] %D: its 3-bar average. %K crossing %D is the usual signal, mostly watched beyond the levels.${levels(80, 20)}${DIVERGENCES}`,

  'builtin:ns-stochrsi': `The stochastic applied to the RSI instead of the price: where the RSI sits in its own recent range. Much faster than the RSI, and it stays at 0 or 100 in a strong trend.
## Lines
- [#2962FF] K, smoothed over 3 bars.
- [#FF6D00] D: the average of K. K crossing D is the usual signal.${levels(80, 20)}${DIVERGENCES}`,

  'builtin:ns-hvp': `How volatile the market is compared with its own past year: 80 means that the volatility is higher than on 80 % of the last 252 bars. It says nothing about direction.
## Lines
- [aqua] Pale columns: the percentile of the current volatility (30 bars).
- [blue] Line: its average. Columns above the line: volatility is rising; below: it is calming down.
## Reading it
- Low values: a calm market, and calm periods end in larger moves.
- High values: an agitated market, often late in a move.
By default it uses the previous bar, so its last value does not move. Set \`Annual\` to 365 for crypto.`,

  'builtin:ns-uo': `Buying pressure over three lengths at once (7, 14 and 28 bars), the shortest counting the most. Fewer false extremes than an oscillator with one length.
## Line
- [#d40075] The oscillator, from 0 to 100.${levels(70, 30)}${DIVERGENCES}`,

  'builtin:ns-mfi': `An RSI weighted by volume: whether the money goes into the bars that rise or into those that fall.
## Line
- [teal] The index, from 0 to 100. It needs volume: without it, nothing useful is drawn.${levels(80, 20)}${DIVERGENCES}`,

  'builtin:ns-galore': `The oscillators of the suite in one pane, on a common scale centered on 50. The switches at the top of the settings choose what is drawn. On by default: RSI, MACD, DMI, ADX and divergences.
## RSI
- [white] RSI 14. Its average (9), thick: [lime] rising, [red] falling.
## Relative MACD (50 stands for zero)
- [#2962FF] MACD line, [#FF6D00] signal line.
${MACD_BARS('50')}
- Dot on the signal line: [teal] the MACD crosses above, [maroon] below.
- Circle at the **bottom** of the pane: the price is stretched away from its averages. [red] Too high, [green] too low; pale, then full when it is 1.5 times further.
## DMI and ADX
${DMI}
- Dot on the ADX line: [green] +DI crosses above -DI, [red] it crosses below.
## Off by default
- Stochastic: [fuchsia] %K, [yellow] %D. Stochastic RSI: [#2962FF] K, [#FF6D00] D.
- HVP (volatility percentile): [aqua] columns, [blue] average. [#d40075] Ultimate Oscillator. [teal] Money Flow Index.${OBOS}${DIVERGENCES}
The second set (on by default, on the MACD line) has a 2 in its labels: [lime] Bull 2, [orange] Bear 2, [aqua] H Bull 2, [purple] H Bear 2.`,

  'builtin:ns-ma-cloud': `A cloud of four moving averages (20 and 40 EMA, 50 and 150 SMA) with the events of a trend: its start, its breakouts, its first cracks. Every mark is fixed when the candle closes.
## Cloud
Three clouds, one between each pair of neighbours.
- [#49cbbe] Turquoise: the faster average of the pair is above the slower one. [maroon] Dark red: it is below.
- All three turquoise: an established rise. All dark: an established fall. Mixed: a transition.
- Fast line (20 EMA): [#49cbbe] above the 40, [#be6092] below it.
- Slowest line (150 SMA): [#49cbbe] the 50 is above it, [purple] the 50 is below it.
## Triangles: open
The 20 EMA crosses the 40 EMA. It confirms a trend, always late, and flips back and forth in a sideways market.
- [#49cbbe] ▲ under the candle, **open long**: it crosses above.
- [#be6092] ▼ above the candle, **open short**: it crosses below.
## Diamonds: close
The price closes back through the 40 EMA while the four averages are in order: the trend may be ending. It does not look at whether you hold a position.
- [#42a5f5] Above the candle, **close long**: back below the 40 EMA, in an established rise.
- [#ff9800] Under the candle, **close short**: back above the 40 EMA, in an established fall.
## Colored crosses: cross up / down
The 40 EMA crosses the 50 SMA: the medium trend turns. Noisy on short timeframes.
- [#26a69a] Under the candle: it crosses above. [#ef5350] Above the candle: it crosses below.
## Dots: breakouts
- [#ffffff] Under the candle, **breakout**: highest high of 100 bars, a close above the resistance, the 20 EMA above the 40 and the 40 EMA above the 150 SMA.
- [#ffd54f] Above the candle, **breakdown**: the mirror, under the support.
- Bigger dot: the third of a tight group, at most 6 bars between two of them.
One trend gives three at most, then none until the 20 and 40 EMA cross again. The first 5 candles after that cross give none.
## Flags: volume surges
- [#ffee58] ⚑: the volume is at least 3 times its average of 20 candles, on a candle that goes the way of the trend. Above a green candle while the 20 EMA is above the 40, under a red one while it is below.
Early in a trend it often feeds the move. Late, on a mature or extended one, it can be the exhaustion.
## Arrows: divergences
The price has just left the edge of its last 29 closes (the top 21 % for a bearish one, the bottom 24 % for a bullish one), while the RSI is already far from the same edge of its own range. The move loses force; one alone says little.
- [#66bb6a] ↑ under the candle: bullish. [#ef5350] ↓ above the candle: bearish.
- Bigger arrow: at least the third on that side, at most 8 bars between two of them.
## Horizontal lines
- **Support**: the low of the candle where the RSI 14 comes back above 35.
- **Resistance**: the high of the candle where the RSI 14 falls back under 65.
- Each one holds until the next. The color tells the side of the price: [#66bb6a] it closes above the level, [#ef5350] below. A broken support turns red, a broken resistance green.
## Gray letters: M and X
They tell how big the trend already is, not where the price goes next. The trend is the closes in a row outside the cloud, compared with the usual trend on that side, in length and in size: one of the two is enough.
- [#b2b5be] **M**, mature: a quarter more than usual. About one trend in two gets there.
- [#b2b5be] **X**, extended: twice the usual. About one in four.
- Above a candle: a rise that has run far. Under a candle: a fall that has run far.
How to read them:
- **Not a signal to sell a rise or to buy a fall.** After an X, half of the trends still had 10 closes or more outside the cloud. Selling an X above lost money on cryptos and on stocks.
- **Already in the trade**: a reason to know where you get out, not to get out now.
- **Not in yet**: the price is often far from the fast line, so a stop placed there is far too.
- The end of the trend shows elsewhere: a close back inside the cloud, or a close long / close short.
Do not mix up this gray X with the colored crosses.
## Card
- First line: where the price is. Above or below the cloud, then [#49cbbe] developing, [#ffd54f] mature or [#ff9800] extended.
- **Length** and **Move**: this trend so far, then what is usual on that side (the median of the last 50), then the comparison. 1.3x = a third more than usual. [#49cbbe] Up to about the usual, [#ffd54f] past it, [#ff9800] far past it.
- **From fast MA**: how far the price is from the fast line, against its usual distance. Far away, the price often comes back to touch it.
- Last line: what it all means, in a few words.
- Inside the cloud there is no trend to measure: the card gives the usual up trend and down trend instead.
Point at a mark, or at a line of the card, to read what it means.`,

  'builtin:ns-rsi-wave': `The push behind the price, smoothed until only the big swings are left. It is the RSI (14) averaged over 75 bars, minus 50: slow on purpose.
## Wave
- [#49cbbe] Above zero: over the last weeks, the candles have pushed up more than down. [#be6092] Below zero: the reverse.
- Far from zero: a strong push. Back towards zero: it fades, even if the price still goes its way.
- Dashed lines: the \`Strong level\`, 7 on each side. Beyond it, the push is one-sided and starts to stretch.
## Marks
- [#ff9800] **Crest**: after a strong rise, the wave turns down. [#ff9800] **Trough**: after a strong fall, it turns up.
- Both need three things: the wave beyond the strong level, the RSI at 70 or more (30 or less for a trough) since the last mark, then the wave through its own short average.
- The wave is late, so the mark comes after the turn of the price: not the top, not the bottom.
Read it with the cloud: a trough says the selling has eased, a close back over the averages says the price agrees. Measured on 95 markets, what follows a mark is not clearly better than what follows any candle.`,

  'builtin:ns-macloud': `Two clouds of moving averages in one script, chosen with \`Cloud Type\`. Replaced by NS MA Cloud and NS Saty Cloud, and kept for the charts that use it.
## EMA / SMA (20 and 40 EMA, 50 and 100 SMA)
Three clouds, one between each pair of neighbours. This version draws no signals.
- [#49cbbe] Turquoise: the faster average of the pair is above the slower one. [maroon] Dark red: it is below.
- All three turquoise: the averages are in order, an established rise. All dark: an established fall. Mixed: a transition.
- Fast line: [#49cbbe] 20 above 40, [#be6092] below. Slowest line: [#49cbbe] 50 above 100, [purple] below.
## Saty ribbon
${SATY}`,

  'builtin:ns-saty': `Two ribbons of moving averages: the fast one for the current move, the slow one for the trend behind it.
## Colors
${SATY}
## Reading it
- Both ribbons in the colors of a rise (green and aqua): the trend is up on both. Red and orange: down on both.
- Red over aqua, or green over orange: a move against the slower trend.`,

  'builtin:ns-hull': `A moving average that reacts faster than a classic one of the same length (55 bars by default).
## Colors
${HULL}
Length 55 suits entries in a swing; 180 to 200 gives a floating support or resistance. \`Other timeframe\` draws the average of a longer timeframe.`,

  'builtin:ns-volbg': `Shades the bars where the price is unusually far from its averages (12 and 26 EMA), counted in ATRs. A stretched price often pauses or comes back, but it can stay stretched in a strong trend.
## Background
Both distances must be beyond the limit, not just one.
- [red] Light red: stretched upwards. Darker red: 1.2 times further, an extreme.
- [green] Light green: stretched downwards. Darker green: 1.2 times further.
## The limits
In \`Adaptive\` mode they follow what is usual for this chart (1.3 standard deviations above its center, 1.25 below), so the colors mean the same on any timeframe. \`Legacy\` uses fixed limits per timeframe, and a dark zone 1.5 times further.
NS Volatility ATR% Oscillator shows the same measure as curves: how close the next zone is.`,

  'builtin:ns-volosc': `The measure behind NS Volatility Background, in a pane: how far the price is from its averages, counted in ATRs.
## Lines
- [aqua] Thick: distance to the short average (12). [orange] Distance to the long average (26).
- [gray] Center: the usual distance on this chart. The straight line is zero.
- [red] Two lines and a band above: limits of the light and dark red zones. [green] The same below.
## Background
- [red] Both distances are above the first red line (light), or the second (dark): stretched upwards.
- [green] Both are below the green lines: stretched downwards.
\`Show legacy thresholds\` adds small crosses at the former fixed limits.`,

  'builtin:ns-ttm': `Spots a market that compresses before a larger move. A squeeze says that a move is brewing, **not in which direction**.
## Dots at the bottom
They compare the Bollinger Bands (20 bars, 2 standard deviations) with Keltner Channels of the same length. The tighter the bands, the hotter the color:
${TTM_DOTS}
## Reading it
- Yellow to fuchsia: energy builds up. A squeeze can last many bars.
- The dots fade back or disappear: the squeeze is released, the move has often started. Its direction comes from the price or another indicator.
## Lines
- [blue] Bollinger Bands, [white] their 20-bar average.
- [silver] Keltner Channels, off by default: three of them, the narrowest is the most visible.`,

  'builtin:ns-mas': `Five moving averages, each with its own type, length, source and timeframe.
## Lines (defaults)
- [#f96dee] MA1: 50 SMA. [blue] MA2: 200 SMA. [#ff7b00] MA3: 14 RMA.
- [teal] MA4: 21 EMA and [yellow] MA5: 100 SMA, both off.
## Crosses
- [white] White ✕, **Golden Cross**: MA1 crosses above MA2.
- [#464a53] Dark ✕, **Death Cross**: MA1 crosses below MA2.
They always follow MA1 and MA2: change those and the crosses mean something else. They come late by nature, long after the turn.`,

  'builtin:ns-bmsb': `Two weekly averages that have often held the pullbacks of crypto bull markets. The weekly values are drawn whatever the timeframe of the chart.
## Lines
- [teal] 20-week SMA. [orange] 21-week EMA. [yellow] The band between them.
## Reading it
- Price above the band: the market is in its bull phase, the band is the support to watch.
- Weekly closes below the band: that support is lost, and the band often becomes a resistance.
The value of the current week moves until the week closes.`,

  'builtin:ns-adxdots': `A row of dots at the top of the chart: direction and strength of the trend in one look.
## Dots
${ADX_DOTS}
No visible dot means no clear trend, not a neutral signal.`,

  'builtin:ns-gaps': `${GAPS}
## Unfilled gaps
A gap cut short by a new calm period before the price came back to it. Dotted ray from the bar where it started, removed once the price reaches it.
- [aqua] Above the price. [fuchsia] Below the price. The 10 nearest are shown.
## Lines on the right: other timeframes
Levels of the longer and shorter timeframes, as targets. The label gives the timeframe (4h ADX BO Gap). Levels too close to be named apart share one label (15m · 4h ADX BO Gap): zoom in to separate them.
- [#4db6ac] 15m, [#81c784] 1h, [#64b5f6] 4h, [#ffd54f] 1D, [#ff8a65] 1W, [#ba68c8] 1M.
- Solid: a gap still open there. Dotted: unfilled, early series. Dashed: unfilled, confirmed series.`,

  'builtin:ns-td': `Counts how long a move has lasted, to spot the moment it runs out of breath.
## Labels
${TD}`,

  'builtin:ns-sar': `A trailing stop that gets closer to the price as the trend goes on.
## Marks
- [#2962FF] Blue, **above** the price: the trend is down. A short position would exit there.
- [red] Red, **below** the price: the trend is up. A long position would exit there.
- The marks jump to the other side when the price touches them: the trend changed. \`Mark the flips\` adds a diamond on that bar.
Useful in a trend; in a sideways market the marks keep jumping.`,

  'builtin:ns-supertrend': `Three trailing stops based on the ATR, from the most nervous to the calmest.
## Lines
- [green] Green, under the price: uptrend. [red] Red, above the price: downtrend. A line changes side when the price closes beyond it.
- Closest: fast (ATR 21, 1 time). Middle: slow (ATR 14, 2 times). Furthest: confirmation (ATR 10, 3 times).
## Reading it
- All three of one color: a clear trend. The closest one flips first, often for a simple pullback.
## Labels (off by default)
- [green] Triangle **ST** under a bar: the middle of the candle crosses above the slow line and is above the fast one. [fuchsia] Above a bar: the mirror.`,

  'builtin:ns-vwap': `The average price of the day, weighted by volume: what the average buyer of the session paid.
## Line
- [yellow] Yellow, in steps, starting again each session.
## Reading it
- Price above: the buyers of the day are in profit on average. Below: they are at a loss.
- The line often acts as a magnet or a support during the day.
Intraday charts only (untick \`Hide on timeframes > daily\` to force it). It needs volume.`,

  'builtin:ns-chandelier': `A trailing stop that hangs 3 ATR away from the last peak: far enough to survive normal noise.
## Dots
${CHANDELIER}`,

  'builtin:ns-sr': `The last important high and low, as horizontal levels.
## Lines
${SUPPORTS}`,

  'builtin:ns-frvp': `How much volume was traded at each price over the last 200 bars, drawn on the right of the chart.
## Bars
- Length: volume traded at that price. The longest row is the **point of control**, the price the market agreed on most.
- [green] Buy part, [red] sell part.
- [gray] Horizontal lines: top and bottom of the range measured.
## Reading it
- Long rows: prices where the market tends to slow down. Short rows: prices it crosses quickly.
${VOLUME_SPLIT}`,

  'builtin:ns-multi-frvp': `Volume by price for the day, the week and the month at once: where each period found its balance.
## Words
- **POC**, point of control: the price with the most volume. **Value area**: the prices around it that hold 70 % of the volume. **VAH** and **VAL**: its top and bottom.
## Colors
- [#26a69a] Day, [#7e57c2] week, [#ff9800] month.
- In a profile: full color for the POC, medium for the value area, faint outside it.
## On the chart
- Profiles on past candles: the finished days (10 at most).
- Profiles on the right, named DAY, WEEK and MONTH: the periods in progress.
- Step lines: the POC of each period as it moved, bar after bar.
- Dashed rectangle with a dotted line named **pd POC**: value area and POC of the previous day.
- [#ff9800] Faint orange band with a line: value area and POC of the month in progress.
- Dashed line named **nPOC**: naked POC, a past day's POC that the price has not come back to. Often a target; removed when touched.
## Value map (table)
Where the price is for each period: **▲ above value**, **▼ below value** or **● in value**, then how many naked POCs are left above and below.
The day needs an intraday chart, the week a daily one or shorter.`,

  'builtin:ns-franken': `The overlays of the suite in one script. The switches at the top of the settings choose what is drawn. Each part also exists as its own indicator.
## Moving average cloud
EMA / SMA by default: three clouds between the 20 and 40 EMA and the 50 and 100 SMA, without signals.
- [#49cbbe] Turquoise: the faster average of the pair is above the slower one. [maroon] Dark red: below.
- Fast line: [#49cbbe] 20 above 40, [#be6092] below. Slowest line: [#49cbbe] 50 above 100, [purple] below.
With \`Type\` on Saty ribbon:
${SATY}
## Hull average
${HULL}
## Background
- [red] Stretched upwards, [green] stretched downwards: the price is far from its averages for its volatility. Darker: 1.5 times further. Fixed limits per timeframe.
- [gray] No trend, the ADX is under 13. It hides the two others.
## ADX breakout gaps
${GAPS}
## Dots at the top: trend (ADX)
${ADX_DOTS}
## Dots at the bottom: squeeze
Compression before a larger move, in no given direction:
${TTM_DOTS}
## Trailing stop (Chandelier)
${CHANDELIER}
## Support and resistance
${SUPPORTS}
## TD Sequential
${TD}
## Moving averages
- [#f96dee] 50 SMA, [blue] 200 SMA, [#ff7b00] 14 RMA.
- [white] White ✕: Golden Cross, the 50 crosses above the 200. [#464a53] Dark ✕: Death Cross.
## Off by default
Bull market support band, SuperTrend lines and labels, Bollinger Bands, Keltner Channels, Parabolic SAR ([#2962FF] above the price, [red] below), VWAP and the fixed range volume profile.`,

  'builtin:mc-momentum-wave': `Momentum around zero, measured against its own usual size: the strong levels mean the same on any ticker and timeframe.
## Wave (line and columns)
- [#26a69a] Above zero and rising: the push up grows. [#80cbc4] Above zero and falling: it cools down.
- [#ec407a] Below zero and falling: the push down grows. [#f8bbd0] Below zero and rising: it cools down.
- Dashed lines at [#26a69a] +60 and [#ec407a] -60: a strong push.
## Marks
- [#ec407a] Pink dot, **crest**: after a push that reached +60, the wave crosses under its signal line, still above zero.
- [#26a69a] Green dot, **trough**: the mirror, after a push that reached -60.
- Dashed vertical line: joins the mark to its candle on the price chart.
The marks come at the close of the bar and never move. They say that a push is stretched and cooling, **not** that the trend is over.
\`Show the signal line\` draws the average that the wave crosses ([#ff9800]).${DIVERGENCES}`,

  'builtin:mc-volatility-warning': `Warns that a sharp move is more likely than usual in the next 48 hours. It gives **neither its direction nor its price**.
## Warning
- [#ff9800] Orange triangle at the top: volume and range wake up in a market that was already busy.
- [#ff9800] Orange background: the warning is active, 48 hours after the last triangle. A new one starts the count again.
## Coil (context)
- [#2962ff] Blue diamond at the bottom: the market starts to compress, its bands are among the tightest 20 % of the last 500 bars.
- [#2962ff] Blue background: it is still compressing. A coil alone was followed by **smaller** moves than usual.
## How far to trust it
Measured on Bitcoin 1h: about one warning in three was followed by an unusually large move, against one hour in six at random. Most sharp moves come without a warning. \`Sensitivity\` gives more warnings, and more of them for nothing.
It needs 720 bars before the first warning.`
}
