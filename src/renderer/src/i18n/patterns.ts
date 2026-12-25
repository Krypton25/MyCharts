// Patterns backtest panel
export const patterns = {
  panelPatterns: 'Patterns backtest',
  hbTabHarmonics: 'Harmonics',
  hbTabChart: 'Chart patterns',
  hbTabCandles: 'Candles',
  hbTabGaps: 'Gaps',
  hbTabFib: 'Fibonacci',
  hbTabDivergence: 'Divergences',
  hbAllCandles: 'All candles',
  hbAllLevels: 'All levels',
  hbAllDivergences: 'All divergences',
  hbGapFill: 'Fill',
  hbGapRetest: 'Retest',
  hbAuto: 'auto',
  hbStopAtr: 'Stop +ATR',
  hbStopAtrTip:
    'How far beyond the natural stop level the stop sits, in ATR 14 (0 = exactly at the level: the pattern extreme, the pivot, the start of the leg, the far edge of the gap)',
  hbRr: 'Targets R:R',
  hbRrTip:
    'Targets as reward-to-risk ratios. Risk (R) = the distance from the entry to the stop; a target of 2 lies 2 × R from the entry (2:1 reward to risk)',
  hbRetestRr: 'Retest R:R',
  hbRetestRrTip:
    'Retest targets as reward-to-risk ratios: 2 = twice the distance from the entry to the stop',
  hbHeightTargets: 'Targets × height',
  hbHeightTargetsTip:
    'Targets as multiples of the pattern height, projected from the breakout level (1 = the classic measured move). Empty = auto: the share of patterns of this kind that reach the full target in published statistics',
  hbFillTargets: 'Fill %',
  hbFillTargetsTip:
    'Fill targets: how much of the gap is filled, in % of its height from the edge the price left (50 = the middle, 100 = the far edge, 200 = one gap height beyond). The fill stop sits as far from the entry as the far edge, on the other side',
  hbExtTargets: 'Targets ext.',
  hbExtTargetsTip:
    'Targets as extensions of the leg measured from its start: 1 = back to the end of the leg, 1.272 and 1.618 = beyond it',
  hbConfirm: 'Confirm',
  hbConfirmTip:
    'Bars after the pattern for a close beyond it in its direction (the entry); a close beyond the other side first cancels it',
  hbPivot: 'Pivot',
  hbPivotTip: 'Bars on each side of a swing high or low',
  hbMinGap: 'Min gap',
  hbMinGapTip:
    'Keeps the clearest divergences: how much the oscillator must differ between the two swings, in standard deviations of its last 100 values. 0 = all of them, 1 = clear ones only. Same meaning as Minimum gap of the MC Divergences drawing',
  hbTrendAdx: 'Skip vs ADX',
  hbTrendAdxTip:
    'Leaves out the divergences against a strong trend: ADX 14 at this value or more, the other way, when the divergence becomes known. 0 = off, 25 = usual. The MC Divergences drawing fades the same ones (Fade against a strong trend, Strong trend ADX)',
  hbTipRr: 'reward to risk (the entry-to-stop distance times the ratio)',
  hbTipHeight: 'the pattern height, from the breakout level',
  hbTipAutoHeight:
    'Auto: the pattern height times the share of patterns of this kind that reach the full target',
  hbTipFilled: 'of the gap filled',
  hbTipRetrace: 'retracement of',
  hbTipExt: 'extension of the leg (1 = its end)',
  hbOscTip: 'The oscillator the divergences are read on, and its length',
  hbOscLengthTip: 'The length of the oscillator (2 to 200)',
  hbPattern: 'Pattern',
  hbBreakout: 'All patterns',
  hbRun: 'Run',
  hbStop: 'Stop',
  hbTfNewTip: 'Not computed by the last run: Run again to see this timeframe',
  hbCustom: 'Custom',
  hbCustomTip:
    'Add a timeframe by hand: 3m, 45m, 3h, 2D... (number then m, h or D), Enter to add. Built from a smaller timeframe (3h = three 1h bars): much slower to load.',
  hbCustomTfTip: 'Added by hand: built from a smaller timeframe, much slower to load',
  hbCustomRemove: 'Remove this timeframe',
  hbRunTip: 'Loads each timeframe ticked and computes its Results table',
  hbBars: 'Bars per timeframe',
  hbBarsTip:
    'The latest bars of each timeframe (older history is downloaded when the cache has less). More bars = a bigger sample, a slower run.',
  hbEntry: 'Entry',
  hbPatternEntryTip:
    'Confirmed pattern: a breakout is taken only once the last pivot is confirmed, Pivot bars after it. Early entry: from the bar after that pivot, so the breakouts that fail before its confirmation are counted too',
  hbHarmonicEntryTip:
    'Earliest first. D zone, early C: a limit order in the D zone as soon as C takes shape (C confirmation bars after it, in More settings). D zone, confirmed C: the same order once C is a confirmed pivot. Confirmed D: at the close of the bar that confirms D as a pivot. The Results table of the chart has its own (Pattern entry)',
  hbCandleEntryTip:
    'Confirmed pattern: the first close beyond the pattern within Confirm bars. Early entry: the close of the last candle of the pattern, without confirmation',
  hbFibEntryTip:
    'Confirmed pattern: the orders are placed once the end of the leg is a confirmed pivot. Early entry: 2 bars after that end, not confirmed yet, the ones that fail later included',
  hbDivEntryTip:
    'Confirmed pattern: the close that confirms the second pivot. Early entry: the close 2 bars after it, not confirmed yet, the ones that fail later included',
  hbEntryEarlyC: 'D zone, early C',
  hbEntryConfirmedC: 'D zone, confirmed C',
  hbEntryConfirmedD: 'Confirmed D',
  hbEntryConfirmed: 'Confirmed pattern',
  hbEntryEarly: 'Early entry',
  hbMore: 'More settings',
  hbMoreChangedTip: 'Settings of this block that differ from the defaults',
  hbCopy: 'Copy from chart',
  hbCopyTip:
    'Puts the settings of the drawing on the chart in this tab, once. The two stay separate: changing one never changes the other. Copied from:',
  hbDefaults: 'Defaults',
  hbDefaultsTip: 'Every setting of this tab back to its default value',
  hbOutdated: 'Settings changed since this run: Run again to update the figures',
  hbPartEntry: 'Entry',
  hbPartExit: 'Exit',
  hbPartDetection: 'Detection',
  hbPartPatterns: 'Patterns and perfect ratios',
  hbStopToEntry: 'Stop to entry after a target',
  hbStopToEntryTip:
    'Once a first target is reached, the stop moves to the entry price from the next bar: the rest of the position closes at 0 R instead of -1 R when the price comes back. Off: the stop never moves',
  hbMaxHold: 'Max bars',
  hbMaxHoldTip:
    'Closes what is left of a trade at the close of that many bars after the entry. Its targets not reached yet count as missed. Empty = no limit',
  hbNoLimit: 'none',
  hbOff: 'off',
  hbAny: 'any',
  hbScale: 'Scale',
  hbScaleAuto: 'Auto (chart axis)',
  hbScaleLog: 'Log',
  hbScaleLinear: 'Linear',
  hbScaleEither: 'Both (either one)',
  hbScaleAgree: 'Log + linear (fits both)',
  hbRatioScale: 'Ratio scale',
  hbRatioScaleTip:
    'The prices the ratios are measured on. Both: a pattern found in log or in linear prices counts. Log, Linear: searched in that one only, whether it also fits the other or not. Log + linear: only the patterns that hold in both, those labeled (log + linear) on the chart. Auto: as the price axis of the chart',
  hbTargetScaleTip:
    'How heights and sloped lines are measured: Log keeps the percentage, Linear the price distance. Auto follows the price axis of the chart',
  hbFibScaleTip: 'Levels on log or linear prices. Auto follows the price axis of the chart',
  hbMaxWait: 'Max wait',
  hbMaxWaitTip:
    'A pattern whose breakout has not come within this many bars after its last swing is given up. Not used by flags and pennants',
  hbVolume: 'Volume above its 20-bar average',
  hbVolumeTip: 'Takes a breakout only when the volume of its bar is above the average of 20 bars',
  hbRetestAt: 'Retest at',
  hbRetestAtTip:
    'Where the retest order sits: the edge of the gap the price reaches first, or its middle (fewer fills, a closer stop)',
  hbRetestWait: 'Retest wait',
  hbRetestWaitTip:
    'Bars after the gap during which the retest order stays open. Empty = until the price comes back',
  hbGapFrom: 'Gap from',
  hbGapFromTip:
    'Gaps between two candles. Previous wick: low above the previous high (or high below the previous low). Previous close: open away from the previous close (session gaps of stocks)',
  hbGapWick: 'Previous wick',
  hbGapClose: 'Previous close',
  hbGapMinPct: 'Min size %',
  hbGapMinPctTip: 'Smallest gap kept, in % of the price, for both kinds',
  hbFvgMinAtr: 'FVG min ATR',
  hbFvgMinAtrTip: 'Smallest fair value gap kept, in ATR 14. 0 = off',
  hbDisplacement: 'Displacement',
  hbDisplacementTip:
    'Fair value gaps: the body of the middle candle must reach this many ATR 14. 0 = off',
  hbZoneEntry: 'Order at',
  hbZoneEntryTip:
    'Where the limit order of each D zone sits: the near edge (filled at the first touch) or the middle of the zone (fewer fills, a closer stop). Entry in the drawing',
  hbZoneEdge: 'Near edge',
  hbZoneMiddle: 'Middle',
  hbCBars: 'C confirmation bars',
  hbCBarsTip:
    'With the entry D zone, early C: C is taken once this many bars closed after it without going beyond it. At or above the pivot length: C waits for the full swing',
  hbLegAD: 'A-D',
  hbLegCD: 'C-D',
  hbLegXA: 'XA',
  hbHarmonicTargetsTip:
    'Targets T1, T2, T3: retracements of A-D (or C-D) from D: 1 = back to A (or C). Empty = that target is off',
  hbStopRatio: 'Stop ratio',
  hbStopRatioTip:
    'Empty = each pattern its own: Gartley and Cypher at X, Bat 1.13, Alt Bat and Shark 1.272, Butterfly 1.414, Crab, Deep Crab and Deep Butterfly 1.902 of XA. Of XA: that ratio of XA from A (of XC for Shark and Cypher; 1 = X), at least 0.13 beyond D. Of A-D: that much of A-D beyond D',
  hbDynamic: 'Dynamic targets',
  hbDynamicTip:
    'On: a price deeper than D moves the targets with it, until the price has gone halfway to the first target. Off: always measured from D',
  hbTolerance: 'Tolerance %',
  hbToleranceTip:
    'How far each ratio may be from its value (or from the ends of its range). More = more patterns, wider D zones',
  hbPivotLength: 'Pivot length',
  hbHarmonicPivotTip:
    'Bars on each side of a swing high or low. More = fewer, larger patterns, confirmed later',
  hbSkipMinor: 'Skip minor swings',
  hbSwingsMemory: 'Swings memory',
  hbSwingsMemoryTip:
    'Skip minor swings: smaller swings may lie between X, A, B, C and D; off = five swings in a row. Swings memory: how many swings back from D the search for X goes, D and the skipped swings included. It limits how wide a pattern can be, not the history searched',
  hbTimeSymmetry: 'Time symmetry',
  hbMaxTime: 'Max CD/AB time',
  hbTimeSymmetryTip:
    'The CD leg must last between 1/x and x times the bars of AB: leaves out the lopsided patterns',
  hbZones: 'Zones counted',
  hbZonesTip:
    'The latest trades counted per timeframe, fair and ★ apart. Only matters when there are more (many bars, or a wide tolerance)',
  hbPerfectRatiosTip:
    'Unticked: the pattern is not looked for at all (another one may then take its place), while a pattern unticked in the results only leaves the totals. Numbers: the exact ratios of the ★ zones, each matched within the tolerance; empty = any value of the fair range',
  hbTargets: 'Targets',
  hbOf: 'of',
  hbTf: 'TF',
  hbZone: 'Zone',
  hbFair: 'Fair',
  hbPerfect: '★ Perfect',
  hbPnl: 'P&L',
  hbPnlTip:
    'Theoretical result if an algorithm had taken every trade, in R (1R = the amount risked on a trade: entry to stop). The position is split in equal parts, one per target; a part exits at its target when reached before the stop, else at the stop (-1R for that part). Closed trades only; no fees, no slippage; the stop never moves unless Stop to entry is ticked (More settings). Risking 1% per trade, +10R ≈ +10% (without compounding). Hover a figure for the average per trade.',
  hbPnlAvg: 'per trade on average',
  hbPnlClosed: 'closed trades',
  hbOpen: 'Open',
  hbOnChart: 'Show on chart',
  hbOnChartTip:
    'Draws the trades counted in this table on every chart of the same symbol and timeframe. Arrow = entry (under the bar: buy, over it: sell); square = end of the trade, green for a gain, red for a loss, with its result in R. Several trades on one bar share a mark (×3). Hover a mark for the details. Trades older than the bars loaded appear as you scroll back. The marks go with the tab, the run or the panel.',
  hbOnChartTrades: 'trades on',
  hbOnChartNoTf: '{tf} is not in this run',
  hbOnChartSymbol: 'the run is on another symbol',
  hbMarkLong: 'Long',
  hbMarkShort: 'Short',
  hbMarkEntry: 'Entry',
  hbMarkExit: 'Exit',
  hbMarkStop: 'Stop',
  hbMarkStopHit: 'stop',
  hbMarkStopEntry: 'stop at entry',
  hbMarkTarget: 'last target',
  hbMarkTime: 'max bars',
  hbMarkReached: 'Reached',
  hbMarkOpen: 'Open',
  hbMarkMore: '+ {n} more',
  hbExpandAll: 'Expand all',
  hbCollapseAll: 'Collapse all',
  hbExpandAllTip: 'Shows or hides the rows per pattern under every timeframe',
  hbPatternTickTip: 'Untick to leave this pattern out of the totals and of All TFs (saved per tab)',
  hbPatternsOutTip: 'Total of the patterns still ticked. Click the count to tick them all again',
  hbExpandTip: 'Click to show or hide the rows per pattern',
  hbWaiting: 'Waiting',
  hbLoading: 'Loading bars…',
  hbComputing: 'Computing…',
  hbUnsupported: 'Not available from this source',
  hbNoZone: 'No zone touched',
  hbBarsShort: 'bars: too little history, figures not reliable',
  hbBarsSince: 'bars since',
  hbEmpty: 'Tick timeframes, then Run.',
  hbStopped: 'Stopped',
  hbGrandTotal: 'All TFs',
  hbTfsCounted: 'timeframes',
  hbGrandTotalTip:
    'Every timeframe computed, added up (grayed ones included): zones, open trades, and per target the hits over the trades decided. Timeframes:'
}
