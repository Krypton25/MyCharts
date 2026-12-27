// Descriptions of the MC suites (patterns, bitcoin cycles, macro), by script id (marks: ../scriptDoc.ts). They explain
// what is on the chart: every color, mark and label with its condition, for the default settings. Change them with the
// script.

// The five chart pattern drawings share their states, levels and trade
const chartPattern = (breakout: string, stop: string): string => `
## The label: name, then how the pattern stands
- **forming** (dashed lines): the last swing is not confirmed yet, the pattern may still vanish.
- **awaiting breakout**: complete, the price has not left it.
- **open**: the breakout came, the trade is running. **✓ T1 ✓ T2**: targets reached. **✕ SL**: the stop closed it.
- **breakout ↑** or **↓**: it broke out, but the price was already too far for a trade.
- **no breakout** (faded): given up, it broke the wrong way or took too long.
- ▲ or ▼ on a bar: the breakout, ${breakout}
## The levels
- **Entry**, dashed: the breakout level of a pattern still waiting.
- **SL**, dashed: the stop, ${stop}
- **T1, T2, T3**, dotted: targets. The number after it is the share of the height of the pattern (1 = all of it); the thick one is the last.
Hover over a label for the prices.`

export const MC_DOCS: Record<string, string> = {
  'builtin:pat-candles': `Names the classic candlestick patterns on the chart. Most reversals are only shown when there is a trend to reverse: price above its 50-bar average for a bearish one, below for a bullish one.
## Colors
- [#26a69a] Under the bar: bullish reversal.
- [#ef5350] Above the bar: bearish reversal.
- [#2962ff] Continuation of the trend: under the bar when it points up, above when it points down.
- [#787b86] Indecision, off by default.
## Bullish reversal
- **Hammer** (H): small body, long lower wick. **Inverted hammer** (IH): long upper wick.
- **Bullish engulfing** (BE): a large green body covers the red one before.
- **Piercing line** (PL): closes above the middle of the red body before.
- **Morning star** (MS), **Morning doji star** (MDS): large red, small candle or doji, then green past the middle of the first.
- **Bullish harami** (BH), **harami cross** (BHC): a small green candle or a doji inside the red body before.
- **Three white soldiers** (3WS): three large green candles in a row.
- **Tweezer bottom** (TB): two candles with the same low.
- **Dragonfly doji** (DD): no body, long lower wick.
- **Bullish kicker** (BK): a large green candle that opens above the open of the red one before.
- **Bullish abandoned baby** (BAB): a doji alone, with a gap on each side.
## Bearish reversal
- **Hanging man** (HM): a hammer after a rise. **Shooting star** (SS): small body, long upper wick, after a rise.
- **Bearish engulfing** (BE), **Bearish harami** (BH, BHC), **Bearish kicker** (BK), **Bearish abandoned baby** (BAB): the mirrors.
- **Dark cloud cover** (DCC): closes below the middle of the green body before.
- **Evening star** (ES), **Evening doji star** (EDS): the mirrors of the morning ones.
- **Three black crows** (3BC): three large red candles in a row.
- **Tweezer top** (TT): two candles with the same high.
- **Gravestone doji** (GD): no body, long upper wick.
## Continuation
- **Rising / Falling three methods** (R3M, F3M): three small candles inside a large one, then a new large one.
- **Rising / Falling window** (RW, FW): a gap in the way of the trend.
- **Upside / Downside tasuki gap** (UTG, DTG): a candle that comes back into the gap without closing it.
- **White / Black marubozu** (WM, BM): a large candle almost without wicks.
## Indecision
- **Doji** (D): open and close almost equal. **Spinning top** (ST): small body, a longer wick on each side.
On the last bar, a pattern can still change until the candle closes.`,

  'builtin:pat-hs': `Three peaks, the middle one the highest: a rise that fails to make a new high. The inverse one, upside down, ends a fall.
## Drawing
- [#ef5350] Head and shoulders, bearish. [#26a69a] Inverse, bullish.
- Solid lines: the two shoulders and the head. Dashed line across: the neckline, through the two points between them.
- Dashed line after the right shoulder: the way still to go to the neckline.${chartPattern('a close beyond the neckline.', 'beyond the head.')}`,

  'builtin:pat-tops': `Two or three peaks at the same height: the price fails at a level again and again. The bottoms are the mirror.
## Drawing
- [#ef5350] Double and triple tops, bearish. [#26a69a] Double and triple bottoms, bullish.
- Solid lines: the swings of the pattern. Dashed line: the neckline, the level that must break.${chartPattern('a close beyond the neckline.', 'beyond the most extreme peak.')}`,

  'builtin:pat-flags': `A pause after a steep move (the pole), before it often goes on in the same direction.
## Drawing
- [#26a69a] After a rise, bullish. [#ef5350] After a fall, bearish.
- Thick line: the pole. The two lines after it: the pause.
- **Flag**: the two lines are parallel, tilted against the pole. **Pennant**: they get closer to each other.${chartPattern('a close out of the pause, the way of the pole.', 'at the far end of the pause.')}`,

  'builtin:pat-triangles': `The price moves between two lines, and leaves them with a stronger move.
## Colors
- [#2962ff] Triangles and rectangles. **Ascending**: flat top, rising lows. **Descending**: flat bottom, falling highs. **Symmetrical**: both sides close in. **Rectangle**: both sides flat.
- [#ef5350] **Rising wedge**: both lines rise and get closer. Usually breaks down.
- [#26a69a] **Falling wedge**: both lines fall and get closer. Usually breaks up.
- [#ff9800] **Broadening**: the two lines move apart, the swings get wider. No trade is drawn for it.
Symmetrical triangles and rectangles can break either way: no level is shown before the breakout.${chartPattern('a close outside the lines.', 'at the opposite side of the pattern.')}`,

  'builtin:pat-cup': `A rounded low between two rims at the same height, then a small pullback (the handle). The price takes the time to turn before it goes on.
## Drawing
- [#26a69a] Cup and handle, bullish. [#ef5350] Inverse, bearish.
- Curve: the cup. Lines after it: the handle. Dashed line: the rim, the level that must break.${chartPattern('a close beyond the rim.', 'beyond the handle.')}`,

  'builtin:pat-autofib': `Draws the Fibonacci retracements by itself: how much of the last move the price has given back.
## Colors
- [#2962ff] Solid lines, labels on the right: the last swing of the chart. With \`Leg in progress\`, it runs to the furthest price reached since, so the levels move with it.
- [#ff9800] Dashed lines, labels on the left with a timeframe: the last swing of a longer timeframe.
- [#ab47bc] The same for a second longer timeframe, off by default.
- Dotted slanted line: the swing that is measured.
## Levels
- **0** is the end of the swing, **1** its start (both thicker). 0.382 = the price gave back 38.2 % of the move.
- The area from 0.618 to 0.65 is the one most watched for a bounce.
- Above **1** (1.272, 1.618...): beyond the start of the swing. **ext**: beyond its end, as a target (\`Custom levels\` below 0).
- The price of the level is in brackets.
On a logarithmic axis, the levels are measured in percentages.`,

  'builtin:pat-harmonics': `Finds five-point figures (X, A, B, C, D) whose legs respect Fibonacci ratios. The idea: the price turns at D.
## Colors
- [#26a69a] Bullish, a turn up is expected at D. [#ef5350] Bearish, a turn down.
- [#f5a400] **★ Perfect**, thicker: the ratios match the exact values, not only the usual ranges.
- Faded legs: the stop was reached, the figure failed.
## Complete patterns
- The name is at D, with a mark: Ⓖ Gartley, 🦇 Bat and Alt Bat, 🦋 Butterfly and Deep Butterfly, 🦀 Crab and Deep Crab, 🦈 Shark, Ⓒ Cypher.
- (log), (linear) or (log + linear): the price scale in which the ratios hold.
- Numbers on the legs: the measured ratios. Thin dashed and dotted lines: what they measure.
- Second line of the label: **✓ T1 ✓ T2** targets reached, **✕ SL** stop reached.
- ▲ or ▼ near D: first reversal candle (engulfing or pin bar) in the expected direction.
## Pattern in progress
- Dashed legs X-A-B-C, and rectangles where D is expected. The border turns solid when the price has entered.
- [#f5a400] ★ rectangle inside: the narrower zone of the perfect ratios.
- **C?**: C is not confirmed yet, the zones can still move.
## Levels after D
- **T1, T2, T3**, dotted: targets, 0.382, 0.618 and 0.786 of the way back from D to A.
- **SL**, dashed: the stop.
- **Deep 1.618**, thick dashed: where the figure often completes when D fails.
Hover over the name for every ratio next to its expected value. D is confirmed only 5 bars later. The results table (off by default) counts how past zones ended on this chart.`,

  'builtin:pat-gaps': `Zones the price crossed too fast, and often comes back to.
## Two kinds
- **FVG**, fair value gap: over three candles, the wicks of the first and the third do not meet. The zone is the space the middle candle crossed alone.
- **Gap**: a real hole between two candles in a row. Common on stocks at the open, rare on crypto.
## Colors
- [#26a69a] Bullish FVG, [#2962ff] gap up: left by a rise, under it. Often watched as a support.
- [#ef5350] Bearish FVG, [#ff9800] gap down: left by a fall, above it. Often watched as a resistance.
## Life of a zone
- It runs to the right until the price has crossed it all, then disappears.
- Partly filled, it shrinks to the part not reached yet.
- Dotted border and fainter color: a filled zone, only with \`Show filled zones\`.
Small gaps and those left by a weak candle are filtered out (settings group Filters).`,

  'builtin:pat-divergences': `Marks on the price the moments when an oscillator disagrees with it. Several oscillators can be read at once.
## Colors
- [#26a69a] **Bull div**, solid line: the price makes a lower low, the oscillator a higher low. The fall loses strength.
- [#ef5350] **Bear div**, solid line: the price makes a higher high, the oscillator a lower high. The rise loses strength.
- [#1895bf] **Hidden bull div**, dashed line: the price makes a higher low, the oscillator a lower low. The rise may go on.
- [#e68037] **Hidden bear div**, dashed line: the price makes a lower high, the oscillator a higher high. The fall may go on.
## The label
- First line: the oscillators that diverge, with their length (RSI14 + MACD hist). More of them, a clearer signal.
- Faded, gray text: it goes against a strong trend (ADX at 25 or more).
- **✕**, dotted line and no background: failed, the price then went beyond that swing.
## Labels: Symbols
No text, to keep the chart clear. A chevron points at the bar and grows with the number of oscillators that diverge at the same time, from 1 to 5 and more.
- Thick: regular. Thin: hidden. Thin with a bar at its tip: failed.
- **˄** under the bar: bullish. **˅** above it: bearish. Same colors as above.
Hover over a label for the size of each gap.
The label sits on the swing, but it is known only 5 bars later (2 with \`Early entry\`).`,

  'builtin:btc-picycle': `Two averages of the bitcoin price that met within days of the 2013, 2017 and 2021 tops.
## Lines
- [#ff9800] 111-day average.
- [#4caf50] 350-day average, multiplied by 2.
## Mark
- [red] **Pi top** label: the orange line crosses above the green one, the market overheats.
The closer the two lines, the hotter the market. Only a few cycles back it up: the next top may come without a cross. Daily values, whatever the timeframe of the chart.`,

  'builtin:btc-pibottom': `The counterpart of Pi Cycle Top, for the lows of the bitcoin cycles.
## Lines
- [#2962ff] 150-day exponential average.
- [#e91e63] 471-day average, multiplied by 0.745.
## Mark
- [green] **Pi bottom** label: the blue line falls under the pink one, a price area close to past cycle lows.
Only a few cycles back it up. Daily values, whatever the timeframe of the chart.`,

  'builtin:btc-mayer': `The price divided by its 200-day average: 1.5 means 50 % above it.
## Color of the line
- [red] 2.4 or more: overheated.
- [orange] From 1 to 2.4: above the average, a normal bull market.
- [teal] From 0.8 to 1: below the average.
- [lime] 0.8 or less: undervalued compared with the past.
## Levels
- [red] Dashed at 2.4, [gray] dotted at 1 (the price is on its average), [green] dashed at 0.8.`,

  'builtin:btc-wma200': `The 200-week average of bitcoin, the long-term floor of its cycles, colored by how fast it rises.
## Color of the line: growth over 4 weeks
- [red] 16 % or more: a hot market, late in a cycle.
- [orange] 12 to 16 %. [yellow] 8 to 12 %. [lime] 4 to 8 %.
- [aqua] 0 to 4 %: slow growth, a calm market.
- [blue] The average falls.
## Dots
- [blue] Dot under a bar: that bar closed below the average, which has been rare.
\`Red from\` sets the hottest color; the others are 75, 50 and 25 % of it.`,

  'builtin:btc-goldenratio': `The 350-day average of bitcoin and its multiples: a ladder of levels where past tops stopped.
## Lines
- [white] The 350-day average.
- [#4caf50] x1.6, [#cddc39] x2, [#ffeb3b] x3, [#ff9800] x5.
- [#f44336] x8, [#e91e63] x13, [#9c27b0] x21: only the first cycles went that far.
Each cycle top has stopped at a lower multiple than the one before.`,

  'builtin:btc-twoyear': `Two lines that framed the past cycles of bitcoin.
## Lines
- [green] The 2-year average (730 days). Below it: the buying area of past cycles.
- [red] Five times that average. Above it: the selling area of past cycles.
- [gray] Faint fill: between the two, neither.
The peaks get lower from cycle to cycle: the red line may not be reached.`,

  'builtin:btc-powerlaw': `A model in which bitcoin grows with a power of its age, counted in days since its first block (January 2009).
## Lines
- [orange] Fair value of the model.
- [green] Support: 0.42 times the fair value. [red] Resistance: 3.5 times.
- The faint corridor holds most of the past prices.
Best read on a logarithmic axis. It is a curve fitted to the past, not a law: nothing obliges the price to stay in it.`,

  'builtin:btc-rainbow': `Nine color bands around a long-term growth curve of bitcoin, from cheap to expensive. Meant as a light-hearted overview.
## Bands, from the bottom up
- [#3f51b5] Fire sale
- [#2196f3] Buy
- [#4caf50] Accumulate
- [#8bc34a] Still cheap
- [#ffeb3b] HODL
- [#ffc107] Is this a bubble?
- [#ff9800] FOMO intensifies
- [#ff5722] Sell
- [#f44336] Maximum bubble
Each band is 1.38 times the one below. Best read on a logarithmic axis. The curve is fitted to the past and guarantees nothing.`,

  'builtin:btc-halving': `The four-year rhythm of bitcoin: every four years or so, the reward of the miners is cut in half (halving).
## Background: days since the last halving
- [green] 0 to 365: expansion.
- [red] 365 to 550: the window in which past tops came.
- [orange] 550 to 900: bear market.
- [blue] After 900: recovery, until the next halving.
## Labels
- [yellow] **Halving**: the bar of each halving.
- [gray] **Next halving in ... days**: countdown on the last bar. The date is an estimate (spring 2028).
The phases come from a few past cycles; their lengths can be changed.`,

  'builtin:btc-s2f': `A model price of bitcoin from its scarcity: the coins that exist, divided by those created each year.
## Line
- [#00bcd4] Price of the model, averaged over 463 days. It climbs after each halving.
- Price above the line: expensive for the model. Below: cheap.
Published in 2019, the model has been far too high since 2022: read it as a piece of history more than as a target.`,

  'builtin:macro-yoy': `Growth over one year, in %. Made for series that always rise, such as a money supply or a price index.
## Columns and line
- [#26a69a] Higher than a year ago. [#ef5350] Lower than a year ago.
- [orange] Average of that growth over 3 years. Columns above it: faster than usual.
The height matters more than the color: columns that get shorter show a growth that slows down.`,

  'builtin:macro-roc': `Change of a series over 3 months, turned into a yearly pace. Quicker to turn than the yearly growth.
## Lines and columns
- [#2962ff] Momentum: the pace in %. Above zero, the series rises.
- [orange] Signal: its 3-month average.
- Columns, the difference between the two: [#26a69a] momentum above its signal, it speeds up; [#ef5350] below, it slows down.
A change of color of the columns is the first sign of a turn.`,

  'builtin:macro-impulse': `Whether liquidity speeds up or slows down, not whether it rises. Made for USNETLIQ, GLI or GLOBALM2.
## Line and columns
- [#2962ff] Change of the series over 13 weeks, in %.
- Columns, how that change moved over 4 weeks: [#26a69a] it improves, [#ef5350] it gets worse.
## Reading it
- Green columns while the line is below zero: liquidity still falls, but less and less. Often the start of a turn.
- Red columns while the line is above zero: it still rises, but runs out of breath.`,

  'builtin:macro-zscore': `How unusual the current value is for this series, over 5 years. 0 is its average, 1 is a common distance from it.
## Color of the line
- [red] +2 or more: unusually high. [lime] -2 or less: unusually low.
- [#2962ff] In between: nothing special.
- Dashed lines: the +2 and -2 limits. Dotted: the average.
For a series that always rises, tick \`On the yearly growth\`: its level would always look high.`,

  'builtin:macro-trend': `The one-year average of a series, colored by its direction.
## Color of the line
- [#26a69a] The average is higher than a month ago: expansion.
- [#ef5350] It is lower: contraction.
Series above its average: it runs ahead of its trend. Below: it falls behind.`,

  'builtin:macro-curve': `Made for the gap between two interest rates, such as the US 10-year minus the 2-year (US10Y02Y).
## Line and background
- [#2962ff] The spread. The dotted line is zero.
- [red] **Inverted**: the spread is below zero, the short rate is above the long one. An old warning sign for the economy.
- [orange] **Re-steepening**: back above zero, after an inversion in the last 24 months. The phase that has usually come right before recessions.
- No color: a normal curve.
The delay between an inversion and a recession has gone from months to two years.`
}
