// Descriptions of the classic indicators (indicatorLibrary.ts), by script id (marks: ../scriptDoc.ts): what each one is
// for, how it works, how to read it, its settings and its limits. The figures are the default settings: change them
// with the script.

const DIVERGENCE =
  '- Divergence: the price makes a new high but the indicator does not (or the mirror at a low). The move loses force; it may still go on for a while.'

const CROSS_ZERO = '- Crossing zero: the balance between rises and falls has changed side.'

// What every moving average has in common
const MA_READING = `## Reading it
- Direction: a rising line shows a rising trend, a falling line a falling one. A flat line shows no trend.
- Price above or below it: the short-term balance is in favour of the buyers or of the sellers.
- In a trend, pullbacks often stop near the line: it acts as a moving support or resistance.
- In a sideways market the price keeps crossing it: these crosses mean nothing.`

const MA_LENGTH =
  '- `Length`: number of bars in the average. 10 to 20 for short moves, 50 for the medium trend, 200 for the long one. Longer means smoother, but later.'

const NEEDS_VOLUME =
  'It needs volume: an index or a calculated symbol without volume gives nothing useful.'

export const CORE_DOCS: Record<string, string> = {
  // ---------- Volume of the price pane (not a script) ----------
  'native:volume': `The amount traded during each bar, at the bottom of the price chart. Volume tells how many people stand behind a move.
## Reading it
- Color of a bar: the one of its candle, up or down. Its height is what matters most.
- The line is the average volume: a bar well above it shows unusual activity.
- A breakout with strong volume is more convincing than one with little.
- A move that goes on with less and less volume is running out of participants.
- A huge bar after a long move can mark its end: the last ones rush in, or give up.
## Limits
Volume depends on the source: for a crypto it is the one of a single exchange, not of the whole market. Compare a bar with its neighbours, not with another ticker.`,

  // ---------- Wilder ----------
  'builtin:rsi': `Relative Strength Index, by J. Welles Wilder (1978). It tells whether the recent rises have been stronger than the recent falls, on a scale from 0 to 100.
## How it works
It compares the average gain with the average loss of the last 14 bars. 50 means that they are equal, 100 that there were only gains.
## Reading it
- [purple] Above 70, **overbought**: the rise has been fast. Below 30, **oversold**: the fall has been fast.
- These are not signals to act on by themselves: in a strong trend the RSI can stay beyond a level for weeks.
- Side of 50: above, the buyers lead; below, the sellers. In a rise it often moves between 40 and 80, in a fall between 20 and 60.
${DIVERGENCE}
## Settings
- \`Length\`: 14 is Wilder's value. 7 to 9 reacts faster and reaches the levels more often; 21 and above is calmer.
## Good to know
The levels work best in a sideways market. In a trend, use it to spot pullbacks in the direction of that trend.`,

  'builtin:atr': `Average True Range, by Wilder. The usual size of a bar, in the currency of the price. It measures how much the market moves, **not in which direction**.
## How it works
The true range of a bar is its height, plus the gap with the previous close when there is one. The ATR is its smoothed average over 14 bars.
## Reading it
- Rising: the bars get larger, the market is agitated, often in a fall or at a breakout.
- Low and flat: the market is asleep. Calm periods end in larger moves.
## What it is used for
- Placing a stop out of reach of normal noise: 2 to 3 times the ATR from the entry is common.
- Choosing a position size: the larger the ATR, the smaller the position for the same risk.
- Judging a move: one of 3 ATR is unusual, one of 0.5 ATR is noise.
## Settings
- \`Length\`: 14 by default. Shorter follows the latest bars, longer gives a more stable reference.
## Limits
It is in currency: an ATR of 5 is huge at 50 and tiny at 5000. To compare tickers or distant dates, use ATR %.`,

  'builtin:natr': `The ATR divided by the price: the usual size of a bar in percent. Unlike the ATR, it can be compared between tickers and between distant dates.
## Reading it
- 2 means that a typical bar moves by 2 % of the price.
- High compared with its own past: an agitated market, wider stops needed. Low: a calm one, and calm periods end in larger moves.
- Between two tickers on the same timeframe, the higher one is the riskier for the same amount invested.
## Settings
- \`Length\`: 14 bars by default.
## Limits
It gives no direction. A value only makes sense for its timeframe: a daily bar is naturally larger than an hourly one.`,

  'builtin:tr': `True Range, by Wilder: the real distance covered by the price from one bar to the next, gaps included. It is the raw material of the ATR.
## How it works
The largest of three distances: high to low, previous close to high, previous close to low. The last two matter when the price opens with a gap.
## Reading it
- A spike: an unusually large bar (news, breakout, panic). Look at the chart to see its direction.
- A row of small values: the market contracts.
There is no setting. The values are in currency and jump from bar to bar: for a stable measure, use the ATR.`,

  'builtin:dmi': `Directional Movement Index, by Wilder. Two questions in one pane: who leads, and is there a trend at all?
## Lines
- [green] **+DI**: strength of the upward moves.
- [red] **-DI**: strength of the downward moves.
- [blue] **ADX**, thicker: strength of the trend, **whatever its direction**. It rises in a strong fall too.
## Reading it
- The higher of the two DI lines leads. The wider the gap, the clearer the trend.
- ADX under 20: no real trend, the crosses of the DI lines are mostly false. Above 25: a trend is in place. Above 40 to 50: very strong, often late.
- ADX rising: the trend gets stronger. ADX turning down from a high level: it weakens, which is not yet a reversal.
- A cross of +DI above -DI (or the reverse) is worth more when the ADX starts to rise at the same time.
## Settings
- \`DI length\`: bars used by the DI lines, 14 by default.
- \`ADX smoothing\`: 14 by default. Lower values react faster, with more false alarms.
## Limits
It is smoothed twice, so it comes late: it confirms a trend, it does not announce it.`,

  'builtin:adx': `Average Directional Index, by Wilder. The strength of the trend on a scale from 0 to 100, **without its direction**: it rises in a strong fall as well as in a strong rise.
## Reading it
- [blue] Under 20: no trend, the market drifts. From 20 to 25: unclear.
- Above 25 (the line on the pane): a trend is in place. Above 40 to 50: very strong, often late.
- Its slope matters as much as its level: rising, the trend builds up; falling, it runs out of breath.
## What it is used for
Choosing the right tool. With a high ADX, prefer trend indicators (averages, Supertrend). With a low one, prefer those that look for extremes (RSI, stochastic).
## Settings
- \`DI length\` and \`ADX smoothing\`: 14 both by default. Lower values react faster, with more noise.
## Limits
It comes late, being smoothed twice. To know who leads, buyers or sellers, use DMI / ADX.`,

  'builtin:dx': `Directional Movement Index before its smoothing: the raw version of the ADX.
## How it works
The gap between +DI and -DI, divided by their sum. 0: rises and falls are equal. 100: everything goes the same way.
## Reading it
- [teal] High: the last bars push clearly in one direction. Low: no side leads.
- It touches zero each time the two DI lines cross, so it jumps a lot.
## Settings
- \`DI length\`: 14 bars by default.
## Good to know
Mostly useful to understand the ADX, which is its average. To judge a trend, the ADX is easier to read.`,

  'builtin:adxr': `Average Directional Movement Rating, by Wilder: the average of the ADX today and the ADX 14 bars ago. An even calmer ADX.
## Reading it
- [orange] Above 25: trends have been strong lately, methods that follow them suit this market. Under 20: they do not.
- Compared with the ADX: an ADX above its ADXR shows a trend that gets stronger, below it a trend that fades.
## What it is used for
Wilder used it to compare markets and pick the ones that trend best, not to time an entry.
## Settings
- \`DI length\`: 14 bars by default.
- \`ADX smoothing\`: 14 by default; it is also how far back the second ADX is taken.
## Limits
Later still than the ADX. Like it, it gives no direction.`,

  'builtin:sar': `Parabolic Stop And Reverse, by Wilder. A trailing stop drawn as dots, which gets closer to the price as the trend goes on.
## Reading it
- [blue] Dots **under** the price: uptrend. The dot is the level where a long position would exit.
- Dots **above** the price: downtrend, the level where a short position would exit.
- The dots change side when the price touches them: the trend is considered over.
## How it works
Each new high (or low) of the trend speeds the dots up. They wait for nobody: even when the price stalls, they keep moving closer, and end up being touched.
## Settings
- \`Start\`: speed at the beginning of a trend (0.02).
- \`Increment\`: speed added at each new extreme (0.02).
- \`Maximum\`: highest speed (0.2). Lower values leave more room to the price and change side less often.
## Limits
Good in a clear trend, poor in a sideways market where it changes side all the time. An ADX above 25 helps to know when to listen to it.`,

  'builtin:wilder-ma': `The moving average that Wilder used in the RSI, the ATR and the ADX (also called RMA or SMMA). It forgets old bars very slowly.
## How it works
Each new bar counts for 1/length of the result: 1/14 by default. A Wilder average of 14 is as slow as an EMA of 27.
${MA_READING}
## Settings
- \`Length\`: 14 by default. Remember that it is about twice as slow as an EMA of the same length.`,

  'builtin:volatility-system': `Wilder's Volatility System (1978): a trailing stop that keeps three average bars away from the best close of the trend. The ancestor of Supertrend.
## Reading it
- [green] Line under the price: long mode. The best close since the start minus 3 ATR.
- [red] Line above the price: short mode. The lowest close plus 3 ATR.
- The side changes when a bar **closes** beyond the line. A wick is not enough.
## What it is used for
Staying in a trend without watching every bar, and knowing in advance where it would be considered over.
## Settings
- \`ATR length\`: 7 bars, Wilder's value.
- \`ATR multiple\`: 3 by default. Higher gives more room, fewer changes and larger losses at each one.
## Good to know
The line moves with the ATR: when volatility jumps, the stop can move away from the price. In a sideways market it changes side again and again.`,

  'builtin:swing-index': `Wilder's Swing Index: a score for each bar that says how much real strength is behind it, using its open, close, high, low and the bar before.
## How it works
It favours a bar that closes higher than the last one **and** higher than its own open, then compares this with the size of the bar.
## Reading it
- [blue] Above zero: a bar won by the buyers. Below: by the sellers. The further from zero, the clearer.
- A bar that rises with a score near zero convinced nobody.
## Settings
- \`Limit move (% of price)\`: the largest move considered possible in one bar, 10 % by default. Wilder took it from the daily limits of futures. It only changes the scale, not the shape.
## Limits
It jumps from bar to bar. Its running total, the Accumulation Swing Index, is much easier to read.`,

  'builtin:asi': `Wilder's Accumulation Swing Index: the running total of the Swing Index. A cleaned-up version of the price, which gives less weight to wicks and hesitant bars.
## Reading it
- [orange] Compare its shape with the price: they should make their highs and lows together.
- It confirms a breakout: when the price passes a former high, the ASI should pass its own. If it does not, the breakout is doubtful.
- The trend lines and levels drawn on the price can be drawn on it too.
${DIVERGENCE}
## Settings
- \`Limit move (% of price)\`: 10 % by default. It changes the scale, not the shape.
## Good to know
The value itself means nothing: it depends on the first bar loaded. Only its direction and its shape count.`,

  'builtin:csi': `Wilder's Commodity Selection Index. It ranks futures contracts to find those that trend well, move enough, and cost little to trade.
## How it works
Strength of the trend (ADXR) times volatility (ATR), adjusted for the money at stake in the contract: value of a point, margin and commission.
## Reading it
- [purple] Compare the values of **several contracts** at the same time: the highest are the best candidates for a method that follows trends.
- A single value, or its absolute level, says nothing.
## Settings
- \`Length\`: 14 bars by default.
- \`Value of a 1-point move (V)\`, \`Margin (M)\`, \`Commission (C)\`: enter those of the contract, from your broker. With the defaults the ranking means nothing.
## Limits
Made for futures in 1978. For a stock or a crypto, compare the ADXR and the ATR % instead. It gives no direction.`,

  // ---------- Moving averages ----------
  'builtin:sma': `Simple Moving Average: the average close of the last bars, all with the same weight. It removes the noise so that the trend shows.
${MA_READING}
## Common uses
- Two averages: the short one crossing above the long one is a sign of a rise. The 50 crossing the 200 is known as the golden cross, and the death cross on the way down.
- The 200-day average is the most watched one: many compare the price with it to tell a bull market from a bear one.
## Settings
${MA_LENGTH}
## Limits
It lags by about half its length. A large old bar that leaves the window can move the line although nothing happens today.`,

  'builtin:ema': `Exponential Moving Average: an average that gives more weight to the latest closes. It turns sooner than an SMA of the same length.
## How it works
Each new bar pulls the line by a fixed share, 2 / (length + 1): about 10 % for 20 bars. Old bars fade away little by little.
${MA_READING}
## Common uses
- 9 and 21 for short-term moves, 12 and 26 in the MACD, 50 and 200 for the trend.
- EMA for reacting quickly, SMA for the levels that many people watch.
## Settings
${MA_LENGTH}
## Limits
Faster also means more easily fooled: it follows a single unusual bar more than an SMA does.`,

  'builtin:wma': `Weighted Moving Average: the latest bar counts the most, then the weight goes down evenly to the oldest one.
## How it works
With 20 bars, the last close counts 20 times, the one before 19 times, down to once for the oldest. Unlike an EMA, bars older than its length are forgotten completely.
${MA_READING}
## Settings
${MA_LENGTH}
## Good to know
Its speed is close to that of an EMA. It is also the building block of the Hull average.`,

  'builtin:vwma': `Volume-Weighted Moving Average: bars with a lot of volume count more. It shows the average price at which most of the trading took place.
## Reading it
- [teal] Read it like any average: its slope gives the trend, the price often comes back to it.
- The best use is to compare it with an SMA of the same length. VWMA **above** the SMA: the volume came on the higher prices, the rise is supported. **Below**: the volume came on the lower ones.
- The two lines together: the volume says nothing special.
## Settings
${MA_LENGTH}
## Limits
${NEEDS_VOLUME} One bar with a huge volume can hold the line in place for as long as it stays in the window.`,

  'builtin:hma': `Hull Moving Average, by Alan Hull (2005). It reduces the delay of an average while staying smooth.
## How it works
It takes a fast weighted average, counts it twice, and removes the slow one: the delay almost cancels out. A last short average smooths the result.
## Reading it
- [fuchsia] Look at its **turns** first: up, the short-term trend rises; down, it falls. It turns several bars before an SMA of the same length.
- The price crossing it matters less: the line sticks close to the price.
## Settings
- \`Length\`: 21 by default, for short moves. 50 to 60 for swings over several weeks, 180 to 200 for the long trend.
## Limits
To be this fast it overshoots: after a sharp move it can go past the price. In a sideways market it turns often, for nothing.`,

  'builtin:dema': `Double Exponential Moving Average, by Patrick Mulloy (1994): an EMA with part of its delay removed.
## How it works
Twice the EMA minus the EMA of that EMA. The second term estimates the delay, which is then taken away. It is not simply an average applied twice.
${MA_READING}
## Settings
${MA_LENGTH}
## Limits
It reacts faster than an EMA, and so gives more false turns. It can go past the price after a sharp move. It is often used in place of an EMA in a cross of two averages.`,

  'builtin:tema': `Triple Exponential Moving Average, by Patrick Mulloy (1994): like the DEMA, with even less delay.
## How it works
It combines three EMAs, one applied to the other, so that most of the delay cancels out. It is not an average applied three times.
${MA_READING}
## Settings
${MA_LENGTH}
## Limits
Very close to the price: good for short moves, too nervous for a long trend with a small length. It can go past the price after a sharp move.`,

  'builtin:alma': `Arnaud Legoux Moving Average (2009): an average whose weights form a bell, placed towards the latest bars. It aims at a smooth line with little delay.
${MA_READING}
## Settings
- \`Length\`: 9 bars by default, for short moves. Raise it for a slower trend.
- \`Offset\`: where the top of the bell sits, from 0 (oldest bar) to 1 (latest). 0.85 by default. Closer to 1: faster and more nervous. Closer to 0.5: smoother and later.
- \`Sigma\`: how narrow the bell is, 6 by default. Higher: fewer bars count, the line follows the price more closely.
## Good to know
Change one setting at a time: \`Offset\` has the most visible effect.`,

  'builtin:linreg': `The end point of the straight line that fits the last 50 closes best. In other words: where the price would be now if it followed its trend exactly.
## How it works
At each bar, a new line is fitted (least squares) and only its last point is kept. The curve joins those points.
## Reading it
- [aqua] Its slope shows the trend, and turns sooner than an SMA of the same length.
- Price far from the curve: it has run ahead of its trend, or fallen behind.
## Settings
- \`Length\`: 50 bars by default. 20 for short moves, 100 or more for the long trend.
## Limits
It can go past the price when the trend turns abruptly. It describes the past bars and does not forecast the next ones.`,

  'builtin:mcginley': `McGinley Dynamic, by John McGinley (1990s). An average that adjusts its own speed to the market, to stay closer to the price than a fixed one.
## How it works
At each bar the line moves towards the price, by a step that depends on how far the price is. It speeds up when the price **falls** away from it, and slows down when the price rises away.
${MA_READING}
## Settings
- \`Length\`: 14 by default. Its author suggests about 60 % of the length of the average it replaces: 12 instead of a 20-bar one.
## Limits
Smooth and often better at avoiding false crosses, but its rises are followed later than its falls. It starts from the first bar loaded: its first values are not reliable.`,

  'builtin:multi-ma': `Three simple averages in one: the short, the medium and the long trend at a glance.
## Lines
- [orange] 20 bars: the short move. [blue] 50 bars: the medium trend. [red] 200 bars: the long trend.
## Reading it
- In order, 20 above 50 above 200: a rise on every scale. The reverse order: a fall on every scale. Mixed: a transition or no trend.
- The 50 crossing above the 200 is the **golden cross**, below it the **death cross**. Well known, but late: much of the move is often behind.
- In a rise, a shallow pullback stops near the 20, a deeper one near the 50. The 200 is the last line watched.
- Lines close together: the market hesitates, and a larger move often follows.
## Settings
- \`Short length\`, \`Medium length\`, \`Long length\`: 20, 50 and 200. Keep them well apart, otherwise they tell the same thing.
## Limits
The 200 needs 200 bars before it appears.`,

  'builtin:ema-ribbon': `Five exponential averages drawn together: 8, 13, 21, 34 and 55 bars. The shape of the ribbon shows the health of the trend.
## Lines
From the fastest to the slowest: [aqua] 8, [teal] 13, [green] 21, [orange] 34, [red] 55.
## Reading it
- Fast lines on top, in order: a rise. Slow lines on top: a fall.
- The ribbon **widens**: the trend speeds up. It **narrows**: it slows down.
- Lines tangled together: no trend, better to wait.
- In a healthy trend, pullbacks stop inside the ribbon. A close beyond the 55 is the first serious warning.
## Good to know
The lengths are fixed, with no settings. To choose your own, use NS Multiple Moving Averages, or copy this script and change its numbers.`,

  'builtin:vwap-rolling': `The average price paid over the last 20 bars, each one weighted by its volume. Unlike the session VWAP, it never starts again: it works on any timeframe.
## Reading it
- [purple] Price above the line: the buyers of the last 20 bars are in profit on average. Below: they are at a loss.
- The line often acts as a support or a resistance, as those people defend their entry price.
- Price very far from it: stretched, a return is more likely.
## Settings
- \`Length\`: 20 bars by default. On a daily chart, 20 is about a month of the stock market, 252 a year; for a crypto, 30 and 365.
## Limits
${NEEDS_VOLUME}`,

  'builtin:vwap': `Volume-Weighted Average Price of the session: the average price paid since the start of the day. A reference for intraday trading.
## How it works
Each bar adds its price times its volume; the total is divided by the volume of the day. It starts again at each session.
## Reading it
- [purple] Price above: the buyers of the day are in profit on average, they are in control. Below: the sellers are.
- Many institutions judge their purchases against it: buying below the VWAP is a good price for them. That is why the price often reacts there.
- A flat VWAP crossed again and again: a day without direction.
## Limits
- Made for minutes and hours. On a daily chart or longer, each bar is its own session and the line loses its meaning: use Rolling VWAP there.
- Early in the session it moves a lot; at the end it barely moves.
- ${NEEDS_VOLUME}`,

  // ---------- Bands and channels ----------
  'builtin:bb': `Bollinger Bands, by John Bollinger (1980s). A channel that widens when the market is agitated and tightens when it is calm.
## Lines
- [orange] Middle: the 20-bar average.
- [blue] Upper and lower bands: two standard deviations away. The price stays between them most of the time, about 9 closes in 10.
## Reading it
- Touching a band is **not** a signal: it says that the price is high or low compared with its recent past.
- In a sideways market, the price often goes from one band to the other.
- In a strong trend it "walks" along a band for a long time. The middle line is then the support to watch.
- **Squeeze**: very tight bands announce a larger move, without its direction.
## Settings
- \`Length\`: 20 bars by default.
- \`Multiplier\`: 2 by default. 2.5 or 3 for rarer extremes.
## Go further
Bollinger %B gives the position inside the bands, BandWidth their width, and TTM Squeeze spots the squeezes.`,

  'builtin:keltner': `Keltner Channel: a channel around an average, whose width follows the usual size of the bars (ATR). Smoother than Bollinger Bands.
## Lines
- [orange] Middle: the 20-bar EMA. [blue] Bands: two ATR above and below.
## Reading it
- A close beyond a band is unusual: it often shows the **start of a strong move** rather than its end.
- Price staying in the upper half: a rising trend. In the lower half: a falling one.
- In a trend, pullbacks often stop near the middle line.
- Slope of the channel: direction of the trend. Flat: the price tends to go from one band to the other.
## Settings
- \`Length\`: 20 bars by default, for the average and the ATR.
- \`Multiplier\`: 2 by default. 1.5 for more touches, 3 for rare extremes.
## Good to know
Bollinger Bands inside the Keltner Channel mean a squeeze: this is what TTM Squeeze looks for.`,

  'builtin:donchian': `Donchian Channel, by Richard Donchian: the highest high and the lowest low of the last 20 bars. The simplest way to see a breakout.
## Lines
- [blue] Upper: highest price of the period. Lower: lowest price. [orange] Middle: halfway between them.
## Reading it
- The upper line rises: the price makes a new 20-bar high. This is the entry of the famous "Turtles", a method that follows trends.
- Lines going up like stairs: a rising trend. Both flat: a range, whose limits are those lines.
- Narrow channel: a calm market, a breakout may be near.
- The middle line, or a shorter channel on the opposite side, is often used as an exit.
## Settings
- \`Length\`: 20 bars by default. 55 for longer trends, 10 for an exit line.
## Limits
Most breakouts fail; the method relies on a few large trends to pay for them. The channel includes the current bar, so the price never goes beyond it.`,

  'builtin:envelope': `Two lines at a fixed percentage above and below an average. The simplest of the channels.
## Lines
- [orange] Middle: the 20-bar average. [blue] Lines 2.5 % above and below it.
## Reading it
- In a sideways market, touching a line shows a price far from its average, which often comes back.
- In a trend, staying beyond a line shows strength.
## Settings
- \`Length\`: 20 bars by default.
- \`Percent\`: 2.5 by default, **to be set for each ticker**. Look at the past and choose a value that holds most of the bars: around 2 for an index, 5 to 10 or more for a crypto.
## Limits
Unlike Bollinger Bands and Keltner Channels, the width does not adapt to volatility: a good setting for calm times will be crossed all the time in agitated ones.`,

  'builtin:ichimoku': `Ichimoku Kinko Hyo, "the balance at a glance", by Goichi Hosoda (Japan, 1960s). Trend, momentum and supports in a single picture.
## Lines
- [blue] **Tenkan**: middle of the last 9 bars. The short-term balance.
- [red] **Kijun**: middle of the last 26 bars. The medium-term balance, often used as a support or a stop.
- **Cloud**, drawn 26 bars ahead, between [teal] Senkou A (average of Tenkan and Kijun) and [maroon] Senkou B (middle of the last 52 bars). [green] Green when A is above B, [red] red otherwise.
- [green] **Chikou**: the close, drawn 26 bars back.
## Reading it
- Price above the cloud: bullish. Below: bearish. Inside: undecided, better to wait.
- The cloud is a zone of support or resistance: the thicker it is, the harder to cross.
- Tenkan crossing above Kijun: bullish signal, stronger above the cloud. Below: the mirror.
- Chikou above the price of 26 bars ago: the rise is confirmed.
- The strongest situation has everything on the same side.
## Settings
- \`Conversion length\`, \`Base length\`, \`Span B length\`: 9, 26 and 52. The original values; some use 20, 60 and 120 on crypto.
- \`Displacement\`: how far the cloud and the Chikou are shifted, 26.
## Limits
Made for trends. In a sideways market the price crosses the cloud in every direction. The cloud ahead comes from past prices: it is not a forecast.`,

  // ---------- Trend ----------
  'builtin:supertrend': `A trailing stop that also says which way the trend goes. One line, one color: the easiest trend indicator to read.
## Reading it
- [green] Line under the price: uptrend. The line is a support and a possible stop.
- [red] Line above the price: downtrend, the line is a resistance.
- The color changes when a bar **closes** beyond the line.
- In an uptrend the line never goes down: it rises or waits.
## How it works
It keeps three times the usual size of a bar (ATR) away from the middle of the bars, and only moves in the direction of the trend.
## Settings
- \`Factor\`: distance in ATR, 3 by default. 2 reacts faster, with more false changes; 4 or 5 only follows large trends.
- \`ATR length\`: 10 bars by default. It has less effect than the factor.
## Limits
In a sideways market it changes color again and again, each time too late. Many only follow its signals in the direction of a longer timeframe, or when the ADX is above 25.`,

  'builtin:aroon': `Aroon, by Tushar Chande (1995), from the Sanskrit for "dawn". It does not look at how far the price goes, but at **how long ago** it made its last high and its last low.
## Lines
- [green] **Aroon Up**: 100 when the highest high of the last 25 bars is the current one, 0 when it is 25 bars old.
- [red] **Aroon Down**: the same for the lowest low.
## Reading it
- Up above 70 and Down below 30: a clear rise, new highs keep coming. The reverse: a clear fall.
- The two lines crossing: a possible new trend, earlier than many averages.
- Both low, or moving down together: no new high nor new low, the market is in a range.
- Up staying at 100: a very strong rise.
## Settings
- \`Length\`: 25 bars by default. 14 for more nervous signals, 50 for long trends.
## Limits
It ignores the size of the moves: a high beaten by one cent counts as much as one beaten by 10 %. In a range the lines cross often.`,

  'builtin:vortex': `Vortex, by Etienne Botes and Douglas Siepman (2010). Two lines that measure the upward and the downward movement, to spot the start of a trend.
## How it works
The distance from the current high to the previous low feeds VI+, the one from the current low to the previous high feeds VI-. Both are divided by the total range.
## Reading it
- [green] **VI+** on top: the buyers lead. [red] **VI-** on top: the sellers lead.
- A cross marks a possible change of trend.
- The gap between the lines gives its strength: one above 1.1 with the other below 0.9 is a clear trend. Both near 1: no trend.
## Settings
- \`Length\`: 14 bars by default. 21 to 30 gives fewer and more reliable crosses.
## Limits
Many false crosses in a sideways market. Wait for the lines to move apart, or use an ADX to confirm.`,

  'builtin:chop': `Choppiness Index, by E. W. Dreiss. It answers one question: is the market trending or going around in circles? It gives **no direction**.
## How it works
It compares the distance really covered over 14 bars with the net distance between the highest and the lowest price. A lot of movement for little progress: a high value.
## Reading it
- [blue] Above 61.8: choppy, sideways market. Trend indicators give false signals there.
- Below 38.2: a clear trend, up or down. Look at the price to know which.
- After a long stay above 61.8, a new trend is more and more likely. A very low value shows an advanced trend that may need a rest.
## Settings
- \`Length\`: 14 bars by default. Longer is more stable.
## What it is used for
Choosing the tool: oscillators (RSI, stochastic) when it is high, averages and trailing stops when it is low.`,

  'builtin:elder-ray': `Elder Ray, by Alexander Elder (1989). It measures how far the buyers and the sellers manage to push the price away from its average.
## Bars
- [green] **Bull power**: the high minus the 13-bar EMA. How far up the buyers went.
- [red] **Bear power**: the low minus the same EMA. How far down the sellers went.
## Reading it
- Normal situation: bull power above zero, bear power below.
- Bear power above zero: even the lowest price is above the average, the buyers dominate. Bull power below zero: the sellers dominate.
- Elder's method: the slope of the 13-bar EMA gives the trend. In a rise, look for a bear power **below zero but rising**: a pullback that ends. In a fall, the mirror.
- Divergence: the price makes a new high with less bull power, the buyers are getting tired.
## Settings
- \`EMA length\`: 13 bars by default.
## Limits
The average itself is not drawn here: add an EMA 13 to the chart to see the trend. The values are in currency and cannot be compared between tickers.`,

  // ---------- Momentum ----------
  'builtin:macd': `Moving Average Convergence Divergence, by Gerald Appel (1970s). It follows the gap between a fast and a slow average: trend and momentum together.
## Lines
- [blue] **MACD**: the 12-bar EMA minus the 26-bar EMA. Above zero, the fast one is on top.
- [orange] **Signal**: the 9-bar average of the MACD.
- [gray] **Histogram**: the MACD minus its signal, the distance between the two lines.
## Reading it
- MACD crossing above its signal: momentum improves. Below: it weakens. More convincing far from zero for a turn, or on the right side of zero for a continuation.
${CROSS_ZERO}
- The histogram shrinks before the lines cross: it is the first sign that a move slows down.
${DIVERGENCE}
## Settings
- \`Fast length\`, \`Slow length\`, \`Signal length\`: 12, 26 and 9, the values everyone looks at. Smaller ones react faster, with more false crosses.
## Limits
Built from averages, it comes late, and in a sideways market its crosses follow each other for nothing. Its values are in currency: to compare tickers or distant years, use the PPO.`,

  'builtin:ppo': `Percentage Price Oscillator: the MACD in percent of the price. Same reading, with values that can be compared between tickers and between years.
## Lines
- [blue] **PPO**: gap between the 12-bar and the 26-bar EMA, in % of the slow one. 2 means that the fast average is 2 % above.
- [orange] **Signal**: its 9-bar average. [gray] **Histogram**: the difference between the two.
## Reading it
- PPO crossing above its signal: momentum improves. Below: it weakens.
${CROSS_ZERO}
- Between two tickers, the higher PPO has the stronger momentum.
- Against its own past: a level that marked the last tops can be compared with today's.
${DIVERGENCE}
## Settings
- \`Fast length\`, \`Slow length\`, \`Signal length\`: 12, 26 and 9 by default.
## Limits
Late like every indicator made of averages, and misleading in a sideways market.`,

  'builtin:stoch': `Stochastic oscillator, by George Lane (1950s). Where the close sits between the lowest and the highest price of the last 14 bars: 0 at the bottom, 100 at the top.
## Lines
- [blue] **%K**: the position itself. [orange] **%D**: its 3-bar average.
## The idea
In a rise, closes tend to stay near the top of the recent range. When they stop doing so, the rise weakens, sometimes before the price turns.
## Reading it
- Above 80, overbought; below 20, oversold. The price can stay there for a long time in a trend.
- The usual signal: %K crossing %D **on its way out** of a zone. Above 20 going up, or below 80 going down.
${DIVERGENCE}
## Settings
- \`K length\`: 14 bars by default. 5 for short moves, 21 for calmer ones.
- \`D smoothing\`: 3 by default.
## Limits
Best in a sideways market. In a strong trend, only listen to the signals that go its way.`,

  'builtin:stoch-rsi': `Stochastic RSI, by Tushar Chande and Stanley Kroll (1994). An indicator of an indicator: where the RSI sits within its own range of the last 14 bars.
## Lines
- [blue] **%K**: the position, smoothed over 3 bars. [orange] **%D**: its 3-bar average.
## Reading it
- Above 80: the RSI is near its recent highs. Below 20: near its recent lows. This does **not** mean that the RSI is above 70 or below 30.
- %K crossing %D out of a zone: a short-term change of momentum.
- It reaches its limits far more often than the RSI: useful to time a pullback inside a known trend.
## Settings
- \`RSI length\` and \`Stochastic length\`: 14 each by default.
- \`K smoothing\` and \`D smoothing\`: 3 each. Raise them to calm the lines.
## Limits
Very nervous: it sticks to 0 or 100 in a strong trend and gives many false signals when used alone. Decide the direction with something slower first.`,

  'builtin:cci': `Commodity Channel Index, by Donald Lambert (1980). How far the price is from its average, compared with its usual distance. In spite of its name, it works on any market.
## How it works
Distance between the typical price (high, low and close averaged) and its 20-bar average, divided by the average distance. Between -100 and +100, the price is within its habits.
## Reading it
- [teal] Above +100: unusually high. Two readings: the start of a strong rise (Lambert's original one), or an excess in a sideways market.
- Below -100: the mirror.
- Coming back inside the lines: the push is over.
${CROSS_ZERO}
${DIVERGENCE}
## Settings
- \`Length\`: 20 bars by default. Shorter crosses the lines more often.
## Limits
It has no upper or lower limit: 200 or 300 is possible, so compare with its own past. Check first whether the market trends or not, as the same value is read in opposite ways.`,

  'builtin:wpr': `Williams %R, by Larry Williams (1973). Where the close sits in the range of the last 14 bars, from -100 (at the lowest) to 0 (at the highest).
## Reading it
- [purple] Above -20, overbought: the close is near the top of the range. Below -80, oversold: near the bottom.
- In a strong trend it stays in a zone: this shows strength, not an excess.
- A warning in a rise: it no longer gets above -20 on a new push of the price.
- Crossing -50: the close changes half of the range, a simple sign of direction.
## Settings
- \`Length\`: 14 bars by default. Shorter gives more extremes.
## Good to know
It is the stochastic %K on another scale (%K minus 100), without smoothing: no need for both on one chart.`,

  'builtin:roc': `Rate of Change: by how many percent the price has moved in 12 bars. The purest measure of momentum.
## Reading it
- [blue] Above zero: the price is higher than 12 bars ago. Below: it is lower.
- Rising line: the move speeds up. Falling but above zero: the price still rises, more slowly.
- Extremes: compare with the past of the same ticker, there is no general level.
${DIVERGENCE}
## Settings
- \`Length\`: 12 bars by default. On a daily chart, 21 is about a month of the stock market and 252 a year.
## What it is used for
Being in percent, it can be compared between tickers: the highest have led the market over the period.
## Limits
It depends on two bars only, today's and the one 12 bars ago: an old spike leaving the window makes the line jump although nothing happens now.`,

  'builtin:mom': `Momentum: the close minus the close 10 bars ago, in the currency of the price. The speed of the market in its simplest form.
## Reading it
- [orange] Above zero: the price is higher than 10 bars ago. Below: it is lower.
- The line turns **before** the price: a rise that slows down makes it fall while the price still goes up.
${CROSS_ZERO}
${DIVERGENCE}
## Settings
- \`Length\`: 10 bars by default. Longer is smoother and follows larger moves.
## Limits
Values are in currency, so they cannot be compared between tickers or distant years: use the ROC for that. Like it, it jumps when an unusual bar leaves the window.`,

  'builtin:tsi': `True Strength Index, by William Blau (1991). A momentum smoothed twice: it follows the main moves and ignores most of the noise.
## How it works
It smooths the bar-to-bar changes twice (25 then 13 bars), and divides them by the same calculation without the sign. The result goes from -100 to +100.
## Lines
- [blue] **TSI**. [orange] **Signal**: its 7-bar average.
## Reading it
- Above zero: momentum is up. Below: down.
- TSI crossing its signal: the momentum turns. The first sign.
- Extremes: often around +25 and -25 for an index, more for a volatile ticker. Compare with its own past.
${DIVERGENCE}
## Settings
- \`Long length\` and \`Short length\`: 25 and 13, the two smoothings.
- \`Signal length\`: 7 by default; 13 gives fewer crosses.
## Limits
Smoother than the RSI, but a little later. In a sideways market it crosses zero without meaning.`,

  'builtin:kst': `Know Sure Thing, by Martin Pring (1992). Four speeds of the market combined into one line, to follow the main cycles rather than one single length.
## How it works
Four rates of change (10, 15, 20 and 30 bars), each one smoothed, then added up. The longest counts four times as much as the shortest.
## Lines
- [green] **KST**. [red] **Signal**: its 9-bar average.
## Reading it
- KST crossing above its signal: momentum turns up. Below: down. These are its main signals.
- The cross is worth more when it goes the way of the long trend.
${CROSS_ZERO}
${DIVERGENCE}
## Settings
- \`ROC length #1\` to \`ROC length #4\`: the four lengths. \`SMA length #1\` to \`SMA length #4\`: the smoothing of each one.
- \`Signal length\`: 9 by default.
## Limits
There is no fixed overbought level: compare with the past of the ticker. Slow by nature, it suits daily and weekly charts better than minutes.`,

  'builtin:cmo': `Chande Momentum Oscillator, by Tushar Chande (1994). The balance between rises and falls, from -100 to +100.
## How it works
Sum of the gains minus sum of the losses over 9 bars, divided by their total. 0: they are equal. +100: only gains.
## Reading it
- [fuchsia] Above +50, overbought; below -50, oversold: the levels usually watched (not drawn here).
${CROSS_ZERO}
- Far from zero for a long time: a strong trend. Around zero: no trend.
${DIVERGENCE}
## Settings
- \`Length\`: 9 bars by default, nervous. 14 to 20 for a calmer line.
## Good to know
A cousin of the RSI, without its smoothing: it reaches extremes faster and more often.`,

  'builtin:ao': `Awesome Oscillator, by Bill Williams (1990s). The momentum of the last 5 bars against that of the last 34, as columns around zero.
## How it works
A 5-bar average minus a 34-bar average, both taken on the middle of the bars rather than their close.
## Reading it
- [teal] Above zero: the short term is stronger than the long one, buyers lead. Below: sellers lead.
- Columns growing away from zero: the move speeds up. Shrinking: it slows down.
- **Saucer**: above zero, two shrinking columns then a taller one, the rise starts again. Below zero, the mirror.
- **Twin peaks**: below zero, two lows with the second one closer to zero, a possible turn up. Above zero, the mirror.
## Settings
- \`Fast length\` and \`Slow length\`: 5 and 34 by default, the author's values.
## Limits
The columns have one color here: compare their heights. The values are in currency, so they cannot be compared between tickers.`,

  'builtin:uo': `Ultimate Oscillator, by Larry Williams (1976). Buying pressure over three lengths at once, to avoid the false signals of an oscillator that only looks at one.
## How it works
For each bar, it takes the part of the range won by the buyers. The averages over 7, 14 and 28 bars are combined, the shortest counting four times as much as the longest.
## Reading it
- [purple] Above 70, overbought; below 30, oversold. Being smoother, it gets there less often than other oscillators.
- Williams' bullish signal has three steps: the price makes a lower low but the oscillator does not, the first low was below 30, then the oscillator goes above the high between the two.
- The bearish signal is the mirror, from above 70.
## Settings
- \`Fast length\`, \`Middle length\`, \`Slow length\`: 7, 14 and 28. Keep each one about twice the one before.
## Limits
Good signals are rare. A crossing of 70 or 30 alone was never meant to be a signal.`,

  'builtin:trix': `TRIX, by Jack Hutson (1980s). The speed of an average smoothed three times: only the lasting moves remain.
## How it works
An EMA of an EMA of an EMA (15 bars each), then its change from one bar to the next. Here in hundredths of a percent: 10 means 0.1 % per bar.
## Reading it
- [red] Above zero: the smoothed trend rises. Below: it falls. Crossing zero is the main signal.
- The slope of the line shows whether the trend speeds up or slows down, before the zero line is crossed.
${DIVERGENCE}
## Settings
- \`Length\`: 15 bars by default. 9 for earlier signals, 30 for the long trend.
## Limits
Three smoothings make it calm but late: a sharp turn is seen after a few bars. It filters small sideways moves well.`,

  'builtin:coppock': `Coppock Curve, by Edwin Coppock (1962). Made for one thing: spotting the **major lows** of a stock market, on a monthly chart.
## How it works
The change over 14 months plus the change over 11 months, smoothed over 10. It is said that Coppock took those lengths from the usual time of mourning after a loss.
## Reading it
- [blue] The signal: the curve is **below zero and turns up**. The market comes out of a long fall.
- Above zero and turning down: the rise slows down, but this was never meant as a signal to sell.
## Settings
- \`Long ROC\`, \`Short ROC\`, \`WMA length\`: 14, 11 and 10, in bars. They only have their original meaning on a **monthly** chart.
## Limits
A few signals per decade, some of them too early in a long bear market. On a daily chart it is only one more momentum indicator.`,

  'builtin:connors-rsi': `Connors RSI, by Larry Connors (2012). A very short-term oscillator that looks for brief excesses, to be followed by a return.
## How it works
The average of three scores from 0 to 100:
- an RSI over 3 bars: the latest push;
- an RSI of the streak: how many bars in a row have closed up or down;
- the rank of the latest change among the last 100: is it unusual?
## Reading it
- [purple] Below 10: a brief excess of selling. Above 90: a brief excess of buying.
- Its author uses it **in the direction of the long trend**: below 10 while the price is above its 200-bar average.
- An exit is often taken as soon as it is back above 50 to 70.
## Settings
- \`RSI length\` 3, \`Up/down streak length\` 2, \`Percent rank length\` 100.
- \`Overbought\` and \`Oversold\`: 90 and 10; 95 and 5 for rarer cases.
## Limits
Designed for American stocks on daily charts, over a few days. In a crash it stays below 10 while the price keeps falling.`,

  'builtin:reverse-rsi': `The RSI turned around: instead of giving the RSI of a price, it gives **the price that puts the RSI at a level**. Lines on the chart itself, and a table with the distance to each price.
## Lines
- [red] The close that puts the RSI at 70. [gray] At 50. [green] At 30.
- Each line is drawn on the bar it applies to: a close above the red line is exactly an RSI above 70, a close below the green one an RSI below 30.
- The three lines stay still while a bar is in progress: they only depend on the closes before it.
## The table
- First row: the RSI now. Then one row for each RSI from 25 to 75, 5 by 5. The levels drawn on the chart are in red and green.
- [white] **This bar**: where the bar in progress has to close. **Next bar**: where the one after it would have to close, if this one closed at the current price.
- **Move**: distance from the current price, in %.
- [gray] **out of reach, min 42**: even a price of zero would leave the RSI at 42, so no price gives the level.
## Why a line stops
A strong rise fills the RSI with gains. To bring it down to 30 in a single bar, the fall would sometimes have to be larger than the price itself: the price needed would be negative. It does not exist, so the line has a hole there. This is common on the monthly chart of Bitcoin, rare on a daily chart. The lower lines also stop when the level needs a fall of more than 60% in one bar: a crash, not a pullback. The table still gives that price.
## Reading it
- Price above the red line: overbought according to the RSI. Below the green one: oversold.
- The gray line separates the zone of the buyers from the zone of the sellers.
- It gives a concrete level in advance: "at this price, the RSI will be at 30". Handy for an alert.
- Lines close to the price: a small move is enough to change the RSI. Far lines: the RSI has room.
## Settings
- \`RSI length\`: 14 bars by default.
- \`Upper level\`, \`Middle level\`, \`Lower level\`: 70, 50 and 30.
- \`Extreme levels\`: two more lines and rows, at 80 and 20.
- \`Largest fall drawn (%)\`: 60, for the lower lines. Less for cleaner lines, 100 to draw every price that exists.
- \`Show table\` and \`Position\`: the table, and its corner.
- \`RSI levels\`: the rows of the table, separated by commas. The levels of the lines are always added; empty, only those.
- \`Prices for\`: \`This bar\`, \`Next bar\` or \`Both\`. Once the market is closed, only the next bar matters.
- \`Test a move (%)\`: the question the other way around. With -10, one more row gives the RSI after a fall of 10%.
## Good to know
- It uses Cutler's RSI (simple averages) rather than Wilder's: the levels differ a little from those of the usual RSI, but they are exact and do not depend on where the history starts.
- The lines follow the price: they are not supports or resistances.
- Three alerts: RSI above the upper level, below the lower one, across the middle one.`,

  // ---------- Trend, continued ----------
  'builtin:chandelier': `Chandelier Exit, by Chuck LeBeau. A trailing stop that hangs from the highest price, like a chandelier from the ceiling, far enough to survive normal pullbacks.
## Lines
- [green] Under the price: stop of a long position. The highest close of 22 bars minus 3 ATR.
- [red] Above the price: stop of a short position. The lowest close plus 3 ATR.
- Dot: the side has just changed, [green] up or [red] down.
## Reading it
- As long as the price closes above the green line, the uptrend is considered intact.
- The green line only rises while the trend lasts; the red one only falls.
- The side changes on a **close** beyond the opposite stop, not on a wick.
## Settings
- \`ATR period\`: 22 bars by default, about a month of the stock market.
- \`ATR multiplier\`: 3 by default. Higher gives more room, with a larger loss at the exit.
- \`Use close for extremums\`: ticked, it starts from the highest close; unticked, from the highest wick, for a stop closer to the price.
## Limits
It is first an exit tool: in a sideways market its changes of side are not good entries.`,

  // ---------- Volatility ----------
  'builtin:bb-pctb': `Bollinger %B: where the close sits in its Bollinger Bands, as a single number.
## Reading it
- [blue] 1: on the upper band. 0.5: on the middle line. 0: on the lower band.
- Above 1 or below 0: the close is outside the bands, an unusual push.
- In a sideways market, a return inside after leaving often announces a move towards the other side.
- In a strong trend, %B stays above 0.8 (or below 0.2): this is strength, not an excess.
- Two lows of the price with a higher %B on the second: the selling pressure eases.
## Settings
- \`Length\` and \`Multiplier\`: 20 and 2. Use the same values as your Bollinger Bands.
## What it is used for
Comparing tickers, setting alerts or filtering a list on a position in the bands, without looking at the chart.`,

  'builtin:bb-width': `Bollinger BandWidth: the distance between the two Bollinger Bands, in percent of the middle line. A thermometer of volatility, **without direction**.
## Reading it
- [orange] Low compared with the last months: **squeeze**. The market is compressed and a larger move often follows.
- Rising quickly from a low: the move has started. Look at the price for its direction.
- Very high then turning down: the strongest part of the move is often over.
## Settings
- \`Length\` and \`Multiplier\`: 20 and 2, as for the Bollinger Bands.
## Limits
There is no universal level: 5 % is wide for an index and narrow for a crypto. Compare with the past of the same ticker and timeframe. A squeeze can last, and its first breakout is sometimes false.`,

  'builtin:hist-vol': `Historical Volatility: how much the price has really moved lately, expressed as a yearly percentage. The figure used by option traders.
## How it works
Standard deviation of the bar-to-bar changes over 20 bars, scaled up to a year.
## Reading it
- [red] 20 means that, at this pace, the price would end the year within about 20 % of today's level two times out of three.
- To give an idea: 10 to 20 for a stock index in calm times, 20 to 50 for a stock, 40 to 100 for a crypto.
- It rises in falls and crises, and goes down in quiet rises. High periods and calm periods follow each other.
- Compared with the implied volatility of options: options are expensive when theirs is well above.
## Settings
- \`Length\`: 20 bars by default, about a month of the stock market.
- \`Periods per year\`: how many bars there are in a year. 252 for the daily bars of a stock, **365 for a crypto**, 52 on a weekly chart, 12 on a monthly one. With a wrong value the figure is wrong, although the shape stays right.
## Limits
It looks at the past only and gives no direction.`,

  'builtin:stdev': `Standard deviation of the close: how far the last 20 closes are spread around their average, in currency. It is what sets the width of the Bollinger Bands.
## Reading it
- [purple] High: the closes are scattered, by a strong trend or by agitation. Low: they are grouped, the market is calm.
- A long period at the bottom often comes before a larger move.
- It gives no direction.
## Settings
- \`Length\`: 20 bars by default.
## Limits
A steady trend also raises it, even without agitation. In currency, it cannot be compared between tickers: use Bollinger BandWidth or Historical Volatility for that.`,

  'builtin:ttm-squeeze': `TTM Squeeze, by John Carter. It spots a market that compresses before a larger move, and shows the momentum to guess on which side it may leave.
## Dots on the zero line
- [red] **Squeeze on**: the Bollinger Bands are inside the Keltner Channel. The market is unusually calm, energy builds up.
- [green] **No squeeze**. The first green dot after a row of red ones is the **release**: the move may start.
## Columns: momentum
- [aqua] Above zero and rising. [blue] Above zero but falling back.
- [red] Below zero and falling. [yellow] Below zero but rising back.
## Reading it
- Wait for the first green dot after several red ones, and look at the side of the columns: above zero, a move up is more likely; below, a move down.
- The change of shade (aqua to blue, red to yellow) shows that the push slows down: often used as an exit.
## Settings
- \`Length\`: 20 bars, for everything.
- \`Bollinger multiplier\`: 2 by default.
- \`Keltner ATR multiplier\`: 1.5 by default. Higher finds more squeezes, less tight ones.
## Limits
Some releases fail and go the other way. NS TTM Squeeze shows four degrees of compression, on the price chart.`,

  // ---------- Volume ----------
  'builtin:obv': `On-Balance Volume, by Joe Granville (1963). A running total of the volume: added when the bar closes higher, taken away when it closes lower. The idea: volume moves before the price.
## Reading it
- [blue] Rising: the volume is mostly on the rising bars, the buyers accumulate. Falling: they sell.
- It should go the same way as the price. When both rise, the trend is healthy.
- OBV breaking a former high **before** the price: a sign in favour of a breakout.
${DIVERGENCE}
## Good to know
There is no setting, and the value itself means nothing: it depends on the first bar loaded. Only the direction and the shape count.
## Limits
The whole volume of a bar goes to one side, even if it closes higher by a cent. One huge bar can shift the line for a long time. ${NEEDS_VOLUME}`,

  'builtin:adl': `Accumulation / Distribution line, by Marc Chaikin. A running total of the volume like the OBV, but weighted by **where the close is** in the bar.
## How it works
Close at the high: all the volume is added. At the low: all of it is taken away. In the middle: nothing.
## Reading it
- [teal] Rising: the closes are near the highs with volume, it is accumulation. Falling: distribution.
- Same direction as the price: the trend is supported by the volume.
${DIVERGENCE}
## Good to know
There is no setting. Only the direction and the shape count, not the value, which depends on the first bar loaded.
## Limits
It ignores gaps: a price that opens much lower then closes at the top of its bar counts as a purchase. ${NEEDS_VOLUME}`,

  'builtin:cmf': `Chaikin Money Flow, by Marc Chaikin. Buying or selling pressure over the last 20 bars, between -1 and +1.
## How it works
Each bar gets a score from its close: +1 at its high, -1 at its low. The scores are averaged, weighted by volume.
## Reading it
- [green] Above zero: the buyers dominate, bars close near their highs with volume. Below: the sellers.
- Above +0.05 or below -0.05 the reading becomes clearer; beyond 0.25, strong pressure.
- Useful to judge a breakout: a new high with a CMF below zero is doubtful.
${DIVERGENCE}
## Settings
- \`Length\`: 20 bars by default, about a month of the stock market. Longer gives fewer changes of side.
## Limits
It ignores gaps between bars. Crossings near zero mean little. ${NEEDS_VOLUME}`,

  'builtin:chaikin-osc': `Chaikin Oscillator, by Marc Chaikin. The momentum of the Accumulation / Distribution line: a MACD applied to volume, to see the change of pressure sooner.
## How it works
A 3-bar average minus a 10-bar average, both of the Accumulation / Distribution line.
## Reading it
- [blue] Above zero: buying pressure increases. Below: selling pressure does.
- Crossing zero in the direction of the price trend: the trend starts again after a pause.
${DIVERGENCE}
## Settings
- \`Fast length\` and \`Slow length\`: 3 and 10 by default. 6 and 20 for a calmer line.
## Limits
Nervous: use it with a trend indicator, not alone. The values depend on the volume of the ticker, there is no general level. ${NEEDS_VOLUME}`,

  'builtin:mfi': `Money Flow Index, by Gene Quong and Avrum Soudack (1989). An RSI that takes the volume into account: whether the money goes into the rises or into the falls, from 0 to 100.
## How it works
For each bar, price times volume. It is counted as positive when the typical price rises, negative when it falls, and the two totals are compared over 14 bars.
## Reading it
- [purple] Above 80, overbought; below 20, oversold. In a strong trend it can stay there.
- Coming back out of a zone is worth more than entering it.
- Divergences with the price are its best use: a new high with less money behind it.
- Compared with the RSI: an MFI clearly lower shows a rise with little volume.
## Settings
- \`Length\`: 14 bars by default.
## Limits
${NEEDS_VOLUME}`,

  'builtin:force': `Force Index, by Alexander Elder (1993). The strength of a move from three things: its direction, its size and its volume.
## How it works
Change of the close times the volume, averaged over 13 bars. A large rise with a lot of volume gives a high value.
## Reading it
- [orange] Above zero: the buyers have the strength. Below: the sellers.
- A peak at a new high of the price confirms it. A lower peak warns that it lacks force.
- Elder also uses a 2-bar version: in a rising trend, a dip below zero marks a pullback.
- Close to zero: a move without volume, or volume without a move.
## Settings
- \`Length\`: 13 bars for the trend, 2 to time a pullback.
## Limits
The values depend on the price and the volume of the ticker: compare them with its own past only. ${NEEDS_VOLUME}`,

  'builtin:vol-osc': `Volume Oscillator: is the volume rising or falling? It compares a fast average of the volume with a slow one. It says **nothing about the price**.
## Reading it
- [gray] Above zero: the last 5 bars are busier than the last 10. 20 means 20 % busier. Below: the activity goes down.
- Price rising with a positive value: the move attracts people. With a negative one: it lacks support.
- Breakout with a high value: more convincing.
- Falling values during a pullback: a simple pause, without pressure.
## Settings
- \`Fast length\` and \`Slow length\`: 5 and 10 by default. 14 and 28 for a calmer view.
## Limits
Volume has its habits (openings, week-ends, holidays) that move the oscillator without meaning anything. ${NEEDS_VOLUME}`,

  'builtin:eom': `Ease of Movement, by Richard Arms. Does the price move easily, or does it take a lot of volume to push it?
## How it works
Move of the middle of the bar, divided by the volume per unit of height, then averaged over 14 bars.
## Reading it
- [teal] Clearly above zero: the price rises easily, with little volume against it. Clearly below: it falls easily.
- Near zero: the price barely moves, or it takes a lot of volume to do so. There is resistance.
- Crossing zero: ease changes side. A return above zero in a rise is a favourable sign.
## Settings
- \`Length\`: 14 bars by default. Longer smooths the jumps.
## Limits
The scale depends on the price and the volume of the ticker: only the sign and the shape can be read. ${NEEDS_VOLUME}`,

  'builtin:pvt': `Price Volume Trend: a running total of the volume like the OBV, but each bar only adds a share of it, **in proportion to its change in percent**.
## How it works
A rise of 2 % adds 2 % of the volume of the bar; a fall of 0.1 % takes away 0.1 % of it. A tiny move no longer counts as much as a large one.
## Reading it
- [blue] Rising with the price: the trend is supported by the volume. Falling: the money leaves.
- A new high of the PVT before the price: a sign in favour of a breakout.
${DIVERGENCE}
## Good to know
There is no setting. Only the direction and the shape count: the value depends on the first bar loaded. Often preferred to the OBV for its finer measure.
## Limits
${NEEDS_VOLUME}`,

  'builtin:klinger': `Klinger Volume Oscillator, after Stephen Klinger. It compares the short-term flow of volume with the long-term one, to see turns without losing the main trend.
## How it works
The volume counts as positive when the typical price rises, negative when it falls. The line is its 34-bar average minus its 55-bar average. This is the simplified version, without the weighting of the original.
## Lines
- [blue] **KVO**. [orange] **Signal**: its 13-bar average.
## Reading it
- KVO crossing above its signal: volume turns in favour of the buyers. Below: of the sellers. Mostly followed in the direction of the trend.
${CROSS_ZERO}
${DIVERGENCE}
## Settings
- \`Fast length\`, \`Slow length\`, \`Signal length\`: 34, 55 and 13, the author's values.
## Limits
It crosses its signal often: a trend indicator beside it helps to sort the signals. ${NEEDS_VOLUME}`,

  'builtin:vrvp': `Visible Range Volume Profile: how much was traded **at each price**, for the candles on screen. The usual volume says when people traded, this one says where.
## Drawing
- Each row is a price zone. Its length is the volume traded there: [#2962ff] during rising candles, [#fb8c00] during falling ones.
- Stronger color: the **value area**, the rows around the busiest one that hold 30 % of the volume.
- [#f23645] Line: **point of control** (POC), the price with the most volume.
## Reading it
- Long rows: prices where many people have a position. The market slows down there, they often act as supports or resistances.
- Short rows: prices crossed quickly. The market often goes through them just as fast the next time.
- The POC attracts the price in a quiet market.
- Price above the busiest zone: most of those buyers are in profit. Below: they are at a loss and may sell on the way back.
## Settings
- \`Rows\`: number of price zones, 100 by default. Fewer gives a simpler picture.
- \`Value area %\`: 30 by default; 70 is the classic value.
- \`Width %\`, \`Placement\`, \`Opacity %\`: its look.
## Good to know
It is recalculated as you scroll or zoom: the levels depend on what is on screen. For fixed periods, use NS FRVP or NS Multi-FRVP. ${NEEDS_VOLUME}`,

  'builtin:quote-volume': `The money traded during each bar rather than the number of shares or coins: USDT for BTCUSDT, dollars for an American stock.
## Why it helps
When the price has been multiplied by ten, the same number of coins stands for ten times more money. The volume in money can be compared between distant years and between tickers of the same currency.
## Bars
- [#26a69a] Rising candle. [#ef5350] Falling candle.
- Full color: the figure comes from the source. Pale color, **(estimated)** in the legend: volume times the average price of the bar, when the source does not give it.
- [#ff9800] Average, off by default.
## Reading it
- Tall bars show where the big money moved: breakouts, panics, news.
- The amount per day also tells how easily a ticker can be bought or sold without moving its price.
## Settings
- \`Volume in\`: quote currency (the money) or base currency (the coins or shares).
- \`Moving average\` and \`Length\`: average of the bars, over 20 by default.
- The colors, including the pale ones.
## Limits
For a crypto, it is the volume of one exchange, not of the whole market.`
}
