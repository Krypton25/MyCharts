// Multi-timeframe technical analysis panel
export const mtf = {
  mtfTimeframes: 'Timeframes',
  mtfEditTfsTip:
    'Choose the timeframes analysed (up to 8). Short ones time entries, 4h gives the direction, D and W the dominant context.',
  mtfTooFewBars: 'Not enough bars on this timeframe',
  mtfBull: 'Bull',
  mtfBear: 'Bear',
  mtfNeutral: 'Neutral',
  mtfBullish: 'bullish',
  mtfBearish: 'bearish',
  mtfTfBullish: 'timeframes bullish',
  mtfTfBearish: 'timeframes bearish',
  mtfScore: 'Score',
  mtfAbove: 'above',
  mtfBelow: 'below',
  mtfAboveZero: 'above zero',
  mtfBelowZero: 'below zero',
  mtfRising: 'rising',
  mtfFalling: 'falling',
  mtfFlat: 'flat',
  mtfBars: 'Bars',
  mtfBarsAgo: 'bars ago',
  mtfWeight: 'Weight in the overall verdict',
  mtfTesting: 'testing',

  mtfRoleTiming: 'Timing',
  mtfRoleDirection: 'Direction',
  mtfRoleContext: 'Context',
  mtfRoleTimingTip: 'Short timeframe: momentum and timing of entries. Lightest weight.',
  mtfRoleDirectionTip: 'Middle timeframe (4h): tactical direction.',
  mtfRoleContextTip:
    'Daily and weekly: the dominant context. Heaviest weight; it wins when timeframes disagree.',

  mtfTileShort: 'Short term',
  mtfTileShortTip:
    'Weighted confluence score of the timing timeframes (under 4h): momentum right now. Bull above +20, Bear under −20.',
  mtfTileHigher: 'Higher timeframes',
  mtfTileHigherTip:
    'Weighted confluence score of 4h, D and W (W counts the most): the trend you trade with. Bull above +20, Bear under −20.',
  mtfTileAlign: 'Alignment',
  mtfTileAlignTip: 'How many timeframes have a trend going the same way (trend row of the matrix).',
  mtfTileDiv: 'Divergences',
  mtfTileDivTip:
    'RSI divergences confirmed in the last 10 bars, on every timeframe. + = bullish, − = bearish. Details in the RSI section.',
  mtfNoShortTf: 'No timeframe under 4h',
  mtfNoHigherTf: 'No timeframe of 4h or more',
  mtfNoDiv: 'None active',

  mtfSetupAlignedBull: 'Aligned bullish: context and timing agree to the upside',
  mtfSetupAlignedBear: 'Aligned bearish: context and timing agree to the downside',
  mtfSetupPullback: 'Pullback in an uptrend: higher timeframes bullish, short term weak',
  mtfSetupBounce: 'Bounce in a downtrend: higher timeframes bearish, short term strong',
  mtfSetupMixed: 'Mixed: no dominant direction on the higher timeframes',
  mtfSetupTip:
    'Reading of the two groups: the higher timeframes give the direction, the short ones the timing. A pullback in an uptrend (or a bounce in a downtrend) is where the short term can turn back in the direction of the context.',

  mtfRowTrend: 'Trend',
  mtfRowTrendTip:
    'Bull = most moving averages rising AND close above its RMA 14. Bear = most falling AND close below. Otherwise Neutral. Details in the Trend dashboard.',
  mtfRowRsi: 'RSI',
  mtfRowRsiTip: 'RSI 14 and its direction. Green above 55, red under 45. ◆ = an active divergence.',
  mtfRowMacd: 'MACD',
  mtfRowMacdTip: 'Sign of the MACD line (12/26) and direction of its histogram.',
  mtfRowAdx: 'ADX',
  mtfRowAdxTip:
    'ADX 14 and its direction. Under 13 no trend at all, under 25 a weak one; from 25 green if +DI leads, red if −DI leads.',
  mtfRowStructure: 'Structure',
  mtfRowStructureTip:
    'Nearest Fibonacci level of the latest swing leg (↑ up leg, ↓ down leg). R = retracement inside the leg, E = extension beyond its end, X = past its start.',
  mtfRowAtr: 'ATR%',
  mtfRowAtrTip:
    'ATR 14 in % of price. OB / OS = price stretched above / below its averages versus that volatility (NS Volatility Background thresholds). Orange = volatility in its top 20% of the last 250 bars.',
  mtfRowSqueeze: 'Squeeze',
  mtfRowSqueezeTip:
    'TTM Squeeze, worked out as in NS TTM (TTM Squeeze of the library, on Wilder ATR, may start or end a bar apart): On = Bollinger bands inside the Keltner channel (energy building), with its length in bars. Fired = released in the last 5 bars, arrow = direction of the momentum.',
  mtfRowVolume: 'Volume',
  mtfRowVolumeTip:
    'Last bar volume against the 20-bar average, and the trend of volume. Color = share of volume on up bars.',
  mtfRowScore: 'Confluence',
  mtfRowScoreTip:
    'All the readings of the timeframe in one score, from −100 (everything bearish) to +100 (everything bullish). Trend weighs the most.',

  mtfCloseVsRma: 'Close vs RMA 14',
  mtfRsiEma: 'EMA 9 of RSI',
  mtfDivergence: 'Divergence',
  mtfDivRegular: 'Regular',
  mtfDivHidden: 'Hidden',
  mtfHistogram: 'Histogram',
  mtfAdxAbsent: 'No trend',
  mtfAdxWeak: 'Weak trend',
  mtfAdxBull: 'Bullish trend',
  mtfAdxBear: 'Bearish trend',
  mtfLegUp: 'Up leg',
  mtfLegDown: 'Down leg',
  mtfFibRetr: 'Retracement',
  mtfFibExt: 'Extension',
  mtfFibRev: 'Past leg start',
  mtfStructTip: 'Swings = pivots of 3 bars on each side, last 300 bars.',
  mtfPercentile: 'Percentile',
  mtfRegimeCompressed: 'Compressed',
  mtfRegimeNormal: 'Normal',
  mtfRegimeElevated: 'Elevated',
  mtfRegimeExtreme: 'Extreme',
  mtfNsBg: 'Overextension',
  mtfNsBgTip:
    'Same test as NS Volatility Background (adaptive, default settings): the deviations of price from its EMA 12 and EMA 26 (smoothed 3), counted in ATRs, both unusually far from their usual center (1.3 standard deviations above, 1.25 below, measured on the last ~280 bars). × 1.2 = deep. Often near the end of a move.',
  mtfNsNone: 'None',
  mtfNsOb: 'Overbought',
  mtfNsDeepOb: 'Deeply overbought',
  mtfNsOs: 'Oversold',
  mtfNsDeepOs: 'Deeply oversold',
  mtfSqzOn: 'On',
  mtfSqzOff: 'Off',
  mtfSqzFired: 'Fired',
  mtfSqzOnTip: 'Squeeze on: Bollinger bands inside the Keltner channel',
  mtfSqzOffTip: 'No squeeze',
  mtfSqzFiredTip: 'Squeeze released',
  mtfMomentum: 'Momentum',
  mtfNoVolume: 'No volume from this source',
  mtfRelVol: 'Relative volume',
  mtfVolTrend: 'Volume trend',
  mtfUpVolume: 'Up volume',

  mtfColVerdict: 'Verdict',
  mtfColVsRma: 'vs RMA 14',
  mtfColVsRmaTip:
    'Close against its RMA 14 (Wilder average of 14 bars). On D and W the RMA 14 often acts as support in an uptrend and resistance in a downtrend. "testing" = within 0.3 ATR of it.',
  mtfColRsiEma: 'vs EMA 9',
  mtfColRsiEmaTip: 'RSI against its own 9-bar EMA: above = momentum improving.',
  mtfColBias50: 'Bias (50)',
  mtfColDivTip:
    'Regular: price makes a new low (high) but RSI does not: possible reversal. Hidden: price makes a higher low (lower high) but RSI a lower (higher) one: trend continuation. Age = bars since the second pivot.',
  mtfColMacdTip: 'MACD line (EMA 12 − EMA 26) against zero.',
  mtfColZeroCross: 'Zero cross',
  mtfColZeroCrossTip:
    'Last time the histogram (MACD − signal) changed sign. Highlighted when 3 bars old or less.',
  mtfCrossUp: 'Up',
  mtfCrossDown: 'Down',
  mtfColState: 'State',
  mtfColAdxStateTip:
    'ADX under 13: no trend. Under 25: weak trend. 25 and more: bullish if +DI > −DI, else bearish.',
  mtfColPercentileTip: 'Rank of today’s ATR% among the last 250 bars (100 = highest).',
  mtfColZTip: 'Standard deviations of today’s ATR% from its 250-bar mean.',
  mtfColRegime: 'Regime',
  mtfColSqzBarsTip: 'Length of the squeeze (or of the time without one), or bars since it fired.',
  mtfColMomTip:
    'TTM momentum: linear regression of price against the middle of its 20-bar range and average.',
  mtfColRelVolTip: 'Last bar volume / average of the 20 bars before.',
  mtfColVolTrendTip: '5-bar average volume against the 20-bar one (±10%).',
  mtfColUpVolTip: 'Share of the last 20 bars’ volume traded on up bars (close ≥ open).',
  mtfColLeg: 'Latest leg',
  mtfColLegTip: 'Last two confirmed swings (pivots of 3 bars on each side).',
  mtfColFib: 'Nearest level',
  mtfColFibTip:
    'Where price sits in the Fibonacci grid of that leg, with the price of the nearest level.',
  mtfColRuler: 'Position',
  mtfRulerTip:
    'The leg from its start (left tick) to its end (right tick); shaded = golden pocket (0.5–0.618 retracement); small ticks on the right = 1.272 and 1.618 extensions. The marker is the close.',
  mtfResistances: 'Resistances',
  mtfSupports: 'Supports',
  mtfSwing: 'Swing',
  mtfStrength: 'Strength',
  mtfSrRmaTip: 'RMA 14 of this timeframe: a dynamic level.',
  mtfSrSwingTip:
    'Swing highs and lows merged within half an ATR. Strength grows with the touches and with other timeframes agreeing on the level.',

  mtfSecTrend: 'Trend dashboard',
  mtfMaVote: 'Moving averages vote',
  mtfTrendRule:
    'Verdict = the moving averages vote (more rising than falling = bull, more falling = bear) AND the close on the same side of its RMA 14. When they disagree (or the vote is a tie) the verdict is Neutral.',
  mtfTrendRuleShort: 'Verdict = MA vote and close vs RMA 14 agreeing',
  mtfTrendTfTip:
    'Colored by the vote of the moving averages of the row (majority of rising or falling).',
  mtfTrendNa: 'Not enough bars for this average',
  mtfTrendSettings: 'Settings',
  mtfTrendReset: 'Reset',
  mtfSlopeBars: 'Slope bars',
  mtfSlopeBarsTip: 'Each average is compared with its value this many bars ago.',
  mtfThreshold: 'Threshold',
  mtfThresholdTip:
    'Slope in % over the slope bars under which an average counts as flat (→). Base value for D, W and M.',
  mtfThresholdScale: 'Thresholds ÷2 from 30m to 6h, ÷5 under 30m.',
  mtfSecTrendTip:
    'Direction of each moving average (EMA 8, EMA 20, RMA 14, EMA 40, SMA 50, SMA 100, SMA 200) over the slope bars: rising, falling, or flat when its slope stays under a threshold. The timeframe is colored by their majority; the verdict also needs the close on the same side of its RMA 14.',
  mtfSecRsi: 'RSI',
  mtfSecRsiTip:
    'RSI 14: level, against its EMA 9, bias around 50, and regular / hidden divergences on swing pivots.',
  mtfSecMacd: 'MACD',
  mtfSecMacdTip:
    'MACD 12 / 26 / 9: line against zero, histogram direction and its last zero cross.',
  mtfSecAdx: 'ADX',
  mtfSecAdxTip: 'ADX 14 (trend strength) with +DI / −DI (which side leads).',
  mtfSecStructure: 'Market structure',
  mtfSecStructureTip:
    'Latest swing leg of each timeframe and where price sits in its Fibonacci grid; nearest supports and resistances of all timeframes (swings and RMA 14), with their distance and strength.',
  mtfSecAtr: 'Volatility & extension',
  mtfSecAtrTip:
    'ATR% (ATR 14 in % of price), its percentile and z-score over 250 bars, and the overextension test of NS PPO / NS Volatility Background.',
  mtfSecSqueeze: 'TTM Squeeze',
  mtfSecSqueezeTip:
    'Bollinger bands (20, 2) inside the Keltner channel (20, 1.5 ATR) = volatility compressed, a move often follows. The momentum tells its likely side.',
  mtfSecVolume: 'Volume',
  mtfSecVolumeTip: 'Relative volume, trend of volume and the split between up and down bars.'
}
