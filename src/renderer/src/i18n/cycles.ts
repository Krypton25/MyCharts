// UI texts: Cycles tab of the Bitcoin section (cy*)
export const cycles = {
  cyTab: 'Cycles',
  cyIntro:
    'Where bitcoin stands in its four-year cycle: cycle models, returns compared across years and cycles, top and bottom signals.',
  cyKinds: '4-year cycle',
  cyKindsIntro:
    'So far bitcoin has tended to repeat the same four kinds of years, around its halvings. A pattern seen on a handful of cycles, not a rule.',
  cyKindsInfo:
    'The kind of a year comes from the calendar alone, not from the market: the tiles do not know whether this cycle follows the others. The figures are the real returns of bitcoin from one 31 December close to the next, so a year can end far from its high or its low.',
  cyKindTop: 'Top year',
  cyKindTopText:
    'The price climbs towards the peak of the cycle. Euphoria takes over, then early holders sell to latecomers.',
  cyKindBottom: 'Bottom year',
  cyKindBottomText:
    'The long slide to the low. The last sellers give up, then patient buyers start to accumulate.',
  cyKindRecovery: 'Recovery year',
  cyKindRecoveryText:
    'The price leaves its low and rebuilds step by step, while few people are watching.',
  cyKindRally: 'Rally year',
  cyKindRallyText: 'The year of the halving. The rise gathers pace and confidence comes back.',
  cyKindSoFar: 'Year to date',
  cyRoiTitle: 'Returns compared',
  cyVolTitle: 'Volatility compared',
  cyMetricRoi: 'Price ROI',
  cyMetricRoiTip: 'Return since the start of each curve',
  cyMetricVol: 'Volatility',
  cyMetricVolTip: 'Realized volatility of the last 30 days, in % a year',
  cyVolInfoRead:
    'Realized volatility: standard deviation of the last 30 daily returns (log), in % a year. Divide by 19 for a typical day (57 = 3% a day). It says how much the price moves, not which way. The 30 days reach back before the start of a curve, which therefore has a value from its first day.',
  cyVolYearsInfo:
    'Realized volatility of each calendar year: standard deviation of all its daily returns (log), in % a year. The running year counts its days so far.',
  cyVolStatsInfo:
    'Average and ±1σ bands are worked out on the logs, then shown in percent: one agitated year cannot pull the average away and the bands never go below zero. When a running year stops, its weight fades over about a month instead of leaving a step. With three or four curves the bands are only an order of magnitude.',
  cyRoiYtd: 'Year to date',
  cyRoiYtdInfo:
    'Each calendar year from the close of the previous 31 December, on the same calendar (29 February left out). 2010 is missing: its prices start in July.',
  cyRoiYears: 'By year',
  cyRoiYearsInfo:
    'Return of each calendar year, and the lowest close of the year against its start. The bars are in log, so that 2013 leaves the others readable.',
  cyRoiTop: 'From top',
  cyRoiTopInfo:
    'Each cycle from its top to the next one. A top is an all-time high the price then lost 55% from, at least two years after the previous top.',
  cyRoiBottom: 'From bottom',
  cyRoiBottomInfo:
    'Each cycle from its bottom to the next one. A bottom is the lowest daily close between two tops; the one after the last top counts once the price is 40% above it, so the previous cycle runs on until then.',
  cyRoiHalving: 'Since halving',
  cyRoiHalvingInfo: 'Each cycle from its halving to the next one.',
  cyRoiStatsInfo:
    'Average and ±1σ bands are worked out on log returns, then shown in percent: it is the typical (geometric) path, which one extreme year cannot pull away, and the bands are wider upwards than downwards. The average adds up the mean daily moves, so a running year leaving the set makes no step. With three or four curves the bands are only an order of magnitude.',
  cyYearReturn: 'Return',
  cyYearLow: 'Low',
  cyYearLowTip: 'Lowest daily close of the year, against the start of the year',
  cyYearsUp: '{up} finished years out of {n} ended higher.',
  cyYearVol: 'Volatility',
  cyYearsVol: 'Median of the {n} finished years: {v}.',
  cyLog: 'Log',
  cyLogTip:
    'Log: the same percentage move has the same height everywhere. Off: plain percent, which the best years stretch.',
  cyAverage: 'Custom average',
  cyAverageTip:
    'Mean of the set picked under the chart (dashed line). By default the set is the years at the same place in the four-year cycle as today, the current one included, or the last three cycles.',
  cyBands: 'Custom ±1σ bands',
  cyBandsTip:
    'One standard deviation on each side of the mean of the same set, shaded: about two curves in three stay inside. Shown with or without the average.',
  cyCurveTip: 'Starts on {date}. Click: show / hide.',
  cyAll: 'All',
  cyOnlyCurrent: 'Current only',
  cyLogVolTip: 'Log: twice the volatility has the same height everywhere. Off: plain percent.',
  cyCustomSet: 'Custom set',
  cyPresets: 'Same year of the cycle',
  cySigTop: 'Top signals',
  cySigBottom: 'Bottom signals',
  cySigTopInfo:
    '22 of the 30 indicators of the usual peak checklists, with the same thresholds where they are published. Left out, for want of a free source or a published formula: bubble index, reserve risk, macro oscillator, trend indicator, terminal price, ETF-to-BTC ratio, a fixed price forecast, and Ahr999x (the same number as Ahr999).',
  cySigBottomInfo:
    'The levels reached around the bottoms of 2015, 2018 and 2022. NUPL ≤ 0 and Z-score ≤ 0 are left out: they say the same thing as MVRV ≤ 1.',
  cySigInfo:
    'The bar goes from a usual level to the threshold. Solid border: the threshold is reached now. Dashed border with a date: it was reached earlier in this cycle and the value has moved back since; the tile keeps it. The memory of the bottom signals starts at the record close (the top of the cycle so far; a new record starts it again), the one of the top signals at the last cycle bottom, known once the price is 40% above it: nothing starts again with a new calendar year. The years are past turns: colored, the threshold was reached in the year before that top (or within six months of that bottom); struck through, it was not; absent, no data that old. Thresholds wear out as bitcoin grows: most of the top ones were not reached in 2025. Several signals share the same inputs, so ten hits are not ten independent proofs.',
  cySigHit: 'reached now',
  cySigCycle: 'of {n} reached this cycle',
  cySigCycleTip: 'Reached at least once since {from}, those reached now included',
  cySigNow: 'Now · first {date}',
  cySigSince: 'Reached {date}',
  cySigMemTip:
    'Since the last turn ({from}): first reached {first}, last reached {last}, {n} days in all.',
  cySigNever: 'Not reached this cycle',
  cySigNeverTip: 'Never reached since the last turn ({from})',
  cySigUnknown: 'No earlier data',
  cySigUnknownTip:
    'Not reached in the data at hand, which starts after the last turn ({from}): it may have been reached before',
  cySigProgressTip: 'Average progress of the indicators towards their thresholds',
  cySigMissing: '{n} without data yet',
  cySigShow: 'Show',
  cySigHide: 'Hide',
  cySigOpen: 'Double-click: open the series as a chart.',
  cySigPastHit: 'Reached around the turn of {year}',
  cySigPastMiss: 'Not reached around the turn of {year}',
  cyBull: 'Bull',
  cyDistribution: 'Distribution',
  cyBear: 'Bear / bottom',
  cyAccumulation: 'Accumulation',
  cyDtPhases: 'Market phases (MyCharts formula)',
  cyDtPhasesInfo:
    'The price colored by phase, from two questions. Above its 200-day average: bull when within 20% of the record or 40% above the average, accumulation otherwise. Below it: bear when the price is under 1.2 times the realized price (what holders paid), distribution otherwise. A phase shows once it has lasted a week, so each change comes about seven days late: it describes the cycle, it does not call turns.',
  cyDtProfitLoss: 'Supply in profit / in loss & price',
  cyDtVol: 'Implied volatility & price',
  cyDtVolInfo:
    'Implied volatility is the size of the moves the options market pays for over the next 30 days, in % a year: divide by 19 for a typical day (57 = 3% a day). It says how much, not which way.',
  cyDtVolInfo2:
    'Reading: high (above 75) means fear or euphoria, with dear options, often around sharp falls; low (under 45) means a calm market and cheap protection, which big moves have often ended. Against the realized volatility: above it, options are dear, which is the usual case (about seven days in ten since 2021, by 8 points on average).',
  cyDtVolInfo3:
    'It returns to its mean: spikes fade in weeks, calm periods end, so an extreme says more about the next volatility than about the price. The lower pane shows the return of bitcoin after each date: the link is weak.',
  cyVolTable: 'After each level of volatility',
  cyVolTableInfo:
    'The days since the index exists, cut into four equal groups by its level, then the median return of bitcoin after them and the share of times it rose. No regular slope from one row to the next: the level alone does not give a direction. Neighbouring days share most of their future, so these are a handful of independent periods, not hundreds.',
  cyVolAfter: '{n} days later',
  cyVolNow: 'now',
  cyDtPuell: 'Puell multiple & price',
  cyDtPuellInfo:
    'What the miners are paid each day in new coins (USD), divided by its average over a year; both axes in log. Below 0.5 the miners earn half their usual income: bottoms have formed there. Above 4 were the tops of 2013 and 2017; its peaks shrink since (3.5 in 2021, 2.4 in 2024, 1.6 in 2025), hence the 2.2 line of the current peak checklists, which 2025 never reached. Each halving cuts it by two overnight without the price moving.'
} as const
